jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockParams: { species?: string } = {};
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
}));

const mockTrack = jest.fn();
jest.mock('@/lib/analytics', () => ({
  track: (...args: unknown[]) => mockTrack(...args),
}));

const actualShared = jest.requireActual('@nino/shared') as typeof import('@nino/shared');
const mockWeightBenchmark = jest.fn(actualShared.weightBenchmark);
// Espião, não dublê: o default DELEGA para a função real (`jest.fn(actual)`), então as cercas de
// valor abaixo continuam medindo a tabela shipada — não um número que este arquivo inventou. O
// espião existe só para a terceira cerca poder trocar o retorno e provar que a tela SEGUE a
// função (`docs/agents/cercas-de-teste.md`: mock que devolve valor fixo apaga o defeito junto com
// a dependência).
jest.mock('@nino/shared', () => ({
  ...(jest.requireActual('@nino/shared') as object),
  weightBenchmark: (
    ...args: Parameters<typeof import('@nino/shared').weightBenchmark>
  ): ReturnType<typeof import('@nino/shared').weightBenchmark> => mockWeightBenchmark(...args),
}));

// #574: inset de baixo NÃO-TRIVIAL (não 0, e diferente do `pb-8` do shell) — é o que permite provar
// que o conteúdo soma o inset em vez de medir a distância até a borda do sheet.
const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { render } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import '@/i18n';

import { SizeReferenceScreen } from './SizeReferenceScreen';

// ==============================================================================================
// #573 · o porte não explicava o que é pequeno/médio/grande, e a referência em quilos já existia
// versionada (`weightBenchmark`, nino-static-species-size-v1) sendo consumida só pela curva de peso.
//
// Nenhuma cerca aqui compara com número literal escrito neste arquivo: as duas primeiras comparam
// com o retorno de `weightBenchmark()` (então mudar a tabela em `@nino/shared` move os dois lados
// juntos) e a terceira prova que a tela LÊ a função em vez de carregar uma cópia dos números.
// ==============================================================================================
describe('SizeReferenceScreen (#573, referência de porte)', () => {
  beforeEach(() => {
    delete mockParams.species;
    mockTrack.mockClear();
    mockWeightBenchmark.mockImplementation(actualShared.weightBenchmark);
  });

  it('as faixas de cão vêm de weightBenchmark(), não de número escrito na tela', async () => {
    mockParams.species = 'dog';
    const { getByTestId } = await render(<SizeReferenceScreen />);

    for (const size of actualShared.PET_SIZE_CATEGORIES) {
      const { minKg, maxKg } = actualShared.weightBenchmark('dog', size);
      expect(JSON.stringify(getByTestId(`size-reference-${size}`))).toContain(
        `${minKg} a ${maxKg} kg`
      );
    }
  });

  // A espécie MUDA a tabela (gato não é cão em miniatura). Se a tela ignorasse o param e usasse
  // 'dog' fixo, a cerca acima continuaria verde — esta é a que cai.
  it('as faixas de gato vêm de weightBenchmark("cat"), não das de cão', async () => {
    mockParams.species = 'cat';
    const { getByTestId } = await render(<SizeReferenceScreen />);

    for (const size of actualShared.PET_SIZE_CATEGORIES) {
      const cat = actualShared.weightBenchmark('cat', size);
      const dog = actualShared.weightBenchmark('dog', size);
      const row = JSON.stringify(getByTestId(`size-reference-${size}`));
      expect(row).toContain(`${cat.minKg} a ${cat.maxKg} kg`);
      expect(row).not.toContain(`${dog.minKg} a ${dog.maxKg} kg`);
    }
  });

  // A cerca do ACOPLAMENTO, e a única que uma cópia dos números na i18n não sobrevive: trocando o
  // retorno da função para uma faixa que não existe em nenhuma linha da tabela real, a tela tem que
  // exibir a faixa nova. Se ela carregasse os números por conta própria, continuaria mostrando os
  // antigos e este teste cairia.
  it('a tela SEGUE weightBenchmark(): trocar o retorno da função troca o que ela mostra', async () => {
    mockWeightBenchmark.mockImplementation(() => ({ minKg: 7, maxKg: 9 }));
    const { getByTestId } = await render(<SizeReferenceScreen />);

    for (const size of actualShared.PET_SIZE_CATEGORIES) {
      expect(JSON.stringify(getByTestId(`size-reference-${size}`))).toContain('7 a 9 kg');
    }
  });

  // #574 pela porta da referência: o `pt-4` sem par embaixo deixava o disclaimer encostar na borda
  // do sheet, sob o home indicator. Aritmética contra o inset MOCKADO (34), não número escrito à
  // mão — um `pb-8` sozinho dá 32 e reprova.
  it('afasta o disclaimer do home indicator somando o inset de baixo', async () => {
    const { getByTestId } = await render(<SizeReferenceScreen />);

    const style = StyleSheet.flatten(getByTestId('size-reference-screen').props.style) as ViewStyle;
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  // O disclaimer é a diferença entre referência honesta e diagnóstico de mentira: a faixa é
  // grosseira, não considera raça nem condição corporal, e a versão da tabela fica visível.
  it('carrega o disclaimer honesto com a versão da tabela', async () => {
    const { getByText } = await render(<SizeReferenceScreen />);

    expect(getByText(new RegExp(actualShared.WEIGHT_BENCHMARK_VERSION))).toBeTruthy();
    expect(getByText(/não é diagnóstico/)).toBeTruthy();
  });
});
