import { animate, AnimatePresence, motion, useMotionValue, useTransform } from 'framer-motion'
import { ArrowRight, CheckCircle2, FileText, Mail, UploadCloud, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type DragEvent, type FormEvent } from 'react'
import { formatFileSize, isValidEmail } from '../lib/format'
import { LogoMark } from './Logo'

const ACCEPTED_EXTENSIONS = ['.pdf', '.docx']
const MAX_FILE_BYTES = 10 * 1024 * 1024

const MATCHING_STEPS = [
  'Reading your resume…',
  'Extracting skills & experience…',
  'Matching your resume to open roles…',
  'Ranking your best fits…',
]

interface OnboardingProps {
  initialEmail?: string
  onComplete: (data: { email: string; file: File }) => void
}

function validateFile(file: File) {
  const name = file.name.toLowerCase()
  if (!ACCEPTED_EXTENSIONS.some((ext) => name.endsWith(ext))) return 'Please upload a PDF or DOCX file.'
  if (file.size > MAX_FILE_BYTES) return 'That file is over 10 MB. Try a smaller export.'
  return null
}

export function Onboarding({ initialEmail = '', onComplete }: OnboardingProps) {
  const [file, setFile] = useState<File | null>(null)
  const [fileError, setFileError] = useState<string | null>(null)
  const [email, setEmail] = useState(initialEmail)
  const [emailTouched, setEmailTouched] = useState(false)
  const [isDragging, setIsDragging] = useState(false)
  const [matching, setMatching] = useState(false)
  const inputRef = useRef<HTMLInputElement>(null)
  const emailId = useId()
  const helperId = useId()

  const emailValid = isValidEmail(email)
  const canSubmit = !!file && emailValid && !matching

  const pickFile = (candidate: File | undefined) => {
    if (!candidate) return
    const error = validateFile(candidate)
    setFileError(error)
    setFile(error ? null : candidate)
  }

  const onDrop = (e: DragEvent) => {
    e.preventDefault()
    setIsDragging(false)
    pickFile(e.dataTransfer.files[0])
  }

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    setEmailTouched(true)
    if (canSubmit) setMatching(true)
  }

  return (
    <div className="flex min-h-full flex-col px-6 pt-10 pb-8">
      <div className="flex flex-col items-center text-center">
        <motion.div
          initial={{ scale: 0.6, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: 'spring', stiffness: 260, damping: 16 }}
          className="grid size-16 place-items-center rounded-[22px] bg-white shadow-card"
        >
          <LogoMark className="size-10" />
        </motion.div>
        <h1 className="mt-5 text-[28px] leading-tight font-extrabold tracking-tight">
          Swipe right on your <span className="text-brand-gradient">next job</span>
        </h1>
        <p className="mt-2 max-w-72 text-[15px] text-muted">
          Upload your resume and we’ll stack up roles that actually fit you.
        </p>
      </div>

      <AnimatePresence mode="wait">
        {matching && file ? (
          <MatchingProgress key="matching" onDone={() => onComplete({ email: email.trim(), file })} />
        ) : (
          <motion.form
            key="form"
            onSubmit={onSubmit}
            noValidate
            className="mt-8 flex flex-1 flex-col"
            exit={{ opacity: 0, y: -12 }}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".pdf,.docx,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
              className="hidden"
              onChange={(e) => pickFile(e.target.files?.[0])}
            />

            {file ? (
              <motion.div
                initial={{ opacity: 0, scale: 0.97 }}
                animate={{ opacity: 1, scale: 1 }}
                className="flex items-center gap-3 rounded-3xl border-2 border-emerald-400 bg-emerald-50/60 p-4"
              >
                <div className="bg-brand-gradient grid size-12 shrink-0 place-items-center rounded-2xl text-white">
                  <FileText className="size-6" />
                </div>
                <div className="min-w-0 flex-1">
                  <p className="truncate font-semibold">{file.name}</p>
                  <p className="flex items-center gap-1 text-xs font-medium text-emerald-700">
                    <CheckCircle2 className="size-3.5" />
                    Ready · {formatFileSize(file.size)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setFile(null)
                    if (inputRef.current) inputRef.current.value = ''
                  }}
                  className="grid size-9 place-items-center rounded-full text-slate-400 hover:bg-white hover:text-slate-600"
                  aria-label="Remove resume"
                >
                  <X className="size-5" />
                </button>
              </motion.div>
            ) : (
              <button
                type="button"
                onClick={() => inputRef.current?.click()}
                onDragOver={(e) => {
                  e.preventDefault()
                  setIsDragging(true)
                }}
                onDragLeave={() => setIsDragging(false)}
                onDrop={onDrop}
                className={`group flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 text-center transition ${
                  isDragging
                    ? 'scale-[1.02] border-emerald-500 bg-emerald-50'
                    : 'border-emerald-300 bg-white hover:border-emerald-400 hover:bg-emerald-50/40'
                }`}
              >
                <motion.span
                  animate={isDragging ? { y: -6 } : { y: 0 }}
                  className="grid size-14 place-items-center rounded-2xl bg-emerald-50 text-brand ring-1 ring-emerald-100 transition group-hover:bg-emerald-100"
                >
                  <UploadCloud className="size-7" />
                </motion.span>
                <span className="mt-4 font-bold text-slate-800">
                  {isDragging ? 'Drop it here' : 'Upload your resume'}
                </span>
                <span className="mt-1 text-sm text-muted">Drag & drop or tap to browse · PDF or DOCX</span>
              </button>
            )}
            {fileError && (
              <p role="alert" className="mt-2 text-sm font-medium text-rose-500">
                {fileError}
              </p>
            )}

            <label htmlFor={emailId} className="mt-6 text-sm font-semibold text-slate-700">
              Email for application links
            </label>
            <div
              className={`mt-2 flex items-center gap-2 rounded-2xl border bg-white px-4 transition focus-within:border-emerald-400 focus-within:ring-4 focus-within:ring-emerald-100 ${
                emailTouched && !emailValid ? 'border-rose-300' : 'border-slate-200'
              }`}
            >
              <Mail className="size-5 text-slate-400" />
              <input
                id={emailId}
                type="email"
                inputMode="email"
                autoComplete="email"
                placeholder="you@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                onBlur={() => setEmailTouched(true)}
                aria-describedby={helperId}
                aria-invalid={emailTouched && !emailValid}
                className="h-13 min-w-0 flex-1 bg-transparent text-[15px] outline-none placeholder:text-slate-400"
              />
            </div>
            <p id={helperId} className={`mt-2 text-sm ${emailTouched && !emailValid ? 'text-rose-500' : 'text-muted'}`}>
              {emailTouched && !emailValid
                ? 'Enter a valid email address.'
                : 'We’ll send direct application links here whenever you swipe right.'}
            </p>

            <div className="flex-1" />

            <button
              type="submit"
              disabled={!canSubmit}
              className="bg-brand-gradient mt-8 flex h-14 items-center justify-center gap-2 rounded-2xl text-base font-bold text-white shadow-glow transition enabled:hover:brightness-105 enabled:active:scale-[0.98] disabled:opacity-40 disabled:shadow-none"
            >
              Find my matches
              <ArrowRight className="size-5" />
            </button>
          </motion.form>
        )}
      </AnimatePresence>
    </div>
  )
}

