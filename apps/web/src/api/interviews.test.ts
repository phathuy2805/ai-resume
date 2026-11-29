import { afterEach, describe, expect, it, vi } from 'vitest';
import { apiClient } from '@/lib/axios';
import { ApiError } from '@/types/api';
import { getInterviewTranscript, mapInterviewTranscript } from './interviews';

const transcript = {
  status: 'READY',
  turns: [
    {
      order: 2,
      question: 'Câu hỏi hai',
      source: 'VOICE',
      answerText: null,
      transcriptStatus: 'NO_SPEECH',
    },
    {
      order: 1,
      question: 'Câu hỏi một',
      source: 'TEXT',
      answerText: 'Trả lời chữ',
      transcriptStatus: 'DONE',
    },
  ],
};

afterEach(() => vi.restoreAllMocks());

describe('interview transcript API', () => {
  it('maps the backend response shape and orders transcript turns by question order', () => {
    expect(mapInterviewTranscript(transcript)).toEqual({
      status: 'READY',
      turns: [
        {
          order: 1,
          question: 'Câu hỏi một',
          source: 'TEXT',
          answerText: 'Trả lời chữ',
          transcriptStatus: 'DONE',
        },
        {
          order: 2,
          question: 'Câu hỏi hai',
          source: 'VOICE',
          answerText: null,
          transcriptStatus: 'NO_SPEECH',
        },
      ],
    });
  });

  it('rejects malformed transcript data as an API contract error', () => {
    expect(() => mapInterviewTranscript({ status: 'UNKNOWN', turns: [] })).toThrow(ApiError);
    expect(() =>
      mapInterviewTranscript({
        status: 'READY',
        turns: [{ order: 1, question: 'Câu hỏi', source: 'VOICE', answerText: null }],
      }),
    ).toThrow(ApiError);
  });

  it('calls the candidate transcript endpoint and maps its data envelope', async () => {
    const get = vi.spyOn(apiClient, 'get').mockResolvedValue({
      data: { data: transcript },
    } as never);
    const controller = new AbortController();

    await expect(getInterviewTranscript('interview-1', controller.signal)).resolves.toEqual(
      mapInterviewTranscript(transcript),
    );
    expect(get).toHaveBeenCalledWith('/me/interviews/interview-1/transcript', {
      signal: controller.signal,
    });
  });
});
