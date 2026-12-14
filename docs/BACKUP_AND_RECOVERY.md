# Exportación y recuperación de datos

## Exportar

Configuración → Datos, copias y privacidad:

- **Backup completo (JSON)**: todas las tablas (portadas incluidas, en base64), con `format`, `formatVersion`, `schemaVersion` y fecha. Opcionalmente incluye la demo.
- **Diario (Markdown)**, **Libros (CSV)**, **Sesiones (CSV)**.
- Desde la ficha de un libro: **Exportar** genera un JSON con ese libro y todo lo asociado.

Recomendación: un backup semanal guardado en iCloud Drive / OneDrive (privado).

## Restaurar

Configuración → *Importar backup*. La app valida el archivo **antes** de tocar nada y muestra qué contiene y cuántos registros ya existen.

- **Fusionar** (por defecto): añade lo nuevo; si un registro existe, se queda la versión más reciente (`updatedAt`). Autores, sagas y universos con el mismo nombre se unifican.
- **Reemplazar**: borra todo lo local y restaura el backup. Requiere escribir «REEMPLAZAR».

Se rechazan: archivos que no son JSON, que no son backups del Codex, de versiones más nuevas o con registros sin campos obligatorios.

## Pasar a otro dispositivo

1. Exporta el backup en el dispositivo A.
2. Ábrelo en el dispositivo B (AirDrop, iCloud Drive…).
3. Importa con *Fusionar*.

Hasta la Fase 5 no hay sincronización automática.
