/**
 * The functions the UI calls. Everything that touches the database goes
 * through here — components never import Dexie directly. That separation
 * makes it easier to add migrations, caching, or undo later.
 */

import { nanoid } from 'nanoid';
import { db } from './database';
import type { DraftStar, Star, StarType } from './types';
import { placeNewStar, type SkyBounds } from '../lib/placement';

const DEFAULT_BOUNDS: SkyBounds = { width: 1200, height: 800 };

/** Add a new star. Position is computed by the placement algorithm unless given. */
export async function captureStar(draft: DraftStar, bounds = DEFAULT_BOUNDS): Promise<Star> {
  const existing = await db.stars.where('status').equals('active').toArray();
  const position = placeNewStar(draft.constellation, existing, bounds);

  const now = Date.now();
  const star: Star = {
    id: nanoid(10),
    title: draft.title,
    description: draft.description ?? '',
    type: draft.type,
    constellation: draft.constellation,
    position,
    positionLocked: false,
    size: draft.size ?? defaultSizeFor(draft.type),
    createdAt: now,
    updatedAt: now,
    dueDate: draft.dueDate,
    links: [],
    status: 'active',
  };

  await db.stars.add(star);
  return star;
}

function defaultSizeFor(type: StarType): number {
  // Deadlines pop a bit larger by default — they want attention.
  // Ideas start small. The user can resize via the panel if they care.
  switch (type) {
    case 'deadline': return 4.5;
    case 'reminder': return 4;
    case 'task':     return 3.5;
    case 'idea':     return 3;
  }
}

/** Mark a star as done. It vanishes from the sky and lands in the archive. */
export async function completeStar(id: string): Promise<void> {
  const now = Date.now();
  await db.stars.update(id, {
    status: 'archived',
    archivedAt: now,
    updatedAt: now,
  });
}

/** Hide a star until a future timestamp. It comes back on its own. */
export async function snoozeStar(id: string, until: number): Promise<void> {
  await db.stars.update(id, {
    status: 'snoozed',
    snoozedUntil: until,
    updatedAt: Date.now(),
  });
}

/**
 * Edit title, description, or constellation in place.
 *
 * Retagging is special: a star that changes constellation drifts over to
 * live near its new peers, instead of staying put and dragging the new
 * constellation's label centroid out toward it. We re-run the placement
 * algorithm with the new tag — same logic as a fresh capture, just from
 * the star's current position. Hand-placed stars (positionLocked) are
 * left alone; the user picked that spot on purpose.
 */
export async function editStar(
  id: string,
  patch: Partial<Pick<Star, 'title' | 'description' | 'constellation'>>,
): Promise<void> {
  const update: Partial<Star> = { ...patch, updatedAt: Date.now() };

  if (patch.constellation !== undefined) {
    const star = await db.stars.get(id);
    if (star && star.constellation !== patch.constellation && !star.positionLocked) {
      const others = await db.stars
        .where('status').equals('active')
        .and(s => s.id !== id)
        .toArray();
      update.position = placeNewStar(patch.constellation, others, DEFAULT_BOUNDS);
    }
  }

  await db.stars.update(id, update);
}

/** Change a star's type (and its color/aura with it). */
export async function changeType(id: string, type: StarType): Promise<void> {
  await db.stars.update(id, { type, updatedAt: Date.now() });
}

/** Set or clear a star's due date. Pass undefined to clear. */
export async function setDueDate(id: string, dueDate: number | undefined): Promise<void> {
  await db.stars.update(id, { dueDate, updatedAt: Date.now() });
}

/** Move a star manually. Locks position so auto-placement leaves it alone. */
export async function moveStar(id: string, x: number, y: number): Promise<void> {
  await db.stars.update(id, {
    position: { x, y },
    positionLocked: true,
    updatedAt: Date.now(),
  });
}

/** Wake any snoozed stars whose snoozeUntil time has passed. */
export async function wakeDueSnoozes(): Promise<void> {
  const now = Date.now();
  await db.stars
    .where('snoozedUntil').belowOrEqual(now)
    .and(s => s.status === 'snoozed')
    .modify({ status: 'active', snoozedUntil: undefined, updatedAt: now });
}

/**
 * Connect two stars. Symmetric — both stars get each other in their
 * `links` array, and both `updatedAt` timestamps bump. Idempotent: linking
 * an already-linked pair is a no-op.
 */
export async function linkStars(a: string, b: string): Promise<void> {
  if (a === b) return;
  await db.transaction('rw', db.stars, async () => {
    const [sa, sb] = await Promise.all([db.stars.get(a), db.stars.get(b)]);
    if (!sa || !sb) return;
    const now = Date.now();
    if (!sa.links.includes(b)) {
      await db.stars.update(a, { links: [...sa.links, b], updatedAt: now });
    }
    if (!sb.links.includes(a)) {
      await db.stars.update(b, { links: [...sb.links, a], updatedAt: now });
    }
  });
}

/** Inverse of linkStars. Idempotent — unlinking unlinked stars is a no-op. */
export async function unlinkStars(a: string, b: string): Promise<void> {
  if (a === b) return;
  await db.transaction('rw', db.stars, async () => {
    const [sa, sb] = await Promise.all([db.stars.get(a), db.stars.get(b)]);
    if (!sa || !sb) return;
    const now = Date.now();
    if (sa.links.includes(b)) {
      await db.stars.update(a, { links: sa.links.filter(id => id !== b), updatedAt: now });
    }
    if (sb.links.includes(a)) {
      await db.stars.update(b, { links: sb.links.filter(id => id !== a), updatedAt: now });
    }
  });
}

/** Bring an archived star back into the live sky at its old position. */
export async function restoreStar(id: string): Promise<void> {
  await db.stars.update(id, {
    status: 'active',
    archivedAt: undefined,
    updatedAt: Date.now(),
  });
}

/** Hard delete. Used for the user explicitly deleting, not for completion. */
export async function deleteStar(id: string): Promise<void> {
  await db.stars.delete(id);
}

/** Pull all active stars (for the sky view). */
export function activeStarsQuery() {
  return db.stars.where('status').equals('active');
}

/** Pull archived stars (for the archive view), most recent first. */
export function archivedStarsQuery() {
  return db.stars.where('status').equals('archived').reverse();
}
