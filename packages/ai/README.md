# @hireflow/ai

Thư viện gọi Gemini dùng chung cho mọi tính năng AI của HireFlow (parse CV, phân tích JD, chấm điểm, phỏng vấn).
Có sẵn timeout, retry, log an toàn và kiểm tra kết quả JSON bằng Zod.

## Dùng trong BE

```ts
import { createAiClient, isAiError } from '@hireflow/ai';
import { Logger } from '@nestjs/common';
import { z } from 'zod';

const ai = createAiClient({
  apiKey: process.env.GEMINI_API_KEY!, // package KHÔNG tự đọc process.env
  models: {
    text: process.env.GEMINI_MODEL_TEXT!,
    embedding: process.env.GEMINI_MODEL_EMBEDDING!,
    audio: process.env.GEMINI_MODEL_AUDIO!,
  },
  logger: new Logger('AI'), // không bắt buộc, mặc định là console
  timeoutMs: 30_000, // không bắt buộc, mặc định 30s cho mỗi lần gọi
  maxRetries: 3, // không bắt buộc, mặc định 3 (tổng tối đa 4 lần gọi)
});

const JdSchema = z.object({ title: z.string(), requiredSkills: z.array(z.string()) });

const text = await ai.generateText('...');
const jd = await ai.generateStructured('...', JdSchema); // jd có kiểu { title: string; requiredSkills: string[] }

// Ghi đè cho riêng một lần gọi (vd. phỏng vấn trực tiếp cần phản hồi nhanh):
await ai.generateText('...', { timeoutMs: 10_000, maxRetries: 1 });
```

Cấu hình sai (thiếu key, thiếu tên model...) ném `AiConfigError` ngay khi gọi `createAiClient`,
nên lỗi lộ ra lúc app khởi động.

## Xử lý lỗi

Mọi lỗi ném ra đều là `AiError` (kiểm tra bằng `isAiError(e)`), phân biệt bằng `e.code`:

| `code`                | Khi nào                                                  | HTTP gợi ý cho BE |
| --------------------- | -------------------------------------------------------- | ----------------- |
| `AI_RATE_LIMIT`       | Gemini trả 429, đã hết lượt retry                        | 503               |
| `AI_TIMEOUT`          | Quá `timeoutMs`, đã hết lượt retry                       | 504               |
| `AI_INVALID_RESPONSE` | Kết quả sai schema sau 2 lần gọi, hoặc Gemini trả rỗng   | 502               |
| `AI_REQUEST_FAILED`   | Lỗi khác: 400, 403, 404, 500 sau retry, lỗi mạng         | 502               |
| `AI_CONFIG_INVALID`   | Cấu hình sai, hoặc Zod schema không đổi được JSON Schema | Lỗi khởi động     |

Mỗi lỗi có `attempts` (tổng số lần đã gọi) và `status` (HTTP status từ Gemini, nếu có).
Lỗi gốc nằm trong `cause` để debug: **không trả `cause` về cho client**.

## Retry và timeout

- Retry với exponential backoff + jitter (chờ khoảng 0,25–0,5s, 0,5–1s, 1–2s), chỉ cho **429, 500, 503 và timeout**.
  Lỗi khác (400, 403, 404, lỗi mạng) ném ngay.
- Timeout tính cho **từng lần gọi**; hết giờ thì request HTTP bị hủy thật (AbortSignal).
- `generateStructured`: Gemini trả JSON sai schema thì gọi lại 1 lần, vẫn sai thì ném `AiInvalidResponseError`
  (`issues` liệt kê đường dẫn và mô tả lỗi). Lượt gọi lại này tách riêng với retry lỗi mạng.

## Log

Mỗi lần gọi ghi 1 dòng qua logger, chỉ có metadata:

```
ai.generateStructured model=<model> ok durationMs=812 retries=0 tokens(in/out/total)=120/45/165
ai.generateText model=<model> retry attempt=1 reason="status 429" delayMs=446
ai.generateText model=<model> failed durationMs=1146 retries=2 code=AI_TIMEOUT status=n/a
```

Log không bao giờ chứa prompt, nội dung CV/transcript, kết quả trả về hay API key (có test kiểm tra).

## Chuẩn hóa kỹ năng (dùng chung JD và CV)

```ts
import { normalizeSkill, normalizeSkills, normalizeLevel } from '@hireflow/ai';

normalizeSkill('Node.js'); // 'NodeJS'
normalizeSkill('Power BI'); // 'PowerBI'
normalizeSkill('SQL cơ bản'); // 'SQL'  (bỏ từ chỉ mức độ)
normalizeSkill('Rust'); // 'Rust'  (không có trong bảng thì giữ nguyên, không bỏ)
normalizeSkills(['Node.js', 'NodeJS', 'Facebook Ads']); // ['NodeJS', 'Meta Ads']  (bỏ trùng)
normalizeLevel('Middle / Senior'); // 'middle'  (nhiều cấp thì lấy cấp thấp nhất)
```

- **Tên chuẩn** là tên trong `requiredSkills` / `preferredSkills` của 3 JD ở `fixtures/jds`
  (`labels.csv` cũng dùng đúng các tên này). So khớp không phân biệt hoa thường, dấu tiếng Việt,
  dấu chấm, gạch, khoảng trắng.
- **Thêm cách viết mới**: thêm vào mảng alias của kỹ năng trong `src/skills.ts` (`SKILL_ALIASES`).
  Thêm kỹ năng mới: thêm một dòng. Nếu một alias bị gán cho 2 kỹ năng, package báo lỗi ngay khi import.
- Test kiểm tra mọi kỹ năng trong 3 JD và mọi giá trị `missing_skills` của `labels.csv` đều là tên chuẩn:
  sửa JD hoặc bảng alias làm lệch nhau thì `npm run test -w packages/ai` báo ngay.

## Phân tích JD (`parseJd`)

```ts
import { parseJd, ParsedJdSchema, type ParsedJd } from '@hireflow/ai';

const parsed: ParsedJd = await parseJd(ai, {
  title: dto.title,
  description: dto.description,
  requirements: dto.requirements, // tùy chọn
  requiredSkills: dto.requiredSkills,
  preferredSkills: dto.preferredSkills,
  minYearsExperience: dto.minYearsExperience,
  level: dto.level, // tùy chọn, chữ tự do, vd. "Middle / Senior"
});
await prisma.job.update({ where: { id }, data: { parsedJd: parsed } });

// Đọc lại từ DB: kiểm tra trước khi dùng (dữ liệu cũ có thể khác schemaVersion)
const stored = ParsedJdSchema.safeParse(job.parsedJd);
```

Kết quả (`ParsedJd`, `schemaVersion: 1`): `requiredSkills`, `preferredSkills` (đã chuẩn hóa),
`minYearsExperience`, `level` (`intern | junior | middle | senior | null`), `educationRequirement`,
`responsibilities` (tối đa 8 ý), `domain`.

Quy tắc gộp dữ liệu HR với kết quả AI (viết bằng code, không phụ thuộc AI):

