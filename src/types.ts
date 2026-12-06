export type WorkMode = 'Remote' | 'Hybrid' | 'On-site'

export interface Job {
  id: string
  company: string
  logoColor: string
  title: string
  salary: string
  location: string
  workMode: WorkMode
  employmentType: string
  postedAgo: string
  matchScore: number
  skills: string[]
  summary: string
  description: string
  responsibilities: string[]
  requirements: string[]
  applyUrl: string
}

export type SwipeDirection = 'left' | 'right' | 'up'

export type EmailStatus = 'sending' | 'sent'

export interface MatchedJob {
  job: Job
  matchedAt: string
  emailStatus: EmailStatus
}

export interface SavedJob {
  job: Job
  savedAt: string
}

export interface Profile {
  email: string
  resumeName: string
  resumeSize: number
  uploadedAt: string
}
