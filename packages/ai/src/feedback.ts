import { z } from 'zod';
import type { AiClient, CallOptions } from './client.js';
import { AiInvalidResponseError } from './errors.js';
import type { Explanation } from './explanation.js';
import type { InterviewCriterion, InterviewScore } from './interview-evaluation.js';
import type { ParsedJd } from './jd.js';
import { consoleLogger, type AiLogger } from './logger.js';
import type { ScoreBreakdown } from './scoring.js';
import { normalizeForMatch } from './text.js';

// Phản hồi kỹ năng cho ứng viên (W3-AI-02 Phần 2).
// Dùng cho 2 trường hợp:
// - Sau vòng phỏng vấn: evaluateInterview gọi kèm interviewScore (W3-BE-03).
// - Bị loại ở vòng CV: BE gọi riêng, không truyền interviewScore (W3-BE-04).
// Prompt chỉ đưa dữ kiện (kỹ năng, nhận xét, mức tốt / trung bình / yếu), không đưa con số điểm, ngưỡng hay đề xuất AI,
// rồi code kiểm tra lại để chắc chắn phản hồi không lộ điểm.

// ── Kết quả: BE lưu vào InterviewResult.candidateFeedback / Application.candidateFeedback ──

export interface CandidateFeedback {
  /** 2–3 điểm mạnh, mỗi ý một câu, xưng "bạn". */
  strengths: string[];
  /** 1–3 kỹ năng / khía cạnh cần cải thiện. */
  improvements: string[];
  /** 2–3 gợi ý học hoặc luyện tập cụ thể. */
  suggestions: string[];
}

/** Kết quả vòng CV đã lưu (ScreeningResult.breakdown, ScreeningResult.explanation). */
export interface FeedbackScreening {
  breakdown: ScoreBreakdown;
  explanation: Explanation;
}

export interface GenerateFeedbackInput {
  /** Kết quả vòng CV; null nếu không có (khi đó bắt buộc có interviewScore). */
  screening: FeedbackScreening | null;
  /** Kết quả chấm phỏng vấn; bỏ trống khi ứng viên bị loại ở vòng CV. Chỉ dùng nhận xét, không dùng con số. */
  interviewScore?: Pick<InterviewScore, 'criteria'> | null;
  parsedJd: ParsedJd;
  /** Tên vị trí (Job.title); parsedJd không có trường này. */
  jobTitle?: string | null;
}

export interface GenerateFeedbackOptions extends CallOptions {
  /** Nơi ghi log cảnh báo (lộ điểm, quá dài...). Mặc định console. */
  logger?: AiLogger;
}

export const MAX_FEEDBACK_ITEMS = 3;
/** Prompt yêu cầu tối đa khoảng 200 từ; dài hơn chỉ ghi log. */
export const MAX_FEEDBACK_WORDS = 200;
/** Hơi lớn hơn 0 để câu chữ tự nhiên, vẫn ổn định giữa các lần sinh. */
export const FEEDBACK_TEMPERATURE = 0.2;
/** Lần đầu + 1 lần gọi lại khi phản hồi lộ điểm / chép nguyên văn nhận xét cho HR. */
export const FEEDBACK_MAX_ATTEMPTS = 2;
/** Câu nhận xét cho HR dài từ chừng này từ trở lên mới coi là "chép nguyên văn" nếu xuất hiện trong phản hồi. */
const MIN_COPIED_WORDS = 6;

// ── Kiểm tra phản hồi bằng code ─────────────────────────────────────────

/**
 * Dấu hiệu lộ thông tin nội bộ: con số điểm ("7/10", "80%", "8 điểm", "điểm số 7"), ngưỡng,
 * đề xuất PASS / REJECT, so sánh với ứng viên khác. "2 điểm mạnh" không tính.
 */
