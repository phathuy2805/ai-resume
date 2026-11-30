import { Field } from '@/components/common/FormField';
import InfoPopover from '@/components/common/InfoPopover';
import SegmentedControl from '@/components/common/SegmentedControl';
import TagInput from '@/components/common/TagInput';
import RubricWeightDials from '@/components/hr/RubricWeightDials';
import { emptyJobForm, type JobFormValues } from '@/components/hr/jobFormValues';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Input, Textarea } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { handleFormError } from '@/lib/errorUtils';
import { cn } from '@/lib/utils';
import { zodResolver } from '@hookform/resolvers/zod';
import type { LucideIcon } from 'lucide-react';
import { Bot, Check, ClipboardList, Filter } from 'lucide-react';
import type { ReactNode } from 'react';
import { Controller, useForm, useWatch } from 'react-hook-form';
import { useNavigate } from 'react-router-dom';
import { z } from 'zod';

// Messages mirror the backend rules in apps/api/src/routes/jobs/jobs.schema.ts (W1-BE-04).
const weightSchema = (label: string) =>
  z
    .number({ error: `Vui lòng nhập trọng số ${label}` })
    .int(`Trọng số ${label} phải là số nguyên`)
    .min(0, `Trọng số ${label} tối thiểu là 0`)
    .max(100, `Trọng số ${label} tối đa là 100`);

const rubricWeightsSchema = z
  .object({
    technical: weightSchema('chuyên môn'),
    communication: weightSchema('giao tiếp'),
    relevance: weightSchema('mức độ phù hợp'),
    evidence: weightSchema('bằng chứng'),
  })
  .superRefine((weights, ctx) => {
    const sum = weights.technical + weights.communication + weights.relevance + weights.evidence;
    if (sum !== 100) {
      // No `path`: the issue lands on `rubricWeights` itself (errors.rubricWeights.message).
      ctx.addIssue({
        code: 'custom',
        message: `Tổng trọng số phải bằng 100 (hiện tại: ${sum})`,
      });
    }
  });

/** Error text for an array field: the list-level message, or the first invalid item's message. */
function listError(error: unknown): string | undefined {
  if (!error || typeof error !== 'object') return undefined;
  const { message, root } = error as { message?: unknown; root?: { message?: unknown } };
  if (typeof message === 'string') return message;
  if (typeof root?.message === 'string') return root.message;
  if (!Array.isArray(error)) return undefined;
  const item = (error as ({ message?: unknown } | undefined)[]).find(
    (entry) => typeof entry?.message === 'string',
  );
  return item?.message as string | undefined;
}

const skillSchema = z
  .string()
  .trim()
  .min(1, 'Tên kỹ năng không được để trống')
  .max(50, 'Tên kỹ năng tối đa 50 ký tự');

const jobSchema = z.object({
  title: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập tên vị trí tuyển dụng')
    .max(200, 'Tên vị trí tuyển dụng tối đa 200 ký tự'),
  description: z
    .string()
    .trim()
    .min(1, 'Vui lòng nhập mô tả công việc')
    .max(20000, 'Mô tả công việc tối đa 20.000 ký tự'),
  requirements: z.string().trim().max(10000, 'Yêu cầu ứng viên tối đa 10.000 ký tự').nullable(),
  requiredSkills: z
    .array(skillSchema)
    .min(1, 'Cần ít nhất 1 kỹ năng bắt buộc')
    .max(30, 'Tối đa 30 kỹ năng bắt buộc'),
  preferredSkills: z.array(skillSchema).max(30, 'Tối đa 30 kỹ năng ưu tiên'),
  minYearsExperience: z
    .number({ error: 'Vui lòng nhập số năm kinh nghiệm' })
    .int('Số năm kinh nghiệm phải là số nguyên')
    .min(0, 'Số năm kinh nghiệm tối thiểu là 0')
    .max(50, 'Số năm kinh nghiệm tối đa là 50'),
  level: z
    .enum(['INTERN', 'JUNIOR', 'MIDDLE', 'SENIOR'], { error: 'Cấp độ không hợp lệ' })
    .nullable(),
  cvPassThreshold: z
    .number({ error: 'Vui lòng chọn ngưỡng điểm CV' })
    .int('Ngưỡng điểm CV phải là số nguyên')
    .min(0, 'Ngưỡng điểm CV tối thiểu là 0')
    .max(100, 'Ngưỡng điểm CV tối đa là 100'),
  interviewQuestionCount: z
    .number({ error: 'Vui lòng chọn số câu hỏi phỏng vấn' })
    .int('Số câu hỏi phỏng vấn phải là số nguyên')
    .min(3, 'Số câu hỏi phỏng vấn tối thiểu là 3')
    .max(5, 'Số câu hỏi phỏng vấn tối đa là 5'),
  rubricWeights: rubricWeightsSchema,
  status: z.enum(['OPEN', 'CLOSED']),
});