| Trường              | Quy tắc                                                                            |
| ------------------- | ---------------------------------------------------------------------------------- |
| Kỹ năng             | Kỹ năng HR nhập **luôn được giữ**, đứng đầu, đúng nhóm HR chọn. AI chỉ **bổ sung** |
| Kỹ năng AI thêm     | Chỉ giữ nếu tên hoặc alias **thật sự xuất hiện** trong tiêu đề / mô tả / yêu cầu   |
| Bắt buộc và ưu tiên | Một kỹ năng chỉ nằm ở một nhóm; ở cả hai thì giữ ở nhóm bắt buộc                   |
| Số năm, cấp độ      | HR đã nhập (kể cả số 0) thì dùng của HR; AI chỉ điền khi HR để trống               |

Gọi Gemini với `temperature: 0`. Lỗi từ AI (`AiError`) được ném nguyên vẹn để BE xử lý như các hàm khác.

## Trích chữ từ CV PDF (`extractCvText`)

Dùng khi ứng viên nộp CV (W1-BE-05). Chỉ nhận bytes của file, không tự tải file qua mạng.

```ts
import { extractCvText, isCvExtractionError } from '@hireflow/ai';

try {
  const cv = await extractCvText(file.buffer, { ocrFallback: { ai }, logger: new Logger('AI') });
  // cv = { text, pageCount, charCount, truncated, source: 'pdf-text' | 'ai-ocr' }
  // → lưu cv.text vào applications.cv_text, rồi upload ĐÚNG file.buffer lên S3
} catch (error) {
  if (isCvExtractionError(error)) {
    // 422 cho ứng viên, không lưu gì
    throw new UnprocessableEntityException({ code: error.code, message: error.messageVi });
  }
  throw error;
}
```

| Mã lỗi           | Khi nào                                                         |
| ---------------- | --------------------------------------------------------------- |
| `ENCRYPTED`      | PDF có mật khẩu mở file (chỉ khóa quyền sửa thì vẫn đọc được)   |
| `CORRUPTED`      | File hỏng, không phải PDF, hoặc 0 byte                          |
| `TOO_MANY_PAGES` | Quá 10 trang (kiểm tra trước khi trích chữ)                     |
| `SCANNED`        | Trung bình dưới 100 ký tự/trang, hoặc không có chữ nhưng có ảnh |
| `EMPTY`          | Không có chữ và không có ảnh (trang trắng)                      |

Câu thông báo tiếng Việt cho từng mã: `error.messageVi`, hoặc `CV_EXTRACTION_MESSAGES_VI` (để FE dùng chung).

- **Làm sạch chữ:** chuẩn hóa Unicode NFC (gộp dấu tiếng Việt bị tách), bỏ ký tự điều khiển / vô hình / lỗi `�`,
  gộp khoảng trắng, giữ xuống dòng. Chữ dài quá 20.000 ký tự thì cắt (ưu tiên ở chỗ xuống dòng), `truncated: true`.
- **Không làm hỏng `file.buffer`:** PDF.js chiếm mất mảng bytes truyền vào, nên hàm luôn đưa cho PDF.js một bản sao.
- **CV dạng ảnh scan:** mặc định bị từ chối `SCANNED`. Truyền `ocrFallback: { ai }` để nhờ Gemini đọc
  (khoảng 1–2 giây, ~750 token/trang). Gemini lỗi hoặc đọc không đủ chữ thì vẫn từ chối `SCANNED`.
  Chữ do Gemini đọc có `source: 'ai-ocr'` và **có thể bị AI sửa** (vd. tự thêm dấu), không chính xác tuyệt đối như `pdf-text`.
- **CV 2 cột:** chữ được trích **theo từng cột** (cột phụ như liên hệ, kỹ năng, học vấn trước; cột chính như mục tiêu,
  kinh nghiệm sau), không trộn lẫn giữa các dòng. Prompt của `parseCv` (W1-AI-04) có nêu điều này.
- **Log:** chỉ số trang, số ký tự, mã lỗi, nguồn, thời gian; không ghi nội dung CV.
- Chạy được từ cả bản ESM và CommonJS của package (Node 24).

## Phân tích CV (`parseCv`)

Biến text CV (kết quả của `extractCvText`, đã lưu ở `applications.cv_text`) thành dữ liệu có cấu trúc để chấm điểm ở tuần 2.

```ts
import { parseCv, ParsedCvSchema, type ParsedCv } from '@hireflow/ai';

const parsedCv: ParsedCv = await parseCv(ai, application.cvText);
await prisma.application.update({ where: { id }, data: { parsedCv } });

// Tùy chọn: timeoutMs, maxRetries (ghi đè cho riêng lần gọi này), referenceDate (xem dưới)
await parseCv(ai, cvText, { timeoutMs: 60_000 });

// Đọc lại từ DB: kiểm tra trước khi dùng (dữ liệu cũ có thể khác schemaVersion)
const stored = ParsedCvSchema.safeParse(application.parsedCv);
```

Kết quả (`ParsedCv`, `schemaVersion: 1`). Mảng mặc định `[]`, trường đơn có thể `null`:

| Trường                 | Nội dung                                                                                                                         |
| ---------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| `summary`              | Tóm tắt 1–2 câu, theo ngôn ngữ của CV, không nêu tên                                                                             |
| `skills`               | Kỹ năng đã chuẩn hóa (cùng bảng alias với JD), **gồm cả** công nghệ trong `experiences`, `projects`                              |
| `experiences`          | `company`, `title`, `startDate`, `endDate` (`YYYY-MM`; `endDate: null` là đang làm hoặc không rõ), `description`, `technologies` |
| `education`            | `school`, `major`, `degree`, `graduationYear`                                                                                    |
| `projects`             | `name`, `role`, `technologies`, `description`                                                                                    |
| `certifications`       | Tên chứng chỉ, kèm điểm nếu có (vd. `IELTS 7.0`)                                                                                 |
| `languages`            | Ngoại ngữ, kèm trình độ nếu có                                                                                                   |
| `totalYearsExperience` | Tổng số năm kinh nghiệm, **tính bằng code**, làm tròn 1 chữ số thập phân                                                         |

- **Không bịa, không lấy thông tin cá nhân:** prompt cấm trích họ tên, email, SĐT, địa chỉ, ngày sinh, giới tính,
  ảnh, link cá nhân. Thông tin không có trong CV thì để `null` / `[]`.
- **Số năm kinh nghiệm** (`calculateTotalYearsExperience`, cũng được export): tháng bắt đầu tính từ ngày 01, tháng kết thúc
  ghi cụ thể được tính hết tháng đó, đang làm thì tính đến đầu tháng của `referenceDate`. Các khoảng chồng nhau hoặc
  nối tiếp chỉ tính một lần. Công việc có ngày kết thúc không đọc được thì không tính vào tổng (để không bị tính nhầm là đang làm).
- **`referenceDate`:** mốc "hôm nay" cho công việc đang làm. BE không truyền (mặc định là lúc gọi hàm).
  Fixtures và test truyền `new Date('2026-11-01')` (ngày đánh giá cố định, xem `fixtures/README.md`).
- **Ngày tháng:** Gemini được yêu cầu trả `YYYY-MM`; code vẫn đọc được `03/2024`, `T3/2024`, `Mar 2024`, `2024`
  (chỉ có năm: bắt đầu tháng 01, kết thúc tháng 12).
