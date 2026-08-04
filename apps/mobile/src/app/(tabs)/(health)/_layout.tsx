import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

// Stack próprio (#227) só pra dar ancestralidade ao <Stack.Screen> nativo que Native Tabs não
// renderiza sozinho.
//
// #373: as telas de detalhe de saúde migram pra dentro deste stack (lei dos 4 baldes,
// docs/design/navegacao.md, balde 2 — push dentro da tab). Antes viviam soltas no Stack raiz,
// por cima do shell inteiro: tocar em "Vacinas" derrubava a barra de tabs e não devolvia o
// contexto de origem. `headerShown` sai do corpo de cada tela e vira responsabilidade deste
// `_layout` (regra derivada 3, §2.1 do doc) — nenhuma delas mais declara `<Stack.Screen>` com
// header dentro do próprio componente.
//
// #377: a raiz "health" também sai — `HealthHubScreen` declarava o próprio `<Stack.Screen>`
// (mesma violação da regra derivada 3, só que na raiz da tab em vez de num push). Título
// estático (`health.title`), sem dependência de dado carregado em runtime, então não há motivo
// técnico pra deixá-lo no componente.
export default function HealthLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="health"
        options={{ headerShown: true, headerLargeTitle: true, title: t('health.title') }}
      />
      <Stack.Screen
        name="vaccinations"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('vaccinations.backTitle'),
          title: t('vaccinations.title'),
        }}
      />
      <Stack.Screen
        name="medications"
        options={{ headerShown: true, headerLargeTitle: true, title: t('medications.title') }}
      />
      <Stack.Screen
        name="weights"
        options={{ headerShown: true, headerLargeTitle: true, title: t('weights.title') }}
      />
      <Stack.Screen
        name="diets"
        options={{ headerShown: true, headerLargeTitle: true, title: t('diets.title') }}
      />
      {/* #373: reclassificado de formSheet (Stack raiz) pra push aqui — pelas quatro perguntas
          da lei (§4.1 do doc) não há ação que encerre a tela: é registro que se navega, cria,
          edita e apaga, mesma anatomia de vacinas/medicação. Muda o gesto de saída que o
          tutor já conhecia (fechava como sheet; agora empilha e volta como as telas irmãs).
          #377: ganha o MESMO header nativo das 4 telas irmãs acima — a lei promete isso pra
          todo balde 2 (docs/design/navegacao.md §2, linha da definição: "o header nativo
          aparece"). Antes tinha um botão "voltar" manual só nesta tela do hub, a única
          divergência de gesto entre as 5 — o botão saiu do componente. */}
      <Stack.Screen
        name="medical-history"
        options={{ headerShown: true, headerLargeTitle: true, title: t('medicalHistory.title') }}
      />
      {/* #404 (regra 1, decisão do Paulo de 26/07/2026): cada formulário é ROTA PRÓPRIA empurrada
          aqui, e não sheet — `docs/design/navegacao.md` §3 foi emendado junto, porque a pergunta 3
          citava "adicionar peso" como exemplo de sheet e mandava o contrário desta decisão.
          São as únicas telas do stack SEM `headerLargeTitle`: título grande colapsa ao rolar,
          e um formulário rola por causa do teclado — o cabeçalho pularia enquanto o tutor digita.
          O título é estático porque o mesmo formulário serve criar e editar (o que muda é o
          conteúdo dos campos, não o assunto da tela). */}
      <Stack.Screen
        name="weight-entry"
        options={{ headerShown: true, title: t('weights.formTitle') }}
      />
      <Stack.Screen
        name="medical-record"
        options={{ headerShown: true, title: t('medicalHistory.formTitle') }}
      />
      <Stack.Screen
        name="immunization"
        options={{ headerShown: true, title: t('vaccinations.formTitle') }}
      />
      <Stack.Screen
        name="diet-plan"
        options={{ headerShown: true, title: t('diets.formTitle') }}
      />
      <Stack.Screen
        name="medication-treatment"
        options={{ headerShown: true, title: t('medications.formTitle') }}
      />
    </Stack>
  );
}
