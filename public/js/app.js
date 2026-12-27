import { html, icono, teñir } from './ui.js'
import './instalar.js'
import { cargarSesion, pedirAcceso, pintarMarcas, recuperarCopia, salir, sesion } from './sesion.js'
import * as inicio from './vistas/inicio.js'
import * as explorar from './vistas/explorar.js'
import * as buscar from './vistas/buscar.js'
import * as titulo from './vistas/titulo.js'
import * as persona from './vistas/persona.js'
import * as videoteca from './vistas/videoteca.js'

/*
 * Cada vista exporta:
 *   cargar({ url, p, atras }) -> datos      (se espera antes de cambiar de página)
 *   pintar(datos) -> { titulo, html }
 *   montar(main, datos) -> limpiar          (opcional)
 *   actualizar(url)                         (opcional: cambia la consulta sin repintar la página)
 */
const RUTAS = [
  [/^\/$/, inicio],
  [/^\/explorar$/, explorar],
  [/^\/buscar$/, buscar],
  [/^\/(pelicula|serie)\/(\d+)$/, titulo],
  [/^\/persona\/(\d+)$/, persona],
  [/^\/videoteca$/, videoteca],
]
const perdida = {
  cargar: () => null,
  pintar: () => ({ titulo: 'Página no encontrada', html: html`<div class="vacio"><h1>Esta página no existe</h1><p>Puede que el enlace esté mal copiado.</p><a class="boton lleno" href="/">Ir al inicio</a></div>` }),
}

const main = document.getElementById('contenido')
const progreso = document.getElementById('progreso')
const fondo = document.getElementById('fondo')
const campo = document.getElementById('q')
const quieto = matchMedia('(prefers-reduced-motion: reduce)')

let vista = null
let limpiar = null
let turno = 0

export async function ir(destino, { historia = 'push', portada = null, atras = false, y = 0 } = {}) {
  const url = new URL(destino, location.origin)
  const mio = ++turno
  const [patron, nueva] = RUTAS.find(([r]) => r.test(url.pathname)) ?? [null, perdida]

  // La posición se guarda en la entrada que se abandona, para volver al mismo sitio
  if (historia === 'push') history.replaceState({ y: scrollY }, '')

  if (nueva === vista && nueva.actualizar && !atras) {
    history[`${historia}State`]({ y: 0 }, '', url)
    nueva.actualizar(url)
    return marcarNav()
  }

  progreso.hidden = false
  let pagina, datos, error
  try {
    datos = await nueva.cargar({ url, p: patron && url.pathname.match(patron), atras })
    if (mio !== turno) return
    pagina = nueva.pintar(datos)
  } catch (e) {
    if (mio !== turno) return
    error = e
    if (!e.estado) console.error(e)
    pagina = {
      titulo: 'No se ha podido cargar',
      html: html`<div class="vacio"><h1>No se ha podido cargar</h1><p>${e.message}</p><button type="button" class="boton lleno" id="reintentar">Reintentar</button></div>`,
    }
  }
  progreso.hidden = true

  const cambiar = () => {
    if (historia !== 'nada') history[`${historia}State`]({ y: 0 }, '', url)
    limpiar?.()
    limpiar = null
    vista = error ? null : nueva
    fondo.replaceChildren()
    teñir()
    document.title = pagina.titulo ? `${pagina.titulo} · CinePro` : 'CinePro'
    main.innerHTML = pagina.html
    if (!error) limpiar = nueva.montar?.(main, datos)
    main.querySelector('#reintentar')?.addEventListener('click', () => ir(url, { historia: 'replace' }))
    pintarMarcas(main)
    marcarNav()
    if (nueva !== buscar) campo.value = ''
    scrollTo({ top: y, behavior: 'instant' })
  }

  if (!document.startViewTransition || quieto.matches) cambiar()
  else {
    if (portada) {
      main.querySelector('.ficha-portada')?.style.setProperty('view-transition-name', 'none')
      portada.style.viewTransitionName = 'portada'
    }
    const t = document.startViewTransition(() => {
      if (portada) portada.style.viewTransitionName = 'none'
      cambiar()
    })
    t.ready.catch(() => {})
    t.finished.catch(() => {})
  }
  // El lector de pantalla empieza en la página nueva, pero sin quitar el foco a quien está escribiendo
  if (document.activeElement !== campo) main.focus({ preventScroll: true })
}

