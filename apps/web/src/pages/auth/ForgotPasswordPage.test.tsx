import { afterEach, describe, expect, it, vi } from 'vitest';
import type { InternalAxiosRequestConfig } from 'axios';
import { QueryClientProvider } from '@tanstack/react-query';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { authTransport } from '@/lib/authTransport';
import { createQueryClient } from '@/lib/queryClient';
import ForgotPasswordPage from './ForgotPasswordPage';

vi.mock('sonner', () => ({ toast: { error: vi.fn(), success: vi.fn() } }));

type Reply = { status: number; body: unknown };
const ok = (message: string): Reply => ({ status: 200, body: { data: { message } } });
const fail = (status: number, code: string, message: string): Reply => ({
  status,
  body: { statusCode: status, code, message },
});

const originalAdapter = authTransport.defaults.adapter;
afterEach(() => {
  cleanup();
  vi.clearAllMocks();
  authTransport.defaults.adapter = originalAdapter;
});

function LoginProbe() {
  const location = useLocation();
  const state = location.state as { passwordResetEmail?: string } | null;
  return <p>login:{state?.passwordResetEmail}</p>;
}

/** replies: hàng đợi phản hồi theo URL, lấy lần lượt cho mỗi request. */
function mount(replies: Record<string, Reply[]>) {
  const calls: { url?: string; body: unknown }[] = [];
  authTransport.defaults.adapter = async (config: InternalAxiosRequestConfig) => {
    const body: unknown = typeof config.data === 'string' ? JSON.parse(config.data) : config.data;
    calls.push({ url: config.url, body });
    const reply = replies[config.url ?? '']?.shift() ?? ok('ok');
    if (reply.status >= 400) {
      throw Object.assign(new Error('Request failed'), {
        isAxiosError: true,
        config,
        response: {
          status: reply.status,
          data: reply.body,
          config,
          statusText: 'Error',
          headers: {},
        },
      });
    }
    return { config, data: reply.body, status: reply.status, statusText: 'OK', headers: {} };
  };
  render(
    <QueryClientProvider client={createQueryClient()}>
      <MemoryRouter initialEntries={['/forgot-password']}>
        <Routes>
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/login" element={<LoginProbe />} />
        </Routes>
      </MemoryRouter>
    </QueryClientProvider>,
  );
  return calls;
}

async function requestOtp(email = 'an@hireflow.vn') {
  fireEvent.change(screen.getByLabelText('Email'), { target: { value: email } });
  fireEvent.click(screen.getByRole('button', { name: /Gửi mã xác nhận/ }));
  await screen.findByRole('heading', { name: 'Nhập mã xác nhận' });
}

function fillReset(otp: string, password = 'matkhaumoi123') {
  fireEvent.change(screen.getByLabelText('Mã xác nhận'), { target: { value: otp } });
  fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: password } });
  fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu mới'), {
    target: { value: password },
  });
  fireEvent.click(screen.getByRole('button', { name: /Đặt lại mật khẩu/ }));
}

describe('ForgotPasswordPage', () => {
  it('gửi OTP, đặt lại mật khẩu rồi chuyển về đăng nhập kèm email', async () => {
    const calls = mount({});
    await requestOtp();
    expect(calls[0]).toEqual({ url: '/auth/forgot-password', body: { email: 'an@hireflow.vn' } });
    expect(screen.getByText('an@hireflow.vn')).toBeTruthy();

    // Dán mã có khoảng trắng: chỉ giữ chữ số.
    fillReset('12 34 56');
    expect(await screen.findByText('login:an@hireflow.vn')).toBeTruthy();
    expect(calls[1]).toEqual({
      url: '/auth/reset-password',
      body: { email: 'an@hireflow.vn', otp: '123456', newPassword: 'matkhaumoi123' },
    });
  });

  it('báo lỗi ở ô mã khi OTP sai hoặc hết hạn', async () => {
    mount({
      '/auth/reset-password': [
        fail(400, 'OTP_INVALID_OR_EXPIRED', 'Mã OTP không đúng hoặc đã hết hạn'),
      ],
    });
    await requestOtp();
    fillReset('000000');
    expect(await screen.findByText('Mã OTP không đúng hoặc đã hết hạn')).toBeTruthy();
    expect(screen.getByLabelText('Mã xác nhận').getAttribute('aria-invalid')).toBe('true');
  });

  it('khoá form khi nhập sai quá nhiều lần', async () => {
    mount({
      '/auth/reset-password': [
        fail(400, 'OTP_TOO_MANY_ATTEMPTS', 'Bạn đã nhập sai mã OTP quá nhiều lần.'),
      ],
    });
    await requestOtp();
    fillReset('111111');
    expect(await screen.findByText('Bạn đã nhập sai mã OTP quá nhiều lần.')).toBeTruthy();
    expect(
      (screen.getByRole('button', { name: /Đặt lại mật khẩu/ }) as HTMLButtonElement).disabled,
    ).toBe(true);
    expect((screen.getByLabelText('Mã xác nhận') as HTMLInputElement).disabled).toBe(true);
  });

  it('kiểm tra mã và mật khẩu nhập lại trước khi gọi API', async () => {
    const calls = mount({});
    await requestOtp();
    fireEvent.change(screen.getByLabelText('Mã xác nhận'), { target: { value: '123' } });
    fireEvent.change(screen.getByLabelText('Mật khẩu mới'), { target: { value: 'matkhaumoi123' } });
    fireEvent.change(screen.getByLabelText('Nhập lại mật khẩu mới'), {
      target: { value: 'khac12345' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Đặt lại mật khẩu/ }));
    expect(await screen.findByText('Mã OTP gồm 6 chữ số')).toBeTruthy();
    expect(screen.getByText('Mật khẩu nhập lại không khớp')).toBeTruthy();
    await waitFor(() => expect(calls).toHaveLength(1));
  });

  it('tự điền sẵn email đã nhập/đăng ký khi chuyển từ trang đăng nhập sang quên mật khẩu', () => {
    render(
      <QueryClientProvider client={createQueryClient()}>
        <MemoryRouter
          initialEntries={[{ pathname: '/forgot-password', state: { email: 'registered@hireflow.vn' } }]}
        >
          <Routes>
            <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          </Routes>
        </MemoryRouter>
      </QueryClientProvider>,
    );
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe(
      'registered@hireflow.vn',
    );
  });

  it('cho đổi email và giữ lại email đã nhập', async () => {
    mount({});
    await requestOtp('sai@hireflow.vn');
    fireEvent.click(screen.getByRole('button', { name: 'Đổi email' }));
    expect(((await screen.findByLabelText('Email')) as HTMLInputElement).value).toBe(
      'sai@hireflow.vn',
    );
  });
});
