import { Compass, X } from 'lucide-react';
import { Outlet, useLocation } from 'react-router-dom';
import CandidateFooter from '@/components/layout/CandidateFooter';
import CandidateHeader from '@/components/layout/CandidateHeader';
import { Button } from '@/components/ui/button';
import { useCandidateTour } from '@/hooks/useCandidateTour';

// Tọa độ (% viewport) của vùng sáng cam pha hazel đi 1 vòng tròn qua các tab của ứng viên:
// Về công ty (trái dưới) → Việc làm (trái trên) → Hồ sơ của tôi (phải trên) → Tài khoản (phải dưới)
const CANDIDATE_TABS = [
  { match: (pathname: string) => pathname === '/' || pathname === '/company' },
  { match: (pathname: string) => pathname.startsWith('/candidate/jobs') },
  {
    match: (pathname: string) =>
      pathname.startsWith('/candidate/applications') || pathname.startsWith('/candidate/interviews'),
  },
  { match: (pathname: string) => pathname.startsWith('/account') },
] as const;

const ORBIT_STOPS = [
  { x: 18, y: 80 }, // Về công ty: góc trái dưới
  { x: 22, y: 24 }, // Việc làm: góc trái trên
  { x: 78, y: 24 }, // Hồ sơ của tôi: góc phải trên
  { x: 82, y: 80 }, // Tài khoản: góc phải dưới
] as const;

export default function CandidateLayout() {
  const { pathname } = useLocation();
  const { startTour, showPrompt, acceptPrompt, dismissPrompt, isTourActive } = useCandidateTour();
  const foundIndex = CANDIDATE_TABS.findIndex((tab) => tab.match(pathname));
  const activeIndex = foundIndex >= 0 ? foundIndex : 0;
  const spot = ORBIT_STOPS[activeIndex] ?? ORBIT_STOPS[0];
  const secondary = { x: 100 - spot.x, y: 100 - spot.y };

  return (
    <div className="relative z-0 flex min-h-screen flex-col">
      {/* Vùng sáng gradient cam pha hazel di chuyển vòng tròn theo từng tab của ứng viên */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#faf5ef]"
      >
        {/* Vùng cam-hazel chính */}
        <div
          style={{
            left: `${spot.x}%`,
            top: `${spot.y}%`,
            background:
              'radial-gradient(circle, rgba(234, 138, 62, 0.40) 0%, rgba(194, 138, 78, 0.25) 38%, rgba(245, 208, 169, 0.10) 64%, transparent 74%)',
          }}
          className="absolute h-[760px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-[left,top] duration-700 ease-out"
        />

        {/* Vùng sáng hazel phụ nhẹ đối xứng để giữ cân bằng thị giác */}
        <div
          style={{
            left: `${secondary.x}%`,
            top: `${secondary.y}%`,
            background:
              'radial-gradient(circle, rgba(217, 155, 96, 0.22) 0%, rgba(243, 224, 198, 0.12) 50%, transparent 72%)',
          }}
          className="absolute h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-[left,top] duration-700 ease-out"
        />
      </div>

      <CandidateHeader onStartTour={startTour} />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 md:px-8">
        <Outlet />
      </main>
      <CandidateFooter />

      {/* Viền bo tròn ôm toàn bộ viewport khi đang chạy hướng dẫn */}
      {isTourActive && (
        <div
          aria-hidden="true"
          className="pointer-events-none fixed inset-2 z-[100002] rounded-[24px] border-2 border-amber-500/70 shadow-[inset_0_0_0_1px_rgba(255,255,255,0.55),0_0_28px_rgba(234,138,62,0.24)] sm:inset-3"
        />
      )}

      {/* Hộp xác nhận trước khi bắt đầu hướng dẫn cho ứng viên mới */}
      {showPrompt && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="candidate-tour-confirm-title"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/35 p-4 backdrop-blur-[2px]"
        >
          <div className="relative w-full max-w-md rounded-2xl border border-amber-200/80 bg-white p-6 shadow-2xl">
            <button
              type="button"
              onClick={dismissPrompt}
              aria-label="Đóng thông báo hướng dẫn"
              className="absolute right-4 top-4 rounded-full p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
            >
              <X className="h-4 w-4" />
            </button>

            <div className="mb-3 inline-flex h-10 w-10 items-center justify-center rounded-xl bg-amber-50 text-amber-700">
              <Compass className="h-5 w-5" />
            </div>

            <h2
              id="candidate-tour-confirm-title"
              className="text-base font-bold text-foreground"
            >
              Bắt đầu hướng dẫn ứng tuyển &amp; phỏng vấn?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
              Chúng tôi sẽ dẫn bạn nhanh qua cách xem kỹ năng yêu cầu, nộp CV Vòng 1 và quy trình
              tham gia phỏng vấn AI Vòng 2 trong khoảng 30 giây.
            </p>

            <div className="mt-5 flex items-center justify-end gap-2.5">
              <Button type="button" variant="outline" size="sm" onClick={dismissPrompt}>
                Bỏ qua
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={acceptPrompt}
                className="bg-[#1E5B47] text-white hover:bg-[#174939]"
              >
                Bắt đầu hướng dẫn
              </Button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
