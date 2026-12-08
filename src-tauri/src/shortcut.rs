use std::str::FromStr;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::{Mutex, PoisonError};

use tauri::AppHandle;
use tauri_plugin_global_shortcut::{
    Code, GlobalShortcutExt, Shortcut, ShortcutEvent, ShortcutState,
};
use utter_core::settings::{ModifierKey, ShortcutBinding, TriggerMode};
use utter_os::modifier_keys::ModifierEvent;

use crate::dictation::{self, TriggerSource};
use crate::error::{AppError, AppResult};
use crate::events;

static ACTIVE_SHORTCUTS: Mutex<Vec<(TriggerSource, TriggerMode)>> = Mutex::new(Vec::new());
static ACTIVE_CANCEL_SHORTCUTS: Mutex<Vec<Shortcut>> = Mutex::new(Vec::new());
static CAPTURING_SHORTCUT: AtomicBool = AtomicBool::new(false);
static CAPTURE_DIRTY: AtomicBool = AtomicBool::new(false);
static MODIFIER_DIRTY: AtomicBool = AtomicBool::new(false);

pub fn set_capturing(capturing: bool) {
    CAPTURING_SHORTCUT.store(capturing, Ordering::SeqCst);
    CAPTURE_DIRTY.store(false, Ordering::SeqCst);
}

pub fn parse(shortcut: &str) -> AppResult<Shortcut> {
    Shortcut::from_str(shortcut).map_err(|error| AppError::Shortcut {
        shortcut: shortcut.to_owned(),
        reason: error.to_string(),
    })
}

fn parse_binding(binding: &ShortcutBinding) -> AppResult<(TriggerSource, TriggerMode)> {
    if let Some(modifier) = ModifierKey::parse(&binding.keys) {
        #[cfg(target_os = "macos")]
        return Ok((TriggerSource::Modifier(modifier), binding.trigger));
        #[cfg(not(target_os = "macos"))]
        {
            let _ = modifier;
            return Err(AppError::Shortcut {
                shortcut: binding.keys.clone(),
                reason: "modifier-only shortcuts are currently supported on macOS only".to_owned(),
            });
        }
    }
    let shortcut = parse(&binding.keys)?;
    if shortcut.key == Code::Escape {
        return Err(AppError::Shortcut {
            shortcut: binding.keys.clone(),
            reason: "Escape is reserved for cancelling a dictation".to_owned(),
        });
    }
    Ok((TriggerSource::Combo(shortcut), binding.trigger))
}

fn parse_bindings(
    bindings: &[ShortcutBinding],
) -> AppResult<Vec<(TriggerSource, TriggerMode, String)>> {
    let mut parsed: Vec<(TriggerSource, TriggerMode, String)> = Vec::with_capacity(bindings.len());
    for binding in bindings {
        let (source, trigger) = parse_binding(binding)?;
        if parsed.iter().any(|(existing, _, _)| *existing == source) {
            return Err(AppError::Shortcut {
                shortcut: binding.keys.clone(),
                reason: "this shortcut is already assigned".to_owned(),
            });
        }
        parsed.push((source, trigger, binding.keys.clone()));
    }
    Ok(parsed)
}

pub fn register_all(app: &AppHandle, bindings: &[ShortcutBinding]) -> AppResult<()> {
    let desired = parse_bindings(bindings)?;
    let shortcuts = app.global_shortcut();
    let mut active = ACTIVE_SHORTCUTS
        .lock()
        .unwrap_or_else(PoisonError::into_inner);

    let to_remove: Vec<Shortcut> = active
        .iter()
        .filter_map(|(source, _)| match source {
            TriggerSource::Combo(shortcut) => Some(*shortcut),
            TriggerSource::Modifier(_) => None,
        })
        .filter(|existing| {
            !desired
                .iter()
                .any(|(next, _, _)| *next == TriggerSource::Combo(*existing))
        })
        .collect();
    let to_add: Vec<(Shortcut, &str)> = desired
        .iter()
        .filter_map(|(next, _, label)| match next {
            TriggerSource::Combo(shortcut) => Some((*shortcut, label.as_str())),
            TriggerSource::Modifier(_) => None,
        })
        .filter(|(next, _)| {
            !active
                .iter()
                .any(|(existing, _)| *existing == TriggerSource::Combo(*next))
                || !shortcuts.is_registered(*next)
        })
        .collect();

    for shortcut in &to_remove {
        let _ = shortcuts.unregister(*shortcut);
    }

    let mut added: Vec<Shortcut> = Vec::new();
    for (shortcut, label) in to_add {
        if let Err(error) = shortcuts.register(shortcut) {
            for rollback in added {
                let _ = shortcuts.unregister(rollback);
            }
            for previous in &to_remove {
                let _ = shortcuts.register(*previous);
            }
            return Err(AppError::Shortcut {
                shortcut: label.to_owned(),
                reason: error.to_string(),
            });
        }
        added.push(shortcut);
    }

    *active = desired
        .into_iter()
        .map(|(source, trigger, _)| (source, trigger))
        .collect();
    Ok(())
}

