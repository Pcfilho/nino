jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import { act, fireEvent, render } from '@testing-library/react-native';

import '@/i18n';

import { DrPetQuotaCard } from './DrPetQuotaCard';

describe('DrPetQuotaCard (spec-07 §6/§6b, ADR 0007 §3)', () => {
  it('grátis: convida sem culpa e nomeia o que o plano libera', async () => {
    const { getByText, queryByTestId } = await render(
      <DrPetQuotaCard isPro={false} personaName="Dr. Rex" />,
    );

    expect(
      getByText(
        'Suas conversas de hoje acabaram. Elas voltam amanhã, ou o plano completo libera o Dr. Rex sempre.',
      ),
    ).toBeTruthy();
    // Sem handoff CFMV no grátis: o encaminhamento é do TETO do pro (§6b), onde uso intenso pode
    // ser preocupação real. Aqui ele soaria como alarme onde só houve fim de cota.
    expect(queryByTestId('dr-pet-quota-handoff')).toBeNull();
  });

  // O botão que o §6 pede existe e é OUTLINE — nunca a pílula laranja cheia (§1: neste espaço a
  // regra "um CTA laranja por tela" vira zero). #502: o destino DEFAULT virou o `/paywall`, que
  // ganhou endereço no stack de Perfil; a prop continua existindo como sobrescrita, e é ela que
  // torna o convite testável sem navegador montado.
  it('grátis com destino: CTA outline dispara o upsell', async () => {
    const onPressUpgrade = jest.fn();
    const { getByTestId, getByText } = await render(
      <DrPetQuotaCard isPro={false} personaName="Dr. Rex" onPressUpgrade={onPressUpgrade} />,
    );

    expect(getByText('Ver o plano completo')).toBeTruthy();
    await act(async () => {
      fireEvent.press(getByTestId('dr-pet-quota-cta'));
    });
    expect(onPressUpgrade).toHaveBeenCalled();
  });

  it('pro NUNCA recebe upsell, mesmo com destino em mãos: o teto vira handoff CFMV', async () => {
    const onPressUpgrade = jest.fn();
    const { getByText, getByTestId, queryByTestId } = await render(
      <DrPetQuotaCard isPro personaName="Dr. Rex" onPressUpgrade={onPressUpgrade} />,
    );

    expect(getByText('Foram muitas conversas hoje! O Dr. Rex volta amanhã cedinho 🩺')).toBeTruthy();
    expect(getByTestId('dr-pet-quota-handoff')).toBeTruthy();
    expect(queryByTestId('dr-pet-quota-cta')).toBeNull();
    expect(onPressUpgrade).not.toHaveBeenCalled();
  });
});
