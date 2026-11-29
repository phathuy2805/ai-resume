import { describe, expect, it, vi } from 'vitest';
import type { AiClient } from './client.js';
import { AiInvalidResponseError } from './errors.js';
import type { Explanation } from './explanation.js';
import {
  buildFeedbackPrompt,
  cleanFeedback,
  containsScoreLeak,
  copiesHrText,
  collectHrTexts,
  criterionLevel,
  FEEDBACK_MAX_ATTEMPTS,
  FEEDBACK_SYSTEM_INSTRUCTION,
  FEEDBACK_TEMPERATURE,
  FeedbackResponseSchema,
  generateFeedback,
  type FeedbackResponse,
  type GenerateFeedbackInput,
} from './feedback.js';
import type { InterviewScore } from './interview-evaluation.js';
import { PARSED_JD_SCHEMA_VERSION, type ParsedJd } from './jd.js';
import type { AiLogger } from './logger.js';
import type { ScoreBreakdown } from './scoring.js';

const JD: ParsedJd = {
  schemaVersion: PARSED_JD_SCHEMA_VERSION,
  requiredSkills: ['NodeJS', 'NestJS', 'Docker'],
  preferredSkills: ['Redis'],
  minYearsExperience: 2,
  level: 'middle',
  educationRequirement: null,
  responsibilities: ['Phát triển RESTful API'],
  domain: 'Backend Engineering',
};

const BREAKDOWN: ScoreBreakdown = {
  requiredSkills: { score: 67, weight: 35, matched: ['NodeJS', 'NestJS'], missing: ['Docker'] },
  preferredSkills: { score: 0, weight: 10, matched: [], missing: ['Redis'] },
  experienceYears: { score: 100, weight: 15, candidateYears: 3, requiredYears: 2 },
  relevance: {
    score: 70,
    weight: 25,
    comment: 'Kinh nghiệm xây dựng API thanh toán khá sát với vị trí tuyển dụng.',
  },
  similarity: { score: 64, weight: 15, cosine: 0.86 },
  capped: false,
};

const EXPLANATION: Explanation = {
  strengths: [
    {
      point: 'Ứng viên có ba năm kinh nghiệm phát triển backend với NestJS.',
      quote: 'Backend developer 3 năm',
    },
  ],
  gaps: [{ skill: 'Docker', note: 'CV chưa thể hiện kinh nghiệm đóng gói ứng dụng bằng Docker.' }],
  summary: 'Ứng viên đạt 72 điểm, phù hợp khá tốt với vị trí.',
};

const INTERVIEW: Pick<InterviewScore, 'criteria'> = {
  criteria: {
    technical: { score: 8, comment: 'Ứng viên giải thích đúng guard và interceptor.', quotes: [] },
    communication: { score: 5, comment: 'Trả lời dài dòng.', quotes: [] },
    relevance: { score: 7, comment: 'Kinh nghiệm phù hợp với vị trí.', quotes: [] },
    evidence: { score: 2, comment: 'Hầu như không đưa ra ví dụ cụ thể.', quotes: [] },
  },
};

function input(overrides: Partial<GenerateFeedbackInput> = {}): GenerateFeedbackInput {
  return {
    screening: { breakdown: BREAKDOWN, explanation: EXPLANATION },
    interviewScore: INTERVIEW,
    parsedJd: JD,
    jobTitle: 'Backend Developer',
    ...overrides,
  };
}

const GOOD: FeedbackResponse = {
  strengths: ['Bạn nắm chắc cách dùng NestJS.', 'Bạn có kinh nghiệm thực tế với API thanh toán.'],
  improvements: ['Bạn nên bổ sung kỹ năng Docker.'],
  suggestions: [
    'Hãy đóng gói một dự án NodeJS cá nhân bằng Docker.',
    'Khi trả lời, hãy kèm một ví dụ cụ thể từ dự án.',
  ],
};

function fakeAi(...responses: FeedbackResponse[]) {
  const generateStructured = vi.fn();
  for (const response of responses) generateStructured.mockResolvedValueOnce(response);
  return { ai: { generateStructured } as unknown as AiClient, generateStructured };
}

