jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

jest.mock('@/auth/AuthProvider', () => ({
  useAuth: () => ({ user: null, loading: false, getToken: async () => null }),
}));

jest.mock('@/lib/analytics', () => ({
  trackWithSession: jest.fn(),
}));

import { fireEvent, render, within } from '@testing-library/react-native';

import '@/i18n';
import { NINO_GUIDE_STAGE_MASCOT_SIZE } from '@/components/ui';
import { resources } from '@/i18n/resources';

import {
  BLOB_A_BOTTOM_RATIO,
  BLOB_A_TOP_RATIO,
  MASCOT_INK_TOP_RATIO,
  PROOF_BLOB_SIZE,
  PROOF_BLOB_TOP,
  PROOF_PAIRS,
  ProofGallery,
  ProofStep,
  STAGE_SPACER_FLEX,
  STEPS_SPACER_FLEX,
  TOP_SPACER_FLEX,
  type ProofPair,
} from './ProofStep';

const copy = resources.pt.translation.onboarding.proof;

const PARES_DE_TESTE: readonly ProofPair[] = [
  { id: 'rex', before: 1, after: 2 },
  { id: 'mel', before: 3, after: 4 },
];

describe('ProofStep', () => {
  it('o CTA segue para o valor', async () => {
    const onNext = jest.fn();
    const { getByTestId } = await render(<ProofStep onNext={onNext} />);

    expect(getByTestId('onboarding-proof-step')).toBeTruthy();
    fireEvent.press(getByTestId('onboarding-proof-cta'));
    expect(onNext).toHaveBeenCalledTimes(1);
  });

  it('a promessa de cartoons prontos só existe junto de pares reais', async () => {
    const { queryByText, queryByTestId } = await render(<ProofStep onNext={jest.fn()} />);

    if (PROOF_PAIRS.length === 0) {
      expect(queryByText(copy.body)).toBeNull();
      expect(queryByTestId('onboarding-proof-gallery')).toBeNull();
      expect(queryByTestId('onboarding-proof-pair-0')).toBeNull();
      expect(queryByTestId('onboarding-proof-style')).toBeTruthy();
      return;
    }
    expect(queryByText(copy.body)).toBeTruthy();
    expect(queryByTestId('onboarding-proof-pair-0')).toBeTruthy();
    expect(queryByTestId('onboarding-proof-style')).toBeNull();
  });
});

describe('ProofStep — a prova de traço (sem pares)', () => {
  it('prova o traço pela fala do Nino, dentro do balão', async () => {
    const { getByTestId } = await render(<ProofStep onNext={jest.fn()} />);

    const guide = getByTestId('onboarding-proof-guide');
    const bubble = within(guide).getByTestId('nino-guide-bubble');
    expect(within(bubble).getByText(copy.style.speech)).toBeTruthy();
  });

  it('declara em uma linha o que a tela ainda não tem', async () => {
    const { getByTestId } = await render(<ProofStep onNext={jest.fn()} />);

    expect(getByTestId('onboarding-proof-style-note').props.children).toBe(copy.style.note);
  });

  it('mantém a orelha do Nino acima da borda do blob', () => {
    const inkTop = MASCOT_INK_TOP_RATIO * NINO_GUIDE_STAGE_MASCOT_SIZE;
    const blobTop = PROOF_BLOB_TOP + BLOB_A_TOP_RATIO * PROOF_BLOB_SIZE;

    expect(blobTop - inkTop).toBeGreaterThanOrEqual(16);
    expect(BLOB_A_TOP_RATIO * PROOF_BLOB_SIZE - inkTop).toBeLessThan(0);
  });

  it('não deixa o pêssego chegar embaixo do balão', () => {
    const blobBottom = PROOF_BLOB_TOP + BLOB_A_BOTTOM_RATIO * PROOF_BLOB_SIZE;

    expect(blobBottom).toBeLessThanOrEqual(NINO_GUIDE_STAGE_MASCOT_SIZE);
  });

  it('não deixa o blob interceptar o toque', async () => {
    const { getByTestId } = await render(<ProofStep onNext={jest.fn()} />);

    const blob = getByTestId('onboarding-proof-blob', { includeHiddenElements: true });
    expect(blob.props.pointerEvents).toBe('none');
  });
});

describe('ProofGallery — a vitrine, quando houver pares', () => {
  it('monta um quadro antes e um depois por par', async () => {
    const { getByTestId, getAllByText } = await render(<ProofGallery pairs={PARES_DE_TESTE} />);

    expect(getByTestId('onboarding-proof-pair-0')).toBeTruthy();
    expect(getByTestId('onboarding-proof-pair-1')).toBeTruthy();
    expect(getAllByText(copy.before)).toHaveLength(2);
    expect(getAllByText(copy.after)).toHaveLength(2);
  });

  it('só a vitrine carrega a copy que promete cartoons prontos', async () => {
    const { getByText } = await render(<ProofGallery pairs={PARES_DE_TESTE} />);

    expect(getByText(copy.title)).toBeTruthy();
    expect(getByText(copy.body)).toBeTruthy();
  });
});

describe('densidade da prova (#603, gate de 2026-07-29)', () => {
  it('mantém o vão de topo mais pesado que os internos', () => {
    expect(TOP_SPACER_FLEX).toBeGreaterThan(STAGE_SPACER_FLEX);
    expect(TOP_SPACER_FLEX).toBeGreaterThan(STEPS_SPACER_FLEX);
  });

  it('soma pesos suficientes para o maior vão caber no teto de 12%', () => {
    const soma = TOP_SPACER_FLEX + STAGE_SPACER_FLEX + STEPS_SPACER_FLEX;
    const folgaMedidaDaTela = 0.35;

    expect(folgaMedidaDaTela / soma).toBeLessThanOrEqual(0.12);
  });
});

describe('copy da prova', () => {
  it('respeita os tetos de forma, nos dois idiomas', () => {
    for (const idioma of [resources.pt, resources.en]) {
      const proof = idioma.translation.onboarding.proof;
      expect(proof.title.length).toBeLessThanOrEqual(32);
      expect(proof.style.speech.length).toBeLessThanOrEqual(90);
      expect(proof.cta.length).toBeLessThanOrEqual(22);
    }
  });
});
