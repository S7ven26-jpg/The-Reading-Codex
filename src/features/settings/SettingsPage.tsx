import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { AlertTriangle, Database, Download, HardDrive, Palette, ShieldCheck, Trash2, Upload } from 'lucide-react';
import { PageHeader } from '../../components/ui';
import { Modal } from '../../components/ui/Modal';
import { usePrefs } from '../../hooks/useData';
import { useAppState } from '../../app/AppState';
import { SPOILER_MODE_HELP, SPOILER_MODE_LABEL, THEME_LABEL } from '../../domain/labels';
import type { SpoilerMode, ThemeId } from '../../domain/types';
import { localDay } from '../../domain/util';
import { updatePrefs } from '../../repositories/preferences';
import { hasDemoData, removeDemo, seedDemo } from '../../repositories/demo';
import { analyzeBackup, APP_VERSION, deleteAllData, exportAll, restoreBackup, type BackupAnalysis, type RestoreStrategy } from '../../services/backup/backup';
import { booksCsv, downloadText, journalToMarkdown, sessionsCsv } from '../../services/backup/exporters';

const SWATCH: Record<ThemeId, [string, string]> = {
  auto: ['linear-gradient(135deg, #f5f5f7 50%, #1c1c1e 50%)', '#0071e3'],
  light: ['#f5f5f7', '#0071e3'],
  dark: ['#1c1c1e', '#2997ff'],
  amoled: ['#000000', '#2997ff'],
  'dark-academia': ['#1b1e1a', '#c6a66b'],
  'epic-fantasy': ['#161a26', '#d6b26a'],
  'minimal-reader': ['#1f1f1f', '#e4dccb'],
  parchment: ['#faf6ec', '#8a5a12']
};

const THEME_GROUPS: { title: string; hint: string; themes: ThemeId[] }[] = [
  { title: 'Apariencia', hint: 'Automático sigue el modo claro u oscuro de tu dispositivo.', themes: ['auto', 'light', 'dark', 'amoled'] },
  { title: 'Temas de lectura', hint: 'Paletas cálidas con titulares editoriales.', themes: ['dark-academia', 'epic-fantasy', 'minimal-reader', 'parchment'] }
];

function StorageInfo() {
  const [estimate, setEstimate] = useState<{ usage?: number; quota?: number }>();
  const [persisted, setPersisted] = useState<boolean>();
  const { toast } = useAppState();
  useEffect(() => {
    navigator.storage?.estimate?.().then(setEstimate).catch(() => undefined);
    navigator.storage?.persisted?.().then(setPersisted).catch(() => undefined);
  }, []);
  const mb = (n?: number) => (n != null ? `${(n / 1024 / 1024).toFixed(1)} MB` : '—');
  return (
    <div className="stack">
      <dl className="kv">
        <dt>Uso</dt>
        <dd>
          {mb(estimate?.usage)} de {mb(estimate?.quota)} disponibles
        </dd>
        <dt>Almacenamiento persistente</dt>
        <dd>{persisted === undefined ? 'No disponible en este navegador' : persisted ? 'Sí (el navegador no lo borrará automáticamente)' : 'No concedido'}</dd>
      </dl>
      {persisted === false && navigator.storage?.persist && (
        <button
          className="btn sm"
          style={{ alignSelf: 'flex-start' }}
          onClick={async () => {
            const ok = await navigator.storage.persist();
            setPersisted(ok);
            toast(ok ? 'Almacenamiento persistente concedido' : 'El navegador no lo ha concedido (instalar la app suele ayudar)', ok ? 'ok' : 'error');
          }}
        >
          <HardDrive size={14} /> Solicitar almacenamiento persistente
        </button>
      )}
    </div>
  );
}

