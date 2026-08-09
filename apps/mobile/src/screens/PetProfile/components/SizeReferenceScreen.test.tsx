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
jest.mock('@nino/shared', () => ({
  ...(jest.requireActual('@nino/shared') as object),
  weightBenchmark: (
    ...args: Parameters<typeof import('@nino/shared').weightBenchmark>
  ): ReturnType<typeof import('@nino/shared').weightBenchmark> => mockWeightBenchmark(...args),
}));

const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { render } from '@testing-library/react-native';
import { StyleSheet, type ViewStyle } from 'react-native';

import '@/i18n';

import { SizeReferenceScreen } from './SizeReferenceScreen';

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

  it('a tela SEGUE weightBenchmark(): trocar o retorno da função troca o que ela mostra', async () => {
    mockWeightBenchmark.mockImplementation(() => ({ minKg: 7, maxKg: 9 }));
    const { getByTestId } = await render(<SizeReferenceScreen />);

    for (const size of actualShared.PET_SIZE_CATEGORIES) {
      expect(JSON.stringify(getByTestId(`size-reference-${size}`))).toContain('7 a 9 kg');
    }
  });

  it('afasta o disclaimer do home indicator somando o inset de baixo', async () => {
    const { getByTestId } = await render(<SizeReferenceScreen />);

    const style = StyleSheet.flatten(getByTestId('size-reference-screen').props.style) as ViewStyle;
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  it('carrega o disclaimer honesto com a versão da tabela', async () => {
    const { getByText } = await render(<SizeReferenceScreen />);

    expect(getByText(new RegExp(actualShared.WEIGHT_BENCHMARK_VERSION))).toBeTruthy();
    expect(getByText(/não é diagnóstico/)).toBeTruthy();
  });
});
