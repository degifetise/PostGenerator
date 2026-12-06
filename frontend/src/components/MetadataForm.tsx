import type { MetaForm } from '../utils/format'

const FIELDS: { key: keyof MetaForm; label: string; type?: string; wide?: boolean }[] = [
  { key: 'university', label: 'University' },
  { key: 'organization', label: 'Organization' },
  { key: 'country', label: 'Country' },
  { key: 'scholarship_name', label: 'Scholarship name' },
  { key: 'program_name', label: 'Program name' },
  { key: 'scholarship_type', label: 'Scholarship type' },
  { key: 'duration', label: 'Duration' },
  { key: 'deadline_date', label: 'Deadline date', type: 'date' },
  { key: 'deadline_time', label: 'Deadline time (optional)', type: 'time' },
  { key: 'application_link', label: 'Official application link', wide: true },
]

export function MetadataForm({
  value,
  onChange,
  timezone,
}: {
  value: MetaForm
  onChange: (next: MetaForm) => void
  timezone?: string
}) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {FIELDS.map((f) => (
        <div key={f.key} className={f.wide ? 'sm:col-span-2' : ''}>
          <label className="label" htmlFor={`meta-${f.key}`}>
            {f.label}
          </label>
          <input
            id={`meta-${f.key}`}
            type={f.type ?? 'text'}
            className="input"
            value={value[f.key]}
            onChange={(e) => onChange({ ...value, [f.key]: e.target.value })}
            disabled={f.key === 'deadline_time' && !value.deadline_date}
          />
        </div>
      ))}
      <p className="text-xs text-slate-500 sm:col-span-2">
        Deadline times are in your time zone{timezone ? ` (${timezone})` : ''}. Leave the time empty for a date-only
        deadline, which stays open until the end of that day.
      </p>
    </div>
  )
}
