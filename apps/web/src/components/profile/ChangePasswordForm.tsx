import { zodResolver } from '@hookform/resolvers/zod';
import { KeyRound, Loader2, Lock } from 'lucide-react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import { AuthFormError } from '@/components/auth/AuthPageHeader';
import { Field, PasswordInput } from '@/components/common/FormField';
import ProfileSection from '@/components/profile/ProfileSection';
import { Button } from '@/components/ui/button';
import { useChangePassword } from '@/hooks/useProfile';
import { toApiError } from '@/lib/apiError';
import { handleFormError } from '@/lib/errorUtils';
import { changePasswordSchema, type ChangePasswordFormValues } from '@/lib/schemas/profile.schema';

/** Mã lỗi nghiệp vụ BE trả trong body (auth.error.ts). */
const INVALID_CURRENT_PASSWORD = 'INVALID_CURRENT_PASSWORD';
const SAME_AS_CURRENT_PASSWORD = 'SAME_AS_CURRENT_PASSWORD';

const EMPTY: ChangePasswordFormValues = {
  currentPassword: '',
  newPassword: '',
  confirmPassword: '',
};

export default function ChangePasswordForm() {
  const change = useChangePassword();
  const {
    register,
    handleSubmit,
    reset,
    setError,
    setFocus,
    formState: { errors, isSubmitting },
  } = useForm<ChangePasswordFormValues>({
    resolver: zodResolver(changePasswordSchema),
    defaultValues: EMPTY,
  });

  const onSubmit = handleSubmit(async ({ currentPassword, newPassword }) => {
    try {
      await change.mutateAsync({ currentPassword, newPassword });
      reset(EMPTY);
      toast.success('Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.');
    } catch (error) {
      const apiError = toApiError(error);
      if (apiError.code === INVALID_CURRENT_PASSWORD) {
        setError('currentPassword', { type: 'server', message: apiError.message });
        setFocus('currentPassword');
      } else if (apiError.code === SAME_AS_CURRENT_PASSWORD) {
        setError('newPassword', { type: 'server', message: apiError.message });
        setFocus('newPassword');
      } else {
        handleFormError(error, setError, ['currentPassword', 'newPassword']);
      }
    }
  });

  const pending = isSubmitting || change.isPending;

  return (
    <form onSubmit={onSubmit} noValidate>
      <ProfileSection
        icon={KeyRound}
        title="Đổi mật khẩu"
        description="Sau khi đổi, các thiết bị khác đang đăng nhập tài khoản này sẽ bị đăng xuất."
        footer={
          <Button type="submit" size="sm" className="h-9" disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <KeyRound />}
            Đổi mật khẩu
          </Button>
        }
      >
        <Field
          id="currentPassword"
          label="Mật khẩu hiện tại"
          required
          error={errors.currentPassword?.message}
        >
          <PasswordInput
            id="currentPassword"
            icon={Lock}
            autoComplete="current-password"
            aria-invalid={!!errors.currentPassword}
            {...register('currentPassword')}
          />
        </Field>
        <div className="grid gap-5 sm:grid-cols-2">
          <Field
            id="newPassword"
            label="Mật khẩu mới"
            required
            hint="Tối thiểu 8 ký tự"
            error={errors.newPassword?.message}
          >
            <PasswordInput
              id="newPassword"
              icon={Lock}
              autoComplete="new-password"
              aria-invalid={!!errors.newPassword}
              {...register('newPassword')}
            />
          </Field>
          <Field
            id="confirmPassword"
            label="Nhập lại mật khẩu mới"
            required
            error={errors.confirmPassword?.message}
          >
            <PasswordInput
              id="confirmPassword"
              icon={Lock}
              autoComplete="new-password"
              aria-invalid={!!errors.confirmPassword}
              {...register('confirmPassword')}
            />
          </Field>
        </div>
        <AuthFormError message={errors.root?.server?.message} />
      </ProfileSection>
    </form>
  );
}
