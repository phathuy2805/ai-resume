import { ArrowRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import CompanyLogo from '@/components/common/CompanyLogo';
import { useCompany } from '@/hooks/useCompany';
import { companyCity, companyDisplayName } from '@/lib/company';

const MAX_BENEFITS = 3;

/** Khối "Về công ty" trong chi tiết việc làm. Lỗi / chưa có dữ liệu thì ẩn. */
export default function AboutCompanyCard() {
  const { data: company } = useCompany();
  if (!company) return null;

  const displayName = companyDisplayName(company);
  const facts = [
    company.industry,
    company.companySize,
    companyCity(company.address),
  ].filter((value): value is string => Boolean(value));
  const benefits = company.benefits.slice(0, MAX_BENEFITS);
  const moreBenefits = company.benefits.length - benefits.length;

  return (
    <section
      aria-labelledby="about-company-heading"
      className="rounded-xl border border-white/80 bg-white/80 p-6 ring-1 ring-border/70 backdrop-blur-md"
    >
      <div className="flex items-baseline justify-between gap-4 border-b border-[#E5E7EB] pb-4">
        <h2
          id="about-company-heading"
          className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#111827]"
        >
          Về công ty
        </h2>
        <Link
          to="/company"
          className="inline-flex items-center gap-1 text-xs font-medium text-primary hover:underline"
        >
          Xem trang công ty
          <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
        </Link>
      </div>

      <div className="mt-5 flex items-start gap-3.5">
        <CompanyLogo
          key={company.logoUrl ?? 'initials'}
          name={displayName}
          logoUrl={company.logoUrl}
          className="h-11 w-11 rounded-lg border border-[#E5E7EB] bg-[#111827] font-display text-xs text-white"
        />
        <div className="min-w-0">
          <p className="font-display text-[15px] font-semibold tracking-[-0.015em] text-[#111827]">
            {company.name}
          </p>
          {company.tagline && (
            <p className="mt-0.5 text-xs text-[#6B7280]">{company.tagline}</p>
          )}
        </div>
      </div>

      {facts.length > 0 && (
        <ul className="mt-4 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs tabular-nums text-[#6B7280]">
          {facts.map((value, index) => (
            <li key={value} className="inline-flex items-center gap-2.5">
              {index > 0 && <span aria-hidden="true" className="text-[#D1D5DB]">/</span>}
              <span>{value}</span>
            </li>
          ))}
        </ul>
      )}

      {company.description && (
        <p className="mt-4 line-clamp-4 text-[14px] leading-relaxed text-[#374151]">
          {company.description}
        </p>
      )}

      {benefits.length > 0 && (
        <div className="mt-5 border-t border-[#E5E7EB] pt-4">
          <span className="block text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
            Phúc lợi
          </span>
          <ul className="mt-2.5 space-y-2">
            {benefits.map((benefit) => (
              <li key={benefit} className="flex items-baseline gap-2.5 text-[13.5px] text-[#111827]">
                <span aria-hidden="true" className="text-[#9CA3AF]">—</span>
                <span>{benefit}</span>
              </li>
            ))}
          </ul>
          {moreBenefits > 0 && (
            <p className="mt-2.5 text-xs tabular-nums text-[#6B7280]">
              +{moreBenefits} phúc lợi khác
            </p>
          )}
        </div>
      )}
    </section>
  );
}
