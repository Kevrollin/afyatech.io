import { Component, type ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { Notice } from '@/components/ui/feedback'
import { AppError } from '@/lib/errors'

interface Props {
  children: ReactNode
  /** Address of the page inside. The message goes away when another page is opened. */
  path?: string
}
interface State {
  failed: boolean
  /** Set when the reason is known and was written for the user. */
  reason?: string
}

/** The last safety net: an unexpected error shows a message instead of an empty page. */
export class ErrorBoundary extends Component<Props, State> {
  override state: State = { failed: false }

  static getDerivedStateFromError(error: unknown): State {
    return { failed: true, reason: error instanceof AppError ? error.message : undefined }
  }

  override componentDidCatch(error: unknown) {
    console.error(error)
  }

  override componentDidUpdate(before: Props, { failed }: State) {
    if (failed && this.state.failed && before.path !== this.props.path) this.setState({ failed: false })
  }

  override render() {
    const { failed, reason } = this.state
    if (!failed) return this.props.children
    return (
      <div className="mx-auto max-w-lg p-8">
        <Notice
          tone="bad" title={reason ? 'This page could not be loaded' : 'This page stopped working'}
          action={<Button onClick={() => window.location.reload()}>Reload the page</Button>}
        >
          {reason ?? 'Your saved records are safe. Reload the page to continue.'}
        </Notice>
      </div>
    )
  }
}