function fakeLogger() {
  return {
    log: vi.fn<(message: string) => void>(),
    warn: vi.fn<(message: string) => void>(),
    error: vi.fn<(message: string) => void>(),
  } satisfies AiLogger;
}

describe('containsScoreLeak', () => {
  it.each([
    'Bạn đạt 7/10 ở phần chuyên môn.',
    'Điểm của bạn là 65.',
    'Bạn được 8 điểm phần giao tiếp.',
    'Bạn đạt 80% yêu cầu.',
    'Bạn chưa vượt ngưỡng đạt.',
    'Hệ thống đề xuất REJECT.',
    'Bạn tốt hơn nhiều ứng viên khác.',
  ])('phát hiện: %s', (text) => {
    expect(containsScoreLeak(text)).toBe(true);
  });

  it.each([
    'Bạn có 2 điểm mạnh nổi bật.',
    'Bạn có 3 năm kinh nghiệm với NodeJS.',
    'Hãy luyện tập thêm 2 dự án nhỏ.',
    'Bạn nên đề xuất giải pháp rõ ràng hơn.',
  ])('không báo nhầm: %s', (text) => {
    expect(containsScoreLeak(text)).toBe(false);
  });
});

describe('copiesHrText', () => {
  const hrTexts = collectHrTexts(input());

  it('chỉ lấy câu nhận xét đủ dài', () => {
    expect(hrTexts).toContain('kinh nghiệm xây dựng api thanh toán khá sát với vị trí tuyển dụng');
    expect(hrTexts).not.toContain('trả lời dài dòng');
  });

  it('phát hiện câu chép nguyên văn nhận xét cho HR', () => {
    expect(
      copiesHrText('Kinh nghiệm xây dựng API thanh toán khá sát với vị trí tuyển dụng.', hrTexts),
    ).toBe(true);
    expect(copiesHrText('Bạn có kinh nghiệm thực tế với API thanh toán.', hrTexts)).toBe(false);
  });
});

describe('criterionLevel', () => {
  it.each([
    [9, 'strong'],
    [7, 'strong'],
    [6, 'average'],
    [4, 'average'],
    [3, 'weak'],
  ])('%i → %s', (score, level) => {
    expect(criterionLevel(score)).toBe(level);
  });
});

describe('buildFeedbackPrompt', () => {
  it('có dữ kiện vòng CV và phỏng vấn nhưng không có con số điểm', () => {
    const prompt = buildFeedbackPrompt(input());
    expect(prompt).toContain('Required skills not shown in the CV: Docker');
    expect(prompt).toContain('- Ứng viên có ba năm kinh nghiệm phát triển backend với NestJS.');
    expect(prompt).toContain('Technical knowledge (strong): Ứng viên giải thích đúng');
    expect(prompt).toContain('Concrete examples and evidence (weak)');
    // Không có điểm breakdown (67, 70, 64), cosine, trọng số, summary vòng CV có điểm
    for (const number of ['67', '70', '64', '0.86', '35']) {
      expect(prompt).not.toContain(number);
    }
    expect(prompt).not.toContain('72 điểm');
  });

  it('chỉ có vòng CV → ghi rõ không có phỏng vấn', () => {
    const prompt = buildFeedbackPrompt(input({ interviewScore: undefined }));
    expect(prompt).toContain('No interview.');
    expect(prompt).toContain('CV NOTES');
  });

  it('chỉ có phỏng vấn → không có phần CV', () => {
    const prompt = buildFeedbackPrompt(input({ screening: null }));
    expect(prompt).not.toContain('CV NOTES');
    expect(prompt).toContain('INTERVIEW NOTES');
  });

  it('system instruction: xưng "bạn", cấm nhắc điểm, ngưỡng, so sánh', () => {
    expect(FEEDBACK_SYSTEM_INSTRUCTION).toContain('"bạn"');
    expect(FEEDBACK_SYSTEM_INSTRUCTION).toContain('Never mention scores');
    expect(FEEDBACK_SYSTEM_INSTRUCTION).toContain('Never compare with other candidates');
  });
});

