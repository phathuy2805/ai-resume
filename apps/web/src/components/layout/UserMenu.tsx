import { BriefcaseBusiness, ChevronDown, LogOut, UserRound } from 'lucide-react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { useState } from 'react';
import { toast } from 'sonner';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import UserAvatar from '@/components/common/UserAvatar';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { useAuth } from '@/providers/auth-context';
import { notifyError } from '@/lib/errorUtils';
import { candidateLoginUrl } from '@/lib/loginRedirect';

/** Avatar + name trigger with sign-out, or Login / Register actions for guests. */
export default function UserMenu({ showDetails = true }: { showDetails?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const session = useCurrentUser();
  const { logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const user = session.user;
  if (session.isLoading) return <span className="text-xs text-[#6B7280]">Đang tải…</span>;
  if (session.error) {
    return (
      <button
        type="button"
        className="text-xs font-medium text-[#6B7280] hover:text-[#111827]"
        onClick={() => void session.retry()}
      >
        Thử lại tài khoản
      </button>
    );
  }
  if (!user) {
    const loginHref =
      location.pathname.startsWith('/candidate/')
        ? candidateLoginUrl(location.pathname + location.search)
        : '/login';
    return (
      <div className="flex items-center gap-2">
        <Link
          className="rounded-lg px-3 py-1.5 text-[13px] font-medium text-[#111827] transition-colors hover:bg-[#F3F4F6]"
          to={loginHref}
        >
          Đăng nhập
        </Link>
        <Link
          className="hidden rounded-lg bg-primary px-3.5 py-1.5 text-[13px] font-medium text-white transition-colors hover:bg-primary/90 sm:inline-flex"
          to="/register"
        >
          Đăng ký
        </Link>
      </div>
    );
  }
  const signOut = async () => {
    if (leaving) return;
    setLeaving(true);
    try {
      await logout();
      toast.success('Đăng xuất thành công');
    } catch (error) {
      notifyError(error);
    } finally {
      navigate('/login', { replace: true });
      setLeaving(false);
    }
  };
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label="Tài khoản"
        className="flex items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-[#F3F4F6]"
      >
        <UserAvatar
          fullName={user.fullName}
          avatarUrl={user.avatarUrl}
          className="h-8 w-8 text-xs"
        />
        {showDetails && (
          <>
            <span className="hidden min-w-0 max-w-[180px] flex-col md:flex">
              <span className="truncate text-xs font-medium leading-tight text-[#111827]">
                {user.fullName}
              </span>
              <span className="truncate text-[11px] leading-tight text-[#6B7280]">
                {user.email}
              </span>
            </span>
            <ChevronDown className="mr-0.5 hidden h-4 w-4 shrink-0 text-[#6B7280] md:block" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <div className={showDetails ? 'md:hidden' : undefined}>
          <div className="px-3 py-1.5">
            <div className="text-sm font-medium text-[#111827]">{user.fullName}</div>
            <div className="text-xs text-[#6B7280]">{user.email}</div>
          </div>
          <DropdownMenuSeparator />
        </div>
        {user.role === 'HR' && (
          <DropdownMenuItem onClick={() => void navigate('/hr/jobs')}>
            <BriefcaseBusiness />
            Quản trị tuyển dụng
          </DropdownMenuItem>
        )}
        <DropdownMenuItem
          onClick={() => void navigate(user.role === 'HR' ? '/hr/account' : '/candidate/account')}
        >
          <UserRound />
          Tài khoản
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem onClick={() => void signOut()}>
          <LogOut />
          Đăng xuất
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
