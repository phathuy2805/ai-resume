import { useRef, type ChangeEvent } from 'react';
import { ImageUp, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import CompanyLogo from '@/components/common/CompanyLogo';
import { Button } from '@/components/ui/button';
import { useDeleteCompanyLogo, useUploadCompanyLogo } from '@/hooks/useCompany';
import type { Company } from '@/types/company';

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_SIZE_BYTES = 2 * 1024 * 1024;

/** Logo được lưu ngay khi chọn file (không chờ nút "Lưu thay đổi" của form). */
export default function CompanyLogoCard({ company }: { company: Company }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadCompanyLogo();
  const remove = useDeleteCompanyLogo();
  const busy = upload.isPending || remove.isPending;
  const displayName = company.shortName || company.name;

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error('Logo chỉ hỗ trợ định dạng JPG, PNG hoặc WebP');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      toast.error('Logo có dung lượng tối đa 2MB');
      return;
    }
    upload.mutate(file, { onSuccess: () => toast.success('Đã cập nhật logo công ty') });
  };

  const handleRemove = () =>
    remove.mutate(undefined, { onSuccess: () => toast.success('Đã xoá logo công ty') });

  return (
    <section className="grid gap-6 py-8 md:grid-cols-12">
      <div className="md:col-span-4">
        <h2 className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#111827]">
          Logo công ty
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#6B7280]">
          Hiển thị ở trang đăng nhập, danh sách việc làm và trang hồ sơ công ty.
        </p>
      </div>

      <div className="flex flex-col gap-5 rounded-xl border border-[#E5E7EB] bg-white p-5 sm:flex-row sm:items-center md:col-span-8">
        <div className="relative shrink-0">
          <CompanyLogo
            key={company.logoUrl ?? 'initials'}
            name={displayName}
            logoUrl={company.logoUrl}
            className="h-16 w-16 rounded-xl border border-[#E5E7EB] bg-[#111827] font-display text-lg text-white"
          />
          {busy && (
            <span className="absolute inset-0 flex items-center justify-center rounded-xl bg-white/80">
              <Loader2 className="h-5 w-5 animate-spin text-primary" />
            </span>
          )}
        </div>
        <div className="min-w-0 flex-1">
          <p className="text-xs tabular-nums leading-relaxed text-[#6B7280]">
            PNG, JPG hoặc WebP, tối đa 2MB. Khuyến nghị ảnh vuông 256×256px.
          </p>
          <div className="mt-3 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
              <ImageUp />
              {upload.isPending ? 'Đang tải lên…' : company.logoUrl ? 'Đổi logo' : 'Tải logo lên'}
            </Button>
            {company.logoUrl && (
              <Button size="sm" variant="outline" onClick={handleRemove} disabled={busy}>
                <Trash2 />
                Xoá logo
              </Button>
            )}
          </div>
        </div>
        <input
          ref={inputRef}
          type="file"
          accept={ACCEPTED_TYPES.join(',')}
          className="hidden"
          aria-label="Chọn ảnh logo"
          onChange={handleFile}
        />
      </div>
    </section>
  );
}
