import { useState } from 'react';
import CompanyLogo from '@/components/common/CompanyLogo';
import Logo from '@/components/common/Logo';
import { useCompany } from '@/hooks/useCompany';
import { companyDisplayName } from '@/lib/company';

/**
 * Logo + tên thương hiệu ở header / sidebar: dùng logo và tên ngắn của doanh nghiệp.
 * Có logo thì hiện nguyên ảnh theo tỉ lệ gốc (logo thường đã chứa tên thương hiệu), không cắt vuông.
 * Chưa có logo (hoặc lỗi tải) thì hiện ô chữ cái đầu + tên; chưa tải được công ty thì hiện logo HireFlow.
 */
export default function BrandLogo() {
  const { data: company, isPending } = useCompany();
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (isPending) {
    return (
      <span className="inline-flex items-center gap-2" aria-hidden="true">
        <span className="h-7 w-7 animate-pulse rounded-lg bg-slate-200" />
        <span className="h-4 w-24 animate-pulse rounded bg-slate-200" />
      </span>
    );
  }
  if (!company) return <Logo />;

  const name = companyDisplayName(company);

  if (company.logoUrl && company.logoUrl !== failedUrl) {
    return (
      <img
        src={company.logoUrl}
        alt={name}
        className="block h-9 w-auto max-w-[180px] rounded-md object-contain"
        onError={() => setFailedUrl(company.logoUrl)}
      />
    );
  }

  return (
    <span className="inline-flex min-w-0 items-center gap-2">
      <CompanyLogo
        name={name}
        className="h-7 w-7 rounded-lg bg-[#111827] font-display text-[11px] text-white"
      />
      <span className="truncate font-display text-card-title tracking-[-0.02em] text-[#111827]">
        {name}
      </span>
    </span>
  );
}
