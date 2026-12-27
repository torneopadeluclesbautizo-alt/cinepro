import { pedir } from '../api.js'
import { cuantos, html, icono, img, nota, vacio } from '../ui.js'
import { primeraPagina, rejilla } from '../rejilla.js'
import { guardarFiltros, sesion } from '../sesion.js'

const ruta = (url) => `/api/explorar${url.search}`
const ESTE_ANIO = new Date().getFullYear()
const conjunto = (q, k) => new Set((q.get(k) ?? '').split(',').filter(Boolean))

export async function cargar({ url, atras }) {
  // Sin filtros en la dirección, se recuperan los últimos que guardó esta persona
  if (!url.search && !atras && sesion.usuario?.filtros) url.search = sesion.usuario.filtros
  const [catalogo, datos] = await Promise.all([pedir('/api/catalogo'), primeraPagina(ruta(url), atras)])
  return { url, catalogo, datos }
}

const casilla = (nombre, x, marcados, contenido) => html`
  <label class="${contenido ? 'logo-opcion' : 'chip'}" title="${x.nombre}"><input type="checkbox" name="${nombre}" value="${x.id}" ${marcados.has(String(x.id)) ? 'checked' : ''}>${contenido ?? x.nombre}</label>`

const generos = (catalogo, tipo, marcados) => html`${catalogo.generos[tipo].map((g) => casilla('genero', g, marcados))}`

export const pintar = ({ url, catalogo }) => {
  const q = url.searchParams
  const tipo = q.get('tipo') === 'tv' ? 'tv' : 'movie'
  return {
    titulo: 'Explorar',
    html: html`
      <div class="pagina explorar">
        <div class="pagina-cabeza"><h1>Explorar</h1><p class="dato" id="total" role="status"></p>
          <label class="orden">Ordenar por <select name="orden" form="filtros">
            ${[['', 'Más populares'], ['valoradas', 'Mejor valoradas'], ['recientes', 'Más recientes']].map(([v, t]) => html`<option value="${v}" ${v === (q.get('orden') ?? '') ? 'selected' : ''}>${t}</option>`)}
          </select></label></div>
        <details class="filtros-caja">
          <summary class="boton">${icono('explorar')}Filtros</summary>
          <form id="filtros">
            <fieldset class="segmentos"><legend class="oculto">Tipo</legend>
              ${[['movie', 'Películas'], ['tv', 'Series']].map(([v, t]) => html`<label><input type="radio" name="tipo" value="${v}" ${v === tipo ? 'checked' : ''}><span>${t}</span></label>`)}</fieldset>
            <fieldset><legend>Dónde verla</legend><div class="opciones">${catalogo.plataformas.map((p) =>
              casilla('plataforma', p, conjunto(q, 'plataforma'), html`<img src="${img(p.logo, 'w92')}" alt="${p.nombre}" width="44" height="44">`))}</div></fieldset>
            <fieldset><legend>Género</legend><div class="opciones" id="generos">${generos(catalogo, tipo, conjunto(q, 'genero'))}</div></fieldset>
            <fieldset><legend>Año</legend><div class="anios">
              <label>Desde<input type="number" name="desde" min="1900" max="${ESTE_ANIO + 1}" placeholder="1900" value="${q.get('desde')}"></label>
              <label>Hasta<input type="number" name="hasta" min="1900" max="${ESTE_ANIO + 1}" placeholder="${ESTE_ANIO}" value="${q.get('hasta')}"></label></div></fieldset>
            <fieldset><legend>Nota mínima</legend><div class="nota-min">
              <input type="range" name="nota" min="0" max="9" step="0.5" value="${q.get('nota') ?? 0}" aria-label="Nota mínima"><output></output></div></fieldset>
          </form>
        </details>
        <div class="explorar-lista"><div class="activos" id="activos"></div><div id="resultados"></div></div>
      </div>`,
  }
}

