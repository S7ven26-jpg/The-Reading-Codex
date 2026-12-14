# The Reading Codex

> **Every book opens a world.** — *Cada libro abre un universo.*

Biblioteca personal de lectura: progreso por capítulo, diario, Living Codex con protección contra spoilers integrada en el modelo de datos y un compañero de IA que no revela lo que aún no has leído.

**Estado actual: Fase 2 — Living Codex (v0.3.0).** Diseño: [DESIGN_SYSTEM.md](docs/DESIGN_SYSTEM.md). Ver [ROADMAP.md](ROADMAP.md).

## Qué funciona hoy

| Módulo | Estado |
|---|---|
| Buscador de portadas (Open Library / Google Books) | ✅ Implementado |
| Dashboard (continuar leyendo, resumen real, acciones rápidas, actividad) | ✅ Implementado |
| Biblioteca: alta manual, búsqueda en Open Library / Google Books (opcional), edición, duplicados, filtros, orden, vistas cuadrícula/lista/estantería, agrupar por saga | ✅ Implementado |
| Ficha de libro + índice estructurado (prólogos, interludios, partes, epílogos; generar o pegar índice) | ✅ Implementado |
| Progreso por capítulo, página, porcentaje y tiempo de audiolibro; «leyendo» vs «último completado»; retroceso sin pérdida | ✅ Implementado |
| Sesiones de lectura (cronómetro, pausa, notas rápidas, cierre con confirmación) | ✅ Implementado (básico) |
| Diario (9 tipos de entrada, etiquetas, favoritos, búsqueda, export Markdown) | ✅ Implementado |
| Motor anti-spoilers (función central de autorización) | ✅ Implementado y probado |
| Living Codex: registros, datos versionados, enlaces, relaciones, personajes, universo por género | ✅ Implementado |
| Atlas interactivo, cronología, grafo de relaciones, historial de descubrimientos | ✅ Implementado |
| Compañero IA — modo externo (genera prompts sin spoilers para copiar) | 🟡 Implementado; sin IA integrada |
| Estadísticas y objetivos (solo datos reales, sin demo) | 🟡 Básico |
| Backup JSON versionado, importación validada (fusionar/reemplazar), CSV, export por libro | ✅ Implementado |
| PWA instalable con modo offline | ✅ Implementado |
| 7 temas, tamaño de texto, reducir movimiento | ✅ Implementado |
| IA integrada, sincronización entre dispositivos, importación de EPUB/PDF | ⏳ Pendiente (Fases 3–5) |

## Instalación

Requisitos: Node.js 20 o superior.

```bash
npm install
npm run dev        # http://localhost:5173
npm test           # pruebas automatizadas (Vitest)
npm run build      # build de producción en dist/
npm run preview    # sirve dist/ en local
```

No hace falta ninguna variable de entorno ni clave API.

## Despliegue

Ver [docs/DEPLOYMENT.md](docs/DEPLOYMENT.md). En resumen: sube el repositorio a GitHub, en *Settings → Pages* elige **GitHub Actions** como fuente, y cada push a `main` ejecuta las pruebas, compila y publica.

## Documentación

- [ARCHITECTURE.md](docs/ARCHITECTURE.md): stack, estructura y decisiones
- [DATA_MODEL.md](docs/DATA_MODEL.md): entidades, índices, migraciones
- [SPOILER_ENGINE.md](docs/SPOILER_ENGINE.md): reglas y garantías del motor anti-spoilers
- [AI_INTEGRATION.md](docs/AI_INTEGRATION.md): modos de IA y plan multiproveedor
- [PRIVACY.md](docs/PRIVACY.md): qué se guarda, dónde y qué sale del dispositivo
- [DEPLOYMENT.md](docs/DEPLOYMENT.md): GitHub Pages, PWA, mantenimiento
- [BACKUP_AND_RECOVERY.md](docs/BACKUP_AND_RECOVERY.md): exportar y recuperar datos
- [ROADMAP.md](ROADMAP.md) · [CHANGELOG.md](CHANGELOG.md)

## Datos de demostración

«Crónicas del Faro Hundido» es un universo **100 % ficticio** creado para este proyecto (no contiene spoilers reales de ningún autor). Se carga desde el inicio o desde Configuración, se muestra con la etiqueta DEMO en una sección aparte, nunca cuenta en tus estadísticas y se elimina con un botón. Incluye registros bloqueados a propósito para ver el motor anti-spoilers en acción.

## Importante: tus datos

Todo se guarda **solo en el navegador** donde usas la app (IndexedDB). No hay sincronización entre iPhone, iPad y Mac todavía. Exporta copias de seguridad con regularidad (Configuración → Datos). En iPhone/iPad, instala la app en la pantalla de inicio para que Safari no borre los datos por inactividad.
