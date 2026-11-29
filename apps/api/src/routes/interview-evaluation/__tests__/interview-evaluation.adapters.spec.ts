import type { AiClient } from '@hireflow/ai';
import { describe, expect, it, vi } from 'vitest';
import { AnswerSource } from '../../../generated/prisma/client.js';
import {
  DefaultInterviewEvaluatorService,
  resolveParsedJd,
  toAiTurns,
  type EvaluateInterviewInput,
} from '../interview-evaluation.adapters.js';

const ANSWER = 'Tôi dùng composite index theo thứ tự cột lọc để giảm thời gian truy vấn.';

const PARSED_JD = {
  schemaVersion: 1,
  requiredSkills: ['PostgreSQL', 'NestJS'],
  preferredSkills: [],
  minYearsExperience: 2,
  level: 'middle',
  educationRequirement: null,
  responsibilities: ['Phát triển API'],
  domain: 'Backend Engineering',
};

function buildInput(overrides: Partial<EvaluateInterviewInput> = {}): EvaluateInterviewInput {
  return {
    jobTitle: 'Backend Engineer',
    requiredSkills: ['PostgreSQL', 'NestJS'],
    parsedJd: PARSED_JD,
    rubricWeights: { technical: 40, communication: 20, relevance: 20, evidence: 20 },
    screeningResult: null,
    turns: [
      {
        orderIndex: 1,
        question: 'Bạn tối ưu truy vấn PostgreSQL thế nào?',
        questionType: 'TECHNICAL',
        targetSkill: 'PostgreSQL',
        answerText: ANSWER,
        source: AnswerSource.VOICE,
        isEmpty: false,
      },
      {
        orderIndex: 2,
        question: 'Kể về một sự cố bạn đã xử lý.',
        questionType: 'EXPERIENCE',
        targetSkill: null,
        answerText: null,
        source: AnswerSource.TEXT,
        isEmpty: true,
      },
    ],
    ...overrides,
  };
}

const criterion = (score: number, quotes: string[] = []) => ({
  quotes,
  comment: `Nhận xét ${score}.`,
  score,
});

const SCORE_RESPONSE = {
  technical: criterion(8, ['composite index theo thứ tự cột lọc', 'không có trong câu trả lời']),
  communication: criterion(7),
  relevance: criterion(6),
  evidence: criterion(3),
  summary: 'Ứng viên nắm chắc PostgreSQL nhưng bỏ trống câu 2.',
};

const FEEDBACK_RESPONSE = {
  strengths: ['Bạn hiểu rõ cách dùng index trong PostgreSQL.', 'Bạn diễn đạt mạch lạc.'],
  improvements: ['Bạn nên chuẩn bị ví dụ về xử lý sự cố.'],
  suggestions: ['Hãy ghi lại một sự cố bạn từng xử lý theo mô hình STAR.', 'Luyện kể dự án.'],
};

function buildService() {
  const generateStructured = vi
    .fn()
    .mockResolvedValueOnce(SCORE_RESPONSE)
    .mockResolvedValueOnce(FEEDBACK_RESPONSE);
  const service = new DefaultInterviewEvaluatorService({
    generateStructured,
  } as unknown as AiClient);
  return { service, generateStructured };
}

describe('DefaultInterviewEvaluatorService', () => {
  it('gọi evaluateInterview của @hireflow/ai và đổi kết quả về cột InterviewResult', async () => {
    const { service, generateStructured } = buildService();
    const output = await service.evaluateInterview(buildInput());

    expect(generateStructured).toHaveBeenCalledTimes(2);
    expect(output).toEqual({
      technicalScore: 80,
      communicationScore: 70,
      relevanceScore: 60,
      evidenceScore: 30,
      // 8×4 + 7×2 + 6×2 + 3×2 = 64
      totalScore: 64,
      feedbackSummary: 'Ứng viên nắm chắc PostgreSQL nhưng bỏ trống câu 2.',
      evidenceQuotes: {
        technical: { comment: 'Nhận xét 8.', quotes: ['composite index theo thứ tự cột lọc'] },
        communication: { comment: 'Nhận xét 7.', quotes: [] },
        relevance: { comment: 'Nhận xét 6.', quotes: [] },
        evidence: { comment: 'Nhận xét 3.', quotes: [] },
      },
      candidateFeedback: FEEDBACK_RESPONSE,
    });

    const scorePrompt = generateStructured.mock.calls[0][0] as string;
    expect(scorePrompt).toContain('Q1 [TECHNICAL · PostgreSQL] [VOICE]');
    expect(scorePrompt).toContain('A2: (no answer)');
  });

  it('dùng trọng số rubric của job', async () => {
    const { service } = buildService();
    const output = await service.evaluateInterview(
      buildInput({
        rubricWeights: { technical: 25, communication: 25, relevance: 25, evidence: 25 },
      }),
    );
    // (8 + 7 + 6 + 3) × 10 / 4 = 60
    expect(output.totalScore).toBe(60);
  });
});

describe('toAiTurns', () => {
  it('câu bỏ trống → answer null', () => {
    const turns = toAiTurns(buildInput().turns);
    expect(turns[0]).toEqual({
      order: 1,
      question: 'Bạn tối ưu truy vấn PostgreSQL thế nào?',
      type: 'TECHNICAL',
      targetSkill: 'PostgreSQL',
      answer: ANSWER,
      source: 'VOICE',
    });
    expect(turns[1].answer).toBeNull();
  });
});

describe('resolveParsedJd', () => {
  it('parsedJd hợp lệ → dùng nguyên', () => {
    expect(resolveParsedJd(buildInput())).toEqual(PARSED_JD);
  });

  it('parsedJd null / sai → dựng từ requiredSkills và tên vị trí', () => {
    const jd = resolveParsedJd(buildInput({ parsedJd: null }));
    expect(jd.requiredSkills).toEqual(['PostgreSQL', 'NestJS']);
    expect(jd.domain).toBe('Backend Engineer');
    expect(jd.responsibilities).toEqual([]);
  });
});
