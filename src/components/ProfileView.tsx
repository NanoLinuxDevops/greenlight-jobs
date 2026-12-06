import { FileText, Heart, Mail, RefreshCw, Star, Upload, X } from 'lucide-react'
import { formatDate, formatFileSize } from '../lib/format'
import type { Profile } from '../types'

interface ProfileViewProps {
  profile: Profile
  stats: { matched: number; saved: number; passed: number }
  onReplaceResume: () => void
  onResetDeck: () => void
}

export function ProfileView({ profile, stats, onReplaceResume, onResetDeck }: ProfileViewProps) {
  const statItems = [
    { label: 'Matched', value: stats.matched, icon: Heart, className: 'text-brand bg-emerald-50' },
    { label: 'Saved', value: stats.saved, icon: Star, className: 'text-sky-500 bg-sky-50' },
    { label: 'Passed', value: stats.passed, icon: X, className: 'text-slate-400 bg-slate-100' },
  ]

  return (
    <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-8">
      <section className="rounded-3xl bg-white p-5 shadow-card ring-1 ring-slate-900/5">
        <h2 className="text-xs font-bold tracking-wider text-muted uppercase">Your resume</h2>
        <div className="mt-3 flex items-center gap-3">
          <div className="bg-brand-gradient grid size-12 shrink-0 place-items-center rounded-2xl text-white">
            <FileText className="size-6" />
          </div>
          <div className="min-w-0">
            <p className="truncate font-semibold">{profile.resumeName}</p>
            <p className="text-xs text-muted">
              {formatFileSize(profile.resumeSize)} · Uploaded {formatDate(profile.uploadedAt)}
            </p>
          </div>
        </div>
        <div className="mt-4 flex items-center gap-2 rounded-2xl bg-slate-50 px-3 py-2.5 text-sm">
          <Mail className="size-4 text-slate-400" />
          <span className="truncate text-slate-700">{profile.email}</span>
        </div>
        <button
          type="button"
          onClick={onReplaceResume}
          className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-emerald-300 py-3 text-sm font-bold text-brand-dark transition hover:bg-emerald-50"
        >
          <Upload className="size-4" />
          Upload a new resume
        </button>
      </section>

      <section className="mt-4 grid grid-cols-3 gap-3">
        {statItems.map(({ label, value, icon: Icon, className }) => (
          <div key={label} className="rounded-3xl bg-white p-4 text-center shadow-card ring-1 ring-slate-900/5">
            <span className={`mx-auto grid size-9 place-items-center rounded-full ${className}`}>
              <Icon className="size-4" strokeWidth={2.75} />
            </span>
            <p className="mt-2 text-2xl font-extrabold tabular-nums">{value}</p>
            <p className="text-xs font-medium text-muted">{label}</p>
          </div>
        ))}
      </section>

      <button
        type="button"
        onClick={onResetDeck}
        className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3 text-sm font-bold text-slate-600 shadow-card ring-1 ring-slate-900/5 transition hover:text-slate-900"
      >
        <RefreshCw className="size-4" />
        Bring back passed jobs
      </button>
    </div>
  )
}
