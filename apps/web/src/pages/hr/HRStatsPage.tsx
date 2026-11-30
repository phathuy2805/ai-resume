import EmptyState from '@/components/common/EmptyState';
import InfoPopover from '@/components/common/InfoPopover';
import PageHeader from '@/components/common/PageHeader';
import QueryError from '@/components/common/QueryError';
import { JobStatusBadge } from '@/components/common/StatusBadges';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Skeleton } from '@/components/ui/skeleton';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table';
import { useJobStats, useJobsOverviewStats } from '@/hooks/useJobStats';
import { useMyJobs } from '@/hooks/useJobs';
import { AI_RECOMMENDATION, HR_STATUS, type AiRecommendation } from '@/lib/applicationStatus';
import { getErrorMessage } from '@/lib/errorUtils';
import { cn } from '@/lib/utils';
import type {
  ApplicationStatus,
  JobOverviewStatsItem,
  JobStats,
  JobsOverviewStats,
} from '@/types/applications';
import type { Job } from '@/types/jobs';
import {
  ArrowLeft,
  Briefcase,
  FileText,
  FolderOpen,
  Hourglass,
  Inbox,
  Sparkles,
  TrendingUp,
  type LucideIcon,
} from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  PolarAngleAxis,
  PolarGrid,
  PolarRadiusAxis,
  Radar,
  RadarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

const STATUS_COLOR: Record<ApplicationStatus, string> = {
  SUBMITTED: '#94a3b8',
  SCREENING: '#fbbf24',
  SCREENING_FAILED: '#fda4af',
  SCREENED: '#60a5fa',
  SHORTLISTED: '#34d399',
  REJECTED: '#fb7185',
  INTERVIEW_INVITED: '#6ee7b7',
  INTERVIEWING: '#2E7D63',
  EVALUATED: '#fcd34d',
  PASSED: '#10b981',
  FAILED: '#f43f5e',
};

const RECOMMENDATION_ORDER: AiRecommendation[] = ['PASS', 'CONSIDER', 'REJECT'];
const recommendationColor: Record<AiRecommendation, { bar: string; text: string; hex: string }> = {
  PASS: { bar: 'bg-emerald-400', text: 'text-emerald-700', hex: '#34d399' },
  CONSIDER: { bar: 'bg-amber-400', text: 'text-amber-700', hex: '#fbbf24' },
  REJECT: { bar: 'bg-rose-400', text: 'text-rose-700', hex: '#fb7185' },
};

const AXIS_TICK = { fill: 'hsl(var(--muted-foreground))', fontSize: 12 };
const GRID_STROKE = 'hsl(var(--border))';

/** Percentage rounded to one decimal; 0 when there is nothing to divide by. */
const percent = (part: number, total: number) =>
  total > 0 ? Math.round((part / total) * 1000) / 10 : 0;
const formatRate = (rate: number | null) => (rate === null ? '—' : `${Math.round(rate * 100)}%`);

/**
 * Trang /hr/stats — Tổng quan tuyển dụng toàn hệ thống.
 * Click vào một vị trí tuyển dụng sẽ điều hướng sang /hr/stats/:jobId.
 */
export default function HRStatsPage() {
  const [searchParams] = useSearchParams();
  const requested = searchParams.get('jobId');
  const jobsQuery = useMyJobs({ limit: 100 });
  const jobs = jobsQuery.data?.data ?? [];

  if (requested) {
    return <Navigate to={`/hr/stats/${encodeURIComponent(requested)}`} replace />;
  }

  if (jobsQuery.isLoading) {
    return (
      <div className="flex flex-col gap-8">
        <Skeleton className="h-10 w-72" />
        <OverviewSkeleton />
      </div>
    );
  }
  if (jobsQuery.isError) {
    return (
      <QueryError message={getErrorMessage(jobsQuery.error)} retry={() => jobsQuery.refetch()} />
    );
  }
  if (jobs.length === 0) {
    return (
      <EmptyState
        icon={FolderOpen}
        title="Chưa có tin tuyển dụng nào"
        description="Hãy tạo tin tuyển dụng để xem thống kê hồ sơ."
      />
    );
  }

  return <HRStatsOverview />;
}

function HRStatsOverview() {
  const navigate = useNavigate();
  const overviewQuery = useJobsOverviewStats();
  const overview = overviewQuery.data;

  const openJobDetailStats = (jobId: string) => {
    navigate(`/hr/stats/${encodeURIComponent(jobId)}`);
  };

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="Thống kê tuyển dụng"
        description="Tổng quan hiệu quả tuyển dụng trên toàn bộ tin tuyển dụng. Nhấp vào một vị trí để xem phân tích chi tiết."
      />

      {overviewQuery.isLoading ? (
        <OverviewSkeleton />
      ) : overviewQuery.isError ? (
        <QueryError
          message={getErrorMessage(overviewQuery.error)}
          retry={() => overviewQuery.refetch()}
        />
      ) : overview ? (
        <>
          <OverviewKpiCards overview={overview} />

          {overview.overall.totalApplications === 0 ? (
            <EmptyState
              icon={Inbox}
              title="Chưa có hồ sơ ứng tuyển nào"
              description="Biểu đồ tổng quan sẽ hiển thị ngay khi có ứng viên nộp CV vào các tin tuyển dụng."
            />
          ) : (
            <>
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
                <div className="lg:col-span-7">
                  <RecruitmentFunnelChart stats={overview.overall} />
                </div>
                <div className="lg:col-span-5">
                  <RecommendationDonutCard
                    stats={overview.overall}
                    title="Tỷ lệ đánh giá CV của AI"
                    subtitle="Phân bổ mức gợi ý của AI trên toàn hệ thống"
                    testIdPrefix="overview-recommendation"
                  />
                </div>
              </div>

              <OverallScoreChart stats={overview.overall} />
            </>
          )}

          <JobsBreakdownTable items={overview.byJob} onSelectJob={openJobDetailStats} />
        </>
      ) : null}
    </div>
  );
}

/**
 * Trang /hr/stats/:jobId — Thống kê chi tiết của riêng một tin tuyển dụng.
 */
