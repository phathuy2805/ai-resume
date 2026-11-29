import { apiClient } from '@/lib/axios';
import { authTransport } from '@/lib/authTransport';
import { acceptRefreshedToken, getSessionVersion } from '@/lib/tokenStore';
import {
  parseAuthResult,
  parseUserProfile,
  runSessionChange,
  staleSessionError,
} from '@/lib/session';
import { clearSessionQueries, queryClient } from '@/lib/queryClient';
import type { ApiResponse } from '@/types/api';
import type {
  AuthResponse,
  AuthResult,
  ChangePasswordRequest,
  ForgotPasswordRequest,
  LoginRequest,
  MessageResponse,
  ResetPasswordRequest,
  UpdateProfileRequest,
  RegisterRequest,
  RegisterResponse,
  LogoutResponse,
  UserProfile,
} from '@/types/auth';
import { unwrap } from './response';

export { refreshSession, refreshSession as refresh } from '@/lib/session';
function clearSessionCache() {
  clearSessionQueries(queryClient);
}
export function login(body: LoginRequest): Promise<AuthResult> {
  const task = runSessionChange(async (version) => {
    const { data } = await authTransport.post<ApiResponse<AuthResponse>>('/auth/login', body);
    if (version !== getSessionVersion()) throw staleSessionError(version);
    const result = parseAuthResult(data);
    acceptRefreshedToken(result.accessToken, version);
    return result;
  });
  clearSessionCache();
  return task;
}
export function register(body: RegisterRequest): Promise<RegisterResponse> {
  const task = runSessionChange(async (version) => {
    const { data } = await authTransport.post<ApiResponse<RegisterResponse>>(
      '/auth/register',
      body,
    );
    if (version !== getSessionVersion()) throw staleSessionError(version);
    // BE sets the cookie but returns only the profile. Do not invent an access
    // token or couple successful account creation to a second network request.
    return parseUserProfile(unwrap(data));
  });
  clearSessionCache();
  return task;
}
export async function getMe(signal?: AbortSignal): Promise<UserProfile> {
  return unwrap((await apiClient.get<ApiResponse<UserProfile>>('/auth/me', { signal })).data);
}
/** Cập nhật từng phần họ tên / số điện thoại / giới thiệu. */
export async function updateProfile(body: UpdateProfileRequest): Promise<UserProfile> {
  return parseUserProfile(
    unwrap((await apiClient.patch<ApiResponse<UserProfile>>('/auth/me', body)).data),
  );
}
/** Tải lên / thay ảnh đại diện (JPG, PNG, WebP tối đa 2MB). */
export async function uploadAvatar(file: File): Promise<UserProfile> {
  const body = new FormData();
  body.append('file', file);
  return parseUserProfile(
    unwrap((await apiClient.post<ApiResponse<UserProfile>>('/auth/me/avatar', body)).data),
  );
}
export async function deleteAvatar(): Promise<UserProfile> {
  return parseUserProfile(
    unwrap((await apiClient.delete<ApiResponse<UserProfile>>('/auth/me/avatar')).data),
  );
}
/**
 * Đổi mật khẩu. BE thu hồi mọi refresh token cũ (các thiết bị khác bị đăng xuất) và đặt
 * refresh cookie mới cho thiết bị này; access token hiện tại vẫn dùng được nên không cần đăng nhập lại.
 */
export async function changePassword(body: ChangePasswordRequest): Promise<MessageResponse> {
  return unwrap(
    (await apiClient.patch<ApiResponse<MessageResponse>>('/auth/change-password', body)).data,
  );
}
/** Gửi mã OTP về email. BE luôn trả cùng một thông báo dù email có tồn tại hay không. */
export async function forgotPassword(body: ForgotPasswordRequest): Promise<MessageResponse> {
  return unwrap(
    (await authTransport.post<ApiResponse<MessageResponse>>('/auth/forgot-password', body)).data,
  );
}
/** Đặt lại mật khẩu bằng OTP. BE thu hồi mọi phiên đăng nhập và xoá refresh cookie. */
export async function resetPassword(body: ResetPasswordRequest): Promise<MessageResponse> {
  return unwrap(
    (await authTransport.post<ApiResponse<MessageResponse>>('/auth/reset-password', body)).data,
  );
}
export function logout(): Promise<LogoutResponse> {
  const task = runSessionChange(async () =>
    unwrap((await authTransport.post<ApiResponse<LogoutResponse>>('/auth/logout', {})).data),
  );
  // Clear locally immediately, even if the HTTP logout subsequently fails.
  clearSessionCache();
  return task;
}
