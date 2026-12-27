import { ErrorHttp } from './errores.js'

const BASE = 'https://api.themoviedb.org/3/'
const HORA = 3600 * 1000
const cache = new Map()

/** Pide a TMDB en español y guarda la promesa una hora, así dos visitas a la vez hacen una sola petición. */
function pedir(ruta, params = {}) {
  const consulta = new URLSearchParams({ language: 'es-ES', ...params })
  const clave = `${ruta}?${consulta}`
  const guardada = cache.get(clave)
  if (guardada && guardada.caduca > Date.now()) return guardada.datos

  const datos = descargar(clave)
  cache.delete(clave)
  cache.set(clave, { datos, caduca: Date.now() + HORA })
  if (cache.size > 1000) cache.delete(cache.keys().next().value)
  datos.catch(() => cache.delete(clave))
  return datos
}

async function descargar(clave) {
  let r
  try {
    r = await fetch(`${BASE}${clave}&api_key=${process.env.TMDB_API_KEY}`, { signal: AbortSignal.timeout(10000) })
  } catch {
    throw new ErrorHttp(502, 'El catálogo no responde. Prueba otra vez en unos segundos.')
  }
  if (r.status === 404) throw new ErrorHttp(404, 'Ese título no está en el catálogo.')
  if (!r.ok) {
    console.error(`TMDB ${r.status} en ${clave}`)
    throw new ErrorHttp(502, 'El catálogo no responde. Prueba otra vez en unos segundos.')
  }
  return r.json()
}

/* ---------- Formato propio ---------- */

function resumir(x, tipo = x.media_type) {
  const fecha = x.release_date || x.first_air_date || ''
  return {
    tipo,
    id: x.id,
    titulo: x.title || x.name || 'Sin título',
    poster: x.poster_path ?? null,
    fondo: x.backdrop_path ?? null,
    fecha,
    anio: fecha.slice(0, 4),
    nota: x.vote_average || 0,
    sinopsis: x.overview || '',
  }
}

const persona = (x) => ({ tipo: 'person', id: x.id, titulo: x.name, foto: x.profile_path ?? null, papel: x.character || x.known_for_department || '' })

function unicos(lista) {
  const vistos = new Set()
  return lista.filter((x) => !vistos.has(`${x.tipo}${x.id}`) && vistos.add(`${x.tipo}${x.id}`))
}

const pagina = (d, items) => ({ items, pagina: d.page, paginas: Math.min(d.total_pages, 500), total: d.total_results })

const conPoster = (x) => x.poster

// Solo PNG: es el formato en que se puede medir si el logo se lee sobre fondo oscuro
const elegirLogo = (logos = []) =>
  (logos.find((l) => l.iso_639_1 === 'es' && l.file_path.endsWith('.png')) ??
    logos.find((l) => l.iso_639_1 === 'en' && l.file_path.endsWith('.png')))?.file_path ?? null

/* ---------- Consultas ---------- */

export async function inicio() {
  const [hoy, cines, series, valoradas] = await Promise.all([
    pedir('trending/all/day'),
    pedir('movie/now_playing', { region: 'ES' }),
    pedir('trending/tv/week'),
    // movie/top_rated admite estrenos con pocos votos; aquí se piden los ya consolidados
    pedir('discover/movie', { sort_by: 'vote_average.desc', 'vote_count.gte': 10000 }),
  ])
  const tendencias = hoy.results.filter((x) => x.media_type !== 'person' && x.poster_path && x.backdrop_path).slice(0, 12)
  const logos = await Promise.all(
    tendencias.map((x) =>
      pedir(`${x.media_type}/${x.id}/images`, { include_image_language: 'es,en' }).then((d) => elegirLogo(d.logos), () => null),
    ),
  )
  return {
    tendencias: tendencias.map((x, i) => ({ ...resumir(x), logo: logos[i] })),
    cines: cines.results.map((x) => resumir(x, 'movie')).filter(conPoster),
    series: series.results.map((x) => resumir(x, 'tv')).filter(conPoster),
    valoradas: valoradas.results.map((x) => resumir(x, 'movie')).slice(0, 10),
  }
}

export async function buscar(q) {
  const texto = (q.get('q') ?? '').trim().slice(0, 120)
  if (!texto) return { items: [], pagina: 1, paginas: 1, total: 0 }
  const tipo = ['movie', 'tv', 'person'].includes(q.get('tipo')) ? q.get('tipo') : 'multi'
  const d = await pedir(`search/${tipo}`, { query: texto, page: numero(q.get('pagina'), 1, 500, 1), include_adult: 'false' })
  return pagina(d, d.results.map((x) => {
    const t = x.media_type ?? tipo
    return t === 'person' ? persona(x) : resumir(x, t)
  }))
}

const numero = (v, min, max, defecto) => {
  const n = Number(v)
  return v !== null && v !== '' && Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : defecto
}
const ids = (v) => (v ?? '').split(',').filter((x) => /^\d+$/.test(x))

