/**
 * The detail panel that appears when you click a star.
 *
 * Hover shows the title; click opens this panel with the description and four
 * actions: Done, Snooze, Edit, Type. The panel is rendered as an absolutely
 * positioned div, anchored to the star's screen position via the parent.
 *
 * Edit mode flips the title and description to contentEditable in place,
 * commits the changes when you click Edit again or close the panel.
 */

import { useEffect, useRef, useState, type CSSProperties } from 'react';
import type { Star, StarType } from '../db/types';
import {
  changeType,
  completeStar,
  editStar,
  setDueDate,
  snoozeStar,
} from '../db/operations';

const DAY = 86_400_000;

const TYPE_BORDER: Record<StarType, string> = {
  task:     'rgba(252, 211, 77, 0.55)',
  idea:     'rgba(196, 181, 253, 0.55)',
  reminder: 'rgba(125, 211, 252, 0.55)',
  deadline: 'rgba(248, 113, 113, 0.65)',
};

interface Props {
  star: Star;
  // Screen-space position of the star (after pan/zoom). The panel positions
  // itself relative to this — flipping side or clamping to the viewport edge.
  starScreenPos: { x: number; y: number };
  containerRect: { width: number; height: number };
  onClose: () => void;
}

type Picker = 'snooze' | 'type' | null;

