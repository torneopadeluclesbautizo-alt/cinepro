/* ---------- Plantillas ---------- */

class Seguro {
  constructor(t) { this.t = t }
  toString() { return this.t }
}
const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }
const pasar = (v) =>
  v instanceof Seguro ? v.t
    : Array.isArray(v) ? v.map(pasar).join('')
      : v == null || v === false ? ''
        : String(v).replace(/[&<>"']/g, (c) => ESCAPES[c])

/** Plantilla HTML que escapa todo valor, salvo el que venga de otra html`` */
export const html = (partes, ...valores) => new Seguro(partes.reduce((s, p, i) => s + pasar(valores[i - 1]) + p))

const TRAZOS = {
  buscar: '<circle cx="11" cy="11" r="6.500"/><path d="m16 16 4.500 4.500"/>',
  pendiente: '<path d="M6.500 4h11v16.500L12 16l-5.500 4.500z"/>',
  favorito: '<path d="M12 20S4 15.200 4 9.300A4.300 4.300 0 0 1 12 7.200a4.300 4.300 0 0 1 8 2.100C20 15.200 12 20 12 20z"/>',
  visto: '<path d="m4.500 12.500 5 5 10-11"/>',
  play: '<path d="M8 5.200v13.600L18.800 12z" fill="currentColor"/>',
  cerrar: '<path d="m6 6 12 12M18 6 6 18"/>',
  izquierda: '<path d="m14.500 5.500-6.500 6.500 6.500 6.500"/>',
  derecha: '<path d="m9.500 5.500 6.500 6.500-6.500 6.500"/>',
  casa: '<path d="M4 11.500 12 5l8 6.500V20h-5.500v-5.500h-5V20H4z"/>',
  explorar: '<path d="M4 7h9m5 0h2M4 17h2m5 0h9"/><circle cx="15.500" cy="7" r="2.500"/><circle cx="8.500" cy="17" r="2.500"/>',
  videoteca: '<path d="M4.500 4.500h4v15h-4zM8.500 4.500h4v15h-4zM14 5.600l3.800-1 3.700 14.300-3.800 1z"/>',
  persona: '<circle cx="12" cy="8.500" r="3.800"/><path d="M4.500 20c.8-4 3.700-5.800 7.500-5.800s6.700 1.800 7.500 5.800"/>',
  estrella: '<path d="m12 4 2.400 5.200 5.600.6-4.200 3.800 1.200 5.600-5-2.900-5 2.900 1.200-5.600L4 9.800l5.600-.6z" fill="currentColor"/>',
}
export const icono = (n) => new Seguro(`<svg class="icono" viewBox="0 0 24 24" aria-hidden="true">${TRAZOS[n]}</svg>`)

/* ---------- Datos a texto ---------- */

export const img = (ruta, ancho) => `https://image.tmdb.org/t/p/${ancho}${ruta}`
export const enlace = (x) => `/${{ movie: 'pelicula', tv: 'serie', person: 'persona' }[x.tipo]}/${x.id}`
export const nota = (n) => n.toLocaleString('es-ES', { minimumFractionDigits: 1, maximumFractionDigits: 1 })
export const cuantos = (n, uno, varios) => `${n.toLocaleString('es-ES')} ${n === 1 ? uno : varios}`
const tipoTexto = (x) => (x.tipo === 'tv' ? 'Serie' : 'Película')

/* ---------- Color de cada película ---------- */

function aOklch(r, g, b) {
  const l = [r, g, b].map((v) => ((v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
  const L = Math.cbrt(0.4122214708 * l[0] + 0.5363325363 * l[1] + 0.0514459929 * l[2])
  const M = Math.cbrt(0.2119034982 * l[0] + 0.6806995451 * l[1] + 0.1073969566 * l[2])
  const S = Math.cbrt(0.0883024619 * l[0] + 0.2817188376 * l[1] + 0.6299787005 * l[2])
  const a = 1.9779984951 * L - 2.428592205 * M + 0.4505937099 * S
  const bb = 0.0259040371 * L + 0.7827717662 * M - 0.808675766 * S
  return { l: 0.2104542553 * L + 0.793617785 * M - 0.0040720468 * S, c: Math.hypot(a, bb), h: (Math.atan2(bb, a) * 180) / Math.PI + (bb < 0 ? 360 : 0) }
}

const lienzo = document.createElement('canvas').getContext('2d', { willReadFrequently: true })
lienzo.canvas.width = 16
lienzo.canvas.height = 24

/** Tono dominante de una imagen ya cargada: gana la familia de color con más saturación acumulada. */
export function tinteDe(imagen) {
  lienzo.clearRect(0, 0, 16, 24)
  try {
    lienzo.drawImage(imagen, 0, 0, 16, 24)
    const px = lienzo.getImageData(0, 0, 16, 24).data
    const familias = Array.from({ length: 12 }, () => ({ peso: 0, l: 0, c: 0, h: 0 }))
    for (let i = 0; i < px.length; i += 4) {
      const { l, c, h } = aOklch(px[i], px[i + 1], px[i + 2])
      if (px[i + 3] < 128 || l < 0.15 || l > 0.95) continue
      const f = familias[Math.floor(h / 30) % 12]
      f.peso += c; f.l += l * c; f.c += c * c; f.h += h * c
    }
    const f = familias.reduce((a, b) => (b.peso > a.peso ? b : a))
    if (f.peso < 0.5) return { l: 0.4, c: 0.01, h: 220 }
    return { l: f.l / f.peso, c: Math.min(f.c / f.peso, 0.17), h: f.h / f.peso }
  } catch {
    return null
  }
}

let tonoActual = 205
/** Tiñe toda la página. Gira por el camino corto del círculo de color. */
export function teñir({ h, c } = { h: 205, c: 0.09 }) {
  tonoActual += ((h - tonoActual + 540) % 360) - 180
  document.documentElement.style.setProperty('--h', tonoActual.toFixed(1))
  document.documentElement.style.setProperty('--c', c.toFixed(3))
}

// Cada carátula colorea el lomo de su propia caja al cargar
document.addEventListener('load', (e) => {
  if (!e.target.matches?.('img[data-tinte]')) return
  const caja = e.target.closest('.caja')
  const t = tinteDe(e.target)
  if (!t) return
  const claro = t.l > 0.64
  caja.style.setProperty('--lh', t.h.toFixed(0))
  caja.style.setProperty('--lc', t.c.toFixed(3))
  caja.style.setProperty('--ll', claro ? 0.8 : Math.min(0.46, Math.max(0.3, t.l)).toFixed(2))
  caja.style.setProperty('--lt', claro ? 0.2 : 0.97)
  caja.tinte = t
  caja.dispatchEvent(new CustomEvent('tinte', { bubbles: true }))
}, true)

document.addEventListener('error', (e) => {
  if (e.target.matches?.('.caja img')) e.target.remove()
}, true)

/* ---------- Piezas ---------- */

/** La caja de DVD: carátula y lomo en 3D. Es la pieza de toda la web. */
export const caja = (x, ancho = 'w342', { lomo = '', perezosa = true } = {}) => html`
  <span class="caja">
    <span class="caja-3d">
      <span class="caja-lomo" aria-hidden="true"><b>${x.titulo}</b><i>${lomo || x.anio}</i></span>
      <span class="caja-cara">
        <span class="caja-sin" aria-hidden="true">${x.titulo}</span>
        ${x.poster && html`<img data-tinte crossorigin="anonymous" src="${img(x.poster, ancho)}" alt="" ${perezosa ? 'loading=lazy' : ''} decoding="async">`}
      </span>
    </span>
  </span>`

export const LISTAS = {
  pendiente: { corto: 'Pendiente', poner: 'Guardar en pendientes', quitar: 'Quitar de pendientes', hecho: 'Guardada en pendientes' },
  favorito: { corto: 'Favorita', poner: 'Añadir a favoritas', quitar: 'Quitar de favoritas', hecho: 'Añadida a favoritas' },
  visto: { corto: 'Vista', poner: 'Marcar como vista', quitar: 'Quitar de vistas', hecho: 'Marcada como vista' },
}

/** Botón de lista. sesion.js pone y mantiene su estado en todas las copias a la vez. */
export const botonLista = (x, lista, conTexto = false) => html`
  <button type="button" class="${conTexto ? 'boton' : 'redondo'} marcar" data-lista="${lista}" data-ref="${x.tipo}:${x.id}" data-nombre="${x.titulo}"
    aria-pressed="false" ${conTexto ? '' : html`aria-label="${LISTAS[lista].poner}: ${x.titulo}" title="${LISTAS[lista].poner}"`}>
    ${icono(lista)}${conTexto && LISTAS[lista].corto}
  </button>`

export const tarjeta = (x) =>
  x.tipo === 'person'
    ? html`<article class="tarjeta persona"><a href="${enlace(x)}">
        <span class="retrato">${x.foto ? html`<img src="${img(x.foto, 'w342')}" alt="" loading="lazy" decoding="async">` : icono('persona')}</span>
        <span class="tarjeta-titulo">${x.titulo}</span>
        ${x.papel && html`<span class="dato">${PAPELES[x.papel] ?? x.papel}</span>`}</a></article>`
    : html`<article class="tarjeta">
        <a href="${enlace(x)}">${caja(x)}
          <span class="tarjeta-titulo">${x.titulo}</span>
          <span class="dato">${[tipoTexto(x), x.anio].filter(Boolean).join(', ')}${x.nota > 0 && html`<span class="nota">${icono('estrella')}${nota(x.nota)}</span>`}</span>
        </a>
        ${botonLista(x, 'pendiente')}
      </article>`
const PAPELES = { Acting: 'Interpretación', Directing: 'Dirección', Writing: 'Guion', Production: 'Producción' }

export const fila = (titulo, items, { mas } = {}) => items.length > 0 && html`
  <section class="fila">
    <div class="fila-cabeza">
      <h2>${titulo}</h2>
      ${mas && html`<a class="mas" href="${mas}">Ver todas</a>`}
      <div class="flechas"><button type="button" class="redondo" data-mover="-1" aria-label="Anteriores en ${titulo}">${icono('izquierda')}</button>
      <button type="button" class="redondo" data-mover="1" aria-label="Siguientes en ${titulo}">${icono('derecha')}</button></div>
    </div>
    <div class="carril">${items.map(tarjeta)}</div>
  </section>`

document.addEventListener('click', (e) => {
  const b = e.target.closest('[data-mover]')
  if (!b) return
  const carril = b.closest('.fila').querySelector('.carril')
  carril.scrollBy({ left: b.dataset.mover * carril.clientWidth * 0.85, behavior: 'smooth' })
})

export const vacio = (titulo, texto, accion) => html`<div class="vacio"><h2>${titulo}</h2><p>${texto}</p>${accion}</div>`

export function avisar(texto, accion) {
  const caja = document.getElementById('avisos')
  const p = document.createElement('p')
  p.textContent = texto
  if (accion) {
    const b = Object.assign(document.createElement('button'), { type: 'button', textContent: accion.texto })
    b.onclick = () => { p.remove(); accion.hacer() }
    p.append(b)
  }
  caja.replaceChildren(p)
  setTimeout(() => p.remove(), 5000)
}