pub fn sync_best_effort(app: &AppHandle, bindings: &[ShortcutBinding]) -> Option<String> {
    let mut desired: Vec<(TriggerSource, TriggerMode, String)> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    for binding in bindings {
        match parse_binding(binding) {
            Ok((source, trigger)) => {
                if desired.iter().any(|(existing, _, _)| *existing == source) {
                    errors.push(
                        AppError::Shortcut {
                            shortcut: binding.keys.clone(),
                            reason: "this shortcut is already assigned".to_owned(),
                        }
                        .to_string(),
                    );
                } else {
                    desired.push((source, trigger, binding.keys.clone()));
                }
            }
            Err(error) => errors.push(error.to_string()),
        }
    }

    let shortcuts = app.global_shortcut();
    let mut active = ACTIVE_SHORTCUTS
        .lock()
        .unwrap_or_else(PoisonError::into_inner);

    for (existing, _) in active.iter() {
        if let TriggerSource::Combo(shortcut) = existing
            && !desired.iter().any(|(next, _, _)| next == existing)
        {
            let _ = shortcuts.unregister(*shortcut);
        }
    }

    let mut next_active = Vec::with_capacity(desired.len());
    for (source, trigger, label) in desired {
        match source {
            TriggerSource::Modifier(_) => next_active.push((source, trigger)),
            TriggerSource::Combo(shortcut) => {
                let already_registered = active.iter().any(|(existing, _)| *existing == source)
                    && shortcuts.is_registered(shortcut);
                if already_registered {
                    next_active.push((source, trigger));
                    continue;
                }
                match shortcuts.register(shortcut) {
                    Ok(()) => next_active.push((source, trigger)),
                    Err(error) => errors.push(
                        AppError::Shortcut {
                            shortcut: label,
                            reason: error.to_string(),
                        }
                        .to_string(),
                    ),
                }
            }
        }
    }

    *active = next_active;
    (!errors.is_empty()).then(|| errors.join("; "))
}

pub fn start_modifier_monitor(app: &AppHandle) {
    let app = app.clone();
    utter_os::modifier_keys::start_monitoring(move |event| handle_modifier_event(&app, event));
}

fn handle_modifier_event(app: &AppHandle, event: ModifierEvent) {
    if CAPTURING_SHORTCUT.load(Ordering::SeqCst) {
        match event {
            ModifierEvent::Pressed(_) => CAPTURE_DIRTY.store(false, Ordering::SeqCst),
            ModifierEvent::OtherKeyPressed => CAPTURE_DIRTY.store(true, Ordering::SeqCst),
            ModifierEvent::Released(key) => {
                if !CAPTURE_DIRTY.load(Ordering::SeqCst) {
                    events::modifier_captured(app, key.canonical_name());
                }
            }
        }
        return;
    }

    match event {
        ModifierEvent::OtherKeyPressed => {
            MODIFIER_DIRTY.store(true, Ordering::SeqCst);
            dictation::cancel_if_modifier_hold(app);
        }
        ModifierEvent::Pressed(key) => {
            MODIFIER_DIRTY.store(false, Ordering::SeqCst);
            let source = TriggerSource::Modifier(key);
            if let Some(TriggerMode::Hold) = active_mode_for(source) {
                dictation::handle_shortcut(app, source, TriggerMode::Hold, true);
            }
        }
        ModifierEvent::Released(key) => {
            let source = TriggerSource::Modifier(key);
            let Some(mode) = active_mode_for(source) else {
                return;
            };
            match mode {
                TriggerMode::Hold => {
                    dictation::handle_shortcut(app, source, TriggerMode::Hold, false);
                }
                TriggerMode::Toggle => {
                    if !MODIFIER_DIRTY.load(Ordering::SeqCst) {
                        dictation::handle_shortcut(app, source, TriggerMode::Toggle, true);
                    }
                }
            }
        }
    }
}

fn active_mode_for(source: TriggerSource) -> Option<TriggerMode> {
    let active = ACTIVE_SHORTCUTS
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    active
        .iter()
        .find(|(registered, _)| *registered == source)
        .map(|(_, mode)| *mode)
}

pub fn enable_cancel(app: &AppHandle, source: TriggerSource) {
    let mut cancel = vec![Shortcut::new(None, Code::Escape)];
    if let TriggerSource::Combo(shortcut) = source
        && !shortcut.mods.is_empty()
    {
        cancel.push(Shortcut::new(Some(shortcut.mods), Code::Escape));
    }
    let mut active = ACTIVE_CANCEL_SHORTCUTS
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    for shortcut in cancel {
        match app.global_shortcut().register(shortcut) {
            Ok(()) => active.push(shortcut),
            Err(error) => log::warn!("{shortcut} will not cancel this dictation: {error}"),
        }
    }
}

pub fn disable_cancel(app: &AppHandle) {
    let mut active = ACTIVE_CANCEL_SHORTCUTS
        .lock()
        .unwrap_or_else(PoisonError::into_inner);
    for shortcut in active.drain(..) {
        let _ = app.global_shortcut().unregister(shortcut);
    }
}

pub fn handle(app: &AppHandle, shortcut: &Shortcut, event: ShortcutEvent) {
    if shortcut.key == Code::Escape {
        if event.state() == ShortcutState::Pressed {
            dictation::cancel(app);
        }
        return;
    }
    let source = TriggerSource::Combo(*shortcut);
    let Some(mode) = active_mode_for(source) else {
        return;
    };
    dictation::handle_shortcut(app, source, mode, event.state() == ShortcutState::Pressed);
}
