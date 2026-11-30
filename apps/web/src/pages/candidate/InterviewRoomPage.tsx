import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock3,
  Loader2,
  Mic,
  Radio,
  Send,
  Sparkles,
  Volume2,
} from 'lucide-react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'sonner';
import { AudioLevelBar } from '@/components/interview/AudioLevelBar';
import SessionCountdown from '@/components/interview/SessionCountdown';
import VoiceAnswerRecorder from '@/components/interview/VoiceAnswerRecorder';
import { useInterviewTranscript } from '@/hooks/useInterviewTranscript';
import { useInterviewSocket } from '@/hooks/useInterviewSocket';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useJob } from '@/hooks/useJobs';
import { useMyApplications } from '@/hooks/useMyApplications';
import { useSpeak } from '@/hooks/useSpeak';
import {
  createStreamAnalyser,
  isVoiceRecordingSupported,
  rmsToVolumeBar,
  type StreamAnalyserHandle,
} from '@/lib/interviewAudio';
import { cn } from '@/lib/utils';
import { buttonVariants } from '@/components/ui/button-variants';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';

type PreparationStep = 1 | 2;
type AnswerMode = 'VOICE' | 'TEXT';

/** Dự phòng khi server cũ chưa trả sessionDurationMinutes. */
const DEFAULT_SESSION_MINUTES = 15;

/** Gợi ý thời gian mỗi câu = thời lượng phiên / số câu (làm tròn xuống, tối thiểu 1 phút). */
function minutesPerQuestion(sessionMinutes: number, questionCount: number): number {
  return Math.max(1, Math.floor(sessionMinutes / Math.max(1, questionCount)));
}

function formatDeadline(value: string | null | undefined): string {
  if (!value) return 'Chưa xác định';
  return new Date(value).toLocaleString('vi-VN', { dateStyle: 'medium', timeStyle: 'short' });
}

function InterviewHeader({ interviewId }: { interviewId: string }) {
  return (
    <Link
      to="/candidate/applications"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      Hồ sơ của tôi
      <span className="sr-only">({interviewId})</span>
    </Link>
  );
}

