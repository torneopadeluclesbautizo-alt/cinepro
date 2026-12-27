import { avisar } from './ui.js'

const instalada = matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
const iPhone = /iPhone|iPad/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
let peticion = null

document.documentElement.classList.toggle('instalada', instalada)
addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); peticion = e })
addEventListener('appinstalled', () => {
  document.documentElement.classList.add('instalada')
  avisar('CinePro ya está entre tus aplicaciones.')
})

// Chrome y Edge abren su propio diálogo; Safari no deja, así que se explica el camino
document.addEventListener('click', (e) => {
  if (!e.target.closest('.instalar')) return
  if (peticion) {
    peticion.prompt()
    peticion = null
  } else {
    avisar(iPhone
      ? 'En Safari, pulsa Compartir y después «Añadir a pantalla de inicio».'
      : 'Abre el menú del navegador y elige «Instalar» o «Añadir a pantalla de inicio».')
  }
})

navigator.serviceWorker?.register('/sw.js').catch((e) => console.error('Sin modo aplicación:', e))
