// #404 (regra 1): o cadastro do pet virou rota no stack da tab Perfil, e o header dela é
// responsabilidade do `_layout` (regra derivada 3, docs/design/navegacao.md §2.1) — nunca da tela.
// Este arquivo é o par de `health-tab-layout.test.tsx` para o outro grupo de tabs: sem ele, a única
// das seis rotas de formulário que NÃO mora em `(health)` ficaria sem cerca de header, e é o header
// que dá o botão de voltar.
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

  // Mesma regra das cinco rotas de formulário do stack de Saúde: header nativo (é ele que dá o
  // botão de voltar) e SEM `headerLargeTitle`, porque título grande colapsa ao rolar e formulário
  // rola por causa do teclado. A asserção da AUSÊNCIA é o ponto: copiar a linha da tela vizinha (o
  // reflexo) devolveria o cabeçalho que pula enquanto o tutor digita.
  it('a rota do cadastro tem header nativo e é a única do grupo sem headerLargeTitle (#404)', async () => {
    await render(<PetProfileLayout />);

    expect(mockScreens['pet-profile-form']?.options).toMatchObject({
      headerShown: true,
      title: 'Cadastro do pet',
    });
    expect(mockScreens['pet-profile-form']?.options).not.toHaveProperty('headerLargeTitle');
  });

  // #502: o último débito de `check-header-shown-layout.js`. `pet-share` declarava o próprio
  // `<Stack.Screen>` TRÊS vezes (uma por ramo de render) porque o título carrega o nome do pet —
  // e nome não é header. O header volta pro layout; o título a tela entrega por
  // `navigation.setOptions()` (cercado em `screens/PetShare/index.test.tsx`).
  //
  // A asserção da AUSÊNCIA de `title` é o ponto: um placeholder estático aqui apareceria por um
  // frame e seria substituído, que é o pisca de header medido pela #377.
  it('pet-share tem header no layout e NENHUM título estático (#502)', async () => {
    await render(<PetProfileLayout />);

    expect(mockScreens['pet-share']?.options).toMatchObject({
      headerShown: true,
      headerLargeTitle: true,
    });
    expect(mockScreens['pet-share']?.options).not.toHaveProperty('title');
  });

  // #502 (lacuna §5.3 de `docs/design/navegacao.md`): o paywall é a única rota do grupo SEM header
  // nativo, e a decisão continua sendo do `_layout` — que é o que a regra derivada 3 exige. Motivo
  // idêntico ao do `/daily-digest` (§4.3): a tela já traz o próprio cabeçalho desenhado (título
  // grande + ✕), e o header nativo empilharia um segundo título mais um terceiro escape numa tela
  // de conversão que tem dois por spec.
  it('o paywall declara headerShown no layout, e o declara FALSE (#502)', async () => {
    await render(<PetProfileLayout />);

    expect(mockScreens['paywall']?.options).toEqual({ headerShown: false });
  });
});
