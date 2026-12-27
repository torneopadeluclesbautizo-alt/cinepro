import { botonLista, caja, enlace, html } from './ui.js'

const lomo = (x, i, opciones) => html`
  <li class="puesto" style="--i:${i}">
    <a href="${enlace(x)}" aria-label="${x.titulo}">${caja(x, opciones.ancho, { lomo: opciones.numerada ? String(i + 1) : '', perezosa: !opciones.principal })}</a>
    ${opciones.botones && html`<div class="puesto-botones">${['pendiente', 'favorito', 'visto'].map((l) => botonLista(x, l))}</div>`}
  </li>`

/**
 * Estantería de lomos. En cada balda hay siempre una caja abierta, así el ancho total no cambia
 * y nada salta: al abrir una se cierra la otra. Las medidas (--ancho, --grosor) salen del CSS.
 */
export function estanteria(raiz, items, { alAbrir, principal, numerada, botones, unaBalda, ancho = 'w342' } = {}) {
  let caben = 0

  function abrir(puesto) {
    const balda = puesto.parentElement
    const antes = balda.querySelector('.abierto')
    if (antes === puesto) return
    antes?.classList.remove('abierto')
    puesto.classList.add('abierto')
    alAbrir?.(items[puesto.dataset.n], puesto)
  }

  function colocar() {
    const estilo = getComputedStyle(raiz)
    const [a, g, s] = ['--ancho', '--grosor', '--hueco'].map((v) => parseFloat(estilo.getPropertyValue(v)))
    const abierta = a * 0.96 + g * 0.31 + 2 * s
    const n = Math.max(3, Math.floor((raiz.clientWidth - abierta) / (g + s)) + 1)
    if (n === caben) return
    caben = n
    const visibles = unaBalda ? items.slice(0, n) : items
    const baldas = []
    for (let i = 0; i < visibles.length; i += n) baldas.push(visibles.slice(i, i + n))
    raiz.innerHTML = html`${baldas.map((b, f) => html`<ol class="balda">${b.map((x, i) => lomo(x, i + f * n, { principal, numerada, botones, ancho }))}</ol>`)}`
    raiz.querySelectorAll('.puesto').forEach((p, i) => { p.dataset.n = i })
    raiz.querySelectorAll('.balda').forEach((b) => abrir(b.firstElementChild))
    raiz.dispatchEvent(new CustomEvent('colocada', { bubbles: true }))
  }

  let espera
  let yaAbierto = null
  raiz.onpointerover = (e) => {
    const p = e.pointerType === 'mouse' && e.target.closest('.puesto')
    clearTimeout(espera)
    if (p) espera = setTimeout(abrir, 70, p)
  }
  raiz.onpointerleave = () => clearTimeout(espera)
  raiz.onfocusin = (e) => abrir(e.target.closest('.puesto'))
  // Con el dedo no hay hover: el primer toque saca la caja, el segundo entra en la ficha
  raiz.onpointerdown = (e) => { yaAbierto = e.pointerType === 'mouse' || !!e.target.closest('.puesto.abierto') }
  raiz.onclick = (e) => {
    const p = e.target.closest('.puesto')
    if (p && e.target.closest('a') && yaAbierto === false) { e.preventDefault(); abrir(p) }
    yaAbierto = null
  }

  // Pasar el dedo por los lomos los va abriendo, como al repasar una estantería
  raiz.onpointermove = (e) => {
    if (e.pointerType === 'mouse') return
    const p = document.elementFromPoint(e.clientX, e.clientY)?.closest('.puesto')
    if (p && raiz.contains(p)) abrir(p)
  }

  const mirar = new ResizeObserver(colocar)
  mirar.observe(raiz)
  colocar()
  return () => { mirar.disconnect(); clearTimeout(espera) }
}
