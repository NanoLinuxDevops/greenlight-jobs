import { Injectable, Logger, NotFoundException } from '@nestjs/common';
import type { TaskName, TaskPayloads } from './task-queue.js';

type Handler<N extends TaskName> = (payload: TaskPayloads[N]) => Promise<void>;

/** Feature modules register their task handlers here; both queue drivers dispatch through it. */
@Injectable()
export class TaskRegistry {
  private readonly logger = new Logger(TaskRegistry.name);
  private readonly handlers = new Map<TaskName, Handler<TaskName>>();

  register<N extends TaskName>(name: N, handler: Handler<N>) {
    this.handlers.set(name, handler as Handler<TaskName>);
  }

  async dispatch(name: string, payload: unknown): Promise<void> {
    const handler = this.handlers.get(name as TaskName);
    if (!handler) throw new NotFoundException(`Unknown task ${name}`);
    this.logger.log({ msg: 'task.start', task: name, payload });
    await handler(payload as TaskPayloads[TaskName]);
  }
}
