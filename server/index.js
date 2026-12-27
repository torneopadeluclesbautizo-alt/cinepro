import { createServer } from 'node:http'
import { readFile, readdir, stat } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { existsSync } from 'node:fs'
import { extname, join, normalize } from 'node:path'
import { fileURLToPath } from 'node:url'

const raiz = fileURLToPath(new URL('..', import.meta.url))
if (existsSync(join(raiz, '.env'))) process.loadEnvFile(join(raiz, '.env'))

// El disco de Render se vacía en cada parada: arrancar sin Turso borraría las cuentas sin avisar
if (process.env.RENDER && !process.env.TURSO_DATABASE_URL) {
  console.error('Falta TURSO_DATABASE_URL. Sin ella se perderían las cuentas cada vez que Render se duerme.')
  process.exit(1)
}

// Import dinámico: db.js y tmdb.js leen variables que acaba de cargar el .env
const { ErrorHttp } = await import('./errores.js')
const tmdb = await import('./tmdb.js')
const cuentas = await import('./cuentas.js')
const videoteca = await import('./videoteca.js')

const PUBLICO = join(raiz, 'public')
const MIME = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8',
  '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.png': 'image/png', '.webmanifest': 'application/manifest+json',
}
const SEGURIDAD = {
  'X-Content-Type-Options': 'nosniff',
  // YouTube rechaza el reproductor si no recibe el origen
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Content-Security-Policy':
    "default-src 'self'; img-src 'self' https://image.tmdb.org data:; style-src 'self' 'unsafe-inline'; " +
    "frame-src https://www.youtube-nocookie.com; frame-ancestors 'none'; base-uri 'none'; form-action 'self'",
}

const conSesion = (accion) => async (c) => {
  c.usuario = await cuentas.usuarioDe(c.req)
  if (!c.usuario) throw new ErrorHttp(401, 'Inicia sesión para guardar títulos.')
  return accion(c)
}
const perfil = async (u) => (u
  ? { usuario: { nombre: u.nombre, filtros: u.filtros }, guardados: await videoteca.guardadosDe(u.id) }
  : { usuario: null, guardados: [] })
const conCookie = (c, { cookie, usuario }) => {
  c.res.setHeader('Set-Cookie', cookie)
  return perfil(usuario)
}

const RUTAS = [
  ['GET', /^\/api\/inicio$/, () => tmdb.inicio()],
  ['GET', /^\/api\/catalogo$/, () => tmdb.catalogo()],
  ['GET', /^\/api\/buscar$/, (c) => tmdb.buscar(c.url.searchParams)],
  ['GET', /^\/api\/explorar$/, (c) => tmdb.explorar(c.url.searchParams)],
  ['GET', /^\/api\/titulo\/(movie|tv)\/(\d{1,9})$/, (c) => tmdb.titulo(c.p[1], c.p[2])],
  ['GET', /^\/api\/persona\/(\d{1,9})$/, (c) => tmdb.quien(c.p[1])],
  ['GET', /^\/api\/yo$/, async (c) => perfil(await cuentas.usuarioDe(c.req))],
  ['POST', /^\/api\/registro$/, async (c) => conCookie(c, await cuentas.registrar(c.cuerpo, c))],
  ['POST', /^\/api\/entrar$/, async (c) => conCookie(c, await cuentas.entrar(c.cuerpo, c))],
  ['POST', /^\/api\/salir$/, async (c) => { c.res.setHeader('Set-Cookie', await cuentas.salir(c.req, c)); return {} }],
  ['PUT', /^\/api\/guardados\/(movie|tv)\/(\d{1,9})$/, conSesion((c) => videoteca.marcar(c.usuario.id, c.p[1], Number(c.p[2]), c.cuerpo))],
  ['PUT', /^\/api\/filtros$/, conSesion(async (c) => { await videoteca.guardarFiltros(c.usuario.id, c.cuerpo); return {} })],
]

async function leerCuerpo(req) {
  // Exigir JSON obliga al navegador a pedir permiso CORS desde otra web: frena el CSRF
  if (!req.headers['content-type']?.startsWith('application/json')) throw new ErrorHttp(415, 'Se esperaba JSON.')
  let texto = ''
  for await (const trozo of req) {
    texto += trozo
    if (texto.length > 10000) throw new ErrorHttp(413, 'Petición demasiado grande.')
  }
  try {
    const cuerpo = JSON.parse(texto)
    if (cuerpo && typeof cuerpo === 'object') return cuerpo
  } catch {}
  throw new ErrorHttp(400, 'JSON no válido.')
}

