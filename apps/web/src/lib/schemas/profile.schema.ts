import { z } from 'zod';
import type { UpdateProfileRequest, UserProfile } from '@/types/auth';

/** Giới hạn khớp UpdateProfileBodySchema / ChangePasswordBodySchema ở BE. */
export const PROFILE_BIO_MAX = 500;

export const profileFormSchema = z.object({
  fullName: z.string().trim().min(1, 'Vui lòng nhập họ và tên').max(100, 'Họ tên tối đa 100 ký tự'),
  phone: z
    .string()
    .trim()
    .max(20, 'Số điện thoại tối đa 20 ký tự')
    .regex(/^[0-9+()\s.-]*$/, 'Số điện thoại chỉ gồm chữ số và các ký tự + ( ) - .'),
  bio: z.string().trim().max(PROFILE_BIO_MAX, `Giới thiệu tối đa ${PROFILE_BIO_MAX} ký tự`),
});

export type ProfileFormValues = z.infer<typeof profileFormSchema>;

export function toProfileFormValues(user: UserProfile): ProfileFormValues {
  return { fullName: user.fullName, phone: user.phone ?? '', bio: user.bio ?? '' };
}

/** Chỉ gửi field đã sửa; để trống số điện thoại / giới thiệu = xoá (null). */
export function toUpdateProfileRequest(
  values: ProfileFormValues,
  dirty: Partial<Record<keyof ProfileFormValues, boolean>>,
): UpdateProfileRequest {
  const body: UpdateProfileRequest = {};
  if (dirty.fullName) body.fullName = values.fullName.trim();
  if (dirty.phone) body.phone = values.phone.trim() || null;
  if (dirty.bio) body.bio = values.bio.trim() || null;
  return body;
}

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, 'Vui lòng nhập mật khẩu hiện tại'),
    newPassword: z
      .string()
      .min(8, 'Mật khẩu tối thiểu 8 ký tự')
      .max(128, 'Mật khẩu tối đa 128 ký tự'),
    confirmPassword: z.string().min(1, 'Vui lòng nhập lại mật khẩu mới'),
  })
  .refine((values) => values.newPassword === values.confirmPassword, {
    path: ['confirmPassword'],
    message: 'Mật khẩu nhập lại không khớp',
  })
  .refine((values) => !values.newPassword || values.newPassword !== values.currentPassword, {
    path: ['newPassword'],
    message: 'Mật khẩu mới phải khác mật khẩu hiện tại',
  });

export type ChangePasswordFormValues = z.infer<typeof changePasswordSchema>;
