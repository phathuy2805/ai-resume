import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';
import { AnswerSource, TurnTranscriptStatus } from '../../generated/prisma/client.js';

export const CANDIDATE_TRANSCRIPT_STATUSES = ['PROCESSING', 'READY'] as const;
export type CandidateTranscriptStatus = (typeof CANDIDATE_TRANSCRIPT_STATUSES)[number];

export const InterviewTranscriptParamSchema = z.object({
  interviewId: z
    .uuid('Interview ID không đúng định dạng UUID')
    .describe('Mã định danh phiên phỏng vấn (UUID)'),
});

export const CandidateTranscriptTurnSchema = z.object({
  order: z.number().int().describe('Số thứ tự câu hỏi (bắt đầu từ 1)'),
  question: z.string().describe('Nội dung câu hỏi'),
  source: z.enum(AnswerSource).describe('Cách trả lời: VOICE (giọng nói) hoặc TEXT (gõ chữ)'),
  answerText: z
    .string()
    .nullable()
    .describe(
      'Câu trả lời: chữ ứng viên gõ (TEXT) hoặc chữ máy nhận dạng (VOICE). null khi chưa có / bỏ trống / không nhận dạng được',
    ),
  transcriptStatus: z
    .enum(TurnTranscriptStatus)
    .nullable()
    .describe(
      'PENDING: đang chuyển thành chữ · DONE: xong · NO_SPEECH: không nghe thấy lời nói / bỏ trống · FAILED: chưa nhận dạng được',
    ),
});

export const CandidateTranscriptResSchema = z.object({
  status: z
    .enum(CANDIDATE_TRANSCRIPT_STATUSES)
    .describe(
      'PROCESSING: còn câu giọng nói đang chuyển thành chữ (FE gọi lại ~5 giây/lần) · READY: đã xong (kể cả câu FAILED)',
    ),
  turns: z.array(CandidateTranscriptTurnSchema),
});

export type CandidateTranscriptTurn = z.infer<typeof CandidateTranscriptTurnSchema>;
export type CandidateTranscriptRes = z.infer<typeof CandidateTranscriptResSchema>;

export class InterviewTranscriptParamDto extends createZodDto(InterviewTranscriptParamSchema) {}
export class CandidateTranscriptResDto extends createZodDto(CandidateTranscriptResSchema) {}