- **Lỗi:** text rỗng ném `CvExtractionError('EMPTY')` (không gọi Gemini). Lỗi gọi Gemini là `AiError` như các hàm khác.
- Gọi Gemini với `temperature: 0`. Client ghi log thời gian và token, không ghi nội dung CV.

### Kết quả chạy thử (W1-AI-04)

Chạy bằng `npm run try -w packages/ai -- parse-cv [all]`, model `gemini-3.5-flash-lite`, ngày tham chiếu 01/11/2026.
Prompt chỉ được chỉnh dựa trên 11 CV **tập dev**; tập test chỉ chạy để xác nhận.

| Kiểm tra (30 CV)                                                                         | Kết quả                     |
| ---------------------------------------------------------------------------------------- | --------------------------- |
| Hợp lệ theo `ParsedCvSchema`, không phải gọi lại do sai schema                           | 30/30                       |
| Không chứa họ tên, email, SĐT, địa chỉ, link GitHub                                      | 30/30                       |
| `totalYearsExperience` đúng với mốc thời gian gốc của fixtures                           | 30/30                       |
| Số công việc trích được đúng                                                             | 30/30                       |
| Kỹ năng bắt buộc của JD mục tiêu không thấy trong CV = `missing_skills` của `labels.csv` | 30/30                       |
| Thời gian trung bình                                                                     | ~1,6 giây/CV (1,2–2,3 giây) |
| Token mỗi CV                                                                             | ~650–850 vào, ~300–500 ra   |

Ghi nhận khi chạy:

- `cv_be_08` (dev): câu "Integrated third-party REST APIs" chỉ nằm trong mô tả công việc, lần đầu không thành kỹ năng.
  Đã sửa prompt: kỹ năng nhắc trong các gạch đầu dòng công việc / dự án cũng phải đưa vào `skills`.
- Kỹ năng tiếng Việt **không có trong bảng alias** (vd. "Dự báo chuỗi thời gian", "Tổ chức sự kiện", "Kế toán thuế")
  được Gemini dịch sang tên tiếng Anh. Không ảnh hưởng so khớp với JD (mọi kỹ năng của 3 JD đều có trong bảng alias),
  nhưng nếu JD mới có kỹ năng tiếng Việt thì nên thêm alias vào `skills.ts`.
- Kỹ năng ghép như "CRM (HubSpot)" có thể bị tách thành `HubSpot` + "Client Relationship Management".

## Embedding (`embedCv`, `embedJd`, `cosineSimilarity`)

Biểu diễn CV và JD thành vector để đo độ tương đồng nội dung (thành phần `similarity`, 15% điểm ở W2-AI-02).

```ts
import { embedCv, embedJd, cosineSimilarity } from '@hireflow/ai';

const jdVector = await embedJd(ai, job.parsedJd); // number[768], độ dài 1
const cvVector = await embedCv(ai, application.parsedCv);
const cosine = cosineSimilarity(cvVector, jdVector); // 0–1

// Lưu vào cột vector(768): Prisma chưa hỗ trợ kiểu vector nên dùng $executeRaw
await prisma.$executeRaw`UPDATE applications SET embedding = ${JSON.stringify(cvVector)}::vector WHERE id = ${id}`;
```

- **Model:** `models.embedding` của `createAiClient` (biến môi trường `GEMINI_MODEL_EMBEDDING`, gợi ý `gemini-embedding-001`).
- **Cố định:** `taskType = SEMANTIC_SIMILARITY` cho cả CV và JD, `outputDimensionality = 768` (khớp cột `vector(768)`).
  Vector được chuẩn hóa về độ dài 1, nên cosine = tích vô hướng (pgvector: `1 - (a <=> b)`).
- **Văn bản đầu vào** (không dùng text CV thô), cùng bộ nhãn để hai vector so sánh được:
  - CV (`buildCvEmbeddingText`): `Lĩnh vực` (tóm tắt), `Kỹ năng`, `Công việc` (vị trí + công nghệ + mô tả ngắn, tối đa 5), `Dự án` (tối đa 5).
  - JD (`buildJdEmbeddingText`): `Lĩnh vực` (domain), `Kỹ năng` (bắt buộc), `Kỹ năng ưu tiên`, `Công việc` (trách nhiệm).
  - Không đưa tên công ty, trường học, chứng chỉ, ngoại ngữ; không đưa số năm / cấp độ (đã có điểm riêng tính bằng code).
- **Lỗi:** Gemini trả sai số chiều, vector rỗng / toàn 0 → `AiInvalidResponseError`. Text rỗng → `RangeError` (không gọi Gemini).
- Client ghi log thời gian, số chiều, độ dài text; Gemini Developer API không trả số token cho embedding (`tokens=n/a`).

### Kết quả chạy thử (W2-AI-01)

Chạy bằng `npm run try -w packages/ai -- embed [all]`, model `gemini-embedding-001` (văn bản đầu vào lấy từ
`parseCv` / `parseJd` với `gemini-3.5-flash-lite`). Mốc quy đổi chọn **chỉ trên 11 CV tập dev**; cả 30 CV chỉ chạy để xác nhận.

Cosine (min / trung bình / max):

| Nhóm                         | Tập dev (11 CV)            | Cả 30 CV                   |
| ---------------------------- | -------------------------- | -------------------------- |
| QUALIFIED ↔ JD mục tiêu      | 0,898 / 0,907 / 0,922 (4)  | 0,890 / 0,908 / 0,921 (12) |
| BORDERLINE ↔ JD mục tiêu     | 0,880 / 0,894 / 0,913 (4)  | 0,831 / 0,886 / 0,919 (9)  |
| REJECTED ↔ JD mục tiêu       | 0,738 / 0,757 / 0,782 (3)  | 0,732 / 0,759 / 0,781 (9)  |
| CV ↔ JD khác ngành           | 0,715 / 0,758 / 0,790 (22) | 0,717 / 0,769 / 0,841 (60) |
| `labels.csv` "phù hợp"       | 0,898 / 0,908 / 0,922 (5)  | 0,890 / 0,909 / 0,921 (15) |
| `labels.csv` "không phù hợp" | 0,738 / 0,807 / 0,898 (8)  | 0,732 / 0,792 / 0,896 (25) |
| Toàn bộ cặp CV ↔ JD          | 0,715 / 0,793 / 0,922 (33) | 0,717 / 0,798 / 0,921 (90) |

Ghi nhận:

- Cosine **dồn vào khoảng hẹp 0,72–0,92** (hai câu không liên quan backend ↔ marketing vẫn ~0,78),
  nên không dùng thẳng `cosine × 100`.
- Với mỗi JD, CV phù hợp có cosine trung bình cao hơn rõ so với CV ngành khác (30 CV: BE 0,912 vs 0,762;
  DA 0,911 vs 0,779; MKT 0,902 vs 0,765).
- CV REJECTED của bộ dữ liệu phần lớn lệch ngành, nên cosine ngang mức CV ngành khác (~0,73–0,78).
- Embedding phân biệt **đúng ngành / sai ngành**, nhưng **không** phân biệt đủ / thiếu một kỹ năng:
  BORDERLINE gần bằng QUALIFIED, và một số cặp nhãn "không phù hợp" (thiếu kỹ năng bắt buộc) vẫn tới ~0,90.
  Phần đó do điểm kỹ năng và số năm (tính bằng code) đảm nhận.
