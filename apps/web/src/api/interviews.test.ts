import { afterEach, describe, expect, it, vi } from 'vitest';
import { AxiosError, AxiosHeaders, type AxiosAdapter } from 'axios';
import { apiClient } from '@/lib/axios';
import { ApiError } from '@/types/api';
import {
  describeAudioUploadError,
  getInterviewTranscript,
  mapInterviewTranscript,
  uploadTurnAudio,
} from './interviews';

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

const originalAdapter = apiClient.defaults.adapter;

afterEach(() => {
  apiClient.defaults.adapter = originalAdapter;
  vi.restoreAllMocks();
});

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

  it('uploadTurnAudio gửi FormData field "audio" tới endpoint W3-BE-02 và trả audioKey', async () => {
    const adapterSpy = vi.fn<AxiosAdapter>(async (config) => ({
      data: { data: { audioKey: 'interviews/iv-1/turn-1.webm' } },
      status: 201,
      statusText: 'Created',
      headers: new AxiosHeaders(),
      config,
    }));
    apiClient.defaults.adapter = adapterSpy;

    const blob = new Blob([new Uint8Array([1, 2, 3])], { type: 'audio/webm;codecs=opus' });
    const result = await uploadTurnAudio('iv-1', 'turn-1', blob);

    expect(result).toEqual({ audioKey: 'interviews/iv-1/turn-1.webm' });
    expect(adapterSpy).toHaveBeenCalledTimes(1);
    const config = adapterSpy.mock.calls[0]?.[0];
    expect(config?.url).toBe('/interviews/iv-1/turns/turn-1/audio');
    expect(config?.data).toBeInstanceOf(FormData);
    const file = (config?.data as FormData).get('audio') as File;
    expect(file.name).toBe('turn-turn-1.webm');
  });

  it('describeAudioUploadError phân loại đúng 429, AUDIO_UNSUPPORTED, AUDIO_TOO_LARGE và TURN_NOT_CURRENT', () => {
    const mkHttpError = (status: number, code: string, message: string) =>
      new AxiosError(message, 'ERR_BAD_REQUEST', undefined, undefined, {
        status,
        statusText: 'Error',
        headers: new AxiosHeaders(),
        config: { headers: new AxiosHeaders() },
        data: { code, message },
      });

    expect(describeAudioUploadError(mkHttpError(429, 'RATE_LIMIT', 'Too many')).isRateLimited).toBe(
      true,
    );
    expect(describeAudioUploadError(mkHttpError(429, 'RATE_LIMIT', 'Too many')).suggestTextMode).toBe(
      true,
    );

    expect(
      describeAudioUploadError(mkHttpError(422, 'AUDIO_UNSUPPORTED', 'Sai định dạng'))
        .suggestTextMode,
    ).toBe(true);

    expect(
      describeAudioUploadError(mkHttpError(422, 'AUDIO_TOO_LARGE', 'Quá 5MB')).suggestTextMode,
    ).toBe(false);

    expect(
      describeAudioUploadError(mkHttpError(409, 'TURN_NOT_CURRENT', 'Không phải câu hiện tại'))
        .needsStateSync,
    ).toBe(true);
  });
});
