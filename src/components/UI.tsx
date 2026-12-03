import { useEffect, type ReactNode } from 'react';
import { ArrowLeft, Check, X } from 'lucide-react';

export function Brand({ compact = false }: { compact?: boolean }) {
  return (
    <div className={`brand ${compact ? 'brand-compact' : ''}`} aria-label="Paper Reel Studio">
      <span className="brand-mark" aria-hidden="true"><i /><i /><i /></span>
      <span className="brand-word"><strong>paper reel</strong>{!compact && <small>STUDIO MOBILE</small>}</span>
    </div>
  );
}

export function PageHeader({ title, subtitle, onBack, action }: { title: string; subtitle?: string; onBack?: () => void; action?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="page-header-main">
        {onBack && <button className="icon-button back-button" onClick={onBack} aria-label="Geri dön"><ArrowLeft size={21} /></button>}
        <div>
          <h1>{title}</h1>
          {subtitle && <p>{subtitle}</p>}
        </div>
      </div>
      {action && <div className="page-header-action">{action}</div>}
    </header>
  );
}

export function Modal({ title, children, onClose, className = '' }: { title: string; children: ReactNode; onClose?: () => void; className?: string }) {
  useEffect(() => {
    const listener = (event: KeyboardEvent) => { if (event.key === 'Escape') onClose?.(); };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  }, [onClose]);
  return (
    <div className="modal-backdrop" role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) onClose?.(); }}>
      <section className={`bottom-sheet ${className}`} role="dialog" aria-modal="true" aria-label={title}>
        <div className="sheet-handle" />
        <div className="sheet-header"><h2>{title}</h2>{onClose && <button className="icon-button" onClick={onClose} aria-label="Kapat"><X size={20} /></button>}</div>
        {children}
      </section>
    </div>
  );
}

export function Toast({ message, tone = 'default', onClose }: { message: string; tone?: 'default' | 'success' | 'error'; onClose: () => void }) {
  useEffect(() => {
    const timer = window.setTimeout(onClose, tone === 'error' ? 6500 : 4200);
    return () => window.clearTimeout(timer);
  }, [message, tone, onClose]);
  return (
    <div className={`toast toast-${tone}`} role="status">
      {tone === 'success' && <Check size={17} />}
      <span>{message}</span>
      <button onClick={onClose} aria-label="Bildirimi kapat"><X size={16} /></button>
    </div>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (checked: boolean) => void; label: string }) {
  return (
    <button type="button" className={`toggle ${checked ? 'is-on' : ''}`} role="switch" aria-checked={checked} aria-label={label} onClick={() => onChange(!checked)}>
      <span />
    </button>
  );
}
