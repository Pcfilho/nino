export interface ChatQueue {
  enqueue(task: () => Promise<void>): void;
}

export const CHAT_QUEUE = Symbol('CHAT_QUEUE');

export class InProcessChatQueue implements ChatQueue {
  enqueue(task: () => Promise<void>): void {
    setImmediate(() => void task().catch(() => undefined));
  }
}
