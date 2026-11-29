import PageHeader from '@/components/common/PageHeader';
import AvatarCard from '@/components/profile/AvatarCard';
import ChangePasswordForm from '@/components/profile/ChangePasswordForm';
import ProfileInfoForm from '@/components/profile/ProfileInfoForm';
import { useAuth } from '@/providers/auth-context';

/** Trang "Tài khoản" dùng chung cho HR (/hr/account) và ứng viên (/candidate/account); route đã chặn khách. */
export default function ProfilePage() {
  const { user } = useAuth();
  if (!user) return null;

  return (
    <div className="mx-auto flex w-full max-w-[760px] flex-col gap-6">
      <PageHeader
        title="Tài khoản"
        description="Quản lý ảnh đại diện, thông tin liên hệ và mật khẩu đăng nhập của bạn."
      />
      <AvatarCard user={user} />
      <ProfileInfoForm user={user} />
      <ChangePasswordForm />
    </div>
  );
}
