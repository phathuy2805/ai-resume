import { useEffect } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { Check, Loader2, RotateCcw, UserRound } from 'lucide-react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';
import { Field } from '@/components/common/FormField';
import ProfileSection from '@/components/profile/ProfileSection';
import { Button } from '@/components/ui/button';
import { Input, Textarea } from '@/components/ui/input';
import { useUpdateProfile } from '@/hooks/useProfile';
import { handleFormError } from '@/lib/errorUtils';
import {
  PROFILE_BIO_MAX,
  profileFormSchema,
  toProfileFormValues,
  toUpdateProfileRequest,
  type ProfileFormValues,
} from '@/lib/schemas/profile.schema';
import type { UserProfile } from '@/types/auth';

const FORM_FIELDS = ['fullName', 'phone', 'bio'] as const;

export default function ProfileInfoForm({ user }: { user: UserProfile }) {
  const update = useUpdateProfile();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    control,
    formState: { errors, isDirty, dirtyFields, isSubmitting },
  } = useForm<ProfileFormValues>({
    resolver: zodResolver(profileFormSchema),
    defaultValues: toProfileFormValues(user),
  });

  // Đồng bộ khi profile đổi từ nơi khác (vd. đổi ảnh đại diện) mà form chưa sửa gì.
  useEffect(() => {
    if (!isDirty) reset(toProfileFormValues(user));
  }, [user, isDirty, reset]);

  const onSubmit = handleSubmit(async (values) => {
    const body = toUpdateProfileRequest(values, dirtyFields);
    if (Object.keys(body).length === 0) return;
    try {
      const saved = await update.mutateAsync(body);
      reset(toProfileFormValues(saved));
      toast.success('Đã lưu thông tin cá nhân');
    } catch (error) {
      handleFormError(error, setError, FORM_FIELDS);
    }
  });

  const pending = isSubmitting || update.isPending;
  const bioLength = useWatch({ control, name: 'bio' }).length;

  return (
    <form onSubmit={onSubmit} noValidate>
      <ProfileSection
        icon={UserRound}
        title="Thông tin cá nhân"
        description="Họ tên hiển thị trên tài khoản và trong các email gửi tới bạn."
        footer={
          <>
            <Button
              variant="outline"
              size="sm"
              className="h-9"
              disabled={!isDirty || pending}
              onClick={() => reset(toProfileFormValues(user))}
            >
              <RotateCcw />
              Huỷ thay đổi
            </Button>
            <Button type="submit" size="sm" className="h-9" disabled={!isDirty || pending}>
              {pending ? <Loader2 className="animate-spin" /> : <Check />}
              Lưu thay đổi
            </Button>
          </>
        }
      >
        <Field id="fullName" label="Họ và tên" required error={errors.fullName?.message}>
          <Input
            id="fullName"
            autoComplete="name"
            aria-invalid={!!errors.fullName}
            {...register('fullName')}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field id="email" label="Email" hint="Email dùng để đăng nhập, không thể thay đổi.">
            <Input id="email" type="email" value={user.email} readOnly disabled />
          </Field>
          <Field id="phone" label="Số điện thoại" error={errors.phone?.message}>
            <Input
              id="phone"
              type="tel"
              autoComplete="tel"
              placeholder="vd: 0901 234 567"
              aria-invalid={!!errors.phone}
              {...register('phone')}
            />
          </Field>
        </div>
        <Field
          id="bio"
          label="Giới thiệu bản thân"
          error={errors.bio?.message}
          aside={
            <span
              className={
                bioLength > PROFILE_BIO_MAX
                  ? 'text-xs text-destructive'
                  : 'text-xs text-muted-foreground'
              }
            >
              {bioLength}/{PROFILE_BIO_MAX}
            </span>
          }
        >
          <Textarea
            id="bio"
            rows={4}
            placeholder="Vài dòng giới thiệu ngắn về bạn"
            aria-invalid={!!errors.bio}
            {...register('bio')}
          />
        </Field>
      </ProfileSection>
    </form>
  );
}
