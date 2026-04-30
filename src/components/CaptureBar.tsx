/**
 * The input that's always there at the top of the sky.
 *
 * As you type, a faint live preview tells you how the parser is reading
 * your input — which constellation, which type, which date. That feedback
 * loop is the difference between learning the shorthand in a day and
 * never learning it at all.
 */

import { useMemo, useState, type FormEvent, type KeyboardEvent } from 'react';
import { parseCaptureInput } from '../lib/parser';
import { captureStar } from '../db/operations';

export function CaptureBar() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);

  const preview = useMemo(() => parseCaptureInput(text), [text]);

  async function submit(e?: FormEvent) {
    e?.preventDefault();
    if (!preview || busy) return;
    setBusy(true);
    try {
      await captureStar(preview);
      setText('');
    } finally {
      setBusy(false);
    }
  }

  function onKeyDown(e: KeyboardEvent<HTMLInputElement>) {
    if (e.key === 'Enter') submit();
    if (e.key === 'Escape') setText('');
  }

  return (
    <form className="capture-bar" onSubmit={submit}>
      <span className="capture-icon" aria-hidden>＋</span>
      <input
        type="text"
        className="capture-input"
        value={text}
        onChange={e => setText(e.target.value)}
        onKeyDown={onKeyDown}
        placeholder="What's on your mind?  e.g.  Order diapers #baby !task @tomorrow"
        autoFocus
        disabled={busy}
      />
      {preview && <CapturePreview preview={preview} />}
    </form>
  );
}

function CapturePreview({ preview }: { preview: NonNullable<ReturnType<typeof parseCaptureInput>> }) {
  return (
    <div className="capture-preview" aria-live="polite">
      <span className={`pill pill-${preview.type}`}>{preview.type}</span>
      <span className="pill pill-tag">#{preview.constellation}</span>
      {preview.dueDate !== undefined && (
        <span className="pill pill-date">
          {new Date(preview.dueDate).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
          })}
        </span>
      )}
    </div>
  );
}
