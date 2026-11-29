import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { useState, type ReactNode } from 'react';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { toast } from 'sonner';
import { apiClient } from '@/lib/axios';
import { parseUserProfile } from '@/lib/session';
import { createQueryClient } from '@/lib/queryClient';
import { AuthContext, type AuthContextValue } from '@/providers/auth-context';
import type { UserProfile } from '@/types/auth';
import ProfilePage from './ProfilePage';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

const profile: UserProfile = {
  id: 'user-1',
  email: 'an@hireflow.vn',
  fullName: 'Nguyễn Văn An',
  role: 'CANDIDATE',
  createdAt: '2026-11-15T00:00:00.000Z',
  phone: '0901234567',
  bio: 'Giới thiệu cũ',
  avatarUrl: null,
};

type Call = { method?: string; url?: string; body?: unknown };
type Reply = { status: number; data: unknown };
let calls: Call[];
let reply: (call: Call) => Reply;

const originalAdapter = apiClient.defaults.adapter;
beforeEach(() => {
  calls = [];
  reply = ({ method, body }) =>
    method === 'patch'
      ? { status: 200, data: { data: { ...profile, ...(body as object) } } }
      : { status: 200, data: { data: profile } };
  apiClient.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const body =
      config.data instanceof FormData
        ? config.data
        : config.data
          ? (JSON.parse(config.data as string) as unknown)
          : undefined;
    const call = { method: config.method, url: config.url, body };
    calls.push(call);
    const response = reply(call);
    if (response.status >= 400) {
      throw Object.assign(new Error('Request failed'), {
        isAxiosError: true,
        config,
        response: { ...response, config, statusText: 'Bad Request', headers: {} },
      });
    }
    return { config, ...response, statusText: 'OK', headers: {} };
  };
});
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  apiClient.defaults.adapter = originalAdapter;
});

