export type AnswerSource = 'VOICE' | 'TEXT';

/**
 * Payload gửi qua socket `interview:answer` khi trả lời bằng giọng nói.
 * Theo docs/interview-events.md (W3-BE-01): không gửi `text`.
 */
export interface VoiceAnswerSocketPayload {
  turnId: string;
  source: 'VOICE';
}

export interface TextAnswerSocketPayload {
  turnId: string;
  source: 'TEXT';
  text: string;
}

export type InterviewAnswerPayload = VoiceAnswerSocketPayload | TextAnswerSocketPayload;

/** Response từ `POST /api/interviews/:interviewId/turns/:turnId/audio` (W3-BE-02). */
export interface UploadTurnAudioResult {
  audioKey?: string;
}

export interface UploadTurnAudioOptions {
  signal?: AbortSignal;
  fileName?: string;
}

export type RecorderStatus = 'idle' | 'requesting' | 'recording' | 'stopped';

export type RecordingIssue = 'TOO_SHORT' | 'TOO_QUIET' | null;
