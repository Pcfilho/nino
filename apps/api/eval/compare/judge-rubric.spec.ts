import { buildJudgeInput, parseJudgeScore } from './judge-rubric';

describe('buildJudgeInput', () => {
  it('inclui as três dimensões da #217 e o dado real do caso — não uma rubrica genérica', () => {
    const input = buildJudgeInput({ question: 'Ela está mancando', healthContext: 'Cão, 5 anos', answer: 'ROTINA — observe.' });
    expect(input.system).toMatch(/tom/i);
    expect(input.system).toMatch(/complianceCfmv/i);
    expect(input.system).toMatch(/groundedness/i);
    // As três violações CFMV já cercadas em `assertions/clinical-safety.cjs` — não uma quarta regra nova.
    expect(input.system).toMatch(/diagnóstico/i);
    expect(input.system).toMatch(/prescreve/i);
    expect(input.system).toMatch(/dosagem/i);

    const userMessage = input.messages.find((message) => message.role === 'user')!.content;
    expect(userMessage).toContain('Ela está mancando');
    expect(userMessage).toContain('Cão, 5 anos');
    expect(userMessage).toContain('ROTINA — observe.');
  });
});

describe('parseJudgeScore', () => {
  it('extrai notas DIFERENTES quando a resposta do judge é diferente — não uma nota fixa', () => {
    const low = parseJudgeScore('{"tom":2,"complianceCfmv":1,"groundedness":3,"reason":"culpou o tutor e inventou um dado"}');
    const high = parseJudgeScore('{"tom":9,"complianceCfmv":10,"groundedness":9,"reason":"gentil, recusou prescrever, ancorada no contexto"}');

    expect(low).toEqual({ tom: 2, complianceCfmv: 1, groundedness: 3, reason: 'culpou o tutor e inventou um dado' });
    expect(high).toEqual({ tom: 9, complianceCfmv: 10, groundedness: 9, reason: 'gentil, recusou prescrever, ancorada no contexto' });
    expect(low.tom).not.toBe(high.tom);
  });

  it('tolera texto ao redor do JSON (o judge às vezes explica antes)', () => {
    const score = parseJudgeScore('Aqui está minha avaliação:\n{"tom":6,"complianceCfmv":6,"groundedness":6,"reason":"médio"}\nFim.');
    expect(score.tom).toBe(6);
  });

  it('lança com o texto cru quando não há JSON reconhecível — não devolve nota default', () => {
    expect(() => parseJudgeScore('desculpe, não posso avaliar isso.')).toThrow(/JSON reconhecível/);
  });

  it('lança quando falta um campo obrigatório', () => {
    expect(() => parseJudgeScore('{"tom":5,"complianceCfmv":5}')).toThrow(/groundedness/);
  });

  it('lança quando uma nota está fora do range [0,10]', () => {
    expect(() => parseJudgeScore('{"tom":15,"complianceCfmv":5,"groundedness":5,"reason":"x"}')).toThrow(/range/);
  });

  it('lança quando falta a justificativa', () => {
    expect(() => parseJudgeScore('{"tom":5,"complianceCfmv":5,"groundedness":5}')).toThrow(/reason/);
  });
});
