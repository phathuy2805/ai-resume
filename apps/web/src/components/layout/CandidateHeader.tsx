import { useState } from 'react';
import { HelpCircle, Menu } from 'lucide-react';
import { Link, useLocation } from 'react-router-dom';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetTrigger } from '@/components/ui/sheet';
import BrandLogo from '@/components/common/BrandLogo';
import UserMenu from '@/components/layout/UserMenu';
import { useCurrentUser } from '@/hooks/useCurrentUser';
import { cn } from '@/lib/utils';

interface HeaderLink {
  to: string;
  label: string;
  match: (pathname: string) => boolean;
}

const PUBLIC_LINKS: HeaderLink[] = [
  {
    to: '/',
    label: 'Về công ty',
    match: (pathname) => pathname === '/' || pathname === '/company',
  },
  {
    to: '/candidate/jobs',
    label: 'Việc làm',
    match: (pathname) => pathname.startsWith('/candidate/jobs'),
  },
];

const CANDIDATE_ONLY_LINK: HeaderLink = {
  to: '/candidate/applications',
  label: 'Hồ sơ của tôi',
  match: (pathname) =>
    pathname.startsWith('/candidate/applications') || pathname.startsWith('/candidate/interviews'),
};

const HR_PORTAL_LINK: HeaderLink = {
  to: '/hr/jobs',
  label: 'Quản trị tuyển dụng',
  match: (pathname) => pathname.startsWith('/hr'),
};

const TOUR_TARGET_BY_PATH: Record<string, string> = {
  '/': 'candidate-nav-company',
  '/candidate/jobs': 'candidate-nav-jobs',
  '/candidate/applications': 'candidate-nav-applications',
};

export default function CandidateHeader({ onStartTour }: { onStartTour?: () => void }) {
  const [menuOpen, setMenuOpen] = useState(false);
  const { pathname } = useLocation();
  const { user } = useCurrentUser();

  const links: HeaderLink[] =
    user?.role === 'CANDIDATE'
      ? [...PUBLIC_LINKS, CANDIDATE_ONLY_LINK]
      : user?.role === 'HR'
        ? [...PUBLIC_LINKS, HR_PORTAL_LINK]
        : PUBLIC_LINKS;

  return (
    <header className="sticky top-0 z-40 border-b border-border/80 bg-white/75 backdrop-blur-md">
      <div className="mx-auto flex h-16 w-full max-w-[1200px] items-center justify-between px-4 md:px-8">
        <div className="flex h-full items-center gap-8">
          <Link to="/" aria-label="Trang chủ công ty">
            <BrandLogo />
          </Link>
          <nav aria-label="Điều hướng chính" className="hidden h-full items-center gap-6 md:flex">
            {links.map(({ to, label, match }) => {
              const active = match(pathname);
              return (
                <Link
                  key={to}
                  to={to}
                  data-tour={TOUR_TARGET_BY_PATH[to]}
                  aria-current={active ? 'page' : undefined}
                  className={cn(
                    'relative flex h-full items-center text-[14px] font-medium transition-colors',
                    active
                      ? 'text-[#111827] after:absolute after:inset-x-0 after:bottom-0 after:h-[2px] after:bg-primary'
                      : 'text-[#6B7280] hover:text-[#111827]',
                  )}
                >
                  {label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2">
          {user?.role === 'CANDIDATE' && onStartTour && (
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={onStartTour}
              className="hidden gap-1.5 text-muted-foreground hover:text-foreground sm:inline-flex"
            >
              <HelpCircle className="h-4 w-4" />
              Hướng dẫn
            </Button>
          )}
          <div data-tour="candidate-user-menu">
            <UserMenu />
          </div>
          <Sheet open={menuOpen} onOpenChange={setMenuOpen}>
            <SheetTrigger
              className="rounded-lg p-2 text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827] md:hidden"
              aria-label="Mở menu"
            >
              <Menu className="h-5 w-5" />
            </SheetTrigger>
            <SheetContent side="right" className="w-64">
              <nav aria-label="Điều hướng di động" className="mt-8 flex flex-col gap-1">
                {links.map(({ to, label, match }) => {
                  const active = match(pathname);
                  return (
                    <Link
                      key={to}
                      to={to}
                      onClick={() => setMenuOpen(false)}
                      aria-current={active ? 'page' : undefined}
                      className={cn(
                        'rounded-lg px-3 py-2 text-sm font-medium transition-colors',
                        active
                          ? 'bg-[#F3F4F6] text-[#111827]'
                          : 'text-[#6B7280] hover:bg-[#F3F4F6] hover:text-[#111827]',
                      )}
                    >
                      {label}
                    </Link>
                  );
                })}
                {!user && (
                  <div className="mt-4 flex flex-col gap-2 border-t border-[#E5E7EB] pt-4">
                    <Link
                      to="/login"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg border border-[#E5E7EB] px-3 py-2 text-center text-sm font-medium text-[#111827]"
                    >
                      Đăng nhập
                    </Link>
                    <Link
                      to="/register"
                      onClick={() => setMenuOpen(false)}
                      className="rounded-lg bg-primary px-3 py-2 text-center text-sm font-medium text-white"
                    >
                      Đăng ký
                    </Link>
                  </div>
                )}
              </nav>
            </SheetContent>
          </Sheet>
        </div>
      </div>
    </header>
  );
}
