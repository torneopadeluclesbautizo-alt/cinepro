import { pedir } from '../api.js'
import { estanteria } from '../estanteria.js'
import { sesion } from '../sesion.js'
import { botonLista, enlace, fila, html, icono, img, nota, teñir } from '../ui.js'

const DECADAS = [1960, 1970, 1980, 1990, 2000, 2010, 2020]
const decada = (d) => `/explorar?desde=${d}&hasta=${d + 9}&orden=valoradas`

export async function cargar() {
  const [datos, catalogo] = await Promise.all([pedir('/api/inicio'), pedir('/api/catalogo')])
  return { ...datos, plataformas: catalogo.plataformas }
}

const pendientes = () => fila('Tus pendientes', [...sesion.guardados.values()].filter((x) => x.pendiente).slice(0, 20), { mas: '/videoteca' })

export const pintar = (d) => ({
  html: html`
    <section class="escaparate" aria-labelledby="hoy">
      <h1 class="escaparate-hoy" id="hoy">Lo más visto hoy</h1>
      <div class="escaparate-info" id="info"></div>
      <div class="estanteria grande" id="hoy-estanteria"></div>
    </section>

    <div id="pendientes">${pendientes()}</div>
    ${fila('En cines en España', d.cines)}

    <section class="decadas" aria-labelledby="decadas-t">
      <div class="decadas-cabeza">
        <h2 id="decadas-t">Las mejores de los <output id="decada-n"></output></h2>
        <a class="mas" id="decada-mas">Ver todas</a>
      </div>
      <div class="decadas-botones" role="group" aria-label="Década">
        ${DECADAS.map((n) => html`<button type="button" data-decada="${n}">${n < 2000 ? n - 1900 : n}</button>`)}
      </div>
      <div class="estanteria" id="decadas-estanteria"></div>
    </section>

    ${fila('Series de la semana', d.series, { mas: '/explorar?tipo=tv' })}

    <section class="plataformas" aria-labelledby="plat-t">
      <h2 id="plat-t">¿Qué tienes contratado?</h2>
      <p>Elige una plataforma y mira qué hay esta noche.</p>
      <ul>${d.plataformas.map((p) => html`<li><a href="/explorar?plataforma=${p.id}"><img src="${img(p.logo, 'w154')}" alt="" loading="lazy" width="64" height="64"><span>${p.nombre}</span></a></li>`)}</ul>
    </section>

    <section class="podio" aria-labelledby="podio-t">
      <h2 id="podio-t">Las diez mejor valoradas de la historia</h2>
      <ol>${d.valoradas.map((x) => html`<li><a href="${enlace(x)}">
        <span class="podio-foto">${x.fondo && html`<img src="${img(x.fondo, 'w780')}" alt="" loading="lazy" decoding="async">`}</span>
        <span class="podio-titulo">${x.titulo}</span><span class="dato">${x.anio}<span class="nota">${icono('estrella')}${nota(x.nota)}</span></span></a></li>`)}</ol>
    </section>`,
})

export function montar(main, d) {
  const info = main.querySelector('#info')
  const fondo = document.getElementById('fondo')
  const parar = []

  function presentar(x, puesto) {
    info.innerHTML = html`
      <h2 class="escaparate-titulo">${x.logo
        ? html`<img class="logo" crossorigin="anonymous" src="${img(x.logo, 'w500')}" alt="${x.titulo}">`
        : x.titulo}</h2>
      <p class="dato">${x.tipo === 'tv' ? 'Serie' : 'Película'}, ${x.anio}${x.nota > 0 && html`<span class="nota">${icono('estrella')}${nota(x.nota)}</span>`}</p>
      <p class="sinopsis">${x.sinopsis}</p>
      <div class="acciones"><a class="boton lleno" href="${enlace(x)}">Ver ficha</a>${botonLista(x, 'pendiente', true)}</div>`
    comprobarLogo(info.querySelector('.logo'), x.titulo)
    info.dispatchEvent(new CustomEvent('colocada', { bubbles: true }))
    ponerFondo(fondo, x.fondo)
    const caja = puesto.querySelector('.caja')
    if (caja.tinte) teñir(caja.tinte)
  }
  const grande = main.querySelector('#hoy-estanteria')
  grande.addEventListener('tinte', (e) => { if (e.target.closest('.abierto')) teñir(e.target.tinte) })
  parar.push(estanteria(grande, d.tendencias, { alAbrir: presentar, principal: true, numerada: true, unaBalda: true, ancho: 'w500' }))

  let pararDecada
  let turno = 0
  async function abrirDecada(n) {
    const mio = ++turno
    main.querySelectorAll('[data-decada]').forEach((b) => { b.ariaPressed = Number(b.dataset.decada) === n })
    main.querySelector('#decada-n').textContent = n < 2000 ? n - 1900 : n
    main.querySelector('#decada-mas').href = decada(n)
    const raiz = main.querySelector('#decadas-estanteria')
    try {
      const { items } = await pedir(`/api${decada(n)}`)
      if (mio !== turno) return
      pararDecada?.()
      pararDecada = estanteria(raiz, items, { unaBalda: true })
    } catch (e) {
      if (mio === turno) raiz.innerHTML = html`<p role="alert">${e.message}</p>`
    }
  }
  main.querySelector('.decadas-botones').onclick = (e) => e.target.dataset.decada && abrirDecada(Number(e.target.dataset.decada))
  abrirDecada(1990)

  const repintar = () => {
    const zona = main.querySelector('#pendientes')
    zona.innerHTML = html`${pendientes()}`
    zona.dispatchEvent(new CustomEvent('colocada', { bubbles: true }))
  }
  document.addEventListener('sesion', repintar)
  return () => {
    turno = -1
    pararDecada?.()
    parar.forEach((f) => f())
    document.removeEventListener('sesion', repintar)
  }
}

/** Cambia el fondo con un fundido; la imagen vieja se queda hasta que la nueva está lista. */
export function ponerFondo(fondo, ruta) {
  if (!ruta) return fondo.replaceChildren()
  const nueva = Object.assign(new Image(), { src: img(ruta, innerWidth > 900 ? 'w1280' : 'w780'), alt: '' })
  fondo.ultima = nueva
  nueva.decode().then(() => {
    if (fondo.ultima !== nueva) return
    const viejas = [...fondo.children]
    fondo.append(nueva)
    nueva.animate([{ opacity: 0, scale: 1.04 }, { opacity: 1, scale: 1 }], { duration: 700, easing: 'cubic-bezier(.16,1,.3,1)' })
      .finished.then(() => viejas.forEach((v) => v.remove()), () => {})
  }, () => {})
}

/** Algunos logos son negros, pensados para fondo blanco: en ese caso se escribe el título. */
export function comprobarLogo(logo, texto) {
  if (!logo) return
  const escribir = () => logo.replaceWith(texto)
  logo.onerror = escribir
  logo.onload = () => {
    const c = document.createElement('canvas')
    c.width = 60
    c.height = 24
    const ctx = c.getContext('2d')
    ctx.drawImage(logo, 0, 0, 60, 24)
    const px = ctx.getImageData(0, 0, 60, 24).data
    let luz = 0
    let n = 0
    for (let i = 0; i < px.length; i += 4) if (px[i + 3] > 120) { luz += 0.21 * px[i] + 0.72 * px[i + 1] + 0.07 * px[i + 2]; n++ }
    if (!n || luz / n < 85) escribir()
  }
}
