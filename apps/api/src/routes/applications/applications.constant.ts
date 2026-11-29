/** Tên field multipart chứa file CV. */
export const CV_FILE_FIELD = 'file';

/** Dung lượng CV tối đa: 5MB. */
export const CV_MAX_SIZE_BYTES = 5 * 1024 * 1024;

export const CV_MIME_TYPE = 'application/pdf';

/** Header của mọi file PDF. */
export const PDF_MAGIC = '%PDF';

/**
 * Header %PDF có thể nằm trong 1024 byte đầu, không nhất thiết ở byte 0: một số công cụ xuất
 * file chèn vài byte phía trước (VD: ký tự xuống dòng). Adobe Reader và pdf.js đều chấp nhận.
 */
export const PDF_HEADER_SEARCH_BYTES = 1024;

/** Tổng số lần thử sinh phản hồi CV (1 lần đầu + 1 lần chạy lại khi lỗi Gemini). */
export const CV_FEEDBACK_MAX_ATTEMPTS = 2;

/** Độ trễ mặc định giữa lần đầu và lần thử lại khi sinh phản hồi CV lỗi (ms). */
export const CV_FEEDBACK_RETRY_DELAY_MS = 1_500;

/** Injection token cho cấu hình test của CvFeedbackService. */
export const CV_FEEDBACK_OPTIONS = Symbol('CV_FEEDBACK_OPTIONS');
