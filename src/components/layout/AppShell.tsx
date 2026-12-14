import { useEffect, useState, type ReactNode } from 'react';
import { Link, NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  BarChart3,
  BookMarked,
  BookOpen,
  ChevronLeft,
  Feather,
  Home,
  Library,
  MoreHorizontal,
  PanelLeftClose,
  PanelLeftOpen,
  Search,
  Settings,
  Sparkles,
  WifiOff
} from 'lucide-react';
import { Modal } from '../ui/Modal';
import { getOpenSession } from '../../repositories/sessions';
import { db } from '../../db/db';
import { sessionElapsedMs } from '../../domain/progress';
import { useNow, useOnline } from '../../hooks/useData';

export function Logo({ size = 34 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden>
      <defs>
        <linearGradient id="lg-gold" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#E2C98F" />
          <stop offset="1" stopColor="#A9864A" />
        </linearGradient>
      </defs>
      <circle cx="32" cy="32" r="30" fill="none" stroke="url(#lg-gold)" strokeWidth="1.5" opacity="0.6" />
      <path d="M32 18c-5-4-12-5-18-4v30c6-1 13 0 18 4 5-4 12-5 18-4V14c-6-1-13 0-18 4z" fill="none" stroke="url(#lg-gold)" strokeWidth="2.2" strokeLinejoin="round" />
      <path d="M32 18v30" stroke="url(#lg-gold)" strokeWidth="2" />
      <path d="M32 6l2 5-2 2-2-2z" fill="url(#lg-gold)" />
    </svg>
  );
}

const NAV = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/biblioteca', label: 'Mi biblioteca', icon: Library },
  { to: '/lectura', label: 'Lectura actual', icon: BookOpen },
  { to: '/companero', label: 'Compañero IA', icon: Sparkles },
  { to: '/codice', label: 'Living Codex', icon: BookMarked },
  { to: '/diario', label: 'Diario', icon: Feather },
  { to: '/estadisticas', label: 'Estadísticas', icon: BarChart3 },
  { to: '/ajustes', label: 'Configuración', icon: Settings }
];

const MORE = [
  { to: '/companero', label: 'Compañero IA', icon: Sparkles },
  { to: '/diario', label: 'Diario', icon: Feather },
  { to: '/estadisticas', label: 'Estadísticas', icon: BarChart3 },
  { to: '/buscar', label: 'Buscar', icon: Search },
  { to: '/ajustes', label: 'Configuración', icon: Settings }
];

const COLLAPSE_KEY = 'codex.sidebarCollapsed'; // preferencia pequeña de UI → localStorage

function OpenSessionBanner() {
  const session = useLiveQuery(getOpenSession, []);
  const book = useLiveQuery(async () => (session ? db.books.get(session.bookId) : undefined), [session?.bookId]);
  const now = useNow(1000, session?.state === 'active');
  const location = useLocation();
  if (!session || !book || location.pathname === '/sesion') return null;
  const mins = Math.floor(sessionElapsedMs(session, now) / 60000);
  return (
    <Link to="/sesion" className="session-banner">
      {session.state === 'active' ? <span className="live-dot" aria-hidden /> : null}
      <span className="grow truncate">
        {session.state === 'active' ? 'Sesión en curso' : 'Sesión en pausa'} · <strong>{book.title}</strong>
      </span>
      <span className="tabular muted">{mins} min</span>
    </Link>
  );
}

export function TopBar({ title, back, actions }: { title: string; back?: boolean | string; actions?: ReactNode }) {
  const navigate = useNavigate();
  return (
    <div className="topbar">
      {back ? (
        <button className="icon-btn" aria-label="Volver" onClick={() => (typeof back === 'string' ? navigate(back) : navigate(-1))}>
          <ChevronLeft size={22} />
        </button>
      ) : (
        <Link to="/" className="brand-mini" aria-label="Inicio">
          <Logo size={30} />
        </Link>
      )}
      <h1 className="truncate">{title}</h1>
      {actions}
      <Link to="/buscar" className="icon-btn" aria-label="Búsqueda global">
        <Search size={20} />
      </Link>
    </div>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const [collapsed, setCollapsed] = useState(() => {
    try {
      return localStorage.getItem(COLLAPSE_KEY) === '1';
    } catch {
      return false;
    }
  });
  const [moreOpen, setMoreOpen] = useState(false);
  const online = useOnline();
  const location = useLocation();

  useEffect(() => setMoreOpen(false), [location.pathname]);
  useEffect(() => {
    try {
      localStorage.setItem(COLLAPSE_KEY, collapsed ? '1' : '0');
    } catch {
      /* almacenamiento no disponible: se ignora */
    }
  }, [collapsed]);

  const moreActive = MORE.some((m) => location.pathname.startsWith(m.to));

  return (
    <div className={`shell ${collapsed ? 'collapsed' : ''}`}>
      <a href="#main" className="skip-link">
        Saltar al contenido
      </a>
      <aside className="sidebar" aria-label="Navegación principal">
        <Link to="/" className="brand">
          <Logo />
          <span className="brand-text">
            <strong>READING CODEX</strong>
            <span>Every book opens a world</span>
          </span>
        </Link>
        <nav>
          {NAV.map(({ to, label, icon: Icon, end }) => (
            <NavLink key={to} to={to} end={end} title={collapsed ? label : undefined}>
              <Icon size={20} strokeWidth={1.75} />
              <span className="label">{label}</span>
            </NavLink>
          ))}
        </nav>
        {!online && (
          <div className="row small faint" style={{ padding: '0 12px 12px' }}>
            <WifiOff size={16} /> <span className="label">Sin conexión</span>
          </div>
        )}
        <button className="icon-btn" onClick={() => setCollapsed((c) => !c)} aria-label={collapsed ? 'Expandir menú' : 'Contraer menú'}>
          {collapsed ? <PanelLeftOpen size={20} /> : <PanelLeftClose size={20} />}
        </button>
      </aside>

      <main id="main" className="main" tabIndex={-1}>
        <div className="content">
          {!online && (
            <div className="notice" style={{ marginBottom: 12 }}>
              <WifiOff size={16} /> Sin conexión: tu biblioteca, progreso y diario siguen funcionando. La búsqueda de metadatos no está disponible.
            </div>
          )}
          <OpenSessionBanner />
          {children}
        </div>
      </main>

      <nav className="bottom-nav" aria-label="Navegación principal">
        <NavLink to="/" end>
          <Home size={22} strokeWidth={1.75} />
          Inicio
        </NavLink>
        <NavLink to="/biblioteca">
          <Library size={22} strokeWidth={1.75} />
          Biblioteca
        </NavLink>
        <NavLink to="/lectura">
          <BookOpen size={22} strokeWidth={1.75} />
          Lectura
        </NavLink>
        <NavLink to="/codice">
          <BookMarked size={22} strokeWidth={1.75} />
          Códice
        </NavLink>
        <button className={moreActive ? 'active' : ''} onClick={() => setMoreOpen(true)} aria-haspopup="dialog">
          <MoreHorizontal size={22} strokeWidth={1.75} />
          Más
        </button>
      </nav>

      <Modal open={moreOpen} title="Más" onClose={() => setMoreOpen(false)}>
        <div className="more-grid">
          {MORE.map(({ to, label, icon: Icon }) => (
            <Link key={to} to={to} className="quick-action">
              <Icon size={20} /> {label}
            </Link>
          ))}
        </div>
      </Modal>
    </div>
  );
}
