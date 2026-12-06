import { animate, motion, useMotionValue, useTransform, type MotionValue } from 'framer-motion'
import { Banknote, Briefcase, Check, ChevronUp, MapPin, Sparkles } from 'lucide-react'
import { useEffect, useImperativeHandle, useLayoutEffect, useRef, type Ref } from 'react'
import type { Job, SwipeDirection } from '../types'
import { CompanyLogo } from './CompanyLogo'

export interface SwipeCardHandle {
  swipe: (direction: SwipeDirection) => Promise<void>
}

interface SwipeCardProps {
  job: Job
  depth: number
  /** Shared 0→1 value describing how far the top card is from being dismissed. */
  progress: MotionValue<number>
  enterFrom?: SwipeDirection
  onSwiped: (direction: SwipeDirection) => void
  onOpenDetails: () => void
  ref?: Ref<SwipeCardHandle>
}

const SWIPE_THRESHOLD = 110
const VELOCITY_THRESHOLD = 600
const SNAP_SPRING = { type: 'spring', stiffness: 420, damping: 26 } as const
const STACK_SCALE_STEP = 0.05
const STACK_OFFSET_STEP = 14

function offscreen(direction: SwipeDirection) {
  const w = typeof window === 'undefined' ? 800 : window.innerWidth
  const h = typeof window === 'undefined' ? 900 : window.innerHeight
  if (direction === 'left') return { x: -(w + 200), y: 40 }
  if (direction === 'right') return { x: w + 200, y: 40 }
  return { x: 0, y: -(h + 200) }
}

const workModeStyles: Record<Job['workMode'], string> = {
  Remote: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  Hybrid: 'bg-sky-50 text-sky-700 ring-sky-200',
  'On-site': 'bg-slate-100 text-slate-600 ring-slate-200',
}

