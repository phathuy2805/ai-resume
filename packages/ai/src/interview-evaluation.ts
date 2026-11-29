import { z } from 'zod';
import type { AiClient, CallOptions } from './client.js';
import { AiConfigError } from './errors.js';
import { verifyQuote } from './explanation.js';
import { generateFeedback, type CandidateFeedback, type FeedbackScreening } from './feedback.js';
import type { ParsedJd } from './jd.js';
import { consoleLogger, type AiLogger } from './logger.js';
import { normalizeForMatch } from './text.js';

// Đánh giá phiên phỏng vấn (W3-AI-02). BE gọi evaluateInterview 1 lần sau khi nhận dạng giọng nói toàn phiên (W3-BE-03).
// - Gemini chấm 4 tiêu chí 0–10 theo rubric, kèm nhận xét và trích dẫn; trích dẫn được kiểm chứng bằng code.
// - Điểm tổng 0–100 tính bằng code theo trọng số rubric của job, không để Gemini tự cộng.
// - Việc so điểm tổng với ngưỡng để ra PASS / REJECT do BE làm.

// ── Config ──────────────────────────────────────────────────────────────

export const INTERVIEW_CRITERIA = ['technical', 'communication', 'relevance', 'evidence'] as const;
/** technical: chuyên môn; communication: giao tiếp; relevance: mức độ phù hợp; evidence: bằng chứng cụ thể. */
export type InterviewCriterion = (typeof INTERVIEW_CRITERIA)[number];

/** Trọng số (%) của 4 tiêu chí, tổng bằng 100 (Job.rubricWeights). */
export type InterviewRubricWeights = Record<InterviewCriterion, number>;

export const DEFAULT_INTERVIEW_WEIGHTS: Readonly<InterviewRubricWeights> = Object.freeze({
  technical: 40,
  communication: 20,
  relevance: 20,
  evidence: 20,
});

/** Gộp trọng số truyền vào với mặc định và kiểm tra (≥ 0, tổng = 100). Sai thì ném AiConfigError. */
export function resolveInterviewWeights(
  weights: Partial<InterviewRubricWeights> = {},
): InterviewRubricWeights {
  const resolved = { ...DEFAULT_INTERVIEW_WEIGHTS, ...weights };
  for (const key of INTERVIEW_CRITERIA) {
    const weight = resolved[key];
    if (!Number.isFinite(weight) || weight < 0) {
      throw new AiConfigError(`Interview weight "${key}" must be a number ≥ 0 (got ${weight})`);
    }
  }
  const sum = INTERVIEW_CRITERIA.reduce((total, key) => total + resolved[key], 0);
  if (Math.abs(sum - 100) > 1e-9) {
    throw new AiConfigError(`Interview weights must add up to 100 (got ${sum})`);
  }
  return resolved;
}

// ── Đầu vào / kết quả ───────────────────────────────────────────────────

export interface InterviewTurnInput {
  /** Thứ tự câu hỏi (InterviewTurn.orderIndex). */
  order: number;
  question: string;
  /** InterviewTurn.questionType (TECHNICAL / SITUATIONAL / EXPERIENCE), nếu có. */
  type?: string | null;
  targetSkill?: string | null;
  /**
   * Câu trả lời (InterviewTurn.answerText): chữ ứng viên gõ hoặc transcript máy nhận dạng.
   * null / rỗng = bỏ trống (gồm NO_SPEECH và câu chưa trả lời khi phiên tự kết thúc do quá hạn).
   */
  answer: string | null;
  source: 'VOICE' | 'TEXT';
}

export interface CriterionScore {
  /** Số nguyên 0–10 theo rubric. */
  score: number;
  /** Nhận xét ngắn tiếng Việt, viết cho HR. */
  comment: string;
  /** 0–2 trích dẫn nguyên văn từ câu trả lời, đã kiểm chứng. */
  quotes: string[];
}

export interface InterviewScore {
  criteria: Record<InterviewCriterion, CriterionScore>;
  /** Điểm tổng, số nguyên 0–100, tính bằng code theo trọng số. */
  total: number;
  /** 2–3 câu tóm tắt cho HR (InterviewResult.feedbackSummary). */
  summary: string;
}

export interface ScoreInterviewInput {
  turns: readonly InterviewTurnInput[];
  parsedJd: ParsedJd;
  /** Job.rubricWeights; thiếu trường nào lấy theo mặc định 40-20-20-20. */
  weights?: Partial<InterviewRubricWeights> | null;
  /** Tên vị trí (Job.title); parsedJd không có trường này. */
  jobTitle?: string | null;
}

export interface ScoreInterviewOptions extends CallOptions {
  /** Nơi ghi log số trích dẫn bị bỏ. Mặc định console. */
  logger?: AiLogger;
}