const CV_THRESHOLD_STOPS = [
  { value: 50, label: 'Nới lỏng' },
  { value: 70, label: 'Cân bằng' },
  { value: 80, label: 'Khắt khe' },
  { value: 90, label: 'Rất khắt khe' },
] as const;

function describeCvThreshold(score: number): {
  level: string;
  badgeClass: string;
  summary: string;
} {
  if (score < 55) {
    return {
      level: 'Nới lỏng',
      badgeClass: 'bg-sky-50 text-sky-700',
      summary: 'Giữ nhiều hồ sơ tiềm năng để HR tự lọc thêm.',
    };
  }
  if (score < 75) {
    return {
      level: 'Cân bằng',
      badgeClass: 'bg-emerald-50 text-emerald-700',
      summary: 'Khuyên dùng — lọc hồ sơ đáp ứng phần lớn kỹ năng bắt buộc.',
    };
  }
  if (score < 85) {
    return {
      level: 'Khắt khe',
      badgeClass: 'bg-amber-50 text-amber-700',
      summary: 'Ưu tiên ứng viên khớp cao kỹ năng và kinh nghiệm.',
    };
  }
  return {
    level: 'Rất khắt khe',
    badgeClass: 'bg-rose-50 text-rose-700',
    summary: 'Chỉ đề xuất hồ sơ nổi bật nhất (số ứng viên đạt sẽ ít hơn).',
  };
}

function Section({
  icon: Icon,
  title,
  step,
  description,
  titleAside,
  children,
}: {
  icon: LucideIcon;
  title: string;
  step: string;
  description?: string;
  titleAside?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-5 p-6">
      <div className="flex flex-col gap-1 border-b border-border pb-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Icon className="h-5 w-5 text-muted-foreground" />
            <h2 className="text-card-title text-foreground">{title}</h2>
            {titleAside}
          </div>
          <span className="shrink-0 text-xs uppercase tracking-wider text-muted-foreground">
            {step}
          </span>
        </div>
        {description && <p className="text-xs text-muted-foreground">{description}</p>}
      </div>
      {children}
    </Card>
  );
}

