import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { Columns2, Plus, Search, Users } from 'lucide-react';
import { DemoBadge, EmptyState, Skeleton } from '../../../components/ui';
import { Modal } from '../../../components/ui/Modal';
import { FACT_FIELD_LABEL, IMPORTANCE_LABEL } from '../../../domain/labels';
import type { ID, Importance } from '../../../domain/types';
import { discoveryLabel, latestFact } from '../../../domain/codexViews';
import { normalizeKey } from '../../../domain/util';
import { useBlobUrl } from '../../../hooks/useData';
import type { AuthorizedEntityView } from '../../../repositories/codex';
import { AddEntityDialog } from '../shared';
import { useCodexScope, type CodexScope } from '../useCodex';
import { ChapterFilter } from './ChapterFilter';

export function Portrait({ view, size = 64 }: { view: AuthorizedEntityView; size?: number }) {
  const url = useBlobUrl(view.entity.portraitBlobId);
  return url ? (
    <img src={url} alt={`Retrato de ${view.entity.name}`} className="portrait" style={{ width: size, height: size }} />
  ) : (
    <span className="monogram" style={{ width: size, height: size, fontSize: size * 0.4 }} aria-hidden>
      {view.entity.name.charAt(0)}
    </span>
  );
}

function affiliationOf(v: AuthorizedEntityView, scope: CodexScope): string | undefined {
  return latestFact(v, 'member-of', scope.idx)?.value ?? latestFact(v, 'affiliation', scope.idx)?.value;
}

function CharacterCard({ v, scope, selectable, selected, onSelect }: { v: AuthorizedEntityView; scope: CodexScope; selectable: boolean; selected: boolean; onSelect: () => void }) {
  const portraitUrl = useBlobUrl(v.entity.portraitBlobId);
  const role = latestFact(v, 'occupation', scope.idx)?.value ?? affiliationOf(v, scope);
  const aliases = v.facts.filter((f) => f.field === 'alias').map((f) => f.value);
  const body = (
    <>
      <div className="character-art">
        {portraitUrl ? <img src={portraitUrl} alt="" /> : <span className="character-initial">{v.entity.name.charAt(0)}</span>}
        {portraitUrl && v.entity.portraitIsInterpretation !== false && <span className="art-tag">Interpretación</span>}
      </div>
      <div className="stack" style={{ gap: 4, padding: 'var(--space-4)' }}>
        <div className="row between" style={{ gap: 6 }}>
          <strong className="title-serif truncate" style={{ fontSize: 'var(--text-lg)' }}>
            {v.entity.name}
          </strong>
          {v.entity.isDemo && <DemoBadge />}
        </div>
        {role && <span className="small muted truncate">{role}</span>}
        {aliases.length > 0 && <span className="xs faint truncate">Alias: {aliases.join(', ')}</span>}
        <span className="row" style={{ gap: 6, marginTop: 4 }}>
          {v.entity.importance && <span className="badge">{IMPORTANCE_LABEL[v.entity.importance]}</span>}
          <span className="xs faint">{v.relationships.length} relaciones</span>
        </span>
      </div>
    </>
  );
  return selectable ? (
    <button className={`character-card ${selected ? 'selected' : ''}`} aria-pressed={selected} onClick={onSelect}>
      {body}
    </button>
  ) : (
    <Link to={`/codice/${v.entity.id}`} className="character-card">
      {body}
    </Link>
  );
}

const COMPARE_FIELDS = ['description', 'alias', 'occupation', 'affiliation', 'member-of', 'located-at', 'ability', 'motivation', 'origin'];

