import { useId } from 'react'

export function LogoMark({ className = 'size-8' }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" className={className} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" y1="1" x2="1" y2="0">
          <stop stopColor="#059669" />
          <stop offset="1" stopColor="#34D399" />
        </linearGradient>
      </defs>
      <path
        d="M16 1.5c1.8 5.6 10 9.3 10 18.2a10 10 0 0 1-20 0c0-4.3 2.1-7.2 4.4-8.9.3 2.8 1.7 4.6 3.7 5.2C13 10.4 14.4 5.8 16 1.5z"
        fill={`url(#${id})`}
      />
      <path
        d="M16 28.5V17.5m0 4.5 3.2-3.2M16 24.5l-3-3"
        stroke="#fff"
        strokeWidth="1.8"
        strokeLinecap="round"
        fill="none"
        opacity=".9"
      />
    </svg>
  )
}

export function Logo() {
  return (
    <div className="flex items-center gap-1.5">
      <LogoMark className="size-7" />
      <span className="text-brand-gradient text-xl font-extrabold tracking-tight">greenlight</span>
    </div>
  )
}
