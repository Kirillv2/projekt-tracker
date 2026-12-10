import { useEffect, useRef, useState } from 'react';
import { IconChevronDown } from './Icons';

// Dropdown mit Checkboxen, z. B. für Filter. options: [{ value, label, color? }]
export default function MultiSelect({ label, options, selected, onChange, emptyText = 'Keine Einträge' }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);

  useEffect(() => {
    if (!open) return undefined;
    const onDown = (e) => { if (!ref.current?.contains(e.target)) setOpen(false); };
    const onKey = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  const toggle = (value) =>
    onChange(selected.includes(value) ? selected.filter((v) => v !== value) : [...selected, value]);

  return (
    <div className="multiselect" ref={ref}>
      <button
        type="button"
        className={`filter-button ${selected.length ? 'is-active' : ''}`}
        onClick={() => setOpen((o) => !o)}
        aria-haspopup="listbox"
        aria-expanded={open}
      >
        {label}
        {selected.length > 0 && <span className="filter-count">{selected.length}</span>}
        <IconChevronDown size={14} />
      </button>
      {open && (
        <div className="popover" role="listbox" aria-multiselectable="true" aria-label={label}>
          {options.length === 0 && <p className="popover-empty">{emptyText}</p>}
          {options.map((o) => (
            <label key={o.value} className="popover-option">
              <input type="checkbox" checked={selected.includes(o.value)} onChange={() => toggle(o.value)} />
              {o.color && <span className="color-dot" style={{ background: o.color }} />}
              <span>{o.label}</span>
            </label>
          ))}
        </div>
      )}
    </div>
  );
}
