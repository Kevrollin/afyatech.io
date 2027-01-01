import { LoaderCircle, type LucideIcon } from 'lucide-react'
import type { ButtonHTMLAttributes, ReactNode } from 'react'
import { Link, type LinkProps } from 'react-router'
import { buttonClass, type ButtonSize, type ButtonVariant } from './button-class'

interface Look {
  variant?: ButtonVariant
  size?: ButtonSize
  icon?: LucideIcon
  children: ReactNode
}

export function Button({ variant, size, icon: Icon, children, busy, className, disabled, type = 'button', ...rest }:
  Look & { busy?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button type={type} className={buttonClass(variant, size, className)} disabled={disabled || busy} aria-busy={busy || undefined} {...rest}>
      {busy ? <LoaderCircle className="size-4 animate-spin" aria-hidden /> : Icon && <Icon className="size-4 shrink-0" aria-hidden />}
      {children}
    </button>
  )
}

export function ButtonLink({ variant, size, icon: Icon, children, className, ...rest }: Look & LinkProps) {
  return (
    <Link className={buttonClass(variant, size, className)} {...rest}>
      {Icon && <Icon className="size-4 shrink-0" aria-hidden />}
      {children}
    </Link>
  )
}

/** A button that is only an icon. The label is read out by screen readers and shown as a tooltip. */
export function IconButton({ icon: Icon, label, className, ...rest }: { icon: LucideIcon; label: string } & ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      type="button" title={label} aria-label={label}
      className={`grid size-10 shrink-0 place-items-center rounded-md text-muted hover:bg-sunken hover:text-ink ${className ?? ''}`} {...rest}
    >
      <Icon className="size-5" aria-hidden />
    </button>
  )
}
