import { Field } from '@/components/common/FormField';
import QueryError from '@/components/common/QueryError';
import TagInput from '@/components/common/TagInput';
import CompanyLogoCard from '@/components/hr/CompanyLogoCard';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { Skeleton } from '@/components/ui/skeleton';
import { useCompany, useUpdateCompany } from '@/hooks/useCompany';
import { getErrorMessage, handleFormError } from '@/lib/errorUtils';
import {
  companyFormSchema,
  toCompanyFormValues,
  toUpdateCompanyRequest,
  type CompanyFormValues,
} from '@/lib/schemas/company.schema';
import type { Company } from '@/types/company';
import { zodResolver } from '@hookform/resolvers/zod';
import { ArrowUpRight, Check, Loader2, RotateCcw } from 'lucide-react';
import { useEffect, type ReactNode } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { toast } from 'sonner';

const FORM_FIELDS = [
  'name',
  'shortName',
  'tagline',
  'industry',
  'companySize',
  'foundedYear',
  'address',
  'website',
  'contactEmail',
  'phone',
  'description',
  'culture',
  'benefits',
] as const;

function SettingsSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="grid gap-6 py-8 md:grid-cols-12">
      <div className="md:col-span-4">
        <h2 className="font-display text-[15px] font-semibold tracking-[-0.02em] text-[#111827]">
          {title}
        </h2>
        <p className="mt-1.5 text-[13px] leading-relaxed text-[#6B7280]">{description}</p>
      </div>
      <div className="flex flex-col gap-5 rounded-xl border border-[#E5E7EB] bg-white p-6 md:col-span-8">
        {children}
      </div>
    </section>
  );
}

