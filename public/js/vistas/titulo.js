import { pedir } from '../api.js'
import { estanteria } from '../estanteria.js'
import { botonLista, caja, cuantos, fila, html, icono, img, nota, teñir } from '../ui.js'
import { comprobarLogo, ponerFondo } from './inicio.js'

export const cargar = ({ p }) => pedir(`/api/titulo/${p[1] === 'serie' ? 'tv' : 'movie'}/${p[2]}`)

const duracion = (m) => (m >= 60 ? `${Math.floor(m / 60)} h ${m % 60 ? `${m % 60} min` : ''}` : `${m} min`)

const MODOS = [['suscripcion', 'Con suscripción'], ['gratis', 'Gratis'], ['alquiler', 'Alquiler'], ['compra', 'Compra']]
function donde(d) {
  const hay = MODOS.filter(([k]) => d.donde[k].length)
  if (!hay.length) return html`<p>Ahora mismo no está en ninguna plataforma en España.</p>`
  return html`<dl class="donde">${hay.map(([k, t]) => html`<div><dt>${t}</dt><dd>${d.donde[k].map((p) => html`<img src="${img(p.logo, 'w92')}" alt="${p.nombre}" title="${p.nombre}" width="48" height="48">`)}</dd></div>`)}</dl>
    ${d.donde.enlace && html`<a class="mas" href="${d.donde.enlace}" target="_blank" rel="noopener">Precios y enlaces en TMDB</a>`}`
}

export const pintar = (d) => ({
  titulo: d.titulo,
  html: html`
    <article class="ficha">
      <div class="ficha-portada">${caja(d, 'w500', { perezosa: false })}</div>
      <div class="ficha-texto">
        <h1 class="ficha-titulo">${d.logo ? html`<img class="logo" crossorigin="anonymous" src="${img(d.logo, 'w500')}" alt="${d.titulo}">` : d.titulo}</h1>
        ${d.logo && html`<p class="ficha-nombre">${d.titulo}</p>`}
        <p class="dato">
          ${[d.anio, d.minutos && duracion(d.minutos), d.numTemporadas && cuantos(d.numTemporadas, 'temporada', 'temporadas')].filter(Boolean).join(', ')}
          ${d.nota > 0 && html`<span class="nota">${icono('estrella')}${nota(d.nota)}</span>`}
        </p>
        <div class="acciones">
          ${d.trailer && html`<button type="button" class="boton lleno" id="trailer">${icono('play')}Ver tráiler</button>`}
          ${['pendiente', 'favorito', 'visto'].map((l) => botonLista(d, l, true))}
        </div>
        ${d.lema && html`<p class="lema">${d.lema}</p>`}
        <p class="sinopsis">${d.sinopsis || 'Todavía no hay sinopsis en español.'}</p>
        <ul class="generos">${d.generos.map((g) => html`<li><a class="chip" href="/explorar?tipo=${d.tipo}&genero=${g.id}">${g.nombre}</a></li>`)}</ul>
        ${d.autores.length > 0 && html`<p>${d.tipo === 'tv' ? 'Creada por' : 'Dirigida por'} ${d.autores.map((a, i) => html`${i > 0 && ', '}<a class="subrayado" href="/persona/${a.id}">${a.nombre}</a>`)}</p>`}
      </div>
      <section class="ficha-donde"><h2>Dónde verla</h2>${donde(d)}</section>
    </article>
    ${fila('Reparto', d.reparto)}
    ${d.saga?.partes.length > 1 && html`<section class="saga"><h2>${d.saga.nombre}</h2><div class="estanteria" id="saga"></div></section>`}
    ${d.temporadas.length > 0 && html`<section class="temporadas"><h2>Temporadas</h2>
      <ul>${d.temporadas.map((t) => html`<li>
        ${t.poster ? html`<img src="${img(t.poster, 'w185')}" alt="" loading="lazy" width="80" height="120">` : html`<span class="sin-foto"></span>`}
        <div><h3>${t.nombre}</h3><p class="dato">${[t.anio, cuantos(t.episodios, 'episodio', 'episodios')].filter(Boolean).join(', ')}</p><p>${t.sinopsis}</p></div></li>`)}</ul></section>`}
    ${fila('Si te gusta, prueba con', d.parecidas)}`,
})

export function montar(main, d) {
  ponerFondo(document.getElementById('fondo'), d.fondo)
  comprobarLogo(main.querySelector('.logo'), d.titulo)
  const portada = main.querySelector('.ficha-portada')
  portada.addEventListener('tinte', (e) => teñir(e.target.tinte))
  // La caja sigue al puntero, como si la giraras en la mano
  portada.onpointermove = (e) => {
    if (e.pointerType !== 'mouse') return
    const r = portada.getBoundingClientRect()
    portada.style.setProperty('--giro', `${8 + (0.5 - (e.clientX - r.left) / r.width) * -44}deg`)
    portada.style.setProperty('--cabeceo', `${(0.5 - (e.clientY - r.top) / r.height) * 14}deg`)
  }
  portada.onpointerleave = () => { portada.style.removeProperty('--giro'); portada.style.removeProperty('--cabeceo') }

  const cine = document.getElementById('cine')
  main.querySelector('#trailer')?.addEventListener('click', () => {
    cine.innerHTML = html`<button type="button" class="redondo cerrar" aria-label="Cerrar tráiler">${icono('cerrar')}</button>
      <iframe src="https://www.youtube-nocookie.com/embed/${d.trailer}?autoplay=1&rel=0" title="Tráiler de ${d.titulo}" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`
    cine.showModal()
  })
  cine.onclick = (e) => { if (e.target === cine || e.target.closest('.cerrar')) cine.close() }
  cine.onclose = () => cine.replaceChildren()

  const saga = main.querySelector('#saga')
  const parar = saga && estanteria(saga, d.saga.partes, {})
  return () => { parar?.(); if (cine.open) cine.close() }
}
