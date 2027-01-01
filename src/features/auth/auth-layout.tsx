import type { ReactNode } from 'react'
import { useDocumentTitle } from '@/lib/hooks'
import { Wordmark } from '@/components/layout/wordmark'

/** The page around the sign-in forms. */
export function AuthLayout({ title, intro, children }: { title: string; intro?: ReactNode; children: ReactNode }) {
  useDocumentTitle(title)
  return (
    <div className="grid min-h-dvh lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
      <main className="flex flex-col px-5 py-8 sm:px-10">
        <Wordmark />
        <div className="mx-auto my-auto w-full max-w-sm py-10">
          <h1 className="text-2xl">{title}</h1>
          {intro && <div className="mt-2 text-muted">{intro}</div>}
          <div className="mt-6">{children}</div>
        </div>
        <p className="text-[0.875rem] text-muted">Academic prototype. Not approved for the care of real patients.</p>
      </main>
      <aside className="hidden border-l border-line bg-sunken lg:flex lg:items-center lg:justify-center" aria-hidden>
        <SmsExample />
      </aside>
    </div>
  )
}

/** What the system is about, shown with the real wording of its messages. */
function SmsExample() {
  return (
    <div className="w-full max-w-sm px-6">
      <p className="mb-5 text-2xl leading-snug font-semibold text-ink">Visit reminders and health information that reach every phone.</p>
      <div className="space-y-3 text-[0.9375rem]">
        <p className="mr-10 rounded-lg rounded-bl-none border border-line bg-white px-4 py-3 text-ink">
          Kikumbusho cha AfyaTech: una miadi Jumatano 6 Januari 2027, saa 3:00 asubuhi (9:00 AM). Jibu 1 kwa maelezo au ACHA kusitisha.
        </p>
        <p className="ml-auto w-fit rounded-lg rounded-br-none bg-accent px-4 py-2 font-semibold text-white">1</p>
        <p className="mr-10 rounded-lg rounded-bl-none border border-line bg-white px-4 py-3 text-ink">
          Miadi yako ijayo ni Jumatano 6 Januari 2027, saa 3:00 asubuhi (9:00 AM).
        </p>
      </div>
    </div>
  )
}
