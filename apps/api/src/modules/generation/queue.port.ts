// Fila-como-port (ADR 0005). Dev = in-process (dispara o processor na hora);
// prod = Cloud Tasks (push OIDC pro endpoint do processor). Mesmo processor nos dois.
export interface QueuePort {
  schedule(task: () => Promise<unknown>): void;
}

export const QUEUE = Symbol('QUEUE');

export class InProcessQueue implements QueuePort {
  schedule(task: () => Promise<unknown>): void {
    setImmediate(() => {
      void task().catch((e) => console.error('[queue] task failed', e));
    });
  }
}
