import { motion, useMotionValue } from 'framer-motion'
import { RefreshCw, Sprout } from 'lucide-react'
import { useCallback, useEffect, useRef, useState } from 'react'
import type { Job, SwipeDirection } from '../types'
import { ActionBar } from './ActionBar'
import { JobDetailSheet } from './JobDetailSheet'
import { SwipeCard, type SwipeCardHandle } from './SwipeCard'

const VISIBLE_CARDS = 4 // 3 visible + 1 hidden card that fades in as the stack advances

interface SwipeDeckProps {
  queue: Job[]
  rewound: { jobId: string; direction: SwipeDirection } | null
  canRewind: boolean
  onSwipe: (job: Job, direction: SwipeDirection) => void
  onRewind: () => void
  onReset: () => void
}

export function SwipeDeck({ queue, rewound, canRewind, onSwipe, onRewind, onReset }: SwipeDeckProps) {
  const progress = useMotionValue(0)
  const topCard = useRef<SwipeCardHandle>(null)
  const [detailJob, setDetailJob] = useState<Job | null>(null)
  const visible = queue.slice(0, VISIBLE_CARDS)
  const top = visible[0]

  const swipe = useCallback((direction: SwipeDirection) => {
    void topCard.current?.swipe(direction)
  }, [])

  useEffect(() => {
    if (detailJob) return
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      if (target.closest('input, textarea, [contenteditable]')) return
      if (e.key === 'ArrowRight') swipe('right')
      else if (e.key === 'ArrowLeft') swipe('left')
      else if (e.key === 'ArrowUp') swipe('up')
      else if (e.key === 'Backspace' && canRewind) onRewind()
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [detailJob, swipe, canRewind, onRewind])

  const closeDetails = useCallback(() => setDetailJob(null), [])

  const swipeFromDetails = (direction: SwipeDirection) => {
    setDetailJob(null)
    // Let the sheet start sliding away before the card flies off.
    setTimeout(() => swipe(direction), 180)
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="relative min-h-0 flex-1 px-4 pt-1 pb-7">
        <div className="relative mx-auto h-full max-h-[620px] w-full">
          {top ? (
            [...visible].reverse().map((job) => {
              const depth = visible.indexOf(job)
              return (
                <SwipeCard
                  key={job.id}
                  ref={depth === 0 ? topCard : undefined}
                  job={job}
                  depth={depth}
                  progress={progress}
                  enterFrom={rewound?.jobId === job.id ? rewound.direction : undefined}
                  onSwiped={(direction) => onSwipe(job, direction)}
                  onOpenDetails={() => setDetailJob(job)}
                />
              )
            })
          ) : (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="flex h-full flex-col items-center justify-center rounded-[28px] border-2 border-dashed border-emerald-200 bg-white/60 p-8 text-center"
            >
              <div className="bg-brand-gradient grid size-16 place-items-center rounded-full text-white shadow-glow">
                <Sprout className="size-8" />
              </div>
              <h2 className="mt-5 text-xl font-extrabold">You’re all caught up</h2>
              <p className="mt-2 max-w-64 text-sm text-muted">
                New roles matching your resume land here daily. Check your matches or start the deck over.
              </p>
              <button
                type="button"
                onClick={onReset}
                className="mt-6 inline-flex items-center gap-2 rounded-full bg-slate-900 px-5 py-2.5 text-sm font-bold text-white transition hover:bg-slate-700"
              >
                <RefreshCw className="size-4" />
                Review passed jobs
              </button>
            </motion.div>
          )}
        </div>
      </div>

      <div className="pb-safe shrink-0 pt-1">
        <ActionBar
          onRewind={onRewind}
          onPass={() => swipe('left')}
          onSave={() => swipe('up')}
          onMatch={() => swipe('right')}
          canRewind={canRewind}
          disabled={!top}
        />
      </div>

      <JobDetailSheet
        job={detailJob}
        onClose={closeDetails}
        onPass={() => swipeFromDetails('left')}
        onMatch={() => swipeFromDetails('right')}
      />
    </div>
  )
}