/** Câu trả lời dưới chừng này từ được đánh dấu "quá ngắn" trong prompt. */
export const MIN_ANSWER_WORDS = 5;
export const MAX_QUOTES_PER_CRITERION = 2;

const EMPTY_SESSION_COMMENT =
  'Ứng viên không trả lời câu hỏi nào nên không có cơ sở đánh giá tiêu chí này.';
const EMPTY_SESSION_SUMMARY = 'Ứng viên không trả lời câu hỏi nào trong phiên phỏng vấn.';
const DEFAULT_COMMENT = 'Chưa có nhận xét cho tiêu chí này.';

// ── Phần tính bằng code ─────────────────────────────────────────────────

/** Điểm tổng 0–100 = Σ (điểm tiêu chí × 10 × trọng số) / 100, làm tròn. */
export function computeInterviewTotal(
  criteria: Record<InterviewCriterion, Pick<CriterionScore, 'score'>>,
  weights: InterviewRubricWeights,
): number {
  const weighted = INTERVIEW_CRITERIA.reduce(
    (total, key) => total + (criteria[key].score * 10 * weights[key]) / 100,
    0,
  );
  return Math.round(Math.min(100, Math.max(0, weighted)));
}

/** Làm tròn và kẹp điểm Gemini trả về trong 0–10. */
export function clampCriterionScore(score: number): number {
  if (!Number.isFinite(score)) return 0;
  return Math.min(10, Math.max(0, Math.round(score)));
}

function cleanAnswer(answer: string | null): string {
  return answer?.replace(/\s+/g, ' ').trim() ?? '';
}

function countWords(text: string): number {
  return text.split(/\s+/u).filter(Boolean).length;
}

export interface VerifiedQuotes {
  quotes: string[];
  /** Số trích dẫn Gemini đưa ra (không tính trích dẫn rỗng). */
  checked: number;
  /** Số trích dẫn không tìm thấy trong câu trả lời nào, đã bỏ. */
  dropped: number;
}

/**
 * Giữ trích dẫn xuất hiện nguyên văn trong một câu trả lời (so từng câu, không ghép các câu với nhau),
 * bỏ trùng, tối đa MAX_QUOTES_PER_CRITERION. `normalizedAnswers` là normalizeForMatch của từng câu trả lời.
 */
export function verifyInterviewQuotes(
  quotes: readonly string[],
  normalizedAnswers: readonly string[],
): VerifiedQuotes {
  const kept: string[] = [];
  const seen = new Set<string>();
  let checked = 0;
  let dropped = 0;
  for (const quote of quotes) {
    if (!quote.trim()) continue;
    checked += 1;
    let verified: string | null = null;
    for (const answer of normalizedAnswers) {
      verified = verifyQuote(quote, answer);
      if (verified !== null) break;
    }
    if (verified === null) {
      dropped += 1;
      continue;
    }
    const key = normalizeForMatch(verified);
    if (seen.has(key) || kept.length >= MAX_QUOTES_PER_CRITERION) continue;
    seen.add(key);
    kept.push(verified);
  }
  return { quotes: kept, checked, dropped };
}

// ── Phần Gemini ─────────────────────────────────────────────────────────

/** Trích dẫn đứng trước nhận xét và điểm để Gemini tìm bằng chứng trước rồi mới chấm. */
const CriterionResponseSchema = z.object({
  quotes: z
    .array(z.string())
    .describe(
      '0 to 2 short excerpts (under 25 words) copied character for character from the ANSWERS that support the score. [] if none.',
    ),
  comment: z
    .string()
    .describe('One or two short sentences in Vietnamese explaining the score for this criterion.'),
  score: z.number().describe('Integer from 0 to 10 following the rubric.'),
});

export const InterviewScoreResponseSchema = z.object({
  technical: CriterionResponseSchema,
  communication: CriterionResponseSchema,
  relevance: CriterionResponseSchema,
  evidence: CriterionResponseSchema,
  summary: z
    .string()
    .min(1)
    .describe('2 to 3 sentences in Vietnamese summarising the interview for HR.'),
});
export type InterviewScoreResponse = z.infer<typeof InterviewScoreResponseSchema>;