async function api(req, res, url) {
  for (const [metodo, patron, accion] of RUTAS) {
    const p = metodo === req.method && url.pathname.match(patron)
    if (!p) continue
    const cuerpo = metodo === 'GET' ? null : await leerCuerpo(req)
    const segura = req.headers['x-forwarded-proto'] === 'https'
    const datos = await accion({ req, res, url, p, cuerpo, segura, ip: req.socket.remoteAddress })
    return responderJson(res, 200, datos)
  }
  throw new ErrorHttp(404, 'Ruta no encontrada.')
}

function responderJson(res, estado, datos) {
  res.writeHead(estado, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
  res.end(JSON.stringify(datos))
}

/** El service worker lleva dentro la lista de archivos de la app y una huella de su contenido. */
async function serviceWorker() {
  const nombres = (await readdir(PUBLICO, { recursive: true, withFileTypes: true }))
    .filter((f) => f.isFile() && f.name !== 'sw.js')
    .map((f) => join(f.parentPath, f.name).slice(PUBLICO.length).replaceAll('\\', '/'))
    .sort()
  const huella = createHash('sha256')
  for (const n of [...nombres, '/sw.js']) huella.update(n).update(await readFile(join(PUBLICO, n)))
  const archivos = nombres.map((n) => (n === '/index.html' ? '/' : n))
  return (await readFile(join(PUBLICO, 'sw.js'), 'utf8'))
    .replace('__VERSION__', huella.digest('hex').slice(0, 12))
    .replace("['__ARCHIVOS__']", JSON.stringify(archivos))
}

async function estatico(req, res, url) {
  if (req.method !== 'GET' && req.method !== 'HEAD') throw new ErrorHttp(405, 'Método no permitido.')
  if (url.pathname === '/sw.js') {
    res.writeHead(200, { 'Content-Type': MIME['.js'], 'Cache-Control': 'no-cache' })
    return res.end(await serviceWorker())
  }
  let ruta
  try {
    ruta = normalize(decodeURIComponent(url.pathname))
  } catch {
    throw new ErrorHttp(400, 'Dirección no válida.')
  }
  // Las rutas de la app (/explorar, /pelicula/12…) no llevan extensión: todas sirven el mismo HTML
  const archivo = join(PUBLICO, extname(ruta) ? ruta : 'index.html')
  const info = archivo.startsWith(PUBLICO) && (await stat(archivo).catch(() => null))
  if (!info || !info.isFile()) throw new ErrorHttp(404, 'No encontrado.')

  const etag = `"${info.size}-${Math.trunc(info.mtimeMs)}"`
  res.setHeader('ETag', etag)
  res.setHeader('Cache-Control', extname(archivo) === '.woff2' ? 'public, max-age=31536000' : 'no-cache')
  if (req.headers['if-none-match'] === etag) return res.writeHead(304).end()
  res.writeHead(200, { 'Content-Type': MIME[extname(archivo)] ?? 'application/octet-stream' })
  res.end(req.method === 'HEAD' ? undefined : await readFile(archivo))
}

export const servidor = createServer(async (req, res) => {
  for (const [k, v] of Object.entries(SEGURIDAD)) res.setHeader(k, v)
  try {
    const url = new URL(req.url, 'http://local')
    await (url.pathname.startsWith('/api/') ? api(req, res, url) : estatico(req, res, url))
  } catch (e) {
    if (!(e instanceof ErrorHttp)) console.error(e)
    if (res.headersSent) return res.end()
    responderJson(res, e.estado ?? 500, { error: e.estado ? e.message : 'Algo ha fallado en el servidor.' })
  }
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  if (!process.env.TMDB_API_KEY) {
    console.error('Falta TMDB_API_KEY. Copia .env.example a .env y pon tu clave.')
    process.exit(1)
  }
  const puerto = process.env.PORT || 3000
  servidor.listen(puerto, () => console.log(`CinePro en http://localhost:${puerto}`))
}
