use std::ffi::c_void;

use core_foundation_sys::base::CFRelease;
use core_foundation_sys::data::{CFDataGetBytePtr, CFDataRef};
use core_foundation_sys::string::CFStringRef;

const FALLBACK_V_KEYCODE: u32 = 9;
const UC_KEY_ACTION_DOWN: u16 = 0;
const CMD_MODIFIER_KEY_STATE: u32 = 1;
const UC_KEY_TRANSLATE_NO_DEAD_KEYS_BIT: u32 = 1 << 0;

#[link(name = "Carbon", kind = "framework")]
unsafe extern "C" {
    static kTISPropertyUnicodeKeyLayoutData: CFStringRef;
    fn TISCopyCurrentASCIICapableKeyboardLayoutInputSource() -> *const c_void;
    fn TISGetInputSourceProperty(
        input_source: *const c_void,
        property_key: CFStringRef,
    ) -> *const c_void;
    fn LMGetKbdType() -> u8;
    fn UCKeyTranslate(
        key_layout_ptr: *const c_void,
        virtual_key_code: u16,
        key_action: u16,
        modifier_key_state: u32,
        keyboard_type: u32,
        key_translate_options: u32,
        dead_key_state: *mut u32,
        max_string_length: usize,
        actual_string_length: *mut usize,
        unicode_string: *mut u16,
    ) -> i32;
}

pub(crate) fn paste_keycode() -> u32 {
    unsafe { resolve_paste_keycode() }.unwrap_or(FALLBACK_V_KEYCODE)
}

unsafe fn resolve_paste_keycode() -> Option<u32> {
    let source = unsafe { TISCopyCurrentASCIICapableKeyboardLayoutInputSource() };
    if source.is_null() {
        return None;
    }
    let result = unsafe { find_v_keycode(source) };
    unsafe { CFRelease(source) };
    result
}

unsafe fn find_v_keycode(source: *const c_void) -> Option<u32> {
    let data =
        unsafe { TISGetInputSourceProperty(source, kTISPropertyUnicodeKeyLayoutData) } as CFDataRef;
    if data.is_null() {
        return None;
    }
    let layout_ptr = unsafe { CFDataGetBytePtr(data) } as *const c_void;
    if layout_ptr.is_null() {
        return None;
    }
    let keyboard_type = u32::from(unsafe { LMGetKbdType() });
    for keycode in 0u16..128 {
        let mut dead_key_state = 0u32;
        let mut chars = [0u16; 4];
        let mut length = 0usize;
        let status = unsafe {
            UCKeyTranslate(
                layout_ptr,
                keycode,
                UC_KEY_ACTION_DOWN,
                CMD_MODIFIER_KEY_STATE,
                keyboard_type,
                UC_KEY_TRANSLATE_NO_DEAD_KEYS_BIT,
                &mut dead_key_state,
                chars.len(),
                &mut length,
                chars.as_mut_ptr(),
            )
        };
        if status == 0
            && length == 1
            && (chars[0] == u16::from(b'v') || chars[0] == u16::from(b'V'))
        {
            return Some(u32::from(keycode));
        }
    }
    None
}
