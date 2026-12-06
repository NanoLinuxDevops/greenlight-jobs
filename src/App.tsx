import { AnimatePresence, motion } from 'framer-motion'
import { useCallback, useMemo, useState } from 'react'
import { Header } from './components/Header'
import { MatchesView } from './components/MatchesView'
import { MatchToast } from './components/MatchToast'
import { Onboarding } from './components/Onboarding'
import { ProfileView } from './components/ProfileView'
import { SwipeDeck } from './components/SwipeDeck'
import { JOBS } from './data/jobs'
import { sendApplicationLink } from './lib/email'
import { useBackHandler } from './lib/native'
import { usePersistentState } from './lib/storage'
import type { Job, MatchedJob, Profile, SavedJob, SwipeDirection } from './types'

type View = 'deck' | 'matches' | 'profile'

interface HistoryEntry {
  job: Job
  direction: SwipeDirection
}

export default function App() {
  const [profile, setProfile] = usePersistentState<Profile | null>('profile', null)
  const [matches, setMatches] = usePersistentState<MatchedJob[]>('matches', [])
  const [saved, setSaved] = usePersistentState<SavedJob[]>('saved', [])
  const [passedIds, setPassedIds] = usePersistentState<string[]>('passed', [])
  const [unseenMatches, setUnseenMatches] = usePersistentState('unseen', 0)

  const [replacingResume, setReplacingResume] = useState(false)
  const [view, setView] = useState<View>('deck')
  const [history, setHistory] = useState<HistoryEntry[]>([])
  const [rewindStack, setRewindStack] = useState<string[]>([])
  const [rewound, setRewound] = useState<{ jobId: string; direction: SwipeDirection } | null>(null)
  const [toastJob, setToastJob] = useState<Job | null>(null)

  const queue = useMemo(() => {
    const excluded = new Set([...matches.map((m) => m.job.id), ...saved.map((s) => s.job.id), ...passedIds])
    const remaining = JOBS.filter((job) => !excluded.has(job.id))
    // Rewound cards return to the top of the deck, most recently rewound first.
    const rewindRank = (job: Job) => {
      const i = rewindStack.lastIndexOf(job.id)
      return i === -1 ? Infinity : rewindStack.length - i
    }
    return remaining.sort((a, b) => {
      const ra = rewindRank(a)
      const rb = rewindRank(b)
      if (ra !== rb) return ra - rb
      return b.matchScore - a.matchScore
    })
  }, [matches, saved, passedIds, rewindStack])

  const createMatch = useCallback(
    (job: Job) => {
      if (!profile) return
      setMatches((prev) => [
        { job, matchedAt: new Date().toISOString(), emailStatus: 'sending' },
        ...prev.filter((m) => m.job.id !== job.id),
      ])
      setUnseenMatches((n) => n + 1)
      setToastJob(job)
      void sendApplicationLink(job, profile.email).then(() => {
        setMatches((prev) => prev.map((m) => (m.job.id === job.id ? { ...m, emailStatus: 'sent' } : m)))
      })
    },
    [profile, setMatches, setUnseenMatches],
  )

  const handleSwipe = useCallback(
    (job: Job, direction: SwipeDirection) => {
      setHistory((prev) => [...prev, { job, direction }])
      setRewindStack((prev) => prev.filter((id) => id !== job.id))
      setRewound(null)

      if (direction === 'right') createMatch(job)
      else if (direction === 'up') setSaved((prev) => [{ job, savedAt: new Date().toISOString() }, ...prev])
      else setPassedIds((prev) => [...prev, job.id])
    },
    [createMatch, setSaved, setPassedIds],
  )

  const handleRewind = useCallback(() => {
    const last = history.at(-1)
    if (!last) return
    const { job, direction } = last
    setHistory((prev) => prev.slice(0, -1))

    if (direction === 'right') {
      setMatches((prev) => prev.filter((m) => m.job.id !== job.id))
      setUnseenMatches((n) => Math.max(n - 1, 0))
      setToastJob((current) => (current?.id === job.id ? null : current))
    } else if (direction === 'up') {
      setSaved((prev) => prev.filter((s) => s.job.id !== job.id))
    } else {
      setPassedIds((prev) => prev.filter((id) => id !== job.id))
    }

    setRewindStack((prev) => [...prev, job.id])
    setRewound({ jobId: job.id, direction })
  }, [history, setMatches, setUnseenMatches, setSaved, setPassedIds])

  const handleResetDeck = useCallback(() => {
    setPassedIds([])
    setHistory((prev) => prev.filter((entry) => entry.direction !== 'left'))
    setView('deck')
  }, [setPassedIds])

  // Jobs acted on from the Saved list can no longer be rewound from the deck.
  const forgetHistory = (job: Job) => setHistory((prev) => prev.filter((entry) => entry.job.id !== job.id))

  const handleMatchSaved = (job: Job) => {
    forgetHistory(job)
    setSaved((prev) => prev.filter((s) => s.job.id !== job.id))
    createMatch(job)
  }

  const handleRemoveSaved = (job: Job) => {
    forgetHistory(job)
    setSaved((prev) => prev.filter((s) => s.job.id !== job.id))
    setPassedIds((prev) => [...prev, job.id])
  }

  const dismissToast = useCallback(() => setToastJob(null), [])

  const openMatches = () => {
    setUnseenMatches(0)
    setView('matches')
  }

  const showOnboarding = !profile || replacingResume

  useBackHandler(!showOnboarding && view !== 'deck', () => setView('deck'))
  useBackHandler(!!profile && replacingResume, () => setReplacingResume(false))

  return (
    <div className="min-h-full bg-canvas sm:grid sm:place-items-center sm:bg-[radial-gradient(ellipse_at_top,#d1fae5_0%,#f8fafc_55%)] sm:py-6">
      <main className="relative mx-auto flex h-dvh w-full max-w-[440px] flex-col overflow-hidden bg-canvas sm:h-[min(880px,calc(100dvh-3rem))] sm:rounded-[44px] sm:shadow-[0_30px_80px_-20px_rgb(15_23_42/0.35)] sm:ring-8 sm:ring-white">
        {showOnboarding ? (
          <div className="min-h-0 flex-1 overflow-y-auto">
            <Onboarding
              initialEmail={profile?.email}
              onComplete={({ email, file }) => {
                setProfile({
                  email,
                  resumeName: file.name,
                  resumeSize: file.size,
                  uploadedAt: new Date().toISOString(),
                })
                setReplacingResume(false)
                setView('deck')
              }}
            />
          </div>
        ) : (
          <>
            {view === 'deck' && (
              <Header onProfile={() => setView('profile')} onMatches={openMatches} badgeCount={unseenMatches} />
            )}
            {view === 'matches' && <Header title="Your Matches" onBack={() => setView('deck')} />}
            {view === 'profile' && <Header title="Profile" onBack={() => setView('deck')} />}

            <AnimatePresence mode="wait" initial={false}>
              <motion.div
                key={view}
                className="flex min-h-0 flex-1 flex-col"
                initial={{ opacity: 0, x: view === 'matches' ? 24 : view === 'profile' ? -24 : 0 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0 }}
                transition={{ duration: 0.18 }}
              >
                {view === 'deck' && (
                  <SwipeDeck
                    queue={queue}
                    rewound={rewound}
                    canRewind={history.length > 0}
                    onSwipe={handleSwipe}
                    onRewind={handleRewind}
                    onReset={handleResetDeck}
                  />
                )}
                {view === 'matches' && (
                  <MatchesView
                    matches={matches}
                    saved={saved}
                    email={profile.email}
                    onMatchSaved={handleMatchSaved}
                    onRemoveSaved={handleRemoveSaved}
                  />
                )}
                {view === 'profile' && (
                  <ProfileView
                    profile={profile}
                    stats={{ matched: matches.length, saved: saved.length, passed: passedIds.length }}
                    onReplaceResume={() => setReplacingResume(true)}
                    onResetDeck={handleResetDeck}
                  />
                )}
              </motion.div>
            </AnimatePresence>

            <MatchToast job={toastJob} email={profile.email} onDismiss={dismissToast} />
          </>
        )}
      </main>
    </div>
  )
}