const NOT_A_SCORE = String.raw`(?!\s*(?:mạnh|yếu|cần|nổi|chưa|đáng))`;
const LEAK_PATTERNS: readonly RegExp[] = [
  /\d+(?:[.,]\d+)?\s*\/\s*10{1,2}(?!\d)/u,
  /\d+(?:[.,]\d+)?\s*%/u,
  new RegExp(String.raw`\d+(?:[.,]\d+)?\s*điểm${NOT_A_SCORE}`, 'iu'),
  // "điểm của bạn là 65", "điểm số 7" (con số đứng sau, cùng câu)
  new RegExp(String.raw`điểm${NOT_A_SCORE}[^.!?\d]{0,20}\d`, 'iu'),
  /ngưỡng/iu,
  /\b(?:PASS|REJECT|CONSIDER)\b/u,
  /ứng viên khác/iu,
];

/** true nếu câu có dấu hiệu lộ điểm số, ngưỡng, đề xuất AI hoặc so sánh với ứng viên khác. */
export function containsScoreLeak(text: string): boolean {
  return LEAK_PATTERNS.some((pattern) => pattern.test(text));
}

/** Các câu nhận xét viết cho HR (đầu vào của prompt), đã chuẩn hóa, đủ dài để so khớp. */
export function collectHrTexts(input: GenerateFeedbackInput): string[] {
  const texts: string[] = [];
  if (input.screening) {
    const { breakdown, explanation } = input.screening;
    texts.push(
      breakdown.relevance.comment,
      explanation.summary,
      ...explanation.strengths.map((item) => item.point),
      ...explanation.gaps.map((item) => item.note),
    );
  }
  if (input.interviewScore) {
    texts.push(...Object.values(input.interviewScore.criteria).map((item) => item.comment));
  }
  return texts
    .map((text) => normalizeForMatch(text).replace(/[.!?…]+$/u, ''))
    .filter((text) => text.split(' ').length >= MIN_COPIED_WORDS);
}

/** true nếu câu phản hồi chép nguyên một câu nhận xét viết cho HR. */
export function copiesHrText(text: string, hrTexts: readonly string[]): boolean {
  const normalized = normalizeForMatch(text);
  return hrTexts.some((hr) => normalized.includes(hr));
}

function cleanItems(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const cleaned: string[] = [];
  for (const item of items) {
    const text = item.replace(/\s+/g, ' ').trim();
    const key = normalizeForMatch(text);
    if (text === '' || seen.has(key)) continue;
    seen.add(key);
    cleaned.push(text);
  }
  return cleaned.slice(0, MAX_FEEDBACK_ITEMS);
}

/** Trim, bỏ ý rỗng / trùng, cắt mỗi mục còn tối đa 3 ý. */
export function cleanFeedback(feedback: CandidateFeedback): CandidateFeedback {
  return {
    strengths: cleanItems(feedback.strengths),
    improvements: cleanItems(feedback.improvements),
    suggestions: cleanItems(feedback.suggestions),
  };
}

function allItems(feedback: CandidateFeedback): string[] {
  return [...feedback.strengths, ...feedback.improvements, ...feedback.suggestions];
}

export function countFeedbackWords(feedback: CandidateFeedback): number {
  return allItems(feedback).join(' ').split(/\s+/u).filter(Boolean).length;
}

// ── Phần Gemini ─────────────────────────────────────────────────────────

export const FeedbackResponseSchema = z.object({
  strengths: z
    .array(z.string())
    .describe('2 to 3 strengths, one Vietnamese sentence each, addressing the candidate as "bạn".'),
  improvements: z
    .array(z.string())
    .describe('1 to 3 skills or aspects to improve, one Vietnamese sentence each.'),
  suggestions: z
    .array(z.string())
    .describe('2 to 3 concrete things to learn or practise, one Vietnamese sentence each.'),
});
export type FeedbackResponse = z.infer<typeof FeedbackResponseSchema>;

