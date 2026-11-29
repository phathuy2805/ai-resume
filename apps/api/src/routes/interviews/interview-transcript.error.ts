import { ConflictException, NotFoundException } from '@nestjs/common';
import { INTERVIEW_ERROR_CODES } from './interviews.constant.js';

export const InterviewNotFoundForTranscriptException = new NotFoundException({
  message: 'Không tìm thấy phiên phỏng vấn',
  code: INTERVIEW_ERROR_CODES.INTERVIEW_NOT_FOUND,
});

export const InterviewNotSubmittedException = new ConflictException({
  message: 'Phiên phỏng vấn chưa nộp nên chưa xem lại được câu trả lời',
  code: INTERVIEW_ERROR_CODES.INVALID_STATE,
});
