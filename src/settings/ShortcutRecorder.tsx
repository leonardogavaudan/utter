import { useCallback, useEffect, useId, useRef, useState } from "react";
import { api, events } from "../api";
import type { ShortcutBinding } from "../bindings/ShortcutBinding";
import type { TriggerMode } from "../bindings/TriggerMode";
import { canonicalShortcutKey, captureShortcut, IS_MAC, shortcutKeys } from "../shortcut";
import { useTauriEvent } from "../useTauriEvent";
import { CloseIcon, PlusIcon } from "./Icons";
import { Segmented } from "./Layout";

const MAX_SHORTCUTS = 10;

const TRIGGER_OPTIONS: { value: TriggerMode; label: string }[] = [
  { value: "hold", label: "Hold" },
  { value: "toggle", label: "Toggle" },
];

export function Keys({ shortcut, compact }: { shortcut: string; compact?: boolean }) {
  return (
    <span className={`keys${compact ? " is-compact" : ""}`}>
      {shortcutKeys(shortcut).map((key) => (
        <kbd key={key}>{key}</kbd>
      ))}
    </span>
  );
}

type RecordingTarget = { kind: "existing"; index: number } | { kind: "new"; trigger: TriggerMode };

export function ShortcutList({
  value,
  onChange,
  shortcutError,
}: {
  value: ShortcutBinding[];
  onChange: (shortcuts: ShortcutBinding[]) => void;
  shortcutError: string | null;
}) {
  const [target, setTarget] = useState<RecordingTarget | null>(null);
  const [hint, setHint] = useState<string | null>(null);
  const activeRowRef = useRef<HTMLDivElement | null>(null);
  const groupId = useId();

  const commitCaptured = useCallback(
    (shortcut: string) => {
      if (!target) return;
      const capturedKey = canonicalShortcutKey(shortcut);
      const duplicateIndex = value.findIndex(
        (binding, index) =>
          (target.kind !== "existing" || index !== target.index) && canonicalShortcutKey(binding.keys) === capturedKey,
      );
      if (duplicateIndex !== -1) {
        setHint("That shortcut is already in your list.");
        return;
      }
      setHint(null);
      setTarget(null);
      if (target.kind === "existing") {
        onChange(value.map((binding, index) => (index === target.index ? { ...binding, keys: shortcut } : binding)));
      } else {
        onChange([...value, { keys: shortcut, trigger: target.trigger }]);
      }
    },
    [target, value, onChange],
  );

  useTauriEvent(events.onModifierCaptured, commitCaptured);

  useEffect(() => {
    void api.setShortcutCapture(target !== null);
    return () => {
      void api.setShortcutCapture(false);
    };
  }, [target]);

  useEffect(() => {
    if (!target) return;
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      const capture = captureShortcut(event);
      switch (capture.kind) {
        case "pending":
          return;
        case "invalid":
          setHint(capture.reason);
          return;
        case "cancelled":
          setHint(null);
          setTarget(null);
          return;
        case "captured":
          commitCaptured(capture.shortcut);
      }
    };
    const onPointerDown = (event: PointerEvent) => {
      const row = activeRowRef.current;
      if (row && event.target instanceof Node && !row.contains(event.target)) {
        setHint(null);
        setTarget(null);
      }
    };
    window.addEventListener("keydown", onKeyDown, true);
    window.addEventListener("pointerdown", onPointerDown, true);
    return () => {
      window.removeEventListener("keydown", onKeyDown, true);
      window.removeEventListener("pointerdown", onPointerDown, true);
    };
  }, [target, commitCaptured]);

  const startAdding = () => {
    setHint(null);
    const defaultTrigger: TriggerMode = value.length === 1 && value[0]?.trigger === "hold" ? "toggle" : "hold";
    setTarget({ kind: "new", trigger: defaultTrigger });
  };

  const updateTrigger = (index: number, trigger: TriggerMode) => {
    onChange(value.map((binding, current) => (current === index ? { ...binding, trigger } : binding)));
  };

  const remove = (index: number) => {
    if (value.length <= 1) return;
    setHint(null);
    setTarget((current) => (current?.kind === "existing" && current.index === index ? null : current));
    onChange(value.filter((_, current) => current !== index));
  };

  const canAdd = value.length < MAX_SHORTCUTS && target?.kind !== "new";
  const hasFn = value.some((binding) => canonicalShortcutKey(binding.keys) === "Fn");

  return (
    <div className="shortcut-list">
      <div className="shortcut-rows">
        {value.map((binding, index) => {
          const isRecording = target?.kind === "existing" && target.index === index;
          const modeId = `${groupId}-mode-${index}`;
          return (
            <div
              key={binding.keys}
              ref={isRecording ? activeRowRef : undefined}
              className={`shortcut-row${isRecording ? " is-recording" : ""}`}
            >
              <button
                type="button"
                className={`shortcut-capture${isRecording ? " is-recording" : ""}`}
                aria-label={isRecording ? "Press the new shortcut" : `Change shortcut ${binding.keys}`}
                onClick={() => {
                  setHint(null);
                  setTarget(isRecording ? null : { kind: "existing", index });
                }}
              >
                {isRecording ? <span className="shortcut-prompt">Press keys…</span> : <Keys shortcut={binding.keys} />}
              </button>

              <div className="shortcut-row-actions">
                {isRecording && IS_MAC && !hasFn && (
                  <button type="button" className="fn-quick-button" onClick={() => commitCaptured("Fn")}>
                    Use 🌐 Fn
                  </button>
                )}
                <Segmented<TriggerMode>
                  compact
                  control={{ id: modeId, "aria-labelledby": `${modeId}-label` }}
                  value={binding.trigger}
                  options={TRIGGER_OPTIONS}
                  onChange={(trigger) => updateTrigger(index, trigger)}
                />
                <span className="visually-hidden" id={`${modeId}-label`}>
                  Mode for shortcut {index + 1}
                </span>
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Remove shortcut ${binding.keys}`}
                  title={value.length <= 1 ? "Keep at least one shortcut" : "Remove shortcut"}
                  disabled={value.length <= 1}
                  onClick={() => remove(index)}
                >
                  <CloseIcon />
                </button>
              </div>
            </div>
          );
        })}

        {target?.kind === "new" && (
          <div ref={activeRowRef} className="shortcut-row is-recording">
            <div className="shortcut-capture is-recording" role="status">
              <span className="shortcut-prompt">Press new shortcut…</span>
            </div>
            <div className="shortcut-row-actions">
              {IS_MAC && !hasFn && (
                <button type="button" className="fn-quick-button" onClick={() => commitCaptured("Fn")}>
                  Use 🌐 Fn
                </button>
              )}
              <Segmented<TriggerMode>
                compact
                control={{ id: `${groupId}-new-mode`, "aria-labelledby": `${groupId}-new-mode-label` }}
                value={target.trigger}
                options={TRIGGER_OPTIONS}
                onChange={(trigger) => setTarget({ kind: "new", trigger })}
              />
              <span className="visually-hidden" id={`${groupId}-new-mode-label`}>
                Mode for new shortcut
              </span>
              <button
                type="button"
                className="icon-button"
                aria-label="Cancel adding shortcut"
                onClick={() => {
                  setHint(null);
                  setTarget(null);
                }}
              >
                <CloseIcon />
              </button>
            </div>
          </div>
        )}
      </div>

      <div className="shortcut-footer">
        {canAdd && (
          <button type="button" className="add-shortcut-button" onClick={startAdding}>
            <PlusIcon />
            Add shortcut
          </button>
        )}
        <span className={`field-hint${hint ? " is-error" : ""}`} aria-live="polite">
          {hint ??
            (target
              ? IS_MAC
                ? "Press a key combo, a function key, 🌐 Fn, or a right-hand modifier. Esc cancels."
                : "Press a key combo with a modifier (or a function key). Esc cancels."
              : "Click a shortcut to re-record it. Hold stops on release; Toggle starts and stops on press.")}
        </span>
      </div>

      {shortcutError && (
        <div className="inline-alert is-error" role="alert">
          {shortcutError}. Another app may already use one of your shortcuts.
        </div>
      )}
    </div>
  );
}
