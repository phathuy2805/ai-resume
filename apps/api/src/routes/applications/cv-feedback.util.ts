import {
  normalizeLevel,
  ParsedJdSchema,
  type CandidateFeedback,
  type FeedbackScreening,
  type ParsedJd,
} from '@hireflow/ai';
import { ExplanationSchema, ScoreBreakdownSchema } from './applications.schema.js';

const MAX_FALLBACK_ITEMS = 3;

const NOT_A_SCORE = String.raw`(?!\s*(?:mạnh|yếu|cần|nổi|chưa|đáng))`;
const INTERNAL_LEAK_PATTERNS: readonly RegExp[] = [
  /\d+(?:[.,]\d+)?\s*\/\s*10{1,2}(?!\d)/u,
  /\d+(?:[.,]\d+)?\s*%/u,
  new RegExp(String.raw`\d+(?:[.,]\d+)?\s*điểm${NOT_A_SCORE}`, 'iu'),
  new RegExp(String.raw`điểm${NOT_A_SCORE}[^.!?\d]{0,20}\d`, 'iu'),
  /ngưỡng/iu,
  /\b(?:PASS|REJECT|CONSIDER)\b/u,
  /ứng viên khác/iu,
];

function hasInternalLeak(text: string): boolean {
  return INTERNAL_LEAK_PATTERNS.some((pattern) => pattern.test(text));
}

function dedupeStrings(items: readonly string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of items) {
    const cleaned = raw.replace(/\s+/g, ' ').trim();
    const key = cleaned.toLowerCase();
    if (!cleaned || seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

export function resolveCvFeedbackScreening(
  screeningResult: { breakdown: unknown; explanation: unknown } | null,
): FeedbackScreening | null {
  if (!screeningResult) return null;
  const breakdown = ScoreBreakdownSchema.safeParse(screeningResult.breakdown);
  const explanation = ExplanationSchema.safeParse(screeningResult.explanation);
  if (!breakdown.success || !explanation.success) {
    return null;
  }
  return {
    breakdown: breakdown.data,
    explanation: explanation.data,
  };
}

export function resolveCvFeedbackParsedJd(job: {
  title: string;
  requiredSkills: string[];
  preferredSkills: string[];
  minYearsExperience: number;
  level: string | null;
  parsedJd: unknown;
}): ParsedJd {
  const parsed = ParsedJdSchema.safeParse(job.parsedJd);
  if (parsed.success) {
    return parsed.data;
  }

  return {
    schemaVersion: ParsedJdSchema.shape.schemaVersion.value,
    requiredSkills: job.requiredSkills,
    preferredSkills: job.preferredSkills,
    minYearsExperience: job.minYearsExperience,
    level: normalizeLevel(job.level) ?? null,
    educationRequirement: null,
    responsibilities: [],
    domain: job.title.trim() || 'General',
  };
}

/**
 * Dựng phản hồi dự phòng khi Gemini không khả dụng (W3-BE-04):
 * - Điểm mạnh từ `explanation.strengths` (`point`, đã lọc tránh lộ điểm/ngưỡng/đề xuất AI)
 * - Kỹ năng bắt buộc còn thiếu từ `breakdown.requiredSkills.missing`
 * - Gợi ý chung bổ sung kinh nghiệm / dự án với các kỹ năng trên
 */
export function buildFallbackCvFeedback(
  screening: FeedbackScreening | null,
  jobTitle: string,
): CandidateFeedback {
  const safeJobTitle = jobTitle.trim() || 'vị trí ứng tuyển';

  const explanationStrengths = screening
    ? dedupeStrings(screening.explanation.strengths.map((item) => item.point)).filter(
        (point) => !hasInternalLeak(point),
      )
    : [];

  let strengths = explanationStrengths.slice(0, MAX_FALLBACK_ITEMS);
  if (strengths.length === 0 && screening) {
    const matchedSkills = dedupeStrings([
      ...screening.breakdown.requiredSkills.matched,
      ...screening.breakdown.preferredSkills.matched,
    ]);
    if (matchedSkills.length > 0) {
      strengths = [
        `Bạn đã thể hiện nền tảng liên quan tới các kỹ năng: ${matchedSkills.slice(0, 5).join(', ')}.`,
      ];
    }
  }
  if (strengths.length === 0) {
    strengths = [`Hồ sơ của bạn thể hiện sự quan tâm nghiêm túc tới vị trí ${safeJobTitle}.`];
  }

  const missingRequired = screening
    ? dedupeStrings(screening.breakdown.requiredSkills.missing)
    : [];
  const gapSkills = screening
    ? dedupeStrings(screening.explanation.gaps.map((gap) => gap.skill))
    : [];
  const targetMissing = missingRequired.length > 0 ? missingRequired : gapSkills;

  let improvements: string[];
  if (targetMissing.length > 0) {
    if (targetMissing.length <= MAX_FALLBACK_ITEMS) {
      improvements = targetMissing.map(
        (skill) => `Cần bổ sung và làm rõ hơn kinh nghiệm thực tế với kỹ năng ${skill} trong CV.`,
      );
    } else {
      const head = targetMissing
        .slice(0, MAX_FALLBACK_ITEMS - 1)
        .map(
          (skill) => `Cần bổ sung và làm rõ hơn kinh nghiệm thực tế với kỹ năng ${skill} trong CV.`,
        );
      const rest = targetMissing.slice(MAX_FALLBACK_ITEMS - 1).join(', ');
      improvements = [
        ...head,
        `Bổ sung thêm các kỹ năng bắt buộc còn thiếu khác như ${rest}.`,
      ];
    }
  } else {
    improvements = [
      `Làm rõ hơn kinh nghiệm thực tế và mức độ phù hợp của các dự án gần nhất với yêu cầu vị trí ${safeJobTitle}.`,
    ];
  }

  const suggestions =
    targetMissing.length > 0
      ? [
          'Bổ sung kinh nghiệm hoặc dự án thực tế với các kỹ năng trên và nêu rõ phần việc bạn trực tiếp đảm nhận trong CV.',
          `Cập nhật lại CV tập trung vào các kỹ năng trọng tâm của vị trí ${safeJobTitle} trước khi ứng tuyển các cơ hội tiếp theo.`,
        ]
      : [
          'Bổ sung kinh nghiệm hoặc dự án thực tế gắn trực tiếp với yêu cầu công việc, nêu rõ vai trò và kết quả bạn đã tạo ra.',
          `Trình bày nổi bật các kỹ năng và thành tựu liên quan nhất tới vị trí ${safeJobTitle} ở phần đầu CV.`,
        ];

  return {
    strengths,
    improvements,
    suggestions,
  };
}