export const FEEDBACK_SYSTEM_INSTRUCTION = `You are a career coach writing short, constructive feedback directly to a job candidate after a hiring round.
You receive the job requirements and notes from the hiring team about the candidate's CV and, when available, their interview. The notes were written for recruiters: use them only as facts, never copy their sentences.
Write in Vietnamese with correct diacritics, addressing the candidate as "bạn", in a polite and encouraging tone.
Rules:
- strengths: 2 to 3 real strengths shown in the notes that matter for this job.
- improvements: 1 to 3 skills or aspects the candidate should improve for this kind of job, based on missing skills and weak points in the notes.
- suggestions: 2 to 3 concrete, practical actions (what to learn, build or practise), each tied to an improvement.
- Each item is one short sentence. Whole feedback at most about 200 words.
- Never mention scores, numbers of points, percentages, ratings, thresholds, pass or fail, the AI recommendation or the hiring decision. Never compare with other candidates.
- Do not invent experience the notes do not show. Do not mention the candidate's name, age, gender, family, hometown or appearance.
- Do not mention the notes, the recruiters or the screening system.`;

function list(items: readonly string[]): string {
  return items.length ? items.join(', ') : 'none';
}

const CRITERION_LABELS: Record<InterviewCriterion, string> = {
  technical: 'Technical knowledge',
  communication: 'Communication',
  relevance: 'Fit with the role',
  evidence: 'Concrete examples and evidence',
};

/** Đổi điểm 0–10 thành mức chữ để Gemini biết đâu là điểm mạnh / yếu mà không thấy con số. */
export function criterionLevel(score: number): 'strong' | 'average' | 'weak' {
  if (score >= 7) return 'strong';
  if (score >= 4) return 'average';
  return 'weak';
}

/** Prompt phản hồi: JOB, ghi chú vòng CV (nếu có), ghi chú phỏng vấn (nếu có). Không chứa con số điểm. */
export function buildFeedbackPrompt(input: GenerateFeedbackInput, reminder = ''): string {
  const { parsedJd } = input;
  const job = [
    input.jobTitle?.trim() ? `Title: ${input.jobTitle.trim()}` : '',
    `Domain: ${parsedJd.domain}`,
    parsedJd.level ? `Level: ${parsedJd.level}` : '',
    `Required skills: ${list(parsedJd.requiredSkills)}`,
    `Preferred skills: ${list(parsedJd.preferredSkills)}`,
  ].filter(Boolean);

  const sections = [`JOB\n${job.join('\n')}`];

  if (input.screening) {
    const { breakdown: b, explanation } = input.screening;
    const years =
      b.experienceYears.requiredYears === null
        ? `${b.experienceYears.candidateYears} years (no minimum required)`
        : `${b.experienceYears.candidateYears} years (job asks for ${b.experienceYears.requiredYears})`;
    const cv = [
      `Required skills shown in the CV: ${list(b.requiredSkills.matched)}`,
      `Required skills not shown in the CV: ${list(b.requiredSkills.missing)}`,
      `Preferred skills shown in the CV: ${list(b.preferredSkills.matched)}`,
      `Years of experience: ${years}`,
      `Note on experience and projects: ${b.relevance.comment}`,
      explanation.strengths.length
        ? `Strengths noted:\n${explanation.strengths.map((item) => `- ${item.point}`).join('\n')}`
        : 'Strengths noted: none',
      explanation.gaps.length
        ? `Gaps noted:\n${explanation.gaps.map((item) => `- ${item.skill}: ${item.note}`).join('\n')}`
        : 'Gaps noted: none',
    ];
    sections.push(`CV NOTES\n${cv.join('\n')}`);
  }

  if (input.interviewScore) {
    const criteria = input.interviewScore.criteria;
    const lines = (Object.keys(CRITERION_LABELS) as InterviewCriterion[]).map(
      (key) =>
        `- ${CRITERION_LABELS[key]} (${criterionLevel(criteria[key].score)}): ${criteria[key].comment}`,
    );
    sections.push(`INTERVIEW NOTES\n${lines.join('\n')}`);
  } else {
    sections.push(
      'INTERVIEW NOTES\nNo interview. The candidate was not selected after the CV round: focus on what to strengthen in their profile.',
    );
  }

  if (reminder) sections.push(`NOTE\n${reminder}`);
  return sections.join('\n\n');
}

