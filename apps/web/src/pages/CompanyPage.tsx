import { useContext } from 'react';
import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { Link } from 'react-router-dom';
import CompanyLogo from '@/components/common/CompanyLogo';
import QueryError from '@/components/common/QueryError';
import CompanyFaqSection from '@/components/company/CompanyFaqSection';
import HiringProcessShowcase from '@/components/company/HiringProcessShowcase';
import { Skeleton } from '@/components/ui/skeleton';
import { useCompany } from '@/hooks/useCompany';
import { useJobs } from '@/hooks/useJobs';
import { AuthContext } from '@/providers/auth-context';
import { companyCity, companyDisplayName, prettyWebsite } from '@/lib/company';
import { formatExperience } from '@/lib/format';

const OPEN_JOBS_PREVIEW = 5;

const WORKSPACE_GALLERY = {
  hero: {
    src: '/images/company/office-hero.jpg',
    alt: 'Không gian làm việc mở với bàn gỗ dài và ánh sáng tự nhiên',
    caption: 'Không gian làm việc mở, đón ánh sáng tự nhiên',
    index: '01',
  },
  side: [
    {
      src: '/images/company/team-collab.jpg',
      alt: 'Nhóm kỹ sư và thiết kế sản phẩm trao đổi trực tiếp tại bàn làm việc',
      caption: 'Trao đổi trực tiếp giữa Kỹ thuật & Sản phẩm',
      index: '02',
    },
    {
      src: '/images/company/workspace-lounge.jpg',
      alt: 'Khu vực đọc tài liệu và thảo luận nhóm nhỏ với ánh sáng tự nhiên',
      caption: 'Góc đọc tài liệu và thảo luận nhóm nhỏ',
      index: '03',
    },
  ],
} as const;

function EditorialSection({
  index,
  title,
  children,
}: {
  index: string;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <section className="grid gap-4 py-9 first:pt-0 sm:grid-cols-12 sm:gap-8">
      <div className="sm:col-span-4">
        <span className="block text-[11px] font-medium tabular-nums tracking-[0.06em] text-[#6B7280]">
          {index}
        </span>
        <h2 className="mt-1 font-display text-[17px] font-semibold tracking-[-0.02em] text-[#111827]">
          {title}
        </h2>
      </div>
      <div className="sm:col-span-8">{children}</div>
    </section>
  );
}

function Paragraphs({ text }: { text: string }) {
  return (
    <div className="max-w-[65ch] space-y-4 text-[15px] leading-[1.78] text-[#374151]">
      {text
        .split('\n')
        .filter((line) => line.trim())
        .map((line, index) => (
          <p key={index}>{line}</p>
        ))}
    </div>
  );
}

