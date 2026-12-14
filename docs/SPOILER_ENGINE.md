# Motor anti-spoilers

La protección es **lógica de negocio**, no un filtro visual ni solo una instrucción a la IA.
Archivo central: `src/domain/spoilers/authorize.ts`.

## Referencia de descubrimiento (`DiscoveryRef`)

Todo dato narrativo (registro del Códice, cada uno de sus hechos, cada relación) lleva:

`universeId`, `seriesId`, `bookId`, `sectionId`, `scope`, `revealOrder`, `sourceReference`, `spoilerLevel` (0–3), `verificationStatus` (`unverified | uncertain | verified | user-confirmed`), `userApproved`.

## Reglas de `authorize(ref, ctx)`

En orden; ante la duda, se bloquea:

1. Modo **Libre** solo actúa si el usuario lo confirmó en esta sesión de la app; si no, se aplica Estricto.
2. Sin referencia o sin `bookId` → bloqueado (`no-reference`).
3. `verificationStatus = uncertain` → bloqueado hasta revisión.
4. `unverified` y no aprobado por el usuario (p. ej., propuestas de IA) → bloqueado.
5. Libro sin progreso → bloqueado (protege también otros libros de la saga).
6. `scope: 'book-start'` → visible solo si el libro está empezado.
7. `sectionId` inexistente o de otro libro → bloqueado.
8. Libro completado (o completado alguna vez, en modo **Relectura**) → visible.
9. Sección con orden ≤ último capítulo **completamente** leído → visible.
10. Modo **Contextual**: además, la sección que estás leyendo si el dato lo aportaste tú.
11. Todo lo demás → bloqueado (`future-section`).

## Garantías

- **Nodos y aristas**: una relación solo se muestra si la relación y sus *dos* extremos están autorizados (`filterAuthorizedEdges`).
- **Versiones**: si una versión nueva de un hecho está bloqueada, se muestra la anterior; nunca la nueva.
- **Búsqueda, prompts, listas**: solo reciben la salida de `authorizedCodex()`. Lo bloqueado no se devuelve, ni siquiera como recuento.
- **Página de registro bloqueado**: muestra un mensaje genérico que no confirma su existencia ni su nombre.
- **Títulos de capítulos futuros**: ocultos por defecto en el índice y en los selectores.
- **Retroceso**: el contexto se recalcula desde el progreso; retroceder vuelve a ocultar sin borrar nada.

## Fase 2: módulos que usan el motor

- **Datos enlazados** (`refEntityId`): un dato «está en / miembro de / participante» solo se ve si el dato Y el registro enlazado están autorizados.
- **Atlas** (`authorizedAtlas`): el mapa tiene su propia referencia; cada marcador también, y si representa un registro, ese registro debe estar autorizado. Los mapas con `mayRevealFuture` muestran un aviso antes de enseñar la imagen original (que puede llevar rotulados lugares futuros); los marcadores se pueden consultar igualmente.
- **Rutas de personajes**: se construyen solo con datos «Está en» autorizados, en orden de descubrimiento.
- **Cronología**: solo acontecimientos autorizados; los vínculos (participantes, lugares) pasan el mismo filtro.
- **Grafo**: nodos y aristas autorizados (aristas con ambos extremos visibles).
- **«Ver como en el capítulo…»** (`restrictContext`): crea un contexto más restrictivo; nunca puede desbloquear contenido.
- **Página de un registro bloqueado**: mensaje genérico, sin nombre.

## Limitaciones conocidas

- La protección actúa en el navegador. Cuando exista backend (Fase 4), los mismos controles se aplicarán en el servidor antes de enviar datos.
- Las **entradas del diario** son tuyas y no se filtran.
- Ningún modelo generativo garantiza ausencia total de spoilers: su conocimiento previo del libro no se puede filtrar. El prompt lo minimiza; la app lo advierte.
- Las imágenes de mapas subidas por el usuario pueden contener texto futuro: la app avisa, pero no puede leer la imagen.

## Pruebas

`src/domain/spoilers/authorize.test.ts` (unitarias) y `src/repositories/repositories.test.ts` (con datos demo en IndexedDB): personajes futuros fuera de búsquedas, relaciones futuras fuera del códice, retroceso que vuelve a ocultar, referencias inciertas bloqueadas, prompt de IA sin información futura.
