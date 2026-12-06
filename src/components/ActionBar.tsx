import { Heart, RotateCcw, Star, X } from 'lucide-react'
import { motion } from 'framer-motion'
import type { ReactNode } from 'react'

interface ActionBarProps {
  onRewind: () => void
  onPass: () => void
  onSave: () => void
  onMatch: () => void
  canRewind: boolean
  disabled: boolean
}

interface RoundButtonProps {
  label: string
  onClick: () => void
  disabled?: boolean
  className: string
  children: ReactNode
}

function RoundButton({ label, onClick, disabled, className, children }: RoundButtonProps) {
  return (
    <motion.button
      type="button"
      aria-label={label}
      title={label}
      onClick={onClick}
      disabled={disabled}
      whileHover={disabled ? undefined : { scale: 1.08 }}
      whileTap={disabled ? undefined : { scale: 0.88 }}
      transition={{ type: 'spring', stiffness: 500, damping: 18 }}
      className={`grid place-items-center rounded-full bg-white shadow-float transition-colors disabled:cursor-not-allowed disabled:opacity-40 ${className}`}
    >
      {children}
    </motion.button>
  )
}

export function ActionBar({ onRewind, onPass, onSave, onMatch, canRewind, disabled }: ActionBarProps) {
  return (
    <div className="flex items-center justify-center gap-4 sm:gap-5">
      <RoundButton
        label="Rewind (Backspace)"
        onClick={onRewind}
        disabled={!canRewind}
        className="size-12 border-2 border-amber-300 text-amber-500 hover:bg-amber-50"
      >
        <RotateCcw className="size-5" strokeWidth={2.75} />
      </RoundButton>
      <RoundButton
        label="Pass (←)"
        onClick={onPass}
        disabled={disabled}
        className="size-16 border-2 border-slate-200 text-slate-400 hover:border-rose-200 hover:bg-rose-50/60 hover:text-rose-400"
      >
        <X className="size-8" strokeWidth={3} />
      </RoundButton>
      <RoundButton
        label="Save for later (↑)"
        onClick={onSave}
        disabled={disabled}
        className="size-12 border-2 border-sky-200 text-sky-500 hover:bg-sky-50"
      >
        <Star className="size-5" strokeWidth={2.75} />
      </RoundButton>
      <RoundButton
        label="Match & send link (→)"
        onClick={onMatch}
        disabled={disabled}
        className="bg-brand-gradient size-16 text-white shadow-glow"
      >
        <Heart className="size-8 fill-white" strokeWidth={2.5} />
      </RoundButton>
    </div>
  )
}
