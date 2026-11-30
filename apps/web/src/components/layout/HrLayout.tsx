import HrHeader from '@/components/layout/HrHeader';
import HrSidebar from '@/components/layout/HrSidebar';
import { hrLinks } from '@/components/layout/hrLinks';
import { Outlet, useLocation } from 'react-router-dom';

// Tọa độ (% viewport) của vùng sáng xanh đi 1 vòng tròn qua 5 mục sidebar:
// Tin tuyển dụng (trái dưới) → Ứng viên (giữa trái) → Thống kê (trên giữa)
// → Thông tin công ty (giữa phải) → Tài khoản (phải dưới)
const ORBIT_STOPS = [
  { x: 18, y: 82 }, // Tin tuyển dụng: góc trái dưới
  { x: 18, y: 46 }, // Ứng viên: giữa bên trái
  { x: 54, y: 14 }, // Thống kê: trên trung tâm
  { x: 86, y: 48 }, // Thông tin công ty: giữa bên phải
  { x: 78, y: 84 }, // Tài khoản: góc phải dưới
] as const;

export default function HrLayout() {
  const { pathname } = useLocation();
  const activeIndex = Math.max(
    0,
    hrLinks.findIndex((link) => link.match(pathname)),
  );
  const spot = ORBIT_STOPS[activeIndex] ?? ORBIT_STOPS[0];
  const secondary = { x: 100 - spot.x, y: 100 - spot.y };

  return (
    <div className="relative z-0 min-h-screen">
      {/* Vùng sáng gradient xanh di chuyển vòng tròn theo từng tab trên sidebar */}
      <div
        aria-hidden="true"
        className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#eff5f1]"
      >
        {/* Vùng xanh chính nổi bật */}
        <div
          style={{
            left: `${spot.x}%`,
            top: `${spot.y}%`,
            background:
              'radial-gradient(circle, rgba(16, 185, 129, 0.42) 0%, rgba(52, 211, 153, 0.24) 38%, rgba(167, 243, 208, 0.08) 64%, transparent 74%)',
          }}
          className="absolute h-[760px] w-[760px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-2xl transition-[left,top] duration-700 ease-out"
        />

        {/* Vùng sáng phụ nhẹ đối xứng để giữ cân bằng thị giác */}
        <div
          style={{
            left: `${secondary.x}%`,
            top: `${secondary.y}%`,
            background:
              'radial-gradient(circle, rgba(110, 231, 183, 0.22) 0%, rgba(209, 250, 229, 0.1) 50%, transparent 72%)',
          }}
          className="absolute h-[520px] w-[520px] -translate-x-1/2 -translate-y-1/2 rounded-full blur-3xl transition-[left,top] duration-700 ease-out"
        />
      </div>

      <div className="fixed inset-y-0 left-0 z-50 hidden md:block">
        <HrSidebar />
      </div>
      <div className="flex min-h-screen min-w-0 flex-col md:pl-60">
        <HrHeader />
        <main className="flex-1">
          <div className="mx-auto w-full max-w-[1200px] p-4 md:p-6">
            <Outlet />
          </div>
        </main>
      </div>
    </div>
  );
}
