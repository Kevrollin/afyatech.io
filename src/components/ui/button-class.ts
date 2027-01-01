export type ButtonVariant = 'primary' | 'secondary' | 'quiet' | 'danger'
export type ButtonSize = 'md' | 'sm'

const VARIANTS: Record<ButtonVariant, string> = {
  primary: 'bg-accent text-white border-accent hover:bg-accent-deep hover:border-accent-deep',
  secondary: 'bg-white text-ink border-edge hover:bg-sunken',
  quiet: 'bg-transparent text-accent border-transparent hover:bg-accent-soft',
  danger: 'bg-white text-bad border-bad/50 hover:bg-bad-soft',
}
const SIZES: Record<ButtonSize, string> = {
  md: 'min-h-10.5 px-4 py-2',
  sm: 'min-h-9 px-3 py-1.5 text-[0.9375rem]',
}

export const buttonClass = (variant: ButtonVariant = 'secondary', size: ButtonSize = 'md', extra = '') =>
  `inline-flex items-center justify-center gap-2 rounded-md border font-semibold leading-tight whitespace-nowrap transition-colors disabled:opacity-55 ${VARIANTS[variant]} ${SIZES[size]} ${extra}`