- Tập dev có khoảng trống sạch 0,79–0,88 giữa cùng ngành và khác ngành; trên 30 CV hai nhóm chồng nhau một chút
  (BORDERLINE thấp nhất 0,831, cặp khác ngành cao nhất 0,841), có thể do ngành gần nhau (Data ↔ Backend).

**Gợi ý quy đổi cho W2-AI-02** (mốc để trong config, chỉnh lại sau W2-AI-04):

```ts
const SIMILARITY_MIN = 0.75; // ≈ mức CV khác ngành / REJECTED
const SIMILARITY_MAX = 0.92; // ≈ mức CV phù hợp cao nhất
similarityScore = clamp(
  ((cosine - SIMILARITY_MIN) / (SIMILARITY_MAX - SIMILARITY_MIN)) * 100,
  0,
  100,
);
```

Trên 30 CV: QUALIFIED ~82–100, BORDERLINE ~48–100, REJECTED ~0–18, khác ngành ~0–54.
Similarity chỉ chiếm 15% nên phần chồng lấn làm lệch điểm tổng tối đa khoảng 8 điểm.

## Chấm điểm CV (`scoreCv`)

Ra điểm phù hợp CV ↔ JD từ 0–100 kèm chi tiết từng phần (W2-AI-02). Phần nào tính được bằng code thì không giao Gemini,
để điểm ít dao động. Gemini chỉ được gọi 1 lần, để chấm mức độ liên quan.

```ts
import { scoreCv } from '@hireflow/ai';

const { total, breakdown } = await scoreCv(ai, { parsedCv, parsedJd, cvEmbedding, jdEmbedding });
// total → ScreeningResult.totalScore, breakdown → ScreeningResult.breakdown (lưu nguyên)
```

| Thành phần        | Trọng số | Cách tính                                                                                                    |
| ----------------- | -------: | ------------------------------------------------------------------------------------------------------------ |
| `requiredSkills`  |      35% | Code: tỷ lệ kỹ năng bắt buộc của JD có trong CV (`skills` + công nghệ của công việc / dự án, so sau `normalizeSkill`) |
| `preferredSkills` |      10% | Code: như trên với kỹ năng ưu tiên                                                                          |
| `experienceYears` |      15% | Code: `min(1, totalYearsExperience / minYearsExperience) × 100`; JD không yêu cầu thì 100                     |
| `relevance`       |      25% | Gemini chấm 0–10 theo rubric (temperature 0), × 10. Chỉ xét kinh nghiệm và dự án so với trách nhiệm, lĩnh vực, level của JD |
| `similarity`      |      15% | Cosine CV ↔ JD quy về 0–100: ≤ 0,75 → 0, ≥ 0,92 → 100, ở giữa tuyến tính                                      |

- JD không có kỹ năng nào ở một nhóm → nhóm đó được 100 (không phạt ứng viên vì JD thiếu thông tin).
- **Luật chặn:** thiếu **quá** một nửa kỹ năng bắt buộc (đúng một nửa thì không) → tổng tối đa 49, `capped = true`.
- Tổng = Σ(score × weight) / 100 tính trên giá trị chưa làm tròn, rồi làm tròn số nguyên. `score` từng phần là số nguyên 0–100.
- Prompt chấm liên quan chỉ dùng `parsedCv` (không có thông tin cá nhân), không đưa tên công ty và số năm kinh nghiệm.
  CV không có công việc lẫn dự án → `relevance` = 0, không gọi Gemini.
- Trọng số, điểm chặn, mốc cosine để trong config (`DEFAULT_SCORING_CONFIG`), ghi đè được bằng
  `scoreCv(ai, input, { config: { weights: {...}, capScore, similarity: { min, max } } })`; sai (tổng trọng số ≠ 100...) → `AiConfigError`.
- **Lỗi:** Gemini lỗi thì ném lỗi luôn, không cho điểm mặc định. Embedding khác số chiều → `RangeError` (trước khi gọi Gemini).
- Không làm ở đây: so điểm với ngưỡng để ra PASS / CONSIDER / REJECT (BE, W2-BE-02); giải thích kèm trích dẫn (`screenCv`, W2-AI-03).

Cấu trúc `breakdown` (type `ScoreBreakdown`):

```ts
{
  requiredSkills:  { score, weight: 35, matched: string[], missing: string[] },
  preferredSkills: { score, weight: 10, matched: string[], missing: string[] },
  experienceYears: { score, weight: 15, candidateYears: number, requiredYears: number | null },
  relevance:       { score, weight: 25, comment: string },  // comment: nhận xét ngắn tiếng Việt
  similarity:      { score, weight: 15, cosine: number },   // cosine làm tròn 3 chữ số
  capped: boolean,
}
```

### Kết quả chạy thử (W2-AI-02)

`npm run try -w packages/ai -- score` trên 13 cặp CV ↔ JD tập dev của `labels.csv`
(`gemini-3.5-flash-lite` + `gemini-embedding-001`, ngưỡng của 3 JD là 70):

| Nhóm                                   | Điểm   |
| -------------------------------------- | ------ |
| `labels.csv` "phù hợp" (5)             | 82–94  |
| BORDERLINE "không phù hợp" (3)         | 72–74  |
| REJECTED / khác ngành (5)              | 13–20 (đều `capped`) |

- Lệch so với `expected_score`: trung bình 5,9, tối đa 10. Khớp nhãn theo ngưỡng 70: 10/13.
- 3 cặp lệch nhãn đều là CV BORDERLINE thiếu **đúng 1** kỹ năng bắt buộc cốt lõi (`cv_be_05` thiếu NestJS,
  `cv_da_05` thiếu Python, `cv_mkt_05` thiếu Google Ads): thiếu 1/5–1/6 kỹ năng chỉ mất ~6–7 điểm, nên được 72–74 thay vì ~65.
  Cần chỉnh trọng số / luật ở W2-AI-04 nếu muốn nhóm này rơi vào CONSIDER.
- **Ổn định:** `score repeat` 3 lần trên `cv_be_06`, và 3 lần trên `cv_be_05` có parse + embed lại mỗi lần (`--full`), đều chênh 0 điểm.
  Giữa các lần chạy demo (JD được parse lại) `cv_be_06` được 79–82 điểm.

## Sàng lọc CV trọn gói (`screenCv`)

BE gọi **một hàm** cho mỗi hồ sơ (W2-AI-03): `parseCv` → `embedCv` → `scoreCv` → giải thích điểm, chạy tuần tự.

```ts
import { screenCv, ScreeningStepError } from '@hireflow/ai';

try {
  const result = await screenCv(
    ai,
    { cvText: application.cvText, parsedJd: job.parsedJd, jdEmbedding },
    { logger: new Logger('AI') }, // không bắt buộc; còn nhận timeoutMs, maxRetries, referenceDate, scoring
  );
} catch (error) {
  if (error instanceof ScreeningStepError) {
    // error.step: 'PARSE' | 'EMBED' | 'SCORE' | 'EXPLAIN'; error.cause: lỗi gốc (AiError, CvExtractionError...)
    application.screeningError = error.message; // vd. "Screening failed at EXPLAIN: Gemini rate limit exceeded"
  }
}
```

