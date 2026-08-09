import {
  isReviewPromptBlockedFor,
  reviewPromptBlockReasonFor,
  selectReviewPromptBlockedFor,
  useReviewPromptGateStore,
} from './useReviewPromptGateStore';


const JOB_A = 'job-a';
const JOB_B = 'job-b';

function block(jobId: string | null) {
  useReviewPromptGateStore.getState().blockReviewPrompt('negative-likeness', jobId);
}

beforeEach(() => {
  useReviewPromptGateStore.getState().resetReviewPromptGate();
});

describe('useReviewPromptGateStore — a trava é DO cartoon, não da sessão (#342)', () => {
  it('sem bloqueio nenhum, nada está travado', () => {
    expect(isReviewPromptBlockedFor(JOB_A)).toBe(false);
    expect(isReviewPromptBlockedFor(null)).toBe(false);
  });

  it('reprovar A e depois reprovar B trava OS DOIS (a 2ª reprovação não é borda, é o desfecho da #342)', () => {
    block(JOB_A);
    block(JOB_B);

    expect(isReviewPromptBlockedFor(JOB_B)).toBe(true);
    expect(isReviewPromptBlockedFor(JOB_A)).toBe(true);
  });

  it('reprovar A NÃO trava um B que ninguém avaliou (a redenção da 2ª tentativa fica de pé)', () => {
    block(JOB_A);

    expect(isReviewPromptBlockedFor(JOB_B)).toBe(false);
    expect(isReviewPromptBlockedFor(JOB_A)).toBe(true);
  });

  it('bloqueio sem jobId trava só a leitura sem jobId — e vice-versa', () => {
    block(null);
    expect(isReviewPromptBlockedFor(null)).toBe(true);
    expect(isReviewPromptBlockedFor(JOB_A)).toBe(false);

    useReviewPromptGateStore.getState().resetReviewPromptGate();

    block(JOB_A);
    expect(isReviewPromptBlockedFor(null)).toBe(false);
  });

  it('o motivo fica gravado POR job (é propriedade de analytics daquele bloqueio)', () => {
    block(JOB_A);

    expect(reviewPromptBlockReasonFor(JOB_A)).toBe('negative-likeness');
    expect(reviewPromptBlockReasonFor(JOB_B)).toBeNull();
  });

  it('bloquear o mesmo job duas vezes não duplica nem troca o estado (idempotente)', () => {
    block(JOB_A);
    const antes = useReviewPromptGateStore.getState().blockedJobs;
    block(JOB_A);

    expect(useReviewPromptGateStore.getState().blockedJobs).toBe(antes);
    expect(antes.size).toBe(1);
  });
});

describe('releaseReviewPrompt — a correção de veredito solta UM cartoon', () => {
  it('soltar A não solta B: o cartoon que continua reprovado continua sem pedir estrela', () => {
    block(JOB_A);
    block(JOB_B);

    useReviewPromptGateStore.getState().releaseReviewPrompt(JOB_A);

    expect(isReviewPromptBlockedFor(JOB_A)).toBe(false);
    expect(isReviewPromptBlockedFor(JOB_B)).toBe(true);
  });

  it('soltar um job que nunca esteve travado não mexe no estado', () => {
    block(JOB_A);
    const antes = useReviewPromptGateStore.getState().blockedJobs;

    useReviewPromptGateStore.getState().releaseReviewPrompt(JOB_B);

    expect(useReviewPromptGateStore.getState().blockedJobs).toBe(antes);
  });
});

describe('selectReviewPromptBlockedFor — a leitura de render vê o mesmo que a de fora', () => {
  it('devolve o mesmo veredito por job que `isReviewPromptBlockedFor`', () => {
    block(JOB_A);
    const state = useReviewPromptGateStore.getState();

    expect(selectReviewPromptBlockedFor(JOB_A)(state)).toBe(true);
    expect(selectReviewPromptBlockedFor(JOB_B)(state)).toBe(false);
    expect(selectReviewPromptBlockedFor(null)(state)).toBe(false);
  });
});
