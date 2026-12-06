export const TASK_QUEUE = Symbol('TASK_QUEUE');

export interface TaskPayloads {
  'send-application-email': { matchId: string };
  'parse-resume': { resumeId: string };
}

export type TaskName = keyof TaskPayloads;

export interface TaskQueue {
  enqueue<N extends TaskName>(name: N, payload: TaskPayloads[N]): Promise<void>;
}
