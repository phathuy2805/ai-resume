import { useState } from 'react';
import { Check, FileText, Mic, SlidersHorizontal } from 'lucide-react';
import { cn } from '@/lib/utils';

type StepId = 'upload' | 'screening' | 'interview';

interface ProcessStep {
  id: StepId;
  index: string;
  title: string;
  summary: string;
  routeLabel: string;
}

const STEPS: readonly ProcessStep[] = [
  {
    id: 'upload',
    index: '01',
    title: 'Nộp CV PDF trong một phút',
    summary:
      'Chọn vị trí phù hợp và tải lên tệp PDF từ Word hoặc Google Docs. Không cần điền lại hồ sơ thủ công.',
    routeLabel: 'ứng-tuyển / tải-cv',
  },
  {
    id: 'screening',
    index: '02',
    title: 'AI đối chiếu kỹ năng theo JD',
    summary:
      'Hệ thống phân tích kinh nghiệm, kỹ năng khớp và kỹ năng còn thiếu để HR đánh giá khách quan, rõ dẫn chứng.',
    routeLabel: 'sàng-lọc / kết-quả-ai',
  },
  {
    id: 'interview',
    index: '03',
    title: 'Phỏng vấn AI chủ động mọi lúc',
    summary:
      'Làm bài bằng giọng nói hoặc gõ chữ trong vòng 7 ngày kể từ khi nhận lời mời, xem góp ý chi tiết sau khi HR chốt.',
    routeLabel: 'phỏng-vấn / câu-02',
  },
];

