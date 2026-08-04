import * as StoreReview from 'expo-store-review';

import { trackWithSession } from '@/lib/analytics';
import { hasPromptedForReview, markPromptedForReview } from '@/lib/reviewPrompt';
import { isReviewPromptBlockedFor } from '@/stores/useReviewPromptGateStore';

// #343 · spec-06 §9.4 / §11.4 — o ÚNICO lugar que pode pedir avaliação na loja.
//
// A restrição que desenha tudo: `SKStoreReviewController` dá 3 prompts por 365 dias por usuário,
// SEM garantia de exibição e SEM retorno. Nunca sabemos se apareceu nem o que a pessoa fez. É
// munição finita e cega, e por isso a decisão de QUANDO gastar não pode morar espalhada em cada
// tela que tem um botão bonito.
//
// O gatilho NÃO é o reveal (§11.4, decisão recusada). O reveal é um momento legítimo pela régua da
// própria Apple, e o argumento contra ele não é "cedo demais": é que a ficha seria gasta num
// usuário sobre quem não se sabe nada — inclusive se o cartoon ficou parecido. Se o likeness
// falhou, pedimos estrelas em cima de frustração e nem ficamos sabendo.
//
// O gatilho é um GESTO DE SATISFAÇÃO: compartilhou, salvou, ou avaliou o cartoon como bom.
// Compartilhar e salvar acontecem dentro do mesmo pico emocional do reveal, só que agora com prova
// de que ele gostou. Também recusado (§11.4, mesma linha): o playbook de pedir review no meio do
// onboarding — maximiza volume às custas de pedir a quem está insatisfeito.
//
// ── O que cada gesto de fato prova (não é o mesmo para os três)
//
// `saved` e `rating_positive` são observáveis: o arquivo entrou no rolo, ou o tutor tocou "Legal".
// `shared` NÃO é. O `expo-sharing` resolve a promise incondicionalmente no dismiss da folha de
// compartilhamento (SharingModule.swift), então "compartilhou" aqui significa ABRIU A FOLHA — quem
// desiste é indistinguível de quem postou. Mantido de propósito: o canon §9.4 lista "compartilhou"
// como gatilho, e abrir a folha em cima de um cartoon é gesto de satisfação real (ninguém abre
// para mostrar algo de que não gostou). É um sinal mais fraco, não ausente. A regra é só não
// mentir sobre ele: o bucket `gesture: 'shared'` em `store_review_prompted` lê-se "abriu a folha".
//
// As quatro travas, nesta ordem:
//   1. `isReviewPromptBlockedFor(jobId)` (#342) — likeness reprovado NAQUELE cartoon nunca pede,
//      em nenhum caminho, nem depois de um share/save posterior do MESMO desenho.
//   2. uma vez por SESSÃO (a flag de módulo abaixo) — dois gestos seguidos são um pedido só.
//   3. uma vez por INSTALAÇÃO (`hasPromptedForReview`, persistida) — respeita o orçamento anual.
//   4. `StoreReview.isAvailableAsync()` — o SO decide se sabe exibir.
//
// ── O que a trava #1 é, sem eufemismo (registro da decisão de compliance; revisado no PR #424)
//
// Isto É um filtro de opinião. Os botões do reveal dizem "Legal"/"Ruim" e a resposta decide a quem
// o app pede estrela. A justificativa é a economia das fichas (3 por ano, cegas) — queimar uma em
// cima de "esse não é o meu cachorro" é o pior gasto possível. Mas a justificativa não muda o que a
// mecânica é, e as duas lojas leem essa mecânica de formas OPOSTAS:
//
// • **Apple: permitido.** A 5.6.1 proíbe prompt de review CUSTOM; aqui usamos a API fornecida
//   (`StoreReview.requestReview()`) e não substituímos nada. A 3.2.2(x) proíbe FORÇAR a nota — não
//   é o caso (só deixamos de pedir). A própria doc do StoreKit diz que o desenvolvedor determina
//   quando e onde o prompt aparece. Exposição via 5.6.3 é teórica; não achamos precedente de
//   reprovação por suprimir o pedido.
// • **Google Play: proibido, por escrito.** developer.android.com/guide/playcore/in-app-review diz
//   que o app "shouldn't ask the user any questions before or while presenting the rating button or
//   card, including questions about their opinion". O Nino faz uma pergunta de opinião e RAMIFICA
//   na resposta. `expo-store-review` chama a API do Play no Android e o `app.json` tem
//   `android.package`, então a exposição é real, não hipotética.
// • **A decisão:** o canon §9.4/§11.4 exige o comportamento, e a exposição no Play é aceita
//   CONSCIENTEMENTE. Não é "não há risco" — é risco conhecido e assumido. Entra no checklist de
//   release do Play (revisitar antes do primeiro envio Android: ou o rating interno sai de cima do
//   prompt no Android, ou o prompt do Play sai do fluxo).

