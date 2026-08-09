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
