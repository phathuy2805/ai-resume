import { apiClient, toApiError } from '@/lib/axios';
import { audioExtensionFromMimeType } from '@/lib/interviewAudio';
import { ApiError, type ApiResponse } from '@/types/api';
import type { UploadTurnAudioOptions, UploadTurnAudioResult } from '@/types/interviews';
import { unwrap } from './response';

export type TranscriptStatus = 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'FAILED';
export type TranscriptTurnStatus = 'PENDING' | 'COMPLETED' | 'NO_SPEECH' | 'FAILED';

export interface InterviewTranscriptTurn {
  turnId: string;
  order: number;
  question: string;
  source?: 'VOICE' | 'TEXT';
  answerText: string | null;
  transcriptStatus: TranscriptTurnStatus;
}

export interface InterviewTranscript {
  transcriptStatus: TranscriptStatus;
  turns: InterviewTranscriptTurn[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null;
}

function normalizeTopTranscriptStatus(value: Record<string, unknown>): TranscriptStatus | null {
  if (value.status === 'PROCESSING') return 'PROCESSING';
  if (value.status === 'READY') return 'COMPLETED';
  if (
    typeof value.transcriptStatus === 'string' &&
    ['PENDING', 'PROCESSING', 'COMPLETED', 'FAILED'].includes(value.transcriptStatus)
  ) {
    return value.transcriptStatus as TranscriptStatus;
  }
  return null;
}

function normalizeTurnTranscriptStatus(raw: unknown): TranscriptTurnStatus | null {
  if (raw === null || raw === 'PENDING' || raw === 'PROCESSING') return 'PENDING';
  if (raw === 'DONE' || raw === 'COMPLETED') return 'COMPLETED';
  if (raw === 'NO_SPEECH') return 'NO_SPEECH';
  if (raw === 'FAILED') return 'FAILED';
  return null;
}

/**
 * Chuẩn hóa response từ `GET /api/me/interviews/:interviewId/transcript` (W3-BE-02).
 * Hỗ trợ đồng thời format `{ status: 'PROCESSING'|'READY', turns }` của W3-BE-02 và format cũ của W3-FE-01.
 */
export function mapInterviewTranscript(value: unknown): InterviewTranscript {
  if (!isRecord(value) || !Array.isArray(value.turns)) {
    throw new ApiError('Response transcript không đúng cấu trúc API.', { kind: 'contract' });
  }

  const transcriptStatus = normalizeTopTranscriptStatus(value);
  if (!transcriptStatus) {
    throw new ApiError('Response transcript không đúng cấu trúc API.', { kind: 'contract' });
  }

  const turns = value.turns.map((turn): InterviewTranscriptTurn => {
    if (
      !isRecord(turn) ||
      typeof turn.order !== 'number' ||
      typeof turn.question !== 'string' ||
      (turn.answerText !== null && typeof turn.answerText !== 'string')
    ) {
      throw new ApiError('Một lượt transcript không đúng cấu trúc API.', { kind: 'contract' });
    }

    const mappedStatus = normalizeTurnTranscriptStatus(turn.transcriptStatus);
    if (!mappedStatus) {
      throw new ApiError('Một lượt transcript không đúng cấu trúc API.', { kind: 'contract' });
    }

    return {
      turnId: typeof turn.turnId === 'string' ? turn.turnId : `turn-${turn.order}`,
      order: turn.order,
      question: turn.question,
      source: turn.source === 'VOICE' || turn.source === 'TEXT' ? turn.source : undefined,
      answerText: turn.answerText,
      transcriptStatus: mappedStatus,
    };
  });

  return {
    transcriptStatus,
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

/**
 * Upload file ghi âm câu trả lời lên `POST /api/interviews/:interviewId/turns/:turnId/audio` (W3-BE-02).
 * BE kiểm tra định dạng, lưu S3 và trả `{ audioKey }` ngay (không chạy STT từng câu).
 */
export async function uploadTurnAudio(
  interviewId: string,
  turnId: string,
  audioBlob: Blob,
  options: UploadTurnAudioOptions = {},
): Promise<UploadTurnAudioResult> {
  const normalizedBlob = audioBlob.type
    ? audioBlob
    : new Blob([audioBlob], { type: 'audio/webm' });
  const ext = audioExtensionFromMimeType(normalizedBlob.type);
  const fileName = options.fileName ?? `turn-${turnId}.${ext}`;

  const body = new FormData();
  body.append('audio', normalizedBlob, fileName);

  const response = await apiClient.post<ApiResponse<UploadTurnAudioResult> | UploadTurnAudioResult>(
    `/interviews/${encodeURIComponent(interviewId)}/turns/${encodeURIComponent(turnId)}/audio`,
    body,
    {
      signal: options.signal,
      timeout: 60_000,
    },
  );

  const raw = response.data;
  if (raw && typeof raw === 'object' && 'data' in raw) {
    return raw.data ?? {};
  }
  return (raw as UploadTurnAudioResult | undefined) ?? {};
}

export interface AudioUploadErrorInfo {
  message: string;
  code?: string;
  isRateLimited: boolean;
  isCancelled: boolean;
  suggestTextMode: boolean;
  needsStateSync: boolean;
  isFatalSessionError: boolean;
}

/** Phân tích mã lỗi upload audio theo `docs/interview-events.md` & rate-limit 429 (W3-BE-06). */
export function describeAudioUploadError(error: unknown): AudioUploadErrorInfo {
  const apiError = toApiError(error);
  const isCancelled = apiError.kind === 'cancelled';
  const isRateLimited = apiError.status === 429;
  const code = apiError.code?.toUpperCase();

  if (isCancelled) {
    return {
      message: 'Đã hủy gửi bản ghi âm.',
      code,
      isRateLimited: false,
      isCancelled: true,
      suggestTextMode: false,
      needsStateSync: false,
      isFatalSessionError: false,
    };
  }

  if (isRateLimited) {
    return {
      message:
        'Bạn đã gửi âm thanh quá số lần cho phép trong thời gian ngắn (lỗi 429). Vui lòng chuyển sang trả lời bằng chữ để tiếp tục.',
      code,
      isRateLimited: true,
      isCancelled: false,
      suggestTextMode: true,
      needsStateSync: false,
      isFatalSessionError: false,
    };
  }

  if (code === 'AUDIO_UNSUPPORTED') {
    return {
      message:
        apiError.message ||
        'Định dạng ghi âm không được hỗ trợ. Hãy thử ghi lại hoặc chuyển sang trả lời bằng chữ.',
      code,
      isRateLimited: false,
      isCancelled: false,
      suggestTextMode: true,
      needsStateSync: false,
      isFatalSessionError: false,
    };
  }

  if (apiError.status === 413 || code === 'AUDIO_TOO_LARGE') {
    return {
      message:
        apiError.message || 'File ghi âm vượt quá dung lượng tối đa 5MB. Vui lòng ghi âm ngắn lại.',
      code,
      isRateLimited: false,
      isCancelled: false,
      suggestTextMode: false,
      needsStateSync: false,
      isFatalSessionError: false,
    };
  }

  if (
    code === 'TURN_NOT_FOUND' ||
    code === 'TURN_NOT_CURRENT' ||
    code === 'INVALID_STATE' ||
    code === 'INTERVIEW_EXPIRED'
  ) {
    return {
      message: apiError.message || 'Trạng thái câu hỏi đã thay đổi, đang đồng bộ lại phiên.',
      code,
      isRateLimited: false,
      isCancelled: false,
      suggestTextMode: false,
      needsStateSync: true,
      isFatalSessionError: false,
    };
  }

  if (code === 'FORBIDDEN' || code === 'INTERVIEW_NOT_FOUND' || apiError.status === 403) {
    return {
      message:
        apiError.message || 'Không tìm thấy phiên phỏng vấn hoặc bạn không có quyền truy cập.',
      code,
      isRateLimited: false,
      isCancelled: false,
      suggestTextMode: false,
      needsStateSync: false,
      isFatalSessionError: true,
    };
  }

  if (apiError.kind === 'network') {
    return {
      message: 'Lỗi kết nối mạng khi gửi bản ghi âm. Vui lòng bấm gửi lại.',
      code,
      isRateLimited: false,
      isCancelled: false,
      suggestTextMode: false,
      needsStateSync: false,
      isFatalSessionError: false,
    };
  }

  return {
    message: apiError.message || 'Không thể gửi bản ghi âm. Vui lòng thử lại.',
    code,
    isRateLimited: false,
    isCancelled: false,
    suggestTextMode: false,
    needsStateSync: false,
    isFatalSessionError: false,
  };
}
