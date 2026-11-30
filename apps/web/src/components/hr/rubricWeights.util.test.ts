import { describe, expect, it } from 'vitest';
import { DEFAULT_RUBRIC_WEIGHTS, rebalanceRubricWeights } from './rubricWeights.util';

const sumOf = (w: { technical: number; communication: number; relevance: number; evidence: number }) =>
  w.technical + w.communication + w.relevance + w.evidence;

describe('rebalanceRubricWeights', () => {
  it('tự cân bằng 3 trọng số còn lại theo tỷ lệ để tổng luôn bằng 100', () => {
    const next = rebalanceRubricWeights(DEFAULT_RUBRIC_WEIGHTS, 'technical', 70);
    expect(next.technical).toBe(70);
    expect(sumOf(next)).toBe(100);
    expect(next.relevance).toBeGreaterThanOrEqual(next.communication);
    expect(next.communication).toBeGreaterThanOrEqual(next.evidence);
  });

  it('khi đặt 1 tiêu chí = 100 thì 3 tiêu chí còn lại về 0', () => {
    const next = rebalanceRubricWeights(DEFAULT_RUBRIC_WEIGHTS, 'communication', 100);
    expect(next).toEqual({ technical: 0, communication: 100, relevance: 0, evidence: 0 });
  });

  it('khi 3 tiêu chí còn lại đang bằng 0 mà giảm tiêu chí hiện tại, chia đều phần dư đủ 100', () => {
    const next = rebalanceRubricWeights(
      { technical: 100, communication: 0, relevance: 0, evidence: 0 },
      'technical',
      40,
    );
    expect(next.technical).toBe(40);
    expect(sumOf(next)).toBe(100);
    expect(next.communication).toBe(20);
    expect(next.relevance).toBe(20);
    expect(next.evidence).toBe(20);
  });

  it('giới hạn giá trị trong [0, 100] và làm tròn số nguyên', () => {
    const over = rebalanceRubricWeights(DEFAULT_RUBRIC_WEIGHTS, 'evidence', 130);
    expect(over.evidence).toBe(100);
    expect(sumOf(over)).toBe(100);

    const under = rebalanceRubricWeights(DEFAULT_RUBRIC_WEIGHTS, 'evidence', -10);
    expect(under.evidence).toBe(0);
    expect(sumOf(under)).toBe(100);
  });

  it('giữ nguyên các tiêu chí đã khoá và chỉ cân bằng các tiêu chí chưa khoá', () => {
    const locked = new Set<'technical'>(['technical']);
    const next = rebalanceRubricWeights(DEFAULT_RUBRIC_WEIGHTS, 'communication', 40, locked);
    expect(next.technical).toBe(40);
    expect(next.communication).toBe(40);
    expect(sumOf(next)).toBe(100);
    expect(next.relevance + next.evidence).toBe(20);
  });

  it('giới hạn giá trị tối đa theo phần còn lại khi có tiêu chí đã khoá', () => {
    const locked = new Set<'technical' | 'communication'>(['technical', 'communication']);
    const next = rebalanceRubricWeights(DEFAULT_RUBRIC_WEIGHTS, 'relevance', 80, locked);
    expect(next.technical).toBe(40);
    expect(next.communication).toBe(20);
    expect(next.relevance).toBe(40);
    expect(next.evidence).toBe(0);
    expect(sumOf(next)).toBe(100);
  });

  it('không thay đổi tiêu chí đang bị khoá', () => {
    const locked = new Set<'technical'>(['technical']);
    const next = rebalanceRubricWeights(DEFAULT_RUBRIC_WEIGHTS, 'technical', 80, locked);
    expect(next).toEqual(DEFAULT_RUBRIC_WEIGHTS);
  });
});