export const INTERVIEW_SCORE_SYSTEM_INSTRUCTION = `You are an experienced interviewer scoring a short first-round interview for an HR colleague.
You receive the job requirements and every question with the candidate's answer. Score the whole interview on 4 criteria, each an integer from 0 to 10, using this rubric:
technical — correctness and depth of knowledge against the job requirements.
  0-3: wrong, missing or only buzzwords. 4-6: basically correct but shallow or with gaps. 7-8: correct with clear reasoning and some depth. 9-10: precise, deep, discusses trade-offs or edge cases.
communication — clarity, structure, answering the actual question.
  0-3: off-topic, confusing or no real answer. 4-6: understandable but rambling or partly off-topic. 7-8: clear, structured, on point. 9-10: very clear, well structured, concise.
relevance — how well the candidate's experience and way of handling situations fit this role.
  0-3: little connection to the role. 4-6: partly related. 7-8: clearly related to the role's tasks. 9-10: directly matches the role's main responsibilities.
evidence — concrete examples, projects, numbers or results instead of general statements.
  0-3: only general statements. 4-6: some examples but vague. 7-8: specific examples or projects. 9-10: specific examples with measurable results.
Rules:
- Answers marked [VOICE] are machine transcripts that nobody corrected. Never lower any score for spelling, diacritics, punctuation or odd words caused by speech recognition; judge the meaning.
- "(no answer)" means the candidate gave no answer. Very short or missing answers must lower the criteria they affect, and the comment must say so (e.g. "Câu 3 bỏ trống").
- quotes: up to 2 short excerpts (under 25 words) copied character for character from the candidate's ANSWERS, never from the questions. Keep the original spelling and diacritics. Do not translate, paraphrase, fix typos or add words. Use [] when nothing fits.
- comment: one or two short sentences in Vietnamese with correct diacritics, neutral and factual, referring to the person as "ứng viên".
- summary: 2 to 3 sentences in Vietnamese on overall performance for HR, consistent with the scores.
- Judge only the answers. Ignore name, age, gender, accent, hometown or anything not related to the job.
- Do not add up the scores or mention weights.`;

function list(items: readonly string[]): string {
  return items.length ? items.join(', ') : 'none';
}

/** Prompt chấm: JOB + từng câu hỏi / câu trả lời (đánh dấu nguồn, câu bỏ trống, câu quá ngắn). */
export function buildInterviewScorePrompt(input: ScoreInterviewInput): string {
  const { parsedJd } = input;
  const job = [
    input.jobTitle?.trim() ? `Title: ${input.jobTitle.trim()}` : '',
    `Domain: ${parsedJd.domain}`,
    parsedJd.level ? `Level: ${parsedJd.level}` : '',
    `Required skills: ${list(parsedJd.requiredSkills)}`,
    `Preferred skills: ${list(parsedJd.preferredSkills)}`,
    parsedJd.responsibilities.length
      ? `Responsibilities:\n${parsedJd.responsibilities.map((item) => `- ${item}`).join('\n')}`
      : '',
  ].filter(Boolean);

  const turns = [...input.turns]
    .sort((a, b) => a.order - b.order)
    .map((turn) => {
      const tags = [turn.type?.trim(), turn.targetSkill?.trim()].filter(Boolean).join(' · ');
      const header = `Q${turn.order}${tags ? ` [${tags}]` : ''} [${turn.source}]: ${turn.question.trim()}`;
      const answer = cleanAnswer(turn.answer);
      if (answer === '') return `${header}\nA${turn.order}: (no answer)`;
      const short = countWords(answer) < MIN_ANSWER_WORDS ? ' (very short)' : '';
      return `${header}\nA${turn.order}${short}: ${answer}`;
    });

  return [`JOB\n${job.join('\n')}`, `INTERVIEW\n${turns.join('\n\n')}`].join('\n\n');
}

function emptySessionScore(): InterviewScore {
  const criterion = (): CriterionScore => ({
    score: 0,
    comment: EMPTY_SESSION_COMMENT,
    quotes: [],
  });
  return {
    criteria: {
      technical: criterion(),
      communication: criterion(),
      relevance: criterion(),
      evidence: criterion(),
    },
    total: 0,
    summary: EMPTY_SESSION_SUMMARY,
  };
}

/**
 * Chấm phiên phỏng vấn: 4 tiêu chí 0–10 kèm nhận xét + trích dẫn đã kiểm chứng, điểm tổng 0–100, tóm tắt cho HR.
 * Gọi Gemini 1 lần (temperature 0). Mọi câu đều bỏ trống thì không gọi Gemini, trả 0 điểm.
 *
 * @throws AiConfigError nếu trọng số sai (không gọi Gemini).
 * @throws các lỗi AiError của client (429, timeout, sai schema...).
 */
