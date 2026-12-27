import { pedir } from './api.js'
import { html, tarjeta } from './ui.js'
import { pintarMarcas } from './sesion.js'

// Lo ya cargado de cada consulta, para que "atrás" devuelva la lista entera y no solo la primera página
const memoria = new Map()

export const primeraPagina = async (ruta, atras) => (atras && memoria.get(ruta)) || pedir(ruta)

const conPagina = (ruta, n) => `${ruta}${ruta.includes('?') ? '&' : '?'}pagina=${n}`

/** Rejilla con carga continua. `mostrar(ruta)` cambia de consulta y descarta la que estuviera en marcha. */
export function rejilla(raiz, ruta, datos, { vacio, alCargar }) {
  raiz.innerHTML = '<div class="rejilla"></div><div class="rejilla-pie"></div>'
  const [lista, pie] = raiz.children
  let actual
  let control

  function pintar(nuevos, desdeCero) {
    if (desdeCero) lista.innerHTML = ''
    lista.insertAdjacentHTML('beforeend', html`${nuevos.map(tarjeta)}`)
    pintarMarcas(lista)
    pie.innerHTML = html`${!actual.items.length ? vacio() : actual.pagina < actual.paginas && html`<button type="button" class="boton">Cargar más</button>`}`
    alCargar?.(actual)
    // Si la tanda no llena la pantalla, el observador no vuelve a saltar solo
    mirar.unobserve(pie)
    mirar.observe(pie)
  }

  function fallo(e, reintentar) {
    if (e.name === 'AbortError') return
    pie.innerHTML = html`<p role="alert">${e.message}</p><button type="button" class="boton">Reintentar</button>`
    pie.querySelector('button').addEventListener('click', (ev) => { ev.stopPropagation(); reintentar() })
  }

  async function siguiente() {
    if (raiz.ariaBusy === 'true' || actual.pagina >= actual.paginas) return
    raiz.ariaBusy = 'true'
    control = new AbortController()
    const { signal } = control
    try {
      const d = await pedir(conPagina(ruta, actual.pagina + 1), { signal })
      // TMDB repite títulos entre páginas cuando el orden cambia a mitad
      const hay = new Set(actual.items.map((x) => `${x.tipo}${x.id}`))
      const nuevos = d.items.filter((x) => !hay.has(`${x.tipo}${x.id}`))
      actual = { ...d, items: [...actual.items, ...nuevos] }
      memoria.set(ruta, actual)
      raiz.ariaBusy = 'false'
      pintar(nuevos)
    } catch (e) {
      if (!signal.aborted) raiz.ariaBusy = 'false'
      fallo(e, siguiente)
    }
  }

  async function mostrar(otra) {
    control?.abort()
    control = new AbortController()
    const { signal } = control
    ruta = otra
    raiz.ariaBusy = 'true'
    raiz.classList.add('cambiando')
    try {
      actual = await pedir(otra, { signal })
      memoria.set(ruta, actual)
      raiz.ariaBusy = 'false'
      raiz.classList.remove('cambiando')
      pintar(actual.items, true)
    } catch (e) {
      if (signal.aborted) return
      raiz.ariaBusy = 'false'
      raiz.classList.remove('cambiando')
      lista.innerHTML = ''
      fallo(e, () => mostrar(otra))
    }
  }

  const mirar = new IntersectionObserver(([e]) => {
    if (e.isIntersecting && pie.querySelector('button') && !pie.querySelector('[role=alert]')) siguiente()
  }, { rootMargin: '600px' })
  pie.addEventListener('click', (e) => { if (e.target.closest('button') && !pie.querySelector('[role=alert]')) siguiente() })

  actual = datos
  memoria.set(ruta, actual)
  pintar(actual.items)
  return { mostrar, parar: () => { mirar.disconnect(); control?.abort() } }
}
