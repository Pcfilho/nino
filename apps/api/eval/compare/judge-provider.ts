import { AnthropicChatProvider } from '../../src/modules/chat/anthropic-chat.provider';
import { chatProviderKind, type ChatProviderKind } from '../../src/modules/chat/chat-provider.registry';
import type { ChatProvider } from '../../src/modules/chat/chat-provider.port';

/**
 * Judge cross-vendor da #217: "judge da mesma família favorece os irmãos; só o serving é
 * centralizado no Google, não o eval" (corpo da issue). `claude-haiku-4-5` já é o único modelo
 * `anthropic` na allowlist de produção (`chat-provider.registry.ts` — é o rollback operacional do
 * Dr. Pet), então reaproveitá-lo como judge não introduz um provider novo no repo.
 */
export const JUDGE_MODEL = 'claude-haiku-4-5';

// Guarda de import: se algum dia a allowlist deixar de marcar `claude-haiku-4-5` como `anthropic`
// (ou o remover), este módulo quebra ALTO, na hora de carregar — não em silêncio na primeira
// comparação paga que alguém rodar meses depois. A IIFE devolve o tipo já estreitado para
// 'anthropic' — não `ChatProviderKind | undefined` — para o resto do arquivo não precisar
// reafirmar essa checagem.
const judgeVendor: ChatProviderKind = (() => {
  const resolved = chatProviderKind(JUDGE_MODEL);
  if (resolved !== 'anthropic') {
    throw new Error(
      `JUDGE_MODEL="${JUDGE_MODEL}" não resolve para o vendor "anthropic" em chat-provider.registry.ts ` +
        '(resolveu: ' + String(resolved) + '). O judge cross-vendor do eval (#217) ficou sem fornecedor.',
    );
  }
  return resolved;
})();

export interface CreatedJudge {
  vendor: ChatProviderKind;
  model: string;
  provider: ChatProvider;
}

/**
 * Escolhe e constrói o judge, garantindo que ele NUNCA é do mesmo fornecedor do modelo sob teste.
 * Lança em vez de escolher silenciosamente outro modelo — a régua da #217 é "judge de OUTRO
 * vendor", não "judge qualquer".
 */
export function createJudgeProvider(modelUnderTest: string, anthropicApiKey: string | undefined): CreatedJudge {
  const underTestVendor = chatProviderKind(modelUnderTest);
  if (!underTestVendor) {
    throw new Error(`Modelo sob teste "${modelUnderTest}" não está na allowlist do chat-provider.registry.ts.`);
  }
  if (underTestVendor === judgeVendor) {
    throw new Error(
      `Judge cross-vendor violado: o modelo sob teste "${modelUnderTest}" e o judge "${JUDGE_MODEL}" ` +
        `são ambos do fornecedor "${judgeVendor}". A #217 existe porque um judge da mesma família ` +
        'favorece os irmãos — trocar de modelo sob teste sem trocar de vendor do judge apaga a cerca.',
    );
  }
  if (!anthropicApiKey) {
    throw new Error(
      'ANTHROPIC_API_KEY ausente — o judge cross-vendor (Haiku, #217) não pode rodar sem ela. ' +
        'Isto tem que falhar aqui, não pular a nota em silêncio (essa foi a causa-raiz da #477).',
    );
  }
  return { vendor: judgeVendor, model: JUDGE_MODEL, provider: new AnthropicChatProvider(anthropicApiKey, JUDGE_MODEL) };
}
