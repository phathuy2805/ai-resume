import { Controller, Get, Param } from '@nestjs/common';
import { Role } from '../../shared/constants/auth.constant.js';
import { CurrentUser } from '../../shared/decorators/current-user.decorator.js';
import { Roles } from '../../shared/decorators/roles.decorator.js';
import {
  ApiGetCandidateTranscriptDoc,
  ApiInterviewTranscriptController,
} from './interview-transcript.docs.js';
import {
  CandidateTranscriptResDto,
  InterviewTranscriptParamDto,
} from './interview-transcript.dto.js';
import { InterviewTranscriptService } from './interview-transcript.service.js';

@ApiInterviewTranscriptController()
@Controller()
export class InterviewTranscriptController {
  constructor(private readonly interviewTranscriptService: InterviewTranscriptService) {}

  @Roles(Role.CANDIDATE)
  @Get('me/interviews/:interviewId/transcript')
  @ApiGetCandidateTranscriptDoc()
  async getCandidateTranscript(
    @CurrentUser('id') candidateId: string,
    @Param() params: InterviewTranscriptParamDto,
  ): Promise<CandidateTranscriptResDto> {
    return this.interviewTranscriptService.getCandidateTranscript(params.interviewId, candidateId);
  }
}
