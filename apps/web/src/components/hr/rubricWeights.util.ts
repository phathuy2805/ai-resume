import type { RubricWeights } from '@/types/jobs';

export type RubricWeightKey = keyof RubricWeights;

export const RUBRIC_KEYS: readonly RubricWeightKey[] = [
  'technical',
  'communication',
  'relevance',
  'evidence',
];

export const DEFAULT_RUBRIC_WEIGHTS: RubricWeights = {
  technical: 40,
  communication: 20,
  relevance: 25,
  evidence: 15,
};

/**
 * Khi HR xoay hoặc nhập 1 trọng số, tự động điều chỉnh các trọng số CHƯA KHOÁ còn lại
 * theo tỷ lệ hiện tại (Largest Remainder Method) để tổng 4 số nguyên LUÔN bằng 100
 * và không làm thay đổi các tiêu chí đã khoá.
 */
export function rebalanceRubricWeights(
  current: RubricWeights,
  changedKey: RubricWeightKey,
  rawNextValue: number,
  lockedKeys: ReadonlySet<RubricWeightKey> | readonly RubricWeightKey[] = [],
): RubricWeights {
  const locked = lockedKeys instanceof Set ? lockedKeys : new Set(lockedKeys);

  // Tiêu chí đã khoá thì giữ nguyên.
  if (locked.has(changedKey)) {
    return current;
  }

  const unlockedOthers = RUBRIC_KEYS.filter((key) => key !== changedKey && !locked.has(key));
  const lockedSum = RUBRIC_KEYS.reduce(
    (sum, key) => (key !== changedKey && locked.has(key) ? sum + Math.max(0, current[key] ?? 0) : sum),
    0,
  );
  const maxAllowed = Math.max(0, 100 - lockedSum);

  // Nếu 3 tiêu chí kia đều đã khoá thì tiêu chí cuối buộc giữ đúng phần còn lại.
  if (unlockedOthers.length === 0) {
    return { ...current, [changedKey]: maxAllowed };
  }

  const nextValue = Number.isFinite(rawNextValue)
    ? Math.max(0, Math.min(maxAllowed, Math.round(rawNextValue)))
    : 0;

  const remaining = maxAllowed - nextValue;
  const next: RubricWeights = { ...current, [changedKey]: nextValue };

  if (remaining === 0) {
    for (const key of unlockedOthers) next[key] = 0;
    return next;
  }

  const othersSum = unlockedOthers.reduce((sum, key) => sum + Math.max(0, current[key] ?? 0), 0);

  if (othersSum === 0) {
    const base = Math.floor(remaining / unlockedOthers.length);
    let leftover = remaining - base * unlockedOthers.length;
    for (const key of unlockedOthers) {
      next[key] = base + (leftover > 0 ? 1 : 0);
      if (leftover > 0) leftover -= 1;
    }
    return next;
  }

  const exactShares = unlockedOthers.map((key) => {
    const exact = (Math.max(0, current[key] ?? 0) / othersSum) * remaining;
    const floored = Math.floor(exact);
    return { key, floored, remainder: exact - floored };
  });

  const leftover = remaining - exactShares.reduce((sum, item) => sum + item.floored, 0);
  const byRemainder = [...exactShares].sort((a, b) => b.remainder - a.remainder);

  for (const item of exactShares) {
    next[item.key] = item.floored;
  }
  for (let i = 0; i < leftover; i += 1) {
    const target = byRemainder[i % byRemainder.length];
    if (target) {
      next[target.key] += 1;
    }
  }

  return next;
}
