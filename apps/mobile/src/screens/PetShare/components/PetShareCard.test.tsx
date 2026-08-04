import type { PetProfile } from '@nino/shared';
import { render } from '@testing-library/react-native';

import { PetShareCard } from './PetShareCard';

const pet: PetProfile = {
  id: '019b65d5-4fd7-7000-8000-000000000003',
  name: 'Nina',
  species: 'dog',
  sizeCategory: 'small',
  breed: 'SRD',
  baseColor: 'caramelo',
  birthdate: '2020-07-20',
  birthdateIsEstimated: false,
  sex: 'f',
  neutered: true,
  photoUri: null,
  avatarUri: 'https://example.com/nina.png',
  createdAt: '2026-07-20T00:00:00.000Z',
  updatedAt: '2026-07-20T00:00:00.000Z',
};

describe('PetShareCard', () => {
  it('compõe RG e QR placeholder sobre o ShareCard no formato Stories', async () => {
    const { getByTestId } = await render(
      <PetShareCard
        pet={pet}
        portraitUrl={pet.avatarUri!}
        format="stories"
        template="identity"
      />
    );

    expect(getByTestId('share-card').props.style).toEqual({ width: 270, height: 480 });
    expect(getByTestId('pet-rg-card')).toBeTruthy();
    expect(getByTestId('pet-rg-qr-placeholder')).toBeTruthy();
  });

  it('compõe o card de aniversário sobre o ShareCard no formato Feed', async () => {
    const { getByTestId } = await render(
      <PetShareCard
        pet={pet}
        portraitUrl={pet.avatarUri!}
        format="feed"
        template="birthday"
      />
    );

    expect(getByTestId('share-card').props.style).toEqual({ width: 360, height: 360 });
    expect(getByTestId('pet-birthday-card')).toBeTruthy();
  });

  // #284 · a METADE-COMPONENTE da cerca de contraste. `lib/contrast.test.ts` prova a ARITMÉTICA
  // (que 0.7 sobrevive ao pior caso e 0.25 não), mas aritmética sozinha não impede ninguém de
  // devolver o componente para `bg-night/25`: aquele teste continuaria verde, porque ele não olha
  // o componente. Esta é a metade que olha. As duas juntas fecham o buraco — separadas, cada uma
  // passa enquanto o bug volta.
  //
  // MUDOU DE ENDEREÇO EM #385, e o motivo importa: ela morava no corredor de share
  // (`shareCorridorAnonimo.test.tsx`), apontada para os CTAs do reveal. O #385 tirou aqueles
  // botões de cima do retrato — sobre papel eles viraram `secondary` e o scrim deixou de existir,
  // então a asserção antiga estava prestes a virar teste de uma decisão morta. Aqui ela volta a
  // ter premissa: o RG e o card de aniversário desenham texto claro sobre scrim, sobre um retrato
  // de COR ARBITRÁRIA — exatamente o pior caso que o #284 mediu.
  it.each([
    ['identity', 'pet-rg-card'],
    ['birthday', 'pet-birthday-card'],
  ] as const)(
    'o scrim do card %s é bg-night/70 — o valor que a aritmética do #284 aprovou',
    async (template, testID) => {
      const { getByTestId } = await render(
        <PetShareCard
          pet={pet}
          portraitUrl={pet.avatarUri!}
          format="stories"
          template={template}
        />
      );

      expect(getByTestId(testID).props.className).toContain('bg-night/70');
    }
  );
});
