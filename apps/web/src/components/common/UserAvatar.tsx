import { useState } from 'react';
import { initials } from '@/lib/format';
import { cn } from '@/lib/utils';

/**
 * Ảnh đại diện người dùng; chưa có ảnh hoặc ảnh lỗi (presigned URL hết hạn) thì hiện chữ cái đầu.
 * Đặt `key={avatarUrl}` ở nơi dùng nếu cần thử tải lại khi URL đổi.
 */
export default function UserAvatar({
  fullName,
  avatarUrl,
  className,
}: {
  fullName: string;
  avatarUrl?: string | null;
  className?: string;
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null);
  const base = cn(
    'flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-primary font-semibold text-primary-foreground',
    className,
  );
  if (avatarUrl && failedUrl !== avatarUrl) {
    return (
      <span className={base}>
        <img
          src={avatarUrl}
          alt={`Ảnh đại diện của ${fullName}`}
          className="h-full w-full object-cover"
          onError={() => setFailedUrl(avatarUrl)}
        />
      </span>
    );
  }
  return (
    <span className={base} aria-hidden="true">
      {initials(fullName) || '?'}
    </span>
  );
}
