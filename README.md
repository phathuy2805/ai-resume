# HireFlow — AI Resume Screener & Candidate Evaluator

Hệ thống hỗ trợ tuyển dụng tích hợp AI gồm 2 vòng: **sàng lọc CV tự động** và **phỏng vấn ứng viên trực tuyến bằng giọng nói / văn bản**. AI chỉ chấm điểm và đề xuất, HR là người ra quyết định cuối cùng (*Human-in-the-loop*).

![Node](https://img.shields.io/badge/node-24.x-339933?logo=node.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-4169E1?logo=postgresql&logoColor=white)
![Gemini](https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini&logoColor=white)

## Tính năng chính

- **Ứng viên (Candidate Portal):**
  - Xem trang giới thiệu công ty (`Rik Tech`), tìm kiếm & lọc tin tuyển dụng đang mở, nộp CV (PDF).
  - Theo dõi trạng thái hồ sơ qua từng giai đoạn, tham gia **phỏng vấn AI** (Voice có STT hoặc Text), nghe AI đọc câu hỏi (hỗ trợ cả Chrome fallback), và xem phản hồi kỹ năng khi HR chốt kết quả.
  - **Product Tour tương tác (`driver.js`):** hộp xác nhận khi vào lần đầu, hướng dẫn từng bước từ xem kỹ năng, nộp CV, trạng thái Vòng 1/Vòng 2 đến phòng phỏng vấn mẫu.
- **Vòng 1 — Sàng lọc CV bằng AI:**
  - Trích xuất nội dung CV và JD, so khớp kỹ năng + vector embedding (`pgvector`), chấm điểm 5 tiêu chí (Kỹ năng bắt buộc, Ưu tiên, Kinh nghiệm, Mức độ phù hợp, Độ tương đồng ngữ nghĩa) kèm giải thích và trích dẫn bằng chứng.
- **Vòng 2 — Phỏng vấn AI & Đánh giá 4 tiêu chí:**
  - Sinh câu hỏi theo CV và JD, phiên thời gian thực qua Socket.IO (giới hạn mặc định 15 phút), ghi âm từng câu rồi chuyển thành văn bản khi kết thúc phiên.
  - Chấm 4 tiêu chí Rubric (**Chuyên môn**, **Giao tiếp**, **Mức độ phù hợp**, **Bằng chứng**) theo trọng số riêng của từng job, kèm trích dẫn câu trả lời.
- **HR Portal & Thống kê:**
  - Quản lý tin tuyển dụng (`OPEN`/`CLOSED`), cấu hình trọng số rubric & ngưỡng đạt, cấu hình thông tin & logo công ty (`Company` singleton).
  - Duyệt/loại Vòng 1, xem transcript & chốt Đạt/Không đạt Vòng 2.
  - **Thống kê tổng quan & chi tiết:** 4 thẻ cây phân nhánh, chuyển đổi đơn vị `Hồ sơ` / `%`, biểu đồ phân bố điểm CV và biểu đồ **Radar 4 tiêu chí (2 lớp)** so sánh năng lực ứng viên với chuẩn JD.
- **Xác thực & Thông báo:** JWT + Refresh Token rotation, quên mật khẩu qua OTP email, gửi email tự động khi HR ra quyết định (Amazon SES). Ứng viên không bao giờ thấy điểm số hay đề xuất nội bộ của AI.

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, TanStack Query, React Router, Recharts, Driver.js, Socket.IO client |
| Backend | NestJS 12, Prisma 7, Zod (`nestjs-zod`), Swagger / OpenAPI, Socket.IO, p-queue, ffmpeg |
| AI | Google Gemini (`@google/genai`) — đóng gói trong `packages/ai` (`@hireflow/ai`) |
| Dữ liệu | PostgreSQL 16 + pgvector, Amazon S3 (CV, audio, transcript, logo, avatar) |
| Hạ tầng | Docker Compose, Caddy (HTTPS), GitHub Actions → GHCR → EC2, Amazon SES |

## Cấu trúc thư mục

```text
ai-resume/
├── apps/
│   ├── api/          # Backend NestJS (REST + WebSocket), Prisma schema & seed
│   └── web/          # Frontend React + Vite
├── packages/
│   └── ai/           # @hireflow/ai: parse CV/JD, chấm điểm, sinh câu hỏi, STT, đánh giá
├── docker/           # Script khởi tạo PostgreSQL
├── docs/             # Tài liệu API, State Machine, Socket.IO, ERD và Kịch bản Demo
├── specs/            # Đặc tả nghiệp vụ & roadmap
├── openapi.json      # OpenAPI spec tự động xuất từ NestJS
├── docker-compose.yml        # PostgreSQL cho môi trường dev
└── docker-compose.prod.yml   # Triển khai production (db + api + web/Caddy)
```

## Bắt đầu nhanh

**Yêu cầu:** Node.js 24 (`nvm use`), npm (không dùng yarn/pnpm), Docker Desktop, Gemini API key, một S3 bucket.

```bash
# 1. Cài dependencies cho toàn bộ monorepo
npm install

# 2. Tạo file môi trường rồi điền GEMINI_API_KEY, S3_*, JWT secret...
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env

# 3. Khởi động PostgreSQL + pgvector (tạo sẵn DB ai_resume và ai_resume_test)
docker compose up -d

# 4. Tạo bảng và nạp dữ liệu mẫu (8 job đa lĩnh vực + hồ sơ 2 vòng)
npm run db:migrate -w apps/api
npm run db:seed -w apps/api

# 5. Chạy song song AI package, API và Web
npm run dev
```

| Dịch vụ | Địa chỉ |
| --- | --- |
| Web | http://localhost:5173 |
| API | http://localhost:3000/api |
| Swagger | http://localhost:3000/api/docs |

### Tài khoản mẫu

Mật khẩu mặc định của mọi tài khoản seed là giá trị `SEED_DEFAULT_PASSWORD` trong `apps/api/.env` (mặc định **`123456789`**):

| Vai trò | Email | Ghi chú |
| --- | --- | --- |
| Admin | `admin@hireflow.vn` | Quản trị hệ thống |
| HR | `hr@hireflow.vn` | Quản lý 8 job mẫu, duyệt/chốt hồ sơ & xem thống kê |
| Ứng viên test | `nguyenphathuy2805+1@gmail.com` (`+2`, `+3`) | 3 tài khoản sạch phục vụ demo theo luồng |

## Scripts

| Lệnh (chạy ở thư mục gốc) | Mô tả |
| --- | --- |
| `npm run dev` | Chạy AI package (watch), API và Web |
| `npm run build` | Build toàn bộ workspace |
| `npm run lint` | Lint toàn bộ workspace |
| `npm test -w apps/api` | Test backend (tương tự với `apps/web`, `packages/ai`) |
| `npm run db:migrate -w apps/api` | Tạo/áp dụng migration Prisma |
| `npm run db:seed -w apps/api` | Nạp dữ liệu mẫu (idempotent) |
| `npm run db:studio -w apps/api` | Mở Prisma Studio |

## Cấu hình chính

Xem đầy đủ trong [`apps/api/.env.example`](apps/api/.env.example).

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `GEMINI_API_KEY` | — | Khóa Gemini cho toàn bộ tính năng AI |
| `S3_BUCKET`, `S3_REGION` | — | Bucket private lưu CV, audio, transcript (production dùng IAM Role) |
| `INTERVIEW_INVITE_TTL_DAYS` | `7` | Hạn tham gia phỏng vấn kể từ khi HR mời |
| `INTERVIEW_SESSION_MINUTES` | `15` | Thời lượng tối đa một phiên phỏng vấn |
| `INTERVIEW_PASS_THRESHOLD` | `60` | Ngưỡng điểm chuẩn JD & để AI đề xuất Đạt |
| `EMAIL_ENABLED` | `false` | `false` chỉ ghi log; `true` gửi thật qua Amazon SES |

## Triển khai

Mỗi lần đẩy code lên `main`, GitHub Actions ([`deploy.yml`](.github/workflows/deploy.yml)) build image `hireflow-api` và `hireflow-web`, đẩy lên GHCR, rồi SSH vào EC2 chạy `docker compose -f docker-compose.prod.yml up -d`. Caddy trong image web tự cấp HTTPS theo biến `DOMAIN`.

## Tài liệu

- [Quy ước API & Danh sách Endpoint](docs/api-convention.md)
- [Luồng Trạng Thái Hồ Sơ (`ApplicationStatus`)](docs/application-status.md)
- [Sự kiện Socket.IO phòng phỏng vấn](docs/interview-events.md)
- [Chi tiết Database Schema & ERD](docs/erd.md) · [Sơ đồ ảnh ERD](docs/AI-Resume%20ERD.png)
- [Kế hoạch Demo theo luồng](docs/DEMO_SCENARIOS.md)
- [Thư viện AI `@hireflow/ai`](packages/ai/README.md)
- [Đặc tả nghiệp vụ](specs/mission.md) · [Roadmap](specs/roadmap.md)

## Đóng góp

- Tạo nhánh từ `main` theo mã thẻ Trello: `feat/W3-BE-01`, `fix/W2-FE-02`, `chore/...`.
- Commit theo [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`.