export function DetailPanel({ star, starScreenPos, containerRect, onClose }: Props) {
  const [picker, setPicker] = useState<Picker>(null);
  const [editing, setEditing] = useState(false);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const descRef = useRef<HTMLParagraphElement>(null);
  const constRef = useRef<HTMLSpanElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);

  // Reset local state when switching stars.
  useEffect(() => {
    setPicker(null);
    setEditing(false);
  }, [star.id]);

  // Close on Esc.
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') {
        if (editing) commitEdit();
        else onClose();
      }
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [editing]);

  function enterEdit() {
    setEditing(true);
    setPicker(null);
    // Defer focus until the contentEditable attributes have applied.
    requestAnimationFrame(() => titleRef.current?.focus());
  }

  function commitEdit() {
    if (!editing) return;
    const newTitle = titleRef.current?.textContent?.trim() || star.title;
    const newDesc = descRef.current?.textContent ?? '';
    // Constellation rules: strip a leading '#', trim, lowercase, collapse
    // whitespace to '-'. Empty falls back to existing tag (we don't allow
    // a star to be tag-less — placement and labels both need a key).
    const rawConst = constRef.current?.textContent ?? '';
    const normConst = rawConst
      .replace(/^#/, '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '-');
    const newConst = normConst || star.constellation;
    editStar(star.id, {
      title: newTitle,
      description: newDesc,
      constellation: newConst,
    });
    setEditing(false);
  }

  function onDone() {
    completeStar(star.id);
    onClose();
  }

  function onSnooze(days: number) {
    snoozeStar(star.id, Date.now() + days * DAY);
    onClose();
  }

  function onChangeType(type: StarType) {
    changeType(star.id, type);
    setPicker(null);
  }

  // Panel positioning: prefer right of the star, flip to left if no room,
  // clamp vertically so it stays in view.
  const PW = 280;
  const PH = panelRef.current?.offsetHeight ?? 220;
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
    <div ref={panelRef} className="panel show" style={style}>
      <div className="panel-head">
        <span className="panel-type">{star.type}</span>
        <span
          ref={constRef}
          className={`panel-const ${editing ? 'editing' : ''}`}
          contentEditable={editing}
          suppressContentEditableWarning
          spellCheck={false}
          title={editing ? 'Edit tag' : `#${star.constellation}`}
        >
          {`#${star.constellation}`}
        </span>
        <button className="panel-close" onClick={onClose} aria-label="Close">×</button>
      </div>
      <h4
        ref={titleRef}
        className={`panel-title ${editing ? 'editing' : ''}`}
        contentEditable={editing}
        suppressContentEditableWarning
      >
        {star.title}
      </h4>
      <p
        ref={descRef}
        className={`panel-desc ${editing ? 'editing' : ''}`}
        contentEditable={editing}
        suppressContentEditableWarning
      >
        {star.description || (editing ? '' : 'No description. Click Edit to add one.')}
      </p>

      <DueDateRow star={star} />

      <div className="panel-actions">
        <ActionButton label="Done" onClick={onDone}>
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
            <polyline points="5 12 10 17 19 7"/>
          </svg>
        </ActionButton>
        <ActionButton
          label="Snooze"
          isActive={picker === 'snooze'}
          onClick={() => setPicker(p => (p === 'snooze' ? null : 'snooze'))}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z"/>
          </svg>
        </ActionButton>
        <ActionButton
          label="Edit"
          isActive={editing}
          onClick={() => (editing ? commitEdit() : enterEdit())}
        >
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
            <path d="M12 20h9"/>
            <path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4z"/>
          </svg>
        </ActionButton>
        <ActionButton
          label="Type"
          isActive={picker === 'type'}
          onClick={() => setPicker(p => (p === 'type' ? null : 'type'))}
        >
          <svg viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="12" r="6"/></svg>
        </ActionButton>
      </div>

      {picker === 'snooze' && (
        <div className="picker">
          <span className="picker-label">Snooze for</span>
          <div className="picker-opts">
            <button className="snooze-opt" onClick={() => onSnooze(1)}>1 day</button>
            <button className="snooze-opt" onClick={() => onSnooze(7)}>1 week</button>
            <button className="snooze-opt" onClick={() => onSnooze(30)}>1 month</button>
          </div>
        </div>
      )}

      {picker === 'type' && (
        <div className="picker">
          <span className="picker-label">Change to</span>
          <div className="picker-opts">
            {(['task', 'idea', 'reminder', 'deadline'] as StarType[]).map(t => (
              <button
                key={t}
                className="type-opt"
                style={{ background: typeColor(t) }}
                onClick={() => onChangeType(t)}
                title={t}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

function typeColor(t: StarType): string {
  return { task: '#fcd34d', idea: '#c4b5fd', reminder: '#7dd3fc', deadline: '#f87171' }[t];
}

/**
 * The row in the panel that shows and edits a star's due date.
 *
 * If there's no date, it shows "+ add date" which expands a date input.
 * If there is one, it shows a friendly relative phrase ("in 3 days",
 * "tomorrow", "2 days overdue") plus the actual date, and clicking it
 * opens the picker to change. A small × clears the date entirely.
 */
function DueDateRow({ star }: { star: Star }) {
  const [editing, setEditing] = useState(false);

  const due = star.dueDate;
  const overdue = due !== undefined && due < Date.now();

  // <input type="date"> wants YYYY-MM-DD in local time.
  const inputValue = due !== undefined ? toLocalDateString(new Date(due)) : '';

  function onDateChange(e: React.ChangeEvent<HTMLInputElement>) {
    const v = e.target.value; // "" if user cleared, else YYYY-MM-DD
    if (!v) {
      setDueDate(star.id, undefined);
      setEditing(false);
      return;
    }
    // Parse as local midnight, not UTC, so "May 15" means May 15 in your tz.
    const [y, m, d] = v.split('-').map(Number);
    const ts = new Date(y, m - 1, d).getTime();
    setDueDate(star.id, ts);
    setEditing(false);
  }

  function clear(e: React.MouseEvent) {
    e.stopPropagation();
    setDueDate(star.id, undefined);
    setEditing(false);
  }

  if (editing) {
    return (
      <div className="due-row due-editing">
        <input
          type="date"
          className="due-input"
          value={inputValue}
          onChange={onDateChange}
          onBlur={() => setEditing(false)}
          autoFocus
        />
        {due !== undefined && (
          <button className="due-clear" onClick={clear} title="Remove date">×</button>
        )}
      </div>
    );
  }

  return (
    <button
      className={`due-row ${overdue ? 'due-overdue' : ''} ${due === undefined ? 'due-empty' : ''}`}
      onClick={() => setEditing(true)}
    >
      {due === undefined ? (
        <span className="due-label">+ add date</span>
      ) : (
        <>
          <span className="due-label">{formatRelative(due)}</span>
          <span className="due-abs">{formatAbsolute(due)}</span>
        </>
      )}
    </button>
  );
}

function toLocalDateString(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function formatRelative(ts: number): string {
  const now = new Date();
  now.setHours(0, 0, 0, 0);
  const target = new Date(ts);
  target.setHours(0, 0, 0, 0);
  const days = Math.round((target.getTime() - now.getTime()) / 86_400_000);
  if (days < 0) return `${-days}d overdue`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 7) return `in ${days} days`;
  if (days < 30) return `in ${Math.round(days / 7)} weeks`;
  return `in ${Math.round(days / 30)} months`;
}

function formatAbsolute(ts: number): string {
  return new Date(ts).toLocaleDateString(undefined, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
}

function ActionButton({
  label,
  onClick,
  isActive,
  children,
}: {
  label: string;
  onClick: () => void;
  isActive?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      className={`pact ${isActive ? 'is-active' : ''}`}
      onClick={onClick}
      title={label}
    >
      {children}
      {label}
    </button>
  );
}
