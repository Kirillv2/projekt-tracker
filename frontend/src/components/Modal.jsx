import { useEffect, useRef } from 'react';
import { IconX } from './Icons';

// Geöffnete Dialoge (zuletzt geöffneter liegt oben): Escape schließt nur den obersten
const openDialogs = [];

// Modal (zentriert) oder Drawer (variant="drawer", rechts). Schließt mit Escape und Klick auf den Hintergrund.
export default function Modal({ title, onClose, children, footer, variant = 'modal', size = 'md', labelledBy = 'modal-title' }) {
  const ref = useRef(null);
  const closeRef = useRef(onClose);
  useEffect(() => { closeRef.current = onClose; });

  useEffect(() => {
    const previous = document.activeElement;
    const token = {};
    openDialogs.push(token);
    const onKey = (e) => { if (e.key === 'Escape' && openDialogs[openDialogs.length - 1] === token) closeRef.current(); };
    document.addEventListener('keydown', onKey);
    document.body.classList.add('no-scroll');
    const body = ref.current?.querySelector('.dialog-body');
    const first = body?.querySelector('[data-autofocus]') || body?.querySelector('input, textarea, select') || ref.current?.querySelector('button');
    (variant === 'drawer' ? ref.current : first)?.focus();
    return () => {
      document.removeEventListener('keydown', onKey);
      openDialogs.splice(openDialogs.indexOf(token), 1);
      document.body.classList.remove('no-scroll');
      previous?.focus?.();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className={`overlay overlay-${variant}`} onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
      <div ref={ref} tabIndex={-1} className={`dialog dialog-${variant} dialog-${size}`} role="dialog" aria-modal="true" aria-labelledby={labelledBy}>
        <header className="dialog-header">
          <h2 id={labelledBy}>{title}</h2>
          <button type="button" className="icon-button" onClick={onClose} aria-label="Schließen"><IconX /></button>
        </header>
        <div className="dialog-body">{children}</div>
        {footer && <footer className="dialog-footer">{footer}</footer>}
      </div>
    </div>
  );
}
