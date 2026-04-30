/**
 * Read-only detail panel for archived stars.
 *
 * Mirrors DetailPanel's shell (.panel, .panel-head, etc.) so the archive
 * feels familiar, but trades the action row for a single Restore button
 * and shows the date archived in place of due-date editing.
 */

import { useRef, type CSSProperties } from 'react';
import type { Star, StarType } from '../db/types';
import { restoreStar } from '../db/operations';

const TYPE_BORDER: Record<StarType, string> = {
  task:     'rgba(252, 211, 77, 0.4)',
  idea:     'rgba(196, 181, 253, 0.4)',
  reminder: 'rgba(125, 211, 252, 0.4)',
  deadline: 'rgba(248, 113, 113, 0.45)',
};

interface Props {
  star: Star;
  starScreenPos: { x: number; y: number };
  containerRect: { width: number; height: number };
  onClose: () => void;
}

export function ArchivedDetailPanel({ star, starScreenPos, containerRect, onClose }: Props) {
  const panelRef = useRef<HTMLDivElement>(null);

  function onRestore() {
    restoreStar(star.id);
    onClose();
  }

  const PW = 280;
  const PH = panelRef.current?.offsetHeight ?? 200;
  let px = starScreenPos.x + 24;
  if (px + PW > containerRect.width - 12) px = starScreenPos.x - 24 - PW;
  if (px < 12) px = 12;
  let py = starScreenPos.y - PH / 2;
  if (py < 12) py = 12;
  if (py + PH > containerRect.height - 12) py = containerRect.height - PH - 12;

  const style: CSSProperties = {
    left: px,
    top: py,
    borderColor: TYPE_BORDER[star.type],
  };

  return (
    <div ref={panelRef} className="panel panel-archived show" style={style}>
      <div className="panel-head">
        <span className="panel-type">{star.type} · archived</span>
        <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      </div>
      <h4 className="panel-title">{star.title}</h4>
      <p className="panel-desc">
        {star.description || <span className="ink-faint">No description.</span>}
      </p>

      <div className="archived-meta">
        <div className="archived-row">
          <span className="archived-row-label">Archived</span>
          <span className="archived-row-value">{formatDate(star.archivedAt)}</span>
        </div>
        {star.dueDate !== undefined && (
          <div className="archived-row">
            <span className="archived-row-label">Was due</span>
            <span className="archived-row-value">{formatDate(star.dueDate)}</span>
          </div>
        )}
      </div>

      <div className="panel-actions">
        <button className="pact" onClick={onRestore} title="Restore to the live sky">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="1 4 1 10 7 10"/>
            <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10"/>
          </svg>
          Restore
        </button>
      </div>
    </div>
  );
}

function formatDate(ts: number | undefined): string {
  if (ts === undefined) return '—';
  return new Date(ts).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    year: 'numeric',
  });
}
