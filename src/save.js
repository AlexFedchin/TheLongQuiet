// Save slots + settings. Uses the Electron bridge when available, localStorage otherwise.
const N = window.lqNative;
const LS = 'longquiet.';

export const SLOTS = [
  { slot: 'auto', label: 'Autosave (start of day)', readonly: true },
  { slot: 'checkpoint', label: 'Checkpoint (latest task)', readonly: true },
  { slot: 'slot1', label: 'Slot 1' },
  { slot: 'slot2', label: 'Slot 2' },
  { slot: 'slot3', label: 'Slot 3' },
];

export async function listSaves() {
  let found = [];
  if (N) found = await N.listSaves();
  else {
    for (const s of SLOTS) {
      const raw = localStorage.getItem(LS + 'save.' + s.slot);
      if (raw) try { found.push({ slot: s.slot, meta: JSON.parse(raw).meta }); } catch { /* ignore */ }
    }
  }
  return SLOTS.map((s) => ({ ...s, meta: (found.find((f) => f.slot === s.slot) || {}).meta || null }));
}

export async function writeSave(slot, data) {
  if (N) return N.writeSave(slot, data);
  localStorage.setItem(LS + 'save.' + slot, JSON.stringify(data));
  return true;
}

export async function readSave(slot) {
  if (N) return N.readSave(slot);
  const raw = localStorage.getItem(LS + 'save.' + slot);
  return raw ? JSON.parse(raw) : null;
}

export async function latestSave() {
  const all = await listSaves();
  return all.filter((s) => s.meta).sort((a, b) => b.meta.savedAt - a.meta.savedAt)[0] || null;
}

export const DEFAULT_SETTINGS = {
  quality: 'high', fov: 72, sensitivity: 1, invertY: false, headBob: true, marker: true, fullscreen: true, toggleRun: false, navigation: 'guided', bindings: null, completed: false, endings: [],
  master: 0.85, music: 0.6, ambience: 0.85, sfx: 0.9, voice: 0.45,
};

export async function loadSettings() {
  let s = null;
  if (N) s = await N.readSettings();
  else try { s = JSON.parse(localStorage.getItem(LS + 'settings')); } catch { s = null; }
  return { ...DEFAULT_SETTINGS, ...(s || {}) };
}

export async function saveSettings(s) {
  if (N) return N.writeSettings(s);
  localStorage.setItem(LS + 'settings', JSON.stringify(s));
}
