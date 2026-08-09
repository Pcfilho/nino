import { resources } from './resources';


const VOCABULARIO_DE_PRECO = {
  pt: [/\b(plano|planos|assinatura|assinar|premium)\b/i, /\bNino Pro\b/],
  en: [/\b(plan|plans|subscription|subscribe|premium|pro)\b/i],
} as const;

const LOCALES = Object.keys(resources) as (keyof typeof resources)[];

describe('CTA do plano no reveal não usa vocabulário de preço (#386, spec-01 §4a)', () => {
  it.each(LOCALES)('%s', (locale) => {
    const cta = resources[locale].translation.reveal.planCta;

    expect(typeof cta).toBe('string');
    expect(cta).toContain('{{name}}');

    for (const proibido of VOCABULARIO_DE_PRECO[locale]) {
      expect(cta).not.toMatch(proibido);
    }
  });

  it('o regex reprova a copy que o Paulo reprovou', () => {
    expect('Ver o plano do {{name}}').toMatch(VOCABULARIO_DE_PRECO.pt[0]);
    expect("See {{name}}'s plan").toMatch(VOCABULARIO_DE_PRECO.en[0]);
    expect('Conhecer o Nino Pro').toMatch(VOCABULARIO_DE_PRECO.pt[1]);
  });

  it('o regex NÃO reprova o coloquial "pro" (contração de "para o"), que é a voz do app', () => {
    for (const legitima of [
      'Ver o que eu posso fazer pro {{name}}',
      'Desbloqueie tudo pro {{name}}',
      'Dia livre pro carinho',
    ]) {
      for (const proibido of VOCABULARIO_DE_PRECO.pt) {
        expect(legitima).not.toMatch(proibido);
      }
    }
  });
});
