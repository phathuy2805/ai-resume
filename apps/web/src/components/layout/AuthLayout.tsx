import { ArrowLeft } from 'lucide-react';
import { Link, Outlet } from 'react-router-dom';
import ScreeningPreview from '@/components/auth/ScreeningPreview';
import CompanyLogo from '@/components/common/CompanyLogo';
import { useCompany } from '@/hooks/useCompany';
import { companyCity, companyDisplayName } from '@/lib/company';
import type { Company } from '@/types/company';

const FALLBACK_NAME = 'HireFlow';
const FALLBACK_TAGLINE = 'Sàng lọc hồ sơ rõ ràng và phỏng vấn AI linh hoạt.';

function CompanyFacts({ company }: { company: Company }) {
  const facts = [company.industry, company.companySize, companyCity(company.address)].filter(
    (value): value is string => Boolean(value),
  );
  if (facts.length === 0) return null;

  return (
    <ul className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums text-[#A1A1AA]">
      {facts.map((value, index) => (
        <li key={value} className="inline-flex items-center gap-2.5">
          {index > 0 && (
            <span aria-hidden="true" className="text-[#3F3F46]">
              /
            </span>
          )}
          <span>{value}</span>
        </li>
      ))}
    </ul>
  );
}

/*
 * Cột trái than chì lì (#16181D, không gradient neon) kết hợp ảnh văn phòng thực tế
 * và thẻ minh hoạ sàng lọc AI phẳng — giữ độ sâu thị giác và đồng bộ với Landing Page.
 */
function BrandPanel() {
  const { data: company, isPending } = useCompany();
  const displayName = company ? companyDisplayName(company) : FALLBACK_NAME;

  return (
    <aside
      className="hidden border-r border-[#22322A] bg-[#131F1A] text-[#F2F6F3] lg:flex lg:flex-col lg:px-10 lg:py-8 xl:px-14 xl:py-10"
      style={{
        backgroundImage:
          'radial-gradient(ellipse 90% 55% at 15% 0%, rgba(52, 211, 153, 0.14), transparent 62%), radial-gradient(ellipse 75% 45% at 90% 100%, rgba(16, 185, 129, 0.1), transparent 65%)',
      }}
    >
      {/* Header thương hiệu */}
      <Link
        to="/"
        className="inline-flex w-fit items-center gap-2.5 transition-opacity hover:opacity-85"
      >
        {isPending ? (
          <div className="h-8 w-8 animate-pulse rounded-lg bg-white/10" />
        ) : (
          <CompanyLogo
            name={displayName}
            logoUrl={company?.logoUrl}
            className="h-8 w-8 rounded-lg border border-white/15 bg-[#F4F4F2] font-display text-xs text-[#111827]"
          />
        )}
        <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#F4F4F2]">
          {isPending ? '\u00A0' : displayName}
        </span>
      </Link>

      <div className="flex flex-1 flex-col justify-center gap-7 py-7">
        <div>
          {isPending ? (
            <div className="space-y-3" aria-busy="true">
              <div className="h-3 w-28 animate-pulse rounded bg-white/10" />
              <div className="h-9 w-3/4 animate-pulse rounded bg-white/10" />
              <div className="h-4 w-2/3 animate-pulse rounded bg-white/10" />
            </div>
          ) : (
            <>
              <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#A1A1AA]">
                Cổng tuyển dụng
              </p>
              <h2 className="mt-2 font-display text-[28px] font-semibold leading-[1.18] tracking-[-0.02em] text-[#F4F4F2] xl:text-[32px]">
                {company ? `Gia nhập ${displayName}` : FALLBACK_NAME}
              </h2>
              <p className="mt-2.5 max-w-[44ch] text-[14.5px] leading-relaxed text-[#A1A1AA]">
                {company?.tagline || FALLBACK_TAGLINE}
              </p>
              {company && <CompanyFacts company={company} />}
            </>
          )}
        </div>

        {/* Ảnh không gian làm việc thực tế, khung viền mảnh */}
        <figure className="[@media(max-height:740px)]:hidden">
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#1F2229]">
            <img
              src="/images/company/office-hero.jpg"
              alt="Không gian làm việc mở tại văn phòng"
              className="aspect-[16/9] w-full object-cover"
            />
          </div>
          <figcaption className="mt-2 flex items-center justify-between text-[11px] text-[#8E929B]">
            <span>Không gian làm việc mở, đội ngũ Kỹ thuật & Sản phẩm</span>
            <span className="tabular-nums text-[#636770]">01</span>
          </figcaption>
        </figure>

        {/* Minh hoạ kết quả sàng lọc & phỏng vấn AI */}
        <div className="[@media(max-height:619px)]:hidden">
          <ScreeningPreview />
        </div>
      </div>

      <div className="border-t border-white/10 pt-5 text-xs tabular-nums text-[#8E929B]">
        <span className="truncate">
          © {new Date().getFullYear()} {company?.name ?? FALLBACK_NAME}
        </span>
      </div>
    </aside>
  );
}

function MobileBrand() {
  const { data: company } = useCompany();
  const displayName = company ? companyDisplayName(company) : FALLBACK_NAME;
  return (
    <Link to="/" className="mb-8 inline-flex items-center gap-2.5 lg:hidden">
      <CompanyLogo
        name={displayName}
        logoUrl={company?.logoUrl}
        className="h-9 w-9 rounded-lg border border-border bg-[#111827] font-display text-xs text-white"
      />
      <span className="font-display text-[15px] font-semibold tracking-[-0.02em] text-foreground">
        {displayName}
      </span>
    </Link>
  );
}

export default function AuthLayout() {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)]">
      <BrandPanel />
      <main className="flex min-h-screen flex-col px-6 py-6 sm:px-10">
        <div className="mx-auto flex w-full max-w-[440px] items-center justify-between gap-4 text-xs text-muted-foreground lg:max-w-none">
          <Link
            to="/"
            className="inline-flex items-center gap-1.5 font-medium transition-colors hover:text-foreground"
          >
            <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
            Về trang công ty
          </Link>
          <Link
            to="/candidate/jobs"
            className="font-medium text-primary transition-colors hover:underline"
          >
            Việc làm đang tuyển
          </Link>
        </div>
        <div className="flex flex-1 flex-col justify-center py-6">
          <div className="mx-auto w-full max-w-[440px] rounded-xl border border-white/80 bg-white/80 p-6 shadow-sm shadow-emerald-950/[0.03] ring-1 ring-border/70 backdrop-blur-md sm:p-8">
            <MobileBrand />
            <Outlet />
          </div>
        </div>
      </main>
    </div>
  );
}