/** AuthProvider thật cần refresh/me; ở đây chỉ cần user + updateUser. */
function FakeAuth({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<UserProfile>(profile);
  const value: AuthContextValue = {
    user,
    isLoading: false,
    error: null,
    retry: async () => {},
    login: () => {},
    logout: async () => {},
    updateUser: setUser,
  };
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

function mount() {
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter>
        <FakeAuth>
          <ProfilePage />
        </FakeAuth>
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

const fill = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe('ProfilePage', () => {
  it('hiển thị thông tin hiện tại, email không sửa được, ảnh dự phòng là chữ cái đầu', () => {
    mount();
    expect((screen.getByLabelText(/Họ và tên/) as HTMLInputElement).value).toBe('Nguyễn Văn An');
    expect((screen.getByLabelText('Email') as HTMLInputElement).disabled).toBe(true);
    expect((screen.getByLabelText('Số điện thoại') as HTMLInputElement).value).toBe('0901234567');
    expect(screen.getAllByText('NA').length).toBeGreaterThan(0);
    expect(screen.getByText('13/500')).toBeTruthy();
  });

  it('chỉ gửi field đã sửa, để trống số điện thoại = xoá, rồi cập nhật tên trên trang', async () => {
    mount();
    fill('Họ và tên*', 'Nguyễn Văn Bình');
    fill('Số điện thoại', '   ');
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));

    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã lưu thông tin cá nhân'));
    expect(calls).toEqual([
      { method: 'patch', url: '/auth/me', body: { fullName: 'Nguyễn Văn Bình', phone: null } },
    ]);
    expect(screen.getByRole('heading', { name: 'Nguyễn Văn Bình' })).toBeTruthy();
  });

  it('báo lỗi số điện thoại sai định dạng mà không gọi API', async () => {
    mount();
    fill('Số điện thoại', 'abc');
    fireEvent.click(screen.getByRole('button', { name: /Lưu thay đổi/ }));
    expect(
      await screen.findByText('Số điện thoại chỉ gồm chữ số và các ký tự + ( ) - .'),
    ).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('đổi mật khẩu: lỗi mật khẩu hiện tại sai hiện ở đúng ô', async () => {
    reply = () => ({
      status: 400,
      data: {
        statusCode: 400,
        code: 'INVALID_CURRENT_PASSWORD',
        message: 'Mật khẩu hiện tại không đúng',
      },
    });
    mount();
    fill('Mật khẩu hiện tại*', 'saimatkhau');
    fill('Mật khẩu mới*', 'matkhaumoi123');
    fill('Nhập lại mật khẩu mới*', 'matkhaumoi123');
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu/ }));

    expect(await screen.findByText('Mật khẩu hiện tại không đúng')).toBeTruthy();
    expect(calls[0]).toEqual({
      method: 'patch',
      url: '/auth/change-password',
      body: { currentPassword: 'saimatkhau', newPassword: 'matkhaumoi123' },
    });
  });

  it('đổi mật khẩu thành công thì xoá trắng form', async () => {
    reply = () => ({ status: 200, data: { data: { message: 'Đổi mật khẩu thành công' } } });
    mount();
    fill('Mật khẩu hiện tại*', 'matkhaucu123');
    fill('Mật khẩu mới*', 'matkhaumoi123');
    fill('Nhập lại mật khẩu mới*', 'matkhaumoi123');
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu/ }));

    await waitFor(() =>
      expect(toast.success).toHaveBeenCalledWith(
        'Đã đổi mật khẩu. Các thiết bị khác đã được đăng xuất.',
      ),
    );
    expect((screen.getByLabelText('Mật khẩu hiện tại*') as HTMLInputElement).value).toBe('');
  });

  it('chặn mật khẩu mới trùng mật khẩu hiện tại ngay ở FE', async () => {
    mount();
    fill('Mật khẩu hiện tại*', 'matkhau123');
    fill('Mật khẩu mới*', 'matkhau123');
    fill('Nhập lại mật khẩu mới*', 'matkhau123');
    fireEvent.click(screen.getByRole('button', { name: /Đổi mật khẩu/ }));
    expect(await screen.findByText('Mật khẩu mới phải khác mật khẩu hiện tại')).toBeTruthy();
    expect(calls).toHaveLength(0);
  });

  it('từ chối ảnh quá 2MB trước khi tải lên', () => {
    mount();
    const big = new File([new Uint8Array(2 * 1024 * 1024 + 1)], 'a.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Chọn ảnh đại diện'), { target: { files: [big] } });
    expect(toast.error).toHaveBeenCalledWith('Ảnh đại diện có dung lượng tối đa 2MB');
    expect(calls).toHaveLength(0);
  });

  it('tải ảnh lên thì hiện ảnh mới', async () => {
    reply = () => ({
      status: 200,
      data: { data: { ...profile, avatarUrl: 'https://s3.example/avatar.png' } },
    });
    mount();
    const file = new File(['x'], 'a.png', { type: 'image/png' });
    fireEvent.change(screen.getByLabelText('Chọn ảnh đại diện'), { target: { files: [file] } });
    await waitFor(() => expect(toast.success).toHaveBeenCalledWith('Đã cập nhật ảnh đại diện'));
    expect(calls[0].url).toBe('/auth/me/avatar');
    expect(calls[0].body).toBeInstanceOf(FormData);
    expect(screen.getByAltText('Ảnh đại diện của Nguyễn Văn An').getAttribute('src')).toBe(
      'https://s3.example/avatar.png',
    );
  });
});

describe('parseUserProfile', () => {
  it('giữ phone, bio, avatarUrl và đổi chuỗi rỗng / thiếu thành null', () => {
    const base = { id: 'u', email: 'a@b.vn', fullName: 'A', role: 'HR', createdAt: 'x' };
    expect(parseUserProfile({ ...base, phone: '0901', bio: '', avatarUrl: 'https://img' })).toEqual(
      { ...base, phone: '0901', bio: null, avatarUrl: 'https://img' },
    );
    expect(parseUserProfile(base)).toEqual({ ...base, phone: null, bio: null, avatarUrl: null });
  });
});
