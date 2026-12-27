import { pedir } from './api.js'
import { avisar, html, icono, LISTAS } from './ui.js'

export const sesion = { usuario: null, guardados: new Map() }

const ref = (x) => `${x.tipo}:${x.id}`
let alEntrar = null

// Copia en el dispositivo: la videoteca sale al instante aunque el servidor esté dormido o no haya red
const COPIA = 'cinepro-sesion'
function copiar() {
  try {
    if (sesion.usuario) localStorage.setItem(COPIA, JSON.stringify({ usuario: sesion.usuario, guardados: [...sesion.guardados.values()] }))
    else localStorage.removeItem(COPIA)
  } catch {} // Sin espacio o en modo privado: se sigue sin copia
}
export function recuperarCopia() {
  try {
    const copia = JSON.parse(localStorage.getItem(COPIA))
    if (copia) recibir(copia)
    return !!copia
  } catch {
    return false
  }
}

function recibir({ usuario, guardados }) {
  sesion.usuario = usuario
  sesion.guardados = new Map(guardados.map((x) => [ref(x), x]))
  anunciar()
}
const anunciar = () => {
  copiar()
  pintarMarcas(document)
  document.dispatchEvent(new Event('sesion'))
}

export const cargarSesion = () => pedir('/api/yo').then(recibir)

// Al volver a la pestaña se recoge lo guardado desde otra pestaña u otro dispositivo
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) cargarSesion().catch(() => {})
})

/* ---------- Listas ---------- */

export function pintarMarcas(raiz) {
  for (const b of raiz.querySelectorAll('.marcar')) {
    const puesto = !!sesion.guardados.get(b.dataset.ref)?.[b.dataset.lista]
    b.ariaPressed = puesto
    if (b.classList.contains('redondo')) {
      const texto = LISTAS[b.dataset.lista][puesto ? 'quitar' : 'poner']
      b.title = texto
      b.ariaLabel = `${texto}: ${b.dataset.nombre}`
    }
  }
}
document.addEventListener('colocada', (e) => pintarMarcas(e.target))

async function marcar(clave, nombre, lista, activo) {
  try {
    const fila = await pedir(`/api/guardados/${clave.replace(':', '/')}`, { metodo: 'PUT', cuerpo: { lista, activo } })
    sesion.guardados.delete(clave)
    // Lo último tocado va delante, igual que en el servidor
    if (fila) sesion.guardados = new Map([[clave, fila], ...sesion.guardados])
    anunciar()
    avisar(activo ? `${LISTAS[lista].hecho}: ${nombre}` : `Fuera de ${LISTAS[lista].quitar.split(' de ')[1]}: ${nombre}`,
      activo ? null : { texto: 'Deshacer', hacer: () => marcar(clave, nombre, lista, true) })
  } catch (e) {
    pintarMarcas(document)
    if (e.estado !== 401) return avisar(e.message)
    recibir({ usuario: null, guardados: [] })
    pedirAcceso(`Tu sesión ha caducado. Entra para guardar ${nombre}.`, () => marcar(clave, nombre, lista, activo))
  }
}

document.addEventListener('click', (e) => {
  const b = e.target.closest('.marcar')
  if (!b) return
  const { ref: clave, nombre, lista } = b.dataset
  if (!sesion.usuario) return pedirAcceso(`Entra para guardar ${nombre} en tu videoteca.`, () => marcar(clave, nombre, lista, true))
  const activo = b.ariaPressed !== 'true'
  // El botón responde al instante; si el servidor falla, pintarMarcas lo devuelve a su sitio
  b.ariaPressed = activo
  if (activo) b.querySelector('.icono').animate(
    [{ transform: 'scale(.6) rotate(-14deg)' }, { transform: 'none' }],
    { duration: matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 420, easing: 'cubic-bezier(.16,1,.3,1)' })
  marcar(clave, nombre, lista, activo)
})

let esperaFiltros
export function guardarFiltros(filtros) {
  if (!sesion.usuario) return
  sesion.usuario.filtros = filtros
  clearTimeout(esperaFiltros)
  esperaFiltros = setTimeout(() => pedir('/api/filtros', { metodo: 'PUT', cuerpo: { filtros } }).catch(() => {}), 500)
}

/* ---------- Entrar y salir ---------- */

const dialogo = document.getElementById('acceso')

export function pedirAcceso(motivo = 'Guarda pendientes, favoritas y vistas, y encuéntralas en cualquier dispositivo.', despues = null) {
  alEntrar = despues
  pintarAcceso(motivo, false)
  dialogo.showModal()
}

function pintarAcceso(motivo, nueva) {
  dialogo.innerHTML = html`
    <button type="button" class="redondo cerrar" aria-label="Cerrar">${icono('cerrar')}</button>
    <h2 id="acceso-titulo">${nueva ? 'Crea tu videoteca' : 'Entra en tu videoteca'}</h2>
    <p>${motivo}</p>
    <form>
      <label>Usuario<input name="nombre" required minlength="3" maxlength="24" autocomplete="username" autofocus></label>
      <label>Contraseña<input name="clave" type="password" required minlength="8" maxlength="200" autocomplete="${nueva ? 'new-password' : 'current-password'}">
        ${nueva && html`<small>Mínimo 8 caracteres. No se puede recuperar, apúntala.</small>`}</label>
      <p class="fallo" role="alert"></p>
      <button class="boton lleno">${nueva ? 'Crear cuenta' : 'Entrar'}</button>
    </form>
    <p class="cambio">${nueva ? '¿Ya tienes cuenta?' : '¿Primera vez aquí?'} <button type="button" class="texto">${nueva ? 'Entrar' : 'Crear cuenta'}</button></p>`
  dialogo.querySelector('.cerrar').onclick = () => dialogo.close()
  dialogo.querySelector('.cambio button').onclick = () => { pintarAcceso(motivo, !nueva); dialogo.querySelector('input').focus() }
  dialogo.querySelector('form').onsubmit = async (e) => {
    e.preventDefault()
    const boton = e.target.querySelector('.boton')
    boton.disabled = true
    try {
      recibir(await pedir(nueva ? '/api/registro' : '/api/entrar', { metodo: 'POST', cuerpo: Object.fromEntries(new FormData(e.target)) }))
      const despues = alEntrar
      dialogo.close()
      avisar(nueva ? `Videoteca creada. Hola, ${sesion.usuario.nombre}.` : `Hola otra vez, ${sesion.usuario.nombre}.`)
      despues?.()
    } catch (err) {
      e.target.querySelector('.fallo').textContent = err.message
      boton.disabled = false
    }
  }
}
dialogo.addEventListener('close', () => { alEntrar = null })
dialogo.addEventListener('click', (e) => { if (e.target === dialogo) dialogo.close() })

export async function salir() {
  try {
    await pedir('/api/salir', { metodo: 'POST', cuerpo: {} })
    recibir({ usuario: null, guardados: [] })
    avisar('Sesión cerrada.')
  } catch (e) {
    avisar(e.message)
  }
}
