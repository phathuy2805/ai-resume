# HireFlow — AI Resume Screener & Candidate Evaluator

Hệ thống hỗ trợ tuyển dụng tích hợp AI: **sàng lọc CV** và **phỏng vấn ứng viên bằng giọng nói**. AI chỉ chấm điểm và đề xuất, HR là người ra quyết định cuối cùng.

![Node](https://img.shields.io/badge/node-24.x-339933?logo=node.js&logoColor=white)
![NestJS](https://img.shields.io/badge/NestJS-12-E0234E?logo=nestjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16%20%2B%20pgvector-4169E1?logo=postgresql&logoColor=white)
![Gemini](https://img.shields.io/badge/AI-Gemini-8E75B2?logo=googlegemini&logoColor=white)

## Tính năng chính

- **Ứng viên:** xem tin tuyển dụng, nộp CV (PDF), theo dõi trạng thái hồ sơ, phỏng vấn AI bằng giọng nói hoặc chữ, nhận phản hồi sau khi có kết quả.
- **Sàng lọc CV bằng AI:** trích xuất CV và JD, so khớp kỹ năng (embedding + pgvector), chấm điểm theo rubric kèm giải thích và trích dẫn bằng chứng.
- **Phỏng vấn AI:** sinh câu hỏi theo CV và JD, phiên thời gian thực qua Socket.IO, giới hạn thời lượng (mặc định 15 phút), ghi âm từng câu rồi nhận dạng giọng nói khi kết thúc phiên.
- **Đánh giá phỏng vấn:** chấm 4 tiêu chí (Chuyên môn, Giao tiếp, Mức độ phù hợp, Bằng chứng) theo trọng số của từng job, kèm nhận xét và trích dẫn câu trả lời.
- **HR:** quản lý job, xem hồ sơ, điểm, hội thoại phỏng vấn; quyết định Duyệt/Loại và Đạt/Không đạt; cấu hình thông tin và logo công ty.
- **Thông báo:** email tự động khi HR ra quyết định (Amazon SES). Ứng viên không bao giờ thấy điểm số hay đề xuất của AI.

## Công nghệ

| Phần | Công nghệ |
| --- | --- |
| Frontend | React 19, Vite, TypeScript, Tailwind CSS, TanStack Query, React Router, Socket.IO client |
| Backend | NestJS 12, Prisma 7, Zod (`nestjs-zod`), Socket.IO, p-queue, ffmpeg |
| AI | Google Gemini (`@google/genai`) — đóng gói trong `packages/ai` (`@hireflow/ai`) |
| Dữ liệu | PostgreSQL 16 + pgvector, Amazon S3 (CV, audio, transcript) |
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
├── docs/             # Tài liệu API, sự kiện Socket.IO, ERD
├── specs/            # Đặc tả nghiệp vụ & roadmap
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

# 4. Tạo bảng và dữ liệu mẫu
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

Mật khẩu của mọi tài khoản là giá trị `SEED_DEFAULT_PASSWORD` trong `apps/api/.env` (mặc định `ChangeMe123!`).

| Vai trò | Email |
| --- | --- |
| Admin | `admin@hireflow.vn` |
| HR | `hr@hireflow.vn` |
| Ứng viên | `candidate1@hireflow.vn`, `candidate2@hireflow.vn` |

## Scripts

| Lệnh (chạy ở thư mục gốc) | Mô tả |
| --- | --- |
| `npm run dev` | Chạy AI package (watch), API và Web |
| `npm run build` | Build toàn bộ workspace |
| `npm run lint` | Lint toàn bộ workspace |
| `npm test -w apps/api` | Test backend (tương tự với `apps/web`, `packages/ai`) |
| `npm run db:migrate -w apps/api` | Tạo/áp dụng migration Prisma |
| `npm run db:seed -w apps/api` | Nạp dữ liệu mẫu |
| `npm run db:studio -w apps/api` | Mở Prisma Studio |

## Cấu hình chính

Xem đầy đủ trong [`apps/api/.env.example`](apps/api/.env.example).

| Biến | Mặc định | Ý nghĩa |
| --- | --- | --- |
| `GEMINI_API_KEY` | — | Khóa Gemini cho toàn bộ tính năng AI |
| `S3_BUCKET`, `S3_REGION` | — | Bucket private lưu CV, audio, transcript (production dùng IAM Role) |
| `INTERVIEW_INVITE_TTL_DAYS` | `7` | Hạn tham gia phỏng vấn kể từ khi HR mời |
| `INTERVIEW_SESSION_MINUTES` | `15` | Thời lượng tối đa một phiên phỏng vấn |
| `INTERVIEW_PASS_THRESHOLD` | `60` | Ngưỡng điểm để AI đề xuất Đạt |
| `EMAIL_ENABLED` | `false` | `false` chỉ ghi log; `true` gửi thật qua Amazon SES |

## Triển khai

Mỗi lần merge vào `main`, GitHub Actions ([`deploy.yml`](.github/workflows/deploy.yml)) build image `hireflow-api` và `hireflow-web`, đẩy lên GHCR, rồi SSH vào EC2 chạy `docker compose -f docker-compose.prod.yml up -d`. Caddy trong image web tự cấp HTTPS theo biến `DOMAIN`.

## Tài liệu

- [Quy ước API](docs/api-convention.md)
- [Sự kiện Socket.IO phòng phỏng vấn](docs/interview-events.md)
- [Thư viện AI `@hireflow/ai`](packages/ai/README.md)
- [Đặc tả nghiệp vụ](specs/mission.md) · [Roadmap](specs/roadmap.md) · [ERD](docs/AI-Resume%20ERD.png)

## Đóng góp

- Tạo nhánh từ `main` theo mã thẻ Trello: `feat/W3-BE-01`, `fix/W2-FE-02`, `chore/...`.
- Commit theo [Conventional Commits](https://www.conventionalcommits.org/): `feat:`, `fix:`, `docs:`, `refactor:`, `chore:`.
- Không push thẳng lên `main`; mở Pull Request và cần ít nhất 1 người approve trước khi merge.
