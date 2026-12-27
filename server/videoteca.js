import { db } from './db.js'
import { ErrorHttp } from './errores.js'
import { titulo } from './tmdb.js'

const LISTAS = ['pendiente', 'favorito', 'visto']
const CAMPOS = 'tipo, tmdb_id AS id, titulo, poster, anio, nota, pendiente, favorito, visto'

export const guardadosDe = (usuarioId) =>
  db.prepare(`SELECT ${CAMPOS} FROM guardados WHERE usuario_id = ? ORDER BY cambiado DESC`).all(usuarioId)

/** Pone o quita un título de una lista. Devuelve la fila resultante, o null si ya no está en ninguna. */
export async function marcar(usuarioId, tipo, id, { lista, activo }) {
  if (!LISTAS.includes(lista) || typeof activo !== 'boolean') throw new ErrorHttp(400, 'Lista no válida.')

  if (activo) {
    const t = await titulo(tipo, id)
    // `lista` sale de LISTAS, nunca del cliente tal cual
    db.prepare(`
      INSERT INTO guardados (usuario_id, tipo, tmdb_id, titulo, poster, anio, nota, ${lista}, cambiado)
      VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?)
      ON CONFLICT DO UPDATE SET ${lista} = 1, cambiado = excluded.cambiado${lista === 'visto' ? ', pendiente = 0' : ''}
    `).run(usuarioId, tipo, id, t.titulo, t.poster, t.anio, t.nota, Date.now())
  } else {
    db.prepare(`UPDATE guardados SET ${lista} = 0 WHERE usuario_id = ? AND tipo = ? AND tmdb_id = ?`).run(usuarioId, tipo, id)
    db.prepare('DELETE FROM guardados WHERE usuario_id = ? AND pendiente + favorito + visto = 0').run(usuarioId)
  }
  return db.prepare(`SELECT ${CAMPOS} FROM guardados WHERE usuario_id = ? AND tipo = ? AND tmdb_id = ?`).get(usuarioId, tipo, id) ?? null
}

export function guardarFiltros(usuarioId, { filtros }) {
  if (typeof filtros !== 'string' || filtros.length > 500) throw new ErrorHttp(400, 'Filtros no válidos.')
  db.prepare('UPDATE usuarios SET filtros = ? WHERE id = ?').run(filtros, usuarioId)
}
