import type { Job } from '../db/schema.js';

export const toJobDto = (job: Job, matchScore: number) => ({
  id: job.id,
  company: job.company,
  logoColor: job.logoColor,
  title: job.title,
  salary: job.salary,
  location: job.location,
  workMode: job.workMode,
  employmentType: job.employmentType,
  postedAt: job.postedAt,
  matchScore,
  skills: job.skills,
  summary: job.summary,
  description: job.description,
  responsibilities: job.responsibilities,
  requirements: job.requirements,
  applyUrl: job.applyUrl,
});

export type JobDto = ReturnType<typeof toJobDto>;
