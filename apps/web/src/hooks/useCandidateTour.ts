import { driver, type DriveStep } from 'driver.js';
import 'driver.js/dist/driver.css';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getJobs } from '@/api/jobs';
import { useCurrentUser } from '@/hooks/useCurrentUser';

const TOUR_STORAGE_KEY = 'hireflow_candidate_tour_done';

function waitForElement(selector: string, timeoutMs = 2000): Promise<boolean> {
  return new Promise((resolve) => {
    const start = Date.now();
    const check = () => {
      if (document.querySelector(selector)) {
        resolve(true);
        return;
      }
      if (Date.now() - start >= timeoutMs) {
        resolve(false);
        return;
      }
      requestAnimationFrame(check);
    };
    check();
  });
}

export function useCandidateTour() {
  const navigate = useNavigate();
  const { user } = useCurrentUser();
  const isCandidate = user?.role === 'CANDIDATE';
  const activeDriverRef = useRef<ReturnType<typeof driver> | null>(null);
  const [showPrompt, setShowPrompt] = useState(false);
  const [isTourActive, setIsTourActive] = useState(false);

  const startTour = useCallback(() => {
    if (!isCandidate) return;
    setShowPrompt(false);
    activeDriverRef.current?.destroy();

    const steps: DriveStep[] = [
      {
        element: '[data-tour="candidate-nav-jobs"]',
        popover: {
          title: '1. Danh sách Việc làm',
          description:
            'Tại đây bạn có thể lọc các vị trí đang mở. Bấm <strong>Tiếp theo</strong> để mở thử tin tuyển dụng đầu tiên và xem cách nộp CV.',
          side: 'bottom',
          align: 'start',
          onNextClick: async (_el, _step, { driver: d }) => {
            try {
              const res = await getJobs({ page: 1, limit: 1 });
              const firstJob = res.data[0];
              if (firstJob) {
                navigate(`/candidate/jobs/${firstJob.id}`);
                await waitForElement('[data-tour="candidate-job-skills"]');
              } else {
                navigate('/candidate/jobs');
              }
            } catch {
              navigate('/candidate/jobs');
            }
            d.moveNext();
          },
        },
      },
      {
        element: '[data-tour="candidate-job-skills"]',
        popover: {
          title: '2. Kiểm tra Kỹ năng yêu cầu',
          description:
            'Đối chiếu CV của bạn với <strong>Kỹ năng bắt buộc</strong> và <strong>Kỹ năng ưu tiên</strong>. AI sẽ dùng chính danh sách này để chấm điểm Vòng 1.',
          side: 'top',
          align: 'start',
        },
      },
      {
        element: '[data-tour="candidate-apply-card"]',
        popover: {
          title: '3. Nộp CV PDF (Vòng 1)',
          description:
            'Tải lên file CV PDF ngay tại khung này. Hệ thống sẽ tự động phân tích CV, chấm điểm độ phù hợp và gửi hồ sơ cho HR duyệt.',
          side: 'left',
          align: 'start',
          onNextClick: async (_el, _step, { driver: d }) => {
            navigate('/candidate/applications?tourPreview=1');
            await waitForElement('[data-tour="tour-app-stage1"]');
            d.moveNext();
          },
        },
      },
      {
        element: '[data-tour="tour-app-stage1"]',
        popover: {
          title: '4. Vòng 1 — Chờ duyệt & Khi bị từ chối',
          description:
            '<div class="space-y-1.5">' +
            '<p>Sau khi nộp CV, hồ sơ ở Vòng 1 có 2 trường hợp:</p>' +
            '<ul class="list-disc pl-4 space-y-1">' +
            '<li><strong>Đang xét duyệt:</strong> HR xem điểm AI trước khi quyết định.</li>' +
            '<li><strong>Từ chối:</strong> Nếu chưa phù hợp, thẻ sẽ hiện trạng thái đỏ kèm lý do từ HR.</li>' +
            '</ul>' +
            '</div>',
          side: 'top',
          align: 'start',
        },
      },
      {
        element: '[data-tour="tour-app-invited"]',
        popover: {
          title: '5. Vòng 2 — Được mời phỏng vấn AI',
          description:
            'Khi HR bấm <strong>Duyệt</strong> Vòng 1, trạng thái chuyển sang <strong>Đã mời phỏng vấn</strong> và hiện nút <strong>Vào phỏng vấn</strong> để bạn bước vào phòng phỏng vấn AI.',
          side: 'top',
          align: 'start',
          onNextClick: async (_el, _step, { driver: d }) => {
            navigate('/candidate/interviews/tour-demo');
            await waitForElement('[data-tour="tour-interview-question"]');
            d.moveNext();
          },
        },
      },
      {
        element: '[data-tour="tour-interview-question"]',
        popover: {
          title: '6. Phòng Phỏng vấn AI — Câu hỏi',
          description:
            'AI hiển thị câu hỏi theo từng lượt, có đồng hồ đếm ngược và tự động đọc câu hỏi (bấm <strong>Nghe lại</strong> nếu cần).',
          side: 'bottom',
          align: 'start',
        },
      },
      {
        element: '[data-tour="tour-interview-answer"]',
        popover: {
          title: '7. Trả lời câu hỏi',
          description:
            'Bạn có thể <strong>Ghi âm giọng nói</strong> (hệ thống tự chuyển thành văn bản) hoặc chọn <strong>Nhập chữ</strong> để trả lời câu hỏi trong thời gian quy định.',
          side: 'top',
          align: 'start',
          onNextClick: async (_el, _step, { driver: d }) => {
            navigate('/candidate/applications?tourPreview=1');
            await waitForElement('[data-tour="tour-app-results"]');
            d.moveNext();
          },
        },
      },
      {
        element: '[data-tour="tour-app-results"]',
        popover: {
          title: '8. Kết quả cuối cùng (Đạt / Không đạt)',
          description:
            'Sau khi hoàn tất phỏng vấn và HR chốt quyết định, bước cuối cùng tại <strong>Hồ sơ của tôi</strong> sẽ hiển thị kết quả <strong>Đạt</strong> hoặc <strong>Không đạt</strong> kèm nút <strong>Xem chi tiết kết quả</strong>.',
          side: 'top',
          align: 'start',
        },
      },
    ];

    const instance = driver({
      showProgress: true,
      animate: true,
      allowClose: true,
      overlayOpacity: 0.45,
      stagePadding: 8,
      stageRadius: 16,
      nextBtnText: 'Tiếp theo →',
      prevBtnText: '← Quay lại',
      doneBtnText: 'Sẵn sàng!',
      progressText: 'Bước {{current}} / {{total}}',
      onDestroyed: () => {
        localStorage.setItem(TOUR_STORAGE_KEY, '1');
        setIsTourActive(false);
        if (activeDriverRef.current === instance) {
          activeDriverRef.current = null;
        }
        if (
          window.location.pathname.includes('/interviews/tour-demo') ||
          window.location.search.includes('tourPreview=1')
        ) {
          navigate('/candidate/applications', { replace: true });
        }
      },
      steps,
    });

    activeDriverRef.current = instance;
    setIsTourActive(true);
    instance.drive();
  }, [isCandidate, navigate]);

  const dismissPrompt = useCallback(() => {
    localStorage.setItem(TOUR_STORAGE_KEY, '1');
    setShowPrompt(false);
  }, []);

  const acceptPrompt = useCallback(() => {
    setShowPrompt(false);
    startTour();
  }, [startTour]);

  useEffect(() => {
    if (!isCandidate || localStorage.getItem(TOUR_STORAGE_KEY)) return;
    const timer = setTimeout(() => setShowPrompt(true), 450);
    return () => clearTimeout(timer);
  }, [isCandidate]);

  useEffect(() => {
    return () => {
      activeDriverRef.current?.destroy();
    };
  }, []);

  return { startTour, showPrompt, acceptPrompt, dismissPrompt, isTourActive };
}
