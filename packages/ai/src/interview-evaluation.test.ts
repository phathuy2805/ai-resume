import { describe, expect, it, vi } from 'vitest';
import type { AiClient } from './client.js';
import { AiConfigError, AiRateLimitError } from './errors.js';
import type { FeedbackResponse } from './feedback.js';
import {
  buildInterviewScorePrompt,
  clampCriterionScore,
  computeInterviewTotal,
  DEFAULT_INTERVIEW_WEIGHTS,
  evaluateInterview,
  INTERVIEW_SCORE_SYSTEM_INSTRUCTION,
  InterviewEvaluationStepError,
  InterviewScoreResponseSchema,
  resolveInterviewWeights,
  scoreInterview,
  verifyInterviewQuotes,
  type InterviewScoreResponse,
  type InterviewTurnInput,
  type ScoreInterviewInput,
} from './interview-evaluation.js';
import { PARSED_JD_SCHEMA_VERSION, type ParsedJd } from './jd.js';
import type { AiLogger } from './logger.js';
import { normalizeForMatch } from './text.js';

const JD: ParsedJd = {
  schemaVersion: PARSED_JD_SCHEMA_VERSION,
  requiredSkills: ['NodeJS', 'NestJS', 'PostgreSQL'],
  preferredSkills: ['Redis'],
  minYearsExperience: 2,
  level: 'middle',
  educationRequirement: null,
  responsibilities: ['Phát triển RESTful API'],
  domain: 'Backend Engineering',
};

const ANSWER_1 =
  'Guard dùng để kiểm tra quyền trước khi vào handler, còn interceptor bọc quanh handler để log hoặc đổi kết quả.';
const ANSWER_2 =
  'Em đã giảm thời gian phản hồi API thanh toán từ 800ms xuống 200ms bằng cách thêm index.';

const TURNS: InterviewTurnInput[] = [
  {
    order: 2,
    question: 'Bạn đã tối ưu truy vấn ở dự án nào?',
    type: 'EXPERIENCE',
    targetSkill: 'PostgreSQL',
    answer: ANSWER_2,
    source: 'TEXT',
  },
  {
    order: 1,
    question: 'Guard và interceptor trong NestJS khác nhau thế nào?',
    type: 'TECHNICAL',
    targetSkill: 'NestJS',
    answer: ANSWER_1,
    source: 'VOICE',
  },
  {
    order: 3,
    question: 'Bạn dùng Redis khi nào?',
    type: 'TECHNICAL',
    targetSkill: 'Redis',
    answer: '   ',
    source: 'VOICE',
  },
  {
    order: 4,
    question: 'Nếu API chậm bạn làm gì?',
    type: 'SITUATIONAL',
    targetSkill: null,
    answer: 'Xem log thôi.',
    source: 'TEXT',
  },
];

function input(overrides: Partial<ScoreInterviewInput> = {}): ScoreInterviewInput {
  return { turns: TURNS, parsedJd: JD, jobTitle: 'Backend Developer', ...overrides };
}

const criterion = (score: number, quotes: string[] = [], comment = 'Nhận xét.') => ({
  quotes,
  comment,
  score,
});

const RESPONSE: InterviewScoreResponse = {
  technical: criterion(7, ['guard dùng để kiểm tra quyền trước khi vào handler']),
  communication: criterion(6, ['Câu này không có trong câu trả lời']),
  relevance: criterion(8),
  evidence: criterion(9, ['từ 800ms xuống 200ms', 'từ 800ms xuống 200ms', 'thêm index']),
  summary: '  Ứng viên nắm vững NestJS.  ',
};

const FEEDBACK: FeedbackResponse = {
  strengths: ['Bạn giải thích rõ guard và interceptor.', 'Bạn có kinh nghiệm tối ưu truy vấn.'],
  improvements: ['Bạn nên tìm hiểu thêm về Redis.'],
  suggestions: ['Hãy thử xây một API có cache bằng Redis.', 'Luyện trả lời theo mô hình STAR.'],
};

function fakeAi(...responses: unknown[]) {
  const generateStructured = vi.fn();
  for (const response of responses) {
    if (response instanceof Error) generateStructured.mockRejectedValueOnce(response);
    else generateStructured.mockResolvedValueOnce(response);
  }
  return { ai: { generateStructured } as unknown as AiClient, generateStructured };
}

function fakeLogger() {
  return {
    log: vi.fn<(message: string) => void>(),
    warn: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  } satisfies AiLogger;
}

describe('resolveInterviewWeights', () => {
  it('mặc định 40-20-20-20', () => {
    expect(resolveInterviewWeights()).toEqual({
      technical: 40,
      communication: 20,
      relevance: 20,
      evidence: 20,
    });
  });

  it('nhận trọng số của job', () => {
    const weights = { technical: 25, communication: 25, relevance: 25, evidence: 25 };
    expect(resolveInterviewWeights(weights)).toEqual(weights);
  });

  it('tổng khác 100 hoặc trọng số âm → AiConfigError', () => {
    expect(() => resolveInterviewWeights({ technical: 50 })).toThrow(AiConfigError);
    expect(() =>
      resolveInterviewWeights({ technical: 80, communication: -20, relevance: 20, evidence: 20 }),
    ).toThrow(AiConfigError);
  });
});

