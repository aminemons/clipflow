import type { Clip } from "./editorTypes";

type TimedClip = Pick<Clip, "start" | "end" | "pause_cuts">;

export function clipSourceRanges(clip: TimedClip) {
  const ranges: { start: number; end: number }[] = [];
  let position = clip.start;
  for (const gap of [...(clip.pause_cuts ?? [])].sort((first, second) => first.start - second.start)) {
    if (gap.start <= position || gap.end >= clip.end || gap.end <= gap.start) continue;
    ranges.push({ start: position, end: gap.start });
    position = gap.end;
  }
  ranges.push({ start: position, end: clip.end });
  return ranges;
}

export function sourceToCut(clip: TimedClip, time: number) {
  return clipSourceRanges(clip).reduce((total, range) =>
    total + Math.max(0, Math.min(time, range.end) - range.start), 0);
}

export function cutToSource(clip: TimedClip, time: number) {
  let remaining = Math.max(0, time);
  for (const range of clipSourceRanges(clip)) {
    const length = range.end - range.start;
    if (remaining < length) return range.start + remaining;
    remaining -= length;
  }
  return clip.end;
}
