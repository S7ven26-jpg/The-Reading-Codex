# Arquitectura

## Stack definitivo (Fase 1)

| Pieza | Elección | Motivo |
|---|---|---|
| UI | React 19 + TypeScript (strict) | Estándar, tipado estricto en todo el dominio |
| Build | Vite 8 | Rápido, code splitting nativo |
| Rutas | React Router 7 con **HashRouter** | Funciona en GitHub Pages sin trucos de 404; enlaces profundos fiables offline |
| Persistencia | IndexedDB vía **Dexie 4** + `dexie-react-hooks` | Consultas indexadas, transacciones, migraciones versionadas, UI reactiva (`useLiveQuery`) |
| Validación | **Zod 4** | Formularios, importación de backups y, en el futuro, respuestas estructuradas de IA |
| Iconos | lucide-react | Consistentes, tree-shaking |
| Estilos | CSS global con design tokens (variables CSS) | Sin dependencias extra; temas = redefinir variables. *Se descartó Tailwind* para no añadir tooling y mantener el sistema de temas en un único archivo |
| Tipografías | @fontsource (Cinzel, Cormorant Garamond, Lora) auto-alojadas | Funcionan offline y no hacen peticiones a Google |
| PWA | vite-plugin-pwa (Workbox, `generateSW`, actualización con aviso) | Precaché del shell, caché de portadas remotas |
| Pruebas | Vitest + fake-indexeddb + jsdom | Prueban repositorios reales contra IndexedDB simulado |
| Gráficos | Barras/heatmap en CSS | *Se pospuso Recharts*: las gráficas de la Fase 1 son simples; se añadirá cuando la Fase 5 lo justifique |

## Estructura

```
src/
  domain/            Lógica pura, sin React ni base de datos
    types.ts         Modelo de dominio
    spoilers/        MOTOR ANTI-SPOILERS (authorize, filtros, contexto)
    progress.ts      Porcentajes, siguiente capítulo, ritmo real
    stats.ts         Estadísticas (rachas, distribuciones, objetivos)
    search.ts        Búsqueda global (solo sobre datos ya autorizados)
    validation.ts    Esquemas Zod
    labels.ts        Textos de interfaz (preparado para i18n)
  db/db.ts           Esquema Dexie versionado
  repositories/      Única puerta de escritura a IndexedDB (books, progress, sessions, journal, codex, demo…)
  services/
    backup/          Export/import JSON, Markdown, CSV
    metadata/        Adaptadores Open Library / Google Books
    ai/              Generador de prompts + contrato de proveedores (Fase 4)
  hooks/useData.ts   Hooks reactivos (biblioteca, preferencias, contexto anti-spoilers)
  components/        UI genérica (Modal, BookCover, ProgressBar…) y layout
  features/          Una carpeta por módulo; cada página se carga bajo demanda
  styles/            tokens.css (temas), base.css, components.css
```

## Reglas de diseño

1. **Los componentes nunca escriben directamente en la base de datos**: llaman a `repositories/*`.
2. **Los componentes nunca deciden qué es spoiler**: consumen `authorizedCodex()` / `useAuthorizedCodex()`, que llaman a `authorize()`.
3. **Operaciones asíncronas ajenas a IndexedDB fuera de las transacciones** (p. ej., comprimir imágenes se hace antes de abrir la transacción).
4. **Nada de datos inventados**: estadísticas y estimaciones devuelven `null`/vacío si no hay registros suficientes.
5. **Errores visibles**: `AppState.run()` captura errores y los muestra como aviso; `ErrorBoundary` evita pantallas en blanco.

## Registro de decisiones (ADR resumido)

- **ADR-001 HashRouter** en lugar de BrowserRouter: GitHub Pages no reescribe rutas; el hash evita el hack de `404.html` y funciona en cualquier subcarpeta (`base: './'`).
- **ADR-002 Un progreso por libro (`progress.id = bookId`)** más una bitácora inmutable (`progressLog`) para estadísticas y auditoría.
- **ADR-003 Hechos atómicos versionados** (`CodexFact.supersedesId`) en vez de campos en el personaje: cada atributo tiene su propia referencia de descubrimiento.
- **ADR-004 Catálogo normalizado** (autores, sagas, universos con clave normalizada única) para evitar duplicados.
- **ADR-005 CSP solo en producción**: el servidor de desarrollo necesita scripts inline.
- **ADR-006 Sin IA integrada en Fase 1**: el modo externo cubre la necesidad sin claves ni backend.

## Rendimiento

Code splitting por página (`React.lazy`), imágenes comprimidas a ≤900 px en JPEG al guardarlas, portadas con `loading="lazy"`. La biblioteca se une en memoria: adecuada para miles de libros; la virtualización de listas queda prevista para la Fase 5 si hiciera falta.
