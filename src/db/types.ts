/**
 * The data model for Pensieve.
 *
 * One thought = one star. A star belongs to a constellation (just a tag,
 * really) and has a 2D position in the sky. Position is hand-set if the
 * user dragged it, otherwise computed at capture time.
 */

export type StarType = 'task' | 'idea' | 'reminder' | 'deadline';

export type StarStatus = 'active' | 'archived' | 'snoozed';

export interface Star {
  id: string;

  // Content
  title: string;            // shown on hover, ~60 chars feels right
  description: string;      // shown on click, markdown supported
  type: StarType;

  // Grouping & layout
  constellation: string;    // lowercase tag, e.g. 'baby', 'cooking'
  position: { x: number; y: number };
  positionLocked: boolean;  // true once the user drags it manually
  size: number;             // 1 to 5, drives visual weight in the sky

  // Time
  createdAt: number;        // ms since epoch
  updatedAt: number;
  dueDate?: number;         // for reminders / deadlines
  snoozedUntil?: number;    // hidden from the main sky until this time
  archivedAt?: number;

  // Connections — the lines that draw constellations
  links: string[];          // ids of related stars

  status: StarStatus;
}

/**
 * What we have when something has just been typed into the capture bar
 * and parsed, but doesn't yet have a position or an id. Used as the input
 * to db.captureStar().
 */
export interface DraftStar {
  title: string;
  description?: string;
  type: StarType;
  constellation: string;
  dueDate?: number;
  size?: number;
}