describe('cleanFeedback', () => {
  it('trim, bỏ rỗng / trùng, tối đa 3 ý', () => {
    expect(
      cleanFeedback({
        strengths: [' A ', 'B', 'a', 'C', 'D'],
        improvements: ['', '  '],
        suggestions: ['X'],
      }),
    ).toEqual({ strengths: ['A', 'B', 'C'], improvements: [], suggestions: ['X'] });
  });
});

describe('generateFeedback', () => {
  it('gọi Gemini 1 lần với schema, temperature, system instruction', async () => {
    const { ai, generateStructured } = fakeAi(GOOD);
    const feedback = await generateFeedback(ai, input(), { logger: fakeLogger(), maxRetries: 1 });
    expect(feedback).toEqual(GOOD);
    expect(generateStructured).toHaveBeenCalledTimes(1);
    const [, schema, options] = generateStructured.mock.calls[0]!;
    expect(schema).toBe(FeedbackResponseSchema);
    expect(options).toMatchObject({
      temperature: FEEDBACK_TEMPERATURE,
      systemInstruction: FEEDBACK_SYSTEM_INSTRUCTION,
      maxRetries: 1,
    });
  });

  it('chỉ có vòng CV (W3-BE-04) vẫn chạy', async () => {
    const { ai } = fakeAi(GOOD);
    await expect(
      generateFeedback(ai, input({ interviewScore: undefined }), { logger: fakeLogger() }),
    ).resolves.toEqual(GOOD);
  });

  it('thiếu cả vòng CV lẫn phỏng vấn → RangeError, không gọi Gemini', async () => {
    const { ai, generateStructured } = fakeAi(GOOD);
    await expect(
      generateFeedback(ai, input({ screening: null, interviewScore: undefined })),
    ).rejects.toThrow(RangeError);
    expect(generateStructured).not.toHaveBeenCalled();
  });

  it('lộ điểm → gọi lại 1 lần kèm lời nhắc', async () => {
    const leaky = { ...GOOD, strengths: ['Bạn đạt 8/10 phần chuyên môn.', ...GOOD.strengths] };
    const { ai, generateStructured } = fakeAi(leaky, GOOD);
    const logger = fakeLogger();
    const feedback = await generateFeedback(ai, input(), { logger });
    expect(feedback).toEqual(GOOD);
    expect(generateStructured).toHaveBeenCalledTimes(2);
    expect(generateStructured.mock.calls[1]![0]).toContain('NOTE\n');
    expect(logger.warn).toHaveBeenCalledWith(
      'generateFeedback: attempt=1 1 items leak scores or copy HR notes',
    );
  });

  it('lần 2 vẫn lộ điểm / chép nhận xét HR → bỏ các ý đó', async () => {
    const bad = {
      ...GOOD,
      strengths: ['Bạn chưa vượt ngưỡng đạt.', ...GOOD.strengths],
      improvements: ['Kinh nghiệm xây dựng API thanh toán khá sát với vị trí tuyển dụng.'],
    };
    const { ai, generateStructured } = fakeAi(bad, bad);
    const feedback = await generateFeedback(ai, input(), { logger: fakeLogger() });
    expect(generateStructured).toHaveBeenCalledTimes(FEEDBACK_MAX_ATTEMPTS);
    expect(feedback).toEqual({ ...GOOD, improvements: [] });
  });

  it('không còn điểm mạnh và gợi ý nào → AiInvalidResponseError', async () => {
    const empty = { strengths: [], improvements: ['Bạn nên học Docker.'], suggestions: [' '] };
    const { ai } = fakeAi(empty);
    await expect(generateFeedback(ai, input(), { logger: fakeLogger() })).rejects.toThrow(
      AiInvalidResponseError,
    );
  });

  it('quá 200 từ chỉ ghi log', async () => {
    const long = { ...GOOD, suggestions: [Array.from({ length: 210 }, () => 'từ').join(' ')] };
    const { ai } = fakeAi(long);
    const logger = fakeLogger();
    const feedback = await generateFeedback(ai, input(), { logger });
    expect(feedback.suggestions).toHaveLength(1);
    expect(logger.warn).toHaveBeenCalledWith(expect.stringMatching(/words \(over 200\)/));
  });
});
