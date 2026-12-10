import { IconSearch, IconX } from './Icons';

export default function SearchBar({ value, onChange, placeholder = 'Aufgaben suchen …' }) {
  return (
    <div className="searchbar">
      <IconSearch size={15} />
      <input type="search" value={value} onChange={(e) => onChange(e.target.value)} placeholder={placeholder} aria-label={placeholder} />
      {value && (
        <button type="button" className="icon-button icon-button-sm" onClick={() => onChange('')} aria-label="Suche leeren"><IconX size={13} /></button>
      )}
    </div>
  );
}