export default function JobForm({
  mode,
  defaultValues = emptyJobForm,
  onSubmit,
}: {
  mode: 'create' | 'edit';
  defaultValues?: JobFormValues;
  onSubmit: (values: JobFormValues) => void | Promise<void>;
}) {
  const navigate = useNavigate();
  const {
    register,
    control,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<JobFormValues>({ defaultValues, resolver: zodResolver(jobSchema) });
  const threshold = useWatch({ control, name: 'cvPassThreshold' });
  const safeThreshold = Number.isFinite(threshold) ? threshold : 0;
  const thresholdGuide = describeCvThreshold(safeThreshold);

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        try {
          await onSubmit(values);
        } catch (error) {
          handleFormError(error, setError, [
            'title',
            'description',
            'requirements',
            'requiredSkills',
            'preferredSkills',
            'minYearsExperience',
            'level',
            'cvPassThreshold',
            'interviewQuestionCount',
            'rubricWeights',
          ]);
        }
      })}
      noValidate
      className="flex flex-col gap-6 pb-24"
    >
      <Section icon={ClipboardList} title="Thông tin chung" step="Phần 1/3">
        <Field
          id="title"
          label={
            <>
              Tên vị trí tuyển dụng <span className="text-destructive">*</span>
            </>
          }
          error={errors.title?.message}
        >
          <Input
            id="title"
            className="h-[38px]"
            placeholder="vd: Senior Backend Developer (Node.js)"
            aria-invalid={!!errors.title}
            {...register('title', { required: 'Vui lòng nhập tên vị trí' })}
          />
        </Field>
        <Field
          id="description"
          label={
            <>
              Mô tả công việc <span className="text-destructive">*</span>
            </>
          }
          error={errors.description?.message}
        >
          <Textarea
            id="description"
            rows={7}
            placeholder="Trách nhiệm công việc, yêu cầu kỹ thuật, môi trường làm việc..."
            aria-invalid={!!errors.description}
            {...register('description', { required: 'Vui lòng nhập mô tả công việc' })}
          />
        </Field>
        <Field id="requirements" label="Yêu cầu ứng viên" error={errors.requirements?.message}>
          <Textarea
            id="requirements"
            rows={4}
            placeholder="Trình độ, bằng cấp, portfolio hoặc yêu cầu khác..."
            {...register('requirements', { setValueAs: (value) => value?.trim() || null })}
          />
        </Field>
        <Field id="level" label="Cấp độ" error={errors.level?.message}>
          <Controller
            name="level"
            control={control}
            render={({ field }) => (
              <Select
                value={field.value ?? ''}
                onValueChange={(value) => field.onChange(value || null)}
              >
                <SelectTrigger>
                  <SelectValue placeholder="Chọn cấp độ" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="INTERN">Intern</SelectItem>
                  <SelectItem value="JUNIOR">Junior</SelectItem>
                  <SelectItem value="MIDDLE">Middle</SelectItem>
                  <SelectItem value="SENIOR">Senior</SelectItem>
                </SelectContent>
              </Select>
            )}
          />
        </Field>
      </Section>

      <Section
        icon={Filter}
        title="Tiêu chí sàng lọc"
        step="Phần 2/3"
        description="AI dùng các tiêu chí này để phân tích và chấm điểm CV ứng viên"
      >
        <Field
          id="requiredSkills"
          label="Kỹ năng bắt buộc (Must-have)"
          error={listError(errors.requiredSkills)}
        >
          <Controller
            name="requiredSkills"
            control={control}
            rules={{ validate: (value) => value.length > 0 || 'Cần ít nhất 1 kỹ năng bắt buộc' }}
            render={({ field }) => (
              <TagInput
                id="requiredSkills"
                value={field.value}
                onChange={field.onChange}
                invalid={!!errors.requiredSkills}
              />
            )}
          />
        </Field>
        <Field
          id="preferredSkills"
          label="Kỹ năng ưu tiên (Nice-to-have)"
          error={listError(errors.preferredSkills)}
        >
          <Controller
            name="preferredSkills"
            control={control}
            render={({ field }) => (
              <TagInput
                id="preferredSkills"
                tone="soft"
                value={field.value}
                onChange={field.onChange}
              />
            )}
          />
        </Field>
        <div className="max-w-xs">
          <Field
            id="minYearsExperience"
            label="Kinh nghiệm tối thiểu"
            error={errors.minYearsExperience?.message}
          >
            <div className="relative">
              <Input
                id="minYearsExperience"
                type="number"
                min={0}
                max={50}
                className="h-[38px] pr-12"
                {...register('minYearsExperience', {
                  valueAsNumber: true,
                  min: { value: 0, message: 'Không được nhỏ hơn 0' },
                })}
              />
              <span className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-xs text-muted-foreground">
                Năm
              </span>
            </div>
          </Field>
        </div>

        {/* Ngưỡng điểm đạt CV tinh giản, dễ hiểu cho HR */}
        <Controller
          name="cvPassThreshold"
          control={control}
          render={({ field }) => (
            <div className="space-y-2.5 pt-1">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-1.5">
                  <label htmlFor="cvPassThreshold" className="text-sm font-medium text-foreground">
                    Ngưỡng điểm đạt CV
                  </label>
                  <InfoPopover
                    label="Cách tính ngưỡng điểm đạt CV"
                    title="Ngưỡng điểm đạt CV"
                    align="left"
                  >
                    <p>
                      AI đối chiếu kỹ năng bắt buộc, kỹ năng ưu tiên và kinh nghiệm trên thang
                      0–100. Hồ sơ từ ngưỡng này trở lên sẽ được AI gợi ý <strong>Đạt</strong>.
                    </p>
                    <p className="text-muted-foreground">
                      Ứng viên không nhìn thấy điểm số hay ngưỡng; HR luôn là người quyết định cuối.
                    </p>
                  </InfoPopover>
                </div>

                <div className="flex items-center gap-2">
                  <span
                    className={cn(
                      'rounded-full px-2 py-0.5 text-[11px] font-medium',
                      thresholdGuide.badgeClass,
                    )}
                  >
                    {thresholdGuide.level}
                  </span>
                  <span className="font-display text-sm font-semibold tabular-nums text-foreground">
                    {safeThreshold}/100
                  </span>
                </div>
              </div>

              {/* Controlled on purpose: with register(), RHF never pushes the default value into a
                  range input, so it showed the midpoint (50) and saved 50 over the real value. */}
              <input
                id="cvPassThreshold"
                type="range"
                min={0}
                max={100}
                step={5}
                className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-slate-200 accent-primary"
                ref={field.ref}
                name={field.name}
                onBlur={field.onBlur}
                value={Number.isFinite(field.value) ? field.value : 0}
                onChange={(event) => field.onChange(event.target.valueAsNumber)}
              />

              <div className="flex flex-wrap items-center gap-1.5">
                {CV_THRESHOLD_STOPS.map((stop) => {
                  const active = safeThreshold === stop.value;
                  return (
                    <button
                      key={stop.value}
                      type="button"
                      onClick={() => field.onChange(stop.value)}
                      className={cn(
                        'rounded-md px-2.5 py-1 text-[11px] font-medium transition-colors',
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                      )}
                    >
                      {stop.label} ({stop.value})
                    </button>
                  );
                })}
              </div>

              <p className="min-h-[18px] text-xs text-muted-foreground">
                {thresholdGuide.summary}
              </p>

              {errors.cvPassThreshold?.message && (
                <p role="alert" className="text-xs text-destructive">
                  {errors.cvPassThreshold.message}
                </p>
              )}
            </div>
          )}
        />
      </Section>

      <Section
        icon={Bot}
        title="Phỏng vấn AI"
        step="Phần 3/3"
        description="Thiết lập số câu hỏi và ưu tiên tiêu chí chấm vòng phỏng vấn sơ loại"
        titleAside={
          <InfoPopover
            label="Thông tin kỹ thuật về Phỏng vấn AI"
            title="Cơ chế vận hành Phỏng vấn AI"
            align="left"
          >
            <p>
              <strong>Sinh câu hỏi tự động:</strong> AI tự tạo bộ câu hỏi cá nhân hoá từ mô tả công
              việc, CV và những kỹ năng cần kiểm chứng của từng ứng viên ngay khi họ bắt đầu phiên.
            </p>
            <p>
              <strong>Ghi âm &amp; chấm điểm:</strong> Ứng viên trả lời bằng giọng nói hoặc chữ; hệ
              thống tự chuyển giọng nói thành văn bản, chấm 4 tiêu chí kèm trích dẫn câu trả lời để
              HR xem và chốt kết quả cuối cùng.
            </p>
          </InfoPopover>
        }
      >
        <Field
          id="interviewQuestionCount"
          label="Số lượng câu hỏi phỏng vấn"
          error={errors.interviewQuestionCount?.message}
        >
          <Controller
            name="interviewQuestionCount"
            control={control}
            render={({ field }) => (
              <SegmentedControl<'3' | '4' | '5'>
                ariaLabel="Số lượng câu hỏi phỏng vấn"
                tone="primary"
                className="w-full max-w-sm"
                value={String(field.value) as '3' | '4' | '5'}
                onChange={(value) => field.onChange(Number(value))}
                options={[
                  { value: '3', label: '3 câu' },
                  { value: '4', label: '4 câu' },
                  { value: '5', label: '5 câu' },
                ]}
              />
            )}
          />
        </Field>

        <Controller
          name="rubricWeights"
          control={control}
          render={({ field }) => (
            <RubricWeightDials
              value={field.value}
              onChange={field.onChange}
              fieldErrors={{
                technical: errors.rubricWeights?.technical?.message,
                communication: errors.rubricWeights?.communication?.message,
                relevance: errors.rubricWeights?.relevance?.message,
                evidence: errors.rubricWeights?.evidence?.message,
              }}
            />
          )}
        />

        {errors.rubricWeights?.message && (
          <p role="alert" className="text-xs text-destructive">
            {errors.rubricWeights.message}
          </p>
        )}
        {errors.root?.server?.message && (
          <p
            role="alert"
            className="whitespace-pre-line rounded-lg bg-red-50 p-3 text-sm text-red-700"
          >
            {errors.root.server.message}
          </p>
        )}
      </Section>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border bg-white md:left-60">
        <div className="mx-auto flex h-16 w-full max-w-[760px] items-center justify-between gap-3 px-4 md:px-6">
          {mode === 'edit' ? (
            <div className="flex items-center gap-3">
              <span className="hidden text-xs font-medium text-muted-foreground sm:inline">
                Trạng thái tin:
              </span>
              <Controller
                name="status"
                control={control}
                render={({ field }) => (
                  <SegmentedControl<'OPEN' | 'CLOSED'>
                    ariaLabel="Trạng thái tin"
                    value={field.value}
                    onChange={field.onChange}
                    options={[
                      { value: 'OPEN', label: 'Đang mở' },
                      { value: 'CLOSED', label: 'Đã đóng' },
                    ]}
                  />
                )}
              />
            </div>
          ) : (
            <span />
          )}
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              onClick={() => navigate('/hr/jobs')}
            >
              Huỷ
            </Button>
            <Button type="submit" size="sm" className="h-9" disabled={isSubmitting}>
              <Check />
              Lưu tin tuyển dụng
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