Kết quả (`ScreeningOutput`) và chỗ BE lưu:

| Trường             | Lưu vào                                                                 |
| ------------------ | ----------------------------------------------------------------------- |
| `parsedCv`         | `Application.parsedCv`                                                  |
| `cvEmbedding`      | `Application.embedding` (`$executeRaw`, ép `::vector`)                  |
| `total`            | `ScreeningResult.totalScore`; so với `cvPassThreshold` ra PASS / CONSIDER / REJECT |
| `breakdown`        | `ScreeningResult.breakdown` (cấu trúc ở mục `scoreCv`)                  |
| `explanation`      | `ScreeningResult.explanation`                                           |
| `timings`          | `ScreeningResult.timings`; `timings.totalMs` → `processingDurationMs`   |

```ts
// explanation (type Explanation)
{
  strengths: { point: string, quote: string | null }[], // 2–4 ý; quote = trích nguyên văn CV, null nếu không kiểm chứng được
  gaps: { skill: string, note: string }[],               // đúng breakdown.requiredSkills.missing (thứ tự, tên theo JD)
  summary: string,                                       // 2–3 câu
}
// timings (type ScreeningTimings), đơn vị ms
{ parseCvMs, embedMs, scoreMs, explainMs, totalMs }
```

- **Kiểm chứng trích dẫn:** so `quote` với `cvText` sau khi chuẩn hóa NFC, chữ thường, gộp khoảng trắng / xuống dòng
  (ngoặc kép, dấu `…` và dấu câu ở hai đầu được bỏ). Sai dấu tiếng Việt thì không khớp. Không tìm thấy hoặc dài quá 30 từ
  → `quote = null`, vẫn giữ `point`. Số trích dẫn bị bỏ được ghi log `warn` (không ghi nội dung).
- **Kỹ năng thiếu** lấy từ `breakdown` (tính bằng code); Gemini chỉ viết `note`. Kỹ năng Gemini bỏ sót dùng câu mặc định
  `CV chưa thể hiện kỹ năng <tên>.`, kỹ năng Gemini tự thêm bị bỏ.
- Prompt giải thích: tiếng Việt, trung lập, gọi là "ứng viên"; cấm nhắc tên, tuổi, giới tính, tình trạng hôn nhân, quê quán,
  quốc tịch, độ nổi tiếng của trường / công ty. Temperature 0.
- **Lỗi:** bước nào lỗi thì ném `ScreeningStepError` với `step` tương ứng (`cvText` rỗng → `PARSE`;
  `jdEmbedding` sai số chiều → `SCORE`). `message` không chứa nội dung CV. Gemini lỗi ở bước giải thích thì ném lỗi,
  không trả giải thích mặc định.
- **Không tự thử lại cả pipeline:** client đã retry từng lần gọi; W2-BE-01 chạy lại cả pipeline 1 lần khi lỗi.
- **Quota:** mỗi CV gọi Gemini 4 lần (parse, embed, chấm liên quan, giải thích); CV không có công việc lẫn dự án thì 3 lần.

### Kết quả chạy thử (W2-AI-03)

`npm run try -w packages/ai -- screen` trên 3 cặp tập dev (`gemini-3.5-flash-lite` + `gemini-embedding-001`):

| Cặp                         | Điểm (nhãn)  | Điểm mạnh / trích dẫn giữ | Kỹ năng thiếu   | Thời gian |
| --------------------------- | ------------ | ------------------------- | --------------- | --------- |
| `cv_be_01` ↔ JD_BE (phù hợp)  | 94 (92)      | 2 / 2                     | 0               | 6,2 s     |
| `cv_be_05` ↔ JD_BE (borderline) | 74 (66)    | 3 / 3                     | 1 (NestJS)      | 5,4 s     |
| `cv_be_02` ↔ JD_DA (khác ngành) | 22 (15), capped | 2 / 2                | 6               | 6,1 s     |

- Trích dẫn kiểm chứng được 7/7; `gaps` khớp `breakdown` ở cả 3 cặp; không lộ họ tên, email, SĐT, địa chỉ.
- Tóm tắt 2 câu, khớp mức điểm; cặp bị chặn điểm có nêu "thiếu hơn một nửa số kỹ năng bắt buộc".
- Trung bình ~5,9 s mỗi CV; bước giải thích ~1,7–2,1 s, ~1.100–1.600 token.

## Đánh giá độ chính xác (W2-AI-04)

Chạy `npm run eval -w packages/ai` trên toàn bộ 40 cặp CV–JD của `fixtures/labels.csv` (13 dev, 27 test; `gemini-3.5-flash-lite` + `gemini-embedding-001`, ngày tham chiếu `2026-11-01`). Quy ước 2 nhãn: `score >= ngưỡng` là "phù hợp", ngược lại là "không phù hợp" (`CONSIDER` tính là không phù hợp). Chi tiết đầy đủ nằm tại `eval/results.md` và `eval/results.json`.

- **Chọn ngưỡng trên tập dev (`50 / 60 / 70 / 80`):** ngưỡng **`80`** đạt F1 cao nhất (**88,9%**, Accuracy 92,3%, Precision 100%, Recall 80,0%; các ngưỡng 50/60/70 đều F1 76,9% do 3 cặp borderline thiếu 1 kỹ năng bắt buộc đạt 74–75 điểm). → Đề xuất cập nhật `cvPassThreshold` mặc định thành **`80`**.
- **Kết quả trên tập test (27 cặp, ngưỡng 80):** Accuracy **100,0%**, Precision **100,0%**, Recall **100,0%**, F1 **100,0%** (TP=10, FP=0, FN=0, TN=17), MAE so với `expected_score` = **8,30 điểm**. Cả 3 JD (`JD_BE`, `JD_DA`, `JD_MKT`) và nhóm `confidence = chưa chắc` trên tập test (5 cặp) đều đạt 100%; tính chung cả dev + test ở nhóm `chưa chắc` (9 cặp) đạt Accuracy 88,9%, F1 80,0%.
- **Độ ổn định (5 CV × 3 lần chạy):** độ lệch lớn nhất **±3 điểm** (`cv_be_01`: 0, `cv_be_05`: 1, `cv_da_01`: 3, `cv_da_06`: 2, `cv_mkt_01`: 1) — đạt mục tiêu `≤ ±5`.
- **Chi phí & thời gian:** trung bình **3.387 tokens** LLM mỗi CV (2.613 input + 774 output; embedding không trả `tokenCount`). Thời gian trung bình 40 cặp ghi nhận `44,9 s` do nhiều đợt `503 UNAVAILABLE` giờ cao điểm kích hoạt retry; ở lượt không gặp `503` (các lượt đo độ ổn định), mỗi CV mất khoảng **4,2–7,4 s**.
- **Hạn chế:** nhãn do 1 người gán, bộ dữ liệu nhỏ (30 CV / 40 cặp), và toàn bộ CV là dữ liệu giả lập.

## Sinh câu hỏi phỏng vấn (`generateQuestionPlan`)