describe('computeInterviewTotal', () => {
  const scores = (t: number, c: number, r: number, e: number) => ({
    technical: { score: t },
    communication: { score: c },
    relevance: { score: r },
    evidence: { score: e },
  });

  it('Σ điểm × 10 × trọng số / 100, làm tròn', () => {
    // 7×4 + 6×2 + 8×2 + 9×2 = 74
    expect(computeInterviewTotal(scores(7, 6, 8, 9), DEFAULT_INTERVIEW_WEIGHTS)).toBe(74);
    expect(computeInterviewTotal(scores(10, 10, 10, 10), DEFAULT_INTERVIEW_WEIGHTS)).toBe(100);
    expect(computeInterviewTotal(scores(0, 0, 0, 0), DEFAULT_INTERVIEW_WEIGHTS)).toBe(0);
  });

  it('theo trọng số tùy chỉnh', () => {
    const weights = { technical: 10, communication: 30, relevance: 30, evidence: 30 };
    // 5×1 + 7×3 + 7×3 + 8×3 = 71
    expect(computeInterviewTotal(scores(5, 7, 7, 8), weights)).toBe(71);
    // (5 + 5 + 6 + 5) × 10 × 25 / 100 = 52,5 → làm tròn lên 53
    expect(
      computeInterviewTotal(scores(5, 5, 6, 5), {
        technical: 25,
        communication: 25,
        relevance: 25,
        evidence: 25,
      }),
    ).toBe(53);
  });
});

describe('clampCriterionScore', () => {
  it.each([
    [7.4, 7],
    [7.5, 8],
    [-2, 0],
    [12, 10],
    [Number.NaN, 0],
  ])('%d → %d', (raw, expected) => {
    expect(clampCriterionScore(raw)).toBe(expected);
  });
});

describe('verifyInterviewQuotes', () => {
  const answers = [ANSWER_1, ANSWER_2].map(normalizeForMatch);

  it('giữ trích dẫn có trong câu trả lời (khác hoa thường, có ngoặc kép)', () => {
    const result = verifyInterviewQuotes(['"Guard dùng để kiểm tra quyền"'], answers);
    expect(result).toEqual({ quotes: ['Guard dùng để kiểm tra quyền'], checked: 1, dropped: 0 });
  });

  it('bỏ trích dẫn không có, bỏ trùng, tối đa 2', () => {
    const result = verifyInterviewQuotes(
      [
        'không có câu này',
        'thêm index',
        'thêm index',
        'interceptor bọc quanh handler',
        '800ms',
        '',
      ],
      answers,
    );
    expect(result.quotes).toEqual(['thêm index', 'interceptor bọc quanh handler']);
    expect(result.checked).toBe(5);
    expect(result.dropped).toBe(1);
  });

  it('không ghép hai câu trả lời với nhau', () => {
    const across = 'đổi kết quả. Em đã giảm';
    expect(verifyInterviewQuotes([across], answers).quotes).toEqual([]);
  });
});

describe('buildInterviewScorePrompt', () => {
  const prompt = buildInterviewScorePrompt(input());

  it('có JD và tên vị trí', () => {
    expect(prompt).toContain('Title: Backend Developer');
    expect(prompt).toContain('Required skills: NodeJS, NestJS, PostgreSQL');
    expect(prompt).toContain('- Phát triển RESTful API');
  });

  it('sắp theo thứ tự câu, đánh dấu loại câu, kỹ năng, nguồn', () => {
    expect(prompt.indexOf('Q1 [TECHNICAL · NestJS] [VOICE]')).toBeGreaterThan(-1);
    expect(prompt.indexOf('Q1')).toBeLessThan(
      prompt.indexOf('Q2 [EXPERIENCE · PostgreSQL] [TEXT]'),
    );
    expect(prompt).toContain('Q4 [SITUATIONAL] [TEXT]');
  });

  it('đánh dấu câu bỏ trống và câu quá ngắn', () => {
    expect(prompt).toContain('A3: (no answer)');
    expect(prompt).toContain('A4 (very short): Xem log thôi.');
    expect(prompt).toContain(`A1: ${ANSWER_1}`);
  });

  it('system instruction dặn không trừ điểm lỗi nhận dạng giọng nói', () => {
    expect(INTERVIEW_SCORE_SYSTEM_INSTRUCTION).toContain('machine transcripts');
    expect(INTERVIEW_SCORE_SYSTEM_INSTRUCTION).toContain('Never lower any score for spelling');
  });
});

