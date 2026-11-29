import { Controller, Param, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import 'multer';
import { Role } from '../../shared/constants/auth.constant.js';
import { CurrentUser } from '../../shared/decorators/current-user.decorator.js';
import { Roles } from '../../shared/decorators/roles.decorator.js';
import { InterviewAudioUploadInterceptor } from './interview-audio-upload.interceptor.js';
import { ApiInterviewAudioController, ApiUploadTurnAudioDoc } from './interview-audio.docs.js';
import { TurnAudioParamDto, UploadTurnAudioResDto } from './interview-audio.dto.js';
import { InterviewAudioService } from './interview-audio.service.js';

@ApiInterviewAudioController()
@Controller()
export class InterviewAudioController {
  constructor(private readonly interviewAudioService: InterviewAudioService) {}

  @Roles(Role.CANDIDATE)
  @Post('interviews/:interviewId/turns/:turnId/audio')
  @UseInterceptors(InterviewAudioUploadInterceptor)
  @ApiUploadTurnAudioDoc()
  async uploadTurnAudio(
    @CurrentUser('id') candidateId: string,
    @Param() params: TurnAudioParamDto,
    @UploadedFile() file?: Express.Multer.File,
  ): Promise<UploadTurnAudioResDto> {
    return this.interviewAudioService.uploadTurnAudio({
      interviewId: params.interviewId,
      turnId: params.turnId,
      candidateId,
      file,
    });
  }
}