export async function scoreInterview(
  ai: AiClient,
  input: ScoreInterviewInput,
  options: ScoreInterviewOptions = {},
): Promise<InterviewScore> {
  const weights = resolveInterviewWeights(input.weights ?? {});
  const answers = input.turns.map((turn) => cleanAnswer(turn.answer)).filter(Boolean);
  if (answers.length === 0) return emptySessionScore();

  const { logger = consoleLogger, ...callOptions } = options;
  const response = await ai.generateStructured(
    buildInterviewScorePrompt(input),
    InterviewScoreResponseSchema,
    { ...callOptions, temperature: 0, systemInstruction: INTERVIEW_SCORE_SYSTEM_INSTRUCTION },
  );

  const normalizedAnswers = answers.map(normalizeForMatch);
  let checked = 0;
  let dropped = 0;
  const criteria = {} as Record<InterviewCriterion, CriterionScore>;
  for (const key of INTERVIEW_CRITERIA) {
    const item = response[key];
    const verified = verifyInterviewQuotes(item.quotes, normalizedAnswers);
    checked += verified.checked;
    dropped += verified.dropped;
    criteria[key] = {
      score: clampCriterionScore(item.score),
      comment: item.comment.trim() || DEFAULT_COMMENT,
      quotes: verified.quotes,
    };
  }
  if (dropped > 0) {
    logger.warn(`scoreInterview: dropped ${dropped}/${checked} quotes not found in answers`);
  }

  return {
    criteria,
    total: computeInterviewTotal(criteria, weights),
    summary: response.summary.trim(),
  };
}

// ── Hàm tổng ────────────────────────────────────────────────────────────

export const INTERVIEW_EVALUATION_STEPS = ['SCORE', 'FEEDBACK'] as const;
export type InterviewEvaluationStep = (typeof INTERVIEW_EVALUATION_STEPS)[number];

/** Thời gian từng bước (ms, số nguyên). */
export interface InterviewEvaluationTimings {
  scoreMs: number;
  feedbackMs: number;
  totalMs: number;
}

/**
 * Kết quả đánh giá một phiên. Cách BE lưu (InterviewResult):
 * - criteria.xxx.score × 10 → technicalScore / communicationScore / relevanceScore / evidenceScore (0–100)
 * - total → totalScore (và so với INTERVIEW_PASS_THRESHOLD để ra PASS / REJECT)
 * - summary → feedbackSummary; { xxx: { comment, quotes } } → evidenceQuotes; feedback → candidateFeedback
 */
export interface InterviewEvaluation {
  score: InterviewScore;
  feedback: CandidateFeedback;
  timings: InterviewEvaluationTimings;
}

export interface EvaluateInterviewInput extends ScoreInterviewInput {
  /** Kết quả vòng CV (ScreeningResult.breakdown, explanation); null nếu không có. */
  screening: FeedbackScreening | null;
}

export interface EvaluateInterviewOptions extends CallOptions {
  logger?: AiLogger;
}

/**
 * Lỗi ở một bước của evaluateInterview. `step` cho biết bước hỏng, `cause` giữ lỗi gốc.
 * `message` không chứa nội dung câu trả lời, BE lưu thẳng vào Interview.evaluationError.
 */
export class InterviewEvaluationStepError extends Error {
  readonly step: InterviewEvaluationStep;

  constructor(step: InterviewEvaluationStep, cause: unknown) {
    const reason = cause instanceof Error ? cause.message : String(cause);
    super(`Interview evaluation failed at ${step}: ${reason}`, { cause });
    this.name = 'InterviewEvaluationStepError';
    this.step = step;
  }
}

async function runStep<T>(
  step: InterviewEvaluationStep,
  fn: () => Promise<T>,
): Promise<{ value: T; ms: number }> {
  const startedAt = performance.now();
  try {
    const value = await fn();
    return { value, ms: elapsedMs(startedAt) };
  } catch (error) {
    throw new InterviewEvaluationStepError(step, error);
  }
}

function elapsedMs(startedAt: number): number {
  return Math.round(performance.now() - startedAt);
}

/**
 * Đánh giá trọn gói một phiên phỏng vấn: scoreInterview → generateFeedback.
 * Gọi Gemini khoảng 2 lần. Không tự thử lại cả pipeline (BE chạy lại khi cần).
 *
 * @throws InterviewEvaluationStepError khi một bước lỗi (step = SCORE | FEEDBACK).
 *
 * @example
 * const { score, feedback } = await evaluateInterview(ai, {
 *   turns, parsedJd: job.parsedJd, weights: job.rubricWeights, jobTitle: job.title,
 *   screening: { breakdown: screening.breakdown, explanation: screening.explanation },
 * });
 */
export async function evaluateInterview(
  ai: AiClient,
  input: EvaluateInterviewInput,
  options: EvaluateInterviewOptions = {},
): Promise<InterviewEvaluation> {
  const startedAt = performance.now();
  const score = await runStep('SCORE', () => scoreInterview(ai, input, options));
  const feedback = await runStep('FEEDBACK', () =>
    generateFeedback(
      ai,
      {
        screening: input.screening,
        interviewScore: score.value,
        parsedJd: input.parsedJd,
        jobTitle: input.jobTitle,
      },
      options,
    ),
  );

  return {
    score: score.value,
    feedback: feedback.value,
    timings: { scoreMs: score.ms, feedbackMs: feedback.ms, totalMs: elapsedMs(startedAt) },
  };
}
