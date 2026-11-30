import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  Keyboard,
  Loader2,
  Mic,
  RotateCcw,
  Send,
  Square,
} from 'lucide-react';
import {
  describeAudioUploadError,
  uploadTurnAudio,
  type AudioUploadErrorInfo,
} from '@/api/interviews';
import { AudioLevelBar } from '@/components/interview/AudioLevelBar';
import { Button } from '@/components/ui/button';
import { useRecorder } from '@/hooks/useRecorder';
import { formatRecordingTimer } from '@/lib/interviewAudio';
import type { UploadTurnAudioResult, VoiceAnswerSocketPayload } from '@/types/interviews';

export interface VoiceAnswerRecorderProps {
  interviewId: string;
  turnId: string;
  /** Khóa tương tác (VD: khi socket đang mất kết nối). */
  disabled?: boolean;
  /** Tùy chọn dùng chung MediaStream từ bước kiểm tra mic ở W3-FE-01. */
  mediaStream?: MediaStream | null;
  /** Tùy chọn dùng chung AnalyserNode từ bước kiểm tra mic ở W3-FE-01. */
  analyserNode?: AnalyserNode | null;
  /** Gọi ngay trước khi bắt đầu ghi âm (dùng để dừng speechSynthesis đọc câu hỏi). */
  onBeforeRecord?: () => void;
  /** Thông báo cho component cha khi trạng thái ghi âm thay đổi (để khóa nút Nghe lại lúc mic mở). */
  onRecordingChange?: (isRecording: boolean) => void;
  /**
   * Gọi ngay sau khi upload file ghi âm thành công để gửi `interview:answer { turnId, source: 'VOICE' }`.
   * Không có trường `text` và không chờ nhận dạng STT từng câu.
   */
  onAnswerSubmitted: (
    payload: VoiceAnswerSocketPayload,
    uploadResult: UploadTurnAudioResult,
  ) => boolean | void;
  /** Chuyển sang chế độ trả lời bằng chữ (khi lỗi 2 lần liên tiếp, 429 hoặc không có mic). */
  onSwitchToText: () => void;
  /** Đồng bộ lại trạng thái phiên qua `interview:join` khi server báo turn/state lệch. */
  onSyncState?: () => void;
  /**
   * Hết thời gian làm bài: đang ghi thì tự dừng và gửi, đã ghi xong mà chưa gửi thì tự gửi
   * (server còn nhận trong ân hạn); không cho ghi âm mới / ghi lại.
   */
  timeUp?: boolean;
}

