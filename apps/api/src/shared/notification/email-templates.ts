export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}

export interface InterviewInvitedTemplateInput {
  candidateName: string;
  jobTitle: string;
  interviewUrl: string;
  deadlineDays: number;
  expiresAt?: Date | null;
  candidateMessage?: string | null;
}

export interface ApplicationFeedbackTemplateInput {
  candidateName: string;
  jobTitle: string;
  feedbackUrl: string;
  candidateMessage?: string | null;
}

export interface InterviewSubmittedTemplateInput {
  candidateName: string;
  jobTitle: string;
  applicationsUrl: string;
}

export interface PasswordResetOtpTemplateInput {
  fullName: string;
  otp: string;
  expiresInMinutes: number;
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatDeadlineVi(expiresAt?: Date | null): string | null {
  if (!expiresAt) {
    return null;
  }
  const day = String(expiresAt.getDate()).padStart(2, '0');
  const month = String(expiresAt.getMonth() + 1).padStart(2, '0');
  const year = expiresAt.getFullYear();
  const hours = String(expiresAt.getHours()).padStart(2, '0');
  const minutes = String(expiresAt.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes} ngày ${day}/${month}/${year}`;
}

const EMAIL_BODY_FONT =
  "'Be Vietnam Pro', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Arial, sans-serif";
const EMAIL_HEADING_FONT =
  "'Be Vietnam Pro', Inter, -apple-system, BlinkMacSystemFont, 'Segoe UI', Arial, sans-serif";

function renderHrMessageBlock(candidateMessage?: string | null): { html: string; text: string } {
  const trimmed = candidateMessage?.trim();
  if (!trimmed) {
    return { html: '', text: '' };
  }

  const escaped = escapeHtml(trimmed).replace(/\r?\n/g, '<br />');
  return {
    html: `
      <div style="margin: 18px 0; padding: 14px 16px; background-color: #f4f8f5; border: 1px solid #d5dfd8; border-left: 4px solid #1e5b47; border-radius: 10px;">
        <p style="margin: 0 0 6px; font-family: ${EMAIL_HEADING_FONT}; font-size: 13px; font-weight: 600; color: #111827;">Lời nhắn từ nhà tuyển dụng:</p>
        <p style="margin: 0; font-size: 14px; color: #374151; line-height: 1.6;">${escaped}</p>
      </div>
    `,
    text: `\nLời nhắn từ nhà tuyển dụng:\n${trimmed}\n`,
  };
}

function wrapEmailShell(title: string, badgeLabel: string, innerHtml: string): string {
  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin: 0; padding: 28px 16px; background-color: #eff4f1; font-family: ${EMAIL_BODY_FONT}; color: #111827; line-height: 1.65; -webkit-font-smoothing: antialiased;">
  <div style="max-width: 600px; margin: 0 auto; background-color: #ffffff; border: 1px solid #d5dfd8; border-radius: 14px; overflow: hidden; box-shadow: 0 8px 24px rgba(17, 24, 39, 0.05);">
    <div style="background-color: #1e5b47; background-image: linear-gradient(135deg, #1e5b47 0%, #246b54 55%, #2e7d63 100%); padding: 22px 28px; color: #ffffff;">
      <p style="margin: 0 0 4px; font-size: 11px; font-weight: 600; letter-spacing: 0.14em; text-transform: uppercase; color: #a7f3d0;">${escapeHtml(badgeLabel)}</p>
      <h1 style="margin: 0; font-family: ${EMAIL_HEADING_FONT}; font-size: 21px; font-weight: 700; letter-spacing: -0.02em; color: #ffffff;">HireFlow</h1>
    </div>
    <div style="padding: 28px; font-size: 14px; color: #1f2937;">
      ${innerHtml}
    </div>
    <div style="padding: 16px 28px; background-color: #f6faf7; border-top: 1px solid #d5dfd8; font-size: 12px; color: #5f6b76; line-height: 1.55;">
      Đây là email tự động từ hệ thống tuyển dụng HireFlow. Vui lòng không trả lời trực tiếp email này.
    </div>
  </div>
</body>
</html>`;
}

function wrapHtmlLayout(
  title: string,
  bodyHtml: string,
  ctaLabel: string,
  ctaUrl: string,
  badgeLabel = 'Cổng tuyển dụng trực tuyến',
): string {
  const safeUrl = escapeHtml(ctaUrl);
  const innerHtml = `
      ${bodyHtml}
      <div style="margin: 24px 0 20px;">
        <a href="${safeUrl}" style="display: inline-block; padding: 12px 22px; background-color: #111827; color: #ffffff; text-decoration: none; border-radius: 8px; font-family: ${EMAIL_HEADING_FONT}; font-size: 14px; font-weight: 600; letter-spacing: -0.01em;">${escapeHtml(ctaLabel)}</a>
      </div>
      <p style="margin: 0; padding-top: 16px; border-top: 1px solid #e5ece7; font-size: 12.5px; color: #5f6b76;">
        Nếu nút trên không hoạt động, hãy sao chép đường dẫn sau vào trình duyệt:<br />
        <a href="${safeUrl}" style="color: #1e5b47; text-decoration: underline; word-break: break-all;">${safeUrl}</a>
      </p>
  `;
  return wrapEmailShell(title, badgeLabel, innerHtml);
}

export function buildInterviewInvitedEmail(input: InterviewInvitedTemplateInput): RenderedEmail {
  const subject = `[HireFlow] Mời tham gia phỏng vấn AI — ${input.jobTitle}`;
  const hrMessage = renderHrMessageBlock(input.candidateMessage);
  const formattedDeadline = formatDeadlineVi(input.expiresAt);
  const deadlineSentence = formattedDeadline
    ? `trong vòng ${input.deadlineDays} ngày (trước ${formattedDeadline})`
    : `trong vòng ${input.deadlineDays} ngày kể từ khi nhận được thông báo này`;

  const bodyHtml = `
    <p>Xin chào <strong>${escapeHtml(input.candidateName)}</strong>,</p>
    <p>Chúc mừng bạn đã vượt qua vòng sơ tuyển hồ sơ cho vị trí <strong>${escapeHtml(input.jobTitle)}</strong>!</p>
    <p>Chúng tôi trân trọng mời bạn tham gia vòng <strong>phỏng vấn trực tuyến cùng AI</strong>. Bạn có thể chủ động vào phòng phỏng vấn bất cứ lúc nào thuận tiện <strong>${escapeHtml(deadlineSentence)}</strong>.</p>
    <div style="margin: 18px 0; padding: 14px 16px; background-color: #f4f8f5; border: 1px solid #d5dfd8; border-radius: 10px;">
      <p style="margin: 0 0 8px; font-family: ${EMAIL_HEADING_FONT}; font-size: 13.5px; font-weight: 600; color: #111827;">Lưu ý trước khi bắt đầu:</p>
      <ul style="margin: 0; padding-left: 20px; color: #374151;">
        <li style="margin-bottom: 4px;">Chuẩn bị <strong>micro</strong> hoạt động ổn định và không gian yên tĩnh.</li>
        <li style="margin-bottom: 4px;">Nên sử dụng trình duyệt <strong>Google Chrome</strong> hoặc <strong>Safari</strong> phiên bản mới nhất.</li>
        <li>Nếu thiết bị gặp sự cố micro hoặc không tiện nói, bạn vẫn có thể chọn <strong>trả lời bằng chữ</strong> trong phòng phỏng vấn.</li>
      </ul>
    </div>
    ${hrMessage.html}
  `;

  const text = [
    `Xin chào ${input.candidateName},`,
    '',
    `Chúc mừng bạn đã vượt qua vòng sơ tuyển hồ sơ cho vị trí ${input.jobTitle}!`,
    `Chúng tôi trân trọng mời bạn tham gia vòng phỏng vấn trực tuyến cùng AI ${deadlineSentence}.`,
    '',
    'Lưu ý trước khi bắt đầu:',
    '- Chuẩn bị micro hoạt động ổn định và không gian yên tĩnh.',
    '- Nên sử dụng trình duyệt Google Chrome hoặc Safari phiên bản mới nhất.',
    '- Nếu không tiện dùng micro, bạn vẫn có thể trả lời bằng chữ trong phòng phỏng vấn.',
    hrMessage.text,
    `Vào phòng phỏng vấn tại: ${input.interviewUrl}`,
  ]
    .filter((line) => line !== undefined)
    .join('\n');

  return {
    subject,
    html: wrapHtmlLayout(subject, bodyHtml, 'Vào phòng phỏng vấn', input.interviewUrl),
    text,
  };
}

export function buildCvRejectedEmail(input: ApplicationFeedbackTemplateInput): RenderedEmail {
  const subject = `[HireFlow] Kết quả vòng hồ sơ — ${input.jobTitle}`;
  const hrMessage = renderHrMessageBlock(input.candidateMessage);

  const bodyHtml = `
    <p>Xin chào <strong>${escapeHtml(input.candidateName)}</strong>,</p>
    <p>Cảm ơn bạn đã dành thời gian quan tâm và gửi hồ sơ ứng tuyển cho vị trí <strong>${escapeHtml(input.jobTitle)}</strong>.</p>
    <p>Sau khi xem xét kỹ lưỡng, chúng tôi rất tiếc phải thông báo hồ sơ của bạn hiện chưa phù hợp với yêu cầu của vị trí trong đợt tuyển dụng này.</p>
    <p>Bạn có thể xem nhận xét chi tiết mang tính xây dựng về hồ sơ tại đường dẫn bên dưới.</p>
    ${hrMessage.html}
  `;

  const text = [
    `Xin chào ${input.candidateName},`,
    '',
    `Cảm ơn bạn đã dành thời gian ứng tuyển vị trí ${input.jobTitle}.`,
    'Sau khi xem xét kỹ lưỡng, chúng tôi rất tiếc phải thông báo hồ sơ của bạn hiện chưa phù hợp trong đợt tuyển dụng này.',
    hrMessage.text,
    `Xem phản hồi chi tiết tại: ${input.feedbackUrl}`,
  ].join('\n');

  return {
    subject,
    html: wrapHtmlLayout(subject, bodyHtml, 'Xem phản hồi', input.feedbackUrl),
    text,
  };
}

export function buildInterviewPassedEmail(input: ApplicationFeedbackTemplateInput): RenderedEmail {
  const subject = `[HireFlow] Chúc mừng bạn đạt vòng phỏng vấn sơ bộ — ${input.jobTitle}`;
  const hrMessage = renderHrMessageBlock(input.candidateMessage);

  const bodyHtml = `
    <p>Xin chào <strong>${escapeHtml(input.candidateName)}</strong>,</p>
    <p>Chúc mừng bạn đã <strong>đạt vòng phỏng vấn sơ bộ</strong> cho vị trí <strong>${escapeHtml(input.jobTitle)}</strong>!</p>
    <p>Đội ngũ tuyển dụng sẽ sớm liên hệ trực tiếp với bạn để trao đổi về các bước tiếp theo. Trong lúc chờ đợi, bạn có thể xem phản hồi kỹ năng từ buổi phỏng vấn tại đường dẫn bên dưới.</p>
    ${hrMessage.html}
  `;

  const text = [
    `Xin chào ${input.candidateName},`,
    '',
    `Chúc mừng bạn đã đạt vòng phỏng vấn sơ bộ cho vị trí ${input.jobTitle}!`,
    'Nhà tuyển dụng sẽ sớm liên hệ với bạn về các bước tiếp theo.',
    hrMessage.text,
    `Xem phản hồi chi tiết tại: ${input.feedbackUrl}`,
  ].join('\n');

  return {
    subject,
    html: wrapHtmlLayout(subject, bodyHtml, 'Xem phản hồi', input.feedbackUrl),
    text,
  };
}

export function buildInterviewFailedEmail(input: ApplicationFeedbackTemplateInput): RenderedEmail {
  const subject = `[HireFlow] Kết quả vòng phỏng vấn sơ bộ — ${input.jobTitle}`;
  const hrMessage = renderHrMessageBlock(input.candidateMessage);

  const bodyHtml = `
    <p>Xin chào <strong>${escapeHtml(input.candidateName)}</strong>,</p>
    <p>Cảm ơn bạn đã dành thời gian tham gia buổi phỏng vấn sơ bộ cho vị trí <strong>${escapeHtml(input.jobTitle)}</strong>.</p>
    <p>Sau khi đánh giá tổng thể, chúng tôi rất tiếc phải thông báo bạn chưa đạt vòng phỏng vấn lần này. Chúng tôi đã tổng hợp một số góp ý kỹ năng hữu ích để đồng hành cùng bạn trong những cơ hội sắp tới.</p>
    ${hrMessage.html}
  `;

  const text = [
    `Xin chào ${input.candidateName},`,
    '',
    `Cảm ơn bạn đã tham gia vòng phỏng vấn sơ bộ cho vị trí ${input.jobTitle}.`,
    'Chúng tôi rất tiếc phải thông báo bạn chưa đạt vòng phỏng vấn lần này.',
    hrMessage.text,
    `Xem phản hồi kỹ năng tại: ${input.feedbackUrl}`,
  ].join('\n');

  return {
    subject,
    html: wrapHtmlLayout(subject, bodyHtml, 'Xem phản hồi', input.feedbackUrl),
    text,
  };
}

export function buildInterviewSubmittedEmail(
  input: InterviewSubmittedTemplateInput,
): RenderedEmail {
  const subject = `[HireFlow] Đã tiếp nhận bài phỏng vấn — ${input.jobTitle}`;

  const bodyHtml = `
    <p>Xin chào <strong>${escapeHtml(input.candidateName)}</strong>,</p>
    <p>Hệ thống đã tiếp nhận đầy đủ bài phỏng vấn AI của bạn cho vị trí <strong>${escapeHtml(input.jobTitle)}</strong>.</p>
    <p>Nhà tuyển dụng sẽ xem xét kết quả và gửi thông báo đến bạn trong thời gian sớm nhất. Bạn có thể theo dõi tiến độ bất cứ lúc nào tại mục <strong>Hồ sơ của tôi</strong>.</p>
  `;

  const text = [
    `Xin chào ${input.candidateName},`,
    '',
    `Hệ thống đã tiếp nhận đầy đủ bài phỏng vấn AI của bạn cho vị trí ${input.jobTitle}.`,
    'Nhà tuyển dụng sẽ xem xét và thông báo kết quả đến bạn sớm nhất.',
    '',
    `Theo dõi trạng thái hồ sơ tại: ${input.applicationsUrl}`,
  ].join('\n');

  return {
    subject,
    html: wrapHtmlLayout(subject, bodyHtml, 'Xem hồ sơ của tôi', input.applicationsUrl),
    text,
  };
}

export function buildPasswordResetOtpEmail(input: PasswordResetOtpTemplateInput): RenderedEmail {
  const subject = '[HireFlow] Mã OTP đặt lại mật khẩu';
  const text = [
    `Xin chào ${input.fullName},`,
    '',
    `Mã OTP đặt lại mật khẩu HireFlow của bạn là: ${input.otp}`,
    `Mã có hiệu lực trong ${input.expiresInMinutes} phút và chỉ dùng được một lần.`,
    '',
    'Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.',
  ].join('\n');

  const innerHtml = `
      <p style="margin-top: 0;">Xin chào <strong>${escapeHtml(input.fullName)}</strong>,</p>
      <p>Mã OTP đặt lại mật khẩu HireFlow của bạn là:</p>
      <div style="margin: 20px 0; padding: 18px 20px; background-color: #f4f8f5; border: 1px solid #cfdad2; border-radius: 12px; text-align: center;">
        <span style="font-family: 'SFMono-Regular', Consolas, 'Liberation Mono', Menlo, monospace; font-size: 30px; font-weight: 700; letter-spacing: 8px; color: #111827;">${escapeHtml(input.otp)}</span>
      </div>
      <p>Mã có hiệu lực trong <strong>${input.expiresInMinutes} phút</strong> và chỉ sử dụng một lần.</p>
      <p style="margin-bottom: 0; color: #5f6b76; font-size: 13px;">Nếu bạn không yêu cầu đặt lại mật khẩu, vui lòng bỏ qua email này.</p>
  `;

  const html = wrapEmailShell(subject, 'Bảo mật tài khoản', innerHtml);

  return { subject, html, text };
}
