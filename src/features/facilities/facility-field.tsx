import type { ComponentProps } from 'react'
import { ErrorState } from '@/components/ui/feedback'
import { SelectField } from '@/components/ui/field'
import { useFacilities } from './api'

/**
 * Chooses a facility in a form. The field is connected with the form only when the list is there: without
 * its options, the browser would select the first one that arrives instead of the facility of the record.
 */
export function FacilityField(field: Omit<ComponentProps<typeof SelectField>, 'label' | 'choices'>) {
  const { data, error, refetch } = useFacilities()
  if (!data) {
    return error
      ? <ErrorState error={error} onRetry={() => void refetch()} />
      : <SelectField key="loading" label="Facility" choices={[]} placeholder="Loading…" disabled />
  }
  // A closed facility cannot be chosen, but a record that belongs to it still shows it.
  const active = data.filter(({ status }) => status === 'active').map(({ id, name }) => ({ value: id, label: name }))
  const closed = data.filter(({ status }) => status !== 'active').map(({ id, name }) => ({ value: id, label: `${name} (inactive)`, disabled: true }))
  return <SelectField key="ready" label="Facility" choices={[...active, ...closed]} {...field} />
}
