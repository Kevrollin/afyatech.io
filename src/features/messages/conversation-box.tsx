import { type ReactNode, useEffect, useRef } from 'react'
import type { ConversationMessage } from './api'
import { Conversation } from './conversation'

/** A conversation in a box that scrolls by itself and always shows the latest message. */
export function ConversationBox({ messages, label, className = '', children }: {
  messages: ConversationMessage[]
  label: string
  className?: string
  /** Shown after the last message, for example a message that is on its way. */
  children?: ReactNode
}) {
  const box = useRef<HTMLDivElement>(null)
  const latest = messages.at(-1)?.id
  const pending = Boolean(children)
  useEffect(() => {
    box.current?.scrollTo({ top: box.current.scrollHeight })
  }, [latest, pending])
  return (
    // The box scrolls, so it has to be reachable with the keyboard. "relative" keeps the hidden labels
    // for screen readers inside it, where they would otherwise stretch the page.
    <div ref={box} role="region" aria-label={label} tabIndex={0} className={`relative overflow-y-auto bg-sunken px-4 py-4 ${className}`}>
      <Conversation messages={messages} />
      {children}
    </div>
  )
}
