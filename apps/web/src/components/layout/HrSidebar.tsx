import { Link, useLocation } from 'react-router-dom';
import BrandLogo from '@/components/common/BrandLogo';
import { getActiveHrLink, hrLinkGroups, hrLinks } from '@/components/layout/hrLinks';
import { cn } from '@/lib/utils';

export default function HrSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const { pathname } = useLocation();
  const activeTo = getActiveHrLink(pathname)?.to;

  return (
    <aside className="flex h-full w-60 shrink-0 flex-col border-r border-border/80 bg-white/75 backdrop-blur-md">
      <Link
        to="/hr/jobs"
        onClick={onNavigate}
        className="flex h-14 items-center border-b border-border px-6"
      >
        <BrandLogo />
      </Link>
      <div className="flex flex-col gap-5 p-4">
        {hrLinkGroups.map((group) => (
          <div key={group.id}>
            <div className="px-2 pb-1 text-xs uppercase tracking-wider text-muted-foreground">
              {group.label}
            </div>
            <nav className="flex flex-col gap-1">
              {hrLinks
                .filter((link) => link.group === group.id)
                .map(({ to, label, icon: Icon }) => {
                  // Tự tính active vì "Ứng viên" nằm ở /hr/jobs/:jobId/candidates, NavLink chỉ so tiền tố của `to`.
                  const isActive = to === activeTo;
                  return (
                    <Link
                      key={to}
                      to={to}
                      onClick={onNavigate}
                      aria-current={isActive ? 'page' : undefined}
                      className={cn(
                        'flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-[13.5px] font-medium transition-colors',
                        isActive
                          ? 'bg-[#F3F4F6] text-[#111827]'
                          : 'text-[#6B7280] hover:bg-[#F3F4F6]/70 hover:text-[#111827]',
                      )}
                    >
                      <Icon
                        className={cn('h-4 w-4', isActive ? 'text-primary' : 'text-[#6B7280]')}
                      />
                      {label}
                    </Link>
                  );
                })}
            </nav>
          </div>
        ))}
      </div>
    </aside>
  );
}
