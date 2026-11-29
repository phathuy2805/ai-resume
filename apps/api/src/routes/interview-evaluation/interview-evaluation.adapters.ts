import { Inject, Injectable, Logger } from '@nestjs/common';
import {
  evaluateInterview,
  INTERVIEW_CRITERIA,
  ParsedJdSchema,
  type AiClient,
  type Explanation,
  type FeedbackScreening,
  type InterviewTurnInput,
  type ParsedJd,
  type ScoreBreakdown,
} from '@hireflow/ai';
import { AnswerSource, TurnTranscriptStatus } from '../../generated/prisma/client.js';
import { AI_CLIENT } from '../../shared/ai/ai.constant.js';
import type { RubricWeightsModel } from '../../shared/models/job.model.js';
import type { CandidateFeedbackType, EvidenceQuotesType } from './interview-evaluation.schema.js';
import { isTurnAnswerEmpty } from './interview-transcript.util.js';

export interface TranscribeSessionOptions {
  retryFailedOnly?: boolean;
}

export interface TranscribeSessionResult {
  processedCount: number;
  failedTurnIds: string[];
}

export interface InterviewTranscriber {
  transcribeSession(
    interviewId: string,
    options?: TranscribeSessionOptions,
  ): Promise<TranscribeSessionResult>;
}

export interface EvaluateInterviewTurnInput {
  orderIndex: number;
  question: string;
  questionType: string | null;
  targetSkill: string | null;
  answerText: string | null;
  source: AnswerSource;
  isEmpty: boolean;
}

export interface EvaluateInterviewInput {
  jobTitle: string;
  requiredSkills: string[];
  parsedJd: unknown;
  rubricWeights: RubricWeightsModel;
  screeningResult: {
    totalScore: number;
    breakdown: unknown;
    explanation: unknown;
  } | null;
  turns: EvaluateInterviewTurnInput[];
}

export interface EvaluateInterviewOutput {
  /** Điểm từng tiêu chí 0–100 (điểm 0–10 của AI × 10). */
  technicalScore: number;
  communicationScore: number;
  relevanceScore: number;
  evidenceScore: number;
  /** Điểm tổng 0–100, @hireflow/ai tính theo trọng số rubric của job. */
  totalScore: number;
  feedbackSummary: string;
  evidenceQuotes: EvidenceQuotesType;
  candidateFeedback: CandidateFeedbackType;
}

export interface InterviewEvaluator {
  evaluateInterview(input: EvaluateInterviewInput): Promise<EvaluateInterviewOutput>;
}

/** parsedJd của job lưu dạng Json; sai hoặc chưa có thì dựng bản tối thiểu từ requiredSkills + tên vị trí. */
export function resolveParsedJd(
  input: Pick<EvaluateInterviewInput, 'parsedJd' | 'requiredSkills' | 'jobTitle'>,
): ParsedJd {
  const parsed = ParsedJdSchema.safeParse(input.parsedJd);
  if (parsed.success) return parsed.data;
  return {
    schemaVersion: ParsedJdSchema.shape.schemaVersion.value,
    requiredSkills: input.requiredSkills,
    preferredSkills: [],
    minYearsExperience: null,
    level: null,
    educationRequirement: null,
    responsibilities: [],
    domain: input.jobTitle,
  };
}

export function toAiTurns(turns: readonly EvaluateInterviewTurnInput[]): InterviewTurnInput[] {
  return turns.map((turn) => ({
    order: turn.orderIndex,
    question: turn.question,
    type: turn.questionType,
    targetSkill: turn.targetSkill,
    answer: turn.isEmpty ? null : turn.answerText,
    source: turn.source,
  }));
}

/** Chấm phỏng vấn bằng evaluateInterview của @hireflow/ai (W3-AI-02), đổi kết quả về cột của InterviewResult. */
@Injectable()
export class DefaultInterviewEvaluatorService implements InterviewEvaluator {
  private readonly logger = new Logger('AI');

  constructor(
    @Inject(AI_CLIENT)
    private readonly aiClient: AiClient,
  ) {}

  async evaluateInterview(input: EvaluateInterviewInput): Promise<EvaluateInterviewOutput> {
    const screening: FeedbackScreening | null = input.screeningResult
      ? {
          breakdown: input.screeningResult.breakdown as ScoreBreakdown,
          explanation: input.screeningResult.explanation as Explanation,
        }
      : null;

    const { score, feedback } = await evaluateInterview(
      this.aiClient,
      {
        turns: toAiTurns(input.turns),
        parsedJd: resolveParsedJd(input),
        weights: input.rubricWeights,
        jobTitle: input.jobTitle,
        screening,
      },
      { logger: this.logger },
    );

    const evidenceQuotes = Object.fromEntries(
      INTERVIEW_CRITERIA.map((key) => [
        key,
        { comment: score.criteria[key].comment, quotes: score.criteria[key].quotes },
      ]),
    ) as EvidenceQuotesType;

    return {
      technicalScore: score.criteria.technical.score * 10,
      communicationScore: score.criteria.communication.score * 10,
      relevanceScore: score.criteria.relevance.score * 10,
      evidenceScore: score.criteria.evidence.score * 10,
      totalScore: score.total,
      feedbackSummary: score.summary,
      evidenceQuotes,
      candidateFeedback: feedback,
    };
  }
}

export function buildTurnEvaluationInputs(
  turns: ReadonlyArray<{
    orderIndex: number;
    question: string;
    questionType: string | null;
    targetSkill: string | null;
    answerText: string | null;
    source: AnswerSource;
    transcriptStatus: TurnTranscriptStatus | null;
  }>,
): EvaluateInterviewTurnInput[] {
  return turns.map((turn) => {
    const empty = isTurnAnswerEmpty(turn);
    return {
      orderIndex: turn.orderIndex,
      question: turn.question,
      questionType: turn.questionType,
      targetSkill: turn.targetSkill,
      answerText: empty ? null : turn.answerText,
      source: turn.source,
      isEmpty: empty,
    };
  });
}
