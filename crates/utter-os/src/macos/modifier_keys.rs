use std::ptr::NonNull;
use std::sync::Arc;
use std::sync::atomic::{AtomicU8, Ordering};

use block2::RcBlock;
use objc2_app_kit::{NSEvent, NSEventMask, NSEventModifierFlags, NSEventType};
use utter_core::settings::ModifierKey;

use crate::modifier_keys::ModifierEvent;

const KEYCODE_FN: u16 = 63;
const KEYCODE_RIGHT_ALT: u16 = 61;
const KEYCODE_RIGHT_SUPER: u16 = 54;
const KEYCODE_RIGHT_CONTROL: u16 = 62;
const KEYCODE_RIGHT_SHIFT: u16 = 60;

const BIT_FN: u8 = 1 << 0;
const BIT_RIGHT_ALT: u8 = 1 << 1;
const BIT_RIGHT_SUPER: u8 = 1 << 2;
const BIT_RIGHT_CONTROL: u8 = 1 << 3;
const BIT_RIGHT_SHIFT: u8 = 1 << 4;

fn standard_modifiers() -> NSEventModifierFlags {
    NSEventModifierFlags::Shift
        | NSEventModifierFlags::Control
        | NSEventModifierFlags::Option
        | NSEventModifierFlags::Command
}

fn lookup_tracked_key(key_code: u16) -> Option<(ModifierKey, NSEventModifierFlags, u8)> {
    match key_code {
        KEYCODE_FN => Some((ModifierKey::Fn, NSEventModifierFlags::Function, BIT_FN)),
        KEYCODE_RIGHT_ALT => Some((
            ModifierKey::RightAlt,
            NSEventModifierFlags::Option,
            BIT_RIGHT_ALT,
        )),
        KEYCODE_RIGHT_SUPER => Some((
            ModifierKey::RightSuper,
            NSEventModifierFlags::Command,
            BIT_RIGHT_SUPER,
        )),
        KEYCODE_RIGHT_CONTROL => Some((
            ModifierKey::RightControl,
            NSEventModifierFlags::Control,
            BIT_RIGHT_CONTROL,
        )),
        KEYCODE_RIGHT_SHIFT => Some((
            ModifierKey::RightShift,
            NSEventModifierFlags::Shift,
            BIT_RIGHT_SHIFT,
        )),
        _ => None,
    }
}

fn process_event(
    event: &NSEvent,
    pressed_mask: &AtomicU8,
    handler: &(dyn Fn(ModifierEvent) + Send + Sync),
) {
    match event.r#type() {
        NSEventType::KeyDown => {
            if pressed_mask.load(Ordering::Relaxed) != 0 {
                handler(ModifierEvent::OtherKeyPressed);
            }
        }
        NSEventType::FlagsChanged => {
            let key_code = event.keyCode();
            let flags = event.modifierFlags();
            let Some((key, expected_flag, bit)) = lookup_tracked_key(key_code) else {
                if pressed_mask.load(Ordering::Relaxed) != 0 {
                    handler(ModifierEvent::OtherKeyPressed);
                }
                return;
            };
            let is_down = flags.contains(expected_flag);
            if is_down {
                let other_mods = (flags & standard_modifiers()) - expected_flag;
                if !other_mods.is_empty() {
                    if pressed_mask.load(Ordering::Relaxed) != 0 {
                        handler(ModifierEvent::OtherKeyPressed);
                    }
                    return;
                }
                if (pressed_mask.fetch_or(bit, Ordering::SeqCst) & bit) == 0 {
                    handler(ModifierEvent::Pressed(key));
                }
            } else if (pressed_mask.fetch_and(!bit, Ordering::SeqCst) & bit) != 0 {
                handler(ModifierEvent::Released(key));
            }
        }
        _ => {}
    }
}

pub(crate) fn start_monitoring(handler: impl Fn(ModifierEvent) + Send + Sync + 'static) {
    let handler: Arc<dyn Fn(ModifierEvent) + Send + Sync> = Arc::new(handler);
    let pressed_mask = Arc::new(AtomicU8::new(0));
    let mask = NSEventMask::FlagsChanged | NSEventMask::KeyDown;

    let global_handler = Arc::clone(&handler);
    let global_pressed = Arc::clone(&pressed_mask);
    let global_block = RcBlock::new(move |event: NonNull<NSEvent>| {
        let event = unsafe { event.as_ref() };
        process_event(event, &global_pressed, global_handler.as_ref());
    });
    if let Some(monitor) =
        NSEvent::addGlobalMonitorForEventsMatchingMask_handler(mask, &global_block)
    {
        std::mem::forget(monitor);
    }

    let local_handler = handler;
    let local_pressed = pressed_mask;
    let local_block = RcBlock::new(move |event: NonNull<NSEvent>| -> *mut NSEvent {
        let event_ref = unsafe { event.as_ref() };
        process_event(event_ref, &local_pressed, local_handler.as_ref());
        event.as_ptr()
    });
    if let Some(monitor) =
        unsafe { NSEvent::addLocalMonitorForEventsMatchingMask_handler(mask, &local_block) }
    {
        std::mem::forget(monitor);
    }
}
