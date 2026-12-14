# Changelog

## [0.2.1] — 2026-12-14
### Añadido
- Buscador de portadas (Open Library y, opcionalmente, Google Books) con prioridad a ediciones en español: individual desde la ficha del libro («Portada») y masivo desde la biblioteca («Buscar portadas»). Guarda copia local para uso sin conexión cuando el servidor lo permite.
### Corregido
- Al marcar un libro como «Leyendo» se selecciona el primer capítulo como actual.

## [0.2.0] — 2026-12-14 · Nuevo sistema de diseño

### Cambiado
- Sistema de diseño premium de inspiración Apple: tokens centralizados, tipografía del sistema con tracking ajustado, acento único, sombras suaves, sin bordes ni ornamentos innecesarios.
- Nuevo tema **Automático** (claro/oscuro según el sistema) como predeterminado; temas Claro, Oscuro y AMOLED rediseñados. Los temas de lectura (Dark Academia, Epic Fantasy, Minimal Reader, Pergamino) se conservan con el nuevo lenguaje.
- Dashboard en bento con métricas grandes (racha, objetivo).
- Navegación inferior flotante y barra superior de detalle con efecto cristal; pestañas como control segmentado.
- Nuevo icono de la app y logotipo monocromo.
- Se eliminan las fuentes Cinzel y Cormorant (la interfaz usa la fuente del sistema; Lora se mantiene para lectura).

### Sin cambios
- Funcionalidades, datos guardados, esquema de base de datos y motor anti-spoilers.

## [0.1.0] — 2026-12-13 · Fase 1 Foundation

### Añadido
- Proyecto React 19 + TypeScript + Vite 8, PWA (vite-plugin-pwa) y despliegue con GitHub Actions en GitHub Pages.
- IndexedDB (Dexie 4) con esquema v1: 19 tablas, historial de cambios, bitácora de progreso.
- Motor anti-spoilers central (`authorize`) con modos Estricto, Contextual, Relectura y Libre.
- Dashboard, biblioteca (3 vistas, filtros, orden, sagas, duplicados), búsqueda de metadatos en Open Library / Google Books.
- Ficha de libro, editor de índice (generar/pegar), progreso por capítulo/página/%/audio con retroceso seguro.
- Sesiones de lectura con cronómetro, pausa y cierre con confirmación.
- Diario con 9 tipos de entrada y exportación Markdown.
- Living Codex base: registros, hechos versionados, relaciones, todo filtrado por progreso.
- Compañero IA en modo externo (generador de prompts sin spoilers).
- Estadísticas y objetivos calculados solo con datos reales.
- Backup JSON versionado, importación validada (fusionar/reemplazar), export por libro, CSV.
- 7 temas, escala de texto, reducción de movimiento, accesibilidad (foco visible, etiquetas, tamaños táctiles ≥44 px).
- Universo de demostración ficticio, aislado y eliminable.
- 36 pruebas automatizadas.
