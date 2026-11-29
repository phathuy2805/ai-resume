import { useCallback, useEffect, useRef, useState } from 'react';
import {
  computeRmsFromTimeDomain,
  createStreamAnalyser,
  MAX_RECORDING_MS,
  MAX_RERECORD_COUNT,
  MIN_RECORDING_MS,
  MIN_SPEECH_FRAMES,
  rmsToVolumeBar,
  selectSupportedAudioMimeType,
  SILENCE_OR_SHORT_WARNING,
  SILENCE_RMS_THRESHOLD,
  type StreamAnalyserHandle,
} from '@/lib/interviewAudio';
import type { RecorderStatus, RecordingIssue } from '@/types/interviews';

export interface UseRecorderOptions {
  /** Giới hạn thời gian mỗi câu (mặc định 2 phút = 120.000ms). */
  maxDurationMs?: number;
  /** Độ dài tối thiểu hợp lệ (mặc định 2 giây = 2.000ms). */
  minDurationMs?: number;
  /** Số lần được phép ghi âm lại tối đa cho mỗi câu (mặc định 3 lần). */
  maxReRecords?: number;
  /** Dùng lại MediaStream có sẵn từ W3-FE-01 (nếu truyền vào thì hook không tự tắt track). */
  externalStream?: MediaStream | null;
  /** Dùng lại AnalyserNode từ W3-FE-01 (nếu có) để đo âm lượng và phát hiện im lặng. */
  externalAnalyser?: AnalyserNode | null;
  /** Callback chạy ngay trước khi bắt đầu ghi âm (VD: dừng đọc câu hỏi). */
  onBeforeStart?: () => void;
}

export interface UseRecorderResult {
  status: RecorderStatus;
  mimeType: string;
  elapsedMs: number;
  durationMs: number;
  volume: number;
  audioBlob: Blob | null;
  audioUrl: string | null;
  reRecordCount: number;
  remainingReRecords: number;
  maxReRecords: number;
  canReRecord: boolean;
  recordingIssue: RecordingIssue;
  warningMessage: string | null;
  canSubmit: boolean;
  error: string | null;
  startRecording: () => Promise<boolean>;
  stopRecording: () => void;
  reRecord: () => Promise<boolean>;
  reset: () => void;
}

function getMediaPermissionErrorMessage(error: unknown): string {
  if (error instanceof DOMException) {
    if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
      return 'Bạn chưa cấp quyền sử dụng micro. Hãy bật quyền micro hoặc chuyển sang trả lời bằng chữ.';
    }
    if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
      return 'Không tìm thấy micro trên thiết bị. Vui lòng chuyển sang trả lời bằng chữ.';
    }
    if (error.name === 'NotReadableError' || error.name === 'TrackStartError') {
      return 'Micro đang được ứng dụng khác sử dụng. Hãy kiểm tra lại hoặc chuyển sang trả lời bằng chữ.';
    }
  }
  return 'Không thể khởi động trình ghi âm. Vui lòng thử lại hoặc chuyển sang trả lời bằng chữ.';
}

/**
 * Hook ghi âm câu trả lời phỏng vấn bằng `MediaRecorder` và `AnalyserNode`.
 * Hỗ trợ: tự chọn `webm/opus` (Chrome/Edge) hoặc `mp4` (Safari), đồng hồ đếm & tự dừng ở 2 phút,
 * thanh âm lượng trực tiếp, phát hiện bản ghi quá ngắn (<2s) hoặc im lặng, nghe lại từ blob và ghi lại tối đa 3 lần.
 */
