import { Stack } from 'expo-router';
import { useTranslation } from 'react-i18next';

// #373: a tab Hoje ganha Stack próprio pela primeira vez — antes `daily-digest` vivia solto
// direto em `(tabs)/`, sem ancestralidade de Stack, porque nada era empurrado por cima dela.
// Isso muda com `/nino-evolution`: a issue #373 deixou o balde "a decidir" (é empurrada só por
// `NinoBondCard`, montado no `DailyDigest`). A própria lei (docs/design/navegacao.md §3, quarta
// pergunta) resolve pela origem — sobrou, então balde 2, dentro da tab que a origina: Hoje.
//
// `daily-digest` não tem o mesmo nome da pasta que o hospeda (diferente de
// health/dr-pet/pet-profile, cujo arquivo homônimo vira índice implícito) — sem
// `initialRouteName` explícito, o Native Tabs não saberia qual tela mostrar ao tocar em "Hoje".
export const unstable_settings = {
  initialRouteName: 'daily-digest',
};

// ==============================================================================================
// LACUNA §5.1 DE `docs/design/navegacao.md` — "telas com duas tabs de origem" — FECHADA AQUI
// (2026-07-29). As seis rotas de saúde abaixo são GÊMEAS: os mesmos componentes de tela que
// `(tabs)/(health)/_layout.tsx` já registra, registrados uma segunda vez neste stack.
//
// O DEFEITO, MEDIDO E NÃO SUPOSTO. Sem as gêmeas, `router.push('/vaccinations')` a partir de
// `/daily-digest` resolvia para `['(tabs)','(health)','vaccinations']`: a tab TROCAVA para Saúde,
// e `back()` devolvia `/health` — o hub de Saúde, uma tela que o tutor nunca visitou. A Hoje é
// uma LISTA DE PENDÊNCIAS: cada linha é um recado ("registre o peso", "a vacina venceu"), e o
// tutor volta para a lista depois de cada uma. Perder a lista a cada item quebra a única tarefa
// que a tela tem. É a violação literal do que o §2 da lei escreve sobre o balde 2 — "voltar
// devolve ao contexto de origem".
//
// POR QUE DUPLICAR E NÃO ELEGER UMA TAB DONA (que é como a §5.3/#502 fechou o paywall): o critério
// que separa os dois casos é se o tutor AINDA TEM O QUE FAZER na origem depois de voltar. A cota
// do Dr. Pet é uma PORTA — ele sai do chat para considerar assinar, e não volta para continuar
// nada; trocar de tab ali é honesto. A Hoje é uma LISTA DE ERRANDOS, e a lista continua existindo
// depois do primeiro. Porta troca de tab; lista fica.
//
// COMO FUNCIONA, e é por isso que NENHUM `router.push` do app precisou mudar: o expo-router
// resolve um href sem grupo preferindo a rota do GRUPO ATUAL. De dentro de `(hoje)`, `/weights`
// dá a gêmea daqui; de dentro de `(health)`, dá a de lá. Fora dos dois (deep link `nino://`, funil
// `/nino-interview`, Perfil), ganha o primeiro grupo em ordem de diretório — `(health)` vem antes
// de `(hoje)` no alfabeto, então a Saúde continua sendo a dona do endereço canônico. As três
// afirmações são cercadas em `src/__tests__/hoje-tab-telas-de-saude.test.tsx`; se a ordem virar
// (renomear um grupo basta), o deep link passa a abrir a cópia da Hoje — mesma tela, mesma barra
// de tabs, outro `back`. Degradação conhecida, não defeito silencioso.
//
// POR QUE SEIS E NÃO TRÊS: gêmea parcial é PIOR que nenhuma. Medido: de `(hoje)/vaccinations`, um
// push para `/immunization` sem gêmea saltava para `(health)/immunization` e o `back` caía em
// `/health` — o tutor era despejado no meio do formulário, mais fundo e mais surpreendente. Então
// o conjunto é o FECHO TRANSITIVO do que a Hoje alcança: as três listas mais a continuação de cada
// uma. Toda rota nova empurrada de dentro de uma destas seis precisa da própria gêmea — e essa
// obrigação é cercada por leitura de fonte no mesmo arquivo de teste, para não apodrecer calada.
//
// `/permission-warmup` NÃO tem gêmea, e está certo: sheet não pertence a stack nenhum (§4.2).
// `/pet-profile` também não: é RAIZ de tab, e mandar o tutor sem pet para o Perfil é troca de tab
// deliberada.
// ==============================================================================================
export default function HojeLayout() {
  const { t } = useTranslation();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="nino-evolution"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          title: t('ninoEvolution.screenTitle'),
        }}
      />

      {/* As três listas que o `DailyDigest` empurra: `DigestRecordRow` (pendência de vacina e de
          peso) e `NextCareCard` (o próximo cuidado, no estado-prêmio).

          Mesmas opções das irmãs de `(health)`, com UMA diferença deliberada: o `headerBackTitle`.
          Lá `vaccinations` fixa `t('vaccinations.backTitle')` — que é literalmente "Saúde", o
          título do hub anterior. Copiá-lo aqui seria um botão que diz "Saúde" e leva para a Hoje.
          Aqui o anterior é `/daily-digest`, que não tem header nativo (§4.3) e portanto não
          empresta título nenhum para o botão — então o rótulo é declarado, e é o nome da tab. */}
      <Stack.Screen
        name="vaccinations"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('tabs.home'),
          title: t('vaccinations.title'),
        }}
      />
      <Stack.Screen
        name="medications"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('tabs.home'),
          title: t('medications.title'),
        }}
      />
      <Stack.Screen
        name="weights"
        options={{
          headerShown: true,
          headerLargeTitle: true,
          headerBackTitle: t('tabs.home'),
          title: t('weights.title'),
        }}
      />

      {/* A continuação de cada lista (#404, regra 1). Sem `headerLargeTitle` e com título estático
          pelas mesmas razões escritas em `(health)/_layout.tsx`: formulário rola por causa do
          teclado, e o mesmo formulário serve criar e editar. Sem `headerBackTitle`: aqui o anterior
          é a lista gêmea, que TEM título, e o iOS já o empresta ao botão — como em Saúde. */}
      <Stack.Screen
        name="immunization"
        options={{ headerShown: true, title: t('vaccinations.formTitle') }}
      />
      <Stack.Screen
        name="weight-entry"
        options={{ headerShown: true, title: t('weights.formTitle') }}
      />
      <Stack.Screen
        name="medication-treatment"
        options={{ headerShown: true, title: t('medications.formTitle') }}
      />
    </Stack>
  );
}