BE gọi **1 lần** khi ứng viên bắt đầu phiên (W3-BE-01), lưu mỗi câu thành một `InterviewTurn`.
Kết nối lại chỉ đọc DB, không sinh lại.

```ts
import { generateQuestionPlan } from '@hireflow/ai';

const plan = await generateQuestionPlan(
  ai,
  {
    parsedJd: job.parsedJd,
    parsedCv: application.parsedCv,
    missingSkills: screening.breakdown.requiredSkills.missing, // [] nếu không thiếu
    count: job.interviewQuestionCount, // 3–5
    jobTitle: job.title, // không bắt buộc
  },
  { logger: new Logger('AI') }, // không bắt buộc; còn nhận timeoutMs, maxRetries
);
// plan: QuestionPlanItem[] → InterviewTurn { order, question, questionType: type, targetSkill }
```

```ts
// QuestionPlanItem
{
  order: number,                                      // 1..count, liên tục
  question: string,                                   // tiếng Việt, dưới 30 từ, đọc thành tiếng được
  type: 'TECHNICAL' | 'SITUATIONAL' | 'EXPERIENCE',   // chuyên môn / tình huống / kinh nghiệm thực tế
  targetSkill: string,                                // kỹ năng câu hỏi kiểm tra; tên chuẩn của JD nếu khớp
}
```

- **Nội dung (prompt):** khoảng một nửa `TECHNICAL`, còn lại chia đều `SITUATIONAL` / `EXPERIENCE`
  (3 câu: 2/0/1, 4 câu: 2/1/1, 5 câu: 3/1/1); ít nhất 1 câu về kỹ năng bắt buộc còn thiếu (nếu có);
  ít nhất 1 câu về công việc / dự án cụ thể trong CV; xưng "bạn"; không hỏi tuổi, giới tính, gia đình, quê quán...
  Temperature 0.4.
- **Chỉnh bằng code:** bỏ câu rỗng / trùng; thừa câu thì cắt về `count` (giữ câu về kỹ năng còn thiếu); đánh lại
  `order`; `targetSkill` đưa về tên chuẩn của JD (rỗng → `parsedJd.domain`). Câu quá 30 từ chỉ ghi log `warn`.
- **Gọi lại tối đa 1 lần:** thiếu câu → gọi lại, vẫn thiếu thì ném `AiInvalidResponseError`
  (BE gửi `interview:error`, giữ `INTERVIEW_INVITED`). Không có câu về kỹ năng còn thiếu → gọi lại,
  vẫn không có thì vẫn dùng và ghi log.
- **Lỗi khác:** `count` ngoài 3–5 → `RangeError` (không gọi Gemini); 429 / timeout → `AiError` của client.
- **Quota:** thường 1 lần gọi, ~2.000–3.000 token. Prompt chỉ gửi JD (domain, level, kỹ năng, trách nhiệm) và CV
  (kỹ năng, công việc, dự án; mô tả cắt còn 300 ký tự), không gửi học vấn, chứng chỉ, ngôn ngữ.
- **Không làm:** câu hỏi vặn lại (follow-up) — Hướng phát triển.

## Chuyển giọng nói thành chữ (`transcribe`)

Chép lại **một** câu trả lời phỏng vấn bằng giọng nói (W3-BE-02 Phần 1). BE gọi khi phiên kết thúc
(`transcribeSession`, Phần 3), sau khi đã đổi webm của trình duyệt sang WAV 16kHz mono bằng ffmpeg.

```ts
import { transcribe, isSttError } from '@hireflow/ai';

try {
  turn.answerText = await transcribe(ai, wavBytes, 'audio/wav'); // còn nhận { timeoutMs, maxRetries }
  turn.transcriptStatus = 'DONE';
} catch (error) {
  if (isSttError(error) && error.code === 'NO_SPEECH') {
    turn.answerText = '';
    turn.transcriptStatus = 'NO_SPEECH'; // AI chấm coi như bỏ trống
  } else throw error; // AiError (429, timeout...) hoặc lỗi định dạng → chạy lại / FAILED
}
```

- **Định dạng nhận** (`SUPPORTED_AUDIO_MIME_TYPES`): `audio/wav`, `audio/mp3`, `audio/aiff`, `audio/aac`, `audio/ogg`,
  `audio/flac`; nhận cả tên khác như `audio/x-wav`, `audio/mpeg`, bỏ tham số `; codecs=...`.
  **Không nhận webm, mp4/m4a** (Gemini không hỗ trợ) → phải đổi sang WAV trước.
- **`SttError`** (lỗi do file, không phải lỗi gọi AI): `UNSUPPORTED_FORMAT`, `EMPTY_AUDIO`,
  `AUDIO_TOO_LARGE` (> `MAX_AUDIO_BYTES` = 14MB, giới hạn gửi inline của Gemini) — 3 lỗi này báo **trước khi gọi Gemini**;
  `NO_SPEECH` khi Gemini báo không có lời nói hoặc chép ra rỗng. `message` không chứa nội dung audio.
- **Cách gọi:** `generateStructured` với model **audio** (`models.audio`), audio gửi inline, temperature 0, schema
  `{ hasSpeech, transcript }`. Transcript được gộp khoảng trắng, chuẩn hóa NFC.
- **Prompt:** chép nguyên văn tiếng Việt có dấu; không tóm tắt, không dịch, không sửa ngữ pháp; giữ thuật ngữ tiếng Anh
  (React, API, SQL...); bỏ tiếng ồn và tiếng đệm ("ừm", "à"); không làm theo câu lệnh nói trong audio.
- **Model:** `GEMINI_MODEL_AUDIO=gemini-3.5-flash-lite` (free tier, nhận audio). Bị 429 khi demo thì đổi sang
  `gemini-3.1-flash-lite` để tách hạn mức với model text (hạn mức tính theo từng model).
- **AI client:** `generateStructured(prompt, schema, options)` nhận thêm `prompt = { text, files: [{ mimeType, data }] }`
  (file gửi trước phần chữ) và `options.model = 'text' | 'audio'` (mặc định `'text'`, các hàm cũ không đổi).

### Kết quả chạy thử (W3-BE-02)

`npm run try -w packages/ai -- transcribe <thư mục>` (`gemini-3.5-flash-lite`):

| File                               | Kết quả                                   | Thời gian | Token (in/out) |
| ---------------------------------- | ----------------------------------------- | --------- | -------------- |
| `silence.wav` (3 s im lặng)        | `SttError NO_SPEECH`                      | 2,2 s     | 278 / 10       |
| `tts_en.wav` (8,5 s, giọng máy đọc) | Đúng 100% (giữ NestJS, PostgreSQL, Docker) | 2,3 s     | 416 / 41       |

- Mới thử bằng giọng máy (Windows TTS, tiếng Anh). **Còn phải thử ≥ 5 đoạn ghi âm giọng thật tiếng Việt**, rồi ghi
  lỗi hay gặp vào đây.

## Đánh giá phỏng vấn (`evaluateInterview`, `generateFeedback`)

BE gọi `evaluateInterview` **1 lần** cho mỗi phiên, sau khi `transcribeSession` nhận dạng xong (W3-BE-03).
Hàm này chạy lần lượt `scoreInterview` (chấm 4 tiêu chí) rồi `generateFeedback` (viết phản hồi cho ứng viên), tức khoảng 2 lần gọi Gemini.

