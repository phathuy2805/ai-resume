import { describe, expect, it } from 'vitest';
import { interviewTranscriptRefetchInterval } from './useInterviewTranscript';

describe('interviewTranscriptRefetchInterval', () => {
  it('polls every five seconds while the transcript is processing', () => {
    expect(interviewTranscriptRefetchInterval('PROCESSING')).toBe(5000);
  });

  it.each(['READY', undefined] as const)(
    'does not poll for a ready or unknown status %s',
    (status) => {
      expect(interviewTranscriptRefetchInterval(status)).toBe(false);
    },
  );
});
