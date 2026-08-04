import { Redirect } from 'expo-router';

import { sessionGateFallback, useSessionGate } from '@/auth/useSessionGate';
import { usePetProfile } from '@/hooks/queries/usePetProfile';
import { NinoInterviewScreen } from '@/screens/NinoInterview';

// #479 · A ENTREVISTA É PÓS-SIGNUP POR DESENHO, e passa a exigir sessão.
//
// O que isto fecha, medido: `/nino-interview` mora no Stack raiz, fora do grupo `(tabs)`, então o
// guard do #374 não a cobria. `app.json` declara `"scheme": "nino"`, e sem sessão a tela rodava
// INTEIRA — `useInterviewPersistence` devolve `false` em toda resposta (`if (!petId) return
// false`), e a expulsão só acontecia no último passo, quando a navegação final para
// `/daily-digest` batia no guard do shell. O tutor respondia a entrevista do Nino do começo ao
// fim e perdia tudo no fim.
//
// Nada vazava: sem `petId` nenhuma resposta era despachada. O custo era TRABALHO JOGADO FORA no
// pior momento possível, e justamente na peça que a spec-06 §9.5 desenha como "do Nino, não do
// formulário" — a que pede mais investimento emocional do tutor.
//
// SÃO DOIS GUARDS, e eles detectam coisas diferentes: falta de SESSÃO (#479) e falta de PET
// (#485, o gêmeo). O segundo nasceu como issue própria em vez de ampliação silenciosa do primeiro,
// porque ampliar guard de auth por conta própria é como se cria o buraco seguinte.
//
// POR QUE O GUARD E NÃO O AVISO CEDO (as três saídas que a issue listou): a spec-06 §9.5 fixa a
// ordem "nome → signup → entrevista → plano de cuidado". A entrevista é pós-signup por DESENHO,
// não por acidente de implementação — então exigir sessão não é regra nova, é a regra que já
// existia passando a ser mecânica. "Avisar cedo" seria desenhar um estado novo para uma tela que
// ninguém deveria alcançar assim, e tela sem direção grilada é exatamente o que não se inventa.
//
// O CAMINHO REAL NÃO REGRIDE, e isto foi conferido nos dois call sites: `app/capture.tsx`
// (pós-signup) e `app/anon-home.tsx` (pós-seed) só navegam para cá DEPOIS de uma operação
// autenticada, então a sessão já está viva quando esta tela monta.
//
// O guard de SESSÃO vive em `@/auth/useSessionGate` desde a #486: ele era idêntico ao do
// `(tabs)/_layout`, e as cercas são por rota, então uma divergência entre os dois não deixava
// nenhum teste vermelho. O guard de PET, abaixo, é só desta rota e continua aqui.
export default function NinoInterviewRoute() {
  const gate = useSessionGate();
  const profile = usePetProfile();

  if (gate.status !== 'allowed') return sessionGateFallback(gate);

  // #485: o gêmeo do defeito acima, e ele NÃO é hipotético — `app/index.tsx` modela este estado
  // com nome próprio (`orphaned`). O tutor AUTENTICADO E SEM PET passava pelo guard de sessão,
  // respondia a entrevista inteira, e `useInterviewPersistence` descartava cada resposta pelo
  // mesmo `if (!petId) return false`. Mesmo prejuízo do #479, por outra detecção: lá faltava
  // SESSÃO, aqui falta A QUEM a entrevista se refere.
  //
  // A CONDIÇÃO É `isSuccess && !data`, e a precisão é o ponto — as duas alternativas erradas são
  // tentadoras e ambas expulsam tutor legítimo:
  //   - `!profile.data` sozinho expulsa durante o CARREGAMENTO. O caminho real chega aqui logo
  //     depois do seed, e a query pode não ter resolvido ainda: seria expulsar exatamente quem a
  //     tela existe para atender.
  //   - `!profile.data` também expulsa em ERRO de rede. `usePetProfile` já cai no cache antes de
  //     lançar, então um `isError` significa "não sei", não "não tem pet". Diante de "não sei", a
  //     escolha conservadora é DEIXAR A ENTREVISTA RODAR: um blip de rede não pode custar ao
  //     tutor a tela inteira. Ele só resolve para `null` quando a API respondeu e disse que não
  //     há pet nenhum.
  //
  // O destino é o portão `/`, não uma rota escolhida aqui, pelo mesmo motivo do `/sign-in`: o
  // portão sabe o que esta tela não sabe (tem cartoon no device? é primeira visita?) e já resolve
  // órfão-com-cartoon mandando para a casa anônima, onde o pet nasce (#347/#439). Sem laço: de lá
  // o tutor volta para cá COM pet.
  if (profile.isSuccess && !profile.data) return <Redirect href="/" />;

  return <NinoInterviewScreen />;
}
