interface CompanyLogoProps {
  name: string
  color: string
  size?: 'sm' | 'md'
}

export function CompanyLogo({ name, color, size = 'md' }: CompanyLogoProps) {
  const initials = name
    .split(/\s+/)
    .slice(0, 2)
    .map((word) => word[0])
    .join('')
    .toUpperCase()

  const sizeClass = size === 'md' ? 'size-12 text-base rounded-2xl' : 'size-11 text-sm rounded-xl'

  return (
    <div
      className={`${sizeClass} grid shrink-0 place-items-center font-extrabold text-white shadow-sm`}
      style={{ background: `linear-gradient(135deg, ${color}, ${color}cc)` }}
      aria-hidden="true"
    >
      {initials}
    </div>
  )
}
