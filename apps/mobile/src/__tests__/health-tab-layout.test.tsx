// #373: headerShown das telas de saúde saiu do corpo de cada componente e virou responsabilidade
// de `(tabs)/(health)/_layout.tsx` (regra derivada 3, docs/design/navegacao.md §2.1). Este teste
// prova que o `_layout` declara as opções que as telas costumavam declarar sozinhas — sem
// depender de montar a árvore de rotas inteira (isso já é feito, de ponta a ponta, pelo teste de
// navegação em `saude-tab-stack-navigation.test.tsx`).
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

  // #373 deixou `medical-history` sem header, igual a `/pet-share`, para não inventar UI que
  // aquela issue não pedia. #377 MEDIU essa divergência como o defeito: das 5 telas do hub de
  // Saúde, só esta voltava por botão manual em vez do header nativo que o balde 2 promete
  // (docs/design/navegacao.md §2: "o header nativo aparece"). Corrigido — ganha o mesmo
  // tratamento das 4 irmãs acima.
  it('medical-history ganha o mesmo header nativo das 4 irmãs (#377)', async () => {
    await render(<HealthLayout />);

    expect(mockScreens['medical-history']?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
      title: 'Histórico médico',
    });
  });

  // #404 (regra 1): as rotas de formulário são o balde 2 como as irmãs — header nativo, e por isso
  // botão de voltar de graça. O que as separa é `headerLargeTitle`: título grande colapsa ao rolar,
  // e formulário rola por causa do teclado. A asserção é sobre a AUSÊNCIA dele de propósito —
  // copiar a linha da tela vizinha (o reflexo) devolveria o cabeçalho que pula enquanto se digita.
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

    // O título do formulário do plano é DIFERENTE do título da lista ("Plano de alimentação") de
    // propósito: o botão de voltar do iOS mostra o título da tela anterior, e dois títulos iguais
    // empilhados não dizem ao tutor onde ele está.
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
