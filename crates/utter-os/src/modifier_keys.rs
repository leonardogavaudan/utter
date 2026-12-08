use utter_core::settings::ModifierKey;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum ModifierEvent {
    Pressed(ModifierKey),
    Released(ModifierKey),
    OtherKeyPressed,
}

#[cfg(target_os = "macos")]
pub fn start_monitoring(handler: impl Fn(ModifierEvent) + Send + Sync + 'static) {
    crate::macos::modifier_keys::start_monitoring(handler);
}

#[cfg(not(target_os = "macos"))]
pub fn start_monitoring(_handler: impl Fn(ModifierEvent) + Send + Sync + 'static) {}
