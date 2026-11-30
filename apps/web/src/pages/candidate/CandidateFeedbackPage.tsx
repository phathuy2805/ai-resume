import { useState } from 'react';
import {
  ArrowLeft,
  CheckCircle,
  Clock3,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Play,
  Sparkles,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card } from '@/components/ui/card';
import { useCandidateFeedback } from '@/hooks/useInterviewEvaluation';
import type { CandidateFeedback } from '@/types/interviewEvaluation';

function FeedbackList({
  title,
  items,
  icon,
}: {
  title: string;
  items: string[];
  icon: 'strength' | 'improve' | 'suggest';
}) {
  const Icon =
    icon === 'strength' ? CheckCircle : icon === 'improve' ? MessageSquareText : Lightbulb;
  return (
    <Card className="p-5 sm:p-6">
      <h2 className="flex items-center gap-2 font-semibold text-foreground">
        <Icon className="h-4 w-4 text-primary" />
        {title}
      </h2>
      {items.length > 0 ? (
        <ul className="mt-4 list-disc space-y-2 pl-5 text-sm leading-relaxed text-slate-700">
          {items.map((item, index) => (
            <li key={`${title}-${index}`}>{item}</li>
          ))}
        </ul>
      ) : (
        <p className="mt-3 text-sm text-muted-foreground">Chưa có nội dung cho mục này.</p>
      )}
    </Card>
  );
}

function getOutcomeHeader(feedback: CandidateFeedback): {
  title: string;
  description: string | null;
  cardClass: string;
  iconTone: string;
  isPositive: boolean;
} {
  if (feedback.stage === 'CV' && feedback.result === 'APPROVED') {
    return {
      title: 'Hồ sơ đạt vòng xét duyệt CV',
      description:
        'Chúc mừng bạn đã vượt qua vòng xét duyệt hồ sơ và được mời tham gia vòng phỏng vấn AI.',
      cardClass: 'border-emerald-200 bg-emerald-50/70',
      iconTone: 'text-emerald-700',
      isPositive: true,
    };
  }
  if (feedback.stage === 'CV') {
    return {
      title: 'Hồ sơ chưa phù hợp với vị trí này',
      description:
        'Cảm ơn bạn đã dành thời gian ứng tuyển. Dưới đây là những nhận xét chi tiết giúp bạn hoàn thiện hồ sơ hơn cho các cơ hội tiếp theo.',
      cardClass: 'border-amber-200 bg-amber-50/60',
      iconTone: 'text-amber-700',
      isPositive: false,
    };
  }
  if (feedback.result === 'PASSED') {
    return {
      title: 'Đạt vòng phỏng vấn sơ bộ',
      description:
        'Bạn đã đạt vòng phỏng vấn sơ bộ. Nhà tuyển dụng sẽ liên hệ với bạn về bước tiếp theo.',
      cardClass: 'border-emerald-200 bg-emerald-50/70',
      iconTone: 'text-emerald-700',
      isPositive: true,
    };
  }
  return {
    title: 'Chưa đạt vòng phỏng vấn sơ bộ',
    description:
      'Cảm ơn bạn đã dành thời gian tham gia phỏng vấn. Kết quả lần này chưa như mong đợi, chúc bạn sớm tìm được cơ hội phù hợp.',
    cardClass: 'border-slate-200 bg-slate-50/80',
    iconTone: 'text-slate-700',
    isPositive: false,
  };
}

