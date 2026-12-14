import { useEffect, useState } from 'react';
import { ArrowDown, ArrowUp, ClipboardPaste, ListPlus, Plus, Trash2 } from 'lucide-react';
import { Modal } from '../../components/ui/Modal';
import { Field } from '../../components/ui';
import { SECTION_KIND_LABEL } from '../../domain/labels';
import type { BookSection, SectionKind } from '../../domain/types';
import { generateChapterDrafts, parseIndexText, saveSections, type SectionDraft } from '../../repositories/books';
import { useAppState } from '../../app/AppState';

/** Editor del índice estructurado: renombrar, reordenar, tipos de sección, generar o pegar. */
export function IndexEditor({ bookId, sections, open, onClose }: { bookId: string; sections: BookSection[]; open: boolean; onClose: () => void }) {
  const { run, confirm } = useAppState();
  const [drafts, setDrafts] = useState<SectionDraft[]>([]);
  const [panel, setPanel] = useState<'none' | 'generate' | 'paste'>('none');
  const [count, setCount] = useState('10');
  const [prologue, setPrologue] = useState(false);
  const [epilogue, setEpilogue] = useState(false);
  const [pasted, setPasted] = useState('');

  useEffect(() => {
    if (open) {
      setDrafts(sections.map((s) => ({ id: s.id, kind: s.kind, label: s.label, title: s.title, pageStart: s.pageStart })));
      setPanel('none');
    }
  }, [open, sections]);

  const update = (i: number, patch: Partial<SectionDraft>) => setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const move = (i: number, dir: -1 | 1) =>
    setDrafts((d) => {
      const j = i + dir;
      if (j < 0 || j >= d.length) return d;
      const copy = [...d];
      [copy[i], copy[j]] = [copy[j], copy[i]];
      return copy;
    });
  const nextChapterNo = () => drafts.filter((d) => d.kind === 'chapter').length + 1;

  const save = async () => {
    const removed = sections.filter((s) => !drafts.some((d) => d.id === s.id)).length;
    if (removed) {
      const ok = await confirm({
        title: 'Eliminar secciones',
        message: `Vas a eliminar ${removed} sección(es). Si tu progreso apuntaba a alguna, retrocederá a la anterior. Las notas asociadas se conservan.`,
        confirmLabel: 'Guardar índice',
        danger: true
      });
      if (!ok) return;
    }
    await run(() => saveSections(bookId, drafts), 'Índice guardado');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      wide
      title="Editar índice"
      footer={
        <>
          <span className="small faint grow">{drafts.length} secciones</span>
          <button className="btn ghost" onClick={onClose}>
            Cancelar
          </button>
          <button className="btn primary" onClick={save}>
            Guardar índice
          </button>
        </>
      }
    >
      <div className="stack">
        <div className="row wrap">
          <button className="btn sm" onClick={() => setDrafts((d) => [...d, { kind: 'chapter', label: `Capítulo ${nextChapterNo()}` }])}>
            <Plus size={14} /> Sección
          </button>
          <button className="btn sm" aria-pressed={panel === 'generate'} onClick={() => setPanel(panel === 'generate' ? 'none' : 'generate')}>
            <ListPlus size={14} /> Generar capítulos
          </button>
          <button className="btn sm" aria-pressed={panel === 'paste'} onClick={() => setPanel(panel === 'paste' ? 'none' : 'paste')}>
            <ClipboardPaste size={14} /> Pegar índice
          </button>
        </div>

        {panel === 'generate' && (
          <div className="card flat tight stack">
            <div className="row wrap">
              <Field label="Capítulos">{(id) => <input id={id} className="input" style={{ width: 110 }} inputMode="numeric" value={count} onChange={(e) => setCount(e.target.value)} />}</Field>
              <label className="checkbox">
                <input type="checkbox" checked={prologue} onChange={(e) => setPrologue(e.target.checked)} /> Prólogo
              </label>
              <label className="checkbox">
                <input type="checkbox" checked={epilogue} onChange={(e) => setEpilogue(e.target.checked)} /> Epílogo
              </label>
            </div>
            <button
              className="btn sm primary"
              style={{ alignSelf: 'flex-start' }}
              onClick={() => {
                const n = Math.max(0, Math.min(500, Number(count) || 0));
                setDrafts((d) => [...d, ...generateChapterDrafts({ count: n, prologue, epilogue, startAt: d.filter((x) => x.kind === 'chapter').length + 1 })]);
                setPanel('none');
              }}
            >
              Añadir al final
            </button>
          </div>
        )}

        {panel === 'paste' && (
          <div className="card flat tight stack">
            <Field label="Una sección por línea" hint="Reconoce Prólogo, Capítulo N: título, Interludio, Epílogo, Parte, Apéndice.">
              {(id) => <textarea id={id} className="textarea" value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder={'Prólogo\nCapítulo 1: Título\nInterludio 1\n…'} />}
            </Field>
            <div className="row">
              <button className="btn sm" onClick={() => { setDrafts((d) => [...d, ...parseIndexText(pasted)]); setPanel('none'); setPasted(''); }}>
                Añadir al final
              </button>
              <button className="btn sm danger" onClick={() => { setDrafts(parseIndexText(pasted)); setPanel('none'); setPasted(''); }}>
                Reemplazar todo
              </button>
            </div>
          </div>
        )}

        {drafts.length === 0 ? (
          <p className="muted small">Sin secciones todavía.</p>
        ) : (
          <ol className="list" style={{ margin: 0, padding: 0, listStyle: 'none' }}>
            {drafts.map((d, i) => (
              <li key={d.id ?? `new-${i}`} className="list-item" style={{ flexWrap: 'wrap', gap: 6 }}>
                <span className="xs faint tabular" style={{ width: 24 }}>
                  {i + 1}
                </span>
                <select className="select" style={{ width: 130, minHeight: 38 }} aria-label="Tipo" value={d.kind} onChange={(e) => update(i, { kind: e.target.value as SectionKind })}>
                  {Object.entries(SECTION_KIND_LABEL).map(([k, l]) => (
                    <option key={k} value={k}>
                      {l}
                    </option>
                  ))}
                </select>
                <input className="input" style={{ flex: '1 1 120px', minHeight: 38 }} aria-label="Etiqueta" value={d.label} onChange={(e) => update(i, { label: e.target.value })} />
                <input className="input" style={{ flex: '2 1 160px', minHeight: 38 }} aria-label="Título (opcional)" placeholder="Título (opcional)" value={d.title ?? ''} onChange={(e) => update(i, { title: e.target.value })} />
                <span className="row" style={{ gap: 0 }}>
                  <button className="icon-btn" aria-label="Subir" onClick={() => move(i, -1)} disabled={i === 0}>
                    <ArrowUp size={16} />
                  </button>
                  <button className="icon-btn" aria-label="Bajar" onClick={() => move(i, 1)} disabled={i === drafts.length - 1}>
                    <ArrowDown size={16} />
                  </button>
                  <button className="icon-btn" aria-label="Eliminar sección" onClick={() => setDrafts((x) => x.filter((_, j) => j !== i))}>
                    <Trash2 size={16} />
                  </button>
                </span>
              </li>
            ))}
          </ol>
        )}
        <p className="xs faint">Las «Partes» agrupan capítulos y no cuentan como unidades de lectura.</p>
      </div>
    </Modal>
  );
}
