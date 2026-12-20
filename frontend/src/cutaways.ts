import type { Cutaway, CutawayAsset } from "./editorTypes";

export function cutawayAt<T extends Cutaway>(items: T[], time: number) {
  return items.find(item => time >= item.start && time < item.start + item.duration);
}

export function normalizeCutaways(items: Cutaway[], total: number) {
  return items.flatMap(item => {
    const duration = Math.min(item.duration, total - item.start);
    return duration >= 0.05 ? [{ ...item, duration }] : [];
  });
}

export function checkCutaways(items: Cutaway[], assets: CutawayAsset[], total: number) {
  const sorted = items.map(({ asset, start, duration, offset }) => ({ asset, start, duration, offset })).sort((a, b) => a.start - b.start);
  for (const [index, item] of sorted.entries()) {
    const source = assets.find(value => value.id === item.asset);
    const previous = sorted[index - 1];
    if (!source || ![item.start, item.duration, item.offset].every(Number.isFinite) || item.start < 0 || item.offset < 0 ||
      item.duration < 0.05 || item.start + item.duration > total + 0.001 || item.offset + item.duration > source.duration + 0.001) {
      throw new Error("The B-roll must fit inside both the cut and its source video.");
    }
    if (previous && previous.start + previous.duration > item.start + 0.00001) {
      throw new Error("B-roll inserts cannot overlap. Move or shorten one of them.");
    }
  }
  return sorted;
}

export function nextCutawaySlot(items: Cutaway[], time: number, total: number, sourceDuration: number) {
  let start = Math.max(0, Math.min(time, total - 0.05));
  for (const item of [...items].sort((a, b) => a.start - b.start)) {
    if (start + 0.05 <= item.start) return { start, duration: Math.min(3, item.start - start, sourceDuration) };
    start = Math.max(start, item.start + item.duration);
  }
  return total - start >= 0.05 ? { start, duration: Math.min(3, total - start, sourceDuration) } : null;
}
