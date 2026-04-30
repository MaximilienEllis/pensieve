/**
 * Parse a single line of captured input into a DraftStar.
 *
 * Shorthand the user can use, in any order:
 *   #tag            constellation (first one wins, others stay in the title)
 *   !task           force type. Aliases: !idea, !reminder, !deadline
 *   @tomorrow       due date. Also: @today, @monday..@sunday, @2026-05-15
 *   --description   everything after a literal " -- " becomes the description
 *
 * Everything else is the title, with any consumed tokens stripped out.
 *
 * Examples:
 *   "Order diapers #baby !task"
 *     → title: "Order diapers", constellation: "baby", type: "task"
 *
 *   "CrossFit booking opens #personal !deadline @tomorrow -- 18h slot, fills fast"
 *     → title: "CrossFit booking opens", constellation: "personal",
 *       type: "deadline", dueDate: <tomorrow midnight>,
 *       description: "18h slot, fills fast"
 *
 * The defaults when nothing is specified:
 *   - constellation: "inbox" (a catch-all you can sort later)
 *   - type: "idea" (least committal — easy to promote)
 */

import type { DraftStar, StarType } from '../db/types';

const TYPE_ALIASES: Record<string, StarType> = {
  task: 'task',
  todo: 'task',
  idea: 'idea',
  thought: 'idea',
  note: 'idea',
  reminder: 'reminder',
  remind: 'reminder',
  deadline: 'deadline',
  due: 'deadline',
};

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];

function startOfDay(d: Date): Date {
  const out = new Date(d);
  out.setHours(0, 0, 0, 0);
  return out;
}

/** Resolve "tomorrow", "monday", or "2026-05-15" to a timestamp. */
function parseDate(token: string, now = new Date()): number | undefined {
  const t = token.toLowerCase();

  if (t === 'today') return startOfDay(now).getTime();
  if (t === 'tomorrow') {
    const d = startOfDay(now);
    d.setDate(d.getDate() + 1);
    return d.getTime();
  }

  const weekdayIdx = WEEKDAYS.indexOf(t);
  if (weekdayIdx >= 0) {
    const d = startOfDay(now);
    const diff = (weekdayIdx - d.getDay() + 7) % 7 || 7; // always future
    d.setDate(d.getDate() + diff);
    return d.getTime();
  }

  // ISO date YYYY-MM-DD
  if (/^\d{4}-\d{2}-\d{2}$/.test(t)) {
    const ms = Date.parse(t);
    if (!Number.isNaN(ms)) return startOfDay(new Date(ms)).getTime();
  }

  return undefined;
}

export function parseCaptureInput(raw: string, now = new Date()): DraftStar | null {
  const trimmed = raw.trim();
  if (!trimmed) return null;

  // Pull off the description (after " -- ") first, so its content can't
  // accidentally swallow a tag from the title side or vice versa.
  let head = trimmed;
  let description: string | undefined;
  const dashIdx = trimmed.indexOf(' -- ');
  if (dashIdx >= 0) {
    head = trimmed.slice(0, dashIdx).trim();
    description = trimmed.slice(dashIdx + 4).trim() || undefined;
  }

  let constellation: string | undefined;
  let type: StarType | undefined;
  let dueDate: number | undefined;

  // Walk tokens, consuming the special ones.
  const tokens = head.split(/\s+/);
  const titleTokens: string[] = [];

  for (const tok of tokens) {
    if (!constellation && tok.startsWith('#') && tok.length > 1) {
      constellation = tok.slice(1).toLowerCase();
      continue;
    }
    if (!type && tok.startsWith('!') && tok.length > 1) {
      const alias = tok.slice(1).toLowerCase();
      if (TYPE_ALIASES[alias]) {
        type = TYPE_ALIASES[alias];
        continue;
      }
    }
    if (!dueDate && tok.startsWith('@') && tok.length > 1) {
      const parsed = parseDate(tok.slice(1), now);
      if (parsed !== undefined) {
        dueDate = parsed;
        continue;
      }
    }
    titleTokens.push(tok);
  }

  const title = titleTokens.join(' ').trim();
  if (!title) return null; // a tag-only line isn't a valid thought

  // If the user said "@tomorrow" but didn't specify a type, infer reminder.
  // If they said neither @date nor !type, default to idea.
  let resolvedType: StarType;
  if (type) resolvedType = type;
  else if (dueDate !== undefined) resolvedType = 'reminder';
  else resolvedType = 'idea';

  return {
    title,
    description,
    type: resolvedType,
    constellation: constellation ?? 'inbox',
    dueDate,
  };
}
