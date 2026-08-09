jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import i18n from './index';
import { resources } from './resources';

describe('i18n', () => {
  it('resolve chave em pt por padrão', () => {
    expect(i18n.t('common.save')).toBe('Salvar');
  });

  it('o pedido de conta nunca sugere que o cartoon depende da conta (pt e en)', () => {
    const pt = resources.pt.translation.auth.signup.anchored.body;
    const en = resources.en.translation.auth.signup.anchored.body;

    expect(pt).toContain('O cartoon já é seu de qualquer jeito, com ou sem conta.');
    expect(en).toContain('The cartoon is yours either way, account or not.');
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
