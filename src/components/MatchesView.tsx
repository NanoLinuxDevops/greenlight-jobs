import { AnimatePresence, motion } from 'framer-motion'
import { ArrowUpRight, Heart, Loader2, MailCheck, Star, Trash2 } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { formatDate } from '../lib/format'
import type { Job, MatchedJob, SavedJob } from '../types'
import { openExternal } from '../lib/native'
import { CompanyLogo } from './CompanyLogo'

interface MatchesViewProps {
  matches: MatchedJob[]
  saved: SavedJob[]
  email: string
  onMatchSaved: (job: Job) => void
  onRemoveSaved: (job: Job) => void
}

type Tab = 'matches' | 'saved'

export function MatchesView({ matches, saved, email, onMatchSaved, onRemoveSaved }: MatchesViewProps) {
  const [tab, setTab] = useState<Tab>('matches')

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="px-4">
        <div className="grid grid-cols-2 rounded-2xl bg-slate-100 p-1" role="tablist">
          {(
            [
              ['matches', `Matched (${matches.length})`],
              ['saved', `Saved (${saved.length})`],
            ] as const
          ).map(([value, label]) => (
            <button
              key={value}
              type="button"
              role="tab"
              aria-selected={tab === value}
              onClick={() => setTab(value)}
              className={`relative rounded-xl py-2 text-sm font-bold transition ${
                tab === value ? 'text-slate-900' : 'text-muted hover:text-slate-700'
              }`}
            >
              {tab === value && (
                <motion.span
                  layoutId="tab-pill"
                  className="absolute inset-0 rounded-xl bg-white shadow-sm"
                  transition={{ type: 'spring', stiffness: 500, damping: 36 }}
                />
              )}
              <span className="relative">{label}</span>
            </button>
          ))}
        </div>
        {tab === 'matches' && matches.length > 0 && (
          <p className="mt-3 text-xs text-muted">
            Application links were sent to <span className="font-semibold text-slate-700">{email}</span>
          </p>
        )}
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 pt-3 pb-8">
        {tab === 'matches' ? (
          matches.length === 0 ? (
            <EmptyState icon={<Heart className="size-7" />} title="No matches yet" body="Swipe right on a role and its application link will land in your inbox — and here." />
          ) : (
            <ul className="space-y-3">
              <AnimatePresence initial={false}>
                {matches.map(({ job, matchedAt, emailStatus }) => (
                  <motion.li
                    key={job.id}
                    layout
                    initial={{ opacity: 0, y: 12 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={{ opacity: 0, x: -40 }}
                    className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-slate-900/5"
                  >
                    <div className="flex items-start gap-3">
                      <CompanyLogo name={job.company} color={job.logoColor} size="sm" />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[15px] font-bold text-slate-900">{job.title}</p>
                        <p className="truncate text-sm font-medium text-slate-600">{job.company}</p>
                        <p className="mt-0.5 text-xs text-muted">Matched {formatDate(matchedAt)}</p>
                      </div>
                    </div>
                    <div className="mt-3 flex items-center justify-between gap-2">
                      {emailStatus === 'sent' ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-bold text-emerald-700 ring-1 ring-emerald-200">
                          <MailCheck className="size-3.5" />
                          Email Sent
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-slate-100 px-2.5 py-1 text-xs font-bold text-slate-500">
                          <Loader2 className="size-3.5 animate-spin" />
                          Sending…
                        </span>
                      )}
                      <a
                        href={job.applyUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={openExternal}
                        className="bg-brand-gradient inline-flex items-center gap-1 rounded-full px-4 py-2 text-sm font-bold text-white shadow-glow transition hover:brightness-105 active:scale-95"
                      >
                        Apply
                        <ArrowUpRight className="size-4" strokeWidth={2.75} />
                      </a>
                    </div>
                  </motion.li>
                ))}
              </AnimatePresence>
            </ul>
          )
        ) : saved.length === 0 ? (
          <EmptyState icon={<Star className="size-7" />} title="Nothing saved" body="Tap the star or swipe up to save roles you want to think about." />
        ) : (
          <ul className="space-y-3">
            <AnimatePresence initial={false}>
              {saved.map(({ job, savedAt }) => (
                <motion.li
                  key={job.id}
                  layout
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, x: 40 }}
                  className="rounded-3xl bg-white p-4 shadow-card ring-1 ring-slate-900/5"
                >
                  <div className="flex items-start gap-3">
                    <CompanyLogo name={job.company} color={job.logoColor} size="sm" />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[15px] font-bold text-slate-900">{job.title}</p>
                      <p className="truncate text-sm font-medium text-slate-600">{job.company}</p>
                      <p className="mt-0.5 text-xs text-muted">
                        Saved {formatDate(savedAt)} · {job.matchScore}% match
                      </p>
                    </div>
                  </div>
                  <div className="mt-3 flex items-center justify-end gap-2">
                    <button
                      type="button"
                      onClick={() => onRemoveSaved(job)}
                      className="grid size-9 place-items-center rounded-full text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                      aria-label={`Remove ${job.title} from saved`}
                    >
                      <Trash2 className="size-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onMatchSaved(job)}
                      className="bg-brand-gradient inline-flex items-center gap-1.5 rounded-full px-4 py-2 text-sm font-bold text-white shadow-glow transition active:scale-95"
                    >
                      <Heart className="size-4 fill-white" />
                      Match & send link
                    </button>
                  </div>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </div>
    </div>
  )
}

function EmptyState({ icon, title, body }: { icon: ReactNode; title: string; body: string }) {
  return (
    <div className="flex flex-col items-center px-6 pt-16 text-center">
      <div className="grid size-16 place-items-center rounded-full bg-emerald-50 text-brand ring-1 ring-emerald-100">
        {icon}
      </div>
      <h2 className="mt-4 text-lg font-extrabold">{title}</h2>
      <p className="mt-1 max-w-64 text-sm text-muted">{body}</p>
    </div>
  )
}
