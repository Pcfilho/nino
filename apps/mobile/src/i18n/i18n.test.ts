jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import i18n from './index';
import { resources } from './resources';

describe('i18n', () => {
  it('resolve chave em pt por padrão', () => {
    expect(i18n.t('common.save')).toBe('Salvar');
  });

  // §11.5 do spec-06, a metade ANTI-CUSTÓDIA, nos DOIS idiomas.
  //
  // O pedido de conta pós-reveal (#341) pode vender continuidade do cuidado e nada mais. A
  // tentação de conversão é dizer "crie a conta pra não perder o cartoon", e ela é proibida:
  // compartilhar e salvar já são livres sem conta (#340), então prender o arquivo seria mentira
  // e chantagem ao mesmo tempo. A defesa é a frase explícita que devolve o cartoon ao tutor.
  //
  // O teste de rota (`capture.test.tsx`) cobre só o pt, porque é o idioma que ele renderiza.
  // A tradução en é onde a cerca some sem ninguém ver: um tradutor "melhorando a conversão"
  // derruba a frase e nenhum teste de tela passa perto dela.
  it('o pedido de conta nunca sugere que o cartoon depende da conta (pt e en)', () => {
    const pt = resources.pt.translation.auth.signup.anchored.body;
    const en = resources.en.translation.auth.signup.anchored.body;

    expect(pt).toContain('O cartoon já é seu de qualquer jeito, com ou sem conta.');
    expect(en).toContain('The cartoon is yours either way, account or not.');
    // A outra metade da mesma seção: o que a conta vende é a continuidade do cuidado.
    expect(pt).toMatch(/carteira de vacina/);
    expect(en).toMatch(/vaccination wallet/);
  });

  it('comunica no paywall a vantagem diária Pro sem prometer um limite fixo', () => {
    expect({
      pt: {
        subtitle: resources.pt.translation.paywall.subtitle,
        drPetBenefit: resources.pt.translation.paywall.benefit.drPet,
      },
      en: {
        subtitle: resources.en.translation.paywall.subtitle,
        drPetBenefit: resources.en.translation.paywall.benefit.drPet,
      },
    }).toEqual({
      pt: {
        subtitle: "HD sem marca d'água, set completo de expressões e limite diário ampliado no Dr. Pet.",
        drPetBenefit: 'Limite diário ampliado no Dr. Pet',
      },
      en: {
        subtitle: 'HD with no watermark, the full expression set, and a higher daily Dr. Pet limit.',
        drPetBenefit: 'Higher daily Dr. Pet limit',
      },
    });
  });
});
