# Despliegue y mantenimiento

## GitHub Pages (recomendado)

1. Crea un repositorio nuevo (p. ej. `the-reading-codex`). **No reutilices** el de la guía de Sanderson.
2. Sube el contenido de esta carpeta a la rama `main`.
3. En GitHub: *Settings → Pages → Build and deployment → Source:* **GitHub Actions**.
4. Cada push a `main` ejecuta `.github/workflows/deploy.yml`: instala, pasa las pruebas, compila con `BASE_PATH=/<nombre-del-repo>/` y publica.
5. La app queda en `https://<usuario>.github.io/<repo>/`.

Si las pruebas fallan, no se publica nada.

## Rutas

Se usa `HashRouter` (`/#/biblioteca`), por lo que no hace falta `404.html` y los enlaces profundos funcionan siempre.

## PWA

- Instalación: en iPhone/iPad, Safari → Compartir → *Añadir a pantalla de inicio*. En Mac/Windows (Chrome/Edge), icono de instalar en la barra de direcciones. En Safari para Mac: Archivo → Añadir al Dock.
- Offline: el shell, las tipografías y los iconos se precachean; las portadas remotas se cachean al verse.
- Actualizaciones: cuando hay una versión nueva aparece «Hay una nueva versión disponible»; se aplica solo si pulsas *Actualizar*.

## Mantenimiento

- `npm outdated` / `npm update` para dependencias; ejecuta `npm test && npm run build` antes de publicar.
- `npm audit` informa de avisos moderados en `workbox-build` (dependencia de compilación de vite-plugin-pwa, no se incluye en la app publicada).
- Cambios de esquema: ver `DATA_MODEL.md → Migraciones`.
- Antes de una actualización grande, exporta un backup.
