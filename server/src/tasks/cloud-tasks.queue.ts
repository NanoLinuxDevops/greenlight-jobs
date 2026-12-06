import { CloudTasksClient } from '@google-cloud/tasks';
import type { Env } from '../config/env.js';
import type { TaskName, TaskPayloads, TaskQueue } from './task-queue.js';

/**
 * Durable delivery with retries/backoff and per-queue rate limits (protects the email provider and parser).
 * Cloud Tasks POSTs to /internal/tasks/<name> with an OIDC token for TASKS_INVOKER_SA.
 */
export class CloudTasksQueue implements TaskQueue {
  private readonly client = new CloudTasksClient();

  constructor(private readonly env: Env) {}

  async enqueue<N extends TaskName>(
    name: N,
    payload: TaskPayloads[N],
  ): Promise<void> {
    const queue =
      name === 'send-application-email'
        ? this.env.TASKS_EMAIL_QUEUE
        : this.env.TASKS_RESUME_QUEUE;
    await this.client.createTask({
      parent: this.client.queuePath(
        this.env.GCP_PROJECT!,
        this.env.GCP_REGION,
        queue,
      ),
      task: {
        httpRequest: {
          httpMethod: 'POST',
          url: `${this.env.TASKS_TARGET_URL}/internal/tasks/${name}`,
          headers: { 'Content-Type': 'application/json' },
          body: Buffer.from(JSON.stringify(payload)).toString('base64'),
          oidcToken: {
            serviceAccountEmail: this.env.TASKS_INVOKER_SA,
            audience: this.env.TASKS_TARGET_URL,
          },
        },
      },
    });
  }
}
