import { randomInt } from "crypto";

/**
 * Cryptographically secure Sattolo's Algorithm.
 * Produces a uniformly random single-cycle permutation (guaranteed Derangement)
 * in O(N) time with zero retries:
 *   - target[i] !== source[i] for every i (0% chance of self-draw)
 *   - No isolated 2-person sub-loops when N >= 3
 *   - Exact 1-to-1 bijection (zero duplicates, zero missing items)
 *
 * Mirrors PostgreSQL `public.start_event_draw` RPC logic.
 */
export function generateSattoloDerangement<T>(items: readonly T[]): Map<T, T> {
  const n = items.length;
  if (n < 2) {
    throw new Error("Derangement requires at least 2 participants");
  }

  const targets = [...items];
  for (let i = n - 1; i >= 1; i--) {
    // Cryptographically secure random integer in [0, i - 1]
    const j = randomInt(0, i);
    const tmp = targets[i];
    targets[i] = targets[j];
    targets[j] = tmp;
  }

  const mapping = new Map<T, T>();
  for (let i = 0; i < n; i++) {
    mapping.set(items[i], targets[i]);
  }
  return mapping;
}

/**
 * Verifies a draw result satisfies strict Derangement invariants:
 * 1. Exact same set of drawers and targets (bijection / no duplicates)
 * 2. Zero self-assignments (drawer !== target for every participant)
 */
export function verifyDerangement<T>(
  participants: readonly T[],
  mapping: Map<T, T>
): { valid: boolean; reason?: string } {
  if (mapping.size !== participants.length) {
    return { valid: false, reason: "Assignment count mismatch" };
  }

  const expectedSet = new Set(participants);
  const seenTargets = new Set<T>();

  for (const drawer of participants) {
    const target = mapping.get(drawer);
    if (target === undefined) {
      return { valid: false, reason: "Missing assignment for participant" };
    }
    if (!expectedSet.has(target)) {
      return { valid: false, reason: "Unknown target assigned" };
    }
    if (drawer === target) {
      return { valid: false, reason: "Self-draw detected" };
    }
    if (seenTargets.has(target)) {
      return { valid: false, reason: "Duplicate target assigned" };
    }
    seenTargets.add(target);
  }

  return { valid: true };
}
