import type { ApplicationStatus } from './applications';

export type InterviewPhase =
  'INVITED' | 'IN_PROGRESS' | 'SUBMITTED' | 'EVALUATED' | 'DECIDED' | 'EXPIRED';

export interface InterviewCriterionEvidence {
  comment: string;
  quotes: string[];
}

export interface InterviewResult {
  technicalScore: number;
  communicationScore: number;
  relevanceScore: number;
  evidenceScore: number;
  totalScore: number;
  feedbackSummary: string;
  evidenceQuotes: {
    technical: InterviewCriterionEvidence;
    communication: InterviewCriterionEvidence;
    relevance: InterviewCriterionEvidence;
    evidence: InterviewCriterionEvidence;
  };
  aiRecommendation: 'PASS' | 'REJECT';
  candidateFeedback: {
    strengths: string[];
    improvements: string[];
    suggestions: string[];
  };
  decisionBy: { id: string; fullName: string } | null;
  decisionAt: string | null;
  decisionNote: string | null;
  candidateMessage: string | null;
  createdAt: string;
}

export interface InterviewTurnDetail {
  id: string;
  orderIndex: number;
  question: string;
  questionType: string | null;
  targetSkill: string | null;
  answerText: string | null;
  source: 'VOICE' | 'TEXT';
  transcriptStatus: 'PENDING' | 'DONE' | 'NO_SPEECH' | 'FAILED' | null;
  transcriptEdited: boolean;
  askedAt: string | null;
  answeredAt: string | null;
  durationSec: number | null;
  isEmpty: boolean;
  audioUrl: string | null;
}

export interface ApplicationInterview {
  interviewId: string;
  applicationId: string;
  status: ApplicationStatus;
  phase: InterviewPhase;
  expiresAt: string | null;
  inviteExpiresAt: string;
  sessionExpiresAt: string | null;
  isExpired: boolean;
  recordingConsentAt: string | null;
  startedAt: string | null;
  completedAt: string | null;
  transcriptS3Key: string | null;
  evaluationError: string | null;
  passThreshold: number;
  rubricWeights: Record<string, number>;
  turns: InterviewTurnDetail[];
  result: InterviewResult | null;
}

export interface InterviewDecisionPayload {
  decision: 'PASS' | 'FAIL';
  note?: string;
  candidateMessage?: string;
}

export interface CandidateFeedback {
  status: ApplicationStatus;
  stage?: 'INTERVIEW' | 'CV';
  result?: 'PASSED' | 'FAILED' | 'APPROVED' | 'REJECTED';
  candidateMessage?: string | null;
  interviewId?: string | null;
  interviewExpiresAt?: string | null;
  feedback?: {
    strengths: string[];
    improvements: string[];
    suggestions: string[];
  } | null;
}
