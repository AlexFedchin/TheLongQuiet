// Key bindings: every game action reads its key from here, so the Controls panel can rebind it (and AZERTY / left-handed
// players can play). Mouse buttons are codes too ('Mouse0' left, 'Mouse2' right), set by the controller on mousedown.
// The arrow keys always move, Escape always pauses, F8 always marks, 1-3 always pick a reply.

export const ACTIONS = [
  { id: 'forward', label: 'Walk forward', def: 'KeyW' },
  { id: 'back', label: 'Walk back', def: 'KeyS' },
  { id: 'left', label: 'Step left', def: 'KeyA' },
  { id: 'right', label: 'Step right', def: 'KeyD' },
  { id: 'run', label: 'Run', def: 'ShiftLeft' },
  { id: 'walk', label: 'Walk slowly', def: 'ControlLeft' },
  { id: 'jump', label: 'Jump', def: 'Space' },
  { id: 'interact', label: 'Interact (hold for repairs)', def: 'KeyE' },
  { id: 'report', label: 'Radio June about it', def: 'KeyR' },
  { id: 'flashlight', label: 'Flashlight', def: 'KeyF' },
  { id: 'glasses', label: 'Field glasses (hold)', def: 'Mouse2' },
  { id: 'map', label: 'Map', def: 'KeyM' },
  { id: 'journal', label: 'Notebook', def: 'KeyJ' },
  { id: 'skip', label: 'Skip line / continue', def: 'Enter' },
];

export const DEFAULT_BINDINGS = Object.fromEntries(ACTIONS.map((a) => [a.id, a.def]));
// the live bindings (one shared object: everything reads K.interact etc. at the moment of the key press)
export const K = { ...DEFAULT_BINDINGS };

export function setBindings(b) {
  Object.assign(K, DEFAULT_BINDINGS, b || {});
}

// is the action's key held? (keys: the controller's pressed-key table)
export const down = (keys, action) => !!keys[K[action]];

const NAMES = {
  Space: 'Space', Enter: 'Enter', NumpadEnter: 'Enter', Tab: 'Tab', Backspace: 'Backspace', Escape: 'Esc',
  ShiftLeft: 'Shift', ShiftRight: 'R-Shift', ControlLeft: 'Ctrl', ControlRight: 'R-Ctrl', AltLeft: 'Alt', AltRight: 'AltGr',
  CapsLock: 'Caps', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Backquote: '`', Minus: '-', Equal: '=',
  BracketLeft: '[', BracketRight: ']', Semicolon: ';', Quote: "'", Backslash: '\\', Comma: ',', Period: '.', Slash: '/',
  Mouse0: 'Left mouse', Mouse1: 'Middle mouse', Mouse2: 'Right mouse', Mouse3: 'Mouse 4', Mouse4: 'Mouse 5',
};
// what to print for a key code: on the prompts, hints and the Controls panel
export function keyName(code) {
  if (!code) return '—';
  if (NAMES[code]) return NAMES[code];
  if (code.startsWith('Key')) return code.slice(3);
  if (code.startsWith('Digit')) return code.slice(5);
  if (code.startsWith('Numpad')) return 'Num ' + code.slice(6);
  return code;
}
// the name of the key an action is on: kn('interact') → 'E'
export const kn = (action) => keyName(K[action]);
// short form for inline "[E]" hints (mouse buttons shortened)
export const kb = (action) => `[${kn(action).replace(' mouse', ' click').replace('Right click', 'RMB').replace('Left click', 'LMB')}]`;

// true when a keydown / mousedown event is this action's key
export const is = (e, action) => e.code === K[action] || (action === 'skip' && e.code === 'NumpadEnter' && K.skip === 'Enter');