export function HRJobStatsDetailPage() {
  const { jobId = '' } = useParams<{ jobId: string }>();
  const navigate = useNavigate();
  const jobsQuery = useMyJobs({ limit: 100 });
  const jobs = jobsQuery.data?.data ?? [];

  if (jobsQuery.isLoading) {
    return (
      <div className="flex flex-col gap-8">
        <Skeleton className="h-10 w-72" />
        <StatsSkeleton />
      </div>
    );
  }
  if (jobsQuery.isError) {
    return (
      <QueryError message={getErrorMessage(jobsQuery.error)} retry={() => jobsQuery.refetch()} />
    );
  }
  if (jobs.length === 0) {
    return (
      <EmptyState
        icon={FolderOpen}
        title="Chưa có tin tuyển dụng nào"
        description="Hãy tạo tin tuyển dụng để xem thống kê hồ sơ."
      />
    );
  }

  const job =
    jobs.find((item) => item.id === jobId) ??
    jobs.find((item) => item.status === 'OPEN') ??
    jobs[0];

  if (job.id !== jobId) {
    return <Navigate to={`/hr/stats/${encodeURIComponent(job.id)}`} replace />;
  }

  return (
    <HRJobStatsDetailContent
      job={job}
      jobs={jobs}
      onSwitchJob={(nextId) => navigate(`/hr/stats/${encodeURIComponent(nextId)}`)}
    />
  );
}

