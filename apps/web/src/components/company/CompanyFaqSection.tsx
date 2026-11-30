import { useState } from 'react';
import { Minus, Plus } from 'lucide-react';

const FAQ_ITEMS = [
  {
    question: 'AI có tự động loại hồ sơ của tôi không?',
    answer:
      'Không. AI chỉ đọc CV, đối chiếu kỹ năng với mô tả công việc và tổng hợp dẫn chứng để rút ngắn thời gian rà soát. Mọi quyết định mời phỏng vấn hay kết quả cuối cùng đều do bộ phận tuyển dụng xem xét trực tiếp.',
  },
  {
    question: 'Nếu máy tính không có micro thì có tham gia phỏng vấn AI được không?',
    answer:
      'Được. Phòng phỏng vấn hỗ trợ cả trả lời bằng giọng nói (có nghe lại và ghi lại tối đa 3 lần mỗi câu) lẫn nhập câu trả lời bằng chữ khi thiết bị gặp sự cố micro hoặc không gian chưa yên tĩnh.',
  },
  {
    question: 'Tôi có bao nhiêu thời gian để làm bài phỏng vấn sơ bộ?',
    answer:
      'Sau khi nhận email mời phỏng vấn, bạn có 7 ngày để chủ động bắt đầu vào thời điểm thuận tiện nhất. Nếu gián đoạn kết nối giữa chừng, hệ thống lưu lại trạng thái để bạn tiếp tục đúng câu đang dở.',
  },
  {
    question: 'Sau khi hoàn tất quy trình, tôi có xem được nhận xét không?',
    answer:
      'Có. Ngay khi HR hoàn tất đánh giá và chốt kết quả, bạn nhận được thông báo qua email và xem được góp ý cụ thể về điểm mạnh, điểm cần cải thiện tại mục Hồ sơ của tôi.',
  },
] as const;

/** Mục câu hỏi thường gặp dạng lưới bất đối xứng 4/8, đường kẻ mảnh 1px. */
export default function CompanyFaqSection() {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <section aria-labelledby="company-faq-heading" className="border-b border-[#E5E7EB] py-14">
      <div className="grid items-start gap-8 lg:grid-cols-12 lg:gap-12">
        <div className="lg:col-span-4">
          <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-[#6B7280]">
            Giải đáp
          </p>
          <h2
            id="company-faq-heading"
            className="mt-2 font-display text-[22px] font-semibold tracking-[-0.02em] text-[#111827]"
          >
            Câu hỏi thường gặp
          </h2>
          <p className="mt-2 text-[14px] leading-relaxed text-[#6B7280]">
            Những thông tin thực tế ứng viên thường quan tâm trước khi nộp hồ sơ.
          </p>
        </div>

        <dl className="divide-y divide-[#E5E7EB] border-y border-[#E5E7EB] lg:col-span-8">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.question} className="py-4">
                <dt>
                  <button
                    type="button"
                    aria-expanded={isOpen}
                    onClick={() => setOpenIndex(isOpen ? null : idx)}
                    className="flex w-full items-center justify-between gap-4 text-left"
                  >
                    <span className="font-display text-[15px] font-medium tracking-[-0.015em] text-[#111827]">
                      {item.question}
                    </span>
                    <span className="shrink-0 text-[#6B7280]" aria-hidden="true">
                      {isOpen ? <Minus className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
                    </span>
                  </button>
                </dt>
                {isOpen && (
                  <dd className="mt-3 max-w-[65ch] text-[14px] leading-[1.7] text-[#6B7280]">
                    {item.answer}
                  </dd>
                )}
              </div>
            );
          })}
        </dl>
      </div>
    </section>
  );
}
