import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { Card } from '@/components/ui/card';

/** Khung một nhóm cài đặt: tiêu đề + mô tả ngắn, nội dung, hàng nút ở cuối. */
export default function ProfileSection({
  icon: Icon,
  title,
  description,
  footer,
  children,
}: {
  icon: LucideIcon;
  title: string;
  description: string;
  footer?: ReactNode;
  children: ReactNode;
}) {
  return (
    <Card className="flex flex-col gap-5 p-6">
      <div className="flex flex-col gap-1 border-b border-border pb-3">
        <div className="flex items-center gap-2">
          <Icon className="h-5 w-5 text-muted-foreground" />
          <h2 className="text-card-title text-foreground">{title}</h2>
        </div>
        <p className="text-xs text-muted-foreground">{description}</p>
      </div>
      {children}
      {footer && <div className="flex flex-wrap items-center justify-end gap-3">{footer}</div>}
    </Card>
  );
}