export default function InterviewRoomPage() {
  const { interviewId = '' } = useParams<{ interviewId: string }>();
  const isTourDemo = interviewId === 'tour-demo';
  const navigate = useNavigate();
  const session = useCurrentUser();
  const applicationsQuery = useMyApplications(
    !isTourDemo && session.user?.role === 'CANDIDATE' ? session.user.id : undefined,
  );
  const application = applicationsQuery.data?.find(
    (item) => (item.interview?.id ?? item.interviewId) === interviewId,
  );
  const jobQuery = useJob(isTourDemo ? '' : (application?.job.id ?? ''));
  const onAuthInvalid = useCallback(() => navigate('/login', { replace: true }), [navigate]);
  const {
    state,
    error,
    isConnected,
    isReconnecting,
    isPreparing,
    isSubmitting,
    clockOffsetMs,
    requestState,
    startInterview,
    submitTextAnswer,
    submitVoiceAnswer,
  } = useInterviewSocket({ interviewId: isTourDemo ? '' : interviewId, onAuthInvalid });
  const transcriptQuery = useInterviewTranscript(
    isTourDemo ? '' : interviewId,
    !isTourDemo && state?.phase === 'SUBMITTED',
  );
  const {
    isSupported: isSpeakSupported,
    hasVietnameseVoice,
    isSpeaking,
    speak,
    stop: stopSpeak,
  } = useSpeak();

  const voiceSupported = isVoiceRecordingSupported();
  const [step, setStep] = useState<PreparationStep>(1);
  const [consent, setConsent] = useState(false);
  const [answer, setAnswer] = useState('');
  const [answerMode, setAnswerMode] = useState<AnswerMode>(() =>
    voiceSupported ? 'VOICE' : 'TEXT',
  );
  const [micMessage, setMicMessage] = useState('Đang kiểm tra micro…');
  const [micVolume, setMicVolume] = useState(0);
  const [micReady, setMicReady] = useState(false);
  const [isVoiceRecording, setIsVoiceRecording] = useState(false);
  const [timeUp, setTimeUp] = useState(false);

  const lastSpokenTurnKeyRef = useRef<string | null>(null);
  const autoSubmittedTextTurnRef = useRef<string | null>(null);

  useEffect(() => {
    if (step !== 2) return;
    let active = true;
    let stream: MediaStream | null = null;
    let analyserHandle: StreamAnalyserHandle | null = null;
    let animationFrame = 0;

    const checkMicrophone = async () => {
      try {
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error('Trình duyệt không hỗ trợ truy cập micro.');
        }
        stream = await navigator.mediaDevices.getUserMedia({ audio: true });
        if (!active) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        analyserHandle = createStreamAnalyser(stream);
        setMicReady(true);
        if (typeof MediaRecorder !== 'undefined') {
          setAnswerMode('VOICE');
          setMicMessage('Micro hoạt động tốt. Bạn có thể phỏng vấn bằng giọng nói.');
        } else {
          setAnswerMode('TEXT');
          setMicMessage('Trình duyệt không hỗ trợ ghi âm. Bạn sẽ trả lời bằng chữ.');
        }

        const sampleLevel = () => {
          if (!active) return;
          if (analyserHandle) {
            setMicVolume(rmsToVolumeBar(analyserHandle.sampleRms()));
          }
          animationFrame = requestAnimationFrame(sampleLevel);
        };
        sampleLevel();
      } catch {
        if (!active) return;
        analyserHandle?.close();
        analyserHandle = null;
        stream?.getTracks().forEach((track) => track.stop());
        stream = null;
        setMicReady(false);
        setMicVolume(0);
        setAnswerMode('TEXT');
        setMicMessage('Không truy cập được micro. Bạn sẽ trả lời bằng chữ.');
      }
    };

    void checkMicrophone();
    return () => {
      active = false;
      cancelAnimationFrame(animationFrame);
      analyserHandle?.close();
      analyserHandle = null;
      stream?.getTracks().forEach((track) => track.stop());
      stream = null;
    };
  }, [step]);

  // Ngăn vô tình rời trang khi đang trong lượt phỏng vấn
  useEffect(() => {
    if (state?.phase !== 'IN_PROGRESS') return;
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = '';
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [state?.phase]);

  // Đọc câu hỏi mới qua TTS (ưu tiên giọng tiếng Việt, fallback giọng mặc định trình duyệt như Chrome)
  useEffect(() => {
    if (state?.phase !== 'IN_PROGRESS' || !state.currentQuestion) return;
    const turnKey = `${state.currentQuestion.turnId}:${state.currentQuestion.order}`;
    if (lastSpokenTurnKeyRef.current === turnKey) return;

    if (speak(state.currentQuestion.text, { allowFallback: true })) {
      lastSpokenTurnKeyRef.current = turnKey;
    }
  }, [state?.phase, state?.currentQuestion, speak]);

  const handleTimeUp = useCallback(() => {
    setTimeUp(true);
    stopSpeak();
    requestState();
  }, [requestState, stopSpeak]);

  // Hết giờ khi đang trả lời bằng chữ: tự gửi phần đã gõ (server còn nhận trong ân hạn).
  const currentTurnId = state?.currentQuestion?.turnId;
  useEffect(() => {
    if (!timeUp || answerMode !== 'TEXT' || !currentTurnId || isSubmitting || !isConnected) return;
    if (autoSubmittedTextTurnRef.current === currentTurnId) return;
    const trimmed = answer.trim();
    if (!trimmed) return;
    autoSubmittedTextTurnRef.current = currentTurnId;
    submitTextAnswer(trimmed.slice(0, 3000));
  }, [timeUp, answerMode, currentTurnId, isSubmitting, isConnected, answer, submitTextAnswer]);

  // Hết giờ mà phiên chưa đóng (chưa có câu nào để gửi): hỏi lại trạng thái tới khi server
  // tự kết thúc phiên sau ân hạn (server cũng chủ động đẩy trạng thái khi đóng phiên).
  useEffect(() => {
    if (!timeUp || state?.phase !== 'IN_PROGRESS' || !isConnected) return;
    const intervalId = window.setInterval(requestState, 10_000);
    return () => window.clearInterval(intervalId);
  }, [timeUp, state?.phase, isConnected, requestState]);

  // Dọn dẹp âm thanh khi unmount
  useEffect(() => {
    return () => {
      stopSpeak();
    };
  }, [stopSpeak]);

  const transcriptTurns = useMemo(() => {
    if (transcriptQuery.data) return transcriptQuery.data.turns;
    return (
      state?.answeredTurns.map((turn) => ({
        order: turn.order,
        question: turn.question,
        answerText: turn.answerText,
        source: turn.source,
        transcriptStatus: turn.source === 'TEXT' ? ('DONE' as const) : turn.transcriptStatus,
      })) ?? []
    );
  }, [state?.answeredTurns, transcriptQuery.data]);

  const handleStart = useCallback(() => {
    if (!consent) {
      toast.error('Vui lòng đồng ý điều khoản ghi âm trước khi bắt đầu.');
      return;
    }
    stopSpeak();
    startInterview();
  }, [consent, startInterview, stopSpeak]);

  const handleSubmitAnswer = useCallback(() => {
    const trimmed = answer.trim();
    if (!trimmed) {
      toast.error('Vui lòng nhập câu trả lời trước khi gửi.');
      return;
    }
    stopSpeak();
    submitTextAnswer(trimmed);
    setAnswer('');
  }, [answer, stopSpeak, submitTextAnswer]);

  const handleVoiceAnswerSubmitted = useCallback(
    (payload: { turnId: string }) => {
      stopSpeak();
      const emitted = submitVoiceAnswer(payload.turnId);
      if (!emitted) {
        toast.error('Không thể hoàn tất lượt phỏng vấn, vui lòng thử lại.');
        return false;
      }
      return true;
    },
    [stopSpeak, submitVoiceAnswer],
  );

  const currentQuestionText = state?.currentQuestion?.text;
  const handleReplayQuestion = useCallback(() => {
    if (!currentQuestionText) return;
    speak(currentQuestionText, { allowFallback: true });
  }, [speak, currentQuestionText]);

  const handleSwitchToTextMode = useCallback(() => {
    stopSpeak();
    setAnswerMode('TEXT');
  }, [stopSpeak]);

  const handleSwitchToVoiceMode = useCallback(() => {
    if (!voiceSupported) {
      toast.info('Trình duyệt của bạn không hỗ trợ ghi âm trực tiếp.');
      return;
    }
    stopSpeak();
    setAnswerMode('VOICE');
  }, [stopSpeak, voiceSupported]);

  if (isTourDemo) {
    return (
      <RoomShell interviewId="tour-demo">
        <Card className="space-y-6 p-6">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="select-none text-xs font-medium uppercase tracking-wide text-primary blur-[4px]">
                HireFlow
              </span>
              <h1 className="select-none text-lg font-bold text-foreground blur-[5px]">
                Senior Backend NodeJS / NestJS Developer
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex select-none items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold text-slate-700 blur-[4px]">
                <Clock3 className="h-3.5 w-3.5 text-primary" />
                15:00
              </span>
              <div className="flex select-none items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700 blur-[4px]">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>Câu 1/3</span>
              </div>
            </div>
          </header>

          <div
            data-tour="tour-interview-question"
            className="rounded-xl border border-primary/20 bg-primary/5 p-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="select-none text-xs font-semibold uppercase tracking-wider text-primary blur-[4px]">
                Câu hỏi 1
              </span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-8 gap-1.5 text-xs text-primary hover:bg-primary/10"
              >
                <Volume2 className="h-3.5 w-3.5" />
                Nghe lại
              </Button>
            </div>
            <p className="mt-2 select-none text-base font-semibold leading-relaxed text-foreground blur-[6px] sm:text-lg">
              Hãy chia sẻ cách bạn thiết kế kiến trúc module NestJS và tối ưu truy vấn PostgreSQL
              cho hệ thống chịu tải cao?
            </p>
            <p className="mt-2 select-none text-xs text-muted-foreground blur-[4px]">
              Câu hỏi thực tế sẽ hiển thị rõ ràng theo từng vị trí và tự động đọc bằng tiếng Việt.
            </p>
          </div>

          <div data-tour="tour-interview-answer" className="space-y-4 rounded-xl border border-border p-5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="select-none text-sm font-semibold text-foreground blur-[4px]">
                Câu trả lời của bạn
              </span>
              <div className="inline-flex select-none rounded-lg border border-border bg-muted/40 p-0.5 text-xs blur-[3px]">
                <span className="rounded-md bg-white px-2.5 py-1 font-medium text-foreground shadow-sm">
                  Ghi âm giọng nói
                </span>
                <span className="px-2.5 py-1 text-muted-foreground">Nhập chữ</span>
              </div>
            </div>
            <div className="flex flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-border bg-slate-50/70 p-6 text-center">
              <Button type="button" size="sm" className="gap-2 bg-[#1E5B47] text-white">
                <Mic className="h-4 w-4" />
                Bắt đầu ghi âm
              </Button>
              <p className="select-none text-xs text-muted-foreground blur-[5px]">
                Nội dung ghi âm sẽ tự động chuyển thành văn bản để AI chấm 4 tiêu chí...
              </p>
            </div>
          </div>
        </Card>
      </RoomShell>
    );
  }

  if (session.isLoading || applicationsQuery.isLoading) {
    return (
      <RoomShell interviewId={interviewId}>
        <div className="space-y-4">
          <Skeleton className="h-8 w-1/3" />
          <Skeleton className="h-40 w-full" />
        </div>
      </RoomShell>
    );
  }

  if (session.user?.role !== 'CANDIDATE') {
    return <InvalidInterview message="Phiên phỏng vấn chỉ dành cho tài khoản ứng viên." />;
  }

  if (applicationsQuery.isError || (applicationsQuery.data && !application)) {
    return (
      <InvalidInterview message="Không tìm thấy thông tin phỏng vấn tương ứng với tài khoản này." />
    );
  }

  if (!state) {
    return (
      <RoomShell interviewId={interviewId}>
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <p className="text-sm text-muted-foreground">Đang tải trạng thái phỏng vấn…</p>
        </Card>
      </RoomShell>
    );
  }

  if (state.isExpired || state.phase === 'EXPIRED') {
    return (
      <RoomShell interviewId={interviewId}>
        <StatusCard
          icon={<Clock3 className="h-8 w-8 text-amber-600" />}
          title="Đã quá hạn phỏng vấn"
          description="Hạn tham gia phiên phỏng vấn đã kết thúc. Vui lòng quay lại hồ sơ của bạn."
        />
      </RoomShell>
    );
  }

  const title = jobQuery.data?.title ?? application?.job.title ?? 'Phỏng vấn sơ loại';
  const questionCount = jobQuery.data?.interviewQuestionCount ?? state.totalQuestions;
  const currentQuestion = state.currentQuestion;
  const sessionMinutes = state.sessionDurationMinutes ?? DEFAULT_SESSION_MINUTES;
  const perQuestionMinutes = minutesPerQuestion(
    sessionMinutes,
    state.totalQuestions || questionCount,
  );

  if (state.phase === 'SUBMITTED') {
    const transcriptReady = transcriptQuery.data?.status === 'READY';
    const isConverting =
      !transcriptReady &&
      !transcriptQuery.isError &&
      (transcriptQuery.isPending ||
        transcriptQuery.data?.status === 'PROCESSING' ||
        state.transcriptStatus === 'TRANSCRIBING');
    return (
      <RoomShell interviewId={interviewId}>
        <Card className="space-y-6 p-6">
          <div className="space-y-2">
            <div className="flex items-center gap-2 text-emerald-600">
              <CheckCircle2 className="h-6 w-6" />
              <h1 className="text-xl font-bold">Bạn đã hoàn thành phỏng vấn</h1>
            </div>
            <p className="text-sm text-muted-foreground">
              Cảm ơn bạn đã tham gia phỏng vấn. Bạn có thể xem lại các câu hỏi và câu trả lời bên
              dưới.
            </p>
          </div>

          {isConverting && (
            <div
              role="status"
              className="flex items-center gap-2 rounded-lg border border-sky-200 bg-sky-50 p-3 text-xs text-sky-800"
            >
              <Loader2 className="h-4 w-4 animate-spin text-sky-600" />
              Đang chuyển câu trả lời thành chữ…
            </div>
          )}
          {transcriptQuery.isError && (
            <p
              role="alert"
              className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900"
            >
              Không tải được transcript từ API; đang hiển thị dữ liệu phiên hiện có.
            </p>
          )}

          <div className="space-y-3">
            {transcriptTurns.map((turn) => {
              const answerText =
                turn.transcriptStatus === 'NO_SPEECH'
                  ? 'Không nghe thấy lời nói'
                  : turn.transcriptStatus === 'FAILED'
                    ? 'Chưa nhận dạng được câu trả lời'
                    : turn.transcriptStatus === 'PENDING'
                      ? 'Đang chuyển câu trả lời thành chữ…'
                      : turn.answerText?.trim() || 'Chưa có câu trả lời.';
              return (
                <article key={turn.order} className="rounded-lg border border-slate-200 p-4">
                  <h2 className="text-sm font-semibold text-foreground">
                    Câu {turn.order}: {turn.question}
                  </h2>
                  <p className="mt-2 text-sm text-muted-foreground">{answerText}</p>
                </article>
              );
            })}
          </div>

          <div className="flex justify-end">
            <Link
              to="/candidate/applications"
              className={buttonVariants({ variant: 'default' })}
            >
              Quay lại danh sách ứng tuyển
            </Link>
          </div>
        </Card>
      </RoomShell>
    );
  }

  if (state.phase === 'IN_PROGRESS') {
    return (
      <RoomShell interviewId={interviewId}>
        {isReconnecting && <ConnectionBanner />}
        {error && <InlineError message={error.message} />}

        <Card className="space-y-6 p-6">
          <header className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
            <div>
              <span className="text-xs font-medium uppercase tracking-wide text-primary">
                HireFlow
              </span>
              <h1 className="text-lg font-bold text-foreground">
                {title}
              </h1>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {state.sessionExpiresAt && (
                <SessionCountdown
                  expiresAt={state.sessionExpiresAt}
                  clockOffsetMs={clockOffsetMs}
                  onExpire={handleTimeUp}
                />
              )}
              <div className="flex items-center gap-2 rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700">
                <Sparkles className="h-3.5 w-3.5 text-primary" />
                <span>
                  Câu {currentQuestion?.order ?? state.answeredTurns.length + 1}/
                  {state.totalQuestions || questionCount}
                </span>
              </div>
            </div>
          </header>

          {timeUp ? (
            <p
              role="alert"
              className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-800"
            >
              Đã hết thời gian làm bài. Câu trả lời đang dở (nếu có) được gửi tự động; các câu còn
              lại sẽ để trống. Hệ thống đang kết thúc phiên…
            </p>
          ) : (
            <p className="text-xs text-muted-foreground">
              Gợi ý: nên dành khoảng {perQuestionMinutes} phút cho mỗi câu để kịp trả lời hết trong{' '}
              {sessionMinutes} phút.
            </p>
          )}

          {isPreparing || !currentQuestion ? (
            <div className="flex flex-col items-center justify-center gap-3 py-12 text-center">
              <Loader2 className="h-8 w-8 animate-spin text-primary" />
              <p className="text-sm text-muted-foreground">Đang chuẩn bị câu hỏi tiếp theo…</p>
            </div>
          ) : (
            <section aria-labelledby="interview-turn-heading" className="space-y-5">
              <div className="rounded-xl border border-primary/20 bg-primary/5 p-5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span
                    id="interview-turn-heading"
                    className="text-xs font-semibold uppercase tracking-wider text-primary"
                  >
                    Câu hỏi {currentQuestion.order}
                  </span>
                  {isSpeakSupported && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      className="h-8 gap-1.5 text-xs text-primary hover:bg-primary/10"
                      disabled={isSpeaking || isVoiceRecording}
                      onClick={handleReplayQuestion}
                    >
                      <Volume2 className={cn('h-3.5 w-3.5', isSpeaking && 'animate-pulse')} />
                      {isSpeaking ? 'Đang đọc…' : 'Nghe lại'}
                    </Button>
                  )}
                </div>
                <p className="mt-2 text-base font-semibold leading-relaxed text-foreground sm:text-lg">
                  {currentQuestion.text}
                </p>
                {isSpeaking && (
                  <p className="mt-2 text-xs text-primary/80">
                    {hasVietnameseVoice
                      ? 'Đang đọc câu hỏi bằng giọng tiếng Việt…'
                      : 'Đang đọc câu hỏi…'}
                  </p>
                )}
              </div>

              {answerMode === 'VOICE' ? (
                <div className="space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-sm font-semibold text-foreground">
                      Ghi âm câu trả lời
                    </span>
                    <Button
                      type="button"
                      size="sm"
                      variant="outline"
                      onClick={handleSwitchToTextMode}
                    >
                      Chuyển sang trả lời bằng chữ
                    </Button>
                  </div>
                  <VoiceAnswerRecorder
                    interviewId={interviewId}
                    turnId={currentQuestion.turnId}
                    disabled={!isConnected || isPreparing || isSubmitting}
                    onAnswerSubmitted={handleVoiceAnswerSubmitted}
                    onSwitchToText={handleSwitchToTextMode}
                    onRecordingChange={(recording: boolean) => {
                      setIsVoiceRecording(recording);
                      if (recording) stopSpeak();
                    }}
                    onSyncState={() => requestState()}
                    timeUp={timeUp}
                  />
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label
                      htmlFor="interview-answer"
                      className="text-sm font-semibold text-foreground"
                    >
                      Câu trả lời của bạn
                    </label>
                    {voiceSupported && (
                      <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleSwitchToVoiceMode}
                      >
                        Trả lời bằng giọng nói
                      </Button>
                    )}
                  </div>
                  <Textarea
                    id="interview-answer"
                    value={answer}
                    maxLength={3000}
                    disabled={isSubmitting || !isConnected || timeUp}
                    placeholder="Nhập câu trả lời của bạn…"
                    onChange={(event) => setAnswer(event.target.value)}
                    onPaste={(event) => {
                      event.preventDefault();
                      toast.info('Vui lòng tự nhập câu trả lời, không dán nội dung.');
                    }}
                  />
                  <div className="flex items-center justify-between text-xs text-muted-foreground">
                    <span>Vui lòng tự nhập câu trả lời; thao tác dán bị tắt.</span>
                    <span>{answer.length}/3000</span>
                  </div>
                  <Button
                    className="w-full gap-2 sm:w-auto"
                    disabled={
                      !answer.trim() ||
                      answer.length > 3000 ||
                      isSubmitting ||
                      isPreparing ||
                      !isConnected ||
                      timeUp
                    }
                    onClick={handleSubmitAnswer}
                  >
                    {isSubmitting ? (
                      <Loader2 className="h-4 w-4 animate-spin" />
                    ) : (
                      <Send className="h-4 w-4" />
                    )}
                    Gửi câu trả lời
                  </Button>
                </>
              )}
            </section>
          )}
        </Card>
      </RoomShell>
    );
  }

  // Phase NOT_STARTED (chuẩn bị)
  return (
    <RoomShell interviewId={interviewId}>
      {isReconnecting && <ConnectionBanner />}
      {error && <InlineError message={error.message} />}

      <Card className="space-y-6 p-6">
        <header className="space-y-1">
          <span className="text-xs font-medium uppercase tracking-wide text-primary">
            HireFlow
          </span>
          <h1 className="text-xl font-bold text-foreground">
            {title}
          </h1>
          <p className="text-xs text-muted-foreground">
            Bước {step}/2: {step === 1 ? 'Thông tin phiên' : 'Đồng ý và kiểm tra thiết bị'}
          </p>
        </header>

        {step === 1 ? (
          <>
            <div className="grid gap-3 sm:grid-cols-2">
              <InfoTile label="Số lượng câu hỏi" value={`${questionCount} câu hỏi`} />
              <InfoTile
                label="Thời lượng tối đa"
                value={`${sessionMinutes} phút (nên dành khoảng ${perQuestionMinutes} phút mỗi câu)`}
              />
              <InfoTile
                label="Hình thức trả lời"
                value="Giọng nói (có thể chuyển sang chữ khi cần)"
              />
              <InfoTile
                label="Hạn tham gia (7 ngày từ khi mời)"
                value={formatDeadline(state.inviteExpiresAt)}
              />
              <InfoTile
                label="Cách tính giờ"
                value="Tính từ câu hỏi đầu tiên; mất kết nối đồng hồ vẫn chạy"
              />
            </div>
            <p className="rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm font-medium leading-relaxed text-amber-900">
              Mỗi hồ sơ chỉ phỏng vấn 1 lần; mỗi câu được nghe lại và ghi âm lại tối đa 3 lần trước
              khi gửi. Hết {sessionMinutes} phút, câu đang trả lời dở được gửi tự động và các câu
              còn lại để trống.
            </p>
            <Button className="w-full sm:w-auto" onClick={() => setStep(2)}>
              Tiếp tục
            </Button>
          </>
        ) : (
          <>
            <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 p-4 text-sm leading-relaxed">
              <input
                type="checkbox"
                className="mt-1 h-4 w-4 accent-indigo-600"
                checked={consent}
                onChange={(event) => setConsent(event.target.checked)}
              />
              <span>
                Tôi đồng ý cho AI xử lý và lưu câu trả lời phỏng vấn
                <span className="ml-1 text-destructive">*</span>
              </span>
            </label>

            <div className="rounded-lg border border-slate-200 p-4">
              <div className="flex items-center justify-between gap-4">
                <div className="flex items-center gap-2 text-sm font-semibold">
                  <Mic className="h-4 w-4 text-primary" />
                  Kiểm tra micro
                </div>
                <span className="text-xs text-muted-foreground">{micMessage}</span>
              </div>
              <AudioLevelBar
                className="mt-3"
                volume={micVolume}
                active={micReady}
                label="Mức âm lượng kiểm tra micro"
              />
              <p className="mt-3 text-xs text-muted-foreground">
                Phỏng vấn bằng giọng nói là chế độ mặc định. Nếu không có micro hoặc gặp sự cố, bạn
                vẫn có thể chuyển sang trả lời bằng chữ bất kỳ lúc nào.
              </p>
            </div>

            <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-between">
              <Button variant="outline" onClick={() => setStep(1)}>
                Quay lại
              </Button>
              <Button disabled={!consent || !isConnected || isPreparing} onClick={handleStart}>
                {isPreparing ? (
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                ) : (
                  <Radio className="mr-2 h-4 w-4" />
                )}
                Bắt đầu phỏng vấn
              </Button>
            </div>
          </>
        )}
      </Card>
    </RoomShell>
  );
}

