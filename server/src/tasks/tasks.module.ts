import { Global, Module } from '@nestjs/common';
import { ENV, type Env } from '../config/env.js';
import { CloudTasksQueue } from './cloud-tasks.queue.js';
import { InProcessQueue } from './in-process.queue.js';
import { InternalController } from './internal.controller.js';
import { Sweeper } from './sweeper.js';
import { TASK_QUEUE } from './task-queue.js';
import { TaskRegistry } from './task-registry.js';

@Global()
@Module({
  controllers: [InternalController],
  providers: [
    TaskRegistry,
    Sweeper,
    {
      provide: TASK_QUEUE,
      inject: [ENV, TaskRegistry],
      useFactory: (env: Env, registry: TaskRegistry) =>
        env.TASKS_DRIVER === 'cloudtasks'
          ? new CloudTasksQueue(env)
          : new InProcessQueue(registry),
    },
  ],
  exports: [TASK_QUEUE, TaskRegistry],
})
export class TasksModule {}
