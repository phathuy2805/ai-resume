import { apiClient } from '@/lib/axios';
import { ApiError, type ApiResponse } from '@/types/api';
import { unwrap } from './response';

export type CandidateTranscriptStatus = 'PROCESSING' | 'READY';
export type TurnTranscriptStatus = 'PENDING' | 'DONE' | 'NO_SPEECH' | 'FAILED';
export type AnswerSource = 'VOICE' | 'TEXT';

export interface InterviewTranscriptTurn {
  order: number;
  question: string;
  source: AnswerSource;
  answerText: string | null;
  transcriptStatus: TurnTranscriptStatus | null;
}

export interface InterviewTranscript {
  status: CandidateTranscriptStatus;
  turns: InterviewTranscriptTurn[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function isCandidateTranscriptStatus(value: unknown): value is CandidateTranscriptStatus {
  return value === 'PROCESSING' || value === 'READY';
}

function isTurnTranscriptStatus(value: unknown): value is TurnTranscriptStatus {
  return value === 'PENDING' || value === 'DONE' || value === 'NO_SPEECH' || value === 'FAILED';
}

export function mapInterviewTranscript(value: unknown): InterviewTranscript {
  if (
    !isRecord(value) ||
    !isCandidateTranscriptStatus(value.status) ||
    !Array.isArray(value.turns)
  ) {
    throw new ApiError('Response transcript không đúng cấu trúc API.', { kind: 'contract' });
  }

  const turns = value.turns.map((turn): InterviewTranscriptTurn => {
    if (
      !isRecord(turn) ||
      typeof turn.order !== 'number' ||
      !Number.isInteger(turn.order) ||
      typeof turn.question !== 'string' ||
      (turn.source !== 'VOICE' && turn.source !== 'TEXT') ||
      (turn.answerText !== null && typeof turn.answerText !== 'string') ||
      (turn.transcriptStatus !== null && !isTurnTranscriptStatus(turn.transcriptStatus))
    ) {
      throw new ApiError('Một lượt transcript không đúng cấu trúc API.', { kind: 'contract' });
    }

    return {
      order: turn.order,
      question: turn.question,
      source: turn.source,
      answerText: turn.answerText,
      transcriptStatus: turn.transcriptStatus,
    };
  });

  return {
    status: value.status,
    turns: turns.sort((a, b) => a.order - b.order),
  };
}

export async function getInterviewTranscript(
  interviewId: string,
  signal?: AbortSignal,
): Promise<InterviewTranscript> {
  const response = await apiClient.get<ApiResponse<unknown>>(
    `/me/interviews/${encodeURIComponent(interviewId)}/transcript`,
    { signal },
  );
  return mapInterviewTranscript(unwrap(response.data));
}
