import { Plus } from 'lucide-react'
import { Link } from 'react-router'
import { PageHeader } from '@/components/layout/page-header'
import { ButtonLink } from '@/components/ui/button'
import { type Column, DataTable } from '@/components/ui/data-table'
import { EmptyState, ErrorState, LoadingRows, Notice } from '@/components/ui/feedback'
import { Panel } from '@/components/ui/panel'
import { FilterSelect, SearchBox, Toolbar, ViewTabs } from '@/components/ui/toolbar'
import { useSettings } from '@/features/settings/api'
import { useListState } from '@/lib/hooks'
import * as labels from '@/lib/labels'
import { type ContentItem, type Template, useContent } from './api'
import { ContentStatus } from './content-status'

const DEFAULTS = { view: 'all', q: '', category: '' }

const VIEWS: Record<string, (version: Template) => boolean> = {
  published: (version) => version.is_published,
  review: (version) => version.review_status === 'pending_review',
  drafts: (version) => version.review_status === 'draft' || version.review_status === 'changes_requested',
}

export default function ContentPage() {
  const { data: settings } = useSettings()
  const { data = [], error, isLoadingError, isPending, refetch } = useContent()
  const { values, set } = useListState(DEFAULTS)

  const versions = (item: ContentItem) => Object.values(item.versions)
  const search = values.q.trim().toLowerCase()
  const inFilters = data.filter((item) => (!values.category || item.category === values.category)
    && (!search || versions(item).some((version) => `${version.title} ${version.body}`.toLowerCase().includes(search))))
  const inView = (view: string) => inFilters.filter((item) => !VIEWS[view] || versions(item).some(VIEWS[view]))
  const rows = inView(values.view)

  const columns: Column<ContentItem>[] = [
    {
      header: 'Message',
      cell: (item) => (
        <>
          <Link to={`/content/${item.key}`} className="link">{item.versions.en?.title ?? item.title}</Link>
          <span className="mt-0.5 line-clamp-1 max-w-xl text-[0.9375rem] text-muted">{(item.versions.en ?? item.versions.sw)?.body}</span>
        </>
      ),
    },
    { header: 'Category', from: 'lg', cell: (item) => labels.contentCategory[item.category] },
    { header: 'English', cell: (item) => <ContentStatus version={item.versions.en} /> },
    { header: 'Kiswahili', cell: (item) => <ContentStatus version={item.versions.sw} /> },
  ]

  return (
    <>
      <PageHeader
        title="Health content" description="Texts that mothers can receive by SMS. Only approved and published texts are sent."
        actions={<ButtonLink to="/content/new" variant="primary" icon={Plus}>New message</ButtonLink>}
      />
      {settings?.demo_mode && data.some((item) => versions(item).some((version) => version.review_status === 'demo_approved')) && (
        <div className="mb-5">
          <Notice tone="warn" title="Demonstration content">Texts marked &ldquo;Demonstration only&rdquo; have not been reviewed by a clinician. The simulator and the sandbox can use them. They are never sent through the live SMS service.</Notice>
        </div>
      )}
      <Panel padded={false}>
        <ViewTabs
          label="Which content" value={values.view} onChange={(view) => set({ view })}
          choices={[
            { value: 'all', label: 'All' }, { value: 'published', label: 'Published' },
            { value: 'review', label: 'Waiting for review', count: inView('review').length }, { value: 'drafts', label: 'Drafts' },
          ]}
        />
        <Toolbar onReset={values.q || values.category ? () => set({ q: '', category: '' }) : undefined}>
          <SearchBox label="Search content" placeholder="Word in the title or text" value={values.q} onChange={(q) => set({ q })} />
          <FilterSelect label="Category" value={values.category} onChange={(category) => set({ category })} choices={[{ value: '', label: 'All' }, ...labels.options(labels.contentCategory)]} />
        </Toolbar>
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
          : isPending ? <LoadingRows />
          : rows.length === 0 ? <EmptyState title="Nothing here">{data.length ? 'No content matches this view and these filters.' : 'Write the first message and submit it for review.'}</EmptyState>
          : (
            <DataTable
              caption="Health content" rows={rows} rowKey={(item) => item.key} columns={columns}
              compact={(item) => (
                <Link to={`/content/${item.key}`} className="block">
                  <span className="block font-semibold text-accent">{item.versions.en?.title ?? item.title}</span>
                  <span className="block text-[0.9375rem] text-muted">{labels.contentCategory[item.category]}</span>
                  <span className="mt-1 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5 text-[0.9375rem]">
                    <span>English</span><ContentStatus version={item.versions.en} oneLine />
                    <span>Kiswahili</span><ContentStatus version={item.versions.sw} oneLine />
                  </span>
                </Link>
              )}
            />
          )}
      </Panel>
    </>
  )
}
