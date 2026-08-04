import AsyncStorage from '@react-native-async-storage/async-storage';

/**
 * Marcador do job em voo (#339, spec-06 §9.3).
 *
 * CORREÇÃO AO TÍTULO DA ISSUE: **não existe rota que retome um job por `anonSessionId`**
 * (`docs/backend/generation-funnel-contract.md` §7, item 3: `petId`/`anonSessionId` entram no
 * enqueue, mas nenhum endpoint liga um job anônimo a nada depois, e não há rota de "lista meus
 * jobs"). O único poll é `GET /generation/:id`, **por jobId**. O `anonSessionId`
 * (`@/lib/anonSession`) segue sendo a identidade da sessão, não a chave de busca.
 *
 * Logo a retomada é 100% client-side, como a issue prometia ("independente do backend"):
 * guardamos o `jobId` no device ao enfileirar e, ao reabrir o app, voltamos a fazer poll nele.
 * O poll não tem App Check, throttle nem auth (§1.1), então nada impede a retomada.
 *
 * A rede é **calada**: nunca é anunciada e nunca pede permissão de notificação (spec-06 §9.3 /
 * §11.2, ADR 0002 — o tiro único do push é do 1º lembrete de saúde).
 */

export interface PendingGeneration {
  jobId: string;
  /** ISO 8601 de quando o job foi enfileirado neste device. */
  startedAt: string;
}

const PENDING_KEY = 'nino_pending_generation_v1';

/**
 * Depois disso o marcador é lixo, não rede de segurança. A geração leva 20-40s; 24h cobre com
 * folga "fechei o app e voltei amanhã de manhã" (aí o reveal ainda é um presente) e impede que
 * um job de semanas atrás ressuscite um reveal que ninguém mais espera.
 * TODO(#339): valor escolhido aqui, não grilado. Se a #347 (casa anônima) medir outra janela,
 * o número é dela.
 */
const PENDING_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Marca um job como em voo. Idempotente: remarcar o mesmo jobId preserva o `startedAt`
 * original (a retomada não reinicia o relógio da espera).
 */
export async function markGenerationPending(jobId: string): Promise<void> {
  if (!jobId) return;
  try {
    const current = await getPendingGeneration();
    if (current?.jobId === jobId) return;
    const pending: PendingGeneration = { jobId, startedAt: new Date().toISOString() };
    await AsyncStorage.setItem(PENDING_KEY, JSON.stringify(pending));
  } catch {
    // Persistência é best-effort: sem marcador o funil perde só a rede de segurança.
  }
}

/** Job em voo guardado no device, ou `null`. */
export async function getPendingGeneration(): Promise<PendingGeneration | null> {
  try {
    const raw = await AsyncStorage.getItem(PENDING_KEY);
    if (!raw) return null;
    const parsed: unknown = JSON.parse(raw);
    if (typeof parsed !== 'object' || parsed === null) return null;
    const record = parsed as Record<string, unknown>;
    if (typeof record.jobId !== 'string' || record.jobId.length === 0) return null;
    const startedAt =
      typeof record.startedAt === 'string' ? record.startedAt : new Date(0).toISOString();
    const age = Date.now() - Date.parse(startedAt);
    if (!Number.isNaN(age) && age > PENDING_MAX_AGE_MS) {
      await clearPendingGeneration();
      return null;
    }
    return { jobId: record.jobId, startedAt };
  } catch {
    return null;
  }
}

/**
 * Limpa o marcador. Chamado em TODO desfecho terminal (done, failed, job inexistente) — é o que
 * impede um job morto de prender o app num laço de retomada a cada abertura.
 */
export async function clearPendingGeneration(): Promise<void> {
  try {
    await AsyncStorage.removeItem(PENDING_KEY);
  } catch {
    // Idem: falha aqui degrada para uma retomada extra, nunca para uma tela quebrada.
  }
}
