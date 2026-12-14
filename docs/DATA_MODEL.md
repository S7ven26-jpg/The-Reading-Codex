# Modelo de datos

Base IndexedDB `reading-codex`, versión de esquema **2** (`src/db/db.ts`). Tipos en `src/domain/types.ts`.

## Campos comunes (`BaseRecord`)

`id` (UUID), `createdAt`, `updatedAt`, `rev` (se incrementa en cada cambio), `isDemo?`.

## Tablas

| Tabla | Contenido | Índices clave |
|---|---|---|
| `authors`, `series`, `universes` | Catálogo normalizado; `key` único evita duplicados | `&key` |
| `books` | Libro (título, géneros, saga, orden, sinopsis, etiquetas, favorito, tema, portada) | `seriesId`, `*tags`, `*authorIds`, `*genres` |
| `editions` | Formato, páginas, duración de audio, ISBN, idioma | `bookId`, `isbn` |
| `sections` | Índice estructurado (`order`, `kind`, `label`, `title`, `countsAsReadingUnit`) | `[bookId+order]` |
| `progress` | Un registro por libro (`id = bookId`): estado, `currentSectionId`, `lastCompletedSectionId`, página, máx. página, %, audio, `everCompleted` | `&bookId` |
| `progressLog` | Bitácora inmutable de avances (`pagesDelta` solo positivo) | `bookId`, `at` |
| `sessions` | Sesiones (activa / pausa / terminada, `activeMs`) | `state`, `startedAt` |
| `journal` | Diario (`type`, `body`, `authorship` user/ai, sección, etiquetas) | `bookId`, `type`, `*tags` |
| `goals` | Objetivos anuales/mensuales (libros, páginas, minutos) | `[year+month]` |
| `codexEntities` | Registros del Living Codex con `discovery` | `kind`, `bookId` |
| `codexFacts` | Hechos atómicos versionados (`supersedesId`) con `discovery`, `provenance` y enlace opcional `refEntityId` | `entityId`, `refEntityId` |
| `maps` | Mapas (imagen en `blobs`, `discovery`, `mayRevealFuture`, `approximate`, procedencia) | `bookId` |
| `mapMarkers` | Marcadores con coordenadas relativas 0–1, capa, `entityId` opcional, `approximate`, `discovery` | `mapId`, `entityId` |
| `relationships` | Relaciones tipadas con `discovery` | `fromId`, `toId` |
| `history` | Historial de cambios con instantánea previa | `table`, `recordId`, `at` |
| `blobs` | Portadas/retratos/mapas como Blob | — |
| `preferences` | Preferencias (`id = 'prefs'`) | — |
| `aiConversations`, `aiProposals` | Reservadas para Fases 3–4 | — |

Correspondencia con las entidades del documento maestro: `Character/Location/Organization/Artifact/Concept/MagicSystem/Event` se representan como `codexEntities.kind` (16 categorías) + `codexFacts`; `CharacterFact` = `codexFacts`; `Quote` = entrada de diario `type: 'quote'`; `Theory` = entrada `type: 'theory'` (tabla propia con evidencias en la Fase 3); `Map`/`MapMarker` = `maps`/`mapMarkers` (v2); `Event` = registro `kind: 'event'` con `chrono` (orden y fecha interna); `Flashcard` llegará en la Fase 3.

### Historial de versiones del esquema
- **v1** (0.1.0): esquema inicial.
- **v2** (0.3.0): `maps`, `mapMarkers`, índice `refEntityId` en `codexFacts`. Migración automática sin transformar datos.

## Migraciones

Nunca modifiques una versión publicada. Añade:

```ts
this.version(2).stores({ maps: 'id, bookId, isDemo' }).upgrade(async (tx) => { /* transformar datos */ });
```

y sube `SCHEMA_VERSION`. Los backups guardan `schemaVersion`; la app rechaza backups de versiones más nuevas.

## Integridad

- Borrar un libro elimina en cascada ediciones, secciones, progreso, bitácora, sesiones, diario, códice y portada.
- Editar el índice conserva los ids existentes; si se elimina la sección marcada como «última completada», el progreso retrocede a la anterior.
- Autores/sagas/universos huérfanos se limpian automáticamente.
