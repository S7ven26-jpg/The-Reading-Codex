# Integración de IA

## Estado (Fase 1)

**No hay ninguna IA integrada.** La app no llama a modelos, no tiene claves y no simula respuestas.

| Modo | Estado |
|---|---|
| Local (todo manual) | ✅ Funciona |
| AI Companion externo (genera prompt para copiar en ChatGPT/Claude/Gemini) | ✅ Funciona (`/companero`) |
| AI Integrated (backend seguro) | ⏳ Fase 4 |
| AI Assisted Codex (propuestas con bandeja de revisión) | ⏳ Fases 3–4 |

## Generador de prompts (`src/services/ai/promptBuilder.ts`)

Incluye libro, edición, universo, último capítulo completado, capítulo actual, modo anti-spoilers, **solo** el contexto autorizado del Living Codex, las notas que elijas y un fragmento opcional. Siete modos: Quick Answer, Deep Analysis, Reading Discussion, Socratic, Theory Lab, Memory Refresh y Study Mode. Exige etiquetar `[Hecho confirmado] / [Interpretación] / [Hipótesis] / [No verificado]` y trata el material entre `<material>` como datos, no instrucciones.

## Plan multiproveedor (Fase 4)

Contrato en `src/services/ai/provider.ts` (`AIProvider`, `AIRequest`, `AIResponse`). Adaptadores OpenAI / Anthropic / Gemini / local detrás de **funciones serverless** (p. ej., Supabase Edge Functions):

- Las claves viven solo como secretos del servidor. **Nunca** con prefijo `VITE_` (se incrustaría en el JS público).
- El servidor recalcula la autorización anti-spoilers antes de construir el contexto.
- Respuestas estructuradas validadas con Zod → `aiProposals` → bandeja de revisión. Nada entra al Códice sin aprobación (`verificationStatus: 'unverified'` queda bloqueado por el motor).
- Límites de uso, coste estimado por petición, cancelación con `AbortSignal`, historial en `aiConversations`.
- Nunca se envía un libro completo automáticamente; se pedirá autorización explícita por fragmento.