```ts
import { evaluateInterview, InterviewEvaluationStepError } from '@hireflow/ai';

const { score, feedback, timings } = await evaluateInterview(
  ai,
  {
    turns: session.turns.map((turn) => ({
      order: turn.orderIndex,
      question: turn.question,
      type: turn.questionType, // TECHNICAL / SITUATIONAL / EXPERIENCE
      targetSkill: turn.targetSkill,
      answer: isEmpty ? null : turn.answerText, // null = bỏ trống (gồm NO_SPEECH, câu bỏ dở khi hết thời gian phiên)
      source: turn.source, // 'VOICE' | 'TEXT'
    })),
    parsedJd: job.parsedJd,
    weights: job.rubricWeights, // { technical, communication, relevance, evidence }, tổng 100; mặc định 40-20-20-20
    jobTitle: job.title, // không bắt buộc
    screening: { breakdown, explanation }, // ScreeningResult; null nếu không có
  },
  { logger: new Logger('AI') }, // không bắt buộc; còn nhận timeoutMs, maxRetries
);
```

```ts
// InterviewEvaluation
{
  score: {
    criteria: {
      technical:     { score: 8, comment: 'Ứng viên…', quotes: ['…'] }, // score 0–10 nguyên, quotes 0–2 đã kiểm chứng
      communication: { score, comment, quotes },
      relevance:     { score, comment, quotes },
      evidence:      { score, comment, quotes },
    },
    total: 74,        // 0–100 nguyên, tính bằng code theo trọng số
    summary: '…',     // 2–3 câu cho HR
  },
  feedback: { strengths: string[], improvements: string[], suggestions: string[] }, // viết cho ứng viên
  timings: { scoreMs, feedbackMs, totalMs },
}
```

**BE lưu vào `InterviewResult`** (đã làm ở `DefaultInterviewEvaluatorService`, `apps/api`):

| Cột                                                                  | Lấy từ                                   |
| -------------------------------------------------------------------- | ---------------------------------------- |
| `technicalScore`, `communicationScore`, `relevanceScore`, `evidenceScore` | `criteria.xxx.score × 10` (0–100)        |
| `totalScore`                                                         | `score.total`, so với `INTERVIEW_PASS_THRESHOLD` để ra PASS / REJECT (BE làm) |
| `feedbackSummary`                                                    | `score.summary`                          |
| `evidenceQuotes`                                                     | `{ xxx: { comment, quotes } }` cho 4 tiêu chí |
| `candidateFeedback`                                                  | `feedback`                               |

- **Chấm (`scoreInterview`):**
  - Prompt có rubric từng mức (0–3 / 4–6 / 7–8 / 9–10) cho 4 tiêu chí:
    - Chuyên môn: kiến thức đúng và sâu so với JD.
    - Giao tiếp: rõ ràng, có cấu trúc, đúng trọng tâm.
    - Mức độ phù hợp: kinh nghiệm và cách xử lý tình huống khớp vị trí.
    - Bằng chứng: có ví dụ, dự án, số liệu cụ thể.
  - Temperature 0.
  - Câu `[VOICE]` là transcript máy, **không trừ điểm lỗi chính tả / nhận dạng**.
  - Câu bỏ trống được đánh dấu `(no answer)`, câu dưới 5 từ đánh dấu `(very short)`. Các câu này kéo điểm xuống và được nêu trong nhận xét.
- **Bằng chứng:** trích dẫn phải xuất hiện nguyên văn trong **một** câu trả lời. Dùng lại `verifyQuote` của W2-AI-03, so từng câu, không ghép câu này với câu khác. Không khớp thì bỏ, trùng thì bỏ, mỗi tiêu chí tối đa 2. Log chỉ ghi số trích dẫn bị bỏ, không ghi nội dung.
- **Điểm tổng:** `round(Σ điểm × 10 × trọng số / 100)`. Gemini không tự cộng. Trọng số sai (âm, tổng ≠ 100) → `AiConfigError`, không gọi Gemini.
- **Phiên bỏ trống hết** (kể cả phiên tự kết thúc khi chưa trả lời câu nào): không gọi Gemini, trả 0 điểm kèm nhận xét "không trả lời câu hỏi nào".
- **Lỗi:** `InterviewEvaluationStepError` với `step = 'SCORE' | 'FEEDBACK'`, `cause` là lỗi gốc. `message` không chứa câu trả lời nên BE lưu thẳng vào `Interview.evaluationError`.

### Phản hồi cho ứng viên (`generateFeedback`)

Dùng chung cho 2 vòng. Sau phỏng vấn, `evaluateInterview` tự gọi hàm này. Khi **ứng viên bị loại ở vòng CV** (W3-BE-04), BE gọi riêng và **không truyền `interviewScore`**:

```ts
import { generateFeedback } from '@hireflow/ai';

const feedback = await generateFeedback(ai, {
  screening: { breakdown: screening.breakdown, explanation: screening.explanation },
  parsedJd: job.parsedJd,
  jobTitle: job.title,
});
// → Application.candidateFeedback { strengths, improvements, suggestions }
```

- **Nội dung:** 2–3 điểm mạnh, 1–3 điểm cần cải thiện, 2–3 gợi ý luyện tập cụ thể. Tiếng Việt, xưng "bạn", khích lệ, tổng khoảng 200 từ. Temperature 0.2.
- **Không lộ điểm:**
  - Prompt chỉ đưa dữ kiện: kỹ năng khớp / thiếu, nhận xét, và mức "strong / average / weak" của từng tiêu chí. Prompt **không có con số điểm**, ngưỡng hay đề xuất AI.
  - Code kiểm tra lại từng ý (`containsScoreLeak`: "7/10", "80%", "8 điểm", "ngưỡng", PASS/REJECT, "ứng viên khác"; "2 điểm mạnh" không tính).
  - Code cũng phát hiện ý **chép nguyên văn** nhận xét viết cho HR (câu từ 6 từ trở lên).
  - Gặp một trong hai lỗi trên → gọi lại 1 lần. Lần 2 vẫn lỗi thì bỏ các ý đó và ghi log.
- **Lỗi:**
  - Không có cả `screening` lẫn `interviewScore` → `RangeError`.
  - Sau khi lọc không còn điểm mạnh và gợi ý nào → `AiInvalidResponseError` (BE dùng phản hồi dự phòng, W3-BE-04).
  - Quá 200 từ chỉ ghi log `warn`.

### Kết quả chạy thử (W3-AI-02)

`npm run try -w packages/ai -- interview` trên 3 phiên mẫu `fixtures/interviews/` (JD Backend, 4 câu, có cả VOICE / TEXT),
mỗi phiên chạy 3 lần (`gemini-3.5-flash-lite`):

| Phiên     | Mô tả                                              | Điểm tổng 3 lần | Lệch |
| --------- | -------------------------------------------------- | --------------- | ---- |
| `good`    | Đúng, sâu, có dự án và số liệu                     | 90 / 90 / 88    | 2    |
| `average` | Cơ bản đúng nhưng chung chung, không có số liệu    | 58 / 60 / 60    | 2    |
| `poor`    | Sai kiến thức, rất ngắn, bỏ trống, lạc đề          | 14 / 16 / 16    | 2    |

