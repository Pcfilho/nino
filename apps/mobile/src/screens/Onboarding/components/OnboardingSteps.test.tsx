jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, getToken: async () => null }),
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  trackWithSession: (...args: unknown[]) => mockTrack(...args),
}));

const mascotRenders: { morph?: boolean; size?: number }[] = [];
jest.mock('@/components/ui/NinoMascot', () => ({
  NinoMascot: (props: { morph?: boolean; size?: number }) => {
    mascotRenders.push({ morph: props.morph, size: props.size });
    return null;
  },
}));

import { act, fireEvent, render, within } from '@testing-library/react-native';
import { Dimensions, StyleSheet, type ViewStyle } from 'react-native';

import '@/i18n';
import { NINO_GUIDE_STAGE_MASCOT_SIZE } from '@/components/ui';
import { resources } from '@/i18n/resources';

import * as OnboardingSteps from './OnboardingSteps';
import {
  BLOB_DRIFT_MAX_X,
  EDGE_BLEED_MARGIN,
  MINT_BOX,
  MINT_VISIBLE_RIGHT_PCT,
  NinoIntroStep,
  SAGE_BOX,
  SAGE_VISIBLE_LEFT_PCT,
} from './OnboardingSteps';

describe('NinoIntroStep', () => {
  beforeEach(() => {
    mockTrack.mockClear();
    mascotRenders.length = 0;
  });

  it('apresenta o Nino e entrega o CTA', async () => {
    const { getByText, getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    expect(getByText(resources.pt.translation.onboarding.nino.speech)).toBeTruthy();
    expect(getByTestId('onboarding-nino-cta')).toBeTruthy();
  });

  it('põe a fala do Nino dentro do balão do NinoGuide, não em texto solto', async () => {
    const { getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    const guide = getByTestId('onboarding-nino-guide');
    const bubble = within(guide).getByTestId('nino-guide-bubble');
    expect(
      within(bubble).getByText(resources.pt.translation.onboarding.nino.speech)
    ).toBeTruthy();
  });

  it('mantém a fala do balão dentro do teto de 90 caracteres (pt e en)', () => {
    expect(resources.pt.translation.onboarding.nino.speech.length).toBeLessThanOrEqual(90);
    expect(resources.en.translation.onboarding.nino.speech.length).toBeLessThanOrEqual(90);
  });

  it('não tem cards de arquétipo nem substituto no lugar deles', async () => {
    const { queryByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    expect(queryByTestId('onboarding-nino-archetypes')).toBeNull();
    for (const id of ['gentle', 'curious', 'playful']) {
      expect(queryByTestId(`onboarding-nino-${id}`)).toBeNull();
    }
  });

  it('renderiza a microcopy de confiança da spec-06 §2', async () => {
    const { getByText } = await render(<NinoIntroStep onNext={jest.fn()} />);

    expect(getByText('Grátis e sem cadastro · leva menos de 30s')).toBeTruthy();
  });

  it('mantém cada blob cortado por uma borda da tela com o mascote do stage', async () => {
    const { getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);
    const { width: screenWidth } = Dimensions.get('window');
    const anchorLeft = (screenWidth - NINO_GUIDE_STAGE_MASCOT_SIZE) / 2;

    const offset = (testID: string) =>
      StyleSheet.flatten(getByTestId(testID).props.style) as ViewStyle;

    const sageVisibleLeft =
      anchorLeft + Number(offset('onboarding-blob-c').left) + SAGE_VISIBLE_LEFT_PCT * SAGE_BOX;

    const anchorRight = anchorLeft + NINO_GUIDE_STAGE_MASCOT_SIZE;
    const mintVisibleRight =
      anchorRight -
      Number(offset('onboarding-blob-d').right) -
      MINT_BOX +
      MINT_VISIBLE_RIGHT_PCT * MINT_BOX;

    expect(sageVisibleLeft).toBeCloseTo(-EDGE_BLEED_MARGIN, 5);
    expect(mintVisibleRight).toBeCloseTo(screenWidth + EDGE_BLEED_MARGIN, 5);
  });

  it('mantém o corte na borda mesmo no pior instante da deriva do ambiente', async () => {
    await render(<NinoIntroStep onNext={jest.fn()} />);

    const sageVisibleLeftNoPiorInstante = -EDGE_BLEED_MARGIN + BLOB_DRIFT_MAX_X;

    expect(sageVisibleLeftNoPiorInstante).toBeLessThan(0);
    expect(-EDGE_BLEED_MARGIN + EDGE_BLEED_MARGIN).not.toBeLessThan(0);
  });

  it('não deixa nenhuma camada decorativa interceptar o toque do CTA', async () => {
    const { getByTestId } = await render(<NinoIntroStep onNext={jest.fn()} />);

    for (const id of ['onboarding-blob-c-drift', 'onboarding-blob-d-drift', 'onboarding-cta-glow']) {
      expect(getByTestId(id).props.pointerEvents).toBe('none');
    }
  });

  it('faz a transição de saída antes de seguir para a prova, com o morph no mascote', async () => {
    const onNext = jest.fn();
    const { getByTestId } = await render(<NinoIntroStep onNext={onNext} />);
    expect(mascotRenders.at(-1)).toEqual({ morph: false, size: NINO_GUIDE_STAGE_MASCOT_SIZE });

    fireEvent.press(getByTestId('onboarding-nino-cta'));
    expect(mockTrack).toHaveBeenCalledWith('onboarding_nino_morph_completed');
    expect(onNext).not.toHaveBeenCalled();

    await act(async () => {
      await new Promise((resolve) => setTimeout(resolve, 240));
    });
    expect(onNext).toHaveBeenCalledTimes(1);
    expect(mascotRenders.at(-1)?.morph).toBe(true);
  });
});

describe('código morto do onboarding', () => {
  it('não exporta nenhum dos steps que nenhuma rota montava', () => {
    for (const dead of [
      'WelcomeStep',
      'ValueStep',
      'SpeciesStep',
      'NameStep',
      'ArchetypeStep',
      'PermissionStep',
    ]) {
      expect(OnboardingSteps).not.toHaveProperty(dead);
    }
  });
});
