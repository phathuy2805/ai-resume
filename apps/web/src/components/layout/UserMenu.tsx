import { ChevronDown, LogOut, UserRound } from 'lucide-react';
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

/** Avatar + name trigger with a sign-out item, shared by both portals. */
export default function UserMenu({ showDetails = true }: { showDetails?: boolean }) {
  const navigate = useNavigate();
  const location = useLocation();
  const session = useCurrentUser();
  const { logout } = useAuth();
  const [leaving, setLeaving] = useState(false);
  const user = session.user;
  if (session.isLoading) return <span className="text-sm">Đang tải tài khoản…</span>;
  if (session.error) return <button onClick={() => void session.retry()}>Thử lại tài khoản</button>;
  if (!user)
    return (
      <Link
        className="font-medium text-primary"
        to={candidateLoginUrl(location.pathname + location.search)}
      >
        Đăng nhập
      </Link>
    );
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
        className="flex items-center gap-2 rounded-lg p-1 text-left transition-colors hover:bg-slate-100"
      >
        <UserAvatar
          fullName={user.fullName}
          avatarUrl={user.avatarUrl}
          className="h-8 w-8 text-xs"
        />
        {showDetails && (
          <>
            <span className="hidden min-w-0 max-w-[180px] flex-col md:flex">
              <span className="truncate text-xs font-medium leading-tight text-foreground">
                {user.fullName}
              </span>
              <span className="truncate text-[11px] leading-tight text-muted-foreground">
                {user.email}
              </span>
            </span>
            <ChevronDown className="mr-0.5 hidden h-4 w-4 shrink-0 text-muted-foreground md:block" />
          </>
        )}
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <div className={showDetails ? 'md:hidden' : undefined}>
          <div className="px-3 py-1.5">
            <div className="text-sm font-medium text-foreground">{user.fullName}</div>
            <div className="text-xs text-muted-foreground">{user.email}</div>
          </div>
          <DropdownMenuSeparator />
        </div>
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
