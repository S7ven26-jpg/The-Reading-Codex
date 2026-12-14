# Sistema de diseño

Lenguaje visual de **minimalismo premium inspirado en Apple**, con identidad editorial propia para lectura. No usa marcas, imágenes ni recursos de Apple.

## Principios aplicados
- El contenido (portadas, títulos, tu progreso) es el protagonista; la interfaz se retira.
- Jerarquía por tipografía y espacio, no por bordes, colores o adornos.
- Un único color de acento para acciones, estados activos y datos.
- Cristal (desenfoque) solo donde aporta contexto: barra inferior flotante, barra superior de detalle, avisos y diálogos.

## Tokens (`src/styles/tokens.css`)
Colores semánticos (`--c-bg`, `--c-surface`, `--c-fill`, `--c-text*`, `--c-accent`…), tipografía (`--font-ui`, `--font-display`, `--font-title`, `--font-editorial`, escala `--text-xs` → `--text-hero` con `clamp()`), espaciado 4–80 px, radios (10/14/22/28/999), sombras suaves, movimiento (`cubic-bezier(0.25, 0.1, 0.25, 1)`, 180/280/560 ms), capas z-index y dimensiones.

## Temas
| Grupo | Temas |
|---|---|
| Apariencia | **Automático** (por defecto, sigue el sistema), Claro, Oscuro, AMOLED |
| Lectura | Dark Academia, Epic Fantasy, Minimal Reader, Pergamino (titulares en serif editorial) |

Cada libro puede tener su propio tema. Un tema nuevo = un bloque `[data-theme='…']` que redefine tokens.

## Tipografía
Interfaz y titulares: fuente del sistema (SF Pro en iPhone/iPad/Mac, Segoe UI en Windows), titulares 600 con tracking negativo. Lectura (sinopsis, diario, citas, textareas): Lora auto-alojada.

## Composición
Dashboard en **bento** (12 columnas en escritorio, 6 en tablet, 1 en móvil): «Continuar leyendo» 8×2, métricas grandes 4×1, acciones rápidas a ancho completo, resumen 7 y actividad 5. Las páginas funcionales (biblioteca, formularios, ajustes) evitan héroes grandes.

## Accesibilidad
Contraste AA en temas claro/oscuro, foco visible, objetivos táctiles ≥44 px, `prefers-reduced-motion` respetado (o forzado desde Ajustes), estados nunca comunicados solo por color.