function HRJobStatsDetailContent({
  job,
  jobs,
  onSwitchJob,
}: {
  job: Job;
  jobs: Job[];
  onSwitchJob: (jobId: string) => void;
}) {
  const statsQuery = useJobStats(job.id);
  const stats = statsQuery.data;

  return (
    <div className="flex flex-col gap-8">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Button variant="ghost" size="sm" asChild className="gap-1.5 text-xs text-muted-foreground">
          <Link to="/hr/stats">
            <ArrowLeft className="h-4 w-4" />
            Quay lại tổng quan thống kê
          </Link>
        </Button>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" asChild>
            <Link to={`/hr/jobs/${job.id}`}>Xem tin tuyển dụng</Link>
          </Button>
          <Button variant="default" size="sm" asChild>
            <Link to={`/hr/jobs/${job.id}/candidates`}>Danh sách ứng viên</Link>
          </Button>
        </div>
      </div>

      <PageHeader
        title={job.title}
        description="Thống kê chi tiết hồ sơ ứng tuyển cho tin tuyển dụng này"
        actions={
          <div className="flex flex-col items-start gap-1.5 sm:items-end">
            <Select value={job.id} onValueChange={onSwitchJob}>
              <SelectTrigger className="w-full sm:w-80" aria-label="Chọn tin tuyển dụng">
                <SelectValue placeholder="Chọn tin tuyển dụng" />
              </SelectTrigger>
              <SelectContent>
                {jobs.map((item) => (
                  <SelectItem key={item.id} value={item.id}>
                    {item.title}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <JobStatusBadge status={job.status} />
              <span className="inline-flex items-center gap-1">
                Ngưỡng đạt: <strong className="text-foreground">{job.cvPassThreshold} điểm</strong>
                <InfoPopover label="Giải thích ngưỡng đạt CV" title="Ngưỡng điểm đạt CV">
                  Điểm tối thiểu (thang 0–100) để AI đề xuất mức <strong>Nên chọn</strong>. HR vẫn
                  có thể duyệt các hồ sơ dưới ngưỡng nếu thấy phù hợp.
                </InfoPopover>
              </span>
            </div>
          </div>
        }
      />

      {statsQuery.isLoading ? (
        <StatsSkeleton />
      ) : !stats ? (
        <QueryError
          message={getErrorMessage(statsQuery.error)}
          retry={() => statsQuery.refetch()}
        />
      ) : stats.totalApplications === 0 ? (
        <EmptyState
          icon={Inbox}
          title="Job này chưa có hồ sơ nào"
          description="Số liệu sẽ xuất hiện khi có ứng viên nộp CV."
        />
      ) : (
        <div
          aria-label="Thống kê chi tiết theo tin tuyển dụng"
          className={cn(
            'flex flex-col gap-6 transition-opacity',
            statsQuery.isPlaceholderData && 'opacity-60',
          )}
        >
          <SummaryCards stats={stats} />
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
            <StatusChart stats={stats} />
            <ScoreChart stats={stats} threshold={job.cvPassThreshold} />
          </div>
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div className="lg:col-span-5">
              <JobHealthRadarChart stats={stats} />
            </div>
            <div className="lg:col-span-7">
              <RecommendationDonutCard stats={stats} />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

type TreeBranchTone = 'emerald' | 'slate' | 'rose' | 'amber';

const TREE_BRANCH_TONE: Record<TreeBranchTone, { box: string; label: string; dot: string }> = {
  emerald: {
    box: 'border-emerald-200/80 bg-[#F4F8F6]',
    label: 'text-[#1E5B47]',
    dot: 'bg-emerald-600',
  },
  slate: {
    box: 'border-slate-200 bg-slate-50/80',
    label: 'text-slate-600',
    dot: 'bg-slate-400',
  },
  rose: {
    box: 'border-rose-200/80 bg-rose-50/70',
    label: 'text-rose-700',
    dot: 'bg-rose-500',
  },
  amber: {
    box: 'border-amber-200/80 bg-amber-50/70',
    label: 'text-amber-800',
    dot: 'bg-amber-500',
  },
};

interface TreeBranchItem {
  label: string;
  value: string | number;
  sub?: string;
  tone: TreeBranchTone;
}

function TreeStatCard({
  label,
  titleNode,
  value,
  icon: Icon,
  iconClassName,
  hint = 'Di chuột xem chi tiết',
  branches,
}: {
  label: string;
  titleNode?: ReactNode;
  value: string | number;
  icon: LucideIcon;
  iconClassName?: string;
  hint?: string;
  branches: [TreeBranchItem, TreeBranchItem];
}) {
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<{ top: number; left: number; width: number }>({
    top: 0,
    left: 0,
    width: 280,
  });
  const cardRef = useRef<HTMLDivElement>(null);
  const closeTimerRef = useRef<number | null>(null);

  const updatePos = useCallback(() => {
    const el = cardRef.current;
    if (!el || typeof window === 'undefined') return;
    const rect = el.getBoundingClientRect();
    const width = Math.max(280, Math.min(340, rect.width));
    const left = Math.max(
      12,
      Math.min(window.innerWidth - width - 12, rect.left + rect.width / 2 - width / 2),
    );
    setCoords({ top: rect.bottom, left, width });
  }, []);

  const clearTimer = () => {
    if (closeTimerRef.current !== null) {
      window.clearTimeout(closeTimerRef.current);
      closeTimerRef.current = null;
    }
  };

  const handleEnter = () => {
    clearTimer();
    updatePos();
    setOpen(true);
  };

  const handleLeave = () => {
    clearTimer();
    closeTimerRef.current = window.setTimeout(() => setOpen(false), 120);
  };

  useEffect(() => {
    if (!open) return;
    updatePos();
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);
    return () => {
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('resize', updatePos);
    };
  }, [open, updatePos]);

  useEffect(() => () => clearTimer(), []);

  return (
    <div
      ref={cardRef}
      tabIndex={0}
      onMouseEnter={handleEnter}
      onMouseLeave={handleLeave}
      onFocus={handleEnter}
      onBlur={handleLeave}
      className="outline-none"
    >
      <Card
        className={cn(
          'cursor-default p-5 transition-all duration-200',
          open && 'border-[#1E5B47]/60 ring-2 ring-[#1E5B47]/15 shadow-sm',
        )}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="text-muted-foreground">{titleNode ?? label}</span>
          <Icon className={cn('h-[18px] w-[18px] text-muted-foreground', iconClassName)} />
        </div>
        <div className="mt-2 flex items-baseline justify-between gap-2">
          <span className="text-page-title text-foreground">{value}</span>
          <span className="text-[11px] text-muted-foreground">{hint}</span>
        </div>
      </Card>

      {open &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            aria-label={`Chi tiết ${label}`}
            onMouseEnter={handleEnter}
            onMouseLeave={handleLeave}
            style={{ top: `${coords.top}px`, left: `${coords.left}px`, width: `${coords.width}px` }}
            className="fixed z-[100] pt-0.5"
          >
            {/* Dây nối nhánh cây từ thẻ tổng quan xuống 2 ô con */}
            <div className="relative mx-auto h-6 w-full" aria-hidden="true">
              <div className="absolute left-1/2 top-0 h-3 w-[1.5px] -translate-x-1/2 bg-[#1E5B47]/60" />
              <div className="absolute left-1/4 right-1/4 top-3 h-[1.5px] bg-[#1E5B47]/60" />
              <div className="absolute left-1/4 top-3 h-3 w-[1.5px] -translate-x-1/2 bg-[#1E5B47]/60" />
              <div className="absolute right-1/4 top-3 h-3 w-[1.5px] translate-x-1/2 bg-[#1E5B47]/60" />
            </div>

            <div className="grid grid-cols-2 gap-3 rounded-2xl border border-border/90 bg-white p-3 shadow-xl shadow-slate-900/15 ring-1 ring-black/5">
              {branches.map((branch) => {
                const t = TREE_BRANCH_TONE[branch.tone];
                return (
                  <div key={branch.label} className={cn('rounded-xl border px-3 py-2.5', t.box)}>
                    <div
                      className={cn('flex items-center gap-1.5 text-[11px] font-medium', t.label)}
                    >
                      <span className={cn('h-2 w-2 shrink-0 rounded-full', t.dot)} />
                      <span>{branch.label}</span>
                    </div>
                    <div className="mt-1 font-display text-lg font-semibold tabular-nums text-foreground">
                      {branch.value}
                    </div>
                    {branch.sub && (
                      <div className="mt-0.5 text-[10.5px] text-muted-foreground">{branch.sub}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}

function OverviewKpiCards({ overview }: { overview: JobsOverviewStats }) {
  const { overall } = overview;
  const { byStatus } = overall;
  const total = overall.totalApplications;
  const totalPassed = byStatus.PASSED;
  const totalFailedOrRejected = byStatus.REJECTED + byStatus.FAILED;
  const pendingReview = byStatus.SCREENED + byStatus.EVALUATED;
  const scored = overall.scoreDistribution.reduce((sum, bucket) => sum + bucket.count, 0);

  return (
    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
      <TreeStatCard
        label="Tổng tin tuyển dụng"
        value={overview.totalJobs}
        icon={Briefcase}
        iconClassName="text-[#1E5B47]"
        branches={[
          { label: 'Đang mở', value: overview.openJobs, tone: 'emerald' },
          { label: 'Đã đóng', value: overview.closedJobs, tone: 'slate' },
        ]}
      />

      <TreeStatCard
        label="Tổng hồ sơ"
        value={total}
        icon={FileText}
        branches={[
          {
            label: 'Tổng đậu',
            value: totalPassed,
            sub: 'Đạt cả 2 vòng',
            tone: 'emerald',
          },
          {
            label: 'Tổng rớt',
            value: totalFailedOrRejected,
            sub: `V1: ${byStatus.REJECTED} · V2: ${byStatus.FAILED}`,
            tone: 'rose',
          },
        ]}
      />

      <TreeStatCard
        label="Chờ HR xử lý"
        value={pendingReview}
        icon={Hourglass}
        iconClassName="text-amber-500"
        branches={[
          {
            label: 'Chờ duyệt V1',
            value: byStatus.SCREENED,
            sub: 'Sau sàng lọc CV',
            tone: 'amber',
          },
          {
            label: 'Chờ chốt V2',
            value: byStatus.EVALUATED,
            sub: 'Sau phỏng vấn AI',
            tone: 'emerald',
          },
        ]}
      />

      <TreeStatCard
        label="AI đề xuất đạt"
        titleNode={
          <span className="inline-flex items-center gap-1">
            <span>AI đề xuất đạt</span>
            <InfoPopover
              label="Giải thích AI đề xuất đạt"
              title="AI đề xuất đạt & HR đồng ý"
              align="left"
            >
              AI đề xuất đạt là tỷ lệ CV từ ngưỡng điểm trở lên. HR đồng ý AI là tỷ lệ HR duyệt/loại
              trùng với gợi ý rõ ràng của AI.
            </InfoPopover>
          </span>
        }
        value={formatRate(scored > 0 ? overall.aiPassRate : null)}
        icon={Sparkles}
        iconClassName="text-[#1E5B47]"
        branches={[
          {
            label: 'AI gợi ý đạt',
            value: formatRate(scored > 0 ? overall.aiPassRate : null),
            sub: `${overall.byRecommendation.PASS}/${scored} hồ sơ`,
            tone: 'emerald',
          },
          {
            label: 'HR đồng ý AI',
            value: formatRate(overall.hrAgreementRate),
            sub: 'Trùng quyết định AI',
            tone: 'slate',
          },
        ]}
      />
    </div>
  );
}

type ChartUnit = 'count' | 'percent';

function ChartUnitToggle({
  unit,
  onChange,
}: {
  unit: ChartUnit;
  onChange: (next: ChartUnit) => void;
}) {
  return (
    <div
      role="group"
      aria-label="Chọn đơn vị hiển thị"
      className="inline-flex shrink-0 items-center rounded-lg border border-border/80 bg-slate-50 p-0.5 text-[11px] font-medium"
    >
      <button
        type="button"
        onClick={() => onChange('count')}
        className={cn(
          'rounded-md px-2 py-1 transition-colors',
          unit === 'count'
            ? 'bg-white text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        Hồ sơ
      </button>
      <button
        type="button"
        onClick={() => onChange('percent')}
        className={cn(
          'rounded-md px-2 py-1 transition-colors',
          unit === 'percent'
            ? 'bg-white text-foreground shadow-xs'
            : 'text-muted-foreground hover:text-foreground',
        )}
      >
        %
      </button>
    </div>
  );
}

function RecruitmentFunnelChart({ stats }: { stats: JobStats }) {
  const [unit, setUnit] = useState<ChartUnit>('count');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const total = stats.totalApplications;
  const s = stats.byStatus;
  const screenedDone = Math.max(0, total - s.SUBMITTED - s.SCREENING - s.SCREENING_FAILED);
  const invitedInterview = s.INTERVIEW_INVITED + s.INTERVIEWING + s.EVALUATED + s.PASSED + s.FAILED;
  const completedInterview = s.EVALUATED + s.PASSED + s.FAILED;
  const passedFinal = s.PASSED;

  const data = [
    { stage: '1. Đã nộp CV', count: total, fill: '#94a3b8', pct: percent(total, total) },
    {
      stage: '2. Đã chấm AI',
      count: screenedDone,
      fill: '#7dd3fc',
      pct: percent(screenedDone, total),
    },
    {
      stage: '3. Mời phỏng vấn',
      count: invitedInterview,
      fill: '#6ee7b7',
      pct: percent(invitedInterview, total),
    },
    {
      stage: '4. Đã phỏng vấn',
      count: completedInterview,
      fill: '#fcd34d',
      pct: percent(completedInterview, total),
    },
    {
      stage: '5. Trúng tuyển',
      count: passedFinal,
      fill: '#34d399',
      pct: percent(passedFinal, total),
    },
  ].map((item) => ({
    ...item,
    value: unit === 'count' ? item.count : item.pct,
  }));

  return (
    <Card className="flex h-full flex-col p-6">
      <div className="flex items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-1.5">
            <TrendingUp className="h-4 w-4 text-[#1E5B47]" />
            <h2 className="text-card-title text-foreground">Tiến độ tuyển dụng qua từng vòng</h2>
          </div>
          <p className="text-xs text-muted-foreground">
            Số ứng viên đi qua từng bước từ lúc nộp CV đến trúng tuyển
          </p>
        </div>
        <ChartUnitToggle unit={unit} onChange={setUnit} />
      </div>

      <div className="mt-4 h-[230px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 32, bottom: 4, left: 4 }}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
            <XAxis
              type="number"
              domain={unit === 'percent' ? [0, 100] : [0, 'auto']}
              allowDecimals={false}
              tick={AXIS_TICK}
              tickFormatter={(v) => (unit === 'percent' ? `${v}%` : String(v))}
            />
            <YAxis
              type="category"
              dataKey="stage"
              width={126}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(30, 91, 71, 0.04)' }}
              formatter={(_value, _name, item) => [
                `${item?.payload?.count ?? 0} hồ sơ (${item?.payload?.pct ?? 0}%)`,
                'Số lượng',
              ]}
            />
            <Bar
              dataKey="value"
              radius={[0, 6, 6, 0]}
              maxBarSize={26}
              onMouseEnter={(_data, idx) => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {data.map((entry, idx) => {
                const isActive = hoveredIdx === idx;
                const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;
                return (
                  <Cell
                    key={entry.stage}
                    fill={entry.fill}
                    fillOpacity={isDimmed ? 0.45 : 1}
                    stroke={isActive ? '#1E5B47' : 'transparent'}
                    strokeWidth={isActive ? 2 : 0}
                    style={{
                      transform: isActive ? 'scale(1.015)' : 'scale(1)',
                      transformOrigin: 'left center',
                      transition: 'all 180ms ease',
                      filter: isActive ? 'drop-shadow(0 4px 10px rgba(30, 91, 71, 0.22))' : 'none',
                      cursor: 'pointer',
                    }}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function OverallScoreChart({ stats }: { stats: JobStats }) {
  const [unit, setUnit] = useState<ChartUnit>('count');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const scored = stats.scoreDistribution.reduce((sum, bucket) => sum + bucket.count, 0);

  const data = stats.scoreDistribution.map((bucket) => {
    const [min = 0, max = min + 9] = bucket.range.split('-').map(Number);
    const pct = percent(bucket.count, scored);
    return {
      ...bucket,
      min,
      mid: min + 5,
      label: `${min}–${max}`,
      pct,
      value: unit === 'count' ? bucket.count : pct,
      fill: min >= 70 ? '#34d399' : '#cbd5e1',
    };
  });

  return (
    <Card className="flex flex-col p-6">
      <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
        <div>
          <h2 className="text-card-title text-foreground">Phân bố điểm CV (toàn hệ thống)</h2>
          <p className="text-xs text-muted-foreground">
            Số lượng CV theo từng khung 10 điểm (0–100) trên {scored} hồ sơ đã chấm
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-3 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-slate-300" />
              Dưới 70 điểm
            </span>
            <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
              <span className="h-2.5 w-2.5 rounded-sm bg-emerald-400" />
              Từ 70 điểm trở lên
            </span>
          </div>
          <ChartUnitToggle unit={unit} onChange={setUnit} />
        </div>
      </div>

      <div className="mt-5 h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            margin={{ top: 18, right: 16, bottom: 0, left: -16 }}
            onMouseLeave={() => setHoveredIdx(null)}
          >
            <CartesianGrid vertical={false} stroke={GRID_STROKE} />
            <XAxis
              type="number"
              dataKey="mid"
              domain={[0, 100]}
              ticks={[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]}
              tick={AXIS_TICK}
            />
            <YAxis
              allowDecimals={false}
              tick={AXIS_TICK}
              tickFormatter={(v) => (unit === 'percent' ? `${v}%` : String(v))}
            />
            <Tooltip
              cursor={{ fill: 'rgba(30, 91, 71, 0.04)' }}
              labelFormatter={(_, payload) => `Khoảng ${payload?.[0]?.payload?.label ?? ''} điểm`}
              formatter={(_value, _name, item) => [
                `${item?.payload?.count ?? 0} hồ sơ (${item?.payload?.pct ?? 0}%)`,
                'Số lượng',
              ]}
            />
            <ReferenceLine
              x={70}
              stroke="#1E5B47"
              strokeDasharray="4 4"
              strokeOpacity={0.65}
              label={{
                value: 'Mốc 70 điểm',
                position: 'top',
                fill: '#1E5B47',
                fontSize: 11,
              }}
            />
            <Bar
              dataKey="value"
              radius={[6, 6, 0, 0]}
              maxBarSize={44}
              onMouseEnter={(_data, idx) => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {data.map((bucket, idx) => {
                const isActive = hoveredIdx === idx;
                const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;
                return (
                  <Cell
                    key={bucket.range}
                    fill={bucket.fill}
                    fillOpacity={isDimmed ? 0.45 : 1}
                    stroke={isActive ? '#1E5B47' : 'transparent'}
                    strokeWidth={isActive ? 2 : 0}
                    style={{
                      transform: isActive ? 'scaleY(1.03)' : 'scaleY(1)',
                      transformOrigin: 'bottom center',
                      transition: 'all 180ms ease',
                      filter: isActive ? 'drop-shadow(0 4px 10px rgba(30, 91, 71, 0.22))' : 'none',
                      cursor: 'pointer',
                    }}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function JobsBreakdownTable({
  items,
  onSelectJob,
}: {
  items: JobOverviewStatsItem[];
  onSelectJob: (jobId: string) => void;
}) {
  return (
    <Card className="overflow-hidden border-border/80 bg-white/95 shadow-sm">
      <div className="flex flex-col justify-between gap-2 border-b border-border/70 px-6 py-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-card-title text-foreground">Danh sách tin tuyển dụng</h2>
          <p className="text-xs text-muted-foreground">
            Nhấp vào một vị trí để xem phân tích chi tiết theo vòng và phổ điểm
          </p>
        </div>
        <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-xs font-medium tabular-nums text-muted-foreground">
          {items.length} vị trí
        </span>
      </div>

      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="bg-slate-50/70 hover:bg-slate-50/70">
              <TableHead className="py-3 pl-6">Vị trí tuyển dụng</TableHead>
              <TableHead className="py-3">Tổng hồ sơ</TableHead>
              <TableHead className="py-3">Chờ HR xử lý</TableHead>
              <TableHead className="py-3">Kết quả (Đạt / Rớt)</TableHead>
              <TableHead className="py-3 text-right">
                <span className="inline-flex items-center justify-end gap-1">
                  AI đạt · Đồng ý
                  <InfoPopover label="Giải thích HR đồng ý AI" title="AI đạt & HR đồng ý">
                    Tỷ lệ hồ sơ AI gợi ý Nên chọn và tỷ lệ HR duyệt/loại trùng với gợi ý rõ ràng của
                    AI.
                  </InfoPopover>
                </span>
              </TableHead>
              <TableHead className="w-24 py-3 pr-6 text-right" />
            </TableRow>
          </TableHeader>
          <TableBody>
            {items.map((item) => {
              const pendingCv = Math.max(0, item.pendingReviewCount - item.evaluatedCount);
              const pendingPv = item.evaluatedCount;
              const droppedTotal = item.rejectedCount + item.failedCount;
              const inProgress = Math.max(
                0,
                item.totalApplications - item.passedCount - droppedTotal,
              );

              return (
                <TableRow
                  key={item.jobId}
                  onClick={() => onSelectJob(item.jobId)}
                  className="group cursor-pointer transition-colors hover:bg-[#F4F8F6]/75"
                >
                  <TableCell className="py-4 pl-6">
                    <div className="min-w-0 space-y-1">
                      <div className="font-medium text-foreground transition-colors group-hover:text-[#1E5B47]">
                        {item.title}
                      </div>
                      <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                        <JobStatusBadge status={item.status} />
                        <span>Ngưỡng: {item.cvPassThreshold}đ</span>
                      </div>
                    </div>
                  </TableCell>

                  {/* Tổng hồ sơ + thanh tỷ lệ mini Đạt / Đang xử lý / Rớt */}
                  <TableCell className="py-4">
                    <div className="w-32 space-y-1.5">
                      <div className="flex items-baseline gap-1 text-xs">
                        <span className="font-display text-sm font-semibold tabular-nums text-foreground">
                          {item.totalApplications}
                        </span>
                        <span className="text-muted-foreground">hồ sơ</span>
                      </div>
                      <div className="flex h-1.5 w-full overflow-hidden rounded-full bg-slate-100">
                        {item.totalApplications > 0 && (
                          <>
                            {item.passedCount > 0 && (
                              <div
                                className="h-full bg-emerald-400"
                                style={{
                                  width: `${percent(item.passedCount, item.totalApplications)}%`,
                                }}
                              />
                            )}
                            {inProgress > 0 && (
                              <div
                                className="h-full bg-amber-300"
                                style={{ width: `${percent(inProgress, item.totalApplications)}%` }}
                              />
                            )}
                            {droppedTotal > 0 && (
                              <div
                                className="h-full bg-rose-300"
                                style={{
                                  width: `${percent(droppedTotal, item.totalApplications)}%`,
                                }}
                              />
                            )}
                          </>
                        )}
                      </div>
                    </div>
                  </TableCell>

                  {/* Chờ HR xử lý tách rõ V1 (CV) và V2 (PV) */}
                  <TableCell className="py-4">
                    {pendingCv === 0 && pendingPv === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1.5 text-[11px] font-medium tabular-nums">
                        {pendingCv > 0 && (
                          <span className="rounded-md bg-amber-50 px-2 py-0.5 text-amber-800 ring-1 ring-amber-200/80">
                            Duyệt CV: {pendingCv}
                          </span>
                        )}
                        {pendingPv > 0 && (
                          <span className="rounded-md bg-sky-50 px-2 py-0.5 text-sky-800 ring-1 ring-sky-200/80">
                            Chốt PV: {pendingPv}
                          </span>
                        )}
                      </div>
                    )}
                  </TableCell>

                  {/* Kết quả rõ Đạt + Rớt V1 + Rớt V2 */}
                  <TableCell className="py-4">
                    {item.totalApplications === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <div className="flex flex-wrap items-center gap-1.5 text-[11px] tabular-nums">
                        <span className="rounded-md bg-emerald-50 px-2 py-0.5 font-semibold text-emerald-700 ring-1 ring-emerald-200/80">
                          Đạt: {item.passedCount}
                        </span>
                        <span className="rounded-md bg-rose-50/70 px-2 py-0.5 text-rose-700 ring-1 ring-rose-200/70">
                          Rớt V1: {item.rejectedCount} · V2: {item.failedCount}
                        </span>
                      </div>
                    )}
                  </TableCell>

                  {/* AI đạt + HR đồng ý */}
                  <TableCell className="py-4 text-right tabular-nums">
                    {item.totalApplications === 0 ? (
                      <span className="text-xs text-muted-foreground">—</span>
                    ) : (
                      <div className="space-y-0.5 text-xs">
                        <div>
                          <span className="text-muted-foreground">AI đạt: </span>
                          <span className="font-semibold text-foreground">
                            {formatRate(item.aiPassRate)}
                          </span>
                        </div>
                        <div className="text-[11px] text-muted-foreground">
                          HR đồng ý:{' '}
                          <span className="font-medium text-foreground">
                            {formatRate(item.hrAgreementRate)}
                          </span>
                        </div>
                      </div>
                    )}
                  </TableCell>

                  <TableCell className="py-4 pr-6 text-right">
                    <span className="text-xs font-medium text-[#1E5B47] opacity-75 transition-opacity group-hover:opacity-100">
                      Chi tiết →
                    </span>
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    </Card>
  );
}

function SummaryCards({ stats }: { stats: JobStats }) {
  const total = stats.totalApplications;
  const { byStatus } = stats;
  const totalPassed = byStatus.PASSED;
  const totalFailed = byStatus.REJECTED + byStatus.FAILED;
  const pendingRound1 = byStatus.SCREENED;
  const pendingRound2 = byStatus.EVALUATED;
  const pendingTotal = pendingRound1 + pendingRound2;
  const waitingInterview = byStatus.SHORTLISTED + byStatus.INTERVIEW_INVITED;
  const activeInterview = byStatus.INTERVIEWING;
  const interviewTotal = waitingInterview + activeInterview;
  const scored = stats.scoreDistribution.reduce((sum, bucket) => sum + bucket.count, 0);

  return (
    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
      <TreeStatCard
        label="Tổng hồ sơ"
        value={total}
        icon={FileText}
        hint={`đậu: ${totalPassed} · rớt: ${totalFailed}`}
        branches={[
          { label: 'Tổng đậu', value: totalPassed, tone: 'emerald' },
          { label: 'Tổng rớt', value: totalFailed, tone: 'rose' },
        ]}
      />
      <TreeStatCard
        label="Chờ HR xử lý"
        value={pendingTotal}
        icon={Hourglass}
        iconClassName="text-amber-500"
        hint={`V1: ${pendingRound1} · V2: ${pendingRound2}`}
        branches={[
          { label: 'Chờ duyệt V1', value: pendingRound1, tone: 'amber' },
          { label: 'Chờ chốt V2', value: pendingRound2, tone: 'slate' },
        ]}
      />
      <TreeStatCard
        label="Đang phỏng vấn"
        value={interviewTotal}
        icon={Briefcase}
        iconClassName="text-emerald-600"
        hint={`${percent(interviewTotal, total)}% tổng hồ sơ`}
        branches={[
          { label: 'Chờ phỏng vấn', value: waitingInterview, tone: 'slate' },
          { label: 'Đang phỏng vấn', value: activeInterview, tone: 'emerald' },
        ]}
      />
      <TreeStatCard
        label="AI đề xuất đạt"
        titleNode={
          <span className="inline-flex items-center gap-1">
            <span>AI đề xuất đạt</span>
            <InfoPopover
              label="Giải thích AI đề xuất đạt"
              title="AI đề xuất đạt & HR đồng ý"
              align="left"
            >
              Tỷ lệ CV có điểm đạt từ ngưỡng cấu hình trở lên (mức Nên chọn) và mức độ HR đồng ý
              với gợi ý của AI.
            </InfoPopover>
          </span>
        }
        value={formatRate(scored > 0 ? stats.aiPassRate : null)}
        icon={Sparkles}
        iconClassName="text-primary"
        hint={`trên ${scored} hồ sơ đã chấm`}
        branches={[
          { label: 'AI gợi ý đạt', value: stats.byRecommendation.PASS, tone: 'emerald' },
          { label: 'HR đồng ý AI', value: formatRate(stats.hrAgreementRate), tone: 'amber' },
        ]}
      />
    </div>
  );
}

function StatusChart({ stats }: { stats: JobStats }) {
  const [unit, setUnit] = useState<ChartUnit>('count');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const total = stats.totalApplications;

  // Keep the lifecycle order from HR_STATUS and drop empty statuses so the chart stays readable.
  const data = (Object.keys(HR_STATUS) as ApplicationStatus[])
    .map((status) => {
      const count = stats.byStatus[status];
      return {
        status,
        label: HR_STATUS[status].label,
        count,
        pct: percent(count, total),
        value: unit === 'count' ? count : percent(count, total),
      };
    })
    .filter((item) => item.count > 0);

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-card-title text-foreground">Hồ sơ theo trạng thái</h2>
          <p className="text-xs text-muted-foreground">Số lượng ứng viên ở từng giai đoạn</p>
        </div>
        <ChartUnitToggle unit={unit} onChange={setUnit} />
      </div>
      <div className="mt-5" style={{ height: Math.max(data.length * 40, 140) }}>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 0, right: 24, bottom: 0, left: 0 }}
          >
            <CartesianGrid horizontal={false} stroke={GRID_STROKE} />
            <XAxis
              type="number"
              domain={unit === 'percent' ? [0, 100] : [0, 'auto']}
              allowDecimals={false}
              tick={AXIS_TICK}
              tickFormatter={(v) => (unit === 'percent' ? `${v}%` : String(v))}
            />
            <YAxis
              type="category"
              dataKey="label"
              width={120}
              tick={AXIS_TICK}
              tickLine={false}
              axisLine={false}
            />
            <Tooltip
              cursor={{ fill: 'rgba(30, 91, 71, 0.04)' }}
              formatter={(_value, _name, item) => [
                `${item?.payload?.count ?? 0} hồ sơ (${item?.payload?.pct ?? 0}%)`,
                'Số lượng',
              ]}
            />
            <Bar
              dataKey="value"
              radius={[0, 6, 6, 0]}
              maxBarSize={24}
              onMouseEnter={(_data, idx) => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {data.map((item, idx) => {
                const isActive = hoveredIdx === idx;
                const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;
                return (
                  <Cell
                    key={item.status}
                    fill={STATUS_COLOR[item.status]}
                    fillOpacity={isDimmed ? 0.45 : 1}
                    stroke={isActive ? '#1E5B47' : 'transparent'}
                    strokeWidth={isActive ? 2 : 0}
                    style={{
                      transform: isActive ? 'scale(1.015)' : 'scale(1)',
                      transformOrigin: 'left center',
                      transition: 'all 180ms ease',
                      filter: isActive ? 'drop-shadow(0 4px 10px rgba(30, 91, 71, 0.22))' : 'none',
                      cursor: 'pointer',
                    }}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function ScoreChart({ stats, threshold }: { stats: JobStats; threshold: number }) {
  const [unit, setUnit] = useState<ChartUnit>('count');
  const [hoveredIdx, setHoveredIdx] = useState<number | null>(null);
  const scored = stats.scoreDistribution.reduce((sum, bucket) => sum + bucket.count, 0);

  // Plot buckets on a numeric 0–100 axis (bar at the bucket centre) so the threshold line
  // sits at its exact score instead of snapping to a bucket.
  const data = stats.scoreDistribution.map((bucket) => {
    const [min = 0, max = min + 9] = bucket.range.split('-').map(Number);
    return {
      ...bucket,
      min,
      mid: min + 5,
      label: `${min}–${max}`,
      pct: percent(bucket.count, scored),
      value: unit === 'count' ? bucket.count : percent(bucket.count, scored),
    };
  });

  return (
    <Card className="p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-card-title text-foreground">Phân bố điểm CV</h2>
          <p className="text-xs text-muted-foreground">Số hồ sơ theo khoảng điểm AI (0–100)</p>
        </div>
        <div className="flex items-center gap-2">
          <ChartUnitToggle unit={unit} onChange={setUnit} />
          <Badge variant="danger">Ngưỡng đạt ≥ {threshold}</Badge>
        </div>
      </div>
      <div className="mt-5 h-[260px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={data} margin={{ top: 20, right: 8, bottom: 0, left: -20 }}>
            <CartesianGrid vertical={false} stroke={GRID_STROKE} />
            <XAxis
              type="number"
              dataKey="mid"
              domain={[0, 100]}
              ticks={[0, 10, 20, 30, 40, 50, 60, 70, 80, 90, 100]}
              tick={AXIS_TICK}
            />
            <YAxis
              domain={unit === 'percent' ? [0, 100] : [0, 'auto']}
              allowDecimals={false}
              tick={AXIS_TICK}
              tickFormatter={(v) => (unit === 'percent' ? `${v}%` : String(v))}
            />
            <Tooltip
              cursor={{ fill: 'rgba(30, 91, 71, 0.04)' }}
              labelFormatter={(_, payload) => `Khoảng ${payload?.[0]?.payload?.label ?? ''} điểm`}
              formatter={(_value, _name, item) => [
                `${item?.payload?.count ?? 0} hồ sơ (${item?.payload?.pct ?? 0}%)`,
                'Số lượng',
              ]}
            />
            <Bar
              dataKey="value"
              radius={[6, 6, 0, 0]}
              onMouseEnter={(_data, idx) => setHoveredIdx(idx)}
              onMouseLeave={() => setHoveredIdx(null)}
            >
              {data.map((bucket, idx) => {
                const isActive = hoveredIdx === idx;
                const isDimmed = hoveredIdx !== null && hoveredIdx !== idx;
                return (
                  <Cell
                    key={bucket.range}
                    fill={bucket.min >= threshold ? '#34d399' : '#cbd5e1'}
                    fillOpacity={isDimmed ? 0.45 : 1}
                    stroke={isActive ? '#1E5B47' : 'transparent'}
                    strokeWidth={isActive ? 2 : 0}
                    style={{
                      transform: isActive ? 'scaleY(1.03)' : 'scaleY(1)',
                      transformOrigin: 'bottom center',
                      transition: 'all 180ms ease',
                      filter: isActive ? 'drop-shadow(0 4px 10px rgba(30, 91, 71, 0.2))' : 'none',
                      cursor: 'pointer',
                    }}
                  />
                );
              })}
            </Bar>
            <ReferenceLine
              x={threshold}
              stroke="#ef4444"
              strokeDasharray="4 4"
              label={{
                value: `Ngưỡng ${threshold}`,
                position: 'top',
                fill: '#dc2626',
                fontSize: 11,
              }}
            />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );
}

function JobHealthRadarChart({ stats }: { stats: JobStats }) {
  const rubric = stats.interviewRubricAverage;

  if (!rubric || rubric.evaluatedCount === 0) {
    return (
      <Card className="flex h-full flex-col justify-between gap-4 p-6">
        <div>
          <h2 className="text-card-title text-foreground">Năng lực ứng viên theo 4 tiêu chí</h2>
          <p className="text-xs text-muted-foreground">
            So sánh trung bình ứng viên phỏng vấn với chuẩn JD (0–100)
          </p>
        </div>
        <div className="flex flex-1 items-center justify-center rounded-xl border border-dashed border-border/80 bg-muted/20 p-6 text-center">
          <p className="text-sm text-muted-foreground">
            Chưa có ứng viên hoàn tất phỏng vấn AI để tổng hợp năng lực 4 tiêu chí.
          </p>
        </div>
      </Card>
    );
  }

  const axes = [
    { metric: 'Chuyên môn', pool: rubric.technical, benchmark: rubric.benchmark },
    { metric: 'Giao tiếp', pool: rubric.communication, benchmark: rubric.benchmark },
    { metric: 'Mức độ phù hợp', pool: rubric.relevance, benchmark: rubric.benchmark },
    { metric: 'Bằng chứng', pool: rubric.evidence, benchmark: rubric.benchmark },
  ];

  const strongest = [...axes].sort((a, b) => b.pool - a.pool)[0];
  const weakest = [...axes].sort((a, b) => a.pool - b.pool)[0];

  return (
    <Card className="flex h-full flex-col p-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-card-title text-foreground">Năng lực ứng viên theo 4 tiêu chí</h2>
          <p className="text-xs text-muted-foreground">
            Trung bình {rubric.evaluatedCount} ứng viên đã chấm PV so với chuẩn JD (
            {rubric.benchmark}đ)
          </p>
        </div>
        <InfoPopover label="Giải thích biểu đồ năng lực" title="Radar 4 tiêu chí phỏng vấn">
          Đường nét đứt màu xám là ngưỡng chuẩn tối thiểu của JD ({rubric.benchmark}/100). Vùng xanh
          là điểm trung bình thực tế của các ứng viên đã hoàn tất phỏng vấn AI.
        </InfoPopover>
      </div>
      <div className="mt-3 h-[240px]">
        <ResponsiveContainer width="100%" height="100%">
          <RadarChart data={axes} outerRadius="68%">
            <PolarGrid stroke={GRID_STROKE} />
            <PolarAngleAxis dataKey="metric" tick={{ fill: '#475569', fontSize: 11 }} />
            <PolarRadiusAxis angle={45} domain={[0, 100]} tick={false} axisLine={false} />
            <Tooltip formatter={(value, name) => [`${value}/100`, name]} />
            <Legend wrapperStyle={{ fontSize: 12 }} />
            <Radar
              name={`Chuẩn JD (${rubric.benchmark}đ)`}
              dataKey="benchmark"
              stroke="#94A3B8"
              strokeDasharray="4 4"
              strokeWidth={1.5}
              fill="#94A3B8"
              fillOpacity={0.15}
            />
            <Radar
              name="Trung bình ứng viên"
              dataKey="pool"
              stroke="#1E5B47"
              strokeWidth={2}
              fill="#10b981"
              fillOpacity={0.22}
            />
          </RadarChart>
        </ResponsiveContainer>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Nổi bật: <strong className="text-emerald-700">{strongest.metric}</strong> ({strongest.pool}
        đ)
        {' · '}Cần lưu ý: <strong className="text-foreground">{weakest.metric}</strong> (
        {weakest.pool}đ)
      </p>
    </Card>
  );
}

function RecommendationDonutCard({
  stats,
  title = 'Tỷ lệ đánh giá CV của AI',
  subtitle = 'Tỷ lệ hồ sơ theo mức gợi ý của AI',
  testIdPrefix = 'recommendation',
}: {
  stats: JobStats;
  title?: string;
  subtitle?: string;
  testIdPrefix?: string;
}) {
  const [unit, setUnit] = useState<ChartUnit>('count');
  const [hoveredKey, setHoveredKey] = useState<AiRecommendation | null>(null);
  const { byRecommendation } = stats;
  const rated = RECOMMENDATION_ORDER.reduce((sum, key) => sum + byRecommendation[key], 0);
  const pieData = RECOMMENDATION_ORDER.filter((key) => byRecommendation[key] > 0).map((key) => ({
    key,
    name: AI_RECOMMENDATION[key].label,
    value: unit === 'count' ? byRecommendation[key] : percent(byRecommendation[key], rated),
    count: byRecommendation[key],
    pct: percent(byRecommendation[key], rated),
    color: recommendationColor[key].hex,
  }));

  return (
    <Card className="flex h-full flex-col gap-4 p-6">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h2 className="text-card-title text-foreground">{title}</h2>
          <p className="text-xs text-muted-foreground">{subtitle}</p>
        </div>
        <div className="flex items-center gap-1.5">
          <ChartUnitToggle unit={unit} onChange={setUnit} />
          <InfoPopover
            label="Giải thích đề xuất AI và đồng thuận HR"
            title="AI đề xuất & HR đồng ý"
          >
            AI chia CV thành 3 mức: Nên chọn, Cân nhắc, Không phù hợp. Tỷ lệ HR đồng ý chỉ tính trên
            những hồ sơ AI gợi ý rõ Nên chọn hoặc Không phù hợp mà HR đã chốt.
          </InfoPopover>
        </div>
      </div>

      <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
        <span>Đã đánh giá: {rated} hồ sơ</span>
        {byRecommendation.unrated > 0 && (
          <span>Chưa đánh giá: {byRecommendation.unrated} hồ sơ</span>
        )}
        <span>
          HR đồng ý với AI:{' '}
          <strong className="text-foreground">{formatRate(stats.hrAgreementRate)}</strong>
        </span>
      </div>

      {rated === 0 ? (
        <p className="text-sm text-muted-foreground">Chưa có hồ sơ nào được AI đánh giá.</p>
      ) : (
        <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-12">
          <div className="h-[168px] sm:col-span-5">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={44}
                  outerRadius={68}
                  paddingAngle={2}
                  onMouseEnter={(_data, idx) => {
                    const entry = pieData[idx];
                    if (entry) setHoveredKey(entry.key);
                  }}
                  onMouseLeave={() => setHoveredKey(null)}
                >
                  {pieData.map((entry) => {
                    const isActive = hoveredKey === entry.key;
                    const isDimmed = hoveredKey !== null && hoveredKey !== entry.key;
                    return (
                      <Cell
                        key={entry.key}
                        fill={entry.color}
                        fillOpacity={isDimmed ? 0.45 : 1}
                        stroke={isActive ? '#1E5B47' : '#ffffff'}
                        strokeWidth={isActive ? 2.5 : 1}
                        style={{
                          transform: isActive ? 'scale(1.05)' : 'scale(1)',
                          transformOrigin: 'center center',
                          transition: 'all 180ms ease',
                          filter: isActive
                            ? 'drop-shadow(0 4px 10px rgba(30, 91, 71, 0.25))'
                            : 'none',
                          cursor: 'pointer',
                        }}
                      />
                    );
                  })}
                </Pie>
                <Tooltip
                  formatter={(_value, _name, item) => [
                    `${item?.payload?.count ?? 0} hồ sơ (${item?.payload?.pct ?? 0}%)`,
                    item?.payload?.name ?? 'Số lượng',
                  ]}
                />
              </PieChart>
            </ResponsiveContainer>
          </div>

          <div className="space-y-2 sm:col-span-7">
            {RECOMMENDATION_ORDER.map((key) => {
              const isActive = hoveredKey === key;
              const isDimmed = hoveredKey !== null && hoveredKey !== key;
              return (
                <div
                  key={key}
                  data-testid={`${testIdPrefix}-${key}`}
                  onMouseEnter={() => setHoveredKey(key)}
                  onMouseLeave={() => setHoveredKey(null)}
                  className={cn(
                    'flex cursor-pointer items-center gap-2.5 rounded-xl border px-3 py-2 transition-all duration-150',
                    isActive
                      ? 'scale-[1.02] border-[#1E5B47] bg-[#F4F8F6] shadow-sm ring-2 ring-[#1E5B47]/15'
                      : 'border-transparent bg-slate-50/90 hover:border-[#1E5B47]/40',
                    isDimmed && 'opacity-55',
                  )}
                >
                  <span
                    className={`h-2.5 w-2.5 shrink-0 rounded-full ${recommendationColor[key].bar}`}
                  />
                  <span className="text-xs font-medium text-muted-foreground">
                    {AI_RECOMMENDATION[key].label}
                  </span>
                  <span className="ml-auto font-semibold tabular-nums text-foreground">
                    {unit === 'count'
                      ? byRecommendation[key]
                      : `${Math.round(percent(byRecommendation[key], rated))}%`}
                  </span>
                  <span className="text-xs text-muted-foreground">
                    {unit === 'count' ? 'hồ sơ' : `(${byRecommendation[key]})`}
                  </span>
                  <span
                    className={`w-10 text-right text-xs font-medium ${recommendationColor[key].text}`}
                  >
                    {unit === 'count'
                      ? `${Math.round(percent(byRecommendation[key], rated))}%`
                      : ''}
                  </span>
                </div>
              );
            })}
          </div>
        </div>
      )}
    </Card>
  );
}

function OverviewSkeleton() {
  return (
    <div className="flex flex-col gap-6" aria-label="Đang tải tổng quan thống kê">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} className="h-[104px] w-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-[280px] w-full lg:col-span-7" />
        <Skeleton className="h-[280px] w-full lg:col-span-5" />
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <Skeleton className="h-[300px] w-full lg:col-span-6" />
        <Skeleton className="h-[300px] w-full lg:col-span-6" />
      </div>
      <Skeleton className="h-52 w-full" />
    </div>
  );
}

function StatsSkeleton() {
  return (
    <div className="flex flex-col gap-8" aria-label="Đang tải thống kê">
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        {[1, 2, 3, 4].map((item) => (
          <Skeleton key={item} className="h-[104px] w-full" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <Skeleton className="h-[340px] w-full" />
        <Skeleton className="h-[340px] w-full" />
      </div>
      <Skeleton className="h-40 w-full" />
    </div>
  );
}
