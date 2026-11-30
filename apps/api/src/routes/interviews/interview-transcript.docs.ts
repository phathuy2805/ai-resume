import {
  applyDecorators,
  ForbiddenException,
  type HttpException,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiConflictResponse,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
} from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { CandidateTranscriptResDto } from './interview-transcript.dto.js';
import {
  InterviewNotFoundForTranscriptException,
  InterviewNotSubmittedException,
} from './interview-transcript.error.js';
import { INTERVIEW_ERROR_CODES } from './interviews.constant.js';

const EXAMPLE_TIMESTAMP = '2026-11-29T03:00:00.000Z';

function exampleOf(exception: HttpException) {
  const { message, code } = exception.getResponse() as { message: string; code: string };
  return {
    [code]: {
      summary: message,
      value: { statusCode: exception.getStatus(), message, code, timestamp: EXAMPLE_TIMESTAMP },
    },
  };
}

/** Lỗi 403 do InterviewsService.assertInterviewOwnerForHttp ném (không phải chủ phiên). */
const NotInterviewOwnerExample = new ForbiddenException({
  message: 'Bạn không có quyền truy cập phiên phỏng vấn này',
  code: INTERVIEW_ERROR_CODES.FORBIDDEN,
});

export const ApiInterviewTranscriptController = () => applyDecorators(ApiTags('Interviews'));

export const ApiGetCandidateTranscriptDoc = () =>
  applyDecorators(
    ApiBearerAuth('JWT-auth'),
    ApiOperation({
      summary: 'Ứng viên xem lại câu hỏi và câu trả lời của mình sau khi nộp (chỉ đọc, W3-BE-02)',
      description: [
        'Chỉ ứng viên sở hữu phiên, chỉ khi phiên đã nộp (trả lời xong hoặc tự đóng do hết thời gian). Xem được cả khi đã có kết quả.',
        '`status = PROCESSING`: còn câu giọng nói đang chuyển thành chữ → FE hiện "Đang chuyển câu trả lời thành chữ…" và gọi lại khoảng 5 giây/lần. `status = READY`: đã xong.',
        'Từng câu: `transcriptStatus` DONE → hiện `answerText`; NO_SPEECH → "Không nghe thấy lời nói" (gồm cả câu bỏ trống); FAILED → "Chưa nhận dạng được câu trả lời".',
        'Không trả điểm, nhận xét, đề xuất AI. Không có API sửa transcript.',
      ].join('\n\n'),
    }),
    ApiParam({ name: 'interviewId', description: 'Mã định danh phiên phỏng vấn (UUID)' }),
    ZodResponse({
      status: HttpStatus.OK,
      description: 'Danh sách câu hỏi và câu trả lời của phiên',
      type: CandidateTranscriptResDto,
    }) as MethodDecorator,
    ApiBadRequestResponse({ description: 'interviewId không đúng định dạng UUID' }),
    ApiUnauthorizedResponse({ description: 'Thiếu access token hoặc token không hợp lệ' }),
    ApiForbiddenResponse({
      description: 'Không phải tài khoản ứng viên, hoặc không phải chủ phiên phỏng vấn',
      examples: exampleOf(NotInterviewOwnerExample),
    }),
    ApiNotFoundResponse({
      description: 'Không tìm thấy phiên phỏng vấn',
      examples: exampleOf(InterviewNotFoundForTranscriptException),
    }),
    ApiConflictResponse({
      description: 'Phiên chưa bắt đầu hoặc đang phỏng vấn (chưa nộp)',
      examples: exampleOf(InterviewNotSubmittedException),
    }),
  );
