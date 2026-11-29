import { apiClient } from '@/lib/axios';
import type { ApiResponse } from '@/types/api';
import type {
  ApplicationInterview,
  CandidateFeedback,
  InterviewDecisionPayload,
} from '@/types/interviewEvaluation';
import { unwrap } from './response';

export async function getApplicationInterview(
  applicationId: string,
  signal?: AbortSignal,
): Promise<ApplicationInterview> {
  const response = await apiClient.get<ApiResponse<ApplicationInterview>>(
    `/applications/${encodeURIComponent(applicationId)}/interview`,
    { signal },
  );
  return unwrap(response.data);
}

export async function decideInterview(
  applicationId: string,
  payload: InterviewDecisionPayload,
): Promise<void> {
  await apiClient.post(
    `/applications/${encodeURIComponent(applicationId)}/interview-decision`,
    payload,
  );
}

export async function reEvaluateInterview(interviewId: string): Promise<void> {
  await apiClient.post(`/interviews/${encodeURIComponent(interviewId)}/re-evaluate`);
}

export async function getCandidateFeedback(
  applicationId: string,
  signal?: AbortSignal,
): Promise<CandidateFeedback> {
  const response = await apiClient.get<ApiResponse<CandidateFeedback>>(
    `/me/applications/${encodeURIComponent(applicationId)}/feedback`,
    { signal },
  );
  return unwrap(response.data);
}
