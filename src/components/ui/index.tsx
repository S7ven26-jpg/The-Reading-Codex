import { useId, useState, type ReactNode } from 'react';
import { Star } from 'lucide-react';
import { useBlobUrl } from '../../hooks/useData';
import type { Book } from '../../domain/types';

export { Modal } from './Modal';

export function ProgressBar({ value, large, label }: { value: number; large?: boolean; label?: string }) {
  const v = Math.max(0, Math.min(100, Math.round(value)));
  return (
    <div className={`progress ${large ? 'lg' : ''}`} role="progressbar" aria-valuenow={v} aria-valuemin={0} aria-valuemax={100} aria-label={label ?? 'Progreso'}>
      <span style={{ width: `${v}%` }} />
    </div>
  );
}

export function EmptyState(props: { icon: ReactNode; title: string; children?: ReactNode; action?: ReactNode }) {
  return (
    <div className="empty">
      <div className="glyph" aria-hidden>
        {props.icon}
      </div>
      <h3>{props.title}</h3>
      {props.children && <p>{props.children}</p>}
      {props.action}
    </div>
  );
}

export function Skeleton({ height = 16, width = '100%' }: { height?: number | string; width?: number | string }) {
  return <div className="skeleton" style={{ height, width }} aria-hidden />;
}

export function PageHeader(props: { eyebrow?: string; title: string; actions?: ReactNode; children?: ReactNode }) {
  return (
    <header className="page-header">
      <div className="stack" style={{ gap: 6, minWidth: 0 }}>
        {props.eyebrow && <div className="eyebrow">{props.eyebrow}</div>}
        <h1>{props.title}</h1>
        {props.children}
      </div>
      {props.actions && <div className="row wrap">{props.actions}</div>}
    </header>
  );
}

export function Field(props: { label: string; hint?: string; children: (id: string) => ReactNode; className?: string }) {
  const id = useId();
  return (
    <div className={`field ${props.className ?? ''}`}>
      <label htmlFor={id}>{props.label}</label>
      {props.children(id)}
      {props.hint && <span className="hint">{props.hint}</span>}
    </div>
  );
}

export function Segmented<T extends string>(props: {
  value: T;
  options: { value: T; label: ReactNode; title?: string }[];
  onChange: (v: T) => void;
  label: string;
}) {
  return (
    <div className="segmented" role="group" aria-label={props.label}>
      {props.options.map((o) => (
        <button key={o.value} type="button" aria-pressed={props.value === o.value} title={o.title} onClick={() => props.onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}

export function StarRating(props: { value?: number; onChange?: (v: number | undefined) => void; size?: number }) {
  const v = props.value ?? 0;
  if (!props.onChange) {
    return (
      <span className="stars" aria-label={`${v} de 5`}>
        {[1, 2, 3, 4, 5].map((n) => (
          <Star key={n} size={props.size ?? 14} fill={n <= v ? 'currentColor' : 'none'} color={n <= v ? 'var(--c-accent)' : 'var(--c-text-3)'} />
        ))}
      </span>
    );
  }
  return (
    <span className="stars" role="radiogroup" aria-label="Valoración">
      {[1, 2, 3, 4, 5].map((n) => (
        <button
          key={n}
          type="button"
          role="radio"
          aria-checked={n === v}
          aria-label={`${n} estrella${n > 1 ? 's' : ''}`}
          className={n <= v ? 'on' : ''}
          onClick={() => props.onChange!(n === v ? undefined : n)}
        >
          <Star size={props.size ?? 20} fill={n <= v ? 'currentColor' : 'none'} />
        </button>
      ))}
    </span>
  );
}

/** Color determinista a partir del título (portadas generadas). */
function hueFrom(text: string): number {
  // FNV-1a: buena dispersión incluso para títulos parecidos.
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    h ^= text.charCodeAt(i);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h % 360;
}

export function coverGradient(title: string): string {
  const h = hueFrom(title);
  return `linear-gradient(160deg, hsl(${h} 32% 26%), hsl(${(h + 30) % 360} 38% 13%))`;
}

export function BookCover({ book, authors, width, eager }: { book: Book; authors?: string[]; width?: number | string; eager?: boolean }) {
  const blobUrl = useBlobUrl(book.coverBlobId);
  const [failed, setFailed] = useState(false);
  const src = blobUrl ?? (!failed ? book.coverUrl : undefined);
  return (
    <div className="cover" style={{ width }}>
      {src ? (
        <img
          src={src}
          alt={`Portada de ${book.title}`}
          loading={eager ? 'eager' : 'lazy'}
          decoding="async"
          referrerPolicy="no-referrer"
          onError={() => setFailed(true)}
        />
      ) : (
        <div className="cover-fallback" style={{ background: coverGradient(book.title) }} aria-label={`Portada generada de ${book.title}`} role="img">
          <div className="a" style={{ fontSize: 'clamp(7px, 1.2vw, 10px)' }}>
            {authors?.[0] ?? ''}
          </div>
          <div>
            <div className="rule" />
            <div className="t" style={{ fontSize: 'clamp(12px, 2.2vw, 19px)', margin: '10% 0' }}>
              {book.title}
            </div>
            <div className="rule" />
          </div>
          <div className="a" style={{ fontSize: 9 }}>
            ✦
          </div>
        </div>
      )}
    </div>
  );
}

export function DemoBadge() {
  return (
    <span className="badge demo" title="Dato de demostración (no forma parte de tu biblioteca)">
      DEMO
    </span>
  );
}
