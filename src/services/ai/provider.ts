/**
 * Capa de abstracción de IA (contrato para la Fase 4).
 *
 * En la Fase 1 NO existe ninguna integración activa: la app no llama a ningún modelo
 * y no simula respuestas. Este archivo define el contrato que implementarán los
 * adaptadores (OpenAI, Anthropic, Gemini, modelos locales) detrás de un backend seguro.
 * Las claves API nunca vivirán en el frontend. Ver docs/AI_INTEGRATION.md.
 */
export type AIProviderId = 'openai' | 'anthropic' | 'gemini' | 'local' | (string & {});

export interface AIMessage {
  role: 'system' | 'user' | 'assistant';
  content: string;
}

export interface AIRequest {
  providerId: AIProviderId;
  model: string;
  messages: AIMessage[];
  /** JSON Schema opcional para respuestas estructuradas (propuestas del Living Codex). */
  responseSchema?: object;
  maxOutputTokens?: number;
  signal?: AbortSignal;
}

export interface AIResponse {
  text: string;
  structured?: unknown;
  usage?: { inputTokens: number; outputTokens: number; estimatedCostUsd?: number };
}

export interface AIProvider {
  id: AIProviderId;
  /** Indica si hay una integración realmente configurada (nunca se finge). */
  isConfigured(): Promise<boolean>;
  complete(req: AIRequest): Promise<AIResponse>;
}

/** Estado actual: ningún proveedor integrado. La UI usa el generador de prompts externo. */
export const integratedProviders: AIProvider[] = [];
