import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  UnprocessableEntityException,
} from '@nestjs/common';
import { INTERVIEW_ERROR_CODES, INTERVIEW_SESSION_MINUTES } from './interviews.constant.js';

/**
 * Mã lỗi của API upload audio (W3-BE-02). Lỗi về phiên dùng lại mã của gateway
 * (INTERVIEW_NOT_FOUND, FORBIDDEN, INVALID_STATE, INTERVIEW_EXPIRED) để FE xử lý giống nhau.
 */
export enum InterviewAudioErrorCode {
  AUDIO_REQUIRED = 'AUDIO_REQUIRED',
  AUDIO_UNSUPPORTED = 'AUDIO_UNSUPPORTED',
  AUDIO_TOO_LARGE = 'AUDIO_TOO_LARGE',
  TURN_NOT_FOUND = 'TURN_NOT_FOUND',
  TURN_NOT_CURRENT = 'TURN_NOT_CURRENT',
}

export const InterviewNotFoundForAudioException = new NotFoundException({
  message: 'Không tìm thấy phiên phỏng vấn',
  code: INTERVIEW_ERROR_CODES.INTERVIEW_NOT_FOUND,
});

export const InterviewNotInProgressException = new ConflictException({
  message: 'Phiên phỏng vấn chưa bắt đầu hoặc đã kết thúc',
  code: INTERVIEW_ERROR_CODES.INVALID_STATE,
});

export const InterviewSessionExpiredException = new ConflictException({
  message: `Phiên phỏng vấn đã hết thời gian làm bài (${INTERVIEW_SESSION_MINUTES} phút kể từ khi bắt đầu)`,
  code: INTERVIEW_ERROR_CODES.INTERVIEW_EXPIRED,
});

export const TurnNotFoundException = new NotFoundException({
  message: 'Câu hỏi không thuộc phiên phỏng vấn này',
  code: InterviewAudioErrorCode.TURN_NOT_FOUND,
});

export const TurnNotCurrentException = new ConflictException({
  message: 'Chỉ được gửi ghi âm cho câu hỏi hiện tại',
  code: InterviewAudioErrorCode.TURN_NOT_CURRENT,
});

export const AudioRequiredException = new BadRequestException({
  message: 'Vui lòng ghi âm câu trả lời trước khi gửi',
  code: InterviewAudioErrorCode.AUDIO_REQUIRED,
});

export const AudioUnsupportedException = new UnprocessableEntityException({
  message: 'Định dạng ghi âm không được hỗ trợ (chỉ nhận webm, mp4, ogg, wav)',
  code: InterviewAudioErrorCode.AUDIO_UNSUPPORTED,
});

export const AudioTooLargeException = new UnprocessableEntityException({
  message: 'File ghi âm có dung lượng tối đa 5MB (khoảng 2 phút)',
  code: InterviewAudioErrorCode.AUDIO_TOO_LARGE,
});