// ── Hàm chính ───────────────────────────────────────────────────────────

/**
 * Sinh phản hồi cho ứng viên: 2–3 điểm mạnh, điểm cần cải thiện, 2–3 gợi ý luyện tập.
 * Thường gọi Gemini 1 lần. Phản hồi lộ điểm số / ngưỡng / đề xuất, hoặc chép nguyên văn nhận xét cho HR → gọi lại 1 lần;
 * lần 2 vẫn vậy thì bỏ các ý đó và ghi log.
 *
 * @throws RangeError nếu không có cả screening lẫn interviewScore (không gọi Gemini).
 * @throws AiInvalidResponseError nếu sau khi lọc không còn điểm mạnh và gợi ý nào.
 * @throws các lỗi AiError khác của client (429, timeout...).
 *
 * @example
 * // Ứng viên bị loại ở vòng CV (W3-BE-04)
 * const feedback = await generateFeedback(ai, {
 *   screening: { breakdown: screening.breakdown, explanation: screening.explanation },
 *   parsedJd: job.parsedJd,
 *   jobTitle: job.title,
 * });
 * // → Application.candidateFeedback
 */
export async function generateFeedback(
  ai: AiClient,
  input: GenerateFeedbackInput,
  options: GenerateFeedbackOptions = {},
): Promise<CandidateFeedback> {
  if (!input.screening && !input.interviewScore) {
    throw new RangeError('generateFeedback needs screening or interviewScore');
  }

  const { logger = consoleLogger, ...callOptions } = options;
  const hrTexts = collectHrTexts(input);
  const isBad = (item: string) => containsScoreLeak(item) || copiesHrText(item, hrTexts);

  let reminder = '';
  let feedback: CandidateFeedback = { strengths: [], improvements: [], suggestions: [] };
  for (let attempt = 1; attempt <= FEEDBACK_MAX_ATTEMPTS; attempt++) {
    const response = await ai.generateStructured(
      buildFeedbackPrompt(input, reminder),
      FeedbackResponseSchema,
      {
        ...callOptions,
        temperature: FEEDBACK_TEMPERATURE,
        systemInstruction: FEEDBACK_SYSTEM_INSTRUCTION,
      },
    );
    feedback = cleanFeedback(response);
    const bad = allItems(feedback).filter(isBad).length;
    if (bad === 0) break;

    logger.warn(`generateFeedback: attempt=${attempt} ${bad} items leak scores or copy HR notes`);
    reminder =
      'The previous answer mentioned scores, numbers, thresholds or a decision, or copied the notes word for word. Rewrite every item in your own words for the candidate, without any of these.';
    if (attempt === FEEDBACK_MAX_ATTEMPTS) {
      feedback = {
        strengths: feedback.strengths.filter((item) => !isBad(item)),
        improvements: feedback.improvements.filter((item) => !isBad(item)),
        suggestions: feedback.suggestions.filter((item) => !isBad(item)),
      };
    }
  }

  if (feedback.strengths.length === 0 && feedback.suggestions.length === 0) {
    throw new AiInvalidResponseError(['feedback: no usable strengths or suggestions'], {
      attempts: FEEDBACK_MAX_ATTEMPTS,
    });
  }
  const words = countFeedbackWords(feedback);
  if (words > MAX_FEEDBACK_WORDS) {
    logger.warn(`generateFeedback: ${words} words (over ${MAX_FEEDBACK_WORDS})`);
  }
  return feedback;
}
