import { useQuery } from '@tanstack/react-query';
import { getInterviewTranscript, type CandidateTranscriptStatus } from '@/api/interviews';
import { queryKeys } from '@/api/queryKeys';
import { toApiError } from '@/lib/apiError';

export function interviewTranscriptRefetchInterval(
  status: CandidateTranscriptStatus | undefined,
): number | false {
  return status === 'PROCESSING' ? 5000 : false;
}

export function useInterviewTranscript(interviewId: string, enabled: boolean) {
  const query = useQuery({
    queryKey: queryKeys.interviews.transcript(interviewId),
    queryFn: ({ signal }) => getInterviewTranscript(interviewId, signal),
    enabled: Boolean(interviewId) && enabled,
    refetchInterval: (current) => interviewTranscriptRefetchInterval(current.state.data?.status),
    meta: { errorMode: 'local' },
  });

  return {
    ...query,
    isNotFound: query.isError && toApiError(query.error).status === 404,
  };
}
