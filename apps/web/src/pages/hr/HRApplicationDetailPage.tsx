import { getCvUrl } from '@/api/applications';
import { AiRecommendationBadge, ApplicationStatusBadge } from '@/components/common/StatusBadges';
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
import { Skeleton } from '@/components/ui/skeleton';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { useApplication, useDecideApplication } from '@/hooks/useApplicationDetail';
import { useRescreenApplication } from '@/hooks/useJobApplications';
import { toApiError } from '@/lib/apiError';
import { HR_STATUS, scoreTone } from '@/lib/applicationStatus';
import { formatDateTime } from '@/lib/format';
import { cn } from '@/lib/utils';
import HRInterviewPanel from '@/pages/hr/HRInterviewPanel';
import {
  AlertCircle,
  AlertTriangle,
  ArrowLeft,
  Award,
  Calendar,
  CheckCircle,
  ExternalLink,
  FileText,
  History,
  Layers,
  Loader2,
  Mail,
  Maximize2,
  RotateCcw,
  Sparkles,
  X,
  XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { toast } from 'sonner';

/** Khớp giới hạn của POST /applications/:id/decision. */
const HR_NOTE_MAX_LENGTH = 1000;
const CANDIDATE_MESSAGE_MAX_LENGTH = 500;

/** 400: id trên URL không phải UUID. Các lỗi còn lại (mạng, 5xx) là tạm thời, có thể thử lại. */
const NOT_VIEWABLE_STATUSES = [400, 403, 404];

function CvScoreRing({
  score,
  tone,
}: {
  score: number;
  tone: 'success' | 'warning' | 'danger' | null;
}) {
  const radius = 32;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, score));
  const strokeColor = tone === 'success' ? '#10B981' : tone === 'warning' ? '#F59E0B' : '#E11D48';
  const trackColor = tone === 'success' ? '#D1FAE5' : tone === 'warning' ? '#FEF3C7' : '#FFE4E6';

  return (
    <div className="relative h-20 w-20 shrink-0">
      <svg viewBox="0 0 80 80" className="h-full w-full -rotate-90" aria-hidden="true">
        <circle cx="40" cy="40" r={radius} fill="none" stroke={trackColor} strokeWidth="7" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          stroke={strokeColor}
          strokeWidth="7"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-none">
        <span
          className={cn(
            'font-display text-2xl font-bold tabular-nums',
            tone === 'success' && 'text-emerald-700',
            tone === 'warning' && 'text-amber-700',
            tone === 'danger' && 'text-rose-700',
          )}
        >
          {score}
        </span>
        <span className="mt-0.5 text-[10px] font-medium tabular-nums text-muted-foreground">
          /100
        </span>
      </div>
    </div>
  );
}

function breakdownScoreClass(score: number) {
  if (score >= 75) return 'text-emerald-700';
  if (score >= 50) return 'text-amber-700';
  return 'text-rose-700';
}

function breakdownBarClass(score: number) {
  if (score >= 75) return 'bg-emerald-500';
  if (score >= 50) return 'bg-amber-500';
  return 'bg-rose-500';
}

/**
 * Chuyển các chuỗi lỗi máy / kỹ thuật (Gemini API, timeout, 429, stack...) trong
 * Lịch sử trạng thái thành thông báo mềm dễ hiểu cho nhà tuyển dụng.
 */
function formatFriendlyHistoryReason(reason: string | null): string | null {
  const trimmed = reason?.trim();
  if (!trimmed) return null;

  if (/^ai screening finished$/i.test(trimmed)) {
    return 'AI đã hoàn tất sàng lọc hồ sơ';
  }
  if (/429|rate[_ -]?limit|resource_exhausted|quota|too many requests/i.test(trimmed)) {
    return 'Hệ thống AI tạm thời quá tải, vui lòng thử chấm lại sau ít phút.';
  }
  if (/api[_ -]?key|ai_config|permission_denied|unauthenticated|\b401\b|\b403\b/i.test(trimmed)) {
    return 'Kết nối tới dịch vụ AI tạm thời gián đoạn, vui lòng thử lại hoặc liên hệ quản trị viên.';
  }
  if (
    /timeout|timed out|etimedout|econnrefused|fetch failed|network|\b502\b|\b503\b|\b504\b/i.test(
      trimmed,
    )
  ) {
    return 'Kết nối tới hệ thống AI bị gián đoạn hoặc phản hồi chậm, vui lòng thử chấm lại.';
  }
  if (
    /gemini|ai_request_failed|ai_invalid_response|invalid response|zoderror|json|parse:|embed:|score:|explain:|evaluate:|status\s*4\d\d|status\s*5\d\d|error:/i.test(
      trimmed,
    )
  ) {
    return 'Hệ thống AI gặp sự cố tạm thời khi xử lý hồ sơ, bạn có thể bấm Chấm lại để thử lại.';
  }

  return trimmed;
}

