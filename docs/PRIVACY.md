# Privacidad

The Reading Codex es **privada por defecto**.

## Qué se guarda y dónde

Todo (biblioteca, progreso, diario, códice, sesiones, portadas, ajustes) se guarda en **IndexedDB de tu navegador**, en tu dispositivo. Solo la preferencia de menú lateral contraído usa `localStorage`. No hay cuentas, servidores propios, cookies ni analítica.

## Qué sale del dispositivo

| Cuándo | A dónde | Qué se envía |
|---|---|---|
| Buscas metadatos de un libro (opcional) | openlibrary.org / googleapis.com | Solo el texto de búsqueda |
| Se muestran portadas remotas | covers.openlibrary.org / books.google.com | La petición de la imagen (sin *referrer*) |
| Copias un prompt del Compañero IA | A donde tú lo pegues | Lo que ves en el prompt (tú decides) |

Ambos servicios bibliográficos se pueden desactivar en Configuración. La política de seguridad de contenido (CSP) de producción bloquea cualquier otra conexión.

## Limitaciones del almacenamiento del navegador

- Borrar los datos del sitio o usar navegación privada elimina tu información.
- Safari puede borrar los datos de webs no usadas durante semanas si la app no está instalada en la pantalla de inicio.
- No hay sincronización entre dispositivos: cada navegador tiene su propia copia.
- Solicita «almacenamiento persistente» en Configuración y **exporta backups**.

## Seguridad

Sin `dangerouslySetInnerHTML`: todo el texto se renderiza escapado (protección XSS). Los backups importados se validan con esquemas y se limpian de claves peligrosas (`__proto__`). Las imágenes se validan (tipo, tamaño ≤15 MB) y se redibujan, lo que elimina metadatos EXIF como la ubicación. Los CSV se protegen contra inyección de fórmulas. Las acciones destructivas piden confirmación (las irreversibles, escribir una palabra).

## Tu control

Exportar todo (JSON), el diario (Markdown) y estadísticas (CSV); borrar solo la demo; borrar todos los datos. **No subas tus backups a repositorios públicos** (`.gitignore` ya excluye `*.codex-backup.json` y `backups/`).
