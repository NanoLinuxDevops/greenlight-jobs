import { AnimatePresence, motion } from 'framer-motion'
import { ExternalLink, MailCheck } from 'lucide-react'
import { useEffect } from 'react'
import { openExternal } from '../lib/native'
import type { Job } from '../types'

interface MatchToastProps {
  job: Job | null
  email: string
  onDismiss: () => void
}

const AUTO_DISMISS_MS = 6000
const SPARKS = Array.from({ length: 8 }, (_, i) => (i / 8) * Math.PI * 2)

export function MatchToast({ job, email, onDismiss }: MatchToastProps) {
  useEffect(() => {
    if (!job) return
    const timer = setTimeout(onDismiss, AUTO_DISMISS_MS)
    return () => clearTimeout(timer)
  }, [job, onDismiss])

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-28 z-30 flex justify-center px-4" aria-live="polite">
      <AnimatePresence>
        {job && (
          <motion.div
            key={job.id}
            role="status"
            initial={{ opacity: 0, y: 40, scale: 0.9 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 24, scale: 0.95, transition: { duration: 0.18 } }}
            transition={{ type: 'spring', stiffness: 420, damping: 28 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.5 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 50) onDismiss()
            }}
            className="pointer-events-auto relative w-full max-w-sm overflow-hidden rounded-3xl bg-white p-4 shadow-[0_20px_50px_-12px_rgb(5_150_105/0.45)] ring-1 ring-emerald-100"
          >
            <div className="bg-brand-gradient absolute inset-x-0 top-0 h-1" />
            <motion.div
              className="bg-brand-gradient absolute inset-x-0 top-0 h-1 origin-left brightness-75"
              initial={{ scaleX: 1 }}
              animate={{ scaleX: 0 }}
              transition={{ duration: AUTO_DISMISS_MS / 1000, ease: 'linear' }}
            />

            <div className="flex items-start gap-3">
              <div className="relative shrink-0">
                {SPARKS.map((angle) => (
                  <motion.span
                    key={angle}
                    className="absolute top-1/2 left-1/2 size-1.5 rounded-full bg-emerald-400"
                    initial={{ x: -3, y: -3, opacity: 1, scale: 1 }}
                    animate={{ x: Math.cos(angle) * 34 - 3, y: Math.sin(angle) * 34 - 3, opacity: 0, scale: 0.4 }}
                    transition={{ duration: 0.7, ease: 'easeOut', delay: 0.1 }}
                  />
                ))}
                <motion.div
                  initial={{ scale: 0, rotate: -30 }}
                  animate={{ scale: 1, rotate: 0 }}
                  transition={{ type: 'spring', stiffness: 500, damping: 14, delay: 0.05 }}
                  className="bg-brand-gradient grid size-12 place-items-center rounded-2xl text-white shadow-glow"
                >
                  <MailCheck className="size-6" />
                </motion.div>
              </div>
              <div className="min-w-0 flex-1">
                <p className="font-extrabold text-slate-900">Match! Application link sent to your email.</p>
                <p className="mt-0.5 truncate text-sm text-muted">
                  {job.title} · {job.company}
                </p>
                <p className="truncate text-xs text-slate-400">Sent to {email}</p>
              </div>
            </div>

            <div className="mt-4 flex gap-2">
              <button
                type="button"
                onClick={onDismiss}
                className="flex-1 rounded-xl bg-slate-100 py-2.5 text-sm font-bold text-slate-600 transition hover:bg-slate-200 active:scale-[0.98]"
              >
                Keep Swiping
              </button>
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                onClick={(e) => {
                  openExternal(e)
                  onDismiss()
                }}
                className="bg-brand-gradient flex flex-1 items-center justify-center gap-1.5 rounded-xl py-2.5 text-sm font-bold text-white shadow-glow transition active:scale-[0.98]"
              >
                Open Link Now
                <ExternalLink className="size-4" />
              </a>
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