function RoomShell({ interviewId, children }: { interviewId: string; children: ReactNode }) {
  return (
    <main className="mx-auto flex w-full max-w-[900px] flex-col gap-5 py-5">
      <InterviewHeader interviewId={interviewId} />
      {children}
    </main>
  );
}

function StatusCard({
  icon,
  title,
  description,
}: {
  icon: ReactNode;
  title: string;
  description: string;
}) {
  return (
    <Card className="flex flex-col items-center gap-3 p-8 text-center">
      {icon}
      <h1 className="text-xl font-bold text-foreground">{title}</h1>
      <p className="max-w-lg text-sm text-muted-foreground">{description}</p>
      <Link
        to="/candidate/applications"
        className={buttonVariants({ variant: 'outline', size: 'sm', className: 'mt-2' })}
      >
        Quay về Hồ sơ của tôi
      </Link>
    </Card>
  );
}

function InvalidInterview({ message }: { message: string }) {
  return (
    <main className="mx-auto flex w-full max-w-[900px] flex-col gap-5 py-5">
      <StatusCard
        icon={<AlertCircle className="h-8 w-8 text-destructive" />}
        title="Không thể mở phiên phỏng vấn"
        description={message}
      />
    </main>
  );
}

function ConnectionBanner() {
  return (
    <div
      role="status"
      className="flex items-center gap-2 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900"
    >
      <Loader2 className="h-4 w-4 animate-spin" />
      Đang kết nối lại…
    </div>
  );
}

function InlineError({ message }: { message: string }) {
  return (
    <p
      role="alert"
      className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
    >
      {message}
    </p>
  );
}

function InfoTile({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg bg-slate-50 p-4">
      <p className="text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-sm font-semibold text-foreground">{value}</p>
    </div>
  );
}
