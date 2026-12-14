# Changelog

## [0.3.0] — 2026-12-14 · Fase 2 Living Codex

### Añadido
- **Atlas interactivo**: mapas propios por libro (zoom, desplazamiento, pellizco, pantalla completa), marcadores por capas (lugares, organizaciones, acontecimientos, notas), rutas de viaje de personajes, posición actual de personajes, ubicaciones aproximadas identificadas y aviso antes de mostrar mapas que pueden revelar lugares futuros.
- **Cronología**: orden de lectura u orden cronológico interno, fechas aproximadas, agrupación por libro/capítulo o época, filtros por personaje/lugar/organización, vista vertical u horizontal.
- **Grafo de relaciones** sin dependencias: arrastrar nodos, zoom, centrar personaje, expandir relaciones, filtros por tipo y panel de contexto.
- **Fichas de personajes**: galería, imágenes (marcadas como interpretación artística salvo que sean oficiales), importancia narrativa, filtros por afiliación, comparación de hasta 3 personajes.
- **Evolución y versiones**: «Cambió» registra una nueva versión sin borrar la anterior; restaurar versiones; evolución narrativa por capítulo.
- **Enlaces entre registros** (está en, miembro de, participante, ocurrió en), con protección anti-spoilers propia.
- **Universo y módulos por género**: fantasía, ciencia ficción, misterio, historia y no ficción.
- **Historial de descubrimientos** por capítulo.
- Filtro «Ver como en el capítulo…» (solo restringe; nunca desbloquea).
- Demo ampliada con mapa ilustrado propio, acontecimientos, enlaces y viajes.

### Cambiado
- Esquema de base de datos v2 (migración automática, sin pérdida de datos). Los backups v1 se siguen pudiendo importar.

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
