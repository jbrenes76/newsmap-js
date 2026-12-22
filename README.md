# Newsmap RD

Edición dominicana experimental de [NewsMap.JS](https://github.com/IJMacD/newsmap-js), el visor de titulares en treemap creado por IJMacD e inspirado por newsmap.jp. Conservamos la interfaz y su lógica visual; la fuente de datos ahora es un agregador de RSS independientes, sin Google News.

## Cómo funciona

```text
RSS públicos de los medios
          │
          ▼
Cloudflare Worker press-do-webapp
   valida, clasifica, agrupa, almacena temporalmente en caché
          │
          ├─ /api/news       → JSON de todos los titulares agrupados
          ├─ /rss/all.xml    → RSS 2.0 (y /rss/<categoría>.xml)
          └─ /              → visor Newsmap, assets estáticos
```

El tamaño inicial de cada noticia responde al número de medios distintos que el algoritmo asocia con el mismo titular. Los duplicados de un medio no incrementan ese número. El usuario puede elegir actualidad u otras ponderaciones. La similitud conservadora entre títulos es una aproximación, no una determinación editorial ni una medida de importancia objetiva. Se mantiene la atribución y el enlace directo al artículo original; no se almacenan ni reproducen cuerpos completos ni fotos de las noticias.

### Fuentes iniciales

Los RSS seleccionados devolvieron XML RSS válido en las pruebas de diciembre de 2026:

- [Diario Libre: canales RSS oficiales](https://www.diariolibre.com/servicios/rss) (portada, economía, planeta).
- [El Nacional](https://elnacional.com.do/rss/home.xml).
- [Noticias SIN](https://noticiassin.com/feed/).
- [CDN](https://cdn.com.do/feed/).

Seis canales, cuatro publicaciones. Ocho categorías: nacional, mundial, economía, tecnología, cultura, deportes, ciencia/ambiente y salud. Clasificación por etiquetas, título y sección conocida; no promete cobertura exhaustiva. Si una fuente falla, el mapa indica actualización parcial. Si fallan todas, se conserva el último resultado en caché cuando está disponible (máximo 30 min) o se devuelve 503. El agregador consulta únicamente las seis direcciones fijas, valida RSS y URL del medio, limita tamaño, tiempos y antigüedad (72 h); nunca actúa como proxy de URLs arbitrarias. No usa credenciales ni base de datos. Caché por centro de datos, no un registro global. Un refresh por visor cada cinco minutos; el servidor reutiliza la instantánea.

## Desarrollo

Node 22+ y npm. GitHub es el único origen canónico; `node_modules`, artefactos de Vite y configuración local no forman parte del repositorio.

```bash
npm ci
npm test
npm run build
npm run dev
```

Abrir `http://localhost:8787`. `npm run dev` compila y utiliza Wrangler local. El Worker ofrece `/health`, que confirma el código desplegado, no la disponibilidad de los medios. Verificar `/api/news` (conteo, fecha, fuentes) y `/rss/all.xml` antes de publicar; abrir el visor y comprobar que enlaza al medio.

## Cloudflare Workers + GitHub

El Worker histórico press-do-rss se renombró a **press-do-webapp**. El frontend y RSS están en ese único Worker. Conectar el Worker existente al repositorio `jbrenes76/newsmap-js` y configurar:

- Production branch: `master`
- Root directory: `/`
- Build command: `npm ci && npm test && npm run build`
- Deploy command: `npx wrangler deploy`
- Preview deploy command: `npx wrangler preview` (el archivo Wrangler incluye `previews: {}`).
- No secrets ni bindings de almacenamiento; los assets se empaquetan con el Worker.

No crear Workers separados para frontend y backend. No hace falta dominio nuevo; se verifica primero en workers.dev y el dominio deseado se asigna después. No borrar la copia local hasta confirmar el merge, despliegue de producción, JSON/RSS válidos y visor real desde la URL publicada.

## Migración desde el intento local

La edición DO_es-419 y el endpoint `press-do-rss` se recuperaron del directorio local. Se reemplazó deliberadamente el proxy que reenviaba Google y convertía su HTML de error en HTTP 200 con Content-Type RSS/XML. Las categorías dejaron de depender de IDs de topics de Google, y el API root es ahora el mismo origen. El archivo de configuración local `env.js` ya no es necesario. El lockfile npm único en el root sustituye las variaciones locales de dependencias; el `yarn.lock` original se conserva como referencia del proyecto upstream y no participa en los builds npm.

## Atribución

Interfaz original [IJMacD/newsmap-js](https://github.com/IJMacD/newsmap-js), inspirada por newsmap.jp. Se conserva la atribución a sus creadores. Este fork experimental no pretende ser un servicio de Google ni representar a los medios incluidos.
