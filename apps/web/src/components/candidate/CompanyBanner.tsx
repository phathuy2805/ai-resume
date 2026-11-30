import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import CompanyLogo from '@/components/common/CompanyLogo';
import { useCompany } from '@/hooks/useCompany';
import { companyCity, companyDisplayName } from '@/lib/company';

/**
 * Header giới thiệu doanh nghiệp theo phong cách Editorial SaaS (trang việc làm).
 * Đang tải: khung chờ nhẹ. Lỗi: ẩn hẳn để không chặn nội dung chính của trang.
 */
export default function CompanyBanner({
  openJobs,
  showCompanyLink = false,
  headingLevel = 'p',
}: {
  openJobs?: number;
  showCompanyLink?: boolean;
  headingLevel?: 'h1' | 'p';
}) {
  const { data: company, isPending } = useCompany();

  if (isPending) {
    return (
      <div
        aria-hidden="true"
        className="h-[144px] animate-pulse rounded-xl border border-[#E5E7EB] bg-white"
      />
    );
  }
  if (!company) return null;

  const displayName = companyDisplayName(company);
  const Heading = headingLevel;
  const facts = [
    { label: 'Lĩnh vực', value: company.industry },
    { label: 'Quy mô', value: company.companySize },
    { label: 'Trụ sở', value: companyCity(company.address) },
    {
      label: 'Thành lập',
      value: company.foundedYear ? String(company.foundedYear) : null,
    },
  ].filter((fact): fact is { label: string; value: string } => Boolean(fact.value));

  return (
    <section
      aria-label={`Giới thiệu ${company.name}`}
      className="rounded-xl border border-white/80 bg-white/80 px-6 py-6 ring-1 ring-border/70 backdrop-blur-md md:px-7"
    >
      <div className="grid gap-5 md:grid-cols-12 md:items-center">
        <div className="flex min-w-0 items-start gap-4 md:col-span-8">
          <CompanyLogo
            key={company.logoUrl ?? 'initials'}
            name={displayName}
            logoUrl={company.logoUrl}
            className="h-12 w-12 rounded-lg border border-[#E5E7EB] bg-[#111827] font-display text-sm text-white"
          />
          <div className="min-w-0">
            <Heading className="font-display text-[20px] font-semibold leading-snug tracking-[-0.02em] text-[#111827] sm:text-[22px]">
              {company.name}
            </Heading>
            {company.tagline && (
              <p className="mt-1 text-sm leading-relaxed text-[#6B7280]">{company.tagline}</p>
            )}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-4 md:col-span-4 md:justify-end">
          {openJobs !== undefined && (
            <div className="flex items-baseline gap-2 md:flex-col md:items-end md:gap-0.5">
              <span className="font-display text-2xl font-semibold leading-none tracking-[-0.02em] tabular-nums text-[#111827]">
                {openJobs}
              </span>
              <span className="text-xs text-[#6B7280]">vị trí đang mở</span>
            </div>
          )}
          {showCompanyLink && (
            <Link
              to="/company"
              className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-[#FAFAF9] px-3.5 py-2 text-[13px] font-medium text-[#111827] transition-colors hover:border-[#111827] hover:bg-white"
            >
              Về {displayName}
              <ArrowRight className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
            </Link>
          )}
        </div>
      </div>

      {facts.length > 0 && (
        <dl
          aria-label="Thông tin doanh nghiệp"
          className="mt-5 flex flex-wrap gap-x-7 gap-y-2 border-t border-[#E5E7EB] pt-4 text-xs"
        >
          {facts.map(({ label, value }) => (
            <div key={label} className="flex items-baseline gap-1.5">
              <dt className="text-[#6B7280]">{label}:</dt>
              <dd className="font-medium tabular-nums text-[#111827]">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