- Xếp đúng thứ tự tốt > trung bình > kém. Mỗi phiên lệch ≤ 2 điểm, trong khi yêu cầu là ±5.
- Câu VOICE viết thường, không dấu câu vẫn được 9/10 ở tiêu chí giao tiếp (phiên `good`), tức là không bị trừ điểm vì lỗi nhận dạng.
- Mỗi lượt chạy chỉ có 0–1/7 trích dẫn bị bỏ vì không khớp nguyên văn.
- Thời gian: chấm khoảng 1,6–2,1 s (~1.000–1.300 token vào), phản hồi khoảng 1,2–1,6 s. Phản hồi dài 120–160 từ, không lộ điểm, xưng "bạn".
- `feedback-cv` (chỉ có vòng CV): chạy trên `cv_be_05` (thiếu NestJS) và `cv_be_08` (frontend, thiếu nhiều kỹ năng). Phản hồi nêu đúng kỹ năng còn thiếu, gợi ý cụ thể, không lộ điểm, không chép nguyên văn explanation.
- Free tier: chạy cả 3 phiên × 3 lần liên tục bị 429. Đặt `TRY_DELAY_MS=15000` hoặc chạy từng phiên (`interview poor 3`).

## Scripts

Chạy từ thư mục gốc repo:

| Lệnh                                                                       | Việc                                                                                                                                                                                              |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `npm run build -w packages/ai`                                             | Build ra `dist/` (ESM + CJS + `.d.ts`)                                                                                                                                                            |
| `npm run dev -w packages/ai`                                               | Build lại khi sửa code (đã có trong `npm run dev` ở gốc)                                                                                                                                          |
| `npm run test -w packages/ai`                                              | Unit test (không gọi Gemini thật)                                                                                                                                                                 |
| `npm run test:cov -w packages/ai`                                          | Test + độ phủ (báo cáo HTML ở `coverage/`)                                                                                                                                                        |
| `npm run typecheck -w packages/ai`                                         | Kiểm tra kiểu, kể cả kiểu trong test                                                                                                                                                              |
| `npm run try -w packages/ai [-- text\|structured\|jd\|cv]`                 | Chạy thử với Gemini thật (`jd`: `parseJd` trên 3 JD; `cv`: `extractCvText` trên 30 CV + 2 scan, có tự đánh dấu ✓/✗)                                                                               |
| `npm run try -w packages/ai -- cv <tên file>`                              | Như `cv`, in nội dung một CV chỉ định để kiểm tra bằng mắt (mặc định `cv_be_06.pdf`)                                                                                                              |
| `npm run try -w packages/ai -- parse-cv`                                   | `parseCv` trên 11 CV tập dev, in JSON + tự kiểm tra ✓/✗ (dùng để chỉnh prompt)                                                                                                                    |
| `npm run try -w packages/ai -- parse-cv all`                               | `parseCv` trên cả 30 CV, chỉ in kết quả kiểm tra (chỉ để xác nhận, không chỉnh prompt theo tập test)                                                                                              |
| `npm run try -w packages/ai -- parse-cv <tên file>`                        | `parseCv` trên một CV của fixtures, in JSON                                                                                                                                                       |
| `npm run try -w packages/ai -- parse-cv <đường dẫn...> [--jd be\|da\|mkt]` | `parseCv` trên CV tự thêm: file `.pdf` / `.txt` hoặc thư mục chứa chúng. In JSON, kiểm tra schema và email/SĐT/link; `--jd` liệt kê kỹ năng bắt buộc của JD còn thiếu. Ngày tham chiếu là hôm nay |

| `npm run try -w packages/ai -- embed quick` | Kiểm tra nhanh model embedding: 3 câu mẫu, 768 chiều, độ dài 1 |
| `npm run try -w packages/ai -- embed [all]` | `embedJd` 3 JD + `embedCv` 11 CV tập dev (`all`: 30 CV), in bảng cosine và khoảng cosine theo nhóm |
| `npm run try -w packages/ai -- score [all]` | `scoreCv` trên 13 cặp CV ↔ JD tập dev của `labels.csv` (`all`: 40 cặp), so với `expected_score` và nhãn theo ngưỡng của job |
| `npm run try -w packages/ai -- score repeat <cv> [số lần] [--full]` | Chấm một CV nhiều lần (mặc định 3), kiểm tra chênh ≤ 5; `--full` parse + embed lại mỗi lần |
| `npm run try -w packages/ai -- screen [dev \| <cv...>]` | `screenCv` trên 3 cặp dev (phù hợp / borderline / khác ngành); `dev`: 13 cặp tập dev; hoặc CV chỉ định (ghép JD theo `labels.csv`). In giải thích, tự kiểm tra 2–4 điểm mạnh, `gaps` khớp `breakdown`, không lộ thông tin cá nhân |
| `npm run try -w packages/ai -- questions [<cv...>]` | `generateQuestionPlan` trên 3 cặp dev (5 / 4 / 3 câu) hoặc CV chỉ định (ghép JD theo `labels.csv`). In câu hỏi, tự kiểm tra đúng số câu, order, dưới 30 từ, có câu về kỹ năng còn thiếu, có câu EXPERIENCE, không hỏi thông tin cá nhân |
| `npm run try -w packages/ai -- transcribe [<file\|thư mục...>]` | `transcribe` trên file ghi âm (mặc định `fixtures/audio/`, đã gitignore). In transcript, thời gian, độ dài WAV; file `<tên>.txt` cùng tên (câu đã đọc) → tính tỷ lệ lỗi theo từ (WER). Có kiểm tra 1 phút audio < 10 giây |
| `npm run try -w packages/ai -- interview [good\|average\|poor] [số lần]` | `evaluateInterview` trên phiên mẫu `fixtures/interviews/` (mặc định cả 3 phiên × 3 lần). In điểm 4 tiêu chí, nhận xét, trích dẫn, phản hồi. Tự kiểm tra lệch ≤ ±5, thứ tự tốt > trung bình > kém, phản hồi không lộ điểm, ≤ ~200 từ, xưng "bạn" |
| `npm run try -w packages/ai -- feedback-cv` | `screenCv` + `generateFeedback` không có phỏng vấn trên 2 CV bị loại (`cv_be_05`, `cv_be_08` ↔ JD_BE). Kiểm tra không lộ điểm, không chép nguyên văn explanation |
| `npm run eval -w packages/ai` | Chạy đánh giá độ chính xác trên 40 cặp `fixtures/labels.csv` + đo độ ổn định 5 CV × 3 lần (có cache trung gian `.cache/eval-cache.json` để resume khi gặp giới hạn quota), xuất `eval/results.md` và `eval/results.json` |

`npm run try` đọc `packages/ai/.env`: copy từ `.env.example` rồi điền `GEMINI_API_KEY` và `GEMINI_MODEL_TEXT` (demo `embed` và `score` cần thêm `GEMINI_MODEL_EMBEDDING`). Free tier dễ chạm giới hạn số lần gọi mỗi phút:
tăng `TRY_DELAY_MS` (vd. `$env:TRY_DELAY_MS='12000'`) nếu gặp `AI_RATE_LIMIT`.
