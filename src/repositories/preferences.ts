import { db } from '../db/db';
import type { UserPreferences } from '../domain/types';
import { nowISO } from '../domain/util';

export const DEFAULT_PREFS: UserPreferences = {
  id: 'prefs',
  theme: 'dark-academia',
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

export async function getPrefs(): Promise<UserPreferences> {
  const stored = await db.preferences.get('prefs');
  return { ...DEFAULT_PREFS, ...stored, metadataProviders: { ...DEFAULT_PREFS.metadataProviders, ...stored?.metadataProviders } };
}

export async function updatePrefs(changes: Partial<Omit<UserPreferences, 'id'>>): Promise<void> {
  const current = await getPrefs();
  await db.preferences.put({ ...current, ...changes, id: 'prefs', updatedAt: nowISO() });
}
