import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link } from 'react-router'
import { formatPhone } from '@shared/phone.ts'
import { PageHeader } from '@/components/layout/page-header'
import { Button } from '@/components/ui/button'
import { type Column, DataTable } from '@/components/ui/data-table'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState, ErrorState, LoadingRows } from '@/components/ui/feedback'
import { Details, Panel } from '@/components/ui/panel'
import { Status } from '@/components/ui/status'
import { useProfile } from '@/features/auth/session'
import { useStaff } from '@/features/settings/api'
import * as labels from '@/lib/labels'
import { type FacilityRow, useFacilities } from './api'
import { FacilityForm } from './facility-form'
import { FacilitySmsPreview } from './facility-sms-preview'

export default function FacilitiesPage() {
  const isAdmin = useProfile().role === 'admin'
  const { data, error, isLoadingError, isPending, refetch } = useFacilities()
  const [open, setOpen] = useState<{ facility?: FacilityRow; mode: 'view' | 'edit' } | null>(null)
  const missing = <span className="text-muted">Not recorded</span>

  const columns: Column<FacilityRow>[] = [
    { header: 'Name', cell: (row) => <button type="button" className="link text-left" onClick={() => setOpen({ facility: row, mode: 'view' })}>{row.name}</button> },
    { header: 'Location', cell: (row) => [row.location, row.county].filter(Boolean).join(', ') || missing },
    { header: 'Phone', cell: (row) => row.phone ? <span className="whitespace-nowrap tabular-nums">{formatPhone(row.phone)}</span> : missing },
    { header: 'Opening hours', from: 'lg', cell: (row) => row.opening_hours ?? missing },
    { header: 'Status', cell: (row) => <Status {...labels.recordStatus[row.status]} /> },
    ...(isAdmin ? [{ header: 'Actions', cell: (row: FacilityRow) => <Button size="sm" variant="quiet" className="-my-1.5 -ml-3" onClick={() => setOpen({ facility: row, mode: 'edit' })}>Edit</Button> }] : []),
  ]

  return (
    <>
      <PageHeader
        title="Facilities" description="These details are sent to mothers who choose option 4, facility information."
        actions={isAdmin && <Button variant="primary" icon={Plus} onClick={() => setOpen({ mode: 'edit' })}>Add facility</Button>}
      />
      <Panel padded={false}>
        {isLoadingError ? <div className="p-5"><ErrorState error={error} onRetry={() => void refetch()} /></div>
          : isPending ? <LoadingRows rows={3} />
          : data.length === 0 ? <EmptyState title="No facilities yet">Add the first one before you register staff and mothers.</EmptyState>
          : (
            <DataTable
              caption="Facilities" rows={data} rowKey={(row) => row.id} columns={columns}
              compact={(row) => (
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <button type="button" className="link text-left font-semibold" onClick={() => setOpen({ facility: row, mode: 'view' })}>{row.name}</button>
                    <p>{[row.location, row.county].filter(Boolean).join(', ')}</p>
                    <p className="text-[0.9375rem] text-muted">{row.phone && formatPhone(row.phone)}</p>
                    {row.status === 'inactive' && <Status {...labels.recordStatus.inactive} />}
                  </div>
                  {isAdmin && <Button size="sm" variant="quiet" onClick={() => setOpen({ facility: row, mode: 'edit' })}>Edit</Button>}
                </div>
              )}
            />
          )}
      </Panel>
      {open?.mode === 'edit' && <FacilityForm facility={open.facility} onClose={() => setOpen(null)} />}
      {open?.mode === 'view' && open.facility && <FacilityDialog facility={open.facility} onClose={() => setOpen(null)} />}
    </>
  )
}

function FacilityDialog({ facility, onClose }: { facility: FacilityRow; onClose: () => void }) {
  const profile = useProfile()
  const isAdmin = profile.role === 'admin'
  // Health workers can see their colleagues, administrators everybody.
  const visible = isAdmin || profile.facilityId === facility.id
  const { data: staff, error, refetch } = useStaff(visible)
  const team = staff?.filter((person) => person.facility_id === facility.id && person.status === 'active')
  return (
    <Dialog title={facility.name} onClose={onClose} wide>
      <div className="grid gap-6 md:grid-cols-2">
        <div className="space-y-5">
          <Details items={[
            ['Location', facility.location], ['County', facility.county], ['Phone', facility.phone && formatPhone(facility.phone)],
            ['Opening hours', facility.opening_hours], ['Status', <Status key="status" {...labels.recordStatus[facility.status]} />],
          ]} />
          {visible && (
            <div>
              <h3 className="text-[1rem]">Staff</h3>
              {!team ? (error ? <ErrorState error={error} onRetry={() => void refetch()} /> : <p className="text-muted">Loading…</p>) : team.length === 0 ? <p className="text-muted">Nobody is assigned to this facility.</p> : (
                <ul>{team.map((person) => <li key={person.id}>{person.full_name}<span className="text-muted">, {labels.role[person.role].toLowerCase()}</span></li>)}</ul>
              )}
              {isAdmin && <Link className="link" to="/settings/users">Manage staff accounts</Link>}
            </div>
          )}
        </div>
        <FacilitySmsPreview facility={facility} />
      </div>
    </Dialog>
  )
}
