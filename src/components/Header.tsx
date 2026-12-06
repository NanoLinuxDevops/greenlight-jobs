import { ArrowLeft, FileUser, Send } from 'lucide-react'
import { Logo } from './Logo'

interface HeaderProps {
  title?: string
  onBack?: () => void
  onProfile?: () => void
  onMatches?: () => void
  badgeCount?: number
}

const iconButton =
  'relative grid size-11 place-items-center rounded-full text-slate-500 transition hover:bg-slate-100 hover:text-slate-800 active:scale-95'

export function Header({ title, onBack, onProfile, onMatches, badgeCount = 0 }: HeaderProps) {
  return (
    <header className="relative z-20 flex h-16 shrink-0 items-center justify-between px-3">
      {onBack ? (
        <button type="button" onClick={onBack} className={iconButton} aria-label="Back to swiping">
          <ArrowLeft className="size-6" />
        </button>
      ) : (
        <button type="button" onClick={onProfile} className={iconButton} aria-label="Profile and resume">
          <FileUser className="size-6" />
        </button>
      )}

      {title ? <h1 className="text-lg font-bold text-slate-900">{title}</h1> : <Logo />}

      {onMatches ? (
        <button
          type="button"
          onClick={onMatches}
          className={iconButton}
          aria-label={`Matches and sent links${badgeCount ? `, ${badgeCount} new` : ''}`}
        >
          <Send className="size-6" />
          {badgeCount > 0 && (
            <span className="bg-brand-gradient absolute top-1 right-0.5 grid h-5 min-w-5 place-items-center rounded-full px-1 text-[11px] font-bold text-white ring-2 ring-canvas">
              {badgeCount > 9 ? '9+' : badgeCount}
            </span>
          )}
        </button>
      ) : (
        <span className="size-11" />
      )}
    </header>
  )
}
