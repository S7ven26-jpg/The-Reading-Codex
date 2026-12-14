import { useEffect, useRef, useState } from 'react';
import { Check, ImageOff, Loader2, RefreshCw, Search } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { useOnline, usePrefs, type BookView } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { findCovers, type CoverCandidate } from '../../services/metadata/covers';
import { tryFetchCover } from '../../services/metadata/fetchCover';
import { setCoverFromUrl } from '../../repositories/books';

function Thumb({ c, selected, onSelect }: { c: CoverCandidate; selected: boolean; onSelect: () => void }) {
  const [broken, setBroken] = useState(false);
  if (broken) return null;
  return (
    <button
      type="button"
      onClick={onSelect}
      aria-pressed={selected}
      aria-label={c.label}
      title={c.label}
      style={{
        position: 'relative',
        padding: 0,
        border: 0,
        background: 'none',
        borderRadius: 8,
        outline: selected ? '3px solid var(--c-accent)' : 'none',
        outlineOffset: 3,
        flex: 'none'
      }}
    >
      <div className="cover" style={{ width: '100%' }}>
        <img
          src={c.thumb}
          alt=""
          loading="lazy"
          referrerPolicy="no-referrer"
          onLoad={(e) => {
            // Open Library devuelve una imagen de 1 px cuando no hay portada real.
            if ((e.target as HTMLImageElement).naturalWidth < 10) setBroken(true);
          }}
          onError={() => setBroken(true)}
        />
      </div>
      {c.spanish && (
        <span className="badge" style={{ position: 'absolute', left: 6, bottom: 6, background: 'var(--c-success)', color: '#fff' }}>
          ES
        </span>
      )}
      {selected && (
        <span
          style={{ position: 'absolute', top: 6, right: 6, width: 24, height: 24, borderRadius: 12, background: 'var(--c-accent)', color: '#fff', display: 'grid', placeItems: 'center' }}
        >
          <Check size={14} />
        </span>
      )}
    </button>
  );
}

async function saveCover(bookId: string, c: CoverCandidate) {
  const blob = await tryFetchCover(c.url);
  await setCoverFromUrl(bookId, c.url, blob);
}

/** Selector de portada para un libro. */
export function CoverPicker({ view, open, onClose }: { view: BookView; open: boolean; onClose: () => void }) {
  const prefs = usePrefs();
  const online = useOnline();
  const { run } = useAppState();
  const [list, setList] = useState<CoverCandidate[]>();
  const [error, setError] = useState<string>();
  const [selected, setSelected] = useState<string>();
  const [saving, setSaving] = useState(false);
  const [draft, setDraft] = useState('');
  const [freeText, setFreeText] = useState('');

  useEffect(() => {
    if (open) {
      setDraft('');
      setFreeText('');
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const ctrl = new AbortController();
    setList(undefined);
    setError(undefined);
    setSelected(undefined);
    findCovers(
      { title: view.book.title, author: view.authors[0], isbn: view.edition?.isbn, originalTitle: view.book.originalTitle, freeText },
      { ...prefs.metadataProviders, openLibrary: true, thorough: true, signal: ctrl.signal }
    )
      .then(setList)
      .catch((e) => !ctrl.signal.aborted && setError(e instanceof Error ? e.message : 'Error al buscar'));
    return () => ctrl.abort();
  }, [open, view.book.title, view.book.originalTitle, view.authors, view.edition?.isbn, prefs.metadataProviders, freeText]);

  const chosen = list?.find((c) => c.id === selected);

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Elegir portada"
      footer={
        <>
          <span className="xs faint grow">Fuente: Open Library{prefs.metadataProviders.googleBooks ? ' y Google Books' : ''}. «ES» = edición en español.</span>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button
            className="btn primary"
            disabled={!chosen || saving}
            onClick={async () => {
              if (!chosen) return;
              setSaving(true);
              await run(() => saveCover(view.book.id, chosen), 'Portada guardada');
              setSaving(false);
              onClose();
            }}
          >
            {saving ? 'Guardando…' : 'Usar esta portada'}
          </button>
        </>
      }
    >
      <form
        className="row"
        style={{ marginBottom: 'var(--space-5)' }}
        onSubmit={(e) => {
          e.preventDefault();
          setFreeText(draft);
        }}
      >
        <div className="search-input">
          <Search size={18} />
          <input
            className="input"
            type="search"
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            placeholder="Buscar con otro texto: título original, ISBN, editorial…"
            aria-label="Buscar portada con otro texto"
          />
        </div>
        <button className="btn" type="submit">
          Buscar
        </button>
      </form>
      {!online ? (
        <p className="muted">Sin conexión. Conéctate para buscar portadas.</p>
      ) : error ? (
        <p className="error-text">{error}</p>
      ) : !list ? (
        <div className="row muted" style={{ justifyContent: 'center', padding: 40 }}>
          <Loader2 className="spin" size={20} /> Buscando ediciones de «{view.book.title}»…
        </div>
      ) : list.length === 0 ? (
        <div className="empty" style={{ padding: 24 }}>
          <div className="glyph">
            <ImageOff />
          </div>
          <p>No se encontraron portadas. Prueba arriba con el título original (por ejemplo, en inglés o italiano) o el ISBN. También puedes subir una foto de tu ejemplar desde «Editar libro».</p>
        </div>
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(104px, 1fr))', gap: 16 }}>
          {list.slice(0, 30).map((c) => (
            <Thumb key={c.id} c={c} selected={selected === c.id} onSelect={() => setSelected(c.id)} />
          ))}
        </div>
      )}
    </Modal>
  );
}

