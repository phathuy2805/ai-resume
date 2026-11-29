import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  audioExtensionFromMimeType,
  computeRmsFromTimeDomain,
  createStreamAnalyser,
  formatRecordingTimer,
  isVoiceRecordingSupported,
  pickVietnameseVoice,
  rmsToVolumeBar,
  selectSupportedAudioMimeType,
} from './interviewAudio';

function fakeVoice(lang: string, name: string, localService = false): SpeechSynthesisVoice {
  return {
    default: false,
    lang,
    localService,
    name,
    voiceURI: name,
  };
}

describe('interviewAudio', () => {
  const originalAudioContext = window.AudioContext;

  afterEach(() => {
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: originalAudioContext,
    });
    vi.restoreAllMocks();
  });

  it('chọn audio/webm;codecs=opus trên Chrome/Edge và audio/mp4 trên Safari', () => {
    const chromeMime = selectSupportedAudioMimeType(
      (mime) => mime === 'audio/webm;codecs=opus' || mime === 'audio/webm',
    );
    expect(chromeMime).toBe('audio/webm;codecs=opus');

    const safariMime = selectSupportedAudioMimeType((mime) => mime === 'audio/mp4');
    expect(safariMime).toBe('audio/mp4');

    const none = selectSupportedAudioMimeType(() => false);
    expect(none).toBe('');
  });

  it('suy ra đuôi file đúng từ mimeType kèm codecs', () => {
    expect(audioExtensionFromMimeType('audio/webm;codecs=opus')).toBe('webm');
    expect(audioExtensionFromMimeType('audio/mp4')).toBe('mp4');
    expect(audioExtensionFromMimeType('audio/ogg;codecs=opus')).toBe('ogg');
    expect(audioExtensionFromMimeType('audio/wav')).toBe('wav');
    expect(audioExtensionFromMimeType('')).toBe('webm');
  });

  it('tính RMS = 0 khi im lặng tuyệt đối (giá trị 128) và tăng khi có tín hiệu', () => {
    const silence = new Uint8Array(64).fill(128);
    expect(computeRmsFromTimeDomain(silence)).toBe(0);
    expect(rmsToVolumeBar(0)).toBe(0);

    const loud = new Uint8Array(64).map((_, i) => (i % 2 === 0 ? 180 : 76));
    const rms = computeRmsFromTimeDomain(loud);
    expect(rms).toBeGreaterThan(0.3);
    expect(rmsToVolumeBar(rms)).toBe(1);
  });

  it('tạo được StreamAnalyser dùng chung cho mic check và ghi âm', () => {
    const closeSpy = vi.fn(async () => {});
    Object.defineProperty(window, 'AudioContext', {
      configurable: true,
      value: class {
        state = 'running';
        createMediaStreamSource = () => ({ connect: vi.fn() });
        createAnalyser = () => ({
          fftSize: 64,
          getByteTimeDomainData: (arr: Uint8Array) => arr.fill(180),
        });
        close = closeSpy;
      },
    });

    const handle = createStreamAnalyser({} as MediaStream);
    expect(handle).not.toBeNull();
    expect(handle?.sampleRms()).toBeGreaterThan(0.3);
    handle?.close();
    expect(closeSpy).toHaveBeenCalledTimes(1);
    expect(isVoiceRecordingSupported()).toBe(false);
  });

  it('chọn giọng vi-VN ưu tiên bản local và trả null khi không có giọng tiếng Việt', () => {
    const enOnly = [fakeVoice('en-US', 'Google US English'), fakeVoice('ja-JP', 'Kyoko')];
    expect(pickVietnameseVoice(enOnly)).toBeNull();

    const mixed = [
      fakeVoice('en-US', 'Samantha', true),
      fakeVoice('vi', 'Vietnamese Generic', false),
      fakeVoice('vi-VN', 'Google Tiếng Việt', false),
      fakeVoice('vi_VN', 'Linh', true),
    ];
    expect(pickVietnameseVoice(mixed)?.name).toBe('Linh');
  });

  it('định dạng đồng hồ MM:SS', () => {
    expect(formatRecordingTimer(-500)).toBe('00:00');
    expect(formatRecordingTimer(0)).toBe('00:00');
    expect(formatRecordingTimer(5_200)).toBe('00:05');
    expect(formatRecordingTimer(65_000)).toBe('01:05');
    expect(formatRecordingTimer(120_000)).toBe('02:00');
  });
});