export default function SettingsPage() {
  const prefs = usePrefs();
  const { run, confirm, toast, freeConfirmed, setFreeConfirmed } = useAppState();
  const demoPresent = useLiveQuery(hasDemoData, []);
  const fileRef = useRef<HTMLInputElement>(null);
  const [includeDemo, setIncludeDemo] = useState(false);
  const [analysis, setAnalysis] = useState<BackupAnalysis>();
  const [strategy, setStrategy] = useState<RestoreStrategy>('merge');

  useEffect(() => {
    if (location.hash.includes('spoilers')) document.getElementById('spoilers')?.scrollIntoView();
  }, []);

  const setMode = async (mode: SpoilerMode) => {
    if (mode === 'free') {
      const ok = await confirm({
        title: 'Activar modo Libre',
        message: 'Se desactivará la protección contra spoilers en toda la app hasta que cierres la aplicación o cambies de modo. Podrías ver información de capítulos y libros que aún no has leído.',
        confirmLabel: 'Desactivar protección',
        danger: true
      });
      if (!ok) return;
      setFreeConfirmed(true);
    } else setFreeConfirmed(false);
    await updatePrefs({ spoilerMode: mode });
  };

  const onFile = async (file: File) => {
    if (file.size > 200 * 1024 * 1024) return toast('El archivo es demasiado grande', 'error');
    const text = await file.text();
    setStrategy('merge');
    setAnalysis(await analyzeBackup(text));
  };

  const restore = async () => {
    if (!analysis?.backup) return;
    if (strategy === 'replace') {
      const ok = await confirm({
        title: 'Reemplazar todos los datos',
        message: 'Se borrará TODO lo que hay ahora en este dispositivo y se sustituirá por el contenido del backup. Te recomendamos exportar antes una copia.',
        confirmLabel: 'Reemplazar',
        danger: true,
        typeToConfirm: 'REEMPLAZAR'
      });
      if (!ok) return;
    }
    const res = await run(() => restoreBackup(analysis.backup!, strategy));
    if (res) {
      toast(`Restaurado: ${res.added} añadidos, ${res.updated} actualizados, ${res.skipped} sin cambios`);
      setAnalysis(undefined);
    }
  };

  return (
    <div>
      <PageHeader eyebrow="Configuración" title="Ajustes" />
      <div className="stack lg">
        <section className="card stack lg">
          <div className="card-title" style={{ marginBottom: 0 }}>
            <h2>
              <Palette size={14} style={{ verticalAlign: '-2px' }} /> Apariencia
            </h2>
          </div>
          {THEME_GROUPS.map((group) => (
            <div key={group.title} className="stack" style={{ gap: 'var(--space-2)' }}>
              <div>
                <div className="small" style={{ fontWeight: 600 }}>
                  {group.title}
                </div>
                <div className="xs faint">{group.hint}</div>
              </div>
              <div className="theme-grid" role="radiogroup" aria-label={group.title}>
                {group.themes.map((t) => (
                  <button key={t} role="radio" aria-checked={prefs.theme === t} className="quick-action theme-option" onClick={() => updatePrefs({ theme: t })}>
                    <span
                      aria-hidden
                      style={{ width: 30, height: 30, borderRadius: 9, background: SWATCH[t][0], boxShadow: `inset 0 0 0 1px rgba(128,128,128,.35)`, flex: 'none', position: 'relative' }}
                    >
                      <span style={{ position: 'absolute', right: -3, bottom: -3, width: 12, height: 12, borderRadius: 6, background: SWATCH[t][1], boxShadow: '0 0 0 2px var(--c-surface)' }} />
                    </span>
                    {THEME_LABEL[t]}
                  </button>
                ))}
              </div>
            </div>
          ))}
          <div className="form-grid">
            <div className="field">
              <label htmlFor="font-scale">Tamaño de texto · {Math.round(prefs.fontScale * 100)}%</label>
              <input id="font-scale" type="range" min={0.9} max={1.3} step={0.05} value={prefs.fontScale} onChange={(e) => updatePrefs({ fontScale: Number(e.target.value) })} style={{ accentColor: 'var(--c-accent)' }} />
            </div>
            <div className="field">
              <label htmlFor="motion">Animaciones</label>
              <select id="motion" className="select" value={prefs.reducedMotion} onChange={(e) => updatePrefs({ reducedMotion: e.target.value as typeof prefs.reducedMotion })}>
                <option value="system">Según el sistema</option>
                <option value="off">Reducir movimiento</option>
                <option value="on">Animaciones activadas</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="lang">Idioma</label>
              <select id="lang" className="select" value={prefs.language} disabled>
                <option value="es">Español</option>
              </select>
              <span className="hint">Inglés previsto en una fase posterior.</span>
            </div>
          </div>
        </section>

        <section className="card stack" id="spoilers">
          <div className="card-title" style={{ marginBottom: 0 }}>
            <h2>
              <ShieldCheck size={14} style={{ verticalAlign: '-2px' }} /> Protección contra spoilers
            </h2>
          </div>
          <div className="stack" role="radiogroup" aria-label="Modo anti-spoilers">
            {(Object.keys(SPOILER_MODE_LABEL) as SpoilerMode[]).map((m) => (
              <label key={m} className="checkbox" style={{ alignItems: 'flex-start' }}>
                <input type="radio" name="spoiler" checked={prefs.spoilerMode === m} onChange={() => setMode(m)} style={{ marginTop: 3 }} />
                <span>
                  <strong>{SPOILER_MODE_LABEL[m]}</strong>
                  <br />
                  <span className="small muted">{SPOILER_MODE_HELP[m]}</span>
                </span>
              </label>
            ))}
          </div>
          {prefs.spoilerMode === 'free' && !freeConfirmed && (
            <div className="notice warn">
              <AlertTriangle size={16} />
              <span>
                El modo Libre necesita confirmación en cada sesión. Mientras tanto se aplica el modo Estricto.{' '}
                <button className="btn sm" onClick={() => setMode('free')}>
                  Confirmar
                </button>
              </span>
            </div>
          )}
          <p className="xs faint">
            La protección se aplica en la lógica de datos (búsqueda, Living Codex, prompts para IA), no solo visualmente. Los datos sin referencia o con referencia
            incierta permanecen bloqueados.
          </p>
        </section>

        <section className="card stack">
          <div className="card-title" style={{ marginBottom: 0 }}>
            <h2>Biblioteca y servicios</h2>
          </div>
          <label className="checkbox">
            <input type="checkbox" checked={prefs.metadataProviders.openLibrary} onChange={(e) => updatePrefs({ metadataProviders: { ...prefs.metadataProviders, openLibrary: e.target.checked } })} />
            Buscar metadatos en Open Library
          </label>
          <label className="checkbox">
            <input type="checkbox" checked={prefs.metadataProviders.googleBooks} onChange={(e) => updatePrefs({ metadataProviders: { ...prefs.metadataProviders, googleBooks: e.target.checked } })} />
            Buscar también en Google Books (sin clave, con límites de uso)
          </label>
          <p className="xs faint">Solo se envía el texto que buscas. Puedes desactivar ambos y añadir libros a mano.</p>
          <hr className="divider" style={{ margin: 'var(--space-2) 0' }} />
          <label className="checkbox">
            <input type="checkbox" checked={prefs.showDemo} onChange={(e) => updatePrefs({ showDemo: e.target.checked })} />
            Mostrar datos de demostración
          </label>
          <div className="row wrap">
            {demoPresent ? (
              <button
                className="btn danger"
                onClick={async () => {
                  if (await confirm({ title: 'Eliminar demostración', message: 'Se eliminarán todos los registros de demostración. Tu biblioteca personal no se toca.', confirmLabel: 'Eliminar demo', danger: true }))
                    await run(removeDemo, 'Datos de demostración eliminados');
                }}
              >
                <Trash2 size={16} /> Eliminar datos de demostración
              </button>
            ) : (
              <button className="btn" onClick={() => run(seedDemo, 'Demostración cargada')}>
                Cargar universo de demostración
              </button>
            )}
          </div>
        </section>

        <section className="card stack">
          <div className="card-title" style={{ marginBottom: 0 }}>
            <h2>
              <Database size={14} style={{ verticalAlign: '-2px' }} /> Datos, copias y privacidad
            </h2>
          </div>
          <div className="notice warn">
            <AlertTriangle size={16} />
            <span>
              Tus datos viven <strong>solo en este navegador</strong> (IndexedDB). No se sincronizan entre dispositivos. Borrar los datos del sitio, usar modo privado o,
              en Safari, no abrir la app durante semanas (si no está instalada en la pantalla de inicio) puede eliminarlos. Exporta copias de seguridad con regularidad.
            </span>
          </div>
          <StorageInfo />
          <hr className="divider" style={{ margin: 'var(--space-2) 0' }} />
          <label className="checkbox small">
            <input type="checkbox" checked={includeDemo} onChange={(e) => setIncludeDemo(e.target.checked)} /> Incluir datos de demostración en el backup
          </label>
          <div className="row wrap">
            <button
              className="btn primary"
              onClick={() =>
                run(async () => {
                  const data = await exportAll({ includeDemo });
                  downloadText(`reading-codex-backup-${localDay(new Date())}.json`, JSON.stringify(data), 'application/json');
                }, 'Backup exportado')
              }
            >
              <Download size={16} /> Exportar backup completo (JSON)
            </button>
            <button className="btn" onClick={() => fileRef.current?.click()}>
              <Upload size={16} /> Importar backup
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="application/json,.json"
              hidden
              onChange={(e) => {
                const f = e.target.files?.[0];
                e.target.value = '';
                if (f) void onFile(f);
              }}
            />
          </div>
          <div className="row wrap">
            <button className="btn ghost" onClick={() => run(async () => downloadText(`diario-codex-${localDay(new Date())}.md`, await journalToMarkdown(), 'text/markdown'), 'Diario exportado')}>
              <Download size={16} /> Diario (Markdown)
            </button>
            <button className="btn ghost" onClick={() => run(async () => downloadText(`codex-libros-${localDay(new Date())}.csv`, await booksCsv(), 'text/csv'), 'CSV exportado')}>
              <Download size={16} /> Libros (CSV)
            </button>
            <button className="btn ghost" onClick={() => run(async () => downloadText(`codex-sesiones-${localDay(new Date())}.csv`, await sessionsCsv(), 'text/csv'), 'CSV exportado')}>
              <Download size={16} /> Sesiones (CSV)
            </button>
          </div>
          <hr className="divider" style={{ margin: 'var(--space-2) 0' }} />
          <button
            className="btn danger"
            style={{ alignSelf: 'flex-start' }}
            onClick={async () => {
              const ok = await confirm({
                title: 'Borrar todos los datos',
                message: 'Se eliminarán de este dispositivo tu biblioteca, progreso, diario, Living Codex, sesiones y ajustes. No se puede deshacer.',
                confirmLabel: 'Borrar todo',
                danger: true,
                typeToConfirm: 'BORRAR'
              });
              if (ok) await run(deleteAllData, 'Todos los datos han sido eliminados');
            }}
          >
            <Trash2 size={16} /> Borrar todos mis datos
          </button>
          <p className="xs faint">The Reading Codex no usa cookies, analítica ni servidores propios. Versión {APP_VERSION} · Fase 2 (Living Codex).</p>
        </section>
      </div>

      <Modal
        open={!!analysis}
        onClose={() => setAnalysis(undefined)}
        title="Importar backup"
        footer={
          analysis?.ok ? (
            <>
              <button className="btn ghost" onClick={() => setAnalysis(undefined)}>
                Cancelar
              </button>
              <button className={`btn ${strategy === 'replace' ? 'danger solid' : 'primary'}`} onClick={restore}>
                {strategy === 'replace' ? 'Reemplazar datos' : 'Fusionar'}
              </button>
            </>
          ) : (
            <button className="btn" onClick={() => setAnalysis(undefined)}>
              Cerrar
            </button>
          )
        }
      >
        {analysis && (
          <div className="stack">
            {analysis.ok ? (
              <>
                <p className="small muted">
                  Backup {analysis.backup?.scope === 'book' ? 'de un libro' : 'completo'} del {analysis.backup && new Date(analysis.backup.exportedAt).toLocaleString('es')}
                  {analysis.backup?.includesDemo ? ' (incluye demo)' : ''}.
                </p>
                <dl className="kv">
                  {Object.entries(analysis.counts)
                    .filter(([, n]) => n)
                    .map(([t, n]) => (
                      <div key={t} style={{ display: 'contents' }}>
                        <dt>{t}</dt>
                        <dd className="tabular">{n}</dd>
                      </div>
                    ))}
                </dl>
                {analysis.conflicts > 0 && <p className="small">{analysis.conflicts} registros ya existen aquí.</p>}
                <fieldset className="stack">
                  <legend className="label xs muted">Cómo restaurar</legend>
                  <label className="checkbox">
                    <input type="radio" name="strategy" checked={strategy === 'merge'} onChange={() => setStrategy('merge')} />
                    <span>
                      <strong>Fusionar</strong> <span className="small muted">— añade lo nuevo y conserva la versión más reciente de lo que ya existe.</span>
                    </span>
                  </label>
                  <label className="checkbox">
                    <input type="radio" name="strategy" checked={strategy === 'replace'} onChange={() => setStrategy('replace')} />
                    <span>
                      <strong>Reemplazar</strong> <span className="small muted">— borra todo lo actual y restaura el backup.</span>
                    </span>
                  </label>
                </fieldset>
              </>
            ) : (
              <div className="notice danger">
                <AlertTriangle size={16} />
                <span>No se puede restaurar este archivo. No se ha modificado nada.</span>
              </div>
            )}
            {analysis.errors.length > 0 && (
              <ul className="small error-text" style={{ margin: 0, paddingLeft: 18 }}>
                {analysis.errors.map((e, i) => (
                  <li key={i}>{e}</li>
                ))}
              </ul>
            )}
            {analysis.warnings.length > 0 && (
              <ul className="small muted" style={{ margin: 0, paddingLeft: 18 }}>
                {analysis.warnings.map((w, i) => (
                  <li key={i}>{w}</li>
                ))}
              </ul>
            )}
          </div>
        )}
      </Modal>
    </div>
  );
}
