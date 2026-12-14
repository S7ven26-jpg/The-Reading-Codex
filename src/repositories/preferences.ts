import { db } from '../db/db';
import type { UserPreferences } from '../domain/types';
import { nowISO } from '../domain/util';

export const DEFAULT_PREFS: UserPreferences = {
  id: 'prefs',
  theme: 'auto',
  fontScale: 1,
  reducedMotion: 'system',
  language: 'es',
  spoilerMode: 'strict',
  showDemo: true,
  libraryView: 'grid',
  metadataProviders: { openLibrary: true, googleBooks: false },
  comprehensionEnabled: true,
  onboardingDone: false,
  updatedAt: new Date(0).toISOString()
};

/** Versión actual del sistema de diseño (2 = lenguaje premium claro/oscuro). */
export const DESIGN_VERSION = 2;

export async function getPrefs(): Promise<UserPreferences> {
  const stored = await db.preferences.get('prefs');
  // Migración de diseño: quien conservaba el tema por defecto anterior pasa al
  // nuevo tema Automático. Un tema elegido expresamente se respeta.
  if (stored && (stored.designVersion ?? 1) < DESIGN_VERSION) {
    const theme = stored.theme === 'dark-academia' ? 'auto' : stored.theme;
    return { ...DEFAULT_PREFS, ...stored, theme, designVersion: DESIGN_VERSION, metadataProviders: { ...DEFAULT_PREFS.metadataProviders, ...stored.metadataProviders } };
  }
  return { ...DEFAULT_PREFS, ...stored, metadataProviders: { ...DEFAULT_PREFS.metadataProviders, ...stored?.metadataProviders } };
}

export async function updatePrefs(changes: Partial<Omit<UserPreferences, 'id'>>): Promise<void> {
  const current = await getPrefs();
  await db.preferences.put({ ...current, ...changes, id: 'prefs', designVersion: DESIGN_VERSION, updatedAt: nowISO() });
}
