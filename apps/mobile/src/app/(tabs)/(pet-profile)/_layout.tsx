import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

// Stack próprio (#227) só pra dar ancestralidade ao <Stack.Screen> nativo — Native Tabs não
// renderiza header nenhum sozinho.
//
// #373: as telas de detalhe do Perfil migram pra dentro deste stack (lei dos 4 baldes,
// docs/design/navegacao.md, balde 2 — push dentro da tab). `headerShown` sai do corpo de cada
// tela e vira responsabilidade deste `_layout` (regra derivada 3, §2.1 do doc).
//
// #377: a raiz "pet-profile" também sai daqui — `PetProfileScreen` declarava o próprio
// `<Stack.Screen>` DUAS vezes (um por ramo de render: loading e conteúdo), com o mesmo título
// estático (`petProfile.title`) copiado nos dois. Fonte única aqui elimina a duplicação.
export default function PetProfileLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="pet-profile"
        options={{ headerShown: true, headerLargeTitle: true, title: t('petProfile.title') }}
      />
      <Stack.Screen
        name="pet-health-export"
        options={{ headerShown: true, headerLargeTitle: true, title: t('petHealthExport.title') }}
      />
      {/* #377/#502: `pet-share` deixou de declarar o próprio `<Stack.Screen>` (fazia isso TRÊS
          vezes, uma por ramo de render). O débito nomeado em `scripts/check-header-shown-layout.js`
          era real mas estava mal diagnosticado, exatamente como o do `DrPetChat`: o que dependia do
          fetch por `petId` era só o TÍTULO ("Cards de {{name}}"), nunca o header. `headerShown` e
          `headerLargeTitle` são propriedade da POSIÇÃO da tela e voltam para cá; o título a tela
          entrega por `navigation.setOptions()` num efeito.

          Sem `title` aqui de propósito, mesmo motivo do `(dr-pet)/_layout.tsx`: um placeholder
          estático apareceria por um frame antes de o nome do pet chegar, e pisca de header é
          justamente a divergência que a #377 mediu. */}
      <Stack.Screen name="pet-share" options={{ headerShown: true, headerLargeTitle: true }} />
      {/* #404 (regra 1, decisão do Paulo de 26/07/2026): o formulário de cadastro do pet é ROTA
          PRÓPRIA empurrada aqui, e não sheet — `docs/design/navegacao.md` §3 foi emendado pelo #593.
          Sem `headerLargeTitle`, como as rotas de formulário irmãs do stack de Saúde: título grande
          colapsa ao rolar, e formulário rola por causa do teclado. Título estático porque o mesmo
          formulário serve criar e editar. */}
      <Stack.Screen
        name="pet-profile-form"
        options={{ headerShown: true, title: t('petProfile.formTitle') }}
      />
      <Stack.Screen
        name="settings"
        options={{ headerShown: true, headerLargeTitle: true, title: t('settings.title') }}
      />
      {/* #502 · ONDE O PAYWALL MORA (lacuna §5.3 de `docs/design/navegacao.md`, fechada aqui).
          Balde 2, no stack de Perfil: `docs/product/monetization.md` chama o paywall de "DESTINO
          de um gesto voluntário, nunca passagem", e destino com endereço permanente é a definição
          do balde 2. A tab dona é Perfil porque é lá que mora a linha "Nino Pro" que o abre o ano
          inteiro; a cota do Dr. Pet é a segunda origem (lacuna §5.1 — uma tela, uma tab dona).

          `headerShown: false` e não `true`, pela MESMA razão do `/daily-digest` (§4.3): a tela já
          traz o próprio cabeçalho desenhado (título grande + ✕ no topo-direita, spec-05 §2), e
          ligar o header nativo empilharia um segundo título por cima do que já está lá, mais um
          terceiro escape numa tela de conversão que tem dois por spec. A regra derivada 3 continua
          honrada: quem DECIDE o header é este `_layout`, e a decisão está escrita aqui. A barra de
          tabs continua visível, que é a promessa do balde 2 conferível no screenshot do gate. */}
      <Stack.Screen name="paywall" options={{ headerShown: false }} />
    </Stack>
  );
}
