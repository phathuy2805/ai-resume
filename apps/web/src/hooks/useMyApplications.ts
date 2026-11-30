import { useQuery } from '@tanstack/react-query';
import { getMyApplications } from '@/api/applications';
import { queryKeys } from '@/api/queryKeys';
import { ApiError } from '@/types/api';

export async function fetchMyApplications(signal?: AbortSignal) {
  const rows = await getMyApplications(signal);
  if (
    !Array.isArray(rows) ||
    rows.some((row) => !row || typeof row.id !== 'string' || typeof row.job?.id !== 'string')
  ) {
    throw new ApiError('Không đọc được trạng thái hồ sơ. Vui lòng thử lại.', { kind: 'contract' });
  }
  return rows;
}
const FINAL_STATUSES = new Set(['PASSED', 'FAILED', 'REJECTED']);

export function useMyApplications(userId?: string) {
  return useQuery({
    queryKey: queryKeys.applications.mine(userId),
    queryFn: ({ signal }) => fetchMyApplications(signal),
    enabled: !!userId,
    meta: { errorMode: 'local' },
    refetchOnWindowFocus: true,
    // Tự động đồng bộ trạng thái mỗi 5 giây khi còn hồ sơ đang xử lý (để HR duyệt/loại xong ứng viên thấy ngay không cần F5).
    refetchInterval: (query) => {
      if (query.state.error) return false;
      const rows = query.state.data;
      if (!rows || rows.length === 0) return false;
      return rows.some((row) => !FINAL_STATUSES.has(row.status)) ? 5000 : false;
    },
  });
}
