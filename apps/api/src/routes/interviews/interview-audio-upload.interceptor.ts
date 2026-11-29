import {
  type CallHandler,
  type ExecutionContext,
  Injectable,
  type NestInterceptor,
  PayloadTooLargeException,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Observable } from 'rxjs';
import { AudioTooLargeException } from './interview-audio.error.js';
import { INTERVIEW_AUDIO_FIELD, INTERVIEW_AUDIO_MAX_SIZE_BYTES } from './interviews.constant.js';

/**
 * Multer giữ file trong bộ nhớ, chỉ nhận 1 file ở field "audio".
 * Giới hạn dung lượng ngay khi đọc request để file quá lớn không bị đọc hết vào RAM.
 */
const MulterAudioInterceptor = FileInterceptor(INTERVIEW_AUDIO_FIELD, {
  limits: { fileSize: INTERVIEW_AUDIO_MAX_SIZE_BYTES, files: 1 },
});

/** Nhận file ghi âm, đổi lỗi "File too large" của Multer thành 422 AUDIO_TOO_LARGE. */
@Injectable()
export class InterviewAudioUploadInterceptor implements NestInterceptor {
  private readonly multer: NestInterceptor = new MulterAudioInterceptor();

  async intercept(context: ExecutionContext, next: CallHandler): Promise<Observable<unknown>> {
    try {
      return await this.multer.intercept(context, next);
    } catch (error) {
      if (error instanceof PayloadTooLargeException) {
        throw AudioTooLargeException;
      }
      throw error;
    }
  }
}
