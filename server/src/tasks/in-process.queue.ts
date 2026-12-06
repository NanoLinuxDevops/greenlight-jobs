import { Logger } from '@nestjs/common';
import type { TaskName, TaskPayloads, TaskQueue } from './task-queue.js';
import type { TaskRegistry } from './task-registry.js';

/** Local dev/test driver: runs tasks on the next tick in this process. Not durable. */
export class InProcessQueue implements TaskQueue {
  private readonly logger = new Logger(InProcessQueue.name);
  private readonly pending = new Set<Promise<void>>();

  constructor(private readonly registry: TaskRegistry) {}

  enqueue<N extends TaskName>(
    name: N,
    payload: TaskPayloads[N],
  ): Promise<void> {
    const run = new Promise<void>((resolve) => setImmediate(resolve))
      .then(() => this.registry.dispatch(name, payload))
      .catch((err: unknown) =>
        this.logger.error({ msg: 'task.failed', task: name, err: String(err) }),
      )
      .finally(() => this.pending.delete(run));
    this.pending.add(run);
    return Promise.resolve();
  }

  /** Waits for queued tasks (used by tests). */
  async drain(): Promise<void> {
    while (this.pending.size) await Promise.all(this.pending);
  }
}
