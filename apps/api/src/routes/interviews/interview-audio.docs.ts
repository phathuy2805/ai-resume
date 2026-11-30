import {
  applyDecorators,
  ForbiddenException,
  type HttpException,
  HttpStatus,
} from '@nestjs/common';
import {
  ApiBadRequestResponse,
  ApiBearerAuth,
  ApiBody,
  ApiConflictResponse,
  ApiConsumes,
  ApiForbiddenResponse,
  ApiNotFoundResponse,
  ApiOperation,
  ApiParam,
  ApiTags,
  ApiUnauthorizedResponse,
  ApiUnprocessableEntityResponse,
} from '@nestjs/swagger';
import { ZodResponse } from 'nestjs-zod';
import { UploadTurnAudioResDto } from './interview-audio.dto.js';
import {
  AudioRequiredException,
  AudioTooLargeException,
  AudioUnsupportedException,
  InterviewNotFoundForAudioException,
  InterviewNotInProgressException,
  InterviewSessionExpiredException,
  TurnNotCurrentException,
  TurnNotFoundException,
} from './interview-audio.error.js';
import { INTERVIEW_ERROR_CODES } from './interviews.constant.js';

const EXAMPLE_TIMESTAMP = '2026-11-28T03:00:00.000Z';

function errorBody(statusCode: number, code: string, message: string) {
  return { statusCode, message, code, timestamp: EXAMPLE_TIMESTAMP };
}

function exampleOf(exception: HttpException) {
  const { message, code } = exception.getResponse() as { message: string; code: string };
  return {
    [code]: {
      summary: message,
      value: errorBody(exception.getStatus(), code, message),
    },
  };
}

/** Lỗi 403 do InterviewsService.assertInterviewOwnerForHttp ném (không phải chủ phiên). */
const NotInterviewOwnerExample = new ForbiddenException({
  message: 'Bạn không có quyền truy cập phiên phỏng vấn này',
  code: INTERVIEW_ERROR_CODES.FORBIDDEN,
});

export const ApiInterviewAudioController = () => applyDecorators(ApiTags('Interviews'));

export const ApiUploadTurnAudioDoc = () =>
  applyDecorators(
    ApiBearerAuth('JWT-auth'),
    ApiOperation({
      summary: 'Ứng viên upload file ghi âm câu trả lời của câu đang hỏi (W3-BE-02)',
      description: [
        'Multipart form-data, field `audio`: 1 file webm / mp4 / ogg / wav, tối đa 5MB (~2 phút).',
        'Chỉ nhận khi phiên đang diễn ra (đã bắt đầu, chưa nộp, chưa quá thời lượng phiên `INTERVIEW_SESSION_MINUTES` + 60 giây ân hạn) và `turnId` là câu đang hỏi.',
        'File được lưu lên S3 và gắn vào câu; upload lại trước khi gửi sẽ ghi đè. **Không nhận dạng giọng nói ở bước này** — chữ được nhận dạng một lần khi phiên kết thúc.',
        'Sau khi nhận `{ audioKey }`, FE gửi `interview:answer { turnId, source: "VOICE" }` qua Socket.IO để sang câu tiếp.',
      ].join('\n\n'),
    }),
    ApiParam({ name: 'interviewId', description: 'Mã định danh phiên phỏng vấn (UUID)' }),
    ApiParam({ name: 'turnId', description: 'Mã định danh câu hỏi đang hỏi (UUID)' }),
    ApiConsumes('multipart/form-data'),
    ApiBody({
      description: 'File ghi âm câu trả lời',
      schema: {
        type: 'object',
        required: ['audio'],
        properties: {
          audio: {
            type: 'string',
            format: 'binary',
            description: 'File ghi âm webm / mp4 / ogg / wav, tối đa 5MB',
          },
        },
      },
    }),
    ZodResponse({
      status: HttpStatus.CREATED,
      description: 'Đã lưu file ghi âm cho câu hỏi',
      type: UploadTurnAudioResDto,
    }) as MethodDecorator,
    ApiBadRequestResponse({
      description: 'Thiếu file ghi âm, hoặc interviewId / turnId không đúng định dạng UUID',
      examples: exampleOf(AudioRequiredException),
    }),
    ApiUnauthorizedResponse({ description: 'Thiếu access token hoặc token không hợp lệ' }),
    ApiForbiddenResponse({
      description: 'Không phải tài khoản ứng viên, hoặc không phải chủ phiên phỏng vấn',
      examples: exampleOf(NotInterviewOwnerExample),
    }),
    ApiNotFoundResponse({
      description: 'Không tìm thấy phiên phỏng vấn, hoặc câu hỏi không thuộc phiên',
      examples: {
        ...exampleOf(InterviewNotFoundForAudioException),
        ...exampleOf(TurnNotFoundException),
      },
    }),
    ApiConflictResponse({
      description:
        'Phiên chưa bắt đầu / đã nộp, đã quá thời lượng phiên (kể cả ân hạn), hoặc turnId không phải câu đang hỏi (đã trả lời / chưa tới)',
      examples: {
        ...exampleOf(InterviewNotInProgressException),
        ...exampleOf(InterviewSessionExpiredException),
        ...exampleOf(TurnNotCurrentException),
      },
    }),
    ApiUnprocessableEntityResponse({
      description: 'Định dạng không hỗ trợ, hoặc file lớn hơn 5MB',
      examples: {
        ...exampleOf(AudioUnsupportedException),
        ...exampleOf(AudioTooLargeException),
      },
    }),
  );