function CompareDialog({ ids, scope, onClose }: { ids: ID[]; scope: CodexScope; onClose: () => void }) {
  const views = ids.map((id) => scope.byId.get(id)).filter(Boolean) as AuthorizedEntityView[];
  return (
    <Modal open={views.length > 1} onClose={onClose} title="Comparar personajes" wide>
      <div style={{ overflowX: 'auto' }}>
        <table className="compare-table">
          <thead>
            <tr>
              <th />
              {views.map((v) => (
                <th key={v.entity.id}>
                  <div className="stack" style={{ alignItems: 'center', gap: 6 }}>
                    <Portrait view={v} size={56} />
                    <Link to={`/codice/${v.entity.id}`}>{v.entity.name}</Link>
                  </div>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr>
              <th>Primera aparición</th>
              {views.map((v) => (
                <td key={v.entity.id}>{discoveryLabel(v.entity.discovery, scope.idx)}</td>
              ))}
            </tr>
            <tr>
              <th>Importancia</th>
              {views.map((v) => (
                <td key={v.entity.id}>{v.entity.importance ? IMPORTANCE_LABEL[v.entity.importance] : '—'}</td>
              ))}
            </tr>
            {COMPARE_FIELDS.filter((f) => views.some((v) => v.facts.some((x) => x.field === f))).map((f) => (
              <tr key={f}>
                <th>{FACT_FIELD_LABEL[f] ?? f}</th>
                {views.map((v) => (
                  <td key={v.entity.id}>
                    {v.facts
                      .filter((x) => x.field === f)
                      .map((x) => (x.refEntityId ? scope.byId.get(x.refEntityId)?.entity.name ?? x.value : x.value))
                      .join(' · ') || '—'}
                  </td>
                ))}
              </tr>
            ))}
            <tr>
              <th>Relaciones</th>
              {views.map((v) => (
                <td key={v.entity.id}>{v.relationships.map((r) => r.other.name).join(', ') || '—'}</td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <p className="xs faint" style={{ marginTop: 'var(--space-4)' }}>
        Solo se comparan datos ya descubiertos.
      </p>
    </Modal>
  );
}

export function CharactersView({ bookId }: { bookId?: ID }) {
  const [maxOrder, setMaxOrder] = useState<number | null>(null);
  const scope = useCodexScope(bookId, maxOrder);
  const [query, setQuery] = useState('');
  const [importance, setImportance] = useState<Importance | ''>('');
  const [affiliation, setAffiliation] = useState('');
  const [comparing, setComparing] = useState(false);
  const [picked, setPicked] = useState<ID[]>([]);
  const [compareOpen, setCompareOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const characters = useMemo(() => scope.views.filter((v) => v.entity.kind === 'character'), [scope.views]);
  const affiliations = useMemo(() => Array.from(new Set(characters.map((v) => affiliationOf(v, scope)).filter(Boolean) as string[])).sort(), [characters, scope]);
  const filtered = characters
    .filter((v) => !importance || v.entity.importance === importance)
    .filter((v) => !affiliation || affiliationOf(v, scope) === affiliation)
    .filter((v) => !query || normalizeKey([v.entity.name, ...v.facts.map((f) => f.value)].join(' ')).includes(normalizeKey(query)))
    .sort((a, b) => ['main', 'secondary', 'minor', undefined].indexOf(a.entity.importance) - ['main', 'secondary', 'minor', undefined].indexOf(b.entity.importance) || a.entity.name.localeCompare(b.entity.name));

  if (!scope.ready) return <Skeleton height={300} />;

  return (
    <div className="stack">
      <div className="toolbar" style={{ marginBottom: 0 }}>
        <div className="search-input">
          <Search size={18} />
          <input className="input" type="search" placeholder="Buscar personaje…" aria-label="Buscar personaje" value={query} onChange={(e) => setQuery(e.target.value)} />
        </div>
        <ChapterFilter bookId={bookId} value={maxOrder} onChange={setMaxOrder} />
        {affiliations.length > 0 && (
          <select className="select" style={{ width: 'auto', minHeight: 40, borderRadius: 999 }} aria-label="Afiliación" value={affiliation} onChange={(e) => setAffiliation(e.target.value)}>
            <option value="">Todas las afiliaciones</option>
            {affiliations.map((a) => (
              <option key={a}>{a}</option>
            ))}
          </select>
        )}
      </div>
      <div className="row wrap">
        <div className="chips" role="group" aria-label="Importancia">
          <button className="chip" aria-pressed={!importance} onClick={() => setImportance('')}>
            Todos
          </button>
          {(Object.keys(IMPORTANCE_LABEL) as Importance[]).map((k) => (
            <button key={k} className="chip" aria-pressed={importance === k} onClick={() => setImportance(k)}>
              {IMPORTANCE_LABEL[k]}
            </button>
          ))}
        </div>
        <span className="grow" />
        <button
          className="btn sm"
          aria-pressed={comparing}
          onClick={() => {
            setComparing((c) => !c);
            setPicked([]);
          }}
        >
          <Columns2 size={14} /> {comparing ? 'Cancelar' : 'Comparar'}
        </button>
        {comparing && (
          <button className="btn sm primary" disabled={picked.length < 2} onClick={() => setCompareOpen(true)}>
            Comparar {picked.length}/3
          </button>
        )}
        <button className="btn sm" onClick={() => setAddOpen(true)}>
          <Plus size={14} /> Personaje
        </button>
      </div>
      {comparing && <p className="xs faint">Selecciona de 2 a 3 personajes.</p>}

      {filtered.length === 0 ? (
        <EmptyState icon={<Users />} title={characters.length ? 'Sin resultados' : 'Aún no hay personajes descubiertos'}>
          Los personajes aparecen a medida que los registras y los descubres en tu lectura.
        </EmptyState>
      ) : (
        <div className="character-grid">
          {filtered.map((v) => (
            <CharacterCard
              key={v.entity.id}
              v={v}
              scope={scope}
              selectable={comparing}
              selected={picked.includes(v.entity.id)}
              onSelect={() => setPicked((p) => (p.includes(v.entity.id) ? p.filter((x) => x !== v.entity.id) : p.length >= 3 ? p : [...p, v.entity.id]))}
            />
          ))}
        </div>
      )}
      {compareOpen && <CompareDialog ids={picked} scope={scope} onClose={() => setCompareOpen(false)} />}
      <AddEntityDialog open={addOpen} onClose={() => setAddOpen(false)} defaultBookId={bookId} defaultKind="character" />
    </div>
  );
}
