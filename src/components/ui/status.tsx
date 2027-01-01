import { FlaskConical } from 'lucide-react'
import type { Tone } from '@/lib/labels'

const DOTS: Record<Tone, string> = {
  neutral: 'bg-[#8a979e]', info: 'bg-accent', good: 'bg-good', warn: 'bg-[#c07f14]', bad: 'bg-bad',
}

/** A status in words, with a coloured dot in front. The words carry the meaning, never the colour alone. */
export function Status({ label, tone }: { label: string; tone: Tone }) {
  return (
    <span className="inline-flex items-center gap-2 whitespace-nowrap">
      <span className={`size-2 shrink-0 rounded-full ${DOTS[tone]}`} aria-hidden />
      {label}
    </span>
  )
}

/** Marks everything that was handled by the simulator, so that nobody mistakes it for a real SMS. */
export function SimulatedTag({ children = 'Simulated' }: { children?: string }) {
  return (
    <span className="inline-flex items-center gap-1 rounded-sm border border-dashed border-edge px-1.5 text-[0.8125rem] leading-5 font-medium whitespace-nowrap text-muted">
      <FlaskConical className="size-3.5" aria-hidden />
      {children}
    </span>
  )
}
