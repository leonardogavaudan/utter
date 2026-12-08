import { useCallback, useEffect, useState } from "react";
import { api, events } from "../api";
import type { Dictation } from "../bindings/Dictation";
import { useTauriEvent } from "../useTauriEvent";
import { CheckIcon, CopyIcon, MicIcon } from "./Icons";

const COPY_FEEDBACK_MS = 2_000;

type CopyState = "idle" | "copied" | "failed";

export function LastDictation() {
  const [dictation, setDictation] = useState<Dictation | null>(null);
  const [copyState, setCopyState] = useState<CopyState>("idle");

  const showDictation = useCallback((next: Dictation | null) => {
    setDictation(next);
    setCopyState("idle");
  }, []);

  useEffect(() => {
    void api.getLastDictation().then(showDictation);
  }, [showDictation]);
  useTauriEvent(events.onDictation, showDictation);

  useEffect(() => {
    if (copyState === "idle") return;
    const timer = window.setTimeout(() => setCopyState("idle"), COPY_FEEDBACK_MS);
    return () => window.clearTimeout(timer);
  }, [copyState]);

  if (!dictation) {
    return (
      <div className="empty-state">
        <span className="empty-state-icon">
          <MicIcon />
        </span>
        <span className="empty-state-title">No dictation yet</span>
        <p>Your most recent dictation shows up here with timings and a one-click copy button. Kept in memory only.</p>
      </div>
    );
  }

  const text = dictation.text.trim();
  const cleaned = text !== dictation.rawTranscript.trim();
  const copy = () => {
    api.copyLastDictation().then(
      () => setCopyState("copied"),
      () => setCopyState("failed"),
    );
  };

  return (
    <div className="last-dictation">
      <div className="transcript-card">
        <div className="transcript-header">
          <span className="transcript-badge">{cleaned ? "Cleaned transcript" : "Transcript"}</span>
          {text && (
            <button type="button" className="copy-button" onClick={copy}>
              {copyState === "copied" ? <CheckIcon /> : <CopyIcon />}
              {copyState === "copied" ? "Copied" : copyState === "failed" ? "Could not copy" : "Copy"}
            </button>
          )}
        </div>
        <blockquote>{text || "Nothing was typed."}</blockquote>
      </div>

      {cleaned && (
        <div className="raw-card">
          <span className="raw-label">Raw audio transcript</span>
          <p>{dictation.rawTranscript}</p>
        </div>
      )}

      {dictation.cleanupError && (
        <div className="inline-alert is-error" role="alert">
          Cleanup failed, so the raw transcript was typed: {dictation.cleanupError}
        </div>
      )}

      <div className="metric-row">
        <span className="metric-chip">
          <span className="metric-label">Audio</span>
          <strong>{dictation.audioSeconds.toFixed(1)}s</strong>
        </span>
        <span className="metric-chip">
          <span className="metric-label">Speech to text</span>
          <strong>{dictation.transcriptionMs} ms</strong>
        </span>
        {dictation.cleanupMs !== null && (
          <span className="metric-chip">
            <span className="metric-label">Cleanup</span>
            <strong>{dictation.cleanupMs} ms</strong>
          </span>
        )}
      </div>
    </div>
  );
}
