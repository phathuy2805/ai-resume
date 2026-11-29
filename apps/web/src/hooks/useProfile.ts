import { useMutation } from '@tanstack/react-query';
import { changePassword, deleteAvatar, updateProfile, uploadAvatar } from '@/api/auth';
import { useAuth } from '@/providers/auth-context';

/** Profile nằm trong AuthProvider (không phải cache React Query): ghi thẳng vào đó để menu cập nhật ngay. */

/** errorMode local: form tự hiển thị lỗi (400 → dưới từng field, lỗi khác → toast qua handleFormError). */
export function useUpdateProfile() {
  const { updateUser } = useAuth();
  return useMutation({
    mutationFn: updateProfile,
    onSuccess: updateUser,
    meta: { errorMode: 'local' },
  });
}

export function useUploadAvatar() {
  const { updateUser } = useAuth();
  return useMutation({ mutationFn: uploadAvatar, onSuccess: updateUser });
}

export function useDeleteAvatar() {
  const { updateUser } = useAuth();
  return useMutation({ mutationFn: deleteAvatar, onSuccess: updateUser });
}

export function useChangePassword() {
  return useMutation({ mutationFn: changePassword, meta: { errorMode: 'local' } });
}
