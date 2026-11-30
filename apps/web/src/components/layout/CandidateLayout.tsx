import { Outlet, useLocation } from 'react-router-dom';
import CandidateFooter from '@/components/layout/CandidateFooter';
import CandidateHeader from '@/components/layout/CandidateHeader';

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

      <CandidateHeader />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 md:px-8">
        <Outlet />
      </main>
      <CandidateFooter />
    </div>
  );
}
