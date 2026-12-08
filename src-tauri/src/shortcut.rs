use std::str::FromStr;
use std::sync::{Mutex, PoisonError};

use tauri::AppHandle;
use tauri_plugin_global_shortcut::{
    Code, GlobalShortcutExt, Shortcut, ShortcutEvent, ShortcutState,
};
use utter_core::settings::{ShortcutBinding, TriggerMode};

use crate::dictation;
use crate::error::{AppError, AppResult};

static ACTIVE_SHORTCUTS: Mutex<Vec<(Shortcut, TriggerMode)>> = Mutex::new(Vec::new());
static ACTIVE_CANCEL_SHORTCUTS: Mutex<Vec<Shortcut>> = Mutex::new(Vec::new());

pub fn parse(shortcut: &str) -> AppResult<Shortcut> {
    Shortcut::from_str(shortcut).map_err(|error| AppError::Shortcut {
        shortcut: shortcut.to_owned(),
        reason: error.to_string(),
    })
}

fn parse_binding(binding: &ShortcutBinding) -> AppResult<(Shortcut, TriggerMode)> {
    let shortcut = parse(&binding.keys)?;
    if shortcut.key == Code::Escape {
        return Err(AppError::Shortcut {
            shortcut: binding.keys.clone(),
            reason: "Escape is reserved for cancelling a dictation".to_owned(),
        });
    }
    Ok((shortcut, binding.trigger))
}

fn parse_bindings(bindings: &[ShortcutBinding]) -> AppResult<Vec<(Shortcut, TriggerMode, String)>> {
    let mut parsed: Vec<(Shortcut, TriggerMode, String)> = Vec::with_capacity(bindings.len());
    for binding in bindings {
        let (shortcut, trigger) = parse_binding(binding)?;
        if parsed.iter().any(|(existing, _, _)| *existing == shortcut) {
            return Err(AppError::Shortcut {
                shortcut: binding.keys.clone(),
                reason: "this shortcut is already assigned".to_owned(),
            });
        }
        parsed.push((shortcut, trigger, binding.keys.clone()));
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
        .map(|(shortcut, _)| *shortcut)
        .filter(|existing| !desired.iter().any(|(next, _, _)| next == existing))
        .collect();
    let to_add: Vec<(Shortcut, &str)> = desired
        .iter()
        .filter(|(next, _, _)| {
            !active.iter().any(|(existing, _)| existing == next) || !shortcuts.is_registered(*next)
        })
        .map(|(next, _, label)| (*next, label.as_str()))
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
        .map(|(shortcut, trigger, _)| (shortcut, trigger))
        .collect();
    Ok(())
}

pub fn sync_best_effort(app: &AppHandle, bindings: &[ShortcutBinding]) -> Option<String> {
    let mut desired: Vec<(Shortcut, TriggerMode, String)> = Vec::new();
    let mut errors: Vec<String> = Vec::new();
    for binding in bindings {
        match parse_binding(binding) {
            Ok((shortcut, trigger)) => {
                if desired.iter().any(|(existing, _, _)| *existing == shortcut) {
                    errors.push(
                        AppError::Shortcut {
                            shortcut: binding.keys.clone(),
                            reason: "this shortcut is already assigned".to_owned(),
                        }
                        .to_string(),
                    );
                } else {
                    desired.push((shortcut, trigger, binding.keys.clone()));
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
        if !desired.iter().any(|(next, _, _)| next == existing) {
            let _ = shortcuts.unregister(*existing);
        }
    }

    let mut next_active = Vec::with_capacity(desired.len());
    for (shortcut, trigger, label) in desired {
        let already_registered = active.iter().any(|(existing, _)| *existing == shortcut)
            && shortcuts.is_registered(shortcut);
        if already_registered {
            next_active.push((shortcut, trigger));
            continue;
        }
        match shortcuts.register(shortcut) {
            Ok(()) => next_active.push((shortcut, trigger)),
            Err(error) => errors.push(
                AppError::Shortcut {
                    shortcut: label,
                    reason: error.to_string(),
                }
                .to_string(),
            ),
        }
    }

    *active = next_active;
    (!errors.is_empty()).then(|| errors.join("; "))
}

pub fn enable_cancel(app: &AppHandle, active_shortcut: Shortcut) {
    let mut cancel = vec![Shortcut::new(None, Code::Escape)];
    if !active_shortcut.mods.is_empty() {
        cancel.push(Shortcut::new(Some(active_shortcut.mods), Code::Escape));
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
    let mode = {
        let active = ACTIVE_SHORTCUTS
            .lock()
            .unwrap_or_else(PoisonError::into_inner);
        active
            .iter()
            .find(|(registered, _)| registered == shortcut)
            .map(|(_, mode)| *mode)
    };
    let Some(mode) = mode else {
        return;
    };
    dictation::handle_shortcut(
        app,
        *shortcut,
        mode,
        event.state() == ShortcutState::Pressed,
    );
}
