import { AnimatePresence, motion } from 'framer-motion'
import { Banknote, Check, Heart, MapPin, Sparkles, X } from 'lucide-react'
import { useEffect } from 'react'
import { useBackHandler } from '../lib/native'
import type { Job } from '../types'
import { CompanyLogo } from './CompanyLogo'

interface JobDetailSheetProps {
  job: Job | null
  onClose: () => void
  onPass: () => void
  onMatch: () => void
}

export function JobDetailSheet({ job, onClose, onPass, onMatch }: JobDetailSheetProps) {
  useBackHandler(!!job, onClose)

  useEffect(() => {
    if (!job) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [job, onClose])

  return (
    <AnimatePresence>
      {job && (
        <>
          <motion.div
            key="scrim"
            className="absolute inset-0 z-40 bg-slate-900/30 backdrop-blur-[2px]"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={onClose}
          />
          <motion.section
            key="sheet"
            role="dialog"
            aria-modal="true"
            aria-label={`${job.title} details`}
            className="absolute inset-x-0 bottom-0 z-50 flex max-h-[88%] flex-col rounded-t-[28px] bg-white shadow-[0_-12px_40px_-12px_rgb(15_23_42/0.25)]"
            initial={{ y: '100%' }}
            animate={{ y: 0 }}
            exit={{ y: '100%' }}
            transition={{ type: 'spring', stiffness: 380, damping: 36 }}
            drag="y"
            dragConstraints={{ top: 0, bottom: 0 }}
            dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => {
              if (info.offset.y > 120 || info.velocity.y > 600) onClose()
            }}
          >
            <div className="flex shrink-0 cursor-grab justify-center pt-3 pb-1">
              <span className="h-1.5 w-10 rounded-full bg-slate-200" />
            </div>

            <div className="flex-1 overflow-y-auto overscroll-contain px-6 pb-4" onPointerDownCapture={(e) => e.stopPropagation()}>
              <div className="flex items-center gap-3 pt-2">
                <CompanyLogo name={job.company} color={job.logoColor} />
                <div className="min-w-0 flex-1">
                  <p className="font-medium text-slate-700">{job.company}</p>
                  <p className="text-xs text-muted">
                    {job.postedAgo} · {job.employmentType}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={onClose}
                  className="grid size-9 place-items-center rounded-full bg-slate-100 text-slate-500 hover:bg-slate-200"
                  aria-label="Close description"
                >
                  <X className="size-5" />
                </button>
              </div>

              <h2 className="mt-4 text-2xl font-extrabold tracking-tight">{job.title}</h2>
              <div className="mt-3 flex flex-wrap gap-x-4 gap-y-2 text-sm">
                <span className="flex items-center gap-1.5 font-semibold">
                  <Banknote className="size-4 text-brand" />
                  {job.salary}
                </span>
                <span className="flex items-center gap-1.5 text-muted">
                  <MapPin className="size-4" />
                  {job.location} · {job.workMode}
                </span>
              </div>

              <div className="mt-4 flex items-center gap-2 rounded-2xl bg-emerald-50 p-3 text-sm text-emerald-800 ring-1 ring-emerald-100">
                <Sparkles className="size-5 shrink-0 text-brand" />
                <span>
                  <strong>{job.matchScore}% match</strong> — your resume covers {job.skills.join(', ')}.
                </span>
              </div>

              <h3 className="mt-6 text-sm font-bold tracking-wide text-slate-900 uppercase">About the role</h3>
              <p className="mt-2 text-[15px] leading-relaxed text-slate-600">{job.description}</p>

              <h3 className="mt-6 text-sm font-bold tracking-wide text-slate-900 uppercase">What you’ll do</h3>
              <ul className="mt-2 space-y-2">
                {job.responsibilities.map((item) => (
                  <li key={item} className="flex gap-2 text-[15px] text-slate-600">
                    <span className="mt-2 size-1.5 shrink-0 rounded-full bg-brand" />
                    {item}
                  </li>
                ))}
              </ul>

              <h3 className="mt-6 text-sm font-bold tracking-wide text-slate-900 uppercase">What you’ll bring</h3>
              <ul className="mt-2 space-y-2">
                {job.requirements.map((item) => (
                  <li key={item} className="flex gap-2 text-[15px] text-slate-600">
                    <Check className="mt-0.5 size-4 shrink-0 text-brand" strokeWidth={3} />
                    {item}
                  </li>
                ))}
              </ul>
            </div>

            <div className="pb-safe flex shrink-0 gap-3 border-t border-slate-100 px-6 pt-4">
              <button
                type="button"
                onClick={onPass}
                className="flex-1 rounded-2xl border-2 border-slate-200 py-3.5 font-bold text-slate-500 transition hover:bg-slate-50 active:scale-[0.98]"
              >
                Pass
              </button>
              <button
                type="button"
                onClick={onMatch}
                className="bg-brand-gradient flex flex-[2] items-center justify-center gap-2 rounded-2xl py-3.5 font-bold text-white shadow-glow transition active:scale-[0.98]"
              >
                <Heart className="size-5 fill-white" />
                Match & send link
              </button>
            </div>
          </motion.section>
        </>
      )}
    </AnimatePresence>
  )
}