function VoiceAnswerRecorderBody({
  interviewId,
  turnId,
  disabled = false,
  mediaStream = null,
  analyserNode = null,
  onBeforeRecord,
  onRecordingChange,
  onAnswerSubmitted,
  onSwitchToText,
  onSyncState,
  timeUp = false,
}: VoiceAnswerRecorderProps) {
  const [isUploading, setIsUploading] = useState(false);
  const [uploadError, setUploadError] = useState<AudioUploadErrorInfo | null>(null);
  const [consecutiveUploadFailures, setConsecutiveUploadFailures] = useState(0);
  const [uploadedResult, setUploadedResult] = useState<UploadTurnAudioResult | null>(null);

  const uploadAbortRef = useRef<AbortController | null>(null);
  const mountedRef = useRef(true);
  const onRecordingChangeRef = useRef(onRecordingChange);

  useEffect(() => {
    onRecordingChangeRef.current = onRecordingChange;
  }, [onRecordingChange]);

  const recorder = useRecorder({
    externalStream: mediaStream,
    externalAnalyser: analyserNode,
    onBeforeStart: onBeforeRecord,
  });

  const isBusyRecording = recorder.status === 'recording' || recorder.status === 'requesting';

  useEffect(() => {
    onRecordingChangeRef.current?.(isBusyRecording);
  }, [isBusyRecording]);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      uploadAbortRef.current?.abort();
      onRecordingChangeRef.current?.(false);
    };
  }, []);

  const handleStart = () => {
    setUploadError(null);
    setUploadedResult(null);
    void recorder.startRecording();
  };

  const handleReRecord = () => {
    setUploadError(null);
    setUploadedResult(null);
    void recorder.reRecord();
  };

  const handleSubmitAudio = async () => {
    if (!recorder.canSubmit || !recorder.audioBlob || isUploading || disabled) return;

    // Nếu file đã upload thành công trước đó nhưng socket chưa gửi được → chỉ cần gửi lại event socket
    if (uploadedResult) {
      const sent = onAnswerSubmitted({ turnId, source: 'VOICE' }, uploadedResult);
      if (sent === false) {
        setUploadError({
          message: 'Kết nối phỏng vấn chưa sẵn sàng. Vui lòng chờ kết nối lại rồi bấm gửi lại.',
          isRateLimited: false,
          isCancelled: false,
          suggestTextMode: false,
          needsStateSync: false,
          isFatalSessionError: false,
        });
      }
      return;
    }

    const controller = new AbortController();
    uploadAbortRef.current = controller;
    setIsUploading(true);
    setUploadError(null);

    try {
      const uploadResult = await uploadTurnAudio(interviewId, turnId, recorder.audioBlob, {
        signal: controller.signal,
      });
      if (!mountedRef.current) return;
      setConsecutiveUploadFailures(0);
      setUploadedResult(uploadResult);

      const sent = onAnswerSubmitted({ turnId, source: 'VOICE' }, uploadResult);
      if (sent === false) {
        setUploadError({
          message:
            'Đã lưu bản ghi âm, nhưng kết nối phỏng vấn bị gián đoạn. Hãy bấm "Gửi lại câu trả lời" khi có mạng.',
          isRateLimited: false,
          isCancelled: false,
          suggestTextMode: false,
          needsStateSync: false,
          isFatalSessionError: false,
        });
      }
    } catch (error) {
      if (!mountedRef.current) return;
      const info = describeAudioUploadError(error);
      if (info.isCancelled) return;
      if (info.needsStateSync) {
        onSyncState?.();
      }
      setConsecutiveUploadFailures((prev) => prev + 1);
      setUploadError(info);
    } finally {
      if (uploadAbortRef.current === controller) {
        uploadAbortRef.current = null;
      }
      if (mountedRef.current) {
        setIsUploading(false);
      }
    }
  };

  // Hết giờ: tự dừng ghi âm rồi tự gửi bản ghi (chỉ một lần cho mỗi câu).
  const handleSubmitAudioRef = useRef(handleSubmitAudio);
  useEffect(() => {
    handleSubmitAudioRef.current = handleSubmitAudio;
  });
  const autoSubmitPendingRef = useRef(false);
  const autoSubmitDoneRef = useRef(false);
  const { status: recorderStatus, stopRecording, canSubmit } = recorder;

  useEffect(() => {
    if (!timeUp || autoSubmitDoneRef.current) return;
    if (recorderStatus === 'recording') {
      autoSubmitPendingRef.current = true;
      stopRecording();
    } else if (recorderStatus === 'stopped') {
      autoSubmitPendingRef.current = true;
    }
  }, [timeUp, recorderStatus, stopRecording]);

  useEffect(() => {
    if (!autoSubmitPendingRef.current || !canSubmit || isUploading) return;
    autoSubmitPendingRef.current = false;
    autoSubmitDoneRef.current = true;
    void handleSubmitAudioRef.current();
  }, [timeUp, recorderStatus, canSubmit, isUploading]);

  const shouldSuggestTextMode =
    uploadError?.isRateLimited ||
    uploadError?.suggestTextMode ||
    consecutiveUploadFailures >= 2 ||
    (Boolean(recorder.warningMessage) && !recorder.canReRecord);

  return (
    <div className="space-y-4">
      {recorder.error && (
        <div
          role="alert"
          className="flex flex-col gap-2 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
        >
          <p>{recorder.error}</p>
          <div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-8 gap-1.5 border-rose-300 bg-white text-rose-800 hover:bg-rose-100"
              onClick={onSwitchToText}
            >
              <Keyboard className="h-4 w-4" />
              Chuyển sang trả lời bằng chữ
            </Button>
          </div>
        </div>
      )}

      {recorder.status === 'idle' || recorder.status === 'requesting' ? (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-slate-300 bg-slate-50/70 p-6 text-center">
          <Button
            type="button"
            size="lg"
            className="h-11 gap-2 px-6"
            disabled={disabled || timeUp || isUploading || recorder.status === 'requesting'}
            onClick={handleStart}
          >
            {recorder.status === 'requesting' ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                Đang xin quyền micro…
              </>
            ) : (
              <>
                <Mic className="h-4 w-4" />
                Bắt đầu ghi âm
              </>
            )}
          </Button>
          <p className="text-xs text-muted-foreground">
            Tối đa 2 phút mỗi câu; bạn có thể nghe lại và ghi âm lại tối đa 3 lần trước khi gửi.
          </p>
        </div>
      ) : recorder.status === 'recording' ? (
        <div className="flex flex-col gap-4 rounded-xl border border-indigo-200 bg-indigo-50/50 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-3">
            <span className="inline-flex items-center gap-2 text-sm font-medium text-indigo-950">
              <span className="h-2.5 w-2.5 animate-pulse rounded-full bg-rose-500" />
              Đang ghi âm…
            </span>
            <span className="font-mono text-sm font-semibold text-indigo-950">
              {formatRecordingTimer(recorder.elapsedMs)} / 02:00
            </span>
          </div>

          <AudioLevelBar volume={recorder.volume} active label="Âm lượng giọng nói" />

          <div className="flex justify-center pt-1">
            <Button
              type="button"
              variant="destructive"
              size="default"
              className="h-10 gap-2 px-5"
              onClick={recorder.stopRecording}
            >
              <Square className="h-4 w-4 fill-current" />
              Dừng ghi âm
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col gap-4 rounded-xl border border-border bg-slate-50/60 p-4 sm:p-5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-sm font-medium text-foreground">Bản ghi của bạn</span>
            <span className="font-mono text-xs text-muted-foreground">
              Thời lượng: {formatRecordingTimer(recorder.durationMs)}
            </span>
          </div>

          {recorder.audioUrl && (
            <audio
              controls
              preload="metadata"
              src={recorder.audioUrl}
              className="w-full"
              aria-label="Nghe lại bản ghi âm"
            />
          )}

          {recorder.warningMessage && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
              <div className="flex flex-col gap-1">
                <p className="font-medium">{recorder.warningMessage}</p>
                {!recorder.canReRecord && (
                  <p className="text-xs text-amber-800">
                    Bạn đã dùng hết số lần ghi âm lại cho câu này. Hãy chuyển sang trả lời bằng chữ để tiếp tục.
                  </p>
                )}
              </div>
            </div>
          )}

          {uploadError && (
            <div
              role="alert"
              className="flex items-start gap-2.5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-900"
            >
              <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
              <div className="flex flex-col gap-1.5">
                <p className="font-medium">{uploadError.message}</p>
                {shouldSuggestTextMode && !uploadError.isRateLimited && (
                  <p className="text-xs text-rose-800">
                    Gửi ghi âm gặp sự cố nhiều lần liên tiếp. Bạn nên chuyển sang trả lời bằng chữ để tiếp tục phiên phỏng vấn.
                  </p>
                )}
              </div>
            </div>
          )}

          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <Button
              type="button"
              variant="outline"
              size="sm"
              className="h-9 gap-1.5"
              disabled={!recorder.canReRecord || isUploading || disabled || timeUp}
              onClick={handleReRecord}
            >
              <RotateCcw className="h-4 w-4" />
              Ghi âm lại ({recorder.remainingReRecords}/{recorder.maxReRecords})
            </Button>

            <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
              {shouldSuggestTextMode && (
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  className="h-9 gap-1.5 border-indigo-200 text-primary hover:bg-indigo-50"
                  disabled={isUploading}
                  onClick={onSwitchToText}
                >
                  <Keyboard className="h-4 w-4" />
                  Chuyển sang trả lời bằng chữ
                </Button>
              )}

              <Button
                type="button"
                size="sm"
                className="h-9 gap-1.5"
                disabled={!recorder.canSubmit || isUploading || disabled}
                onClick={() => void handleSubmitAudio()}
              >
                {isUploading ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Đang gửi…
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" />
                    {uploadError ? 'Gửi lại câu trả lời' : 'Gửi câu trả lời'}
                  </>
                )}
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

/**
 * Bộ ghi âm + upload 1 lượt phỏng vấn bằng giọng nói (W3-FE-02).
 * Dùng `key={props.turnId}` để tự reset toàn bộ state ghi âm & lỗi upload khi sang câu mới.
 */
export default function VoiceAnswerRecorder(props: VoiceAnswerRecorderProps) {
  return <VoiceAnswerRecorderBody key={props.turnId} {...props} />;
}
