import {
  ArrowLeft,
  CheckCircle,
  Clock3,
  Lightbulb,
  Loader2,
  MessageSquareText,
  Sparkles,
} from 'lucide-react';
import { Link, useParams } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useCandidateFeedback } from '@/hooks/useInterviewEvaluation';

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

export default function CandidateFeedbackPage() {
  const { id = '' } = useParams<{ id: string }>();
  const query = useCandidateFeedback(id);
  const feedback = query.data;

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
        <>
          <Card
            className={`space-y-3 p-5 sm:p-6 ${feedback.stage === 'CV' ? 'border-amber-200 bg-amber-50/60' : feedback.result === 'PASSED' ? 'border-green-200 bg-green-50/60' : 'border-blue-200 bg-blue-50/60'}`}
          >
            <div className="flex items-center gap-2">
              {feedback.stage === 'CV' ? (
                <MessageSquareText className="h-5 w-5 text-amber-700" />
              ) : (
                <CheckCircle
                  className={`h-5 w-5 ${feedback.result === 'PASSED' ? 'text-green-700' : 'text-blue-700'}`}
                />
              )}
              <span className="text-sm font-semibold">
                {feedback.stage === 'CV'
                  ? 'Hồ sơ chưa phù hợp với vị trí này'
                  : feedback.result === 'PASSED'
                    ? 'Đạt vòng phỏng vấn sơ bộ'
                    : 'Chưa đạt vòng phỏng vấn sơ bộ'}
              </span>
            </div>
            {feedback.stage === 'INTERVIEW' && (
              <p className="text-sm leading-relaxed text-slate-700">
                {feedback.result === 'PASSED'
                  ? 'Bạn đã đạt vòng phỏng vấn sơ bộ. Nhà tuyển dụng sẽ liên hệ với bạn về bước tiếp theo.'
                  : 'Cảm ơn bạn đã dành thời gian tham gia phỏng vấn. Kết quả lần này chưa như mong đợi, chúc bạn sớm tìm được cơ hội phù hợp.'}
              </p>
            )}
          </Card>

          {feedback.candidateMessage && (
            <Card className="border-indigo-200 bg-indigo-50/60 p-5 sm:p-6">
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
                Phản hồi dành cho bạn
              </div>
              <FeedbackList title="Điểm mạnh" items={feedback.feedback.strengths} icon="strength" />
              <FeedbackList
                title="Kỹ năng cần bổ sung / Điểm cần cải thiện"
                items={feedback.feedback.improvements}
                icon="improve"
              />
              <FeedbackList
                title="Gợi ý cải thiện / luyện tập"
                items={feedback.feedback.suggestions}
                icon="suggest"
              />
            </div>
          )}
        </>
      )}
    </div>
  );
}