/* ---------- Navegación ---------- */

document.addEventListener('click', (e) => {
  const a = e.target.closest('a[href]')
  if (!a || e.defaultPrevented || e.button || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
  if (a.origin !== location.origin || a.target || a.hash) return
  e.preventDefault()
  ir(a.href, { portada: a.querySelector('.caja-cara') })
})
history.scrollRestoration = 'manual'
addEventListener('popstate', (e) => ir(location.href, { historia: 'nada', atras: true, y: e.state?.y ?? 0 }))

const NAV = [['/', 'casa', 'Inicio'], ['/explorar', 'explorar', 'Explorar'], ['/videoteca', 'videoteca', 'Videoteca']]
document.getElementById('nav').innerHTML = html`${NAV.map(([r, i, t]) => html`<a href="${r}">${icono(i)}<span>${t}</span></a>`)}`
function marcarNav() {
  for (const a of document.querySelectorAll('#nav a')) {
    if (a.pathname === location.pathname) a.ariaCurrent = 'page'
    else a.removeAttribute('aria-current')
  }
}

const cabecera = document.getElementById('cabecera')
addEventListener('scroll', () => cabecera.classList.toggle('solida', scrollY > 24), { passive: true })

/* ---------- Búsqueda en vivo ---------- */

const formulario = document.getElementById('buscador')
formulario.insertAdjacentHTML('afterbegin', icono('buscar'))
let espera
function buscarYa() {
  clearTimeout(espera)
  const q = campo.value.trim()
  const enBuscar = location.pathname === '/buscar'
  if (!q && !enBuscar) return
  const url = new URL('/buscar', location.origin)
  if (q) url.searchParams.set('q', q)
  const tipo = enBuscar && new URLSearchParams(location.search).get('tipo')
  if (tipo) url.searchParams.set('tipo', tipo)
  if (url.href !== location.href) ir(url, { historia: enBuscar ? 'replace' : 'push' })
}
campo.addEventListener('input', () => { clearTimeout(espera); espera = setTimeout(buscarYa, 220) })
formulario.addEventListener('submit', (e) => { e.preventDefault(); buscarYa(); campo.blur() })
addEventListener('keydown', (e) => {
  if (e.key !== '/' || e.ctrlKey || e.metaKey || e.target.closest('input, textarea, select, dialog')) return
  e.preventDefault()
  campo.focus()
  campo.select()
})

/* ---------- Cuenta ---------- */

const cuenta = document.getElementById('cuenta')
function pintarCuenta() {
  const u = sesion.usuario
  cuenta.innerHTML = html`${u
    ? html`<button type="button" class="yo" popovertarget="menu-cuenta" aria-label="Cuenta de ${u.nombre}">${u.nombre[0].toUpperCase()}</button>
      <div id="menu-cuenta" popover class="menu"><strong>${u.nombre}</strong><a href="/videoteca">Mi videoteca</a><button type="button" class="instalar">Instalar la app</button><button type="button" id="salir">Cerrar sesión</button></div>`
    : html`<button type="button" class="boton" id="entrar">Entrar</button>`}`
}
cuenta.addEventListener('click', (e) => {
  if (e.target.id === 'entrar') pedirAcceso()
  if (e.target.id === 'salir') salir()
  if (e.target.closest('.menu a, .menu button')) document.getElementById('menu-cuenta')?.hidePopover()
})
let quienEra
document.addEventListener('sesion', () => {
  if (quienEra !== sesion.usuario?.nombre || !cuenta.firstElementChild) pintarCuenta()
  quienEra = sesion.usuario?.nombre
})

// Con copia se arranca ya; sin ella se espera un momento a saber quién es, pero no a que despierte el servidor
const alDia = cargarSesion().catch(() => { if (!cuenta.firstElementChild) pintarCuenta() })
if (!recuperarCopia()) await Promise.race([alDia, new Promise((ok) => setTimeout(ok, 1500))])
if (!cuenta.firstElementChild) pintarCuenta()
ir(location.href, { historia: 'replace' })
