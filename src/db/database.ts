import Dexie, { type EntityTable } from 'dexie';
import type { Star } from './types';

/**
 * The database. Schema version 1.
 *
 * Indexes worth knowing:
 *  - 'status' lets us cheaply pull just active stars for the sky view.
 *  - 'constellation' powers the placement algorithm (find neighbors).
 *  - 'dueDate' lets the upcoming/overdue queries stay snappy.
 *  - '[status+dueDate]' is a compound index for "active items by urgency".
 *
 * If the schema needs to change later, bump the version() number and add
 * a migration in a new .stores() call. Don't edit version 1 in place — that
 * will silently corrupt anyone who already has data from a previous build.
 */
class PensieveDB extends Dexie {
  stars!: EntityTable<Star, 'id'>;

  constructor() {
    super('pensieve');

    this.version(1).stores({
      stars: [
        'id',                       // primary key
        'status',
        'type',
        'constellation',
        'dueDate',
        'createdAt',
        'updatedAt',
        'snoozedUntil',
        '[status+dueDate]',
        '[status+constellation]',
      ].join(', '),
    });
  }
}

export const db = new PensieveDB();

// Convenience: clear everything. Useful during development.
export async function nukeAll() {
  await db.stars.clear();
}
