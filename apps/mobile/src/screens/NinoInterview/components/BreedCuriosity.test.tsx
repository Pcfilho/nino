jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import { render } from '@testing-library/react-native';

import '@/i18n';

import { BreedCuriosity } from './BreedCuriosity';

describe('BreedCuriosity (#348, slot com fallback silencioso)', () => {
  it('mostra a curiosidade curada da raca detectada', async () => {
    const screen = await render(<BreedCuriosity breed="vira-lata caramelo" species="dog" />);

    expect(screen.getByTestId('breed-curiosity')).toBeTruthy();
    expect(screen.getByText(/cão não-oficial do Brasil/)).toBeTruthy();
  });

  it('raca sem curiosidade escrita nao renderiza NADA, nem buraco visual', async () => {
    const screen = await render(<BreedCuriosity breed="border collie" species="dog" />);

    // toJSON() null = nenhum no na arvore: sem View vazia, sem espaco reservado, sem "em breve".
    expect(screen.toJSON()).toBeNull();
    expect(screen.queryByTestId('breed-curiosity')).toBeNull();
  });

  it('sem raca nenhuma tambem nao renderiza nada', async () => {
    expect((await render(<BreedCuriosity breed={null} species="dog" />)).toJSON()).toBeNull();
    expect((await render(<BreedCuriosity breed="" species={null} />)).toJSON()).toBeNull();
  });

  it('a especie decide qual SRD contar', async () => {
    const dog = await render(<BreedCuriosity breed="sem raça definida" species="dog" />);
    expect(dog.getByText(/cão não-oficial do Brasil/)).toBeTruthy();

    const cat = await render(<BreedCuriosity breed="sem raça definida" species="cat" />);
    expect(cat.getByText(/Gato sem raça definida/)).toBeTruthy();
  });
});
