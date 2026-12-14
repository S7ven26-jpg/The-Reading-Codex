import { lazy, Suspense, useEffect } from 'react';
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AppStateProvider } from './AppState';
import { AppShell } from '../components/layout/AppShell';
import { Skeleton } from '../components/ui';
import { usePrefs } from '../hooks/useData';
import { UpdatePrompt } from './UpdatePrompt';
import { Dashboard } from '../features/dashboard/Dashboard';
import { ErrorBoundary } from './ErrorBoundary';

// División de código: cada módulo se descarga solo cuando se visita.
const LibraryPage = lazy(() => import('../features/library/LibraryPage'));
const AddBookPage = lazy(() => import('../features/library/AddBookPage'));
const BookPage = lazy(() => import('../features/book/BookPage'));
const EditBookPage = lazy(() => import('../features/library/EditBookPage'));
const CurrentReading = lazy(() => import('../features/book/CurrentReading'));
const SessionPage = lazy(() => import('../features/session/SessionPage'));
const JournalPage = lazy(() => import('../features/journal/JournalPage'));
const JournalEntryPage = lazy(() => import('../features/journal/JournalEntryPage'));
const CodexPage = lazy(() => import('../features/codex/CodexPage'));
const EntityPage = lazy(() => import('../features/codex/EntityPage'));
const CompanionPage = lazy(() => import('../features/companion/CompanionPage'));
const StatsPage = lazy(() => import('../features/stats/StatsPage'));
const SettingsPage = lazy(() => import('../features/settings/SettingsPage'));
const SearchPage = lazy(() => import('../features/search/SearchPage'));

function ThemeSync() {
  const prefs = usePrefs();
  useEffect(() => {
    const root = document.documentElement;
    root.dataset.theme = prefs.theme;
    root.style.setProperty('--font-scale', String(prefs.fontScale));
    if (prefs.reducedMotion === 'system') delete root.dataset.motion;
    else root.dataset.motion = prefs.reducedMotion;
    root.lang = prefs.language;
    // Color de la barra del navegador/sistema: se actualiza también si cambia el modo del sistema.
    const syncMeta = () => {
      const bg = getComputedStyle(root).getPropertyValue('--c-bg').trim();
      if (!bg) return;
      document.querySelectorAll('meta[name="theme-color"]').forEach((meta) => {
        meta.removeAttribute('media');
        meta.setAttribute('content', bg);
      });
    };
    syncMeta();
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    mq?.addEventListener?.('change', syncMeta);
    return () => mq?.removeEventListener?.('change', syncMeta);
  }, [prefs.theme, prefs.fontScale, prefs.reducedMotion, prefs.language]);
  return null;
}

function PageFallback() {
  return (
    <div className="stack" aria-busy="true" aria-label="Cargando">
      <Skeleton height={36} width="45%" />
      <Skeleton height={160} />
      <Skeleton height={120} />
    </div>
  );
}

export function App() {
  return (
    <AppStateProvider>
      <ThemeSync />
      <HashRouter>
        <AppShell>
          <ErrorBoundary>
            <Suspense fallback={<PageFallback />}>
              <Routes>
                <Route path="/" element={<Dashboard />} />
                <Route path="/biblioteca" element={<LibraryPage />} />
                <Route path="/biblioteca/nuevo" element={<AddBookPage />} />
                <Route path="/libro/:id" element={<BookPage />} />
                <Route path="/libro/:id/:tab" element={<BookPage />} />
                <Route path="/libro/:id/editar" element={<EditBookPage />} />
                <Route path="/lectura" element={<CurrentReading />} />
                <Route path="/sesion" element={<SessionPage />} />
                <Route path="/diario" element={<JournalPage />} />
                <Route path="/diario/nuevo" element={<JournalEntryPage />} />
                <Route path="/diario/:entryId" element={<JournalEntryPage />} />
                <Route path="/codice" element={<CodexPage />} />
                <Route path="/codice/:entityId" element={<EntityPage />} />
                <Route path="/companero" element={<CompanionPage />} />
                <Route path="/estadisticas" element={<StatsPage />} />
                <Route path="/ajustes" element={<SettingsPage />} />
                <Route path="/buscar" element={<SearchPage />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </Suspense>
          </ErrorBoundary>
        </AppShell>
      </HashRouter>
      <UpdatePrompt />
    </AppStateProvider>
  );
}
