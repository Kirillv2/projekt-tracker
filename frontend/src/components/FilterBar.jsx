import { PRIORITIES, PRIORITY_LABEL } from '../lib/constants';
import { emptyFilters, hasActiveFilters } from '../lib/filters';
import MultiSelect from './MultiSelect';
import SearchBar from './SearchBar';
import { IconX } from './Icons';

export default function FilterBar({ filters, onChange, members, labels, resultCount, totalCount }) {
  const set = (patch) => onChange({ ...filters, ...patch });
  const active = hasActiveFilters(filters);

  const assigneeOptions = [
    { value: 'me', label: 'Mir zugewiesen' },
    { value: 'none', label: 'Nicht zugewiesen' },
    ...members.map((m) => ({ value: String(m.id), label: m.name })),
  ];
  const assigneeName = (v) => assigneeOptions.find((o) => o.value === v)?.label ?? v;
  const labelName = (v) => labels.find((l) => String(l.id) === v)?.name ?? v;

  const chips = [
    ...(filters.search.trim() ? [{ id: 'q', text: `Suche: „${filters.search.trim()}“`, remove: () => set({ search: '' }) }] : []),
    ...filters.assignees.map((v) => ({ id: `a${v}`, text: `Person: ${assigneeName(v)}`, remove: () => set({ assignees: filters.assignees.filter((x) => x !== v) }) })),
    ...filters.priorities.map((v) => ({ id: `p${v}`, text: `Priorität: ${PRIORITY_LABEL[v]}`, remove: () => set({ priorities: filters.priorities.filter((x) => x !== v) }) })),
    ...filters.labels.map((v) => ({ id: `l${v}`, text: `Label: ${labelName(v)}`, remove: () => set({ labels: filters.labels.filter((x) => x !== v) }) })),
  ];

  return (
    <div className="filterbar">
      <div className="filterbar-row">
        <SearchBar value={filters.search} onChange={(search) => set({ search })} />
        <MultiSelect label="Person" options={assigneeOptions} selected={filters.assignees} onChange={(assignees) => set({ assignees })} />
        <MultiSelect label="Priorität" options={PRIORITIES.map((p) => ({ value: p.value, label: p.label }))} selected={filters.priorities} onChange={(priorities) => set({ priorities })} />
        <MultiSelect label="Label" options={labels.map((l) => ({ value: String(l.id), label: l.name, color: l.color }))} selected={filters.labels} onChange={(l) => set({ labels: l })} emptyText="Noch keine Labels im Projekt" />
        {active && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => onChange(emptyFilters)}>Zurücksetzen</button>
        )}
      </div>
      {active && (
        <div className="filterbar-chips" aria-live="polite">
          <span className="filterbar-result">{resultCount} von {totalCount} Aufgaben</span>
          {chips.map((c) => (
            <span key={c.id} className="chip">
              {c.text}
              <button type="button" onClick={c.remove} aria-label={`Filter entfernen: ${c.text}`}><IconX size={11} /></button>
            </span>
          ))}
        </div>
      )}
    </div>
  );
}
