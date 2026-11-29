import {
  generateFeedback,
  type AiClient,
  type CandidateFeedback,
} from '@hireflow/ai';
import { Inject, Injectable, Logger, OnApplicationBootstrap, Optional } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { AI_CLIENT } from '../../shared/ai/ai.constant.js';
import { AiQueueService } from '../../shared/ai/ai-queue.service.js';
import {
  APPLICATION_STATUS_CHANGED_EVENT,
  type ApplicationStatusChangedPayload,
} from '../../shared/constants/application-event.constant.js';
import { ApplicationStatus } from '../../shared/constants/application-status.enum.js';
import {
  CV_FEEDBACK_MAX_ATTEMPTS,
  CV_FEEDBACK_OPTIONS,
  CV_FEEDBACK_RETRY_DELAY_MS,
} from './applications.constant.js';
import { ApplicationsRepository } from './applications.repository.js';
import {
  buildFallbackCvFeedback,
  resolveCvFeedbackParsedJd,
  resolveCvFeedbackScreening,
} from './cv-feedback.util.js';

export interface CvFeedbackOptions {
  retryDelayMs?: number;
}

@Injectable()
export class CvFeedbackService implements OnApplicationBootstrap {
  private readonly logger = new Logger(CvFeedbackService.name);
  private readonly inFlight = new Map<string, Promise<void>>();
  private readonly retryDelayMs: number;

  constructor(
    private readonly applicationsRepo: ApplicationsRepository,
    @Inject(AI_CLIENT)
    private readonly aiClient: AiClient,
    private readonly aiQueue: AiQueueService,
    @Optional()
    @Inject(CV_FEEDBACK_OPTIONS)
    options?: CvFeedbackOptions,
  ) {
    this.retryDelayMs = options?.retryDelayMs ?? CV_FEEDBACK_RETRY_DELAY_MS;
  }

  /** Khi server khởi động: hồ sơ REJECTED chưa có phản hồi → đưa lại vào hàng đợi. */
  async onApplicationBootstrap(): Promise<void> {
    try {
      const pending = await this.applicationsRepo.findRejectedWithoutFeedbackIds();
      if (pending.length === 0) {
        return;
      }

      this.logger.log(
        `Khôi phục sinh phản hồi vòng CV cho ${pending.length} hồ sơ REJECTED chưa có phản hồi`,
      );
      for (const item of pending) {
        this.enqueue(item.id);
      }
    } catch (error) {
      this.logger.error(`Lỗi khi quét hồ sơ REJECTED cần sinh phản hồi: ${formatError(error)}`);
    }
  }

  @OnEvent(APPLICATION_STATUS_CHANGED_EVENT)
  handleApplicationStatusChanged(payload: ApplicationStatusChangedPayload): void {
    if (payload?.toStatus !== ApplicationStatus.REJECTED || !payload.applicationId) {
      return;
    }
    this.enqueue(payload.applicationId);
  }

  enqueue(applicationId: string): void {
    if (this.inFlight.has(applicationId)) {
      return;
    }

    const promise = this.processApplication(applicationId)
      .catch((error: unknown) => {
        this.logger.error(
          `application=${applicationId} lỗi ngoài dự kiến khi sinh phản hồi vòng CV: ${formatError(error)}`,
        );
      })
      .finally(() => {
        this.inFlight.delete(applicationId);
      });

    this.inFlight.set(applicationId, promise);
  }

  whenIdle(applicationId: string): Promise<void> {
    return this.inFlight.get(applicationId) ?? Promise.resolve();
  }

  private async processApplication(applicationId: string): Promise<void> {
    const context = await this.applicationsRepo.findCvFeedbackContext(applicationId);
    if (
      !context ||
      context.status !== ApplicationStatus.REJECTED ||
      context.candidateFeedback !== null
    ) {
      return;
    }

    const screening = resolveCvFeedbackScreening(context.screeningResult);
    const parsedJd = resolveCvFeedbackParsedJd(context.job);

    let feedback: CandidateFeedback | null = null;
    let usedFallback = false;

    if (screening) {
      for (let attempt = 1; attempt <= CV_FEEDBACK_MAX_ATTEMPTS; attempt++) {
        try {
          feedback = await this.aiQueue.add(
            () =>
              generateFeedback(
                this.aiClient,
                {
                  screening,
                  parsedJd,
                  jobTitle: context.job.title,
                },
                { logger: this.logger },
              ),
            { lane: 'background' },
          );
          break;
        } catch (error) {
          this.logger.warn(
            `application=${applicationId} sinh phản hồi CV lần ${attempt}/${CV_FEEDBACK_MAX_ATTEMPTS} thất bại: ${formatError(error)}`,
          );
          if (attempt < CV_FEEDBACK_MAX_ATTEMPTS && this.retryDelayMs > 0) {
            await this.wait(this.retryDelayMs);
          }
        }
      }
    }

    if (!feedback) {
      usedFallback = true;
      feedback = buildFallbackCvFeedback(screening, context.job.title);
    }

    const saved = await this.applicationsRepo.saveCandidateFeedbackIfEmpty(applicationId, feedback);
    if (saved) {
      this.logger.log(
        `application=${applicationId} đã lưu phản hồi vòng CV (${usedFallback ? 'dự phòng' : 'AI'})`,
      );
    }
  }

  protected wait(ms: number): Promise<void> {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }
}

function formatError(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
