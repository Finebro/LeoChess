import type { Audience } from '@sevenchess/content';
import { uuidv7 } from '@sevenchess/progress';
import { create } from 'zustand';

/**
 * Profiles on this device. A parent account with child profiles comes with sync (Supabase, see ADR 0005);
 * until then profiles are local and every event already carries its profile id, so nothing changes later.
 */
export type ProfileKind = 'kid' | 'adult';
export type ThemePref = 'auto' | 'light' | 'dark';
/** The look of the whole app: an animal teacher's world (more animals will come) or a calm classic one. */
export type Skin = 'leo' | 'classic';
export const SKINS: readonly Skin[] = ['leo', 'classic'];

export interface Profile {
  id: string;
  name: string;
  kind: ProfileKind;
}

export const audienceOf = (p: Profile): Audience => (p.kind === 'kid' ? 'kids' : 'full');

interface ProfilesState {
  profiles: Profile[];
  activeId: string;
  theme: ThemePref;
  skin: Skin;
  /** Sounds of moves and results (on by default). */
  sound: boolean;
  add(name: string, kind: ProfileKind): void;
  update(id: string, patch: Partial<Omit<Profile, 'id'>>): void;
  select(id: string): void;
  setTheme(t: ThemePref): void;
  setSkin(s: Skin): void;
  setSound(on: boolean): void;
}

const KEY = 'sevenchess.profiles';
const UI_KEY = 'sevenchess.ui';

function read<T>(key: string): Partial<T> {
  try {
    return JSON.parse(localStorage.getItem(key) ?? '{}') as Partial<T>;
  } catch {
    return {};
  }
}
function write(key: string, v: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* private mode: works for this visit */
  }
}

function initial(): Pick<ProfilesState, 'profiles' | 'activeId' | 'theme' | 'skin' | 'sound'> {
  const saved = read<{ profiles: Profile[]; activeId: string }>(KEY);
  const profiles = saved.profiles?.length
    ? saved.profiles
    : [{ id: uuidv7(), name: 'Ліза', kind: 'kid' as const }];
  const activeId = profiles.some((p) => p.id === saved.activeId)
    ? (saved.activeId as string)
    : (profiles[0] as Profile).id;
  const ui = read<{ theme: ThemePref; skin: Skin; sound: boolean }>(UI_KEY);
  const skin = SKINS.includes(ui.skin as Skin) ? (ui.skin as Skin) : 'leo';
  return { profiles, activeId, theme: ui.theme ?? 'auto', skin, sound: ui.sound ?? true };
}

export const useProfiles = create<ProfilesState>((set, get) => ({
  ...initial(),
  add(name, kind) {
    const p: Profile = { id: uuidv7(), name: name.trim() || '…', kind };
    set({ profiles: [...get().profiles, p], activeId: p.id });
  },
  update(id, patch) {
    set({ profiles: get().profiles.map((p) => (p.id === id ? { ...p, ...patch } : p)) });
  },
  select(id) {
    if (get().profiles.some((p) => p.id === id)) set({ activeId: id });
  },
  setTheme(theme) {
    set({ theme });
  },
  setSkin(skin) {
    set({ skin });
  },
  setSound(sound) {
    set({ sound });
  },
}));

const persist = (s: ProfilesState) => {
  write(KEY, { profiles: s.profiles, activeId: s.activeId });
  write(UI_KEY, { theme: s.theme, skin: s.skin, sound: s.sound });
};
// Saved at once too: a first-visit profile must keep its id, or its progress would be orphaned on reload.
persist(useProfiles.getState());
useProfiles.subscribe(persist);

export const activeProfile = (s: Pick<ProfilesState, 'profiles' | 'activeId'>): Profile =>
  s.profiles.find((p) => p.id === s.activeId) ?? (s.profiles[0] as Profile);
