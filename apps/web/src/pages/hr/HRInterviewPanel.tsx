import { useState } from 'react';
import {
  AlertCircle,
  CheckCircle,
  Clock3,
  Headphones,
  Loader2,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { Skeleton } from '@/components/ui/skeleton';
import {
  useApplicationInterview,
  useDecideInterview,
  useReEvaluateInterview,
} from '@/hooks/useInterviewEvaluation';
import { toApiError } from '@/lib/apiError';
import { formatDateTime } from '@/lib/format';
import type { ApplicationStatus } from '@/types/applications';
import type {
  ApplicationInterview,
  InterviewDecisionPayload,
  InterviewTurnDetail,
} from '@/types/interviewEvaluation';

const MESSAGE_MAX_LENGTH = 500;
const NOTE_MAX_LENGTH = 1000;

const phaseLabels: Record<ApplicationInterview['phase'], string> = {
  INVITED: 'Chưa bắt đầu',
  IN_PROGRESS: 'Đang phỏng vấn',
  SUBMITTED: 'Đã hoàn thành phỏng vấn',
  EVALUATED: 'AI đã đánh giá',
  DECIDED: 'Đã có quyết định',
  EXPIRED: 'Quá hạn phỏng vấn',
};

function statusBanner(interview: ApplicationInterview) {
  if (interview.phase === 'EXPIRED') return 'Quá hạn phỏng vấn';
  if (interview.phase === 'INVITED') return 'Chưa bắt đầu phỏng vấn';
  if (interview.phase === 'IN_PROGRESS') return 'Đang phỏng vấn';
  if (
    interview.phase === 'SUBMITTED' &&
    interview.sessionExpiresAt &&
    interview.completedAt &&
    Date.parse(interview.completedAt) >= Date.parse(interview.sessionExpiresAt)
  ) {
    return 'Phiên tự kết thúc do quá hạn';
  }
  if (
    interview.phase === 'SUBMITTED' &&
    interview.turns.some((turn) => turn.transcriptStatus === 'PENDING')
  ) {
    return 'Đang nhận dạng giọng nói…';
  }
  if (interview.phase === 'SUBMITTED' && !interview.result) return 'AI đang đánh giá…';
  return phaseLabels[interview.phase];
}

function TurnAnswer({ turn }: { turn: InterviewTurnDetail }) {
  let answer = turn.answerText?.trim() ?? '';
  if (turn.transcriptStatus === 'NO_SPEECH') answer = 'Không nghe thấy lời nói';
  else if (turn.transcriptStatus === 'FAILED') answer = 'Lỗi nhận dạng';
  else if (!answer && turn.isEmpty) answer = 'Không trả lời';
  else if (!answer && turn.transcriptStatus === 'PENDING') answer = 'Đang nhận dạng giọng nói…';
  else if (!answer) answer = 'Không trả lời';

  return (
    <div className="ml-auto w-full max-w-[90%] rounded-xl border border-indigo-100 bg-indigo-50 p-4 sm:max-w-[80%]">
      <div className="mb-2 flex flex-wrap items-center justify-end gap-2">
        <Badge variant={turn.source === 'VOICE' ? 'info' : 'secondary'}>
          {turn.source === 'VOICE' ? 'Giọng nói' : 'Chữ'}
        </Badge>
        {turn.durationSec !== null && (
          <span className="text-xs text-muted-foreground">{turn.durationSec} giây</span>
        )}
      </div>
      <p className="whitespace-pre-wrap break-words text-sm text-foreground">{answer}</p>
      {turn.audioUrl && (
        <audio
          controls
          preload="none"
          src={turn.audioUrl}
          aria-label={`Nghe lại audio câu ${turn.orderIndex}`}
          className="mt-3 h-9 max-w-full"
        >
          Trình duyệt không hỗ trợ phát audio.
        </audio>
      )}
      {turn.answeredAt && (
        <p className="mt-2 text-right text-[11px] text-muted-foreground">
          {formatDateTime(turn.answeredAt)}
        </p>
      )}
    </div>
  );
}

function InterviewDecisionDialog({
  decision,
  recommendation,
  isPending,
  onCancel,
  onConfirm,
}: {
  decision: InterviewDecisionPayload['decision'] | null;
  recommendation?: 'PASS' | 'REJECT';
  isPending: boolean;
  onCancel: () => void;
  onConfirm: (note: string, candidateMessage: string) => void;
}) {
  const [note, setNote] = useState('');
  const [candidateMessage, setCandidateMessage] = useState('');
  const hasMismatch =
    (decision === 'PASS' && recommendation === 'REJECT') ||
    (decision === 'FAIL' && recommendation === 'PASS');

  return (
    <AlertDialog
      open={decision !== null}
      onOpenChange={(open) => {
        if (!open && !isPending) {
          setNote('');
          setCandidateMessage('');
          onCancel();
        }
      }}
    >
      <AlertDialogContent className="max-h-[90vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>
            Xác nhận {decision === 'PASS' ? 'Đạt' : 'Không đạt'} vòng phỏng vấn
          </AlertDialogTitle>
          <AlertDialogDescription>
            Quyết định không thể hoàn tác. Kết quả và phản hồi sẽ hiển thị trực tiếp trên trang Hồ
            sơ của ứng viên (hệ thống không gửi kết quả Đạt/Không đạt qua email).
          </AlertDialogDescription>
        </AlertDialogHeader>
        {hasMismatch && (
          <p className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm font-medium text-amber-900">
            Bạn đang chọn khác đề xuất của AI
          </p>
        )}
        <div className="space-y-2">
          <label htmlFor="interview-decision-note" className="text-sm font-medium">
            Ghi chú nội bộ
          </label>
          <textarea
            id="interview-decision-note"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={NOTE_MAX_LENGTH}
            rows={3}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className="text-right text-xs text-muted-foreground">
            {note.length}/{NOTE_MAX_LENGTH}
          </p>
        </div>
        <div className="space-y-2">
          <label htmlFor="interview-candidate-message" className="text-sm font-medium">
            Lời nhắn gửi ứng viên (tùy chọn)
          </label>
          <textarea
            id="interview-candidate-message"
            value={candidateMessage}
            onChange={(event) => setCandidateMessage(event.target.value)}
            maxLength={MESSAGE_MAX_LENGTH}
            rows={3}
            className="w-full rounded-md border border-input bg-background px-3 py-2 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          />
          <p className="text-right text-xs text-muted-foreground">
            {candidateMessage.length}/{MESSAGE_MAX_LENGTH}
          </p>
        </div>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={isPending}>Hủy</AlertDialogCancel>
          <Button
            variant={decision === 'PASS' ? 'default' : 'destructive'}
            disabled={isPending || !decision}
            onClick={() => onConfirm(note, candidateMessage)}
          >
            {isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Xác nhận quyết định
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

const PRE_INTERVIEW_STATUSES = new Set<ApplicationStatus>([
  'SUBMITTED',
  'SCREENING',
  'SCREENING_FAILED',
  'SCREENED',
  'SHORTLISTED',
  'REJECTED',
]);

export default function HRInterviewPanel({
  applicationId,
  jobId,
  applicationStatus,
}: {
  applicationId: string;
  jobId: string;
  applicationStatus?: ApplicationStatus;
}) {
  const query = useApplicationInterview(applicationId);
  const decideMutation = useDecideInterview(applicationId, jobId);
  const reEvaluateMutation = useReEvaluateInterview(applicationId, jobId);
  const [decision, setDecision] = useState<InterviewDecisionPayload['decision'] | null>(null);

  const submitDecision = async (note: string, candidateMessage: string) => {
    if (!decision) return;
    try {
      await decideMutation.mutateAsync({
        decision,
        note: note.trim() || undefined,
        candidateMessage: candidateMessage.trim() || undefined,
      });
      setDecision(null);
    } catch {
      // The mutation hook reports the API error.
    }
  };

  if (query.isPending) {
    return (
      <div className="space-y-4" role="status" aria-label="Đang tải dữ liệu phỏng vấn">
        <Skeleton className="h-28 w-full" />
        <Skeleton className="h-64 w-full" />
        <Skeleton className="h-80 w-full" />
      </div>
    );
  }
  if (query.isError || !query.data) {
    const apiError = query.error ? toApiError(query.error) : null;
    const isNotInterviewStageYet =
      apiError?.status === 404 ||
      apiError?.code === 'INTERVIEW_NOT_FOUND' ||
      (applicationStatus !== undefined && PRE_INTERVIEW_STATUSES.has(applicationStatus));

    if (isNotInterviewStageYet) {
      return (
        <Card className="flex flex-col items-center gap-3 p-10 text-center">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl border border-border bg-secondary/50 text-muted-foreground">
            <Clock3 className="h-6 w-6" />
          </span>
          <div className="space-y-1">
            <h2 className="font-display text-base font-semibold text-foreground">
              Chưa tới giai đoạn phỏng vấn
            </h2>
            <p className="max-w-md text-sm text-muted-foreground">
              {applicationStatus === 'REJECTED'
                ? 'Hồ sơ này đã bị loại ở vòng xét duyệt CV nên không có phiên phỏng vấn AI.'
                : 'Hồ sơ hiện đang ở vòng xét duyệt CV. Sau khi bạn duyệt hồ sơ, phiên phỏng vấn AI sẽ được tạo và hiển thị tại đây.'}
            </p>
          </div>
        </Card>
      );
    }

    return (
      <Card className="flex flex-col items-center gap-3 p-8 text-center">
        <AlertCircle className="h-8 w-8 text-destructive" />
        <p className="font-medium">Không thể tải thông tin phỏng vấn</p>
        <Button variant="outline" onClick={() => void query.refetch()}>
          Thử lại
        </Button>
      </Card>
    );
  }

  const interview = query.data;
  const result = interview.result;
  const isDecided = interview.phase === 'DECIDED';
  const hasDecision = isDecided || interview.status === 'PASSED' || interview.status === 'FAILED';
  const canDecide = interview.phase === 'EVALUATED' && !hasDecision;
  const criteria = result
    ? ([
        ['Chuyên môn', result.technicalScore, result.evidenceQuotes.technical],
        ['Giao tiếp', result.communicationScore, result.evidenceQuotes.communication],
        ['Mức độ phù hợp', result.relevanceScore, result.evidenceQuotes.relevance],
        ['Bằng chứng', result.evidenceScore, result.evidenceQuotes.evidence],
      ] as const)
    : [];
  const statusText = statusBanner(interview);

  return (
    <div className="space-y-5">
      <Card className="flex flex-col gap-3 border-indigo-100 bg-indigo-50/60 p-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-start gap-3">
          {interview.phase === 'IN_PROGRESS' || (interview.phase === 'SUBMITTED' && !result) ? (
            <Loader2 className="mt-0.5 h-5 w-5 shrink-0 animate-spin text-primary" />
          ) : interview.phase === 'EXPIRED' ? (
            <Clock3 className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" />
          ) : (
            <CheckCircle className="mt-0.5 h-5 w-5 shrink-0 text-primary" />
          )}
          <div>
            <h2 className="font-semibold text-foreground">{statusText}</h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Giai đoạn: {phaseLabels[interview.phase]}
              {interview.completedAt && ` · Hoàn tất ${formatDateTime(interview.completedAt)}`}
            </p>
          </div>
        </div>
        {interview.evaluationError && !hasDecision && (
          <Button
            variant="outline"
            disabled={reEvaluateMutation.isPending}
            onClick={() => reEvaluateMutation.mutate(interview.interviewId)}
          >
            {reEvaluateMutation.isPending ? (
              <Loader2 className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <RotateCcw className="mr-2 h-4 w-4" />
            )}
            Đánh giá lại
          </Button>
        )}
      </Card>

      {interview.evaluationError && (
        <Card className="border-red-200 bg-red-50 p-5" role="alert">
          <div className="flex items-start gap-3">
            <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-red-600" />
            <div>
              <h3 className="font-semibold text-red-900">Đánh giá phỏng vấn gặp sự cố</h3>
              <p className="mt-1 break-words text-sm text-red-800">{interview.evaluationError}</p>
            </div>
          </div>
        </Card>
      )}

      {result && (
        <Card className="space-y-5 p-5 sm:p-6">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
            <div>
              <h2 className="text-lg font-semibold">Đánh giá AI</h2>
              <p className="mt-1 text-sm text-muted-foreground">{result.feedbackSummary}</p>
            </div>
            <div className="flex items-center gap-3">
              <div className="text-right">
                <p className="text-2xl font-bold">{result.totalScore}/100</p>
                <p className="text-xs text-muted-foreground">
                  Ngưỡng đạt: {interview.passThreshold}
                </p>
              </div>
              <Badge variant={result.aiRecommendation === 'PASS' ? 'success' : 'danger'}>
                Đề xuất AI: {result.aiRecommendation === 'PASS' ? 'Đạt' : 'Không đạt'}
              </Badge>
            </div>
          </div>

          <div className="space-y-5">
            {criteria.map(([label, score, evidence]) => (
              <div key={label} className="space-y-2">
                <div className="flex justify-between gap-3 text-sm">
                  <span className="font-medium">{label}</span>
                  <span className="font-semibold">{score}/100</span>
                </div>
                <Progress value={score} aria-label={`${label}: ${score} trên 100`} />
                {evidence.comment && (
                  <p className="text-sm text-muted-foreground">{evidence.comment}</p>
                )}
                {evidence.quotes.map((quote, index) => (
                  <blockquote
                    key={`${label}-${index}`}
                    className="break-words rounded-r border-l-2 border-indigo-300 bg-indigo-50/60 px-3 py-2 text-sm italic text-slate-700"
                  >
                    “{quote}”
                  </blockquote>
                ))}
              </div>
            ))}
          </div>

          {canDecide && (
            <div className="flex flex-col gap-2 border-t pt-4 sm:flex-row">
              <Button className="sm:min-w-32" onClick={() => setDecision('PASS')}>
                <CheckCircle className="mr-2 h-4 w-4" />
                Đạt
              </Button>
              <Button
                variant="destructive"
                className="sm:min-w-32"
                onClick={() => setDecision('FAIL')}
              >
                <XCircle className="mr-2 h-4 w-4" />
                Không đạt
              </Button>
            </div>
          )}

          {hasDecision && (
            <div className="space-y-2 border-t pt-4 text-sm">
              <h3 className="font-semibold">Quyết định của HR</h3>
              <p>
                Kết quả:{' '}
                <Badge variant={interview.status === 'PASSED' ? 'success' : 'danger'}>
                  {interview.status === 'PASSED' ? 'Đạt' : 'Không đạt'}
                </Badge>
              </p>
              {result.decisionBy && <p>Người quyết định: {result.decisionBy.fullName}</p>}
              {result.decisionAt && <p>Thời gian: {formatDateTime(result.decisionAt)}</p>}
              {result.decisionNote && (
                <p className="rounded-md bg-slate-50 p-3 whitespace-pre-wrap">
                  Ghi chú nội bộ: {result.decisionNote}
                </p>
              )}
              {result.candidateMessage && (
                <p className="rounded-md border border-emerald-200/80 bg-emerald-50/60 p-3 whitespace-pre-wrap">
                  Lời nhắn hiển thị cho ứng viên: {result.candidateMessage}
                </p>
              )}
            </div>
          )}
        </Card>
      )}

      <Card className="space-y-4 p-5 sm:p-6">
        <h2 className="font-semibold">Hội thoại phỏng vấn</h2>
        {interview.turns.length === 0 ? (
          <p className="text-sm text-muted-foreground">Chưa có nội dung hội thoại.</p>
        ) : (
          <div className="space-y-5">
            {interview.turns.map((turn) => (
              <article key={turn.id} className="space-y-3">
                <div className="w-full max-w-[90%] rounded-xl border bg-background p-4 sm:max-w-[80%]">
                  <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
                    <span className="rounded bg-slate-100 px-2 py-1">
                      AI · Câu {turn.orderIndex}
                    </span>
                    {turn.askedAt && <span>{formatDateTime(turn.askedAt)}</span>}
                  </div>
                  <p className="whitespace-pre-wrap break-words text-sm">{turn.question}</p>
                </div>
                <TurnAnswer turn={turn} />
              </article>
            ))}
          </div>
        )}
      </Card>

      {!result && !interview.evaluationError && interview.phase === 'SUBMITTED' && (
        <Card className="flex items-center gap-3 p-4 text-sm text-muted-foreground">
          <Loader2 className="h-4 w-4 animate-spin text-primary" />
          {statusText}
        </Card>
      )}

      {interview.turns.some((turn) => turn.audioUrl) && (
        <p className="flex items-center gap-2 text-xs text-muted-foreground">
          <Headphones className="h-3.5 w-3.5" />
          Audio có thời hạn truy cập theo liên kết bảo mật.
        </p>
      )}

      <InterviewDecisionDialog
        key={decision ?? 'closed'}
        decision={decision}
        recommendation={result?.aiRecommendation}
        isPending={decideMutation.isPending}
        onCancel={() => setDecision(null)}
        onConfirm={(note, candidateMessage) => void submitDecision(note, candidateMessage)}
      />
    </div>
  );
}
