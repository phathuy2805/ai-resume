import { useEffect, useState, type ReactNode } from 'react';
import { zodResolver } from '@hookform/resolvers/zod';
import { useMutation } from '@tanstack/react-query';
import {
  ArrowLeft,
  ArrowRight,
  KeyRound,
  Loader2,
  Lock,
  Mail,
  MailCheck,
  ShieldCheck,
} from 'lucide-react';
import { useForm } from 'react-hook-form';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import { forgotPassword, resetPassword } from '@/api/auth';
import { AuthFormError, AuthPageHeader } from '@/components/auth/AuthPageHeader';
import { Field, IconInput, PasswordInput } from '@/components/common/FormField';
import { Button } from '@/components/ui/button';
import { toApiError } from '@/lib/apiError';
import { handleFormError, notifyError } from '@/lib/errorUtils';
import {
  forgotPasswordSchema,
  PASSWORD_RESET_OTP_LENGTH,
  PASSWORD_RESET_OTP_TTL_MINUTES,
  resetPasswordSchema,
  type ForgotPasswordFormValues,
  type ResetPasswordFormValues,
} from '@/lib/schemas/auth.schema';

const RESEND_COOLDOWN_S = 30;

/** Mã lỗi nghiệp vụ BE trả trong body (auth.error.ts). */
const OTP_INVALID_OR_EXPIRED = 'OTP_INVALID_OR_EXPIRED';
const OTP_TOO_MANY_ATTEMPTS = 'OTP_TOO_MANY_ATTEMPTS';

function IconBadge({ tone, children }: { tone: 'primary' | 'success'; children: ReactNode }) {
  return (
    <span
      className={
        tone === 'primary'
          ? 'mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-primary/10 text-primary ring-1 ring-inset ring-primary/20'
          : 'mb-6 flex h-12 w-12 items-center justify-center rounded-xl bg-emerald-50 text-emerald-600 ring-1 ring-inset ring-emerald-200 dark:bg-emerald-500/10'
      }
    >
      {children}
    </span>
  );
}

function BackToLogin() {
  return (
    <Link
      to="/login"
      className="inline-flex items-center gap-1.5 text-sm font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <ArrowLeft className="h-4 w-4" />
      Quay lại đăng nhập
    </Link>
  );
}

function useCooldown(initial: number) {
  const [cooldown, setCooldown] = useState(initial);
  useEffect(() => {
    if (cooldown <= 0) return;
    const timer = setTimeout(() => setCooldown((value) => value - 1), 1000);
    return () => clearTimeout(timer);
  }, [cooldown]);
  return [cooldown, setCooldown] as const;
}

/** Bước 1: nhập email để nhận mã OTP. */
function RequestOtpStep({
  defaultEmail,
  onSent,
}: {
  defaultEmail: string;
  onSent: (email: string) => void;
}) {
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: defaultEmail },
  });
  const mutation = useMutation({
    mutationFn: forgotPassword,
    onSuccess: (_data, { email }) => onSent(email),
    onError: (error) => handleFormError(error, setError, ['email']),
  });

  return (
    <div>
      <IconBadge tone="primary">
        <KeyRound className="h-6 w-6" />
      </IconBadge>
      <AuthPageHeader
        title="Quên mật khẩu?"
        description={`Đừng lo, nhập email đã đăng ký và chúng tôi sẽ gửi cho bạn mã xác nhận gồm ${PASSWORD_RESET_OTP_LENGTH} chữ số để đặt lại mật khẩu.`}
      />
      <form
        className="flex flex-col gap-5"
        onSubmit={handleSubmit(({ email }) => mutation.mutate({ email: email.trim() }))}
        noValidate
      >
        <Field id="email" label="Email" error={errors.email?.message}>
          <IconInput
            id="email"
            type="email"
            icon={Mail}
            autoComplete="email"
            placeholder="ten@email.com"
            className="h-11"
            autoFocus
            aria-invalid={!!errors.email}
            {...register('email')}
          />
        </Field>
        <AuthFormError message={errors.root?.server?.message} />
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={mutation.isPending}>
          {mutation.isPending ? (
            <>
              <Loader2 className="animate-spin" />
              Đang gửi…
            </>
          ) : (
            <>
              Gửi mã xác nhận
              <ArrowRight />
            </>
          )}
        </Button>
      </form>
      <div className="mt-8 text-center">
        <BackToLogin />
      </div>
    </div>
  );
}

