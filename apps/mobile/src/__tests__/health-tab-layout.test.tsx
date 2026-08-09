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

import HealthLayout from '@/app/(tabs)/(health)/_layout';

describe('(tabs)/(health)/_layout — headerShown vira responsabilidade do _layout (#373)', () => {
  beforeEach(() => {
    for (const key of Object.keys(mockScreens)) delete mockScreens[key];
  });

  it('declara header nativo pra vaccinations, medications, weights e diets', async () => {
    await render(<HealthLayout />);

    expect(mockScreens.vaccinations?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      headerBackTitle: 'Saúde',
      title: 'Carteira de vacinação',
    });
    expect(mockScreens.medications?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      title: 'Agenda de medicação',
    });
    expect(mockScreens.weights?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      title: 'Curva de peso',
    });
    expect(mockScreens.diets?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      title: 'Plano de alimentação',
    });
  });

  it('medical-history ganha o mesmo header nativo das 4 irmãs (#377)', async () => {
    await render(<HealthLayout />);

    expect(mockScreens['medical-history']?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      title: 'Histórico médico',
    });
  });

  it('as rotas de formulário têm header nativo, e são as únicas sem headerLargeTitle (#404)', async () => {
    await render(<HealthLayout />);

    expect(mockScreens['weight-entry']?.options).toMatchObject({
      headerShown: true,
      title: 'Registro de peso',
    });
    expect(mockScreens['weight-entry']?.options).not.toHaveProperty('headerLargeTitle');

    expect(mockScreens['medical-record']?.options).toMatchObject({
      headerShown: true,
      title: 'Registro médico',
    });
    expect(mockScreens['medical-record']?.options).not.toHaveProperty('headerLargeTitle');

    expect(mockScreens['immunization']?.options).toMatchObject({
      headerShown: true,
      title: 'Registro de vacina',
    });
    expect(mockScreens['immunization']?.options).not.toHaveProperty('headerLargeTitle');

    expect(mockScreens['diet-plan']?.options).toMatchObject({
      headerShown: true,
      title: 'Plano alimentar',
    });
    expect(mockScreens['diet-plan']?.options).not.toHaveProperty('headerLargeTitle');

    expect(mockScreens['medication-treatment']?.options).toMatchObject({
      headerShown: true,
      title: 'Tratamento',
    });
    expect(mockScreens['medication-treatment']?.options).not.toHaveProperty('headerLargeTitle');
  });
});