function UploadPreview() {
  return (
    <div className="space-y-5 p-6">
      <div className="flex items-start justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
            Vị trí ứng tuyển
          </p>
          <p className="mt-1 font-display text-[16px] font-semibold tracking-[-0.02em] text-[#111827]">
            Senior Backend Engineer (NodeJS / NestJS)
          </p>
        </div>
        <span className="shrink-0 rounded-md border border-[#E5E7EB] bg-[#FAFAF9] px-2.5 py-1 text-[11px] font-medium tabular-nums text-[#111827]">
          PDF · Tối đa 5MB
        </span>
      </div>

      <div className="rounded-lg border border-dashed border-[#D1D5DB] bg-[#FAFAF9] p-5">
        <div className="flex items-center justify-between gap-4">
          <div className="flex min-w-0 items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg border border-[#E5E7EB] bg-white text-[#111827]">
              <FileText className="h-4 w-4" aria-hidden="true" />
            </span>
            <div className="min-w-0">
              <p className="truncate text-sm font-medium text-[#111827]">
                CV_Nguyen_Minh_Quan.pdf
              </p>
              <p className="mt-0.5 text-xs tabular-nums text-[#6B7280]">
                184 KB · 2 trang · Đã kiểm tra chữ chọn được
              </p>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 text-xs font-medium text-primary">
            <Check className="h-3.5 w-3.5" aria-hidden="true" />
            Hợp lệ
          </span>
        </div>
      </div>

      <div className="space-y-2.5">
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
          Kỹ năng trích xuất tự động từ CV
        </p>
        <div className="flex flex-wrap gap-2">
          {['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'Docker', 'Redis'].map((skill) => (
            <span
              key={skill}
              className="rounded-md border border-[#E5E7EB] bg-white px-2.5 py-1 text-xs font-medium text-[#111827]"
            >
              {skill}
            </span>
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-4 text-xs text-[#6B7280]">
        <span>Tự động gửi về hệ thống sàng lọc ngay khi nộp</span>
        <span className="font-medium tabular-nums text-[#111827]">~4.5 giây xử lý</span>
      </div>
    </div>
  );
}

function ScreeningPreviewPanel() {
  const criteria = [
    { label: 'Kỹ năng bắt buộc (5/5)', score: 94 },
    { label: 'Kinh nghiệm thực tế (4 năm)', score: 100 },
    { label: 'Mức độ phù hợp JD', score: 88 },
    { label: 'Độ tương đồng ngữ nghĩa', score: 82 },
  ];

  return (
    <div className="space-y-5 p-6">
      <div className="flex flex-wrap items-end justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
            Đánh giá độ phù hợp vòng CV
          </p>
          <p className="mt-1 font-display text-[15px] font-semibold tracking-[-0.015em] text-[#111827]">
            Trần Văn An · Backend Engineer
          </p>
        </div>
        <div className="flex items-baseline gap-1.5">
          <span className="font-display text-[32px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#111827]">
            91
          </span>
          <span className="text-xs tabular-nums text-[#6B7280]">/ 100</span>
        </div>
      </div>

      <div className="space-y-3.5">
        {criteria.map((item) => (
          <div key={item.label} className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="text-[#374151]">{item.label}</span>
              <span className="font-medium tabular-nums text-[#111827]">{item.score}%</span>
            </div>
            <div className="h-1.5 w-full overflow-hidden rounded-full bg-[#F3F4F6]">
              <div
                className="h-full rounded-full bg-[#111827]"
                style={{ width: `${item.score}%` }}
              />
            </div>
          </div>
        ))}
      </div>

      <div className="rounded-lg border border-[#E5E7EB] bg-[#FAFAF9] px-4 py-3 text-xs leading-relaxed text-[#374151]">
        <span className="mr-1.5 font-semibold text-[#111827]">Dẫn chứng CV:</span>
        “Thiết kế API NestJS và tối ưu truy vấn PostgreSQL giảm độ trễ P95 từ 850ms xuống 95ms.”
      </div>
    </div>
  );
}

function InterviewPreviewPanel() {
  const waveformHeights = [10, 18, 26, 16, 30, 22, 14, 28, 34, 20, 15, 24, 18, 12, 22, 16];

  return (
    <div className="space-y-5 p-6">
      <div className="flex items-center justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <div className="flex items-center gap-2 text-xs text-[#6B7280]">
          <span className="inline-block h-2 w-2 rounded-full bg-primary" aria-hidden="true" />
          <span className="font-medium tabular-nums text-[#111827]">Câu 02 / 03</span>
          <span aria-hidden="true">·</span>
          <span>Kỹ năng PostgreSQL</span>
        </div>
        <span className="inline-flex items-center gap-1.5 rounded-md border border-[#E5E7EB] bg-[#FAFAF9] px-2.5 py-1 text-[11px] font-medium text-[#374151]">
          <SlidersHorizontal className="h-3 w-3 text-[#6B7280]" aria-hidden="true" />
          Voice / Text
        </span>
      </div>

      <div>
        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
          Câu hỏi cá nhân hoá từ CV & JD
        </p>
        <p className="mt-2 font-display text-[16px] font-medium leading-snug tracking-[-0.015em] text-[#111827]">
          “Khi hệ thống phát sinh truy vấn chậm trên bảng hàng triệu dòng ở PostgreSQL, bạn khoanh
          vùng nguyên nhân và xử lý như thế nào mà không làm gián đoạn dịch vụ?”
        </p>
      </div>

      <div className="flex items-center justify-between gap-4 rounded-lg border border-[#E5E7EB] bg-[#FAFAF9] px-4 py-3.5">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary text-white">
            <Mic className="h-4 w-4" aria-hidden="true" />
          </span>
          <div className="flex items-center gap-1" aria-hidden="true">
            {waveformHeights.map((h, i) => (
              <span
                key={i}
                className={cn(
                  'w-1 rounded-full',
                  i < 10 ? 'bg-[#111827]' : 'bg-[#D1D5DB]',
                )}
                style={{ height: `${h}px` }}
              />
            ))}
          </div>
        </div>
        <span className="shrink-0 text-xs font-medium tabular-nums text-[#6B7280]">01:18</span>
      </div>

      <div className="flex items-center justify-between border-t border-[#E5E7EB] pt-4 text-xs text-[#6B7280]">
        <span>Cho phép nghe lại & ghi lại tối đa 3 lần trước khi nộp</span>
        <span className="font-medium text-primary">Hỗ trợ gõ chữ</span>
      </div>
    </div>
  );
}

/** Khối minh hoạ quy trình tuyển dụng AI tương tác 5/7 theo phong cách Editorial SaaS. */
export default function HiringProcessShowcase() {
  const [activeId, setActiveId] = useState<StepId>('screening');
  const activeStep = STEPS.find((step) => step.id === activeId) ?? STEPS[0];

  return (
    <section
      id="quy-trinh"
      aria-labelledby="hiring-process-heading"
      className="border-b border-[#E5E7EB] py-14"
    >
      <div className="grid items-start gap-10 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-5">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
            Quy trình tuyển dụng
          </p>
          <h2
            id="hiring-process-heading"
            className="mt-2 font-display text-[24px] font-semibold leading-[1.22] tracking-[-0.02em] text-[#111827] sm:text-[28px]"
          >
            Minh bạch từ lúc nộp CV đến khi nhận kết quả.
          </h2>
          <p className="mt-3 text-[14.5px] leading-relaxed text-[#6B7280]">
            Ứng dụng AI hỗ trợ sàng lọc nhanh và phỏng vấn sơ bộ linh hoạt, còn đội ngũ tuyển dụng
            luôn là người xem xét và ra quyết định cuối cùng.
          </p>

          <div
            role="tablist"
            aria-label="Các bước ứng tuyển"
            className="mt-7 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]"
          >
            {STEPS.map((step) => {
              const isActive = step.id === activeId;
              return (
                <button
                  key={step.id}
                  type="button"
                  role="tab"
                  aria-selected={isActive}
                  onClick={() => setActiveId(step.id)}
                  className={cn(
                    'flex w-full items-start gap-4 py-4 pl-3 text-left transition-colors',
                    isActive
                      ? 'border-l-2 border-primary bg-card'
                      : 'border-l-2 border-transparent hover:bg-card/60',
                  )}
                >
                  <span
                    className={cn(
                      'mt-0.5 text-xs font-medium tabular-nums',
                      isActive ? 'text-primary' : 'text-[#9CA3AF]',
                    )}
                  >
                    {step.index}
                  </span>
                  <div className="min-w-0">
                    <span
                      className={cn(
                        'block font-display text-[15px] font-semibold tracking-[-0.015em]',
                        isActive ? 'text-[#111827]' : 'text-[#4B5563]',
                      )}
                    >
                      {step.title}
                    </span>
                    <span className="mt-1 block text-[13.5px] leading-relaxed text-[#6B7280]">
                      {step.summary}
                    </span>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="lg:col-span-7">
          <div className="overflow-hidden rounded-xl border border-white/80 bg-white/80 ring-1 ring-border/70 backdrop-blur-md">
            <div className="flex h-10 items-center justify-between border-b border-border/80 bg-white/60 px-4">
              <div className="flex items-center gap-1.5" aria-hidden="true">
                <span className="h-2.5 w-2.5 rounded-full border border-[#D1D5DB] bg-white" />
                <span className="h-2.5 w-2.5 rounded-full border border-[#D1D5DB] bg-white" />
                <span className="h-2.5 w-2.5 rounded-full border border-[#D1D5DB] bg-white" />
              </div>
              <span className="text-[11px] font-medium tabular-nums text-[#6B7280]">
                {activeStep.routeLabel}
              </span>
              <span className="text-[11px] tabular-nums text-[#9CA3AF]">
                Bước {activeStep.index}/03
              </span>
            </div>

            <div role="tabpanel" aria-label={activeStep.title}>
              {activeId === 'upload' && <UploadPreview />}
              {activeId === 'screening' && <ScreeningPreviewPanel />}
              {activeId === 'interview' && <InterviewPreviewPanel />}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
