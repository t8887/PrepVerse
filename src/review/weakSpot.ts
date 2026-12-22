import type { QueueCard } from './queue';

/**
 * Re-orders a queue so the weak domain gets ~60 % of slots,
 * interleaved at a 3:2 ratio (3 weak per 2 other).
 * If there are not enough weak cards the remaining slots are filled from other domains.
 * Returns the input unchanged when weakDomain is null.
 */
export function buildWeakSpotQueue(
  queue: QueueCard[],
  weakDomain: string | null,
): QueueCard[] {
  if (!weakDomain || queue.length === 0) return queue;

  const weak = queue.filter((c) => c.domain === weakDomain);
  const other = queue.filter((c) => c.domain !== weakDomain);

  const total = queue.length;
  const weakTarget = Math.round(total * 0.6);
  const weakSlice = weak.slice(0, Math.max(weakTarget, weak.length));
  const otherSlice = other.slice(0, total - weakSlice.length);

  // Interleave at 3:2 (3 weak cards then 2 other cards)
  const result: QueueCard[] = [];
  let wi = 0;
  let oi = 0;
  while (wi < weakSlice.length || oi < otherSlice.length) {
    for (let i = 0; i < 3 && wi < weakSlice.length; i++, wi++) {
      result.push(weakSlice[wi]!);
    }
    for (let i = 0; i < 2 && oi < otherSlice.length; i++, oi++) {
      result.push(otherSlice[oi]!);
    }
  }
  return result;
}
