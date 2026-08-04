import type { ChatMessage } from '@nino/shared';

import {
  DRPET_DAILY_LIMIT_FREE,
  DRPET_DAILY_LIMIT_PRO,
  countMessagesSentToday,
  resolveDrPetQuota,
} from './quota';

function message(partial: Partial<ChatMessage> & Pick<ChatMessage, 'role' | 'createdAt'>): ChatMessage {
  return {
    id: partial.id ?? 'msg',
    turnId: 'turn',
    content: '',
    status: 'completed',
    disclaimer: null,
    promptVersion: null,
    modelId: null,
    ...partial,
  };
}

// O relógio local do teste: 2026-07-28 às 21h. Datas montadas com `new Date(y, m, d, h)` (não
// ISO) porque a fronteira que a cota respeita é a MEIA-NOITE LOCAL do tutor — construir em UTC
// faria o teste passar ou falhar conforme o fuso da máquina, que é o defeito que ele existe pra
// pegar.
const NOW = new Date(2026, 6, 28, 21, 0, 0);
const userAt = (date: Date, id: string) =>
  message({ id, role: 'user', createdAt: date.toISOString() });

describe('cota diária do Dr. Pet (spec-07 §6/§6b, canon monetization.md §3)', () => {
  it('conta só as mensagens DO TUTOR e só as de hoje', () => {
    const messages = [
      userAt(new Date(2026, 6, 27, 23, 30), 'ontem'),
      userAt(new Date(2026, 6, 28, 0, 5), 'hoje-1'),
      userAt(new Date(2026, 6, 28, 20, 0), 'hoje-2'),
      message({ id: 'resposta', role: 'assistant', createdAt: new Date(2026, 6, 28, 20, 1).toISOString() }),
    ];

    expect(countMessagesSentToday(messages, NOW)).toBe(2);
  });

  it('grátis: 3/dia, aviso só na penúltima e nada antes disso', () => {
    const semNada = resolveDrPetQuota({ messages: [], isPro: false, now: NOW });
    expect(semNada).toEqual({ limit: DRPET_DAILY_LIMIT_FREE, used: 0, remaining: 3, state: 'ok' });

    const uma = resolveDrPetQuota({
      messages: [userAt(NOW, 'a')],
      isPro: false,
      now: NOW,
    });
    expect(uma.state).toBe('ok');

    const duas = resolveDrPetQuota({
      messages: [userAt(NOW, 'a'), userAt(NOW, 'b')],
      isPro: false,
      now: NOW,
    });
    expect(duas).toEqual({ limit: 3, used: 2, remaining: 1, state: 'warning' });
  });

  it('grátis: a terceira fecha o dia', () => {
    const quota = resolveDrPetQuota({
      messages: [userAt(NOW, 'a'), userAt(NOW, 'b'), userAt(NOW, 'c')],
      isPro: false,
      now: NOW,
    });

    expect(quota).toEqual({ limit: 3, used: 3, remaining: 0, state: 'exhausted' });
  });

  it('pro: teto maior e aviso a ~25/30, nunca o mesmo ponto do grátis', () => {
    const messages = Array.from({ length: 24 }, (_, index) => userAt(NOW, `m${index}`));

    expect(resolveDrPetQuota({ messages, isPro: true, now: NOW })).toEqual({
      limit: DRPET_DAILY_LIMIT_PRO,
      used: 24,
      remaining: 6,
      state: 'ok',
    });
    expect(
      resolveDrPetQuota({ messages: [...messages, userAt(NOW, 'm24')], isPro: true, now: NOW }).state,
    ).toBe('warning');
    // As mesmas 24 mensagens estouram o grátis muito antes: o teto é por tier, não por tela.
    expect(resolveDrPetQuota({ messages, isPro: false, now: NOW }).state).toBe('exhausted');
  });

  it('a virada do dia devolve a cota inteira (reset à meia-noite LOCAL)', () => {
    const ontem = [
      userAt(new Date(2026, 6, 27, 9), 'a'),
      userAt(new Date(2026, 6, 27, 10), 'b'),
      userAt(new Date(2026, 6, 27, 11), 'c'),
    ];

    expect(resolveDrPetQuota({ messages: ontem, isPro: false, now: new Date(2026, 6, 27, 12) }).state).toBe(
      'exhausted',
    );
    expect(resolveDrPetQuota({ messages: ontem, isPro: false, now: new Date(2026, 6, 28, 0, 1) })).toEqual({
      limit: 3,
      used: 0,
      remaining: 3,
      state: 'ok',
    });
  });

  it('o servidor tem a palavra final: 429 de cota fecha o dia mesmo com a contagem local folgada', () => {
    const quota = resolveDrPetQuota({
      messages: [userAt(NOW, 'a')],
      isPro: false,
      now: NOW,
      exhaustedByServer: true,
    });

    // A conta local não some — ela é o que o tutor vê; o que muda é a decisão.
    expect(quota.remaining).toBe(2);
    expect(quota.state).toBe('exhausted');
  });

  it('a resposta EM VOO não consome cota: só mensagem do tutor conta', () => {
    const quota = resolveDrPetQuota({
      messages: [
        userAt(NOW, 'a'),
        userAt(NOW, 'b'),
        message({ id: 'voando', role: 'assistant', status: 'processing', createdAt: NOW.toISOString() }),
      ],
      isPro: false,
      now: NOW,
    });

    expect(quota.used).toBe(2);
    expect(quota.state).toBe('warning');
  });
});
