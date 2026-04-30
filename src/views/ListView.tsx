/**
 * List view. The sky is for browsing; the list is for doing.
 *
 * Items are sorted by urgency: overdue first, then due-today, then everything
 * else by recency. Each row has the same actions as the cosmic panel.
 */

import { useLiveQuery } from 'dexie-react-hooks';
import { activeStarsQuery, completeStar, deleteStar } from '../db/operations';
import type { Star } from '../db/types';

function urgencyScore(s: Star): number {
  // Lower = more urgent, so it sorts to the top.
  const now = Date.now();
  if (s.dueDate !== undefined) return s.dueDate;
  // Items without a date sort below dated ones, by most recent activity.
  return now + (now - s.updatedAt);
}

function formatDue(dueDate?: number): string {
  if (dueDate === undefined) return '';
  const days = Math.round((dueDate - Date.now()) / 86_400_000);
  if (days < 0) return `${-days}d overdue`;
  if (days === 0) return 'today';
  if (days === 1) return 'tomorrow';
  if (days < 7) return `in ${days}d`;
  return new Date(dueDate).toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
}

export function ListView() {
  const stars = useLiveQuery(() => activeStarsQuery().toArray(), []);

  if (stars === undefined) return <div className="empty">Loading…</div>;
  if (stars.length === 0) {
    return (
      <div className="empty">
        Empty sky. Type something into the capture bar — your first star will appear here.
      </div>
    );
  }

  const sorted = [...stars].sort((a, b) => urgencyScore(a) - urgencyScore(b));

  return (
    <div className="list-view">
      {sorted.map(star => (
        <ListRow key={star.id} star={star} />
      ))}
    </div>
  );
}

function ListRow({ star }: { star: Star }) {
  const due = formatDue(star.dueDate);
  const overdue = star.dueDate !== undefined && star.dueDate < Date.now();

  return (
    <div className={`list-row list-row-${star.type}`}>
      <button
        className="list-check"
        onClick={() => completeStar(star.id)}
        title="Mark done"
        aria-label="Mark done"
      >
        ○
      </button>
      <div className="list-body">
        <div className="list-title">{star.title}</div>
        {star.description && <div className="list-desc">{star.description}</div>}
        <div className="list-meta">
          <span className={`pill pill-${star.type}`}>{star.type}</span>
          <span className="pill pill-tag">#{star.constellation}</span>
          {due && <span className={`pill ${overdue ? 'pill-overdue' : 'pill-date'}`}>{due}</span>}
        </div>
      </div>
      <button
        className="list-delete"
        onClick={() => deleteStar(star.id)}
        title="Delete forever"
        aria-label="Delete"
      >
        ×
      </button>
    </div>
  );
}
