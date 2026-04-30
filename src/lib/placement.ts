/**
 * Where should a new star land in the sky?
 *
 * The rules, in plain language:
 *   1. Stars in the same constellation should sit near each other.
 *   2. No two stars should overlap.
 *   3. New stars should land in roughly empty space, not on top of dense clusters.
 *   4. Stars the user has manually placed (positionLocked) act as fixed anchors —
 *      we never move them, only avoid them.
 *
 * Implementation: force-directed simulation. We start the new star at a sensible
 * guess (the centroid of its constellation, or a free spot if it's the first of
 * its kind), then iterate: each existing star pushes back if too close, and the
 * constellation's centroid pulls gently. After ~80 iterations the position has
 * settled. Cheap — runs in well under 1ms for hundreds of stars.
 */

import type { Star } from '../db/types';

export interface SkyBounds {
  width: number;
  height: number;
}

const MIN_SEPARATION = 60;  // px — closer than this and stars repel
const PULL_STRENGTH = 0.04; // how strongly a star drifts toward its constellation centroid
const PUSH_STRENGTH = 0.5;  // how strongly stars repel
const ITERATIONS = 80;
const PADDING = 80;         // keep clear of the sky edges

export function placeNewStar(
  newStarConstellation: string,
  existingStars: Star[],
  bounds: SkyBounds,
): { x: number; y: number } {
  const peers = existingStars.filter(s => s.constellation === newStarConstellation);

  // Initial guess: centroid of peers, or a sensible empty spot.
  let pos: { x: number; y: number };
  if (peers.length > 0) {
    const cx = peers.reduce((sum, s) => sum + s.position.x, 0) / peers.length;
    const cy = peers.reduce((sum, s) => sum + s.position.y, 0) / peers.length;
    // Nudge by a small random offset so stars don't stack on the centroid
    pos = { x: cx + (Math.random() - 0.5) * 40, y: cy + (Math.random() - 0.5) * 40 };
  } else {
    // First star of a new constellation: drop it in the least-crowded quadrant.
    pos = pickSparseSpot(existingStars, bounds);
  }

  // Now iterate: pulled toward peers' centroid, pushed away from all neighbors.
  for (let i = 0; i < ITERATIONS; i++) {
    let fx = 0, fy = 0;

    // Attraction to peer centroid
    if (peers.length > 0) {
      const cx = peers.reduce((sum, s) => sum + s.position.x, 0) / peers.length;
      const cy = peers.reduce((sum, s) => sum + s.position.y, 0) / peers.length;
      fx += (cx - pos.x) * PULL_STRENGTH;
      fy += (cy - pos.y) * PULL_STRENGTH;
    }

    // Repulsion from anyone too close
    for (const star of existingStars) {
      const dx = pos.x - star.position.x;
      const dy = pos.y - star.position.y;
      const dist = Math.hypot(dx, dy) || 0.01;
      if (dist < MIN_SEPARATION) {
        const force = (MIN_SEPARATION - dist) * PUSH_STRENGTH;
        fx += (dx / dist) * force;
        fy += (dy / dist) * force;
      }
    }

    pos.x += fx;
    pos.y += fy;

    // Keep inside the sky
    pos.x = Math.max(PADDING, Math.min(bounds.width - PADDING, pos.x));
    pos.y = Math.max(PADDING, Math.min(bounds.height - PADDING, pos.y));
  }

  return pos;
}

/** When no peers exist, pick the emptiest of a 3x3 grid of candidate spots. */
function pickSparseSpot(stars: Star[], bounds: SkyBounds): { x: number; y: number } {
  const candidates: { x: number; y: number }[] = [];
  for (let row = 1; row <= 3; row++) {
    for (let col = 1; col <= 3; col++) {
      candidates.push({
        x: (bounds.width * col) / 4,
        y: (bounds.height * row) / 4,
      });
    }
  }

  let best = candidates[0];
  let bestScore = -Infinity;
  for (const cand of candidates) {
    // Score = distance to the nearest existing star. Higher is sparser.
    const nearest = stars.reduce((min, s) => {
      const d = Math.hypot(cand.x - s.position.x, cand.y - s.position.y);
      return Math.min(min, d);
    }, Infinity);
    if (nearest > bestScore) {
      bestScore = nearest;
      best = cand;
    }
  }
  return best;
}
