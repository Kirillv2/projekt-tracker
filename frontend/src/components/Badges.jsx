import { PRIORITY_LABEL } from '../lib/constants';
import { readableOn } from '../lib/format';

export function PriorityBadge({ priority, compact = false }) {
  return (
    <span className={`priority priority-${priority}`} title={`Priorität: ${PRIORITY_LABEL[priority] || priority}`}>
      <span className="priority-dot" />
      {!compact && PRIORITY_LABEL[priority]}
      {compact && <span className="sr-only">{PRIORITY_LABEL[priority]}</span>}
    </span>
  );
}

export function LabelChip({ label, onRemove }) {
  return (
    <span className="label-chip" style={{ background: label.color, color: readableOn(label.color) }}>
      {label.name}
      {onRemove && (
        <button type="button" onClick={onRemove} aria-label={`Label ${label.name} entfernen`}>×</button>
      )}
    </span>
  );
}
