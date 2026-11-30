import { getMyApplicationCvUrl } from '@/api/applications';
import { queryKeys } from '@/api/queryKeys';
import QueryError from '@/components/common/QueryError';
import { Button } from '@/components/ui/button';
import { buttonVariants } from '@/components/ui/button-variants';
import { Card } from '@/components/ui/card';
import { Progress } from '@/components/ui/progress';
import { useApplyJob } from '@/hooks/useApplyJob';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useMyApplications } from '@/hooks/useMyApplications';
import { toApiError } from '@/lib/apiError';
import { applicationFailure } from '@/lib/applicationErrors';
import { validateCv } from '@/lib/cvValidation';
import { formatFileSize } from '@/lib/format';
import { candidateLoginUrl } from '@/lib/loginRedirect';
import { cn } from '@/lib/utils';
import type { PublicJob as Job } from '@/types/jobs';
import { useQueryClient } from '@tanstack/react-query';
import {
  ArrowRight,
  CircleCheck,
  ExternalLink,
  FileText,
  FileUp,
  Loader2,
  Lock,
  X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { toast } from 'sonner';

export default function ApplyCard({ job }: { job: Job }) {
  const session = useCurrentUser();
  const user = session.user;
  const applications = useMyApplications(user?.role === 'CANDIDATE' ? user.id : undefined);
  const mutation = useApplyJob(user?.id ?? '', job.id);
  const client = useQueryClient();
  const location = useLocation();
  const input = useRef<HTMLInputElement>(null);
  const request = useRef<AbortController | null>(null);
  const mounted = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [percent, setPercent] = useState<number | undefined>();
  const [dragging, setDragging] = useState(false);
  const [duplicate, setDuplicate] = useState(false);
  const [closed, setClosed] = useState(false);
  const [needsCheck, setNeedsCheck] = useState(false);
  const [openingCv, setOpeningCv] = useState(false);

  useEffect(() => {
    mounted.current = true;
    return () => {
      mounted.current = false;
      request.current?.abort();
    };
  }, []);

  const submittedApp =
    mutation.data ?? applications.data?.find((app) => app.job.id === job.id) ?? null;
  const applied = duplicate || mutation.isSuccess || Boolean(submittedApp);
  const busy = mutation.isPending;

  const pick = (files: FileList | File[]) => {
    if (request.current || !files.length) return;
    if (files.length !== 1) {
      setFile(null);
      setError('Chỉ chọn một CV cho mỗi lần nộp.');
      return;
    }
    const selected = files[0];
    const problem = validateCv(selected);
    setFile(problem ? null : selected);
    setError(problem);
  };

  const submit = async () => {
    if (
      request.current ||
      applied ||
      closed ||
      job.status !== 'OPEN' ||
      user?.role !== 'CANDIDATE' ||
      applications.isPending ||
      applications.isError ||
      applications.isFetching ||
      needsCheck
    )
      return;
    const problem = file ? validateCv(file) : 'Vui lòng chọn CV PDF trước khi nộp.';
    if (problem || !file) {
      setError(problem);
      return;
    }
    const controller = new AbortController();
    request.current = controller;
    setError(null);
    setPercent(undefined);
    try {
      await mutation.mutateAsync({
        file,
        signal: controller.signal,
        onUploadProgress: (progress) => {
          if (mounted.current) setPercent(progress.percent);
        },
      });
      if (mounted.current) {
        setFile(null);
        toast.success('Nộp CV thành công.');
      }
    } catch (cause) {
      if (!mounted.current) return;
      const failure = applicationFailure(cause);
      setError(failure.message);
      setDuplicate(failure.duplicate);
      setClosed(failure.closed);
      setNeedsCheck(failure.uncertain);
      if (failure.duplicate)
        void client.invalidateQueries({ queryKey: queryKeys.applications.mine(user.id) });
      if (failure.closed) {
        client.setQueryData<Job>(queryKeys.jobs.detail(job.id), (current) =>
          current ? { ...current, status: 'CLOSED' } : undefined,
        );
        void client.invalidateQueries({ queryKey: queryKeys.jobs.public() });
      }
    } finally {
      request.current = null;
    }
  };

  const recheck = async () => {
    const result = await applications.refetch();
    if (!mounted.current) return;
    if (result.isError) {
      setError('Không kiểm tra được hồ sơ. Hãy thử lại khi kết nối ổn định.');
      return;
    }
    setNeedsCheck(false);
    setError(
      result.data?.some((app) => app.job.id === job.id)
        ? null
        : 'Chưa ghi nhận hồ sơ cho vị trí này. Bạn có thể thử nộp lại.',
    );
  };

  const handleOpenSubmittedCv = async () => {
    if (!submittedApp || openingCv) return;
    try {
      setOpeningCv(true);
      const res = await getMyApplicationCvUrl(submittedApp.id);
      if (res?.url) {
        window.open(res.url, '_blank', 'noopener,noreferrer');
      } else {
        toast.error('Không tìm thấy liên kết xem CV');
      }
    } catch (cause) {
      toast.error(toApiError(cause).message || 'Không thể mở CV đã nộp');
    } finally {
      if (mounted.current) setOpeningCv(false);
    }
  };

  let content;
  if (applied) {
    content = (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-emerald-200/80 bg-emerald-50/60 p-4">
          <CircleCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-700" />
          <div className="min-w-0 space-y-0.5">
            <p className="font-display text-sm font-semibold text-foreground">
              Bạn đã nộp hồ sơ cho vị trí này
            </p>
            <p className="text-xs leading-relaxed text-muted-foreground">
              Hệ thống đang tiếp nhận và xử lý hồ sơ. Bạn có thể theo dõi tiến độ trong mục Hồ sơ
              của tôi.
            </p>
          </div>
        </div>

        {submittedApp && (
          <div className="flex items-center justify-between gap-3 rounded-xl border border-border bg-secondary/35 p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-border bg-white text-rose-600">
                <FileText className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">
                  {submittedApp.cvFileName}
                </p>
                <p className="text-[11px] tabular-nums text-muted-foreground">
                  {formatFileSize(submittedApp.cvSizeBytes)}
                </p>
              </div>
            </div>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={openingCv}
              onClick={() => void handleOpenSubmittedCv()}
              className="h-8 shrink-0 gap-1.5 bg-white text-xs"
            >
              {openingCv ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  Đang mở…
                </>
              ) : (
                <>
                  <ExternalLink className="h-3.5 w-3.5" />
                  Xem CV đã nộp
                </>
              )}
            </Button>
          </div>
        )}

        <div className="flex flex-col gap-2 pt-1">
          <Button disabled variant="secondary" className="w-full">
            Đã nộp
          </Button>
          <Link
            to="/candidate/applications"
            className={buttonVariants({
              variant: 'outline',
              className: 'w-full justify-center gap-1.5 bg-white',
            })}
          >
            Xem hồ sơ của tôi
            <ArrowRight className="h-4 w-4" />
          </Link>
        </div>
      </div>
    );
  } else if (closed || job.status === 'CLOSED') {
    content = (
      <div className="rounded-xl border border-border bg-secondary/35 p-4 text-sm text-muted-foreground">
        <p role="status">Vị trí này đã ngừng nhận hồ sơ.</p>
      </div>
    );
  } else if (session.isLoading) {
    content = (
      <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <p role="status">Đang kiểm tra phiên đăng nhập…</p>
      </div>
    );
  } else if (session.error) {
    content = (
      <QueryError message="Không xác minh được tài khoản." retry={() => void session.retry()} />
    );
  } else if (!user) {
    content = (
      <div className="space-y-4">
        <div className="flex items-start gap-3 rounded-xl border border-border bg-secondary/35 p-4">
          <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-white text-foreground ring-1 ring-border">
            <Lock className="h-4 w-4" />
          </span>
          <p className="text-xs leading-relaxed text-muted-foreground">
            Đăng nhập bằng tài khoản ứng viên để nộp CV và theo dõi kết quả sàng lọc cho vị trí này.
          </p>
        </div>
        <Link
          className={buttonVariants({ className: 'w-full justify-center gap-1.5' })}
          to={candidateLoginUrl(location.pathname + location.search)}
        >
          Đăng nhập để nộp CV
          <ArrowRight className="h-4 w-4" />
        </Link>
      </div>
    );
  } else if (user.role !== 'CANDIDATE') {
    content = (
      <div className="rounded-xl border border-border bg-secondary/35 p-4 text-sm text-muted-foreground">
        <p role="status">Chức năng nộp CV dành cho tài khoản ứng viên.</p>
      </div>
    );
  } else if (applications.isPending) {
    content = (
      <div className="flex items-center gap-2 py-2 text-sm text-muted-foreground">
        <Loader2 className="h-4 w-4 animate-spin" />
        <p role="status">Đang kiểm tra hồ sơ đã nộp…</p>
      </div>
    );
  } else if (applications.isError && !needsCheck) {
    content = (
      <QueryError
        message="Chưa kiểm tra được hồ sơ đã nộp. Vui lòng thử lại trước khi nộp CV."
        retry={() => void applications.refetch()}
      />
    );
  } else {
    content = (
      <div className="space-y-4">
        <input
          ref={input}
          aria-label="Chọn CV PDF"
          type="file"
          accept=".pdf,application/pdf"
          className="sr-only"
          disabled={busy}
          onChange={(event) => {
            if (event.target.files) pick(event.target.files);
            event.target.value = '';
          }}
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => input.current?.click()}
          onDragOver={(event) => {
            event.preventDefault();
            if (!busy) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(event) => {
            event.preventDefault();
            setDragging(false);
            pick(event.dataTransfer.files);
          }}
          className={cn(
            'flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-6 text-center transition-colors disabled:opacity-50',
            dragging
              ? 'border-foreground bg-secondary/60'
              : 'border-border bg-secondary/25 hover:border-foreground/40 hover:bg-secondary/45',
          )}
        >
          <span className="flex h-10 w-10 items-center justify-center rounded-full bg-white text-foreground shadow-sm ring-1 ring-border">
            <FileUp className="h-5 w-5" />
          </span>
          <span className="font-display text-sm font-semibold text-foreground">
            Kéo thả CV hoặc chọn tệp
          </span>
          <span className="text-xs text-muted-foreground">Một file PDF, tối đa 5MB</span>
        </button>

        {file && (
          <div className="flex items-center justify-between gap-2.5 rounded-xl border border-border bg-secondary/35 p-3">
            <div className="flex min-w-0 items-center gap-2.5">
              <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg border border-border bg-white text-rose-600">
                <FileText className="h-4 w-4" />
              </span>
              <div className="min-w-0">
                <p className="truncate text-xs font-medium text-foreground">{file.name}</p>
                <p className="text-[11px] tabular-nums text-muted-foreground">
                  {formatFileSize(file.size)}
                </p>
              </div>
            </div>
            <Button
              variant="ghost"
              size="sm"
              aria-label="Xóa tệp"
              disabled={busy}
              onClick={() => {
                setFile(null);
                setError(null);
              }}
              className="h-7 w-7 p-0 text-muted-foreground hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </Button>
          </div>
        )}

        {error && (
          <p
            role="alert"
            className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs leading-relaxed text-red-800"
          >
            {error}
          </p>
        )}

        {busy && (
          <div
            className="space-y-2 rounded-xl border border-border bg-secondary/30 p-3"
            aria-live="polite"
          >
            <p className="text-xs font-medium text-foreground">
              {percent === 100
                ? 'Đang kiểm tra CV…'
                : percent === undefined
                  ? 'Đang tải CV…'
                  : `Đang tải CV: ${percent}%`}
            </p>
            <Progress value={percent} label="Tiến trình tải CV" />
            <Button
              variant="outline"
              size="sm"
              className="h-8 bg-white text-xs"
              onClick={() => request.current?.abort()}
            >
              Hủy tải lên
            </Button>
          </div>
        )}

        {needsCheck && (
          <Button
            variant="outline"
            className="w-full bg-white"
            disabled={applications.isFetching}
            onClick={() => void recheck()}
          >
            {applications.isFetching ? 'Đang kiểm tra…' : 'Kiểm tra trạng thái hồ sơ'}
          </Button>
        )}

        <Button
          className="h-10 w-full"
          disabled={busy || needsCheck || applications.isFetching}
          onClick={() => void submit()}
        >
          {busy ? (
            <>
              <Loader2 className="animate-spin" />
              Đang xử lý hồ sơ…
            </>
          ) : (
            'Nộp CV'
          )}
        </Button>

        <p className="text-center text-[11px] leading-relaxed text-muted-foreground">
          Chỉ thông báo thành công sau khi máy chủ xác nhận tiếp nhận hồ sơ.
        </p>
      </div>
    );
  }

  return (
    <Card className="p-6">
      <div className="mb-5 border-b border-border pb-3.5">
        <h2 className="text-card-title text-foreground">Ứng tuyển vị trí này</h2>
        {!applied && job.status === 'OPEN' && (
          <p className="mt-1 text-xs text-muted-foreground">
            Tải lên CV PDF để nộp trực tiếp vào vị trí này.
          </p>
        )}
      </div>
      {content}
    </Card>
  );
}