export default function HRApplicationDetailPage() {
  const { id = '' } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const applicationQuery = useApplication(id);
  const application = applicationQuery.data;

  const decideMutation = useDecideApplication(id, application?.job?.id);
  const rescreenMutation = useRescreenApplication(application?.job?.id ?? '');

  // Decision Modal State
  const [decisionType, setDecisionType] = useState<'APPROVE' | 'REJECT' | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [candidateMessage, setCandidateMessage] = useState('');

  // CV URL loading state
  const [loadingCv, setLoadingCv] = useState(false);

  // Hover focus link between skill breakdown rows & right-side skill comparison boxes
  const [focusedSkillGroup, setFocusedSkillGroup] = useState<'required' | 'preferred' | null>(null);

  // In-place expanded modal state for Status History (locks background scroll while open)
  const historyBoxRef = useRef<HTMLElement | null>(null);
  const historyListRef = useRef<HTMLDivElement | null>(null);
  const [isHistoryOverflowing, setIsHistoryOverflowing] = useState(false);
  const [historyExpanded, setHistoryExpanded] = useState(false);
  const [historyAnchor, setHistoryAnchor] = useState<{
    top: number;
    right: number;
    width: number;
  } | null>(null);

  const statusHistoryCount = application?.statusHistories?.length ?? 0;

  useEffect(() => {
    const el = historyListRef.current;
    if (!el) return;

    const checkOverflow = () => {
      setIsHistoryOverflowing(el.scrollHeight > el.clientHeight + 2);
    };

    checkOverflow();
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(checkOverflow);
    observer.observe(el);
    return () => observer.disconnect();
  }, [statusHistoryCount]);

  useEffect(() => {
    if (!historyExpanded) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setHistoryExpanded(false);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [historyExpanded]);

  const handleExpandHistory = () => {
    const rect = historyBoxRef.current?.getBoundingClientRect();
    if (rect) {
      setHistoryAnchor({
        top: Math.max(16, rect.top),
        right: Math.max(16, window.innerWidth - rect.right),
        width: rect.width,
      });
    } else {
      setHistoryAnchor(null);
    }
    setHistoryExpanded(true);
  };

  if (applicationQuery.isLoading) {
    return (
      <div className="flex flex-col gap-6">
        <div className="flex items-center gap-2">
          <Skeleton className="h-9 w-32" />
        </div>
        <Skeleton className="h-44 w-full" />
        <div className="grid grid-cols-1 gap-6 md:grid-cols-3">
          <Skeleton className="h-80 md:col-span-2" />
          <Skeleton className="h-80" />
        </div>
      </div>
    );
  }

  const errorStatus = applicationQuery.isError
    ? toApiError(applicationQuery.error).status
    : undefined;
  const isNotViewable = errorStatus !== undefined && NOT_VIEWABLE_STATUSES.includes(errorStatus);

  if (!application && !isNotViewable) {
    return (
      <Card className="flex flex-col items-center justify-center p-12 text-center">
        <AlertCircle className="h-10 w-10 text-destructive mb-3" />
        <h2 className="text-lg font-semibold text-foreground">Không thể tải hồ sơ ứng viên</h2>
        <p className="mt-1 text-sm text-muted-foreground mb-4">
          {toApiError(applicationQuery.error).message}
        </p>
        <div className="flex gap-2">
          <Button variant="outline" onClick={() => navigate(-1)}>
            <ArrowLeft className="mr-1.5 h-4 w-4" /> Quay lại
          </Button>
          <Button onClick={() => void applicationQuery.refetch()}>
            <RotateCcw className="mr-1.5 h-4 w-4" /> Thử lại
          </Button>
        </div>
      </Card>
    );
  }

  if (!application || isNotViewable) {
    return (
      <Card className="flex flex-col items-center justify-center p-12 text-center">
        <AlertCircle className="h-10 w-10 text-destructive mb-3" />
        <h2 className="text-lg font-semibold text-foreground">Không tìm thấy hồ sơ ứng viên</h2>
        <p className="mt-1 text-sm text-muted-foreground mb-4">
          Hồ sơ này không tồn tại hoặc bạn không có quyền xem.
        </p>
        <Button variant="outline" onClick={() => navigate(-1)}>
          <ArrowLeft className="mr-1.5 h-4 w-4" /> Quay lại
        </Button>
      </Card>
    );
  }

  const {
    candidate,
    job,
    status,
    aiRecommendation,
    screeningError,
    screeningResult,
    hrDecisionBy,
    hrDecisionAt,
    hrNote,
    statusHistories = [],
  } = application;

  const totalScore = screeningResult?.totalScore ?? null;

  const cvPassThreshold = job.cvPassThreshold ?? 70;
  const isPendingAi = status === 'SUBMITTED' || status === 'SCREENING';
  const isFailedAi = status === 'SCREENING_FAILED';
  const isScreened = status === 'SCREENED';
  const isDecided =
    Boolean(hrDecisionAt) ||
    [
      'SHORTLISTED',
      'REJECTED',
      'INTERVIEW_INVITED',
      'INTERVIEWING',
      'EVALUATED',
      'PASSED',
      'FAILED',
    ].includes(status);

  const handleOpenCv = async () => {
    try {
      setLoadingCv(true);
      const res = await getCvUrl(id);
      if (res?.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Không tìm thấy liên kết tải CV');
      }
    } catch (error) {
      toast.error(toApiError(error).message || 'Không thể lấy liên kết CV gốc');
    } finally {
      setLoadingCv(false);
    }
  };

  const handleConfirmDecision = async () => {
    if (!decisionType) return;
    try {
      await decideMutation.mutateAsync({
        decision: decisionType,
        note: decisionNote.trim() || undefined,
        candidateMessage: candidateMessage.trim() || undefined,
      });
      setDecisionType(null);
      setDecisionNote('');
      setCandidateMessage('');
    } catch (error) {
      // Toast và tải lại dữ liệu nằm ở hook. 409 thì quyết định này không còn hợp lệ nên đóng hộp;
      // lỗi khác giữ hộp mở để HR không mất ghi chú.
      if (toApiError(error).status === 409) {
        setDecisionType(null);
        setDecisionNote('');
        setCandidateMessage('');
      }
    }
  };

  // Check if chosen decision mismatches AI recommendation
  const hasMismatch =
    (decisionType === 'APPROVE' && aiRecommendation === 'REJECT') ||
    (decisionType === 'REJECT' && aiRecommendation === 'PASS');

  const tone = totalScore !== null ? scoreTone(totalScore, cvPassThreshold) : null;
  const interviewStatuses = ['INTERVIEW_INVITED', 'INTERVIEWING', 'EVALUATED', 'PASSED', 'FAILED'];
  const defaultTab =
    searchParams.get('tab') === 'interview' || interviewStatuses.includes(status)
      ? 'interview'
      : 'cv';

  const breakdown = screeningResult?.breakdown;
  const explanation = screeningResult?.explanation;

  return (
    <div className="flex flex-col gap-6">
      {/* Top Navigation */}
      <div className="flex items-center justify-between">
        <Button
          variant="ghost"
          size="sm"
          onClick={() => navigate(`/hr/jobs/${job.id}/candidates`)}
          className="gap-1.5 text-xs text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="h-4 w-4" /> Quay lại danh sách ứng viên
        </Button>
      </div>

      <Tabs defaultValue={defaultTab} className="space-y-5">
        <TabsList className="grid h-auto w-full grid-cols-2 sm:w-fit">
          <TabsTrigger value="cv">Hồ sơ CV</TabsTrigger>
          <TabsTrigger value="interview">Phỏng vấn</TabsTrigger>
        </TabsList>

        <TabsContent value="cv" className="space-y-8">
          {/* Làm mới nền bị lỗi tạm thời: giữ dữ liệu đang có, chỉ báo là có thể đã cũ. */}
          {applicationQuery.isError && (
            <div
              role="alert"
              className="flex items-center justify-between gap-3 rounded-xl border border-amber-300 bg-amber-50/90 p-3 text-sm text-amber-800"
            >
              <span>Không cập nhật được dữ liệu mới nhất. Thông tin bên dưới có thể đã cũ.</span>
              <Button
                variant="outline"
                size="sm"
                disabled={applicationQuery.isFetching}
                onClick={() => void applicationQuery.refetch()}
              >
                Thử lại
              </Button>
            </div>
          )}

          {/* KHỐI 1: Masthead tinh gọn trên nền trắng nổi bật tên ứng viên & vòng tròn điểm tổng */}
          <header className="rounded-2xl border border-border/80 bg-white/95 p-6 shadow-sm">
            <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
              <div className="space-y-3">
                <div className="flex flex-wrap items-center gap-2.5">
                  <h1 className="font-display text-2xl font-semibold tracking-[-0.025em] text-foreground sm:text-[28px]">
                    {candidate.fullName}
                  </h1>
                  <ApplicationStatusBadge status={status} />
                </div>

                <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-sm text-muted-foreground">
                  <span className="flex items-center gap-1.5">
                    <Mail className="h-4 w-4 text-muted-foreground/70" />
                    {candidate.email}
                  </span>
                  <span className="text-border">·</span>
                  <span className="flex items-center gap-1.5">
                    <FileText className="h-4 w-4 text-muted-foreground/70" />
                    Vị trí:{' '}
                    <Link
                      to={`/hr/jobs/${job.id}`}
                      className="font-medium text-foreground hover:text-[#1E5B47] hover:underline"
                    >
                      {job.title}
                    </Link>
                  </span>
                  <span className="text-border">·</span>
                  <span className="flex items-center gap-1.5">
                    <Calendar className="h-4 w-4 text-muted-foreground/70" />
                    Nộp ngày: {formatDateTime(application.createdAt)}
                  </span>
                </div>

                <div className="pt-1">
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={loadingCv}
                    onClick={handleOpenCv}
                    className="h-8 gap-1.5 bg-white/80 text-xs"
                  >
                    {loadingCv ? (
                      <>
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                        Đang mở CV...
                      </>
                    ) : (
                      <>
                        <ExternalLink className="h-3.5 w-3.5" />
                        Xem CV gốc
                      </>
                    )}
                  </Button>
                </div>
              </div>

              {/* Điểm tổng nổi bật dạng mở (tách bằng đường kẻ mảnh thay vì đóng hộp nặng) */}
              {!isPendingAi && !isFailedAi && totalScore !== null ? (
                <div className="flex items-center gap-5 lg:border-l lg:border-border/80 lg:pl-7">
                  <CvScoreRing score={totalScore} tone={tone} />
                  <div className="min-w-0 space-y-1.5">
                    <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
                      Điểm sàng lọc CV
                    </p>
                    {aiRecommendation && (
                      <AiRecommendationBadge value={aiRecommendation} prefix="Đề xuất AI:" />
                    )}
                    <p className="text-xs text-muted-foreground">
                      Ngưỡng đạt:{' '}
                      <strong className="tabular-nums text-foreground">
                        {cvPassThreshold} điểm
                      </strong>
                      <span
                        className={cn(
                          'ml-1.5 font-medium tabular-nums',
                          totalScore >= cvPassThreshold ? 'text-emerald-700' : 'text-rose-700',
                        )}
                      >
                        ({totalScore >= cvPassThreshold ? '+' : ''}
                        {totalScore - cvPassThreshold})
                      </span>
                    </p>
                  </div>
                </div>
              ) : null}
            </div>
          </header>

          {/* KHỐI 2: Trạng thái đặc biệt */}
          {isPendingAi && (
            <div className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/50 p-4">
              <Loader2 className="mt-0.5 h-5 w-5 animate-spin text-[#1E5B47]" />
              <div>
                <h3 className="font-display text-sm font-semibold text-foreground">
                  AI đang sàng lọc và chấm điểm hồ sơ
                </h3>
                <p className="mt-1 text-sm text-muted-foreground">
                  Hệ thống đang trích xuất kỹ năng từ CV, đối chiếu với tiêu chí tuyển dụng và tổng
                  hợp đánh giá. Trang sẽ tự động làm mới khi có kết quả.
                </p>
              </div>
            </div>
          )}

          {isFailedAi && (
            <div className="flex flex-col gap-3 rounded-xl border border-rose-200 bg-rose-50/70 p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 text-rose-600" />
                <div>
                  <h3 className="font-display text-sm font-semibold text-rose-900">
                    Quá trình chấm CV gặp sự cố
                  </h3>
                  <p className="mt-1 text-sm text-rose-700">
                    {screeningError
                      ? `Lý do: ${screeningError}`
                      : 'Đã có lỗi xảy ra trong pipeline xử lý CV của AI.'}
                  </p>
                </div>
              </div>
              <Button
                variant="destructive"
                size="sm"
                disabled={rescreenMutation.isPending}
                onClick={() => rescreenMutation.mutate(id)}
                className="gap-1.5 self-start sm:self-center"
              >
                {rescreenMutation.isPending ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <RotateCcw className="h-4 w-4" />
                )}
                Chấm lại CV
              </Button>
            </div>
          )}

          {/* HÀNG 1: Giải thích chi tiết từ AI (8/12) + Quyết định của HR & Lịch sử trạng thái (4/12) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* Cột trái (8/12): Giải thích chi tiết từ AI */}
            <div className="rounded-2xl border border-border/80 bg-white/95 p-6 shadow-sm sm:p-7 lg:col-span-8 lg:min-h-[460px]">
              {screeningResult && breakdown ? (
                <div className="space-y-6">
                  {breakdown.capped && (
                    <div className="flex items-center gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50/80 px-4 py-3 text-sm font-medium text-amber-800">
                      <AlertTriangle className="h-5 w-5 shrink-0 text-amber-600" />
                      <span>Bị giới hạn 49 điểm do thiếu quá nửa kỹ năng bắt buộc</span>
                    </div>
                  )}

                  {/* 1. Giải thích chi tiết từ AI — phân tầng rộng rãi, tách bạch Tóm tắt / Điểm mạnh / Hạn chế */}
                  {explanation ? (
                    <section className="space-y-7">
                      <div className="flex items-center gap-2">
                        <Sparkles className="h-4 w-4 text-[#1E5B47]" />
                        <h2 className="font-display text-base font-semibold tracking-[-0.015em] text-foreground">
                          Giải thích chi tiết từ AI
                        </h2>
                      </div>

                      {explanation.summary && (
                        <div className="rounded-xl border border-emerald-900/[0.08] border-l-[3px] border-l-[#1E5B47] bg-[#F4F8F6] px-5 py-4">
                          <span className="mb-1.5 block text-[11px] font-semibold uppercase tracking-[0.08em] text-[#1E5B47]">
                            Tóm tắt đánh giá
                          </span>
                          <p className="text-[14.5px] leading-[1.7] text-slate-800">
                            {explanation.summary}
                          </p>
                        </div>
                      )}

                      {explanation.strengths && explanation.strengths.length > 0 && (
                        <div className="space-y-4">
                          <div className="flex items-center justify-between">
                            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-emerald-50 text-[#1E5B47]">
                                <Award className="h-3.5 w-3.5" />
                              </span>
                              Điểm mạnh nổi bật
                            </h3>
                            <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                              {explanation.strengths.length} nhận định
                            </span>
                          </div>

                          <ol className="space-y-4">
                            {explanation.strengths.map((item, idx) => (
                              <li key={idx} className="flex gap-3.5">
                                <span className="mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-emerald-50 font-display text-[11px] font-semibold tabular-nums text-[#1E5B47] ring-1 ring-emerald-200/70">
                                  {String(idx + 1).padStart(2, '0')}
                                </span>
                                <div className="min-w-0 flex-1 space-y-2">
                                  <p className="text-[14px] font-medium leading-relaxed text-foreground">
                                    {item.point}
                                  </p>
                                  {item.quote && (
                                    <blockquote className="rounded-lg border border-slate-200/75 bg-slate-50/80 px-3.5 py-2.5 text-[12.5px] italic leading-relaxed text-slate-600">
                                      &ldquo;{item.quote}&rdquo;
                                    </blockquote>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ol>
                        </div>
                      )}

                      {explanation.gaps && explanation.gaps.length > 0 && (
                        <div className="space-y-3.5 border-t border-border/60 pt-6">
                          <div className="flex items-center justify-between">
                            <h3 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
                              <span className="flex h-6 w-6 items-center justify-center rounded-md bg-amber-50 text-amber-700">
                                <AlertTriangle className="h-3.5 w-3.5" />
                              </span>
                              Điểm hạn chế &amp; Kỹ năng thiếu
                            </h3>
                            <span className="text-[11px] font-medium tabular-nums text-muted-foreground">
                              {explanation.gaps.length} điểm lưu ý
                            </span>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                            {explanation.gaps.map((gap, idx) => (
                              <div
                                key={idx}
                                className="flex flex-col gap-2 rounded-xl border border-amber-200/75 bg-amber-50/45 px-4 py-3.5"
                              >
                                {gap.skill && (
                                  <div className="flex items-center gap-2">
                                    <span className="h-1.5 w-1.5 shrink-0 rounded-full bg-amber-500" />
                                    <span className="font-display text-[13px] font-semibold text-amber-950">
                                      {gap.skill}
                                    </span>
                                  </div>
                                )}
                                <p className="text-[13px] leading-relaxed text-slate-700">
                                  {gap.note || gap.skill}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </section>
                  ) : (
                    <div className="py-6 text-center text-sm text-muted-foreground">
                      Chưa có giải thích chi tiết từ AI cho hồ sơ này.
                    </div>
                  )}
                </div>
              ) : (
                <div className="py-10 text-center text-sm text-muted-foreground">
                  {isPendingAi
                    ? 'Đang chờ AI phân tích kết quả...'
                    : 'Chưa có dữ liệu phân tích chi tiết của hồ sơ này.'}
                </div>
              )}
            </div>

            {/* Cột phải Hàng 1 (4/12): bám đúng chiều cao Hàng 1 để Lịch sử trạng thái kéo dài tự nhiên đến sát Đối chiếu kỹ năng */}
            <aside className="lg:relative lg:col-span-4">
              <div className="flex flex-col gap-6 lg:absolute lg:inset-0">
                {/* KHỐI 4: Quyết định của HR */}
                <div className="shrink-0 rounded-2xl border border-border/80 bg-white/95 p-5 shadow-sm">
                  <h2 className="mb-4 font-display text-sm font-semibold text-foreground">
                    Quyết định của HR
                  </h2>

                  {isScreened ? (
                    <div className="space-y-4">
                      <p className="text-xs leading-relaxed text-muted-foreground">
                        Hồ sơ đã hoàn thành sàng lọc CV. Hãy đưa ra quyết định mời phỏng vấn hoặc
                        loại ứng viên.
                      </p>

                      <div className="flex flex-col gap-2.5">
                        <Button
                          variant="default"
                          className="w-full justify-center gap-2"
                          onClick={() => {
                            setDecisionType('APPROVE');
                            setDecisionNote('');
                            setCandidateMessage('');
                          }}
                        >
                          <CheckCircle className="h-4 w-4" />
                          Duyệt (mời phỏng vấn)
                        </Button>

                        <Button
                          variant="outline"
                          className="w-full justify-center gap-2 border-rose-200 bg-white text-rose-600 hover:border-rose-300 hover:bg-rose-50 hover:text-rose-700"
                          onClick={() => {
                            setDecisionType('REJECT');
                            setDecisionNote('');
                            setCandidateMessage('');
                          }}
                        >
                          <XCircle className="h-4 w-4" />
                          Loại hồ sơ
                        </Button>
                      </div>
                    </div>
                  ) : isDecided ? (
                    <div className="space-y-3 text-sm">
                      <div className="flex items-center justify-between border-b border-border/70 pb-2.5">
                        <span className="text-xs text-muted-foreground">Kết quả quyết định</span>
                        <ApplicationStatusBadge status={status} />
                      </div>

                      {hrDecisionBy && (
                        <div className="flex items-center justify-between border-b border-border/70 pb-2.5">
                          <span className="text-xs text-muted-foreground">Người quyết định</span>
                          <span className="text-xs font-medium text-foreground">
                            {hrDecisionBy.fullName}
                          </span>
                        </div>
                      )}

                      {hrDecisionAt && (
                        <div className="flex items-center justify-between border-b border-border/70 pb-2.5">
                          <span className="text-xs text-muted-foreground">
                            Thời gian quyết định
                          </span>
                          <span className="text-xs tabular-nums text-foreground">
                            {formatDateTime(hrDecisionAt)}
                          </span>
                        </div>
                      )}

                      {hrNote && (
                        <div className="pt-1">
                          <span className="text-xs font-medium text-muted-foreground">
                            Ghi chú của HR:
                          </span>
                          <p className="mt-1 whitespace-pre-wrap rounded-lg bg-secondary/45 p-2.5 text-xs text-slate-700">
                            {hrNote}
                          </p>
                        </div>
                      )}

                      {application.candidateMessage && (
                        <div className="pt-1">
                          <span className="text-xs font-medium text-muted-foreground">
                            Lời nhắn đã gửi ứng viên:
                          </span>
                          <p className="mt-1 whitespace-pre-wrap rounded-lg border border-emerald-200/80 bg-emerald-50/60 p-2.5 text-xs text-slate-700">
                            {application.candidateMessage}
                          </p>
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs leading-relaxed text-muted-foreground">
                      Hồ sơ đang ở trạng thái{' '}
                      <strong className="text-foreground">
                        {HR_STATUS[status]?.label ?? status}
                      </strong>
                      . Bạn chỉ có thể ra quyết định khi hồ sơ ở trạng thái &ldquo;Chờ duyệt&rdquo;.
                    </p>
                  )}
                </div>

                {/* Timeline Lịch sử trạng thái — tự kéo dài theo chiều cao tự nhiên, chỉ thu gọn + hiện 1 nút Mở rộng khi vượt quá vùng Hàng 1 */}
                {statusHistories && statusHistories.length > 0 && (
                  <section
                    ref={historyBoxRef}
                    className="flex min-h-0 max-h-full flex-col overflow-hidden rounded-2xl border border-border/80 bg-white/95 p-5 shadow-sm"
                  >
                    <div className="mb-3 flex shrink-0 items-center justify-between gap-2">
                      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
                        <History className="h-4 w-4 text-[#1E5B47]" />
                        Lịch sử trạng thái
                        <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-medium tabular-nums text-muted-foreground">
                          {statusHistories.length}
                        </span>
                      </h2>

                      {isHistoryOverflowing && (
                        <button
                          type="button"
                          onClick={handleExpandHistory}
                          aria-label="Mở rộng lịch sử trạng thái"
                          className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-[#1E5B47] transition-colors hover:bg-[#F4F8F6]"
                        >
                          <Maximize2 className="h-3.5 w-3.5" />
                          <span>Mở rộng</span>
                        </button>
                      )}
                    </div>

                    <div ref={historyListRef} className="relative min-h-0 flex-1 overflow-hidden">
                      <div className="relative ml-2 space-y-3.5 border-l border-border pl-4 pb-1">
                        {statusHistories.map((hist) => {
                          const friendlyReason = formatFriendlyHistoryReason(hist.reason);
                          const isErrorStep = hist.toStatus === 'SCREENING_FAILED';
                          return (
                            <div key={hist.id} className="relative">
                              <span
                                className={cn(
                                  'absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white',
                                  isErrorStep ? 'bg-rose-500' : 'bg-[#1E5B47]',
                                )}
                              />

                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                  {hist.fromStatus && (
                                    <>
                                      <span className="text-muted-foreground">
                                        {HR_STATUS[hist.fromStatus]?.label ?? hist.fromStatus}
                                      </span>
                                      <span className="text-muted-foreground/50">→</span>
                                    </>
                                  )}
                                  <span className="font-semibold text-foreground">
                                    {HR_STATUS[hist.toStatus]?.label ?? hist.toStatus}
                                  </span>
                                </div>
                                <div className="text-[11px] tabular-nums text-muted-foreground">
                                  {formatDateTime(hist.changedAt)}
                                </div>
                                {friendlyReason && (
                                  <p
                                    className={cn(
                                      'mt-1 text-xs leading-relaxed',
                                      isErrorStep
                                        ? 'text-rose-700'
                                        : 'italic text-muted-foreground',
                                    )}
                                  >
                                    {isErrorStep ? friendlyReason : `Lý do: ${friendlyReason}`}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>

                      {isHistoryOverflowing && (
                        <div
                          aria-hidden="true"
                          className="pointer-events-none absolute inset-x-0 bottom-0 h-10 bg-gradient-to-t from-white via-white/90 to-transparent"
                        />
                      )}
                    </div>
                  </section>
                )}
              </div>

              {/* Modal mở rộng giữ nguyên đúng vị trí hiện tại của Lịch sử trạng thái & khóa cuộn trang nền */}
              {historyExpanded && statusHistories && statusHistories.length > 0 && (
                <>
                  <div
                    aria-hidden="true"
                    onClick={() => setHistoryExpanded(false)}
                    className="fixed inset-0 z-40 bg-slate-900/20 backdrop-blur-[1px]"
                  />
                  <div
                    role="dialog"
                    aria-modal="true"
                    aria-label="Lịch sử trạng thái đầy đủ"
                    style={
                      historyAnchor
                        ? {
                            top: `${historyAnchor.top}px`,
                            right: `${historyAnchor.right}px`,
                            width: `min(calc(100vw - 32px), ${Math.max(historyAnchor.width, 380)}px)`,
                            maxHeight: `${Math.max(240, window.innerHeight - historyAnchor.top - 24)}px`,
                          }
                        : undefined
                    }
                    className={cn(
                      'fixed z-50 flex flex-col rounded-2xl border border-[#1E5B47]/25 bg-white shadow-[0_24px_48px_-12px_rgba(15,23,42,0.28)] ring-1 ring-black/5',
                      !historyAnchor &&
                        'right-6 top-24 max-h-[72vh] w-[min(calc(100vw-32px),400px)]',
                    )}
                  >
                    <div className="flex shrink-0 items-center justify-between border-b border-border/70 px-5 py-4">
                      <h2 className="flex items-center gap-2 font-display text-sm font-semibold text-foreground">
                        <History className="h-4 w-4 text-[#1E5B47]" />
                        Lịch sử trạng thái
                        <span className="rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-medium tabular-nums text-[#1E5B47]">
                          {statusHistories.length}
                        </span>
                      </h2>
                      <button
                        type="button"
                        onClick={() => setHistoryExpanded(false)}
                        aria-label="Thu gọn lịch sử trạng thái"
                        className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-medium text-muted-foreground transition-colors hover:bg-slate-100 hover:text-foreground"
                      >
                        <X className="h-4 w-4" />
                        <span>Thu gọn</span>
                      </button>
                    </div>

                    <div className="overflow-y-auto p-5">
                      <div className="relative ml-2 space-y-4 border-l border-border pl-4">
                        {statusHistories.map((hist) => {
                          const friendlyReason = formatFriendlyHistoryReason(hist.reason);
                          const isErrorStep = hist.toStatus === 'SCREENING_FAILED';
                          return (
                            <div key={hist.id} className="relative">
                              <span
                                className={cn(
                                  'absolute -left-[21px] top-1.5 h-2.5 w-2.5 rounded-full ring-4 ring-white',
                                  isErrorStep ? 'bg-rose-500' : 'bg-[#1E5B47]',
                                )}
                              />

                              <div className="space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5 text-xs">
                                  {hist.fromStatus && (
                                    <>
                                      <span className="text-muted-foreground">
                                        {HR_STATUS[hist.fromStatus]?.label ?? hist.fromStatus}
                                      </span>
                                      <span className="text-muted-foreground/50">→</span>
                                    </>
                                  )}
                                  <span className="font-semibold text-foreground">
                                    {HR_STATUS[hist.toStatus]?.label ?? hist.toStatus}
                                  </span>
                                </div>
                                <div className="text-[11px] tabular-nums text-muted-foreground">
                                  {formatDateTime(hist.changedAt)}
                                </div>
                                {friendlyReason && (
                                  <p
                                    className={cn(
                                      'mt-1 text-xs leading-relaxed',
                                      isErrorStep
                                        ? 'text-rose-700'
                                        : 'italic text-muted-foreground',
                                    )}
                                  >
                                    {isErrorStep ? friendlyReason : `Lý do: ${friendlyReason}`}
                                  </p>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  </div>
                </>
              )}
            </aside>
          </div>

          {/* HÀNG 2: Điểm thành phần chi tiết (8/12) + Đối chiếu kỹ năng cùng cột bên phải (4/12) có đường nối focus */}
          {screeningResult && breakdown && (
            <div className="grid grid-cols-1 items-start gap-6 lg:grid-cols-12">
              {/* Cột trái (8/12): 5 điểm thành phần rộng rãi */}
              <section className="space-y-4 rounded-2xl border border-border/80 bg-white/95 p-6 shadow-sm sm:p-7 lg:col-span-8">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Layers className="h-4 w-4 text-[#1E5B47]" />
                    <h2 className="font-display text-base font-semibold tracking-[-0.015em] text-foreground">
                      Điểm thành phần chi tiết
                    </h2>
                  </div>
                  <span className="hidden text-[11px] text-muted-foreground lg:inline">
                    Di chuột vào kỹ năng để đối chiếu bảng bên phải
                  </span>
                </div>

                <div className="space-y-2.5">
                  {(
                    [
                      {
                        label: 'Kỹ năng bắt buộc',
                        score: breakdown.requiredSkills.score,
                        weight: breakdown.requiredSkills.weight,
                        detail: null,
                        skillKey: 'required' as const,
                      },
                      {
                        label: 'Kỹ năng ưu tiên',
                        score: breakdown.preferredSkills.score,
                        weight: breakdown.preferredSkills.weight,
                        detail: null,
                        skillKey: 'preferred' as const,
                      },
                      {
                        label: 'Kinh nghiệm làm việc',
                        score: breakdown.experienceYears.score,
                        weight: breakdown.experienceYears.weight,
                        detail:
                          breakdown.experienceYears.candidateYears !== undefined
                            ? `Ứng viên: ${breakdown.experienceYears.candidateYears} năm${
                                breakdown.experienceYears.requiredYears !== null
                                  ? ` / Yêu cầu: ${breakdown.experienceYears.requiredYears} năm`
                                  : ''
                              }`
                            : null,
                        skillKey: null,
                      },
                      {
                        label: 'Mức độ phù hợp',
                        score: breakdown.relevance.score,
                        weight: breakdown.relevance.weight,
                        detail: breakdown.relevance.comment || null,
                        skillKey: null,
                      },
                      {
                        label: 'Độ tương đồng ngữ nghĩa',
                        score: breakdown.similarity.score,
                        weight: breakdown.similarity.weight,
                        detail: null,
                        skillKey: null,
                      },
                    ] as const
                  ).map((item) => {
                    const isLinked = item.skillKey !== null;
                    const isFocused = isLinked && focusedSkillGroup === item.skillKey;
                    const isDimmed =
                      isLinked && focusedSkillGroup !== null && focusedSkillGroup !== item.skillKey;

                    return (
                      <div
                        key={item.label}
                        onMouseEnter={
                          isLinked ? () => setFocusedSkillGroup(item.skillKey) : undefined
                        }
                        onMouseLeave={isLinked ? () => setFocusedSkillGroup(null) : undefined}
                        className={cn(
                          'relative space-y-1.5 rounded-xl transition-all duration-200',
                          isLinked ? 'cursor-pointer border px-4 py-3' : 'px-4 py-2',
                          isLinked &&
                            !isFocused &&
                            'border-border/75 bg-slate-50/55 hover:border-[#1E5B47]/55',
                          isFocused &&
                            'border-[#1E5B47] bg-[#F4F8F6] shadow-sm ring-2 ring-[#1E5B47]/15',
                          isDimmed && 'opacity-65',
                        )}
                      >
                        <div className="flex items-baseline justify-between gap-2 text-xs">
                          <div className="flex flex-wrap items-baseline gap-1.5">
                            <span
                              className={cn(
                                'text-[13px] font-medium transition-colors',
                                isFocused ? 'text-[#1E5B47]' : 'text-foreground',
                              )}
                            >
                              {item.label}
                            </span>
                            {item.weight > 0 && (
                              <span className="text-[11px] tabular-nums text-muted-foreground">
                                (Trọng số: {item.weight}%)
                              </span>
                            )}
                          </div>
                          <span
                            className={cn(
                              'font-display text-sm font-semibold tabular-nums',
                              breakdownScoreClass(item.score),
                            )}
                          >
                            {item.score}/100
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-secondary/80">
                          <div
                            className={cn(
                              'h-full rounded-full transition-all duration-300',
                              breakdownBarClass(item.score),
                            )}
                            style={{ width: `${Math.max(0, Math.min(100, item.score))}%` }}
                          />
                        </div>
                        {item.detail && (
                          <p className="text-xs leading-relaxed text-muted-foreground">
                            {item.detail}
                          </p>
                        )}

                        {/* Đường nối xuyên qua khoảng cách cột sang bảng Đối chiếu kỹ năng bên phải */}
                        {isLinked && (
                          <div
                            aria-hidden="true"
                            className={cn(
                              'pointer-events-none absolute -right-[53px] top-1/2 hidden w-[53px] -translate-y-1/2 items-center transition-opacity duration-200 lg:flex',
                              isFocused ? 'opacity-100' : 'opacity-35',
                            )}
                          >
                            <span
                              className={cn(
                                '-ml-1 h-2 w-2 shrink-0 rounded-full ring-2 ring-white transition-colors',
                                isFocused ? 'bg-[#1E5B47]' : 'bg-slate-300',
                              )}
                            />
                            <span
                              className={cn(
                                'h-[1.5px] flex-1 transition-colors',
                                isFocused
                                  ? 'bg-[#1E5B47]'
                                  : 'border-t border-dashed border-slate-300 bg-transparent',
                              )}
                            />
                            <span
                              className={cn(
                                '-mr-1 h-2 w-2 shrink-0 rounded-full ring-2 ring-white transition-colors',
                                isFocused ? 'bg-[#1E5B47]' : 'bg-slate-300',
                              )}
                            />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Cột phải (4/12): Bảng Đối chiếu kỹ năng nằm cùng cột với Quyết định HR & Lịch sử trạng thái */}
              <aside className="space-y-4 rounded-2xl border border-border/80 bg-white/95 p-5 shadow-sm lg:col-span-4">
                <div className="flex items-center gap-2">
                  <CheckCircle className="h-4 w-4 text-[#1E5B47]" />
                  <h2 className="font-display text-sm font-semibold text-foreground">
                    Đối chiếu kỹ năng
                  </h2>
                </div>

                <div className="space-y-3.5">
                  {(
                    [
                      {
                        key: 'required' as const,
                        title: 'Kỹ năng bắt buộc',
                        matched: breakdown.requiredSkills.matched,
                        missing: breakdown.requiredSkills.missing,
                      },
                      {
                        key: 'preferred' as const,
                        title: 'Kỹ năng ưu tiên',
                        matched: breakdown.preferredSkills.matched,
                        missing: breakdown.preferredSkills.missing,
                      },
                    ] as const
                  ).map((group) => {
                    const isFocused = focusedSkillGroup === group.key;
                    const isDimmed = focusedSkillGroup !== null && focusedSkillGroup !== group.key;
                    const totalSkills = group.matched.length + group.missing.length;

                    return (
                      <div
                        key={group.key}
                        onMouseEnter={() => setFocusedSkillGroup(group.key)}
                        onMouseLeave={() => setFocusedSkillGroup(null)}
                        className={cn(
                          'relative space-y-3 rounded-xl border p-4 transition-all duration-200',
                          isFocused
                            ? 'border-[#1E5B47] bg-[#F4F8F6]/90 shadow-sm ring-2 ring-[#1E5B47]/15'
                            : 'border-border/80 bg-slate-50/50 hover:border-[#1E5B47]/55',
                          isDimmed && 'opacity-55',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2 border-b border-border/60 pb-2.5">
                          <h3
                            className={cn(
                              'text-[11px] font-semibold uppercase tracking-[0.08em] transition-colors',
                              isFocused ? 'text-[#1E5B47]' : 'text-muted-foreground',
                            )}
                          >
                            {group.title}
                          </h3>
                          {totalSkills > 0 && (
                            <span
                              className={cn(
                                'rounded-full px-2 py-0.5 text-[11px] font-medium tabular-nums transition-colors',
                                isFocused
                                  ? 'bg-[#1E5B47] text-white'
                                  : 'bg-white text-slate-600 ring-1 ring-border/80',
                              )}
                            >
                              {group.matched.length}/{totalSkills} khớp
                            </span>
                          )}
                        </div>

                        <div className="space-y-3">
                          <div>
                            <div className="mb-1.5 flex items-center gap-1 text-xs font-medium text-emerald-700">
                              <CheckCircle className="h-3 w-3" />
                              Khớp ({group.matched.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {group.matched.length > 0 ? (
                                group.matched.map((s) => (
                                  <Badge key={s} variant="success">
                                    {s}
                                  </Badge>
                                ))
                              ) : (
                                <span className="text-xs italic text-muted-foreground">
                                  Không có kỹ năng khớp
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="pt-0.5">
                            <div className="mb-1.5 flex items-center gap-1 text-xs font-medium text-rose-600">
                              <XCircle className="h-3 w-3" />
                              Còn thiếu ({group.missing.length})
                            </div>
                            <div className="flex flex-wrap gap-1.5">
                              {group.missing.length > 0 ? (
                                group.missing.map((s) => (
                                  <Badge key={s} variant="danger">
                                    {s}
                                  </Badge>
                                ))
                              ) : (
                                <span className="text-xs italic text-muted-foreground">
                                  Đã đáp ứng đủ kỹ năng
                                </span>
                              )}
                            </div>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </aside>
            </div>
          )}

          {/* Decision Confirmation AlertDialog — tinh giản, thoáng mắt */}
          <AlertDialog
            open={decisionType !== null}
            onOpenChange={(open) => !open && !decideMutation.isPending && setDecisionType(null)}
          >
            <AlertDialogContent
              onOverlayClick={() => !decideMutation.isPending && setDecisionType(null)}
              className="max-w-[480px] gap-6 rounded-2xl border border-border/70 bg-white p-7 shadow-[0_24px_60px_-15px_rgba(15,23,42,0.18)]"
            >
              <AlertDialogHeader className="space-y-2 text-left">
                <div className="flex items-center gap-2.5">
                  <span
                    className={cn(
                      'h-2.5 w-2.5 shrink-0 rounded-full',
                      decisionType === 'APPROVE' ? 'bg-[#1E5B47]' : 'bg-rose-500',
                    )}
                  />
                  <AlertDialogTitle className="font-display text-lg font-semibold tracking-[-0.02em] text-foreground">
                    {decisionType === 'APPROVE'
                      ? 'Xác nhận duyệt hồ sơ ứng viên'
                      : 'Xác nhận loại hồ sơ ứng viên'}
                  </AlertDialogTitle>
                </div>
                <AlertDialogDescription className="text-[13.5px] leading-relaxed text-muted-foreground">
                  {decisionType === 'APPROVE'
                    ? `Bạn đang chuẩn bị duyệt hồ sơ của ứng viên "${candidate.fullName}" để mời vào vòng phỏng vấn.`
                    : `Bạn đang chuẩn bị loại hồ sơ của ứng viên "${candidate.fullName}". Ứng viên sẽ nhận được thông báo kết quả.`}
                </AlertDialogDescription>
              </AlertDialogHeader>

              <div className="space-y-5">
                {/* AI Mismatch Warning */}
                {hasMismatch && (
                  <div className="flex items-center gap-2 rounded-xl bg-amber-50/80 px-3.5 py-2.5 text-xs font-medium text-amber-800">
                    <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>Bạn đang chọn khác đề xuất của AI</span>
                  </div>
                )}

                {/* HR Note Textarea */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <label htmlFor="hr-note" className="text-[13px] font-medium text-foreground">
                      Ghi chú của HR{' '}
                      <span className="font-normal text-muted-foreground">(tùy chọn · nội bộ)</span>
                    </label>
                    <span className="text-[11px] tabular-nums text-muted-foreground/80">
                      {decisionNote.length}/{HR_NOTE_MAX_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="hr-note"
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="Nhập lý do hoặc ghi chú nội bộ..."
                    rows={2}
                    maxLength={HR_NOTE_MAX_LENGTH}
                    className="w-full resize-none rounded-xl border border-border/85 bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground transition-colors placeholder:text-muted-foreground/65 focus-visible:border-[#1E5B47] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5B47]/15"
                  />
                </div>

                {/* Candidate Message Textarea */}
                <div className="space-y-1.5">
                  <div className="flex items-baseline justify-between gap-2">
                    <label
                      htmlFor="candidate-message"
                      className="text-[13px] font-medium text-foreground"
                    >
                      Lời nhắn gửi ứng viên{' '}
                      <span className="font-normal text-muted-foreground">(tùy chọn)</span>
                    </label>
                    <span className="text-[11px] tabular-nums text-muted-foreground/80">
                      {candidateMessage.length}/{CANDIDATE_MESSAGE_MAX_LENGTH}
                    </span>
                  </div>
                  <textarea
                    id="candidate-message"
                    value={candidateMessage}
                    onChange={(e) => setCandidateMessage(e.target.value)}
                    placeholder={
                      decisionType === 'APPROVE'
                        ? 'VD: Chúc mừng bạn đã vượt qua vòng CV, hẹn gặp bạn ở vòng phỏng vấn...'
                        : 'VD: Cảm ơn bạn đã ứng tuyển, rất tiếc hồ sơ chưa phù hợp ở thời điểm này...'
                    }
                    rows={2}
                    maxLength={CANDIDATE_MESSAGE_MAX_LENGTH}
                    className="w-full resize-none rounded-xl border border-border/85 bg-white px-3.5 py-2.5 text-[13px] leading-relaxed text-foreground transition-colors placeholder:text-muted-foreground/65 focus-visible:border-[#1E5B47] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#1E5B47]/15"
                  />
                </div>

                <p className="flex items-center gap-2 text-xs text-muted-foreground">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-muted-foreground/75" />
                  <span>Quyết định không thể hoàn tác và hệ thống sẽ gửi email cho ứng viên.</span>
                </p>
              </div>

              <AlertDialogFooter className="mt-2 gap-3">
                <AlertDialogCancel
                  disabled={decideMutation.isPending}
                  className="inline-flex h-10 items-center justify-center rounded-xl border border-border/80 bg-white px-5 text-sm font-medium text-foreground transition-colors hover:bg-slate-50 disabled:pointer-events-none disabled:opacity-50"
                >
                  Hủy
                </AlertDialogCancel>
                <Button
                  variant={decisionType === 'APPROVE' ? 'default' : 'destructive'}
                  disabled={decideMutation.isPending}
                  onClick={handleConfirmDecision}
                  className="h-10 gap-1.5 rounded-xl px-5"
                >
                  {decideMutation.isPending && <Loader2 className="h-4 w-4 animate-spin" />}
                  {decisionType === 'APPROVE' ? 'Duyệt hồ sơ' : 'Loại hồ sơ'}
                </Button>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </TabsContent>

        <TabsContent value="interview">
          <HRInterviewPanel applicationId={id} jobId={job.id} applicationStatus={status} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
