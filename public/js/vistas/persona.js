import { pedir } from '../api.js'
import { html, icono, img, tarjeta } from '../ui.js'

export const cargar = ({ p }) => pedir(`/api/persona/${p[1]}`)

const fecha = (f) => new Date(`${f}T12:00`).toLocaleDateString('es-ES', { day: 'numeric', month: 'long', year: 'numeric' })

export const pintar = (d) => ({
  titulo: d.nombre,
  html: html`
    <article class="biografia">
      <span class="retrato">${d.foto ? html`<img src="${img(d.foto, 'h632')}" alt="${d.nombre}">` : icono('persona')}</span>
      <div>
        <h1>${d.nombre}</h1>
        ${d.nacimiento && html`<p class="dato">${fecha(d.nacimiento)}${d.muerte && html` – ${fecha(d.muerte)}`}${d.lugar && html`. ${d.lugar}`}</p>`}
        ${d.biografia && html`<p class="sinopsis">${d.biografia}</p>`}
      </div>
    </article>
    <section class="obra"><h2>Filmografía</h2>
      ${d.obra.length ? html`<div class="rejilla">${d.obra.map(tarjeta)}</div>` : html`<p>No hay títulos registrados.</p>`}</section>`,
})