function OpenJobsDirectory({ total }: { total?: number }) {
  const jobs = useJobs({ page: 1, limit: OPEN_JOBS_PREVIEW });
  const items = jobs.data?.data ?? [];

  return (
    <section
      id="vi-tri-dang-tuyen"
      aria-labelledby="company-open-jobs-heading"
      className="border-b border-[#E5E7EB] py-14"
    >
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
            Cơ hội nghề nghiệp
          </p>
          <h2
            id="company-open-jobs-heading"
            className="mt-2 font-display text-[24px] font-semibold tracking-[-0.02em] text-[#111827]"
          >
            Vị trí đang tuyển
          </h2>
        </div>
        <div className="flex items-center gap-4">
          {total !== undefined && (
            <span className="text-xs font-medium tabular-nums text-[#6B7280]">
              {total} vị trí đang mở
            </span>
          )}
          <Link
            to="/candidate/jobs"
            className="inline-flex items-center gap-1.5 rounded-lg border border-[#E5E7EB] bg-white px-3.5 py-2 text-[13px] font-medium text-[#111827] transition-colors hover:border-[#111827]"
          >
            Xem tất cả việc làm
            <ArrowRight className="h-3.5 w-3.5 text-[#6B7280]" aria-hidden="true" />
          </Link>
        </div>
      </div>

      {jobs.isPending ? (
        <div className="mt-6 space-y-3 border-t border-[#E5E7EB] pt-4">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : jobs.isError ? (
        <p className="mt-6 border-t border-[#E5E7EB] pt-5 text-sm text-[#6B7280]">
          Không tải được danh sách vị trí.
        </p>
      ) : items.length === 0 ? (
        <p className="mt-6 border-t border-[#E5E7EB] pt-5 text-sm text-[#6B7280]">
          Hiện chưa có vị trí nào đang mở.
        </p>
      ) : (
        <ul className="mt-6 divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
          {items.map((job) => (
            <li
              key={job.id}
              className="group relative grid items-center gap-3 py-4 transition-colors hover:bg-white/70 sm:grid-cols-12 sm:px-3"
            >
              <div className="min-w-0 sm:col-span-6">
                <Link
                  to={`/candidate/jobs/${job.id}`}
                  className="block truncate font-display text-[15px] font-semibold tracking-[-0.015em] text-[#111827] transition-colors after:absolute after:inset-0 group-hover:text-primary"
                >
                  {job.title}
                </Link>
                <p className="mt-0.5 text-xs tabular-nums text-[#6B7280]">
                  {formatExperience(job.minYearsExperience)}
                  {job.level ? ` · ${job.level}` : ''}
                </p>
              </div>

              <div className="flex flex-wrap gap-1.5 sm:col-span-4">
                {job.requiredSkills.slice(0, 3).map((skill) => (
                  <span
                    key={skill}
                    className="rounded-md border border-[#E5E7EB] bg-white px-2 py-0.5 text-[11px] font-medium text-[#374151]"
                  >
                    {skill}
                  </span>
                ))}
              </div>

              <div className="flex items-center justify-end gap-1 text-xs font-medium text-[#6B7280] group-hover:text-primary sm:col-span-2">
                <span className="hidden sm:inline">Chi tiết</span>
                <ArrowUpRight
                  className="h-4 w-4 transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:translate-x-0.5"
                  aria-hidden="true"
                />
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

/** Landing Page công khai & hồ sơ doanh nghiệp theo phong cách Editorial SaaS. */
export default function CompanyPage() {
  const companyQuery = useCompany();
  const company = companyQuery.data;
  const openJobs = useJobs({ page: 1, limit: OPEN_JOBS_PREVIEW }).data?.meta.total;
  const user = useContext(AuthContext)?.user ?? null;

  if (companyQuery.isPending) {
    return (
      <div className="space-y-8 pt-2">
        <div className="space-y-4 border-b border-[#E5E7EB] pb-10">
          <Skeleton className="h-11 w-11 rounded-lg" />
          <Skeleton className="h-10 w-2/3 max-w-lg" />
          <Skeleton className="h-5 w-1/2 max-w-md" />
        </div>
        <div className="grid gap-5 md:grid-cols-12">
          <Skeleton className="h-72 rounded-xl md:col-span-8" />
          <div className="space-y-5 md:col-span-4">
            <Skeleton className="h-32 rounded-xl" />
            <Skeleton className="h-32 rounded-xl" />
          </div>
        </div>
      </div>
    );
  }

  if (!company) {
    return (
      <QueryError
        message="Không tải được thông tin công ty."
        retry={() => void companyQuery.refetch()}
      />
    );
  }

  const displayName = companyDisplayName(company);
  const city = companyCity(company.address);

  const facts = [
    { label: 'Lĩnh vực', value: company.industry },
    { label: 'Quy mô', value: company.companySize },
    { label: 'Trụ sở', value: city },
    { label: 'Thành lập', value: company.foundedYear ? String(company.foundedYear) : null },
  ].filter((item): item is { label: string; value: string } => Boolean(item.value));

  const contacts = [
    company.website && {
      label: 'Website',
      value: prettyWebsite(company.website),
      href: company.website,
      external: true,
    },
    company.contactEmail && {
      label: 'Email tuyển dụng',
      value: company.contactEmail,
      href: `mailto:${company.contactEmail}`,
    },
    company.phone && {
      label: 'Điện thoại',
      value: company.phone,
      href: `tel:${company.phone.replace(/[^\d+]/g, '')}`,
      tabular: true,
    },
    company.address && {
      label: 'Địa chỉ',
      value: company.address,
    },
  ].filter(Boolean) as {
    label: string;
    value: string;
    href?: string;
    external?: boolean;
    tabular?: boolean;
  }[];

  const narrativeSections: { key: string; title: string; content: React.ReactNode }[] = [];
  if (company.description) {
    narrativeSections.push({
      key: 'description',
      title: 'Giới thiệu',
      content: <Paragraphs text={company.description} />,
    });
  }
  if (company.culture) {
    narrativeSections.push({
      key: 'culture',
      title: 'Văn hoá & giá trị',
      content: <Paragraphs text={company.culture} />,
    });
  }
  if (company.benefits.length > 0) {
    narrativeSections.push({
      key: 'benefits',
      title: 'Phúc lợi',
      content: (
        <ul className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB]">
          {company.benefits.map((benefit, index) => (
            <li key={benefit} className="flex items-baseline gap-4 py-3.5">
              <span className="w-6 shrink-0 text-xs font-medium tabular-nums text-[#6B7280]">
                {String(index + 1).padStart(2, '0')}
              </span>
              <span className="text-[14.5px] leading-relaxed text-[#111827]">{benefit}</span>
            </li>
          ))}
        </ul>
      ),
    });
  }

  return (
    <article className="pb-10 pt-2">
      {/* 1. Masthead bất đối xứng 8/4 */}
      <header className="border-b border-[#E5E7EB] pb-10">
        <div className="grid gap-8 lg:grid-cols-12 lg:items-end lg:gap-12">
          <div className="lg:col-span-8">
            <div className="flex items-center gap-3.5">
              <CompanyLogo
                key={company.logoUrl ?? 'initials'}
                name={displayName}
                logoUrl={company.logoUrl}
                className="h-12 w-12 rounded-lg border border-[#E5E7EB] bg-[#111827] font-display text-sm text-white"
              />
              <div className="flex flex-wrap items-center gap-x-2 text-xs text-[#6B7280]">
                <span className="font-medium text-[#111827]">Cổng tuyển dụng</span>
                {company.shortName && company.shortName !== company.name && (
                  <>
                    <span aria-hidden="true">/</span>
                    <span>{company.shortName}</span>
                  </>
                )}
              </div>
            </div>

            <h1 className="mt-5 font-display text-[30px] font-semibold leading-[1.14] tracking-[-0.02em] text-[#111827] sm:text-[40px]">
              {company.name}
            </h1>

            {company.tagline && (
              <p className="mt-3 max-w-[58ch] text-[16px] leading-[1.6] text-[#6B7280]">
                {company.tagline}
              </p>
            )}
          </div>

          <div className="lg:col-span-4 lg:border-l lg:border-[#E5E7EB] lg:pl-8">
            <div className="flex flex-col items-start gap-2.5">
              <span className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
                Đang tuyển dụng
              </span>
              {openJobs !== undefined && (
                <div className="flex items-baseline gap-2.5">
                  <span className="font-display text-[38px] font-semibold leading-none tracking-[-0.03em] tabular-nums text-[#111827]">
                    {openJobs}
                  </span>
                  <span className="text-sm text-[#6B7280]">vị trí đang mở</span>
                </div>
              )}
              <div className="mt-1 flex flex-wrap items-center gap-3">
                <Link
                  to="/candidate/jobs"
                  className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-[13px] font-medium text-white transition-colors hover:bg-primary/90"
                >
                  Xem danh sách vị trí
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </Link>
                <a
                  href="#quy-trinh"
                  className="text-[13px] font-medium text-[#6B7280] transition-colors hover:text-[#111827]"
                >
                  Quy trình ứng tuyển
                </a>
              </div>
            </div>
          </div>
        </div>

        {facts.length > 0 && (
          <dl
            aria-label="Thông tin doanh nghiệp"
            className="mt-9 grid grid-cols-2 gap-x-8 gap-y-5 border-t border-[#E5E7EB] pt-6 sm:grid-cols-4"
          >
            {facts.map(({ label, value }) => (
              <div key={label} className="min-w-0">
                <dt className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
                  {label}
                </dt>
                <dd className="mt-1.5 text-[14px] font-medium tabular-nums text-[#111827]">
                  {value}
                </dd>
              </div>
            ))}
          </dl>
        )}
      </header>

      {/* 2. Cụm ảnh biên tập bất đối xứng 8/4 */}
      <section aria-label="Không gian làm việc và đội ngũ" className="border-b border-[#E5E7EB] py-10">
        <div className="grid gap-5 md:grid-cols-12">
          <figure className="flex flex-col md:col-span-8">
            <div className="flex-1 overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F3F4F6]">
              <img
                src={WORKSPACE_GALLERY.hero.src}
                alt={WORKSPACE_GALLERY.hero.alt}
                className="aspect-[16/10] w-full object-cover md:aspect-auto md:h-full"
              />
            </div>
            <figcaption className="mt-2.5 flex items-baseline justify-between gap-4 text-xs text-[#6B7280]">
              <span>{WORKSPACE_GALLERY.hero.caption}</span>
              <span className="shrink-0 tabular-nums text-[#9CA3AF]">
                {WORKSPACE_GALLERY.hero.index}
              </span>
            </figcaption>
          </figure>

          <div className="grid gap-5 sm:grid-cols-2 md:col-span-4 md:grid-cols-1">
            {WORKSPACE_GALLERY.side.map((photo) => (
              <figure key={photo.index} className="flex flex-col">
                <div className="overflow-hidden rounded-xl border border-[#E5E7EB] bg-[#F3F4F6]">
                  <img
                    src={photo.src}
                    alt={photo.alt}
                    loading="lazy"
                    className="aspect-[4/3] w-full object-cover"
                  />
                </div>
                <figcaption className="mt-2.5 flex items-baseline justify-between gap-4 text-xs text-[#6B7280]">
                  <span>{photo.caption}</span>
                  <span className="shrink-0 tabular-nums text-[#9CA3AF]">{photo.index}</span>
                </figcaption>
              </figure>
            ))}
          </div>
        </div>
      </section>

      {/* 3. Quy trình ứng tuyển với AI + UI preview tương tác */}
      <HiringProcessShowcase />

      {/* 4. Nội dung biên tập về công ty + Thông tin liên hệ */}
      <div className="grid items-start gap-12 border-b border-[#E5E7EB] py-14 lg:grid-cols-12">
        <div className="divide-y divide-[#E5E7EB] lg:col-span-8">
          {narrativeSections.length > 0 ? (
            narrativeSections.map((section, idx) => (
              <EditorialSection
                key={section.key}
                index={String(idx + 1).padStart(2, '0')}
                title={section.title}
              >
                {section.content}
              </EditorialSection>
            ))
          ) : (
            <p className="text-sm text-[#6B7280]">
              Công ty chưa cập nhật thông tin giới thiệu.
            </p>
          )}
        </div>

        {contacts.length > 0 && (
          <aside className="lg:sticky lg:top-24 lg:col-span-4 lg:border-l lg:border-[#E5E7EB] lg:pl-8">
            <section aria-labelledby="company-contact-heading">
              <h2
                id="company-contact-heading"
                className="font-display text-[14px] font-semibold tracking-[-0.015em] text-[#111827]"
              >
                Thông tin liên hệ
              </h2>
              <dl className="mt-4 divide-y divide-[#E5E7EB] border-t border-[#E5E7EB]">
                {contacts.map(({ label, value, href, external, tabular }) => (
                  <div key={label} className="py-3">
                    <dt className="text-[11px] font-medium uppercase tracking-[0.06em] text-[#6B7280]">
                      {label}
                    </dt>
                    <dd className="mt-1 text-[14px] text-[#111827]">
                      {href ? (
                        <a
                          href={href}
                          {...(external ? { target: '_blank', rel: 'noopener noreferrer' } : {})}
                          className={`group inline-flex max-w-full items-center gap-1 break-words font-medium text-[#111827] transition-colors hover:text-primary${tabular ? ' tabular-nums' : ''}`}
                        >
                          <span className="break-all">{value}</span>
                          {external && (
                            <ArrowUpRight
                              className="h-3.5 w-3.5 shrink-0 text-[#6B7280] transition-colors group-hover:text-primary"
                              aria-hidden="true"
                            />
                          )}
                        </a>
                      ) : (
                        <span className="break-words text-[#374151]">{value}</span>
                      )}
                    </dd>
                  </div>
                ))}
              </dl>
            </section>
          </aside>
        )}
      </div>

      {/* 5. Danh sách vị trí đang tuyển toàn chiều ngang */}
      <OpenJobsDirectory total={openJobs} />

      {/* 6. Câu hỏi thường gặp */}
      <CompanyFaqSection />

      {/* 7. CTA kết trang — nền xanh rừng than lì đồng bộ với AuthLayout */}
      <section className="pt-14">
        <div
          className="grid items-center gap-6 rounded-xl border border-[#22322A] bg-[#131F1A] p-7 text-[#F2F6F3] sm:p-9 lg:grid-cols-12"
          style={{
            backgroundImage:
              'radial-gradient(ellipse 75% 80% at 8% 0%, rgba(52, 211, 153, 0.14), transparent 60%)',
          }}
        >
          <div className="lg:col-span-8">
            <h2 className="font-display text-[22px] font-semibold tracking-[-0.02em] text-[#F4F4F2]">
              Sẵn sàng ứng tuyển vào {displayName}?
            </h2>
            <p className="mt-2 max-w-[54ch] text-[14.5px] leading-relaxed text-[#A1A1AA]">
              Xem chi tiết yêu cầu từng vị trí và nộp CV PDF trực tiếp để bắt đầu quy trình đánh giá
              nhanh gọn.
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-3 lg:col-span-4 lg:justify-end">
            <Link
              to="/candidate/jobs"
              className="inline-flex items-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-[13px] font-medium text-white transition-colors hover:bg-primary/90"
            >
              Xem vị trí đang mở
              <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </Link>
            {!user && (
              <Link
                to="/register"
                className="inline-flex items-center rounded-lg border border-white/15 bg-white/5 px-4 py-2.5 text-[13px] font-medium text-[#F4F4F2] transition-colors hover:border-white/35 hover:bg-white/10"
              >
                Tạo tài khoản
              </Link>
            )}
          </div>
        </div>
      </section>
    </article>
  );
}
