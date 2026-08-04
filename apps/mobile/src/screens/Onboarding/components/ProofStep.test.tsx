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

// Material de teste, não vitrine: os números são o que o `require()` de uma imagem devolve em RN.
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

  // ⚠️ A CERCA DA #603, e ela é sobre a COSTURA, não sobre o desenho de nenhum dos dois estados.
  // O defeito era a copy "Cartoons que eu já fiz, do jeito que saíram" no ar com `PROOF_PAIRS = []`,
  // sob quatro molduras cinzas: a tela prometia resultado e entregava ícone de imagem quebrada, no
  // passo anterior ao pedido da foto. Este teste lê a constante REAL que vai ao ar e cobra a
  // consequência dela nos dois sentidos — é por isso que ele tem `if`: o contrato é condicional.
  // Preencher a vitrine mantém a cerca verde; prometer sem material a derruba.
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
  // O estado sem pares tem que AFIRMAR alguma coisa verdadeira, senão volta a ser buraco. O que ele
  // afirma é o traço (arte do próprio Nino, mesmo style-anchor do cartoon do pet) e o que ele não
  // tem, em uma linha, para que o silêncio não insinue uma vitrine inexistente.
  // A fala mora no BALÃO, não em título solto: tela que EXPLICA usa `NinoGuide` (nino-guide.md §1).
  // A cerca é o `within` — com a mesma frase num <Text> solto abaixo do mascote (a forma que a
  // cerca `check-nino-mascot-imports.js` reprovou) qualquer `getByText` continuaria passando.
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

  // Direction §3.2 (padrão B) e spec-06 §8: o sujeito ROMPE a borda do blob. A conta parte da
  // fração de padding transparente do PNG, não do topo da caixa do mascote — assumir que a arte
  // começa no topo da caixa é o erro que faz a orelha nascer DENTRO do blob sem quebrar teste
  // nenhum. A segunda asserção é a ponta que prova o defeito: sem o deslocamento do blob, a mesma
  // conta dá negativo, ou seja, o blob cobriria a orelha.
  it('mantém a orelha do Nino acima da borda do blob', () => {
    const inkTop = MASCOT_INK_TOP_RATIO * NINO_GUIDE_STAGE_MASCOT_SIZE;
    const blobTop = PROOF_BLOB_TOP + BLOB_A_TOP_RATIO * PROOF_BLOB_SIZE;

    expect(blobTop - inkTop).toBeGreaterThanOrEqual(16);
    expect(BLOB_A_TOP_RATIO * PROOF_BLOB_SIZE - inkTop).toBeLessThan(0);
  });

  // A outra ponta, e é a que protege o balão: o contorno do blob termina DENTRO da caixa do
  // mascote. Pêssego atrás do balão apaga a hairline que faz o balão existir (a mesma medida que
  // produziu o platô frio do `WelcomeStage`), e nenhum teste de render enxerga "a borda sumiu".
  it('não deixa o pêssego chegar embaixo do balão', () => {
    const blobBottom = PROOF_BLOB_TOP + BLOB_A_BOTTOM_RATIO * PROOF_BLOB_SIZE;

    expect(blobBottom).toBeLessThanOrEqual(NINO_GUIDE_STAGE_MASCOT_SIZE);
  });

  // `includeHiddenElements` porque o blob é decorativo e sai da árvore de acessibilidade de
  // propósito — é o mesmo motivo pelo qual ele também não pode capturar toque.
  it('não deixa o blob interceptar o toque', async () => {
    const { getByTestId } = await render(<ProofStep onNext={jest.fn()} />);

    const blob = getByTestId('onboarding-proof-blob', { includeHiddenElements: true });
    expect(blob.props.pointerEvents).toBe('none');
  });
});

describe('ProofGallery — a vitrine, quando houver pares', () => {
  // A vitrine tem que continuar montando sem redesenho no dia em que os pares chegarem: é essa
  // promessa que permite deixar `PROOF_PAIRS` vazio sem congelar o componente.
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
  // Medido no simulador com `docs/design/tools/density-check.py`, não estimado: com os três pesos
  // iguais a 0.6:1:1 o maior vão interno deu 13.4% contra um teto de 12%, enquanto o topo morto
  // sobrava (3.5% contra 12%). Engordar o vão de TOPO é o que encolhe os internos, porque os dois
  // respondem a réguas diferentes (D4 e D2) e só uma delas estava perto do teto.
  //
  // Esta cerca existe porque a correção é INVISÍVEL no código: três constantes numéricas que um
  // "padronizador" reequilibra para 1:1:1 de boa-fé, e nada fica vermelho — a tela volta a reprovar
  // só na próxima vez que alguém rodar a régua num screenshot.
  it('mantém o vão de topo mais pesado que os internos', () => {
    expect(TOP_SPACER_FLEX).toBeGreaterThan(STAGE_SPACER_FLEX);
    expect(TOP_SPACER_FLEX).toBeGreaterThan(STEPS_SPACER_FLEX);
  });

  // O teto do D2 é 12% da altura, e o maior vão interno é `1 / (soma dos pesos)` da folga total.
  // Com a folga medida em ~35% da tela, a soma precisa passar de ~2.9 para o vão caber no teto.
  // Fixar a soma mínima cobra o RESULTADO, não a escolha de cada peso: quem quiser redistribuir
  // pode, desde que não volte a apertar os vãos internos.
  it('soma pesos suficientes para o maior vão caber no teto de 12%', () => {
    const soma = TOP_SPACER_FLEX + STAGE_SPACER_FLEX + STEPS_SPACER_FLEX;
    const folgaMedidaDaTela = 0.35;

    expect(folgaMedidaDaTela / soma).toBeLessThanOrEqual(0.12);
  });
});

describe('copy da prova', () => {
  // pt e en andam juntos (copy-voice §6). A fala do balão tem teto de 90 (nino-guide.md §2.0) e o
  // rótulo de botão, de 22 (copy-voice §3) — os dois estouram sem quebrar nada quando alguém junta
  // duas frases numa, que foi como o teto do welcome quase caiu.
  it('respeita os tetos de forma, nos dois idiomas', () => {
    for (const idioma of [resources.pt, resources.en]) {
      const proof = idioma.translation.onboarding.proof;
      expect(proof.title.length).toBeLessThanOrEqual(32);
      expect(proof.style.speech.length).toBeLessThanOrEqual(90);
      expect(proof.cta.length).toBeLessThanOrEqual(22);
    }
  });
});
