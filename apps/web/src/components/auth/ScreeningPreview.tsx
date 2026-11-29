import { Check, Mic, Minus } from 'lucide-react';
import { cn } from '@/lib/utils';

const CRITERIA = [
  { label: 'Kỹ năng bắt buộc', score: 92 },
  { label: 'Kinh nghiệm liên quan', score: 95 },
  { label: 'Độ phù hợp JD', score: 84 },
];

const SKILLS = [
  { name: 'NestJS', matched: true },
  { name: 'TypeScript', matched: true },
  { name: 'PostgreSQL', matched: true },
  { name: 'Docker', matched: false },
];

const WAVE = [6, 12, 18, 10, 20, 14, 8, 16, 19, 9, 13, 7, 11, 15];

/** Minh hoạ phẳng theo chuẩn Editorial SaaS: kết quả sàng lọc CV & phỏng vấn AI. */
export default function ScreeningPreview() {
  return (
    <div
      aria-hidden="true"
      className="w-full max-w-[440px] select-none overflow-hidden rounded-xl border border-[#E5E7EB] bg-white"
    >
      {/* Header cửa sổ tối giản */}
      <div className="flex h-9 items-center justify-between border-b border-[#E5E7EB] bg-[#FAFAF9] px-4">
        <div className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full border border-[#D1D5DB] bg-white" />
          <span className="h-2 w-2 rounded-full border border-[#D1D5DB] bg-white" />
          <span className="h-2 w-2 rounded-full border border-[#D1D5DB] bg-white" />
        </div>
        <span className="text-[11px] font-medium tabular-nums text-[#6B7280]">
          sàng-lọc / hồ-sơ
        </span>
      </div>

      {/* Điểm sàng lọc & phân rã tiêu chí */}
      <div className="space-y-4 p-5">
        <div className="flex items-end justify-between gap-4 border-b border-[#E5E7EB] pb-4">
          <div className="min-w-0">
            <p className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#6B7280]">
              Đánh giá AI · vừa xong
            </p>
            <p className="mt-0.5 truncate font-display text-[15px] font-semibold tracking-[-0.02em] text-[#111827]">
              Backend NestJS Developer
            </p>
          </div>
          <div className="flex shrink-0 items-baseline gap-1">
            <span className="font-display text-[28px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#111827]">
              88
            </span>
            <span className="text-xs tabular-nums text-[#6B7280]">/100</span>
          </div>
        </div>

        <div className="space-y-2.5">
          {CRITERIA.map((item) => (
            <div key={item.label} className="space-y-1">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#4B5563]">{item.label}</span>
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

        <ul className="flex flex-wrap gap-1.5 pt-1">
          {SKILLS.map(({ name, matched }) => (
            <li
              key={name}
              className={cn(
                'inline-flex items-center gap-1 rounded-md border px-2 py-0.5 text-[11px] font-medium',
                matched
                  ? 'border-[#E5E7EB] bg-[#FAFAF9] text-[#111827]'
                  : 'border-[#E5E7EB] bg-white text-[#9CA3AF] line-through',
              )}
            >
              {matched ? (
                <Check className="h-3 w-3 text-primary" />
              ) : (
                <Minus className="h-3 w-3 text-[#9CA3AF]" />
              )}
              {name}
            </li>
          ))}
        </ul>
      </div>

      {/* Dải phỏng vấn AI gọn gàng bên dưới, ngăn cách bằng đường kẻ 1px */}
      <div className="flex items-center justify-between gap-3 border-t border-[#E5E7EB] bg-[#FAFAF9] px-5 py-3">
        <div className="flex items-center gap-2.5">
          <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-primary text-white">
            <Mic className="h-3.5 w-3.5" />
          </span>
          <div className="leading-tight">
            <p className="text-xs font-medium text-[#111827]">Phỏng vấn AI · Câu 2/3</p>
            <p className="text-[11px] text-[#6B7280]">Hỗ trợ giọng nói & gõ chữ</p>
          </div>
        </div>
        <div className="flex h-5 items-center gap-[3px]">
          {WAVE.map((height, index) => (
            <span
              key={index}
              className={cn('w-[3px] rounded-full', index < 9 ? 'bg-[#111827]' : 'bg-[#D1D5DB]')}
              style={{ height }}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
