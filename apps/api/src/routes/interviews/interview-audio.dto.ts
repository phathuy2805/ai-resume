import { createZodDto } from 'nestjs-zod';
import { z } from 'zod';

export const TurnAudioParamSchema = z.object({
  interviewId: z
    .uuid('Interview ID không đúng định dạng UUID')
    .describe('Mã định danh phiên phỏng vấn (UUID)'),
  turnId: z.uuid('Turn ID không đúng định dạng UUID').describe('Mã định danh câu hỏi (UUID)'),
});

export const UploadTurnAudioResSchema = z.object({
  audioKey: z
    .string()
    .describe('Key S3 của file ghi âm đã lưu (interviews/{interviewId}/{turnId}.{đuôi})'),
});

export class TurnAudioParamDto extends createZodDto(TurnAudioParamSchema) {}
export class UploadTurnAudioResDto extends createZodDto(UploadTurnAudioResSchema) {}