function CompanyForm({ company }: { company: Company }) {
  const update = useUpdateCompany();
  const {
    register,
    control,
    handleSubmit,
    reset,
    setError,
    formState: { errors, isDirty, dirtyFields, isSubmitting },
  } = useForm<CompanyFormValues>({
    resolver: zodResolver(companyFormSchema),
    defaultValues: toCompanyFormValues(company),
  });

  useEffect(() => {
    if (!isDirty) reset(toCompanyFormValues(company));
  }, [company, isDirty, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const body = toUpdateCompanyRequest(values, dirtyFields);
    if (Object.keys(body).length === 0) return;
    try {
      const saved = await update.mutateAsync(body);
      reset(toCompanyFormValues(saved));
      toast.success('Đã lưu thông tin công ty');
    } catch (error) {
      handleFormError(error, setError, FORM_FIELDS);
    }
  });

  const pending = isSubmitting || update.isPending;

  return (
    <form onSubmit={onSubmit} noValidate className="divide-y divide-[#E5E7EB] pb-24">
      <SettingsSection
        title="Thông tin chung"
        description="Tên doanh nghiệp, lĩnh vực hoạt động và các chỉ số cơ bản hiển thị ở phần đầu trang công ty."
      >
        <Field id="name" label="Tên doanh nghiệp" required error={errors.name?.message}>
          <Input
            id="name"
            placeholder="vd: Công ty Cổ phần Công nghệ Lumora"
            aria-invalid={!!errors.name}
            {...register('name')}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id="shortName"
            label="Tên viết tắt / thương hiệu"
            hint="Hiển thị gọn ở thanh điều hướng, vd: Lumora Tech"
            error={errors.shortName?.message}
          >
            <Input id="shortName" aria-invalid={!!errors.shortName} {...register('shortName')} />
          </Field>
          <Field id="industry" label="Lĩnh vực" error={errors.industry?.message}>
            <Input
              id="industry"
              placeholder="vd: Phần mềm / Công nghệ thông tin"
              aria-invalid={!!errors.industry}
              {...register('industry')}
            />
          </Field>
        </div>
        <Field id="tagline" label="Khẩu hiệu" error={errors.tagline?.message}>
          <Input
            id="tagline"
            placeholder="Một câu ngắn mô tả công ty đang xây dựng gì"
            aria-invalid={!!errors.tagline}
            {...register('tagline')}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="companySize" label="Quy mô nhân sự" error={errors.companySize?.message}>
            <Input
              id="companySize"
              placeholder="vd: 200-500 nhân viên"
              className="tabular-nums"
              aria-invalid={!!errors.companySize}
              {...register('companySize')}
            />
          </Field>
          <Field id="foundedYear" label="Năm thành lập" error={errors.foundedYear?.message}>
            <Input
              id="foundedYear"
              type="number"
              inputMode="numeric"
              placeholder="vd: 2016"
              className="tabular-nums"
              aria-invalid={!!errors.foundedYear}
              {...register('foundedYear', {
                setValueAs: (value) =>
                  value === '' || value === null || value === undefined ? null : Number(value),
              })}
            />
          </Field>
        </div>
      </SettingsSection>

      <SettingsSection
        title="Liên hệ"
        description="Kênh chính thức để ứng viên tìm hiểu thêm hoặc trao đổi với bộ phận tuyển dụng."
      >
        <Field id="address" label="Địa chỉ trụ sở" error={errors.address?.message}>
          <Input id="address" aria-invalid={!!errors.address} {...register('address')} />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="website" label="Website" error={errors.website?.message}>
            <Input
              id="website"
              type="url"
              placeholder="https://"
              aria-invalid={!!errors.website}
              {...register('website')}
            />
          </Field>
          <Field id="contactEmail" label="Email tuyển dụng" error={errors.contactEmail?.message}>
            <Input
              id="contactEmail"
              type="email"
              placeholder="tuyendung@congty.vn"
              aria-invalid={!!errors.contactEmail}
              {...register('contactEmail')}
            />
          </Field>
        </div>
        <Field id="phone" label="Số điện thoại" error={errors.phone?.message}>
          <Input
            id="phone"
            type="tel"
            className="tabular-nums"
            aria-invalid={!!errors.phone}
            {...register('phone')}
          />
        </Field>
      </SettingsSection>

      <SettingsSection
        title="Giới thiệu & phúc lợi"
        description="Nội dung hiển thị trên trang công ty công khai và mục Về công ty trong từng tin tuyển dụng."
      >
        <Field id="description" label="Giới thiệu công ty" error={errors.description?.message}>
          <Textarea
            id="description"
            rows={5}
            placeholder="Công ty làm sản phẩm gì, phục vụ nhóm khách hàng nào, đội ngũ hiện tại ra sao..."
            aria-invalid={!!errors.description}
            {...register('description')}
          />
        </Field>
        <Field id="culture" label="Văn hoá & giá trị" error={errors.culture?.message}>
          <Textarea
            id="culture"
            rows={4}
            placeholder="Cách đội ngũ làm việc, trao đổi và đánh giá hiệu quả công việc..."
            aria-invalid={!!errors.culture}
            {...register('culture')}
          />
        </Field>
        <Field
          id="benefits"
          label="Phúc lợi"
          hint="Nhấn Enter hoặc dấu phẩy để thêm. Tối đa 20 mục."
          error={errors.benefits?.message ?? errors.benefits?.find?.((item) => item)?.message}
        >
          <Controller
            name="benefits"
            control={control}
            render={({ field }) => (
              <TagInput
                id="benefits"
                value={field.value}
                onChange={field.onChange}
                placeholder="+ Thêm phúc lợi..."
                tone="soft"
                invalid={!!errors.benefits}
              />
            )}
          />
        </Field>
      </SettingsSection>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-[#E5E7EB] bg-white md:left-60">
        <div className="mx-auto flex h-16 w-full max-w-[960px] items-center justify-between gap-3 px-4 md:px-8">
          <span className="text-xs text-[#6B7280]">
            {isDirty ? 'Có thay đổi chưa lưu' : 'Đã đồng bộ'}
          </span>
          <div className="flex items-center gap-2.5">
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              disabled={!isDirty || pending}
              onClick={() => reset(toCompanyFormValues(company))}
            >
              <RotateCcw />
              Huỷ thay đổi
            </Button>
            <Button type="submit" size="sm" className="h-9" disabled={!isDirty || pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />}
              Lưu thay đổi
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}

export default function HRCompanySettingsPage() {
  const companyQuery = useCompany();
  const company = companyQuery.data;

  return (
    <div className="mx-auto flex w-full max-w-[960px] flex-col">
      <header className="flex flex-col gap-4 border-b border-[#E5E7EB] pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-[24px] font-semibold tracking-[-0.02em] text-[#111827]">
            Thông tin công ty
          </h1>
          <p className="mt-1 text-sm text-[#6B7280]">
            Dùng chung cho trang đăng nhập, danh sách việc làm và trang giới thiệu công ty.
          </p>
        </div>
        <Link
          to="/company"
          className="inline-flex w-fit items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] transition-colors hover:border-[#111827]"
        >
          Xem trang công ty
          <ArrowUpRight className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
        </Link>
      </header>

      {companyQuery.isPending ? (
        <div className="space-y-6 pt-8">
          <Skeleton className="h-32 w-full" />
          <Skeleton className="h-96 w-full" />
        </div>
      ) : !company ? (
        <div className="pt-8">
          <QueryError
            message={getErrorMessage(companyQuery.error)}
            retry={() => void companyQuery.refetch()}
          />
        </div>
      ) : (
        <div className="divide-y divide-[#E5E7EB]">
          <CompanyLogoCard company={company} />
          <CompanyForm company={company} />
        </div>
      )}
    </div>
  );
}
