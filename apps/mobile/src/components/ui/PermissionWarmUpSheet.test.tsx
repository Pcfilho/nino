import { render, within } from '@testing-library/react-native';
import { StyleSheet } from 'react-native';

// Locale fixado (mesmo padrão do Plan/index.test.tsx): a cerca do #314 compara com a copy REAL de
// `resources.ts`, e sem isto o idioma do runner decide qual das duas árvores é lida.
jest.mock('expo-localization', () => ({ getLocales: () => [{ languageCode: 'pt' }] }));

import i18n from '@/i18n';

// #574: valores distintos e não-triviais (não 0, não iguais entre si) — se o componente ignorar
// o inset e usar só padding fixo, a cerca de baixo falha, porque nenhum destes números aparece no
// padding fixo antigo (`pt-6`/`pb-8` = 24/32) nem em zero.
const INSETS = { top: 47, right: 0, bottom: 34, left: 0 };
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => INSETS,
}));

import { PermissionWarmUpSheet } from './PermissionWarmUpSheet';

function renderSheet() {
  return render(
    <PermissionWarmUpSheet
      testID="permission-warmup-camera"
      title="Título"
      body="Corpo"
      continueLabel="Continuar"
      postponeLabel="Agora não"
      onContinue={jest.fn()}
      onPostpone={jest.fn()}
    />,
  );
}

describe('PermissionWarmUpSheet (#574 — enquadramento no device)', () => {
  // A metade do #574 que continua valendo: `pb-8` sozinho mede até a BORDA do sheet, e o inset de
  // baixo é o que tira os dois botões de cima do home indicator. Aritmética contra o inset MOCKADO
  // (34), não contra número escrito à mão — um `pb-8` de volta, sozinho, dá 32 e reprova.
  it('soma o inset de baixo ao respiro do rodapé, em vez de medir até a borda do sheet', async () => {
    const { getByTestId } = await renderSheet();

    const style = StyleSheet.flatten(getByTestId('permission-warmup-camera').props.style);
    expect(Number(style.paddingBottom)).toBeGreaterThan(INSETS.bottom);
  });

  // A outra metade INVERTEU, e a razão está no §3.1 de `padroes-de-tela.md`: o topo é do sheet
  // NATIVO. O `insets.top + 24` que existia aqui era do tempo em que esta rota nascia como card de
  // tela cheia (a `presentation` morava no render, #508/#574) — num formSheet de verdade ele empurra
  // o título para baixo de graça. Duplicar o topo foi o que produziu as quatro versões de padding
  // que o §3.1 mediu, então a cerca hoje é o contrário da de ontem.
  it('NÃO empurra o conteúdo pelo inset de topo — quem resolve o topo é o sheet nativo', async () => {
    const { getByTestId } = await renderSheet();

    const style = StyleSheet.flatten(getByTestId('permission-warmup-camera').props.style) ?? {};
    expect(Number(style.paddingTop ?? 0)).toBeLessThan(INSETS.top);
  });

  // Cerca do #314. O par `NinoMascot size={96}` + parágrafo centrado que estava aqui é o
  // mascote-selo do censo do canon, e este é o caso que ele chama de "o caso mais puro da lei do
  // anfitrião" (docs/design/components/nino-guide.md:280): `permissionWarmUp.*.body` já é primeira
  // pessoa do Nino pedindo confiança.
  //
  // Duas escolhas de asserção que decidem se a cerca vale:
  //  1. o alvo é o BALÃO, não a frase — voltar ao parágrafo solto mantém a frase renderizada e só
  //     apaga `nino-guide-bubble`;
  //  2. a frase esperada vem de `i18n.t`, não hardcoded — assim a cerca não passa se alguém trocar
  //     o `body` do balão por texto próprio do componente.
  it.each([
    ['camera', 'permissionWarmUp.camera.body'],
    ['notifications', 'permissionWarmUp.notifications.body'],
  ])('põe a fala do warm-up de %s no balão do NinoGuide (#314)', async (kind, chave) => {
    const fala = i18n.t(chave);
    // Guarda contra a cerca se auto-satisfazer com string vazia (chave inexistente devolveria a
    // própria chave, o que também é detectado aqui).
    expect(fala.length).toBeGreaterThan(40);
    expect(fala).not.toBe(chave);

    const { getByTestId } = await render(
      <PermissionWarmUpSheet
        testID={`permission-warmup-${kind}`}
        title={i18n.t(`permissionWarmUp.${kind}.title`)}
        body={fala}
        continueLabel="Continuar"
        postponeLabel="Agora não"
        onContinue={jest.fn()}
        onPostpone={jest.fn()}
      />,
    );

    const bubble = getByTestId('nino-guide-bubble');
    expect(within(bubble).getByText(fala)).toBeTruthy();
    // §2.4 do canon: a fala é o texto acessível DO BALÃO — o mascote fica fora do VoiceOver.
    expect(bubble.props.accessibilityLabel).toBe(fala);
  });
});