export function useRecorder(options: UseRecorderOptions = {}): UseRecorderResult {
  const {
    maxDurationMs = MAX_RECORDING_MS,
    minDurationMs = MIN_RECORDING_MS,
    maxReRecords = MAX_RERECORD_COUNT,
    externalStream = null,
    externalAnalyser = null,
    onBeforeStart,
  } = options;

  const [mimeType] = useState<string>(() => selectSupportedAudioMimeType());
  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [durationMs, setDurationMs] = useState(0);
  const [volume, setVolume] = useState(0);
  const [audioBlob, setAudioBlob] = useState<Blob | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [reRecordCount, setReRecordCount] = useState(0);
  const [recordingIssue, setRecordingIssue] = useState<RecordingIssue>(null);
  const [error, setError] = useState<string | null>(null);

  const onBeforeStartRef = useRef(onBeforeStart);
  useEffect(() => {
    onBeforeStartRef.current = onBeforeStart;
  }, [onBeforeStart]);

  const mountedRef = useRef(true);
  const sessionTokenRef = useRef(0);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const ownedStreamRef = useRef<MediaStream | null>(null);
  const analyserHandleRef = useRef<StreamAnalyserHandle | null>(null);
  const analyserAttachedRef = useRef(false);
  const chunksRef = useRef<Blob[]>([]);
  const startedAtRef = useRef(0);
  const speechFramesRef = useRef(0);
  const meterIntervalRef = useRef<number | null>(null);
  const autoStopTimerRef = useRef<number | null>(null);
  const audioUrlRef = useRef<string | null>(null);

  const revokeCurrentAudioUrl = useCallback(() => {
    if (audioUrlRef.current) {
      URL.revokeObjectURL(audioUrlRef.current);
      audioUrlRef.current = null;
    }
  }, []);

  const stopTimers = useCallback(() => {
    if (meterIntervalRef.current !== null) {
      window.clearInterval(meterIntervalRef.current);
      meterIntervalRef.current = null;
    }
    if (autoStopTimerRef.current !== null) {
      window.clearTimeout(autoStopTimerRef.current);
      autoStopTimerRef.current = null;
    }
  }, []);

  const cleanupHardware = useCallback(() => {
    stopTimers();
    if (ownedStreamRef.current) {
      ownedStreamRef.current.getTracks().forEach((track) => track.stop());
      ownedStreamRef.current = null;
    }
    if (analyserHandleRef.current) {
      analyserHandleRef.current.close();
      analyserHandleRef.current = null;
    }
    analyserAttachedRef.current = false;
  }, [stopTimers]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      sessionTokenRef.current += 1;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.onstop = null;
          recorder.ondataavailable = null;
          recorder.onerror = null;
          recorder.stop();
        } catch {
          // Bỏ qua lỗi khi dừng recorder lúc unmount
        }
      }
      recorderRef.current = null;
      cleanupHardware();
      revokeCurrentAudioUrl();
    };
  }, [cleanupHardware, revokeCurrentAudioUrl]);

  const stopRecording = useCallback(() => {
    stopTimers();
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupHardware();
        if (mountedRef.current) {
          setStatus('idle');
          setVolume(0);
        }
      }
    }
  }, [cleanupHardware, stopTimers]);

  const startRecordingSession = useCallback(async (): Promise<boolean> => {
    onBeforeStartRef.current?.();

    if (
      typeof MediaRecorder === 'undefined' ||
      (!externalStream && !navigator.mediaDevices?.getUserMedia)
    ) {
      setError('Trình duyệt hiện tại không hỗ trợ ghi âm. Vui lòng chuyển sang trả lời bằng chữ.');
      setStatus('idle');
      return false;
    }

    const token = sessionTokenRef.current + 1;
    sessionTokenRef.current = token;

    revokeCurrentAudioUrl();
    setAudioUrl(null);
    setAudioBlob(null);
    setRecordingIssue(null);
    setDurationMs(0);
    setElapsedMs(0);
    setVolume(0);
    setError(null);
    setStatus('requesting');

    let stream: MediaStream;
    let isOwnedStream = false;
    try {
      if (externalStream) {
        stream = externalStream;
      } else {
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        isOwnedStream = true;
      }
    } catch (err) {
      if (!mountedRef.current || sessionTokenRef.current !== token) return false;
      setError(getMediaPermissionErrorMessage(err));
      setStatus('idle');
      return false;
    }

    if (!mountedRef.current || sessionTokenRef.current !== token) {
      if (isOwnedStream) {
        stream.getTracks().forEach((track) => track.stop());
      }
      return false;
    }

    if (isOwnedStream) {
      ownedStreamRef.current = stream;
    }

    let sampleRms: (() => number) | null = null;
    if (externalAnalyser) {
      const externalBuffer = new Uint8Array(externalAnalyser.fftSize);
      sampleRms = () => {
        externalAnalyser.getByteTimeDomainData(externalBuffer);
        return computeRmsFromTimeDomain(externalBuffer);
      };
    } else {
      const handle = createStreamAnalyser(stream);
      if (handle) {
        analyserHandleRef.current = handle;
        sampleRms = handle.sampleRms;
      }
    }
    analyserAttachedRef.current = sampleRms !== null;

    let recorder: MediaRecorder;
    try {
      recorder = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
    } catch {
      try {
        recorder = new MediaRecorder(stream);
      } catch {
        cleanupHardware();
        setError('Trình duyệt không thể khởi tạo bộ ghi âm. Vui lòng chuyển sang trả lời bằng chữ.');
        setStatus('idle');
        return false;
      }
    }

    recorderRef.current = recorder;
    chunksRef.current = [];
    speechFramesRef.current = 0;
    startedAtRef.current = Date.now();

    recorder.ondataavailable = (event: BlobEvent) => {
      if (event.data && event.data.size > 0) {
        chunksRef.current.push(event.data);
      }
    };

    recorder.onerror = () => {
      if (!mountedRef.current || sessionTokenRef.current !== token) return;
      cleanupHardware();
      recorderRef.current = null;
      setVolume(0);
      setStatus('idle');
      setError('Có sự cố trong lúc ghi âm. Vui lòng thử ghi lại hoặc chuyển sang trả lời bằng chữ.');
    };

    recorder.onstop = () => {
      const finalDurationMs = Math.max(0, Math.min(maxDurationMs, Date.now() - startedAtRef.current));
      const hadAnalyser = analyserAttachedRef.current;
      const speechFrames = speechFramesRef.current;
      const resolvedMime = recorder.mimeType || mimeType || 'audio/webm';
      const chunks = chunksRef.current;

      // Dừng micro & đóng AudioContext trước khi phát lại (tránh Safari iPhone phát loa thoại nhỏ)
      cleanupHardware();
      recorderRef.current = null;

      if (!mountedRef.current || sessionTokenRef.current !== token) return;

      const blob = new Blob(chunks, { type: resolvedMime });
      const url = URL.createObjectURL(blob);
      revokeCurrentAudioUrl();
      audioUrlRef.current = url;

      let issue: RecordingIssue = null;
      if (finalDurationMs < minDurationMs || blob.size === 0) {
        issue = 'TOO_SHORT';
      } else if (hadAnalyser && speechFrames < MIN_SPEECH_FRAMES) {
        issue = 'TOO_QUIET';
      }

      setAudioBlob(blob);
      setAudioUrl(url);
      setDurationMs(finalDurationMs);
      setElapsedMs(finalDurationMs);
      setVolume(0);
      setRecordingIssue(issue);
      setStatus('stopped');
    };

    try {
      recorder.start(250);
    } catch {
      cleanupHardware();
      recorderRef.current = null;
      setError('Không thể bắt đầu ghi âm. Vui lòng thử lại hoặc chuyển sang trả lời bằng chữ.');
      setStatus('idle');
      return false;
    }

    setStatus('recording');

    meterIntervalRef.current = window.setInterval(() => {
      if (!mountedRef.current || sessionTokenRef.current !== token) return;
      const elapsed = Math.min(maxDurationMs, Date.now() - startedAtRef.current);
      setElapsedMs(elapsed);

      if (sampleRms) {
        const rms = sampleRms();
        if (rms >= SILENCE_RMS_THRESHOLD) {
          speechFramesRef.current += 1;
        }
        setVolume(rmsToVolumeBar(rms));
      }
    }, 80);

    autoStopTimerRef.current = window.setTimeout(() => {
      if (sessionTokenRef.current === token) {
        stopRecording();
      }
    }, maxDurationMs);

    return true;
  }, [
    cleanupHardware,
    externalAnalyser,
    externalStream,
    maxDurationMs,
    mimeType,
    minDurationMs,
    revokeCurrentAudioUrl,
    stopRecording,
  ]);

  const startRecording = useCallback(async (): Promise<boolean> => {
    if (status === 'recording' || status === 'requesting') return false;
    return startRecordingSession();
  }, [startRecordingSession, status]);

  const reRecord = useCallback(async (): Promise<boolean> => {
    if (status === 'recording' || status === 'requesting') return false;
    if (reRecordCount >= maxReRecords) return false;
    setReRecordCount((prev) => prev + 1);
    return startRecordingSession();
  }, [maxReRecords, reRecordCount, startRecordingSession, status]);

  const reset = useCallback(() => {
    sessionTokenRef.current += 1;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.onstop = null;
        recorder.ondataavailable = null;
        recorder.onerror = null;
        recorder.stop();
      } catch {
        // Bỏ qua lỗi khi reset
      }
    }
    recorderRef.current = null;
    cleanupHardware();
    revokeCurrentAudioUrl();
    setStatus('idle');
    setElapsedMs(0);
    setDurationMs(0);
    setVolume(0);
    setAudioBlob(null);
    setAudioUrl(null);
    setReRecordCount(0);
    setRecordingIssue(null);
    setError(null);
  }, [cleanupHardware, revokeCurrentAudioUrl]);

  const remainingReRecords = Math.max(0, maxReRecords - reRecordCount);
  const canReRecord = remainingReRecords > 0 && status === 'stopped';
  const warningMessage = recordingIssue ? SILENCE_OR_SHORT_WARNING : null;
  const canSubmit = status === 'stopped' && audioBlob !== null && recordingIssue === null;

  return {
    status,
    mimeType,
    elapsedMs,
    durationMs,
    volume,
    audioBlob,
    audioUrl,
    reRecordCount,
    remainingReRecords,
    maxReRecords,
    canReRecord,
    recordingIssue,
    warningMessage,
    canSubmit,
    error,
    startRecording,
    stopRecording,
    reRecord,
    reset,
  };
}