export function SwipeCard({ job, depth, progress, enterFrom, onSwiped, onOpenDetails, ref }: SwipeCardProps) {
  const isTop = depth === 0
  const start = enterFrom ? offscreen(enterFrom) : { x: 0, y: 0 }
  const x = useMotionValue(start.x)
  const y = useMotionValue(start.y)
  const rotate = useTransform(x, [-320, 0, 320], [-16, 0, 16])

  const matchOpacity = useTransform(x, [24, SWIPE_THRESHOLD], [0, 1])
  const passOpacity = useTransform(x, [-SWIPE_THRESHOLD, -24], [1, 0])
  const saveOpacity = useTransform(y, [-SWIPE_THRESHOLD, -24], [1, 0])
  const matchTint = useTransform(x, [0, SWIPE_THRESHOLD * 1.6], [0, 0.22])
  const passTint = useTransform(x, [-SWIPE_THRESHOLD * 1.6, 0], [0.16, 0])

  const stackScale = useMotionValue(1 - depth * STACK_SCALE_STEP)
  const stackY = useMotionValue(depth * STACK_OFFSET_STEP)
  const stackOpacity = useMotionValue(depth > 2 ? 0 : 1)

  const busy = useRef(false)
  const dragged = useRef(false)

  // Underlying cards interpolate toward the next depth level as the top card leaves,
  // so the stack "scales up" continuously instead of jumping after dismissal.
  useLayoutEffect(() => {
    const update = (p: number) => {
      const d = isTop ? 0 : Math.max(depth - p, 0)
      stackScale.set(1 - d * STACK_SCALE_STEP)
      stackY.set(d * STACK_OFFSET_STEP)
      stackOpacity.set(Math.min(Math.max(3 - d, 0), 1))
    }
    update(progress.get())
    return progress.on('change', update)
  }, [depth, isTop, progress, stackScale, stackY, stackOpacity])

  // The top card drives the shared progress value from its own position.
  useLayoutEffect(() => {
    if (!isTop) return
    const update = () => {
      const distance = Math.max(Math.abs(x.get()), Math.abs(y.get()) * 0.9)
      progress.set(Math.min(distance / (SWIPE_THRESHOLD * 1.5), 1))
    }
    update()
    const unsubX = x.on('change', update)
    const unsubY = y.on('change', update)
    return () => {
      unsubX()
      unsubY()
    }
  }, [isTop, progress, x, y])

  useEffect(() => {
    if (!enterFrom) return
    busy.current = true
    const ax = animate(x, 0, SNAP_SPRING)
    const ay = animate(y, 0, SNAP_SPRING)
    Promise.all([ax, ay]).then(() => {
      busy.current = false
    })
    return () => {
      ax.stop()
      ay.stop()
    }
  }, [enterFrom, x, y])

  const fling = async (direction: SwipeDirection, velocity = { x: 0, y: 0 }) => {
    if (busy.current) return
    busy.current = true
    const target = offscreen(direction)
    await Promise.all([
      animate(x, target.x, { type: 'tween', duration: 0.38, ease: [0.2, 0.7, 0.4, 1], velocity: velocity.x }),
      animate(y, direction === 'up' ? target.y : y.get() + target.y, {
        type: 'tween',
        duration: 0.38,
        ease: [0.2, 0.7, 0.4, 1],
        velocity: velocity.y,
      }),
    ])
    onSwiped(direction)
  }

  useImperativeHandle(ref, () => ({ swipe: (direction) => fling(direction) }))

  const handleDragEnd = (_: unknown, info: { offset: { x: number; y: number }; velocity: { x: number; y: number } }) => {
    const { offset, velocity } = info
    const horizontal = Math.abs(offset.x) >= Math.abs(offset.y)

    if (horizontal && (offset.x > SWIPE_THRESHOLD || velocity.x > VELOCITY_THRESHOLD)) {
      void fling('right', velocity)
    } else if (horizontal && (offset.x < -SWIPE_THRESHOLD || velocity.x < -VELOCITY_THRESHOLD)) {
      void fling('left', velocity)
    } else if (!horizontal && (offset.y < -SWIPE_THRESHOLD || velocity.y < -VELOCITY_THRESHOLD)) {
      void fling('up', velocity)
    } else {
      animate(x, 0, { ...SNAP_SPRING, velocity: velocity.x })
      animate(y, 0, { ...SNAP_SPRING, velocity: velocity.y })
    }
  }

  return (
    <motion.article
      className="absolute inset-0 touch-none select-none will-change-transform"
      style={{
        x: isTop ? x : 0,
        y: isTop ? y : stackY,
        rotate: isTop ? rotate : 0,
        scale: stackScale,
        opacity: stackOpacity,
        zIndex: 10 - depth,
        transformOrigin: '50% 100%',
      }}
      drag={isTop}
      dragMomentum={false}
      onPointerDown={() => {
        dragged.current = false
      }}
      onDragStart={() => {
        dragged.current = true
      }}
      onDragEnd={handleDragEnd}
      whileDrag={{ cursor: 'grabbing' }}
      aria-hidden={!isTop}
      aria-label={isTop ? `${job.title} at ${job.company}` : undefined}
    >
      <div
        className={`relative flex h-full flex-col overflow-hidden rounded-[28px] bg-white shadow-card ring-1 ring-slate-900/5 ${
          isTop ? 'cursor-grab' : ''
        }`}
      >
        {/* Directional tints */}
        <motion.div
          className="pointer-events-none absolute inset-0 bg-gradient-to-br from-emerald-400 to-transparent"
          style={{ opacity: matchTint }}
        />
        <motion.div
          className="pointer-events-none absolute inset-0 bg-gradient-to-bl from-slate-400 to-transparent"
          style={{ opacity: passTint }}
        />

        {/* Swipe stamps */}
        <motion.div
          className="pointer-events-none absolute top-8 left-6 z-10 -rotate-[16deg] rounded-xl border-[5px] border-emerald-500 bg-white/70 px-3 py-0.5 text-4xl font-black tracking-wider text-emerald-500 backdrop-blur-sm"
          style={{ opacity: matchOpacity }}
        >
          APPLY
        </motion.div>
        <motion.div
          className="pointer-events-none absolute top-8 right-6 z-10 rotate-[16deg] rounded-xl border-[5px] border-slate-400 bg-white/70 px-3 py-0.5 text-4xl font-black tracking-wider text-slate-400 backdrop-blur-sm"
          style={{ opacity: passOpacity }}
        >
          PASS
        </motion.div>
        <motion.div
          className="pointer-events-none absolute bottom-28 left-1/2 z-10 -translate-x-1/2 -rotate-[8deg] rounded-xl border-[5px] border-sky-400 bg-white/70 px-3 py-0.5 text-4xl font-black tracking-wider text-sky-500 backdrop-blur-sm"
          style={{ opacity: saveOpacity }}
        >
          SAVE
        </motion.div>

        {/* Top: company + match */}
        {/* Cover band flexes to absorb spare height on tall screens */}
        <div
          className="relative min-h-[76px] flex-1 basis-0 max-h-[190px] shrink-0"
          style={{
            background: `radial-gradient(circle at 85% 0%, ${job.logoColor}33 0%, transparent 60%), linear-gradient(160deg, #ecfdf5 0%, #f8fafc 100%)`,
          }}
        >
          <div
            className="absolute inset-0 opacity-[0.35]"
            style={{
              backgroundImage: 'radial-gradient(rgb(16 185 129 / 0.35) 1px, transparent 1px)',
              backgroundSize: '14px 14px',
              maskImage: 'linear-gradient(to bottom, black, transparent)',
            }}
          />
          <span className="bg-brand-gradient absolute top-4 right-4 inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-bold text-white shadow-glow">
            <Sparkles className="size-3.5" />
            {job.matchScore}% Resume Match
          </span>
          <div className="absolute bottom-0 left-5 translate-y-1/2 rounded-[18px] ring-4 ring-white">
            <CompanyLogo name={job.company} color={job.logoColor} />
          </div>
        </div>

        {/* Company */}
        <div className="relative flex items-end gap-2 pt-2 pr-5 pl-[84px]">
          <div className="min-w-0">
            <p className="truncate leading-tight font-medium text-slate-700">{job.company}</p>
            <p className="text-xs text-muted">
              {job.postedAgo} · {job.employmentType}
            </p>
          </div>
        </div>

        {/* Middle: title, salary, location, skills */}
        <div className="relative shrink overflow-hidden px-5 pt-4 pb-4">
          <h2 className="text-[26px] leading-[1.15] font-extrabold tracking-tight text-slate-900">{job.title}</h2>

          <div className="mt-4 space-y-2 text-[15px]">
            <p className="flex items-center gap-2 font-semibold text-slate-800">
              <Banknote className="size-[18px] text-brand" />
              {job.salary}
            </p>
            <p className="flex flex-wrap items-center gap-2 text-muted">
              <MapPin className="size-[18px] text-slate-400" />
              {job.location}
              <span className={`rounded-full px-2 py-0.5 text-xs font-semibold ring-1 ${workModeStyles[job.workMode]}`}>
                {job.workMode}
              </span>
            </p>
          </div>

          <p className="mt-5 mb-2 flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-muted uppercase">
            <Briefcase className="size-3.5" />
            Matches your resume
          </p>
          <ul className="flex flex-wrap gap-2">
            {job.skills.slice(0, 4).map((skill) => (
              <li
                key={skill}
                className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1.5 text-[13px] font-semibold text-emerald-700 ring-1 ring-emerald-200/70"
              >
                <Check className="size-3.5" strokeWidth={3} />
                {skill}
              </li>
            ))}
          </ul>
        </div>

        {/* Bottom: summary + expand */}
        <button
          type="button"
          tabIndex={isTop ? 0 : -1}
          onClick={() => {
            if (!dragged.current) onOpenDetails()
          }}
          className="group relative mx-3 mt-auto mb-3 shrink-0 rounded-2xl bg-slate-50 px-4 pt-3 pb-2 text-left ring-1 ring-slate-100 transition hover:bg-slate-100/80"
          aria-label="View full job description"
        >
          <p className="line-clamp-2 text-sm leading-relaxed text-slate-600">{job.summary}</p>
          <span className="mt-1 flex items-center justify-center gap-1 text-xs font-semibold text-muted group-hover:text-brand-dark">
            <ChevronUp className="size-4 transition group-hover:-translate-y-0.5" />
            Full description
          </span>
        </button>
      </div>
    </motion.article>
  )
}
