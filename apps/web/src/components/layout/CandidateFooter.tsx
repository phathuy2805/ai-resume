import { Link } from 'react-router-dom';
import { useCompany } from '@/hooks/useCompany';

export default function CandidateFooter() {
  const { data: company } = useCompany();
  return (
    <footer className="border-t border-border/80 bg-white/70 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-[1200px] flex-col items-start justify-between gap-3 px-4 py-6 text-xs text-[#6B7280] sm:flex-row sm:items-center md:px-8">
        <span className="tabular-nums">
          © {new Date().getFullYear()} {company?.name ?? 'HireFlow'} · Vận hành bởi HireFlow
        </span>
        <nav aria-label="Liên kết chân trang" className="flex items-center gap-5">
          <Link to="/" className="transition-colors hover:text-[#111827]">
            Về công ty
          </Link>
          <Link to="/candidate/jobs" className="transition-colors hover:text-[#111827]">
            Việc làm
          </Link>
        </nav>
      </div>
    </footer>
  );
}
