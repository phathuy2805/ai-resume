import { useRef, type ChangeEvent } from 'react';
import { ImageUp, Loader2, Trash2 } from 'lucide-react';
import { toast } from 'sonner';
import UserAvatar from '@/components/common/UserAvatar';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { useDeleteAvatar, useUploadAvatar } from '@/hooks/useProfile';
import { formatDate } from '@/lib/format';
import type { Role, UserProfile } from '@/types/auth';

const ACCEPTED_TYPES = ['image/png', 'image/jpeg', 'image/webp'];
const MAX_SIZE_BYTES = 2 * 1024 * 1024;

const ROLE_LABELS: Record<Role, string> = {
  HR: 'Nhà tuyển dụng',
  CANDIDATE: 'Ứng viên',
  ADMIN: 'Quản trị viên',
};

/** Ảnh được lưu ngay khi chọn file (không chờ nút "Lưu thay đổi" của form thông tin). */
export default function AvatarCard({ user }: { user: UserProfile }) {
  const inputRef = useRef<HTMLInputElement>(null);
  const upload = useUploadAvatar();
  const remove = useDeleteAvatar();
  const busy = upload.isPending || remove.isPending;

  const handleFile = (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = ''; // cho phép chọn lại cùng một file
    if (!file) return;
    if (!ACCEPTED_TYPES.includes(file.type)) {
      toast.error('Ảnh đại diện chỉ hỗ trợ định dạng JPG, PNG hoặc WebP');
      return;
    }
    if (file.size > MAX_SIZE_BYTES) {
      toast.error('Ảnh đại diện có dung lượng tối đa 2MB');
      return;
    }
    upload.mutate(file, { onSuccess: () => toast.success('Đã cập nhật ảnh đại diện') });
  };

  const handleRemove = () =>
    remove.mutate(undefined, { onSuccess: () => toast.success('Đã xoá ảnh đại diện') });

  return (
    <Card className="flex flex-col gap-5 p-6 sm:flex-row sm:items-center">
      <div className="relative shrink-0 self-start sm:self-auto">
        <UserAvatar
          fullName={user.fullName}
          avatarUrl={user.avatarUrl}
          className="h-20 w-20 text-xl shadow-sm ring-1 ring-border"
        />
        {busy && (
          <span className="absolute inset-0 flex items-center justify-center rounded-full bg-white/70">
            <Loader2 className="h-6 w-6 animate-spin text-primary" />
          </span>
        )}
      </div>
      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <h2 className="truncate text-card-title text-foreground">{user.fullName}</h2>
          <Badge variant="secondary">{ROLE_LABELS[user.role]}</Badge>
        </div>
        <p className="mt-0.5 truncate text-sm text-muted-foreground">{user.email}</p>
        <p className="mt-0.5 text-xs text-muted-foreground">
          Tham gia từ {formatDate(user.createdAt)} · Ảnh PNG, JPG hoặc WebP, tối đa 2MB
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" onClick={() => inputRef.current?.click()} disabled={busy}>
            <ImageUp />
            {upload.isPending ? 'Đang tải lên…' : user.avatarUrl ? 'Đổi ảnh' : 'Tải ảnh lên'}
          </Button>
          {user.avatarUrl && (
            <Button size="sm" variant="outline" onClick={handleRemove} disabled={busy}>
              <Trash2 />
              Xoá ảnh
            </Button>
          )}
        </div>
      </div>
      <input
        ref={inputRef}
        type="file"
        accept={ACCEPTED_TYPES.join(',')}
        className="hidden"
        aria-label="Chọn ảnh đại diện"
        onChange={handleFile}
      />
    </Card>
  );
}
