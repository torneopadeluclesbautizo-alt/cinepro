# CinePro

Buscador de películas y series en tiempo real, con videoteca personal. Los títulos se ven como cajas de DVD en una estantería, y la web toma el color de la película que tienes abierta.

- **Búsqueda en vivo** de películas, series y personas. La tecla `/` lleva al buscador.
- **Explorar** por plataforma, género, años, nota y orden.
- **Fichas** con tráiler, dónde verla en España, reparto, saga, temporadas y títulos parecidos.
- **Cuentas** con pendientes, favoritas y vistas. También se guardan los últimos filtros.
- **Se instala como app** en móvil y ordenador, y abre al instante aunque el servidor esté dormido.

## Ponerlo en marcha

Necesitas [Node.js](https://nodejs.org) 22.13 o superior y una [clave gratuita de TMDB](https://www.themoviedb.org/settings/api). No hay dependencias que instalar.

```sh
cp .env.example .env    # y escribe tu clave en TMDB_API_KEY
npm start               # http://localhost:3000
```

`npm run dev` reinicia el servidor al guardar cambios. `npm test` pasa las pruebas, sin conexión a internet.

## Estructura

```
server/   API y archivos estáticos (Node)
  index.js      rutas y cabeceras de seguridad
  db.js         SQLite en local, Turso en la nube
  tmdb.js       consultas al catálogo, con caché de una hora
  cuentas.js    registro, sesiones y límite de intentos
  videoteca.js  listas y filtros de cada usuario
public/   Interfaz (JavaScript y CSS sin compilar)
  js/app.js         navegación, buscador y cuenta
  js/estanteria.js  la estantería de lomos
  js/vistas/        una página por archivo
test/     Pruebas de la API
```

## Publicarlo gratis

GitHub guarda el código, pero **GitHub Pages no puede ejecutarlo**: solo admite páginas estáticas y CinePro necesita su servidor. Con [Render](https://render.com) y [Turso](https://turso.tech) sale a 0 € para un grupo pequeño:

1. **Turso:** crea una base de datos en Europa. Copia su URL (`libsql://...`) y crea un token de lectura y escritura.
2. **Render:** entra con GitHub, pulsa **New > Blueprint** y elige este repositorio. `render.yaml` ya trae la configuración.
3. Rellena las tres variables que pide: `TMDB_API_KEY`, `TURSO_DATABASE_URL` y `TURSO_AUTH_TOKEN`.

El plan gratuito de Render se duerme tras 15 minutos sin visitas, y la primera visita puede tardar hasta un minuto. Las cuentas están en Turso y no se pierden.

## Créditos

Creado por Mario Cortes Soto. Este producto usa la API de TMDB, pero no está avalado ni certificado por TMDB. Los datos de plataformas son de JustWatch. Tipografía Sofia Sans, con licencia SIL Open Font License.