export function montar(main, { url, catalogo, datos }) {
  const form = main.querySelector('#filtros')
  // El filtro recuperado pasa a la dirección, para que se pueda compartir y volver con "atrás"
  if (url.search !== location.search) history.replaceState(history.state, '', url)

  const caja = main.querySelector('.filtros-caja')
  const ancha = matchMedia('(min-width: 960px)')
  const abrir = () => { caja.open = ancha.matches }
  abrir()
  ancha.addEventListener('change', abrir)

  const lista = rejilla(main.querySelector('#resultados'), ruta(url), datos, {
    vacio: () => vacio('Ningún título cumple todo eso', 'Quita algún filtro o amplía los años.'),
    alCargar: (d) => { main.querySelector('#total').textContent = d.total ? cuantos(d.total, 'título', 'títulos') : '' },
  })

  const consulta = () => {
    const f = new FormData(form)
    const q = new URLSearchParams()
    if (f.get('tipo') === 'tv') q.set('tipo', 'tv')
    for (const k of ['genero', 'plataforma']) if (f.has(k)) q.set(k, f.getAll(k).join(','))
    for (const k of ['desde', 'hasta', 'orden']) if (f.get(k)) q.set(k, f.get(k))
    if (Number(f.get('nota'))) q.set('nota', f.get('nota'))
    // Las comas se dejan legibles en la dirección
    const texto = q.toString().replaceAll('%2C', ',')
    return texto && `?${texto}`
  }

  function resumen() {
    const n = Number(form.nota.value)
    form.querySelector('output').textContent = n ? nota(n) : 'Cualquiera'
    const chips = [...form.querySelectorAll('input[type=checkbox]:checked')].map((i) => [`${i.name}:${i.value}`, i.closest('label').title])
    if (form.desde.value) chips.push(['desde', `Desde ${form.desde.value}`])
    if (form.hasta.value) chips.push(['hasta', `Hasta ${form.hasta.value}`])
    if (n) chips.push(['nota', `Nota ${nota(n)} o más`])
    main.querySelector('#activos').innerHTML = html`${chips.map(([k, t]) => html`<button type="button" class="chip quitar" data-quitar="${k}" aria-label="Quitar filtro ${t}">${t}${icono('cerrar')}</button>`)}
      ${chips.length > 0 && html`<button type="button" class="texto" data-quitar="todo">Limpiar filtros</button>`}`
    caja.querySelector('summary').lastChild.textContent = chips.length ? `Filtros (${chips.length})` : 'Filtros'
  }

  function aplicar() {
    if (!form.checkValidity()) return
    const search = consulta()
    resumen()
    if (search === location.search) return
    history.replaceState({ y: 0 }, '', `/explorar${search}`)
    guardarFiltros(search)
    lista.mostrar(`/api/explorar${search}`)
  }

  let espera
  form.onsubmit = (e) => { e.preventDefault(); aplicar() }
  main.querySelector('.explorar').addEventListener('input', (e) => {
    if (e.target.name === 'tipo') main.querySelector('#generos').innerHTML = generos(catalogo, e.target.value, new Set())
    if (e.target.name === 'nota') resumen()
    clearTimeout(espera)
    espera = setTimeout(aplicar, 250)
  })
  main.querySelector('#activos').onclick = (e) => {
    const k = e.target.closest('[data-quitar]')?.dataset.quitar
    if (!k) return
    const [nombre, valor] = k.split(':')
    for (const i of form.querySelectorAll('input:not([type=radio])')) {
      if (k !== 'todo' && (i.name !== nombre || (valor && i.value !== valor))) continue
      if (i.type === 'checkbox') i.checked = false
      else i.value = i.type === 'range' ? 0 : ''
    }
    aplicar()
    form.closest('.explorar').querySelector('h1').scrollIntoView({ block: 'nearest' })
  }
  resumen()

  return () => { clearTimeout(espera); lista.parar(); ancha.removeEventListener('change', abrir) }
}
