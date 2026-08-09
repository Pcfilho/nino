import { AnthropicChatProvider } from '../../src/modules/chat/anthropic-chat.provider';
import { chatProviderKind, type ChatProviderKind } from '../../src/modules/chat/chat-provider.registry';
import type { ChatProvider } from '../../src/modules/chat/chat-provider.port';

export const JUDGE_MODEL = 'claude-haiku-4-5';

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
