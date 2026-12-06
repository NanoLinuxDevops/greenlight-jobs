import type { Job } from '../types'

/**
 * Simulates sending the direct application link to the user's inbox.
 * Replace with a real API call (e.g. POST /api/applications) when a backend exists.
 */
export function sendApplicationLink(job: Job, email: string): Promise<void> {
  void job
  void email
  return new Promise((resolve) => setTimeout(resolve, 900))
}
