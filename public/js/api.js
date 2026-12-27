export async function pedir(ruta, { cuerpo, metodo = 'GET', signal } = {}) {
  let r
  try {
    r = await fetch(ruta, {
      method: metodo,
      signal,
      ...(cuerpo && { headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(cuerpo) }),
    })
  } catch (e) {
    if (e.name === 'AbortError') throw e
    throw new Error('Sin conexión con CinePro. Revisa tu red y prueba otra vez.')
  }
  const datos = await r.json().catch(() => null)
  if (!r.ok || !datos) throw Object.assign(new Error(datos?.error ?? 'Algo ha fallado.'), { estado: r.status })
  return datos
}
