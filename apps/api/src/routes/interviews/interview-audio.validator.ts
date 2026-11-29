import {
  detectAudioFormat,
  isAcceptedAudioMimeType,
  type DetectedAudioFormat,
} from '../../shared/utils/audio-file.util.js';
import { AudioRequiredException, AudioUnsupportedException } from './interview-audio.error.js';

/**
 * Kiểm tra file ghi âm đã nhận qua Multer (lưu trong bộ nhớ) và trả định dạng thật của file:
 * - Phải có file, không rỗng → 400 AUDIO_REQUIRED.
 * - MIME khai báo thuộc webm / mp4 / ogg / wav VÀ nội dung đúng là một trong các định dạng đó
 *   (magic bytes) → sai: 422 AUDIO_UNSUPPORTED. MIME do trình duyệt gửi nên không đáng tin.
 *
 * Dung lượng đã được giới hạn ở InterviewAudioUploadInterceptor.
 */
export function assertValidAudioFile(file: Express.Multer.File | undefined): DetectedAudioFormat {
  if (!file || !file.buffer || file.size === 0) {
    throw AudioRequiredException;
  }

  const format = detectAudioFormat(file.buffer);
  if (!isAcceptedAudioMimeType(file.mimetype) || format === null) {
    throw AudioUnsupportedException;
  }
  return format;
}
