/**
 * Shared opt-in `meta.statusCounts` aggregation helper for admin list routes.
 *
 * When a caller passes `?include=statusCounts` (alone or comma-separated with
 * other include flags), a list route runs one MongoDB `$group` aggregation over
 * its base filter (the active query filters without `status` / `isActive`) and
 * attaches `meta.statusCounts` alongside the paginated rows.
 */

export interface AggregateModel {
  aggregate: (pipeline: Record<string, unknown>[]) => Promise<unknown[]>;
}

/**
 * Parses a comma-separated `?include=` query parameter into a trimmed Set.
 */
export function parseIncludeSet(raw: string | undefined): Set<string> {
  if (!raw) return new Set();
  const set = new Set<string>();
  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (trimmed) set.add(trimmed);
  }
  return set;
}

/**
 * Returns a zero-initialized status count map containing `all` plus every
 * domain key in `keys`.
 */
export function buildZeroStatusCounts(keys: readonly string[]): Record<string, number> {
  const counts: Record<string, number> = { all: 0 };
  for (const key of keys) {
    counts[key] = 0;
  }
  return counts;
}

/**
 * Runs a single `$match` + `$group` aggregation over `match`, grouping by
 * `$<groupField>`, and returns a zero-initialized count map with `all` equal
 * to the total matched document count.
 */
export async function aggregateStatusCounts(
  model: AggregateModel,
  match: Record<string, unknown>,
  groupField: string,
  keys: readonly string[],
): Promise<Record<string, number>> {
  const pipeline: Record<string, unknown>[] = [];
  if (Object.keys(match).length > 0) {
    pipeline.push({ $match: match });
  }
  pipeline.push({ $group: { _id: `$${groupField}`, count: { $sum: 1 } } });

  const agg = (await model.aggregate(pipeline)) as Array<{ _id: unknown; count: number }>;
  const counts = buildZeroStatusCounts(keys);

  let total = 0;
  for (const item of agg) {
    const key = String(item._id);
    if (key in counts) {
      counts[key] = item.count;
    }
    total += item.count;
  }
  counts.all = total;
  return counts;
}
