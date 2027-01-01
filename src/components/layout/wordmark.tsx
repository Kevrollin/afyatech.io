export function Wordmark() {
  return (
    <span className="inline-flex items-center gap-2.5 text-[1.1875rem] font-semibold tracking-tight text-ink">
      <svg viewBox="0 0 32 32" className="size-7" aria-hidden>
        <rect width="32" height="32" rx="6" fill="var(--color-accent)" />
        <path d="M8 9.5h16v10.5h-8.2L11 24v-4H8z" fill="none" stroke="#fff" strokeWidth="2.2" strokeLinejoin="round" />
        <path d="M16 12v5.5M13.25 14.75h5.5" stroke="#fff" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
      AfyaTech
    </span>
  )
}
