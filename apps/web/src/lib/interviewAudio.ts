export const MAX_RECORDING_MS = 120_000;
export const MIN_RECORDING_MS = 2_000;
export const MAX_RERECORD_COUNT = 3;
export const SILENCE_RMS_THRESHOLD = 0.015;
export const MIN_SPEECH_FRAMES = 3;

export const SILENCE_OR_SHORT_WARNING = 'Không nghe rõ tiếng, vui lòng ghi lại';

export const PREFERRED_AUDIO_MIME_TYPES = [
  'audio/webm;codecs=opus',
  'audio/webm',
  'audio/mp4',
  'audio/ogg;codecs=opus',
] as const;

type AudioContextConstructor = new () => AudioContext;

function getAudioContextConstructor(): AudioContextConstructor | undefined {
  if (typeof window === 'undefined') return undefined;
  const win = window as Window & { webkitAudioContext?: AudioContextConstructor };
  return window.AudioContext ?? win.webkitAudioContext;
}

/** Kiểm tra trình duyệt có hỗ trợ ghi âm bằng `MediaRecorder` và `getUserMedia` hay không. */
export function isVoiceRecordingSupported(): boolean {
  return (
    typeof window !== 'undefined' &&
    typeof MediaRecorder !== 'undefined' &&
    typeof navigator !== 'undefined' &&
    Boolean(navigator.mediaDevices?.getUserMedia)
  );
}

/**
 * Chọn mimeType ghi âm được trình duyệt hỗ trợ theo thứ tự ưu tiên:
 * Chrome/Edge thường hỗ trợ `audio/webm;codecs=opus`, Safari hỗ trợ `audio/mp4`.
 */
export function selectSupportedAudioMimeType(
  isSupported?: (mime: string) => boolean,
): string {
  const check =
    isSupported ??
    (typeof MediaRecorder !== 'undefined' && typeof MediaRecorder.isTypeSupported === 'function'
      ? (mime: string) => MediaRecorder.isTypeSupported(mime)
      : undefined);

  if (!check) return '';

  for (const mime of PREFERRED_AUDIO_MIME_TYPES) {
    try {
      if (check(mime)) return mime;
    } catch {
      // Bỏ qua nếu trình duyệt ném lỗi với định dạng không hợp lệ
    }
  }
  return '';
}

/** Suy ra đuôi file phù hợp từ mimeType (loại bỏ phần `;codecs=...`). */
export function audioExtensionFromMimeType(mimeType: string): 'webm' | 'mp4' | 'ogg' | 'wav' {
  const base = mimeType.split(';')[0]?.trim().toLowerCase() ?? '';
  if (base === 'audio/mp4' || base === 'audio/aac' || base === 'audio/x-m4a') return 'mp4';
  if (base === 'audio/ogg') return 'ogg';
  if (base === 'audio/wav' || base === 'audio/wave') return 'wav';
  return 'webm';
}

/** Tính RMS chuẩn hóa (0..1) từ dữ liệu time-domain 8-bit của AnalyserNode. */
export function computeRmsFromTimeDomain(samples: ArrayLike<number>): number {
  if (!samples.length) return 0;
  let sumSquares = 0;
  for (let i = 0; i < samples.length; i += 1) {
    const normalized = (samples[i] - 128) / 128;
    sumSquares += normalized * normalized;
  }
  return Math.sqrt(sumSquares / samples.length);
}

/** Quy đổi RMS sang giá trị hiển thị thanh âm lượng (0..1). */
export function rmsToVolumeBar(rms: number): number {
  return Math.min(1, Math.max(0, rms * 3.5));
}

export interface StreamAnalyserHandle {
  analyser: AnalyserNode;
  sampleRms: () => number;
  close: () => void;
}

/**
 * Tạo `AnalyserNode` gắn với `MediaStream` để đo âm lượng micro theo thời gian thực.
 * Dùng chung cho bước kiểm tra mic ở `InterviewRoomPage` (W3-FE-01) và `useRecorder` (W3-FE-02).
 */
export function createStreamAnalyser(stream: MediaStream): StreamAnalyserHandle | null {
  const AudioCtx = getAudioContextConstructor();
  if (!AudioCtx) return null;

  try {
    const context = new AudioCtx();
    const source = context.createMediaStreamSource(stream);
    const analyser = context.createAnalyser();
    analyser.fftSize = 256;
    source.connect(analyser);
    const buffer = new Uint8Array(analyser.fftSize);

    return {
      analyser,
      sampleRms: () => {
        analyser.getByteTimeDomainData(buffer);
        return computeRmsFromTimeDomain(buffer);
      },
      close: () => {
        if (context.state !== 'closed') {
          void context.close().catch(() => {});
        }
      },
    };
  } catch {
    return null;
  }
}

/**
 * Chọn giọng đọc tiếng Việt (`vi-VN` hoặc `vi*`).
 * Không có giọng tiếng Việt thì trả về `null` (chỉ hiện chữ, không fallback sang giọng tiếng Anh).
 */
export function pickVietnameseVoice(
  voices: readonly SpeechSynthesisVoice[],
): SpeechSynthesisVoice | null {
  if (!voices.length) return null;

  const normalizeLang = (lang: string) => lang.trim().toLowerCase().replace(/_/g, '-');
  const viVoices = voices.filter((v) => {
    const lang = normalizeLang(v.lang ?? '');
    return lang === 'vi' || lang.startsWith('vi-');
  });

  if (!viVoices.length) return null;

  const exactLocal = viVoices.find(
    (v) => normalizeLang(v.lang) === 'vi-vn' && v.localService === true,
  );
  if (exactLocal) return exactLocal;

  const exactViVn = viVoices.find((v) => normalizeLang(v.lang) === 'vi-vn');
  if (exactViVn) return exactViVn;

  return viVoices[0] ?? null;
}

/** Định dạng thời gian mili-giây sang `MM:SS` (VD: `00:05`, `02:00`). */
export function formatRecordingTimer(ms: number): string {
  const clampedMs = Math.max(0, ms);
  const totalSeconds = Math.floor(clampedMs / 1000);
  const minutes = Math.floor(totalSeconds / 60);
  const seconds = totalSeconds % 60;
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}
