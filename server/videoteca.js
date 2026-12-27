import { consultar } from './db.js'
import { ErrorHttp } from './errores.js'
import { titulo } from './tmdb.js'

const LISTAS = ['pendiente', 'favorito', 'visto']
const CAMPOS = 'tipo, tmdb_id AS id, titulo, poster, anio, nota, pendiente, favorito, visto'

export const guardadosDe = (usuarioId) =>
  consultar(`SELECT ${CAMPOS} FROM guardados WHERE usuario_id = ? ORDER BY cambiado DESC`, usuarioId)

/** Pone o quita un título de una lista. Devuelve la fila resultante, o null si ya no está en ninguna. */
export async function marcar(usuarioId, tipo, id, { lista, activo }) {
  if (!LISTAS.includes(lista) || typeof activo !== 'boolean') throw new ErrorHttp(400, 'Lista no válida.')

  if (activo) {
    const t = await titulo(tipo, id)
    // `lista` sale de LISTAS, nunca del cliente tal cual
    await consultar(`
      INSERT INTO guardados (usuario_id, tipo, tmdb_id, titulo, poster, anio, nota, ${lista}, cambiado)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT (usuario_id, tipo, tmdb_id) DO UPDATE SET ${lista} = 1, cambiado = excluded.cambiado${lista === 'visto' ? ', pendiente = 0' : ''}
    `, usuarioId, tipo, id, t.titulo, t.poster, t.anio, t.nota, Date.now())
  } else {
    await consultar(`UPDATE guardados SET ${lista} = 0 WHERE usuario_id = ? AND tipo = ? AND tmdb_id = ?`, usuarioId, tipo, id)
    await consultar('DELETE FROM guardados WHERE usuario_id = ? AND pendiente + favorito + visto = 0', usuarioId)
  }
  const [fila] = await consultar(`SELECT ${CAMPOS} FROM guardados WHERE usuario_id = ? AND tipo = ? AND tmdb_id = ?`, usuarioId, tipo, id)
  return fila ?? null
}

export async function guardarFiltros(usuarioId, { filtros }) {
  if (typeof filtros !== 'string' || filtros.length > 500) throw new ErrorHttp(400, 'Filtros no válidos.')
  await consultar('UPDATE usuarios SET filtros = ? WHERE id = ?', filtros, usuarioId)
}
