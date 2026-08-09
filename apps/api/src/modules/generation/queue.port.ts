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
