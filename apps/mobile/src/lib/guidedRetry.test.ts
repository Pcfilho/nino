import { GENERATION_GUARD_ERROR_CODES, RATING_TAGS } from '@nino/shared';

import { resources } from '@/i18n/resources';
import {
  GUIDED_RETRY_REASONS,
  guardRetryReason,
  guidedRetryBodyKey,
  guidedRetryCopyKeys,
  likenessRetryReason,
} from './guidedRetry';

function copyAt(locale: 'pt' | 'en', key: string): unknown {
  return key
    .split('.')
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === 'object' ? (node as Record<string, unknown>)[part] : undefined,
      resources[locale].translation,
    );
}

describe('guardRetryReason — os dois discursos (contrato §4)', () => {
  it.each([
    ['guard_no_pet', 'no-pet'],
    ['guard_human_subject', 'human-subject'],
    ['guard_multiple_pets', 'multiple-pets'],
    ['guard_pet_not_identifiable', 'not-identifiable'],
  ] as const)('%s tem causa própria (a foto é o problema)', (code, reason) => {
    expect(guardRetryReason(code)).toBe(reason);
  });

  it('cobre TODO código de guard que @nino/shared declara', () => {
    for (const code of GENERATION_GUARD_ERROR_CODES) {
      expect(guardRetryReason(code)).not.toBeNull();
    }
  });

  it.each([
    'qc_invalid_schema',
    'qc_empty_image',
    'qc_invalid_dimensions',
    'qc_missing_alpha',
    'qc_retry_budget_exhausted',
    'generation_failed',
  ] as const)('%s NÃO vira pedido de foto nova (a culpa é nossa)', (code) => {
    expect(guardRetryReason(code)).toBeNull();
  });

  it('código desconhecido/ausente também não pede foto nova', () => {
    expect(guardRetryReason(null)).toBeNull();
    expect(guardRetryReason(undefined)).toBeNull();
    expect(guardRetryReason('guard_something_new_from_the_future')).toBeNull();
  });

  it('as quatro causas de guard falam DIFERENTE entre si (não é uma fala só com quatro nomes)', () => {
    const falas = GENERATION_GUARD_ERROR_CODES.map((code) => {
      const reason = guardRetryReason(code);
      return copyAt('pt', guidedRetryBodyKey(reason!));
    });
    expect(new Set(falas).size).toBe(GENERATION_GUARD_ERROR_CODES.length);
  });
});

describe('likenessRetryReason — a dica sai da tag que o tutor marcou', () => {
  it.each([
    ['focinho-diferente', 'likeness-snout'],
    ['cor-errada', 'likeness-light'],
    ['raca-errada', 'likeness-body'],
    ['uncanny', 'likeness-face'],
    ['feio', 'likeness-face'],
  ] as const)('%s puxa a dica de %s', (tag, reason) => {
    expect(likenessRetryReason([tag])).toBe(reason);
  });

  it('toda RATING_TAG existente tem dica (nenhuma cai no silêncio por esquecimento)', () => {
    for (const tag of RATING_TAGS) {
      expect(likenessRetryReason([tag])).not.toBe('likeness-default');
    }
  });

  it('a tag mais específica ganha quando o tutor marca várias', () => {
    expect(likenessRetryReason(['feio', 'focinho-diferente'])).toBe('likeness-snout');
  });

  it('sem tag marcada, a dica padrão ainda nomeia ações concretas', () => {
    const reason = likenessRetryReason([]);
    expect(reason).toBe('likeness-default');
    const fala = String(copyAt('pt', guidedRetryBodyKey(reason)));
    // O piso é "acionável": frente, luz e focinho. Nunca um "tenta de novo" pelado.
    expect(fala).toMatch(/frente/i);
    expect(fala).toMatch(/luz/i);
    expect(fala).toMatch(/focinho/i);
  });
});

describe('cercas de copy da 2ª tentativa (#342)', () => {
  const keys = guidedRetryCopyKeys();

  it.each(['pt', 'en'] as const)('toda chave da 2ª tentativa resolve em %s', (locale) => {
    for (const key of keys) {
      expect(typeof copyAt(locale, key)).toBe('string');
    }
  });

  it('nenhuma fala vaza vocabulário cru do wire', () => {
    const rawWire = /guard_|qc_|generation_failed|statusCode|429/i;
    for (const locale of ['pt', 'en'] as const) {
      for (const key of keys) {
        expect(String(copyAt(locale, key))).not.toMatch(rawWire);
      }
    }
  });

  // A frase proibida da issue, nas duas línguas: "tentativa sem orientação é rolar o dado com o
  // dinheiro do Paulo". Mora fora dos testes porque a cerca vale em DOIS sítios — a dica e o CTA.
  const SEM_ORIENTACAO =
    /(tent(?:a|e|ar)\s+(?:de novo|outra vez|novamente)|try again|one more time|another try)/i;

  it('nenhuma dica é um "tenta de novo" pelado — todas mandam mudar ALGO na foto', () => {
    const acionavel =
      /(frente|perto|pertinho|luz|corpo|olhos|focinho|quadro|um só|front|close|light|body|eyes|snout|middle|single|just them)/i;
    for (const locale of ['pt', 'en'] as const) {
      for (const reason of GUIDED_RETRY_REASONS) {
        const fala = String(copyAt(locale, guidedRetryBodyKey(reason)));
        expect(fala).toMatch(acionavel);
        expect(fala).not.toMatch(SEM_ORIENTACAO);
      }
    }
  });

  // ── Revisão do PR #424: a cerca acima só percorria as DICAS, e dica nunca esteve em risco.
  // O que a issue proíbe é um BOTÃO pelado de "tentar de novo" — e o botão é
  // `reveal.guidedRetry.accept`, que a cerca não olhava. Trocar o CTA por "Tenta de novo" nos dois
  // locales deixava a suíte inteira verde.
  it('o CTA da 2ª tentativa nomeia a ação (tirar outra FOTO), nunca um "tentar de novo" pelado', () => {
    for (const locale of ['pt', 'en'] as const) {
      const cta = String(copyAt(locale, 'reveal.guidedRetry.accept'));
      expect(cta).toMatch(/(foto|photo)/i);
      expect(cta).not.toMatch(SEM_ORIENTACAO);
    }
  });

  // A cerca do CTA é deliberadamente estreita: o `ownership` PRECISA poder dizer "me deixa tentar
  // outra vez?" / "can I try again?" — ali a frase é o Nino assumindo o erro, não um botão sem
  // orientação. Este teste existe pra que endurecer a cerca acima não estrague a fala de cima.
  it('a fala de assumir o erro CONTINUA podendo pedir outra chance (a cerca é do botão, não do texto)', () => {
    expect(String(copyAt('pt', 'reveal.guidedRetry.ownership'))).toMatch(SEM_ORIENTACAO);
    expect(String(copyAt('en', 'reveal.guidedRetry.ownership'))).toMatch(SEM_ORIENTACAO);
  });

  it('cada causa tem a sua chave — nenhuma reaproveitada por engano', () => {
    const bodyKeys = GUIDED_RETRY_REASONS.map(guidedRetryBodyKey);
    // 'likeness-face' cobre uncanny/feio, mas as CAUSAS continuam distintas 1:1 com as chaves.
    expect(new Set(bodyKeys).size).toBe(GUIDED_RETRY_REASONS.length);
  });
});