export default function CandidateFeedbackPage() {
  const { id = '' } = useParams<{ id: string }>();
  const [renderedAt] = useState(() => Date.now());
  const query = useCandidateFeedback(id);
  const feedback = query.data;

  const isCvApproved = feedback?.stage === 'CV' && feedback?.result === 'APPROVED';
  const isInviteExpired =
    feedback?.interviewExpiresAt != null && Date.parse(feedback.interviewExpiresAt) <= renderedAt;
  const canStartInterview = Boolean(isCvApproved && feedback?.interviewId && !isInviteExpired);

  return (
    <div className="mx-auto flex w-full max-w-[800px] flex-col gap-5 py-4 sm:py-6">
      <Link
        to="/candidate/applications"
        className="inline-flex items-center gap-1.5 text-sm font-medium text-slate-600 hover:text-foreground"
      >
        <ArrowLeft className="h-4 w-4" />
        Quay lại hồ sơ của tôi
      </Link>

      {query.isPending ? (
        <Card
          className="flex items-center justify-center gap-3 p-10 text-sm text-muted-foreground"
          role="status"
        >
          <Loader2 className="h-5 w-5 animate-spin text-primary" />
          Đang tải phản hồi…
        </Card>
      ) : query.isError || !feedback ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center">
          <p className="font-medium">Không thể tải phản hồi lúc này</p>
          <p className="text-sm text-muted-foreground">Vui lòng thử lại sau.</p>
          <Button variant="outline" onClick={() => void query.refetch()}>
            Thử lại
          </Button>
        </Card>
      ) : !feedback.stage || !feedback.result ? (
        <Card className="flex flex-col items-center gap-3 p-8 text-center sm:p-10">
          <Clock3 className="h-8 w-8 text-blue-600" />
          <h1 className="text-xl font-semibold text-foreground">Đang chờ kết quả</h1>
          <p className="max-w-md text-sm leading-relaxed text-muted-foreground">
            Nhà tuyển dụng chưa đưa ra quyết định cuối cùng. Bạn sẽ thấy phản hồi tại đây khi có kết
            quả.
          </p>
        </Card>
      ) : (
        (() => {
          const header = getOutcomeHeader(feedback);
          const labels = isCvApproved
            ? {
                strengths: 'Điểm nổi bật trong hồ sơ',
                improvements: 'Nội dung nên chuẩn bị thêm cho vòng phỏng vấn',
                suggestions: 'Gợi ý chuẩn bị trước khi phỏng vấn',
              }
            : feedback.stage === 'CV'
              ? {
                  strengths: 'Điểm mạnh',
                  improvements: 'Kỹ năng cần bổ sung',
                  suggestions: 'Gợi ý cải thiện',
                }
              : {
                  strengths: 'Điểm mạnh',
                  improvements: 'Điểm cần cải thiện',
                  suggestions: 'Gợi ý luyện tập',
                };

          return (
            <>
              <Card className={`space-y-4 p-5 sm:p-6 ${header.cardClass}`}>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                  <div className="space-y-2">
                    <div className="flex items-center gap-2">
                      {header.isPositive ? (
                        <CheckCircle className={`h-5 w-5 shrink-0 ${header.iconTone}`} />
                      ) : (
                        <MessageSquareText className={`h-5 w-5 shrink-0 ${header.iconTone}`} />
                      )}
                      <h1 className="text-base font-semibold text-foreground sm:text-lg">
                        {header.title}
                      </h1>
                    </div>
                    {header.description && (
                      <p className="text-sm leading-relaxed text-slate-700">{header.description}</p>
                    )}
                  </div>

                  {canStartInterview && feedback.interviewId && (
                    <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                      <Link
                        to={`/candidate/interviews/${feedback.interviewId}`}
                        className={buttonVariants({ size: 'sm', className: 'h-9 gap-1.5' })}
                      >
                        <Play className="h-4 w-4 fill-current" />
                        Vào phỏng vấn
                      </Link>
                      {feedback.interviewExpiresAt && (
                        <span className="text-[11px] text-muted-foreground">
                          Hạn tham gia:{' '}
                          {new Date(feedback.interviewExpiresAt).toLocaleString('vi-VN', {
                            dateStyle: 'short',
                            timeStyle: 'short',
                          })}
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </Card>

              {feedback.candidateMessage && (
                <Card className="border-emerald-200/80 bg-emerald-50/40 p-5 sm:p-6">
                  <h2 className="flex items-center gap-2 font-semibold text-foreground">
                    <MessageSquareText className="h-4 w-4 text-primary" />
                    Lời nhắn của nhà tuyển dụng
                  </h2>
                  <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-700">
                    {feedback.candidateMessage}
                  </p>
                </Card>
              )}

              {feedback.feedback == null ? (
                <Card
                  className="flex items-center gap-3 p-5 text-sm text-muted-foreground"
                  role="status"
                >
                  <Loader2 className="h-4 w-4 animate-spin text-primary" />
                  Đang chuẩn bị phản hồi…
                </Card>
              ) : (
                <div className="space-y-4">
                  <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
                    <Sparkles className="h-4 w-4 text-primary" />
                    {isCvApproved ? 'Gợi ý chuẩn bị dành cho bạn' : 'Phản hồi dành cho bạn'}
                  </div>
                  <FeedbackList
                    title={labels.strengths}
                    items={feedback.feedback.strengths}
                    icon="strength"
                  />
                  <FeedbackList
                    title={labels.improvements}
                    items={feedback.feedback.improvements}
                    icon="improve"
                  />
                  <FeedbackList
                    title={labels.suggestions}
                    items={feedback.feedback.suggestions}
                    icon="suggest"
                  />
                </div>
              )}
            </>
          );
        })()
      )}
    </div>
  );
}