describe('scoreInterview', () => {
  it('gọi Gemini 1 lần (temperature 0), kiểm chứng trích dẫn, tính tổng bằng code', async () => {
    const { ai, generateStructured } = fakeAi(RESPONSE);
    const logger = fakeLogger();
    const score = await scoreInterview(ai, input(), { logger, timeoutMs: 1000 });

    expect(generateStructured).toHaveBeenCalledTimes(1);
    const [, schema, options] = generateStructured.mock.calls[0]!;
    expect(schema).toBe(InterviewScoreResponseSchema);
    expect(options).toMatchObject({ temperature: 0, timeoutMs: 1000 });
    expect(options).not.toHaveProperty('logger');

    expect(score.criteria.technical).toEqual({
      score: 7,
      comment: 'Nhận xét.',
      quotes: ['guard dùng để kiểm tra quyền trước khi vào handler'],
    });
    expect(score.criteria.communication.quotes).toEqual([]);
    expect(score.criteria.evidence.quotes).toEqual(['từ 800ms xuống 200ms', 'thêm index']);
    expect(score.total).toBe(74);
    expect(score.summary).toBe('Ứng viên nắm vững NestJS.');
    expect(logger.warn).toHaveBeenCalledWith(
      'scoreInterview: dropped 1/5 quotes not found in answers',
    );
  });

  it('dùng trọng số của job', async () => {
    const { ai } = fakeAi(RESPONSE);
    const weights = { technical: 25, communication: 25, relevance: 25, evidence: 25 };
    const score = await scoreInterview(ai, input({ weights }), { logger: fakeLogger() });
    // (7 + 6 + 8 + 9) × 10 / 4 = 75
    expect(score.total).toBe(75);
  });

  it('kẹp điểm ngoài 0–10, nhận xét rỗng → nhận xét mặc định', async () => {
    const { ai } = fakeAi({
      ...RESPONSE,
      technical: criterion(14),
      communication: criterion(-1, [], '  '),
    });
    const score = await scoreInterview(ai, input(), { logger: fakeLogger() });
    expect(score.criteria.technical.score).toBe(10);
    expect(score.criteria.communication.score).toBe(0);
    expect(score.criteria.communication.comment).not.toBe('');
  });

  it('mọi câu bỏ trống → 0 điểm, không gọi Gemini', async () => {
    const { ai, generateStructured } = fakeAi();
    const turns = TURNS.map((turn) => ({ ...turn, answer: null }));
    const score = await scoreInterview(ai, input({ turns }));
    expect(generateStructured).not.toHaveBeenCalled();
    expect(score.total).toBe(0);
    expect(score.criteria.technical.score).toBe(0);
    expect(score.criteria.technical.comment).toContain('không trả lời');
  });

  it('trọng số sai → AiConfigError, không gọi Gemini', async () => {
    const { ai, generateStructured } = fakeAi(RESPONSE);
    await expect(scoreInterview(ai, input({ weights: { technical: 90 } }))).rejects.toThrow(
      AiConfigError,
    );
    expect(generateStructured).not.toHaveBeenCalled();
  });
});

describe('evaluateInterview', () => {
  it('scoreInterview → generateFeedback, trả score, feedback, timings', async () => {
    const { ai, generateStructured } = fakeAi(RESPONSE, FEEDBACK);
    const result = await evaluateInterview(
      ai,
      { ...input(), screening: null },
      { logger: fakeLogger() },
    );

    expect(generateStructured).toHaveBeenCalledTimes(2);
    expect(result.score.total).toBe(74);
    expect(result.feedback).toEqual(FEEDBACK);
    expect(result.timings.totalMs).toBeGreaterThanOrEqual(0);
    expect(Object.keys(result.timings)).toEqual(['scoreMs', 'feedbackMs', 'totalMs']);

    // Prompt phản hồi không có con số điểm
    const feedbackPrompt = generateStructured.mock.calls[1]![0] as string;
    expect(feedbackPrompt).toContain('INTERVIEW NOTES');
    expect(feedbackPrompt).not.toMatch(/\b74\b/);
  });

  it('lỗi bước chấm → InterviewEvaluationStepError step SCORE', async () => {
    const { ai } = fakeAi(new AiRateLimitError());
    const error = await evaluateInterview(ai, { ...input(), screening: null }).catch((e) => e);
    expect(error).toBeInstanceOf(InterviewEvaluationStepError);
    expect(error.step).toBe('SCORE');
    expect(error.cause).toBeInstanceOf(AiRateLimitError);
    expect(error.message).toBe('Interview evaluation failed at SCORE: Gemini rate limit exceeded');
  });

  it('lỗi bước phản hồi → step FEEDBACK', async () => {
    const { ai } = fakeAi(RESPONSE, new AiRateLimitError());
    const error = await evaluateInterview(
      ai,
      { ...input(), screening: null },
      { logger: fakeLogger() },
    ).catch((e) => e);
    expect(error).toBeInstanceOf(InterviewEvaluationStepError);
    expect(error.step).toBe('FEEDBACK');
  });
});