export const SATISFACTION_GESTURES = ['rating_positive', 'shared', 'saved'] as const;
/** O gesto que provou a satisfação. Vai junto no evento: é a única coisa que conseguimos medir. */
export type SatisfactionGesture = (typeof SATISFACTION_GESTURES)[number];

// Trava de sessão em memória (o irmão persistido é `hasPromptedForReview`). Mora aqui, e não numa
// store, porque não tem consumidor de render: ninguém desenha nada em função dela.
let promptedThisSession = false;

/**
 * Pede a avaliação na loja depois de um gesto de satisfação. Best-effort e `void`-safe: nunca
 * rejeita, nunca bloqueia o fluxo de quem chamou.
 */
export async function requestReviewForGesture(
  gesture: SatisfactionGesture,
  jobId: string | null,
): Promise<void> {
  if (isReviewPromptBlockedFor(jobId)) return;
  if (promptedThisSession) return;
  // Reserva a ficha da sessão ANTES do primeiro await: compartilhar e salvar podem terminar no
  // mesmo tick, e um `await` antes daqui deixaria os dois passarem pela porta juntos.
  promptedThisSession = true;

  try {
    if (await hasPromptedForReview()) return;
    // `isAvailableAsync` antes de MARCAR a flag (a LEITURA dela é a linha acima, trava #3), e isso
    // é de propósito: no iOS ele devolve `false` dentro do TestFlight (StoreReviewModule.swift,
    // `isRunningFromTestFlight`), então testar o app no TestFlight não queima a ficha de quem testa.
    if (!(await StoreReview.isAvailableAsync())) return;
    // ── A flag da instalação é queimada DEPOIS do pedido, nunca antes.
    //
    // `requestReview()` rejeita de verdade, e `isAvailableAsync` não prevê isso — no Android ele só
    // verifica que o pacote da Play Store EXISTE (StoreReviewModule.kt, `isPlayStoreInstalled`).
    // As rejeições reais, lidas do módulo instalado:
    //   • Android, `requestReviewFlow` falha (install fora da Play, sem Play Services, sem rede)
    //     → `RMUnsuccessfulTaskException` (StoreReviewModule.kt:47).
    //   • Android, `launchReviewFlow` falha ou `reviewInfo` vem nulo → `RMTaskException` (:42,:45).
    //   • iOS, nenhuma cena em foreground resolve → `MissingCurrentWindowSceneException`
    //     (StoreReviewModule.swift:16) — exatamente a janela em que o caminho do share vive.
    // Marcar antes gastaria a única ficha da instalação numa falha que ninguém veria: a flag não
    // expira, o catch abaixo engole o erro e o `store_review_prompted` nem chega a sair. O app
    // ficaria mudo para sempre e a telemetria juraria que nunca pedimos.
    //
    // O preço desta ordem, dito por inteiro: no Android o `requestReview()` só resolve DEPOIS de a
    // folha do Play fechar, então um processo morto com a folha aberta deixa a ficha sem marcar e
    // uma sessão futura pede de novo — um slot do orçamento anual a mais. Aceito: perder um slot
    // numa borda rara é reparável; ficar mudo para sempre não é.
    //
    // O que esta ordem NÃO conserta: cota da Play esgotada não rejeita. A API do Play completa o
    // fluxo com sucesso tenha ou não exibido o card (é por isso que ela não devolve resultado),
    // então esse caso resolve e marca a flag normalmente. É a mesma cegueira do iOS, e é o motivo
    // de o evento abaixo registrar o PEDIDO e nunca a exibição.
    await StoreReview.requestReview();
    await markPromptedForReview();
    // Não dá pra saber se o prompt APARECEU nem o que o usuário fez. Instrumentar o PEDIDO é o
    // máximo de verdade disponível — e é o que permite cruzar "pedimos" com a curva de reviews.
    trackWithSession('store_review_prompted', { gesture, generation_job_id: jobId });
  } catch {
    // Avaliação é acessório: nem o rating, nem o share, nem o save podem quebrar por causa dela.
  }
}

/**
 * Só para testes: a trava de sessão é estado de módulo e não se solta sozinha entre `it`s.
 * Nenhum código de produção deve chamar isto (soltar a trava em runtime = pedir duas vezes).
 */
export function resetReviewPromptSessionForTests(): void {
  promptedThisSession = false;
}