interface Row {
  view: BookView;
  state: 'loading' | 'ready' | 'error';
  candidates: CoverCandidate[];
  choice?: string; // id elegido; undefined = no cambiar
}

/** Búsqueda masiva: propone una portada para cada libro sin portada; el usuario revisa y confirma. */
export function BulkCoverDialog({ views, open, onClose }: { views: BookView[]; open: boolean; onClose: () => void }) {
  const prefs = usePrefs();
  const { toast } = useAppState();
  const [rows, setRows] = useState<Row[]>([]);
  const [saving, setSaving] = useState<{ done: number; total: number }>();
  const startedRef = useRef(false);

  useEffect(() => {
    if (!open) {
      startedRef.current = false;
      return;
    }
    if (startedRef.current) return;
    startedRef.current = true;
    const ctrl = new AbortController();
    const initial: Row[] = views.map((view) => ({ view, state: 'loading', candidates: [] }));
    setRows(initial);
    // Búsquedas de 3 en 3 para no saturar el servicio.
    let index = 0;
    const worker = async () => {
      while (index < initial.length && !ctrl.signal.aborted) {
        const i = index++;
        const v = initial[i].view;
        try {
          const found = await findCovers({ title: v.book.title, author: v.authors[0], isbn: v.edition?.isbn, originalTitle: v.book.originalTitle }, { ...prefs.metadataProviders, openLibrary: true, signal: ctrl.signal });
          setRows((r) => r.map((x, j) => (j === i ? { ...x, state: 'ready', candidates: found.slice(0, 6), choice: found[0]?.id } : x)));
        } catch {
          if (!ctrl.signal.aborted) setRows((r) => r.map((x, j) => (j === i ? { ...x, state: 'error' } : x)));
        }
      }
    };
    void Promise.all([worker(), worker(), worker()]);
    return () => ctrl.abort();
  }, [open, views, prefs.metadataProviders]);

  const chosen = rows.filter((r) => r.choice);
  const loading = rows.some((r) => r.state === 'loading');

  const save = async () => {
    setSaving({ done: 0, total: chosen.length });
    let ok = 0;
    for (const r of chosen) {
      const c = r.candidates.find((x) => x.id === r.choice);
      if (c) {
        try {
          await saveCover(r.view.book.id, c);
          ok++;
        } catch {
          /* se informa en el resumen */
        }
      }
      setSaving((s) => (s ? { ...s, done: s.done + 1 } : s));
    }
    setSaving(undefined);
    toast(`${ok} portada${ok === 1 ? '' : 's'} guardada${ok === 1 ? '' : 's'}${ok < chosen.length ? ` · ${chosen.length - ok} con error` : ''}`, ok < chosen.length ? 'error' : 'ok');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={() => !saving && onClose()}
      wide
      title="Buscar portadas"
      footer={
        <>
          <span className="xs faint grow">
            {saving ? `Guardando ${saving.done}/${saving.total}…` : loading ? 'Buscando…' : `${chosen.length} de ${rows.length} con portada elegida`}
          </span>
          <button className="btn ghost" onClick={onClose} disabled={!!saving}>
            Cancelar
          </button>
          <button className="btn primary" onClick={save} disabled={!chosen.length || !!saving}>
            {saving ? <Loader2 size={16} className="spin" /> : null} Guardar portadas
          </button>
        </>
      }
    >
      <p className="small muted" style={{ marginBottom: 'var(--space-5)' }}>
        Ya hay una propuesta marcada para cada libro (prioridad: edición en español). Toca otra para cambiarla, o «Ninguna» para dejarlo como está.
      </p>
      <div className="stack lg">
        {rows.map((r, i) => (
          <div key={r.view.book.id} className="stack" style={{ gap: 'var(--space-2)' }}>
            <div className="row between">
              <strong className="small truncate">{r.view.book.title}</strong>
              <span className="xs faint nowrap">{r.view.authors[0]}</span>
            </div>
            <div className="row" style={{ gap: 12, overflowX: 'auto', padding: 6, margin: -6, alignItems: 'stretch' }}>
              {r.state === 'loading' && (
                <span className="row xs faint">
                  <Loader2 size={14} className="spin" /> Buscando…
                </span>
              )}
              {r.state === 'error' && <span className="xs error-text">No se pudo buscar.</span>}
              {r.state === 'ready' && r.candidates.length === 0 && <span className="xs faint">Sin portadas en el catálogo.</span>}
              {r.candidates.map((c) => (
                <div key={c.id} style={{ width: 78, flex: 'none' }}>
                  <Thumb c={c} selected={r.choice === c.id} onSelect={() => setRows((x) => x.map((y, j) => (j === i ? { ...y, choice: c.id } : y)))} />
                </div>
              ))}
              {r.state === 'ready' && r.candidates.length > 0 && (
                <button
                  type="button"
                  className="chip"
                  aria-pressed={!r.choice}
                  style={{ alignSelf: 'center', flex: 'none' }}
                  onClick={() => setRows((x) => x.map((y, j) => (j === i ? { ...y, choice: undefined } : y)))}
                >
                  Ninguna
                </button>
              )}
            </div>
          </div>
        ))}
      </div>
    </Modal>
  );
}

export function CoverButton({ view }: { view: BookView }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button className="btn ghost" onClick={() => setOpen(true)}>
        <RefreshCw size={18} /> Portada
      </button>
      <CoverPicker view={view} open={open} onClose={() => setOpen(false)} />
    </>
  );
}

