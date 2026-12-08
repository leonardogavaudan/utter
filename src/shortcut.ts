const MODIFIERS = ["Control", "Alt", "Shift", "Super"] as const;

export const IS_MAC = navigator.userAgent.includes("Mac");

const MODIFIER_ALIASES: Record<string, (typeof MODIFIERS)[number]> = {
  control: "Control",
  ctrl: "Control",
  alt: "Alt",
  option: "Alt",
  shift: "Shift",
  super: "Super",
  cmd: "Super",
  command: "Super",
  meta: "Super",
  cmdorctrl: IS_MAC ? "Super" : "Control",
};

const SOLO_MODIFIER_ALIASES: Record<string, string> = {
  fn: "Fn",
  globe: "Fn",
  rightalt: "RightAlt",
  rightoption: "RightAlt",
  rightsuper: "RightSuper",
  rightcommand: "RightSuper",
  rightmeta: "RightSuper",
  rightcontrol: "RightControl",
  rightctrl: "RightControl",
  rightshift: "RightShift",
};

const SOLO_MODIFIER_LABELS: Record<string, string> = {
  Fn: IS_MAC ? "🌐 Fn" : "Fn",
  RightAlt: IS_MAC ? "Right ⌥" : "Right Alt",
  RightSuper: IS_MAC ? "Right ⌘" : "Right Win",
  RightControl: IS_MAC ? "Right ⌃" : "Right Ctrl",
  RightShift: IS_MAC ? "Right ⇧" : "Right Shift",
};

const MAC_SYMBOLS: Record<(typeof MODIFIERS)[number], string> = {
  Control: "⌃",
  Alt: "⌥",
  Shift: "⇧",
  Super: "⌘",
};

const OTHER_LABELS: Record<(typeof MODIFIERS)[number], string> = {
  Control: "Ctrl",
  Alt: "Alt",
  Shift: "Shift",
  Super: "Win",
};

const KEY_LABELS: Record<string, string> = {
  Space: "Space",
  Enter: "↩",
  Tab: "⇥",
  Backspace: "⌫",
  Delete: "⌦",
  ArrowUp: "↑",
  ArrowDown: "↓",
  ArrowLeft: "←",
  ArrowRight: "→",
  Backquote: "`",
  Minus: "-",
  Equal: "=",
  BracketLeft: "[",
  BracketRight: "]",
  Backslash: "\\",
  Semicolon: ";",
  Quote: "'",
  Comma: ",",
  Period: ".",
  Slash: "/",
};

const MODIFIER_CODES = new Set([
  "ShiftLeft",
  "ShiftRight",
  "ControlLeft",
  "ControlRight",
  "AltLeft",
  "AltRight",
  "MetaLeft",
  "MetaRight",
  "Fn",
  "CapsLock",
]);

export function shortcutKeys(shortcut: string): string[] {
  const solo = SOLO_MODIFIER_ALIASES[shortcut.trim().toLowerCase()];
  if (solo) return [SOLO_MODIFIER_LABELS[solo] ?? solo];
  return shortcut
    .split("+")
    .map((part) => part.trim())
    .filter(Boolean)
    .map((part) => {
      const modifier = MODIFIER_ALIASES[part.toLowerCase()];
      if (modifier) return IS_MAC ? MAC_SYMBOLS[modifier] : OTHER_LABELS[modifier];
      return keyLabel(part);
    });
}

export function canonicalShortcutKey(shortcut: string): string {
  const solo = SOLO_MODIFIER_ALIASES[shortcut.trim().toLowerCase()];
  if (solo) return solo;
  const mods = new Set<(typeof MODIFIERS)[number]>();
  const keys: string[] = [];
  for (const raw of shortcut.split("+")) {
    const part = raw.trim();
    if (!part) continue;
    const modifier = MODIFIER_ALIASES[part.toLowerCase()];
    if (modifier) {
      mods.add(modifier);
    } else {
      keys.push(part.toLowerCase());
    }
  }
  const orderedMods = MODIFIERS.filter((modifier) => mods.has(modifier));
  return [...orderedMods, ...keys].join("+");
}

function keyLabel(code: string): string {
  const mapped = KEY_LABELS[code];
  if (mapped) return mapped;
  if (/^Key[A-Z]$/.test(code)) return code.slice(3);
  if (/^Digit\d$/.test(code)) return code.slice(5);
  return code.replace(/^Arrow/, "").replace(/^Numpad/, "Num ");
}

export type ShortcutCapture =
  | { kind: "pending" }
  | { kind: "cancelled" }
  | { kind: "invalid"; reason: string }
  | { kind: "captured"; shortcut: string };

export function captureShortcut(event: KeyboardEvent): ShortcutCapture {
  if (MODIFIER_CODES.has(event.code)) return { kind: "pending" };
  const modifiers = MODIFIERS.filter(
    (modifier) =>
      ({
        Control: event.ctrlKey,
        Alt: event.altKey,
        Shift: event.shiftKey,
        Super: event.metaKey,
      })[modifier],
  );
  if (event.code === "Escape" && modifiers.length === 0) return { kind: "cancelled" };
  if (event.code === "Escape") {
    return { kind: "invalid", reason: "Escape is reserved for cancelling a dictation." };
  }
  const isFunctionKey = /^F\d{1,2}$/.test(event.code);
  if (modifiers.length === 0 && !isFunctionKey) {
    return { kind: "invalid", reason: "Add a modifier such as ⌥ or ⌃, use 🌐 Fn, or press a function key." };
  }
  return { kind: "captured", shortcut: [...modifiers, event.code].join("+") };
}
