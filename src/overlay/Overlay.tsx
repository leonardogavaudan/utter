import { useCallback, useEffect, useState } from "react";
import { api, events } from "../api";
import type { CopyReason } from "../bindings/CopyReason";
import type { Notice } from "../bindings/Notice";
import type { Phase } from "../bindings/Phase";
import { useTauriEvent } from "../useTauriEvent";

type View = { kind: "recording" } | { kind: "processing" } | { kind: "notice"; notice: Notice } | { kind: "hidden" };

export function Overlay() {
  const [view, setView] = useState<View>({ kind: "hidden" });

  const onPhase = useCallback((phase: Phase) => {
    if (phase === "recording") setView({ kind: "recording" });
    if (phase === "processing") setView({ kind: "processing" });
  }, []);
  const onNotice = useCallback((notice: Notice) => setView({ kind: "notice", notice }), []);

  useTauriEvent(events.onPhase, onPhase);
  useTauriEvent(events.onNotice, onNotice);

  useEffect(() => {
    void api.getPhase().then(onPhase);
  }, [onPhase]);

  switch (view.kind) {
    case "hidden":
      return null;
    case "recording":
      return (
        <div className="pill is-recording" role="status">
          <span className="recording-dot" aria-hidden="true" />
          <span className="bars" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
            <i />
          </span>
          <span className="pill-label">Listening</span>
        </div>
      );
    case "processing":
      return (
        <div className="pill is-processing" role="status">
          <span className="spinner" aria-hidden="true" />
          <span className="pill-label is-shimmer">Transcribing</span>
        </div>
      );
    case "notice": {
      const tone = noticeTone(view.notice);
      return (
        <div className={`pill is-${tone}`} role="alert">
          <NoticeIcon tone={tone} />
          <span className="pill-label">{describeNotice(view.notice)}</span>
        </div>
      );
    }
  }
}

type NoticeTone = "success" | "warning" | "error";

function noticeTone(notice: Notice): NoticeTone {
  switch (notice.kind) {
    case "copied":
      return "success";
    case "noSpeech":
    case "cleanupSkipped":
      return "warning";
    case "failed":
      return "error";
  }
}

function NoticeIcon({ tone }: { tone: NoticeTone }) {
  if (tone === "success") {
    return (
      <svg className="pill-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
        <path
          d="M3.5 8.5 6.5 11.5 12.5 4.8"
          stroke="currentColor"
          strokeWidth="1.9"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  return (
    <svg className="pill-icon" viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <circle cx="8" cy="8" r="6" stroke="currentColor" strokeWidth="1.6" />
      <path d="M8 5.2v3.3" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <circle cx="8" cy="11" r="0.85" fill="currentColor" />
    </svg>
  );
}

function describeNotice(notice: Notice): string {
  switch (notice.kind) {
    case "noSpeech":
      return "Didn't catch anything";
    case "copied":
      return describeCopyReason(notice.reason);
    case "cleanupSkipped":
      return "Typed without cleanup, see Settings";
    case "failed":
      return notice.message;
  }
}

function describeCopyReason(reason: CopyReason): string {
  switch (reason) {
    case "accessibilityMissing":
      return "Copied. Allow Accessibility to paste";
    case "appChanged":
      return "Copied to clipboard, the app changed";
    case "pasteFailed":
      return "Copied. Press ⌘V to paste";
    case "noTextField":
      return "No text field found, copied to clipboard";
  }
}
