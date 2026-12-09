export const PRIORITIES = [
  { value: 'kritisch', label: 'Kritisch', rank: 0 },
  { value: 'hoch', label: 'Hoch', rank: 1 },
  { value: 'mittel', label: 'Mittel', rank: 2 },
  { value: 'niedrig', label: 'Niedrig', rank: 3 },
];

export const PRIORITY_LABEL = Object.fromEntries(PRIORITIES.map((p) => [p.value, p.label]));
export const PRIORITY_RANK = Object.fromEntries(PRIORITIES.map((p) => [p.value, p.rank]));

export const LABEL_COLORS = ['#2563eb', '#7c3aed', '#db2777', '#dc2626', '#ea580c', '#ca8a04', '#16a34a', '#0891b2', '#64748b'];
