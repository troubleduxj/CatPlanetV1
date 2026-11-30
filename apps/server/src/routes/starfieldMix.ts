/**
 * Blends popular (most blessed) and newly lit public planets for the 3D starfield
 * without letting high-blessing stars crowd out freshly created memorial planets.
 */
export function mergeStarfieldRows<T extends { id: string }>(
  popularRows: readonly T[],
  recentRows: readonly T[],
  limit: number,
): T[] {
  if (limit <= 0) return [];
  const seen = new Set<string>();
  const out: T[] = [];

  // Interleave recent stars into the pool so newly lit planets survive tight caps too.
  const recentQuota = Math.min(recentRows.length, Math.max(2, Math.ceil(limit * 0.35)));
  const popularQuota = Math.max(0, limit - recentQuota);

  let pi = 0;
  let ri = 0;
  let addedPopular = 0;
  let addedRecent = 0;

  while (out.length < limit && (pi < popularRows.length || ri < recentRows.length)) {
    // 2 popular : 1 recent cadence until quotas are reached
    for (let step = 0; step < 2 && out.length < limit && addedPopular < popularQuota && pi < popularRows.length; step++) {
      const row = popularRows[pi++];
      if (row && !seen.has(row.id)) {
        seen.add(row.id);
        out.push(row);
        addedPopular++;
      }
    }
    if (out.length < limit && addedRecent < recentQuota && ri < recentRows.length) {
      const row = recentRows[ri++];
      if (row && !seen.has(row.id)) {
        seen.add(row.id);
        out.push(row);
        addedRecent++;
      }
    }
    // If one side exhausted its quota, top up from whichever list still has unseen rows
    if (addedPopular >= popularQuota && ri < recentRows.length && out.length < limit) {
      const row = recentRows[ri++];
      if (row && !seen.has(row.id)) {
        seen.add(row.id);
        out.push(row);
        addedRecent++;
      }
    } else if (addedRecent >= recentQuota && pi < popularRows.length && out.length < limit) {
      const row = popularRows[pi++];
      if (row && !seen.has(row.id)) {
        seen.add(row.id);
        out.push(row);
        addedPopular++;
      }
    } else if (
      (addedPopular >= popularQuota || pi >= popularRows.length) &&
      (addedRecent >= recentQuota || ri >= recentRows.length)
    ) {
      break;
    }
  }

  // Final backfill if duplicates reduced the count below limit
  while (out.length < limit && pi < popularRows.length) {
    const row = popularRows[pi++];
    if (row && !seen.has(row.id)) {
      seen.add(row.id);
      out.push(row);
    }
  }
  while (out.length < limit && ri < recentRows.length) {
    const row = recentRows[ri++];
    if (row && !seen.has(row.id)) {
      seen.add(row.id);
      out.push(row);
    }
  }

  return out;
}