export async function explorar(q) {
  const tipo = q.get('tipo') === 'tv' ? 'tv' : 'movie'
  const fecha = tipo === 'tv' ? 'first_air_date' : 'primary_release_date'
  const orden = { valoradas: 'vote_average.desc', recientes: `${fecha}.desc` }[q.get('orden')] ?? 'popularity.desc'
  const params = { sort_by: orden, page: numero(q.get('pagina'), 1, 500, 1), include_adult: 'false' }

  const generos = ids(q.get('genero'))
  const plataformas = ids(q.get('plataforma'))
  const desde = numero(q.get('desde'), 1874, 2100)
  const hasta = numero(q.get('hasta'), 1874, 2100)
  const nota = numero(q.get('nota'), 0, 10, 0)
  if (generos.length) params.with_genres = generos.join(',')
  if (plataformas.length) Object.assign(params, { with_watch_providers: plataformas.join('|'), watch_region: 'ES' })
  if (desde) params[`${fecha}.gte`] = `${desde}-01-01`
  if (hasta) params[`${fecha}.lte`] = `${hasta}-12-31`
  if (nota) params['vote_average.gte'] = nota
  // Sin un mínimo de votos, un corto con un único 10 queda por delante de todo
  if (q.get('orden') === 'valoradas') params['vote_count.gte'] = 300
  else if (nota) params['vote_count.gte'] = 50
  if (q.get('orden') === 'recientes') {
    params['vote_count.gte'] = 5
    if (!hasta) params[`${fecha}.lte`] = new Date().toISOString().slice(0, 10)
  }

  const d = await pedir(`discover/${tipo}`, params)
  return pagina(d, d.results.map((x) => resumir(x, tipo)))
}

export async function titulo(tipo, id) {
  const d = await pedir(`${tipo}/${id}`, {
    append_to_response: 'credits,videos,watch/providers,recommendations,similar,images',
    include_image_language: 'es,en',
    include_video_language: 'es,en',
  })
  const saga = d.belongs_to_collection && (await pedir(`collection/${d.belongs_to_collection.id}`).catch(() => null))
  const videos = (d.videos?.results ?? []).filter((v) => v.site === 'YouTube')
  const trailers = videos.filter((v) => v.type === 'Trailer')
  const donde = d['watch/providers']?.results?.ES ?? {}
  const logos = (lista = []) => lista.map((p) => ({ nombre: p.provider_name, logo: p.logo_path }))
  const parecidas = d.recommendations?.results?.length ? d.recommendations.results : (d.similar?.results ?? [])

  return {
    ...resumir(d, tipo),
    logo: elegirLogo(d.images?.logos),
    lema: d.tagline || '',
    minutos: d.runtime || null,
    numTemporadas: d.number_of_seasons ?? null,
    generos: (d.genres ?? []).map(traducir),
    autores: tipo === 'tv'
      ? (d.created_by ?? []).map((p) => ({ id: p.id, nombre: p.name }))
      : (d.credits?.crew ?? []).filter((p) => p.job === 'Director').map((p) => ({ id: p.id, nombre: p.name })),
    reparto: unicos((d.credits?.cast ?? []).map(persona)).slice(0, 16),
    trailer: (trailers.find((v) => v.iso_639_1 === 'es') ?? trailers[0] ?? videos.find((v) => v.type === 'Teaser'))?.key ?? null,
    donde: { enlace: donde.link ?? null, suscripcion: logos(donde.flatrate), gratis: logos([...(donde.free ?? []), ...(donde.ads ?? [])]), alquiler: logos(donde.rent), compra: logos(donde.buy) },
    saga: saga && {
      nombre: saga.name,
      partes: saga.parts.map((x) => resumir(x, 'movie')).filter(conPoster).sort((a, b) => (a.fecha || '9999').localeCompare(b.fecha || '9999')),
    },
    temporadas: (d.seasons ?? []).map((s) => ({
      nombre: s.name, poster: s.poster_path ?? null, episodios: s.episode_count, anio: (s.air_date ?? '').slice(0, 4), sinopsis: s.overview || '',
    })),
    parecidas: parecidas.map((x) => resumir(x, tipo)).filter(conPoster),
  }
}

export async function quien(id) {
  const d = await pedir(`person/${id}`, { append_to_response: 'combined_credits' })
  const { cast = [], crew = [] } = d.combined_credits ?? {}
  // Los programas donde solo sale de invitado (tertulias, noticias) taparían su filmografía
  const obra = [...cast.filter((x) => !x.genre_ids?.some((g) => g === 10767 || g === 10763)), ...crew.filter((x) => ['Director', 'Creator', 'Screenplay', 'Writer'].includes(x.job))]
  return {
    id: d.id,
    nombre: d.name,
    foto: d.profile_path ?? null,
    nacimiento: d.birthday ?? null,
    muerte: d.deathday ?? null,
    lugar: d.place_of_birth ?? '',
    biografia: d.biography || '',
    obra: unicos(obra.sort((a, b) => b.vote_count - a.vote_count).map((x) => resumir(x))).filter(conPoster).slice(0, 60),
  }
}

const EN_ESPANOL = {
  'Action & Adventure': 'Acción y aventura', Kids: 'Infantil', News: 'Noticias', Reality: 'Telerrealidad',
  'Sci-Fi & Fantasy': 'Ciencia ficción y fantasía', Soap: 'Telenovela', Talk: 'Tertulia', 'War & Politics': 'Bélica y política',
}
const traducir = (g) => ({ id: g.id, nombre: EN_ESPANOL[g.name] ?? g.name })

// Las plataformas con más catálogo en España; TMDB lista más de cien, muchas duplicadas
const PLATAFORMAS = [8, 119, 337, 1899, 350, 2241, 1773, 63, 62, 541, 393, 11]

export async function catalogo() {
  const [cine, series, plataformas] = await Promise.all([
    pedir('genre/movie/list'),
    pedir('genre/tv/list'),
    pedir('watch/providers/movie', { watch_region: 'ES' }),
  ])
  return {
    generos: { movie: cine.genres.map(traducir), tv: series.genres.map(traducir) },
    plataformas: PLATAFORMAS.map((id) => plataformas.results.find((p) => p.provider_id === id))
      .filter(Boolean)
      .map((p) => ({ id: p.provider_id, nombre: p.provider_name, logo: p.logo_path })),
  }
}
