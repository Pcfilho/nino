export type ChatProviderKind = 'gemini' | 'anthropic';

/**
 * Allowlist de modelos do Dr. Pet. Rollback operacional aponta `DRPET_MODEL` para a entrada
 * Anthropic. Modelos Gemini ficam explícitos de propósito, para que um modelo aposentado nunca
 * seja escolhido por acidente.
 *
 * Todo ID aqui precisa existir no catálogo vivo da API — não basta estar na documentação. O
 * `gemini-3.1-pro` morava nesta lista e NÃO existe: o catálogo publica `gemini-3.1-pro-preview`,
 * e o ID sem sufixo devolve 404. Ele saiu daqui em vez de ser trocado pelo `-preview` porque
 * trocar de modelo muda custo e qualidade clínica do Dr. Pet, e essa é decisão do Paulo (#360).
 * Verificado contra `GET /v1beta/models` em 2026-07-25.
 */
const providerByModel = {
  'gemini-3-flash-preview': 'gemini',
  'gemini-3.1-flash-lite': 'gemini',
  'claude-haiku-4-5': 'anthropic',
} as const satisfies Record<string, ChatProviderKind>;

/** IDs aceitos, para o schema de env recusar um valor inválido já no boot. */
export const CHAT_MODEL_IDS = Object.keys(providerByModel) as [string, ...string[]];

export function chatProviderKind(model: string): ChatProviderKind | undefined {
  return providerByModel[model as keyof typeof providerByModel];
}
