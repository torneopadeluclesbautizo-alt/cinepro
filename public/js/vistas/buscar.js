import { cuantos, html, vacio } from '../ui.js'
import { primeraPagina, rejilla } from '../rejilla.js'

const TIPOS = [['', 'Todo'], ['movie', 'Películas'], ['tv', 'Series'], ['person', 'Personas']]
const ruta = (url) => `/api/buscar${url.search || '?q='}`
let resultados

export const cargar = async ({ url, atras }) => ({ url, datos: await primeraPagina(ruta(url), atras) })

export const pintar = () => ({
  titulo: 'Buscar',
  html: html`<div class="pagina"><div class="pagina-cabeza"><h1 id="consulta"></h1><p class="dato" id="total" role="status"></p></div>
    <nav class="pestanas" id="tipos" aria-label="Tipo de resultado"></nav><div id="resultados"></div></div>`,
})

function cabecera(url) {
  const q = url.searchParams.get('q') ?? ''
  const tipo = url.searchParams.get('tipo') ?? ''
  document.getElementById('consulta').textContent = q || 'Busca lo que quieras ver'
  document.getElementById('tipos').innerHTML = html`${q && TIPOS.map(([v, t]) => html`<a href="/buscar?${new URLSearchParams({ q, ...(v && { tipo: v }) })}" ${v === tipo ? html`aria-current="true"` : ''}>${t}</a>`)}`
}

export function montar(main, { url, datos }) {
  document.getElementById('q').value = url.searchParams.get('q') ?? ''
  cabecera(url)
  resultados = rejilla(main.querySelector('#resultados'), ruta(url), datos, {
    vacio: () => {
      const q = new URLSearchParams(location.search).get('q')
      return q
        ? vacio(`Nada con «${q}»`, 'Prueba con menos palabras, o con el título original.')
        : vacio('Empieza a escribir arriba', 'Los resultados salen mientras escribes: un título, un actor, una directora.')
    },
    alCargar: (d) => { main.querySelector('#total').textContent = d.total ? cuantos(d.total, 'resultado', 'resultados') : '' },
  })
  return () => resultados.parar()
}

export function actualizar(url) {
  cabecera(url)
  resultados.mostrar(ruta(url))
}
