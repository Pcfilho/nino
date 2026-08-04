import { create } from 'zustand';

// #342/#343 — a TRAVA do pedido de avaliação na App Store, em estado compartilhado.
//
// Por que store e não um `if` dentro do SingleReveal: o pedido de review tem 3 fichas por ano, por
// instalação, e elas são CEGAS (a App Store não diz se o usuário viu ou avaliou). Pedir estrelas em
// cima de um "não, esse não é o meu cachorro" queima uma delas no pior momento possível. A #343 é
// dona de QUANDO pedir (gesto de satisfação: curtiu, compartilhou, salvou); a #342 é dona de QUANDO
// NÃO PEDIR. As duas precisam olhar pro mesmo lugar, e esse lugar é aqui.
//
// A trava é DO CARTOON reprovado, não da sessão. A spec-06 §9.4 bloqueia "neste caminho" e, na
// mesma frase, manda pedir o review quando vier o gesto de satisfação — a segunda tentativa que dá
// certo é justamente o melhor momento do funil. Uma trava de processo inteiro comeria essa redenção
// calada.
//
// Por que um MAPA de jobs e não um par (`blockedReason`, `blockedJobId`): a #342 EXISTE pra produzir
// uma segunda tentativa, então uma segunda reprovação é desfecho previsto, não borda. Com um par e a
// regra "primeiro bloqueio vence", o `blockedJobId` congelava no primeiro cartoon reprovado e a
// leitura (`=== jobId`) devolvia `false` pro segundo — o review prompt disparava justamente em cima
// de quem tinha acabado de dizer "esse não é o meu cachorro" pela segunda vez. O conjunto de jobs
// bloqueados é a forma que de fato modela "ESTES cartoons estão travados"; o motivo viaja junto de
// cada job porque ele é propriedade de analytics daquele bloqueio, não da sessão.
//
// Contrato pra quem for consumir (#343): antes de chamar `StoreReview.requestReview()`, leia
// `selectReviewPromptBlockedFor(jobId)` (no render) ou `isReviewPromptBlockedFor(jobId)` (fora do
// render). Bloqueado = não pede pra AQUELE cartoon, em nenhum caminho — nem depois de um share ou
// save posterior do mesmo desenho: quem disse que o desenho não é o pet dele não vira promotor por
// ter compartilhado o mesmo desenho depois.
//
// A trava é de memória, de propósito (o irmão `hasPromptedForReview` é persistido porque "uma vez
// por instalação" é para sempre). Reprovar um cartoon não deve emudecer o app na semana seguinte.

export const REVIEW_PROMPT_BLOCK_REASONS = ['negative-likeness'] as const;
export type ReviewPromptBlockReason = (typeof REVIEW_PROMPT_BLOCK_REASONS)[number];

/**
 * Chave do bloqueio. `null` é chave legítima, não "sem chave": é o cartoon que não conseguimos
 * identificar. Bloquear com `null` tranca só as leituras `null` — nunca vira curinga que emudece
 * jobs identificados (era exatamente esse o vazamento do 👎 sem `jobId`).
 */
type BlockedJobKey = string | null;

interface ReviewPromptGateState {
  /** Jobs travados → motivo do travamento. Vazio = review prompt liberado pra todo mundo. */
  blockedJobs: ReadonlyMap<BlockedJobKey, ReviewPromptBlockReason>;
  blockReviewPrompt: (reason: ReviewPromptBlockReason, jobId: BlockedJobKey) => void;
  /**
   * Solta a trava DE UM job. Usado quando o tutor CORRIGE o veredito (👎 por engano, depois 👍).
   *
   * Escolha explícita: solta UM, nunca todos. A correção é sobre AQUELE cartoon — quem reprovou o
   * cartoon A, foi pra segunda tentativa e curtiu o cartoon B corrigiu o veredito de B e nada mais;
   * o A continua reprovado e continua sem direito a pedir estrela. Limpar tudo aqui devolveria pela
   * porta dos fundos a trava de sessão que este arquivo existe pra recusar.
   */
  releaseReviewPrompt: (jobId: BlockedJobKey) => void;
  /** Zera o gate inteiro. Só pra reset de teste — nenhum caminho de UI deve chamar. */
  resetReviewPromptGate: () => void;
}

const EMPTY: ReadonlyMap<BlockedJobKey, ReviewPromptBlockReason> = new Map();

export const useReviewPromptGateStore = create<ReviewPromptGateState>((set) => ({
  blockedJobs: EMPTY,
  blockReviewPrompt: (reason, jobId) =>
    set((state) => {
      // Primeiro bloqueio DAQUELE job vence: o motivo original é o que interessa na telemetria.
      // (Por job, não por sessão — a diferença é o bug que este arquivo carregava.)
      if (state.blockedJobs.has(jobId)) return state;
      return { blockedJobs: new Map(state.blockedJobs).set(jobId, reason) };
    }),
  releaseReviewPrompt: (jobId) =>
    set((state) => {
      if (!state.blockedJobs.has(jobId)) return state;
      const next = new Map(state.blockedJobs);
      next.delete(jobId);
      return { blockedJobs: next };
    }),
  resetReviewPromptGate: () => set({ blockedJobs: EMPTY }),
}));

function blockedFor(state: ReviewPromptGateState, jobId: BlockedJobKey): boolean {
  return state.blockedJobs.has(jobId);
}

/** Seletor pra uso em render: `useReviewPromptGateStore(selectReviewPromptBlockedFor(jobId))`. */
export const selectReviewPromptBlockedFor =
  (jobId: BlockedJobKey) =>
  (state: ReviewPromptGateState): boolean =>
    blockedFor(state, jobId);

/** Leitura fora do render (efeitos, callbacks assíncronos). */
export function isReviewPromptBlockedFor(jobId: BlockedJobKey): boolean {
  return blockedFor(useReviewPromptGateStore.getState(), jobId);
}

/** Motivo do bloqueio daquele job (propriedade de analytics). `null` = não está travado. */
export function reviewPromptBlockReasonFor(jobId: BlockedJobKey): ReviewPromptBlockReason | null {
  return useReviewPromptGateStore.getState().blockedJobs.get(jobId) ?? null;
}
