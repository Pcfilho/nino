jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

const mockScreens: Record<string, { options?: Record<string, unknown> }> = {};
jest.mock('expo-router', () => {
  const { View } = require('react-native');
  function Stack({ children }: { children?: React.ReactNode }) {
    return <View>{children}</View>;
  }
  Stack.Screen = function StackScreen(props: { name: string; options?: Record<string, unknown> }) {
    mockScreens[props.name] = { options: props.options };
    return null;
  };
  return { Stack };
});

import { render } from '@testing-library/react-native';

import '@/i18n';

import PetProfileLayout from '@/app/(tabs)/(pet-profile)/_layout';

describe('(tabs)/(pet-profile)/_layout — header das rotas do Perfil (#377/#404)', () => {
  beforeEach(() => {
    for (const key of Object.keys(mockScreens)) delete mockScreens[key];
  });

  it('a raiz do Perfil e as telas irmãs seguem com headerLargeTitle (#377)', async () => {
    await render(<PetProfileLayout />);

    expect(mockScreens['pet-profile']?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      title: 'Perfil do pet',
    });
    expect(mockScreens['settings']?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      title: 'Configurações',
    });
  });

  it('a rota do cadastro tem header nativo e é a única do grupo sem headerLargeTitle (#404)', async () => {
    await render(<PetProfileLayout />);

    expect(mockScreens['pet-profile-form']?.options).toMatchObject({
      headerShown: true,
      title: 'Cadastro do pet',
    });
    expect(mockScreens['pet-profile-form']?.options).not.toHaveProperty('headerLargeTitle');
  });

  it('pet-share tem header no layout e NENHUM título estático (#502)', async () => {
    await render(<PetProfileLayout />);

    expect(mockScreens['pet-share']?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
    });
    expect(mockScreens['pet-share']?.options).not.toHaveProperty('title');
  });

  it('o paywall declara headerShown no layout, e o declara FALSE (#502)', async () => {
    await render(<PetProfileLayout />);

    expect(mockScreens['paywall']?.options).toEqual({ headerShown: false });
  });
});