function MatchingProgress({ onDone }: { onDone: () => void }) {
  const progress = useMotionValue(0)
  const width = useTransform(progress, (v) => `${v}%`)
  const [percent, setPercent] = useState(0)
  const onDoneRef = useRef(onDone)

  useEffect(() => {
    onDoneRef.current = onDone
  }, [onDone])

  useEffect(() => {
    const unsub = progress.on('change', (v) => setPercent(Math.round(v)))
    const controls = animate(progress, 100, {
      duration: 3.2,
      ease: [0.4, 0, 0.2, 1],
      onComplete: () => setTimeout(() => onDoneRef.current(), 350),
    })
    return () => {
      unsub()
      controls.stop()
    }
  }, [progress])

  const stepIndex = Math.min(Math.floor(percent / (100 / MATCHING_STEPS.length)), MATCHING_STEPS.length - 1)

  return (
    <motion.div
      initial={{ opacity: 0, y: 12 }}
      animate={{ opacity: 1, y: 0 }}
      className="mt-14 flex flex-1 flex-col items-center"
      role="status"
      aria-live="polite"
    >
      <div className="relative grid size-24 place-items-center">
        <motion.span
          className="absolute inset-0 rounded-full bg-emerald-300/40"
          animate={{ scale: [1, 1.35], opacity: [0.6, 0] }}
          transition={{ duration: 1.4, repeat: Infinity, ease: 'easeOut' }}
        />
        <span className="bg-brand-gradient grid size-20 place-items-center rounded-full text-white shadow-glow">
          <FileText className="size-9" />
        </span>
      </div>

      <AnimatePresence mode="wait">
        <motion.p
          key={stepIndex}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          className="mt-8 font-bold text-slate-800"
        >
          {MATCHING_STEPS[stepIndex]}
        </motion.p>
      </AnimatePresence>

      <div
        className="mt-5 h-3 w-full overflow-hidden rounded-full bg-emerald-100"
        role="progressbar"
        aria-valuenow={percent}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-label="Matching progress"
      >
        <motion.div className="bg-brand-gradient relative h-full overflow-hidden rounded-full" style={{ width }}>
          <span className="animate-shimmer absolute inset-0 bg-gradient-to-r from-transparent via-white/50 to-transparent" />
        </motion.div>
      </div>
      <p className="mt-3 text-sm font-semibold text-brand-dark tabular-nums">{percent}%</p>
    </motion.div>
  )
}
