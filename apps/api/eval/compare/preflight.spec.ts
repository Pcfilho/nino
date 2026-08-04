import { preflightCompareEnv } from './preflight';

describe('preflightCompareEnv', () => {
  it('devolve as DUAS chaves quando ambas estão presentes, sem alterar o valor', () => {
    const result = preflightCompareEnv({ GOOGLE_API_KEY: 'g-1', ANTHROPIC_API_KEY: 'a-1' });
    expect(result).toEqual({ googleApiKey: 'g-1', anthropicApiKey: 'a-1' });
  });

  it('falha alto listando as DUAS quando nenhuma está presente — não pula em silêncio (#477)', () => {
    expect(() => preflightCompareEnv({})).toThrow(/GOOGLE_API_KEY.*ANTHROPIC_API_KEY|ANTHROPIC_API_KEY.*GOOGLE_API_KEY/s);
  });

  it('acusa só a que falta quando falta GOOGLE_API_KEY', () => {
    expect(() => preflightCompareEnv({ ANTHROPIC_API_KEY: 'a-1' })).toThrow('GOOGLE_API_KEY');
  });

  it('acusa só a que falta na LISTA de faltantes quando falta ANTHROPIC_API_KEY (a chave do judge cross-vendor)', () => {
    let thrown: Error | undefined;
    try {
      preflightCompareEnv({ GOOGLE_API_KEY: 'g-1' });
    } catch (error) {
      thrown = error as Error;
    }
    // A lista de faltantes ("faltando: X, Y") tem que citar SÓ a que falta — GOOGLE_API_KEY ainda
    // aparece na frase explicativa do preflight, então o teste isola a lista, não a mensagem toda.
    const missingList = /faltando: ([^.]+)\./.exec(thrown?.message ?? '')?.[1];
    expect(missingList).toBe('ANTHROPIC_API_KEY');
  });
});