/** Bước 2: nhập OTP + mật khẩu mới. */
function ResetPasswordStep({ email, onChangeEmail }: { email: string; onChangeEmail: () => void }) {
  const navigate = useNavigate();
  const [cooldown, setCooldown] = useCooldown(RESEND_COOLDOWN_S);
  /** Nhập sai quá số lần cho phép: mã hiện tại không dùng được nữa, phải xin mã mới. */
  const [locked, setLocked] = useState(false);
  const {
    register,
    handleSubmit,
    setError,
    clearErrors,
    resetField,
    setFocus,
    formState: { errors },
  } = useForm<ResetPasswordFormValues>({
    resolver: zodResolver(resetPasswordSchema),
    defaultValues: { otp: '', newPassword: '', confirmPassword: '' },
  });

  const resetMutation = useMutation({
    mutationFn: resetPassword,
    onSuccess: () => {
      toast.success('Đặt lại mật khẩu thành công. Hãy đăng nhập bằng mật khẩu mới.');
      void navigate('/login', { replace: true, state: { passwordResetEmail: email } });
    },
    onError: (error) => {
      const apiError = toApiError(error);
      if (apiError.code === OTP_INVALID_OR_EXPIRED) {
        setError('otp', { type: 'server', message: apiError.message });
        setFocus('otp');
      } else if (apiError.code === OTP_TOO_MANY_ATTEMPTS) {
        setLocked(true);
        resetField('otp');
        setError('root.server', { type: 'server', message: apiError.message });
      } else {
        handleFormError(error, setError, ['otp', 'newPassword']);
      }
    },
  });

  const resendMutation = useMutation({
    mutationFn: forgotPassword,
    onSuccess: () => {
      setCooldown(RESEND_COOLDOWN_S);
      setLocked(false);
      resetField('otp');
      clearErrors();
      toast.success('Đã gửi mã mới. Mã cũ sẽ không dùng được nữa.');
    },
    onError: notifyError,
  });

  const otpField = register('otp');
  const pending = resetMutation.isPending;

  return (
    <div>
      <IconBadge tone="success">
        <MailCheck className="h-6 w-6" />
      </IconBadge>
      <AuthPageHeader
        title="Nhập mã xác nhận"
        description={
          <>
            Nếu <span className="font-medium text-foreground">{email}</span> đã được đăng ký, bạn sẽ
            nhận được mã gồm {PASSWORD_RESET_OTP_LENGTH} chữ số trong vài phút. Mã có hiệu lực trong{' '}
            {PASSWORD_RESET_OTP_TTL_MINUTES} phút.{' '}
            <button
              type="button"
              onClick={onChangeEmail}
              className="font-medium text-primary hover:underline"
            >
              Đổi email
            </button>
          </>
        }
      />

      <form
        className="flex flex-col gap-5"
        onSubmit={handleSubmit(({ otp, newPassword }) =>
          resetMutation.mutate({ email, otp: otp.trim(), newPassword }),
        )}
        noValidate
      >
        <Field id="otp" label="Mã xác nhận" error={errors.otp?.message}>
          <IconInput
            id="otp"
            icon={ShieldCheck}
            inputMode="numeric"
            autoComplete="one-time-code"
            maxLength={PASSWORD_RESET_OTP_LENGTH}
            placeholder={'•'.repeat(PASSWORD_RESET_OTP_LENGTH)}
            className="h-11 font-mono text-base tracking-[0.4em]"
            autoFocus
            disabled={locked}
            aria-invalid={!!errors.otp}
            {...otpField}
            onChange={(event) => {
              // Chỉ giữ chữ số (người dùng hay dán cả khoảng trắng từ email).
              event.target.value = event.target.value
                .replace(/\D/g, '')
                .slice(0, PASSWORD_RESET_OTP_LENGTH);
              void otpField.onChange(event);
            }}
          />
        </Field>
        <Field
          id="newPassword"
          label="Mật khẩu mới"
          error={errors.newPassword?.message}
          hint="Tối thiểu 8 ký tự"
        >
          <PasswordInput
            id="newPassword"
            icon={Lock}
            autoComplete="new-password"
            placeholder="Nhập mật khẩu mới"
            className="h-11"
            aria-invalid={!!errors.newPassword}
            {...register('newPassword')}
          />
        </Field>
        <Field
          id="confirmPassword"
          label="Nhập lại mật khẩu mới"
          error={errors.confirmPassword?.message}
        >
          <PasswordInput
            id="confirmPassword"
            icon={Lock}
            autoComplete="new-password"
            placeholder="Nhập lại mật khẩu mới"
            className="h-11"
            aria-invalid={!!errors.confirmPassword}
            {...register('confirmPassword')}
          />
        </Field>
        <AuthFormError message={errors.root?.server?.message} />
        <Button type="submit" size="lg" className="mt-1 w-full" disabled={pending || locked}>
          {pending ? (
            <>
              <Loader2 className="animate-spin" />
              Đang đặt lại…
            </>
          ) : (
            <>
              Đặt lại mật khẩu
              <ArrowRight />
            </>
          )}
        </Button>
      </form>

      <p className="mt-6 text-center text-muted-foreground">
        Không nhận được mã? Kiểm tra thư mục Spam hoặc{' '}
        {cooldown > 0 ? (
          <span className="font-medium text-slate-400">gửi lại sau {cooldown}s</span>
        ) : (
          <button
            type="button"
            onClick={() => resendMutation.mutate({ email })}
            disabled={resendMutation.isPending}
            className="font-medium text-primary hover:underline disabled:opacity-50"
          >
            {resendMutation.isPending ? 'đang gửi…' : 'gửi lại mã'}
          </button>
        )}
      </p>
      <div className="mt-6 text-center">
        <BackToLogin />
      </div>
    </div>
  );
}

/**
 * Quên mật khẩu bằng OTP: POST /auth/forgot-password gửi mã về email, rồi
 * POST /auth/reset-password với email + mã + mật khẩu mới. BE luôn trả cùng một
 * thông báo ở bước 1 để không lộ email nào đã đăng ký.
 */
function readSavedAuthEmail(): string {
  try {
    return sessionStorage.getItem('hireflow:last_auth_email')?.trim() ?? '';
  } catch {
    return '';
  }
}

export default function ForgotPasswordPage() {
  const location = useLocation();
  const stateEmail =
    typeof (location.state as { email?: unknown } | null)?.email === 'string'
      ? ((location.state as { email: string }).email).trim()
      : '';
  const [sentTo, setSentTo] = useState<string | null>(null);
  const [lastEmail, setLastEmail] = useState(() => stateEmail || readSavedAuthEmail());

  if (sentTo) {
    return (
      <ResetPasswordStep
        key={sentTo}
        email={sentTo}
        onChangeEmail={() => {
          setLastEmail(sentTo);
          setSentTo(null);
        }}
      />
    );
  }
  return <RequestOtpStep defaultEmail={lastEmail} onSent={setSentTo} />;
}
