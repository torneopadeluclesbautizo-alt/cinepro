import { estanteria } from '../estanteria.js'
import { pedirAcceso, sesion } from '../sesion.js'
import { html, vacio } from '../ui.js'

const LISTAS = [
  ['pendiente', 'Pendientes', 'Aún no has apartado nada', 'Pulsa el marcador de cualquier título y te esperará aquí.'],
  ['favorito', 'Favoritas', 'Todavía no hay favoritas', 'Entra en una ficha y pulsa Favorita en las que volverías a ver.'],
  ['visto', 'Vistas', 'No has marcado ninguna vista', 'Al marcar un título como visto sale de pendientes y pasa a esta balda.'],
]

export const cargar = ({ url }) => ({ lista: LISTAS.find(([k]) => k === url.searchParams.get('lista')) ?? LISTAS[0] })

export const pintar = () => ({ titulo: 'Mi videoteca', html: html`<div class="pagina videoteca"></div>` })

export function montar(main, { lista }) {
  const raiz = main.firstElementChild
  const [clave, , titulo, texto] = lista
  let parar
  let antes

  function repintar() {
    const todos = [...sesion.guardados.values()]
    const items = todos.filter((x) => x[clave])
    // Volver a la pestaña refresca la sesión: si nada ha cambiado, no se toca la estantería
    const firma = JSON.stringify([sesion.usuario?.nombre, todos])
    if (firma === antes) return
    antes = firma
    parar?.()
    parar = null
    if (!sesion.usuario) {
      raiz.innerHTML = html`<h1 class="oculto">Mi videoteca</h1>${vacio('Tu videoteca te espera', 'Crea una cuenta para guardar lo que quieres ver, lo que ya has visto y lo que volverías a ver.', html`<button type="button" class="boton lleno">Entrar o crear cuenta</button>`)}`
      raiz.querySelector('button').onclick = () => pedirAcceso()
      return
    }
    raiz.innerHTML = html`<div class="pagina-cabeza"><h1>Mi videoteca</h1></div>
      <nav class="pestanas" aria-label="Listas">${LISTAS.map(([k, t]) => html`<a href="/videoteca${k === 'pendiente' ? '' : `?lista=${k}`}" ${k === clave ? html`aria-current="true"` : ''}>${t} <span>${todos.filter((x) => x[k]).length}</span></a>`)}</nav>
      ${items.length ? html`<div class="estanteria"></div>` : vacio(titulo, texto, html`<a class="boton lleno" href="/explorar">Explorar títulos</a>`)}`
    if (items.length) parar = estanteria(raiz.querySelector('.estanteria'), items, { botones: true })
  }
  repintar()
  document.addEventListener('sesion', repintar)
  return () => { parar?.(); document.removeEventListener('sesion', repintar) }
}
