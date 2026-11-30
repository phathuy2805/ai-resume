import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import {
  decideInterview,
  getApplicationInterview,
  getCandidateFeedback,
  reEvaluateInterview,
} from '@/api/interviewEvaluation';
import { queryKeys } from '@/api/queryKeys';
import { toApiError } from '@/lib/apiError';
import type { InterviewDecisionPayload } from '@/types/interviewEvaluation';

export function useApplicationInterview(applicationId: string) {
  return useQuery({
    queryKey: queryKeys.interviews.application(applicationId),
    queryFn: ({ signal }) => getApplicationInterview(applicationId, signal),
    enabled: Boolean(applicationId),
    meta: { errorMode: 'local' },
    retry: (failureCount, error) => {
      const status = toApiError(error).status;
      if (status === 400 || status === 403 || status === 404) return false;
      return failureCount < 2;
    },
    refetchInterval: (query) => {
      const interview = query.state.data;
      if (!interview || query.state.error || interview.evaluationError) return false;
      return interview.phase === 'IN_PROGRESS' ||
        (interview.phase === 'SUBMITTED' && !interview.result)
        ? 5000
        : false;
    },
  });
}

export function useDecideInterview(applicationId: string, jobId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (payload: InterviewDecisionPayload) => decideInterview(applicationId, payload),
    onSuccess: async () => {
      toast.success('Đã lưu quyết định vòng phỏng vấn');
      await Promise.all([
        client.invalidateQueries({
          queryKey: queryKeys.interviews.application(applicationId),
        }),
        client.invalidateQueries({ queryKey: queryKeys.applications.detail(applicationId) }),
        jobId
          ? client.invalidateQueries({ queryKey: queryKeys.applications.byJob(jobId) })
          : undefined,
      ]);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Không thể lưu quyết định');
    },
  });
}

export function useReEvaluateInterview(applicationId: string, jobId?: string) {
  const client = useQueryClient();
  return useMutation({
    mutationFn: reEvaluateInterview,
    onSuccess: async () => {
      toast.success('Đã gửi yêu cầu đánh giá lại');
      await Promise.all([
        client.invalidateQueries({
          queryKey: queryKeys.interviews.application(applicationId),
        }),
        jobId
          ? client.invalidateQueries({ queryKey: queryKeys.applications.byJob(jobId) })
          : undefined,
      ]);
    },
    onError: (error) => {
      toast.error(error instanceof Error ? error.message : 'Không thể đánh giá lại');
    },
  });
}

export function useCandidateFeedback(applicationId: string) {
  return useQuery({
    queryKey: queryKeys.interviews.feedback(applicationId),
    queryFn: ({ signal }) => getCandidateFeedback(applicationId, signal),
    enabled: Boolean(applicationId),
    meta: { errorMode: 'local' },
    refetchInterval: (query) => {
      const result = query.state.data;
      if (query.state.error || !result?.stage || !result.result) return false;
      return result.feedback === null ? 5000 : false;
    },
  });
}
