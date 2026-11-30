import { PrismaPg } from '@prisma/adapter-pg';
import bcrypt from 'bcryptjs';
import 'dotenv/config';
import {
  AiRecommendation,
  AnswerSource,
  ApplicationStatus,
  JobLevel,
  JobStatus,
  PrismaClient,
  Role,
  TurnTranscriptStatus,
} from '../src/generated/prisma/client.js';

const connectionString = process.env.DATABASE_URL;
if (!connectionString) {
  throw new Error('Missing DATABASE_URL in environment variables');
}

const adapter = new PrismaPg({ connectionString });
const prisma = new PrismaClient({ adapter });

const SEED_JOBS = [
  {
    id: 'd19e9185-1715-46a2-94b2-e1e779a1d123',
    title: 'Senior Backend NodeJS / NestJS Developer',
    description:
      'Chúng tôi tìm kiếm Senior Backend Developer tham gia phát triển hệ thống nền tảng tuyển dụng thông minh. Bạn sẽ chịu trách nhiệm thiết kế kiến trúc hệ thống, phát triển RESTful API hiệu năng cao bằng NestJS, tối ưu hóa cơ sở dữ liệu PostgreSQL và tích hợp các pipeline hàng đợi xử lý bất đồng bộ.',
    requirements:
      'Tối thiểu 3 năm kinh nghiệm phát triển Backend với NodeJS/TypeScript và NestJS. Thành thạo PostgreSQL, thiết kế RESTful API và làm việc với Docker.',
    requiredSkills: ['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'RESTful API', 'Docker'],
    preferredSkills: ['Redis', 'BullMQ', 'AWS S3', 'Microservices', 'GraphQL'],
    minYearsExperience: 3,
    level: JobLevel.SENIOR,
    cvPassThreshold: 70,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 40,
      communication: 20,
      relevance: 20,
      evidence: 20,
    },
  },
  {
    id: 'b7e1c0de-5a11-4c3e-9d2a-7f00000be001',
    title: 'Backend Engineer (Node.js / NestJS)',
    description:
      'Tham gia phát triển các dịch vụ backend cốt lõi bằng Node.js, NestJS và PostgreSQL, xây dựng API ổn định, bảo mật và tối ưu hiệu năng cho sản phẩm SaaS.',
    requirements: 'Tối thiểu 2 năm kinh nghiệm Node.js/TypeScript, NestJS, PostgreSQL và Docker.',
    requiredSkills: ['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'RESTful API', 'Docker'],
    preferredSkills: ['Redis', 'BullMQ', 'AWS S3', 'Unit Test'],
    minYearsExperience: 2,
    level: JobLevel.MIDDLE,
    cvPassThreshold: 70,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 40,
      communication: 20,
      relevance: 20,
      evidence: 20,
    },
  },
  {
    id: 'e28f8296-2826-57b3-85c3-f2f880b2e234',
    title: 'Middle / Senior Data Analyst',
    description:
      'Vị trí Data Analyst chịu trách nhiệm phân tích sâu dữ liệu người dùng và kinh doanh, xây dựng các Dashboard trực quan hóa dữ liệu theo thời gian thực, thiết kế các mô hình chỉ số KPI và phối hợp với ban điều hành để đưa ra các đề xuất tối ưu hóa tăng trưởng dựa trên dữ liệu thực chứng.',
    requirements:
      'Tối thiểu 2 năm kinh nghiệm phân tích dữ liệu. Thành thạo SQL, Python và PowerBI, có nền tảng vững về thống kê và thiết kế chỉ số KPI.',
    requiredSkills: ['SQL', 'Python', 'PowerBI', 'Data Analysis', 'Statistics'],
    preferredSkills: ['Tableau', 'Pandas', 'ETL', 'BigQuery', 'Data Modeling'],
    minYearsExperience: 2,
    level: JobLevel.MIDDLE,
    cvPassThreshold: 70,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 35,
      communication: 25,
      relevance: 20,
      evidence: 20,
    },
  },
  {
    id: 'f39a9307-3937-68c4-96d4-a3a991c3f345',
    title: 'Digital Marketing Specialist',
    description:
      'Chúng tôi tìm kiếm Digital Marketing Specialist nhiệt huyết để dẫn dắt các chiến dịch tiếp thị số đa kênh. Bạn sẽ phụ trách tối ưu hóa công cụ tìm kiếm (SEO), vận hành quảng cáo trả phí (Google Ads, Meta Ads), sáng tạo nội dung chuyển đổi và đo lường hiệu quả chiến dịch bằng dữ liệu phân tích.',
    requirements:
      'Tối thiểu 2 năm kinh nghiệm triển khai SEO, Google Ads, Meta Ads và phân tích hiệu quả chiến dịch qua Google Analytics.',
    requiredSkills: ['SEO', 'Google Ads', 'Meta Ads', 'Content Marketing', 'Google Analytics'],
    preferredSkills: ['TikTok Ads', 'Copywriting', 'Email Marketing', 'Canva', 'A/B Testing'],
    minYearsExperience: 2,
    level: JobLevel.MIDDLE,
    status: JobStatus.OPEN,
    cvPassThreshold: 70,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 30,
      communication: 30,
      relevance: 25,
      evidence: 15,
    },
  },
  {
    id: 'a1b2c3d4-1111-4aaa-8bbb-111111111105',
    title: 'Senior Frontend React / TypeScript Engineer',
    description:
      'Xây dựng giao diện web hiệu năng cao, trải nghiệm mượt mà cho nền tảng SaaS tuyển dụng và thương mại điện tử. Phối hợp chặt chẽ với Product Designer và Backend để tối ưu Core Web Vitals, accessibility và kiến trúc component.',
    requirements:
      'Tối thiểu 3 năm kinh nghiệm React, TypeScript, Tailwind CSS và quản lý state (TanStack Query / Zustand). Có kinh nghiệm tối ưu bundle và viết test bằng Vitest / Testing Library.',
    requiredSkills: ['React', 'TypeScript', 'Tailwind CSS', 'REST API', 'Git'],
    preferredSkills: ['Next.js', 'TanStack Query', 'Vitest', 'Vite', 'Accessibility'],
    minYearsExperience: 3,
    level: JobLevel.SENIOR,
    status: JobStatus.OPEN,
    cvPassThreshold: 70,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 35,
      communication: 25,
      relevance: 20,
      evidence: 20,
    },
  },
  {
    id: 'a1b2c3d4-2222-4aaa-8bbb-222222222206',
    title: 'QA Automation Engineer (Playwright / Cypress)',
    description:
      'Thiết kế chiến lược kiểm thử tự động end-to-end và API cho hệ thống microservices, tích hợp kiểm thử vào pipeline CI/CD để đảm bảo chất lượng phát hành liên tục.',
    requirements:
      'Tối thiểu 2 năm kinh nghiệm Automation Testing với Playwright hoặc Cypress, thành thạo TypeScript/JavaScript, kiểm thử API và viết test plan rõ ràng.',
    requiredSkills: ['Playwright', 'TypeScript', 'API Testing', 'CI/CD', 'SQL'],
    preferredSkills: ['Cypress', 'Postman', 'Docker', 'Performance Testing', 'Jest'],
    minYearsExperience: 2,
    level: JobLevel.MIDDLE,
    status: JobStatus.OPEN,
    cvPassThreshold: 65,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 35,
      communication: 20,
      relevance: 25,
      evidence: 20,
    },
  },
  {
    id: 'a1b2c3d4-3333-4aaa-8bbb-333333333307',
    title: 'DevOps / Cloud Infrastructure Engineer',
    description:
      'Vận hành hạ tầng cloud trên AWS, tự động hóa triển khai bằng Terraform và Kubernetes, thiết lập hệ thống giám sát, cảnh báo và đảm bảo SLA 99.95% cho các dịch vụ production.',
    requirements:
      'Tối thiểu 3 năm kinh nghiệm Docker, Kubernetes, AWS, Terraform và CI/CD (GitHub Actions / GitLab CI).',
    requiredSkills: ['Docker', 'Kubernetes', 'AWS', 'Terraform', 'CI/CD', 'Linux'],
    preferredSkills: ['Prometheus', 'Grafana', 'PostgreSQL', 'Helm', 'Nginx'],
    minYearsExperience: 3,
    level: JobLevel.SENIOR,
    status: JobStatus.CLOSED,
    cvPassThreshold: 70,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 40,
      communication: 15,
      relevance: 25,
      evidence: 20,
    },
  },
  {
    id: 'a1b2c3d4-4444-4aaa-8bbb-444444444408',
    title: 'Product Designer (UI/UX)',
    description:
      'Chịu trách nhiệm nghiên cứu hành vi người dùng, thiết kế wireframe, prototype và hệ thống Design System trên Figma cho các sản phẩm web & mobile của Rik Tech.',
    requirements:
      'Tối thiểu 2 năm kinh nghiệm thiết kế UI/UX sản phẩm số, thành thạo Figma, tư duy hệ thống và khả năng trình bày giải pháp thiết kế dựa trên dữ liệu.',
    requiredSkills: ['Figma', 'UI/UX Design', 'Design System', 'Prototyping', 'User Research'],
    preferredSkills: ['HTML/CSS', 'Usability Testing', 'Motion Design', 'Product Thinking'],
    minYearsExperience: 2,
    level: JobLevel.MIDDLE,
    status: JobStatus.CLOSED,
    cvPassThreshold: 65,
    interviewQuestionCount: 3,
    rubricWeights: {
      technical: 30,
      communication: 30,
      relevance: 20,
      evidence: 20,
    },
  },
];

const SEED_COMPANY = {
  name: 'Công ty Rik Tech',
  shortName: 'Rik Tech',
  tagline: 'Kiến tạo sản phẩm số cho hàng triệu người dùng Việt',
  industry: 'Phần mềm / Công nghệ thông tin',
  companySize: '200-500 nhân viên',
  foundedYear: 2016,
  address: 'Tầng 12, Toà nhà Rik Tech, Khu Công nghệ cao, TP. Thủ Đức, TP. Hồ Chí Minh',
  website: 'https://riktech.example',
  contactEmail: 'tuyendung@riktech.example',
  phone: '(028) 3800 0000',
  description:
    'Rik Tech là công ty công nghệ phát triển các nền tảng thương mại điện tử, thanh toán số và phân tích dữ liệu cho doanh nghiệp vừa và nhỏ. Với đội ngũ hơn 300 kỹ sư, chuyên gia dữ liệu và marketing, chúng tôi vận hành các sản phẩm phục vụ hơn 2 triệu người dùng mỗi tháng trên toàn quốc.',
  culture:
    'Chúng tôi đề cao tinh thần chủ động, minh bạch và học hỏi liên tục. Mỗi thành viên được trao quyền ra quyết định trong phạm vi công việc, được khuyến khích chia sẻ kiến thức qua các buổi Tech Talk hằng tuần và được đánh giá dựa trên kết quả thay vì thời gian ngồi văn phòng.',
  benefits: [
    'Lương tháng 13 và thưởng hiệu suất theo quý',
    'Bảo hiểm sức khoẻ cao cấp cho nhân viên và người thân',
    'Làm việc hybrid 2 ngày/tuần tại nhà',
    'Ngân sách học tập 10 triệu đồng/năm cho khoá học và chứng chỉ',
    '15 ngày phép năm và team building hằng năm',
    'Cấp MacBook / laptop cấu hình cao khi nhận việc',
  ],
};

interface DemoCandidateSpec {
  email: string;
  fullName: string;
  cvFileName: string;
  years: number;
  summary: string;
  strengths: Array<{ point: string; quote: string }>;
  gaps: Array<{ skill: string; note: string }>;
  matchedReq: string[];
  missingReq: string[];
  matchedPref: string[];
  missingPref: string[];
  seniorBe: {
    cvScore: number;
    cvRec: AiRecommendation;
    reqScore: number;
    prefScore: number;
    expScore: number;
    relScore: number;
    simScore: number;
    relComment: string;
    hrCvNote: string;
    hrCvMessage: string;
    finalStatus: ApplicationStatus;
    ivScores: { tech: number; comm: number; rel: number; ev: number; total: number };
    ivRec: AiRecommendation;
    ivSummary: string;
    ivDecisionNote?: string;
    ivCandidateMessage?: string;
    turns: Array<{ q: string; type: string; skill: string; a: string }>;
    evidenceQuotes: {
      technical: { comment: string; quotes: string[] };
      communication: { comment: string; quotes: string[] };
      relevance: { comment: string; quotes: string[] };
      evidence: { comment: string; quotes: string[] };
    };
    candidateFeedback: { strengths: string[]; improvements: string[]; suggestions: string[] };
  };
  beEng: {
    cvScore: number;
    cvRec: AiRecommendation;
    finalStatus: ApplicationStatus;
    hasInterview: boolean;
    ivTotal?: number;
    ivRec?: AiRecommendation;
    hrNote?: string;
    candidateMessage?: string;
  };
}

const DEMO_CANDIDATES: DemoCandidateSpec[] = [
  {
    email: 'minh.khoa@demo.hireflow.vn',
    fullName: 'Nguyễn Minh Khoa',
    cvFileName: 'CV_Nguyen_Minh_Khoa_Senior_Backend.pdf',
    years: 5,
    summary:
      'Ứng viên có 5 năm kinh nghiệm chuyên sâu về NodeJS, NestJS, TypeScript và PostgreSQL, từng thiết kế hệ thống microservices chịu tải cao và tối ưu hóa truy vấn thực tế.',
    strengths: [
      {
        point:
          'Thành thạo toàn bộ bộ kỹ năng bắt buộc và có kinh nghiệm dẫn dắt kiến trúc Backend.',
        quote:
          '5 năm phát triển Backend với NestJS, TypeScript, PostgreSQL và Docker cho hệ thống hơn 500.000 người dùng.',
      },
      {
        point: 'Có bằng chứng cụ thể về tối ưu hiệu năng DB và xử lý hàng đợi bất đồng bộ.',
        quote: 'Giảm 55% độ trễ API thanh toán bằng composite index PostgreSQL và Redis + BullMQ.',
      },
    ],
    gaps: [
      {
        skill: 'GraphQL',
        note: 'CV chưa đề cập kinh nghiệm triển khai GraphQL (kỹ năng ưu tiên).',
      },
    ],
    matchedReq: ['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'RESTful API', 'Docker'],
    missingReq: [],
    matchedPref: ['Redis', 'BullMQ', 'AWS S3', 'Microservices'],
    missingPref: ['GraphQL'],
    seniorBe: {
      cvScore: 91,
      cvRec: AiRecommendation.PASS,
      reqScore: 100,
      prefScore: 80,
      expScore: 100,
      relScore: 92,
      simScore: 88,
      relComment: 'Kinh nghiệm xây dựng API NestJS, tối ưu PostgreSQL và Docker khớp xuất sắc.',
      hrCvNote: 'Hồ sơ nổi bật, đáp ứng 100% kỹ năng bắt buộc. Mời vào vòng phỏng vấn AI.',
      hrCvMessage: 'Chúc mừng Khoa đã vượt qua vòng hồ sơ! Hẹn bạn ở vòng phỏng vấn AI.',
      finalStatus: ApplicationStatus.PASSED,
      ivScores: { tech: 92, comm: 88, rel: 90, ev: 87, total: 89.8 },
      ivRec: AiRecommendation.PASS,
      ivSummary:
        'Ứng viên trả lời mạch lạc, nắm vững nguyên lý kiến trúc NestJS, indexing PostgreSQL và xử lý concurrency bằng BullMQ kèm số liệu thực chứng rõ ràng.',
      ivDecisionNote: 'Chuyên môn rất vững, giao tiếp rõ ràng. Đề xuất gửi offer Senior Backend.',
      ivCandidateMessage:
        'Chúc mừng Minh Khoa đã hoàn thành xuất sắc vòng phỏng vấn! Bộ phận Tuyển dụng sẽ liên hệ trao đổi bước tiếp theo.',
      turns: [
        {
          q: 'Bạn hãy chia sẻ cách bạn tổ chức module và xử lý dependency injection trong một dự án NestJS quy mô lớn?',
          type: 'TECHNICAL',
          skill: 'NestJS',
          a: 'Ở dự án hiện tại mình chia theo domain-driven modules như auth, billing, notification, tách riêng repository layer và dùng custom provider tokens để dễ mock khi viết unit test. Nhờ vậy team 8 người làm song song không bị circular dependency.',
        },
        {
          q: 'Khi gặp truy vấn PostgreSQL chậm trên bảng vài triệu dòng, quy trình chẩn đoán và tối ưu của bạn là gì?',
          type: 'TECHNICAL',
          skill: 'PostgreSQL',
          a: 'Mình luôn chạy EXPLAIN (ANALYZE, BUFFERS) trước để xem có sequential scan hay sort tràn RAM không. Sau đó mình tối ưu composite index đúng thứ tự selectivity, loại bỏ N+1 query và dùng keyset pagination thay cho OFFSET. Cách này giúp giảm p95 latency từ 820ms xuống 95ms.',
        },
        {
          q: 'Hãy kể một sự cố production liên quan đến hàng đợi bất đồng bộ hoặc cache mà bạn đã trực tiếp xử lý.',
          type: 'BEHAVIORAL',
          skill: 'Redis / BullMQ',
          a: 'Đợt flash sale hệ thống gặp spike job gửi email làm nghẽn worker. Mình tách queue theo độ ưu tiên, cấu hình concurrency limit kết hợp exponential backoff và idempotency key để retry an toàn không gửi trùng email cho khách.',
        },
      ],
      evidenceQuotes: {
        technical: {
          comment: 'Hiểu sâu kiến trúc NestJS, EXPLAIN ANALYZE và thiết kế queue chịu lỗi.',
          quotes: [
            'chạy EXPLAIN (ANALYZE, BUFFERS) trước... tối ưu composite index đúng thứ tự selectivity',
            'tách queue theo độ ưu tiên, cấu hình concurrency limit kết hợp exponential backoff',
          ],
        },
        communication: {
          comment: 'Trình bày logic theo cấu trúc vấn đề → giải pháp → kết quả, dễ theo dõi.',
          quotes: ['chia theo domain-driven modules... tách riêng repository layer'],
        },
        relevance: {
          comment: 'Mọi câu trả lời bám sát trực tiếp yêu cầu vị trí Senior Backend NodeJS/NestJS.',
          quotes: ['giúp giảm p95 latency từ 820ms xuống 95ms'],
        },
        evidence: {
          comment: 'Đưa ra được số liệu đo đạc cụ thể và ngữ cảnh thực tế từ hệ thống production.',
          quotes: ['team 8 người làm song song', 'p95 latency từ 820ms xuống 95ms'],
        },
      },
      candidateFeedback: {
        strengths: [
          'Nắm vững kiến trúc NestJS và phương pháp tối ưu PostgreSQL thực chiến.',
          'Trình bày mạch lạc, có dẫn chứng và số liệu cụ thể cho từng tình huống.',
        ],
        improvements: [
          'Có thể chia sẻ thêm về chiến lược observability (tracing/metrics) khi scale đa node.',
        ],
        suggestions: ['Tiếp tục phát huy cách trình bày theo khung STAR kết hợp số liệu đo lường.'],
      },
    },
    beEng: {
      cvScore: 92,
      cvRec: AiRecommendation.PASS,
      finalStatus: ApplicationStatus.PASSED,
      hasInterview: true,
      ivTotal: 90,
      ivRec: AiRecommendation.PASS,
      hrNote: 'Ứng viên rất phù hợp team Backend Core.',
      candidateMessage: 'Chúc mừng bạn đã vượt qua vòng phỏng vấn vị trí Backend Engineer!',
    },
  },
  {
    email: 'thao.vy@demo.hireflow.vn',
    fullName: 'Trần Thảo Vy',
    cvFileName: 'CV_Tran_Thao_Vy_Backend.pdf',
    years: 4,
    summary:
      'Ứng viên có 4 năm kinh nghiệm Backend NodeJS/TypeScript và PostgreSQL, mạnh về thiết kế RESTful API, bảo mật JWT và triển khai Docker.',
    strengths: [
      {
        point: 'Kinh nghiệm vững về NestJS, TypeScript, PostgreSQL và Docker.',
        quote:
          '4 năm phát triển RESTful API bằng NodeJS, NestJS, PostgreSQL và triển khai Docker Compose.',
      },
      {
        point: 'Chú trọng chất lượng mã nguồn với Unit Test và CI/CD tự động.',
        quote: 'Duy trì độ phủ unit test trên 80% bằng Jest và pipeline GitHub Actions.',
      },
    ],
    gaps: [
      {
        skill: 'BullMQ',
        note: 'Đã dùng Redis cache nhưng chưa có kinh nghiệm trực tiếp với BullMQ.',
      },
    ],
    matchedReq: ['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'RESTful API', 'Docker'],
    missingReq: [],
    matchedPref: ['Redis', 'AWS S3'],
    missingPref: ['BullMQ', 'Microservices', 'GraphQL'],
    seniorBe: {
      cvScore: 82,
      cvRec: AiRecommendation.PASS,
      reqScore: 100,
      prefScore: 40,
      expScore: 100,
      relScore: 84,
      simScore: 80,
      relComment: 'Nền tảng kỹ năng bắt buộc đầy đủ, kinh nghiệm thực tế tốt.',
      hrCvNote: 'Hồ sơ chắc tay, mời phỏng vấn để kiểm tra thêm khả năng thiết kế hệ thống.',
      hrCvMessage: 'Chào Thảo Vy, hồ sơ của bạn đã đạt vòng CV. Mời bạn tham gia phỏng vấn AI.',
      finalStatus: ApplicationStatus.PASSED,
      ivScores: { tech: 84, comm: 88, rel: 82, ev: 82, total: 84.0 },
      ivRec: AiRecommendation.PASS,
      ivSummary:
        'Ứng viên giao tiếp rất tốt, nắm chắc RESTful API, bảo mật xác thực và tối ưu cơ sở dữ liệu. Đủ năng lực đảm nhận vị trí Senior/Middle-Senior.',
      ivDecisionNote: 'Giao tiếp sắc nét, tư duy sạch, phù hợp văn hóa đội ngũ. Chốt Đạt.',
      ivCandidateMessage: 'Chúc mừng Thảo Vy đã vượt qua vòng phỏng vấn AI!',
      turns: [
        {
          q: 'Bạn thiết kế cơ chế xác thực JWT và refresh token rotation như thế nào để đảm bảo an toàn?',
          type: 'TECHNICAL',
          skill: 'RESTful API / Security',
          a: 'Mình dùng access token ngắn hạn khoảng 15 phút và refresh token lưu hash trong DB kèm cookie HttpOnly. Mỗi lần refresh sẽ xoay vòng token mới và thu hồi token cũ; nếu phát hiện token cũ bị dùng lại sẽ revoke toàn bộ session của user đó.',
        },
        {
          q: 'Làm sao bạn đảm bảo tính toàn vẹn dữ liệu khi nhiều request cập nhật cùng một tài nguyên trong PostgreSQL?',
          type: 'TECHNICAL',
          skill: 'PostgreSQL',
          a: 'Tùy bài toán mình chọn SELECT FOR UPDATE trong transaction hoặc optimistic locking bằng cột version. Với các thao tác tài chính thì bắt buộc transaction kết hợp unique constraint để chống ghi trùng.',
        },
        {
          q: 'Bạn đã tối ưu Dockerfile cho ứng dụng NodeJS/NestJS như thế nào khi đưa lên production?',
          type: 'TECHNICAL',
          skill: 'Docker',
          a: 'Mình dùng multi-stage build với node:alpine, chỉ copy thư mục dist và production dependencies sang stage cuối, chạy bằng non-root user. Kích thước image giảm từ khoảng 1.1GB xuống còn dưới 180MB.',
        },
      ],
      evidenceQuotes: {
        technical: {
          comment: 'Hiểu rõ bảo mật refresh token rotation, transaction locking và tối ưu Docker.',
          quotes: [
            'refresh token lưu hash trong DB kèm cookie HttpOnly... revoke toàn bộ session',
            'multi-stage build với node:alpine... chạy bằng non-root user',
          ],
        },
        communication: {
          comment: 'Diễn đạt gọn gàng, rõ ràng, giải thích kỹ thuật dễ hiểu.',
          quotes: ['Tùy bài toán mình chọn SELECT FOR UPDATE hoặc optimistic locking'],
        },
        relevance: {
          comment: 'Trả lời trực diện câu hỏi, sát thực tế phát triển sản phẩm.',
          quotes: ['Kích thước image giảm từ khoảng 1.1GB xuống còn dưới 180MB'],
        },
        evidence: {
          comment: 'Có ví dụ triển khai cụ thể với con số trước và sau tối ưu.',
          quotes: ['giảm từ khoảng 1.1GB xuống còn dưới 180MB'],
        },
      },
      candidateFeedback: {
        strengths: [
          'Tư duy bảo mật API và tối ưu container Docker rất thực tế.',
          'Phong cách trình bày rõ ràng, súc tích và đúng trọng tâm.',
        ],
        improvements: [
          'Nên tìm hiểu sâu hơn về kiến trúc message queue (BullMQ/Kafka) cho tác vụ tải cao.',
        ],
        suggestions: ['Bổ sung thêm ví dụ về giám sát hiệu năng hệ thống ở quy mô lớn.'],
      },
    },
    beEng: {
      cvScore: 80,
      cvRec: AiRecommendation.PASS,
      finalStatus: ApplicationStatus.EVALUATED,
      hasInterview: true,
      ivTotal: 78.5,
      ivRec: AiRecommendation.PASS,
      hrNote: 'Hồ sơ tốt, đã mời phỏng vấn.',
    },
  },
  {
    email: 'duc.anh@demo.hireflow.vn',
    fullName: 'Lê Đức Anh',
    cvFileName: 'CV_Le_Duc_Anh_NodeJS.pdf',
    years: 2.5,
    summary:
      'Ứng viên có 2.5 năm kinh nghiệm NodeJS, Express/NestJS và PostgreSQL, đang chuyển dịch lên vai trò cao hơn; còn thiếu kinh nghiệm Docker chuyên sâu.',
    strengths: [
      {
        point: 'Có nền tảng tốt về TypeScript, NodeJS và xây dựng RESTful API.',
        quote: '2.5 năm phát triển backend thương mại điện tử bằng TypeScript, NodeJS và NestJS.',
      },
    ],
    gaps: [
      {
        skill: 'Docker',
        note: 'Mới chỉ chạy môi trường dev local, chưa tự thiết lập Docker production.',
      },
      {
        skill: 'Kinh nghiệm',
        note: 'Số năm kinh nghiệm (2.5 năm) hơi thấp hơn yêu cầu tối thiểu 3 năm.',
      },
    ],
    matchedReq: ['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'RESTful API'],
    missingReq: ['Docker'],
    matchedPref: ['Redis'],
    missingPref: ['BullMQ', 'AWS S3', 'Microservices', 'GraphQL'],
    seniorBe: {
      cvScore: 68,
      cvRec: AiRecommendation.CONSIDER,
      reqScore: 83,
      prefScore: 20,
      expScore: 83,
      relScore: 72,
      simScore: 70,
      relComment: 'Điểm sát ngưỡng đạt (68/70), tiềm năng tốt nếu đánh giá thêm qua phỏng vấn.',
      hrCvNote: 'Tuy dưới ngưỡng 2 điểm nhưng dự án thực tế khá ổn, cho cơ hội vào vòng phỏng vấn.',
      hrCvMessage:
        'Chào Đức Anh, team rất ấn tượng với các dự án của bạn và mời bạn vào vòng phỏng vấn AI.',
      finalStatus: ApplicationStatus.EVALUATED,
      ivScores: { tech: 75, comm: 80, rel: 78, ev: 73, total: 76.5 },
      ivRec: AiRecommendation.PASS,
      ivSummary:
        'Ứng viên thể hiện tiềm năng tốt, hiểu cơ bản về NestJS và PostgreSQL, giao tiếp tự tin. Cần đào tạo thêm về tối ưu hệ thống tải cao và Docker.',
      turns: [
        {
          q: 'Bạn phân biệt thế nào giữa Guard, Interceptor và Pipe trong NestJS? Bạn thường dùng mỗi loại cho việc gì?',
          type: 'TECHNICAL',
          skill: 'NestJS',
          a: 'Pipe dùng để validate và transform dữ liệu đầu vào như DTO; Guard kiểm tra quyền truy cập như JWT hoặc role trước khi vào controller; còn Interceptor bọc quanh request/response để log thời gian xử lý hoặc chuẩn hóa format trả về.',
        },
        {
          q: 'Khi thiết kế API phân trang cho danh sách lớn, bạn xử lý hiệu năng và lọc dữ liệu như thế nào?',
          type: 'TECHNICAL',
          skill: 'PostgreSQL',
          a: 'Mình đánh index các cột hay lọc như status và created_at, giới hạn max limit mỗi trang và chỉ select các cột cần thiết thay vì select toàn bộ bảng.',
        },
        {
          q: 'Bạn xử lý thế nào khi một yêu cầu nghiệp vụ thay đổi gấp sát ngày release?',
          type: 'BEHAVIORAL',
          skill: 'Communication',
          a: 'Mình trao đổi ngay với PM để làm rõ phạm vi tối thiểu cần release, đánh giá rủi ro ảnh hưởng các API cũ và viết test nhanh cho luồng chính trước khi deploy.',
        },
      ],
      evidenceQuotes: {
        technical: {
          comment: 'Nắm đúng vòng đời request NestJS và cơ bản về indexing.',
          quotes: [
            'Pipe dùng để validate... Guard kiểm tra quyền... Interceptor bọc quanh request/response',
          ],
        },
        communication: {
          comment: 'Trả lời rõ ý, thái độ cầu thị và hợp tác tốt.',
          quotes: ['trao đổi ngay với PM để làm rõ phạm vi tối thiểu cần release'],
        },
        relevance: {
          comment: 'Bám sát câu hỏi, phù hợp mức Middle tiến lên Senior.',
          quotes: ['đánh index các cột hay lọc như status và created_at'],
        },
        evidence: {
          comment: 'Ví dụ còn ở mức tổng quát, chưa nêu nhiều số liệu đo lường cụ thể.',
          quotes: ['giới hạn max limit mỗi trang và chỉ select các cột cần thiết'],
        },
      },
      candidateFeedback: {
        strengths: [
          'Hiểu rõ các thành phần cốt lõi trong NestJS (Guard, Pipe, Interceptor).',
          'Cách phối hợp với PM khi thay đổi yêu cầu rất thực tế.',
        ],
        improvements: ['Cần bổ sung dẫn chứng cụ thể kèm số liệu về hiệu năng hệ thống đã tối ưu.'],
        suggestions: ['Thực hành thêm về Docker production và phân tích query plan PostgreSQL.'],
      },
    },
    beEng: {
      cvScore: 72,
      cvRec: AiRecommendation.PASS,
      finalStatus: ApplicationStatus.FAILED,
      hasInterview: true,
      ivTotal: 49,
      ivRec: AiRecommendation.REJECT,
      hrNote: 'Chưa đạt yêu cầu xử lý concurrency ở vòng phỏng vấn.',
      candidateMessage: 'Cảm ơn Đức Anh đã dành thời gian phỏng vấn cùng chúng tôi.',
    },
  },
  {
    email: 'gia.bao@demo.hireflow.vn',
    fullName: 'Phạm Gia Bảo',
    cvFileName: 'CV_Pham_Gia_Bao_Backend.pdf',
    years: 3.5,
    summary:
      'CV liệt kê khá đầy đủ công nghệ Backend (NodeJS, NestJS, PostgreSQL, Docker) với 3.5 năm kinh nghiệm, tuy nhiên mô tả dự án còn chung chung.',
    strengths: [
      {
        point: 'Đáp ứng yêu cầu số năm kinh nghiệm và danh sách công nghệ chính.',
        quote: '3.5 năm làm việc với NodeJS, NestJS, TypeScript, PostgreSQL và Docker.',
      },
    ],
    gaps: [
      {
        skill: 'Bằng chứng dự án',
        note: 'Mô tả vai trò trong CV thiếu số liệu định lượng cụ thể.',
      },
    ],
    matchedReq: ['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'RESTful API', 'Docker'],
    missingReq: [],
    matchedPref: ['AWS S3'],
    missingPref: ['Redis', 'BullMQ', 'Microservices', 'GraphQL'],
    seniorBe: {
      cvScore: 78,
      cvRec: AiRecommendation.PASS,
      reqScore: 100,
      prefScore: 20,
      expScore: 100,
      relScore: 72,
      simScore: 75,
      relComment: 'Đủ kỹ năng bắt buộc và kinh nghiệm, cần kiểm chứng chiều sâu qua phỏng vấn.',
      hrCvNote: 'CV đạt ngưỡng, mời phỏng vấn để kiểm tra kiến thức thực tế.',
      hrCvMessage: 'Chào Gia Bảo, hồ sơ của bạn đã qua vòng CV. Mời bạn tham gia phỏng vấn AI.',
      finalStatus: ApplicationStatus.FAILED,
      ivScores: { tech: 48, comm: 60, rel: 55, ev: 46, total: 51.4 },
      ivRec: AiRecommendation.REJECT,
      ivSummary:
        'Câu trả lời phỏng vấn còn sơ sài, chưa giải thích được cách tối ưu truy vấn PostgreSQL hay xử lý lỗi bất đồng bộ trong thực tế dù CV ghi 3.5 năm kinh nghiệm.',
      ivDecisionNote: 'Kiến thức thực chiến chưa tương xứng với mức Senior. Chốt Không đạt.',
      ivCandidateMessage:
        'Cảm ơn Gia Bảo đã tham gia phỏng vấn. Rất tiếc hiện tại hồ sơ chưa phù hợp với yêu cầu chuyên sâu của vị trí Senior.',
      turns: [
        {
          q: 'Bạn xử lý N+1 query và tối ưu truy vấn chậm trong PostgreSQL như thế nào?',
          type: 'TECHNICAL',
          skill: 'PostgreSQL',
          a: 'Thường thì mình hay dùng ORM nên ít viết SQL tay, khi nào chậm thì thêm index vào mấy cột hay tìm kiếm hoặc tăng cấu hình server lên.',
        },
        {
          q: 'Hãy mô tả cách bạn xử lý retry và lỗi khi gọi API bên thứ ba trong NestJS.',
          type: 'TECHNICAL',
          skill: 'NestJS',
          a: 'Mình bọc try/catch rồi trả lỗi 500 về client để người dùng thử lại, trước giờ dự án nhỏ nên chưa cần dùng queue.',
        },
        {
          q: 'Bạn có thể kể một thử thách kỹ thuật lớn nhất bạn từng giải quyết gần đây?',
          type: 'BEHAVIORAL',
          skill: 'Problem Solving',
          a: 'Gần đây mình chủ yếu làm các API CRUD thêm sửa xóa theo yêu cầu nên cũng không có sự cố gì lớn.',
        },
      ],
      evidenceQuotes: {
        technical: {
          comment: 'Chưa nắm được kỹ thuật phân tích query plan và xử lý fault-tolerance.',
          quotes: [
            'khi nào chậm thì thêm index... hoặc tăng cấu hình server lên',
            'bọc try/catch rồi trả lỗi 500 về client để người dùng thử lại',
          ],
        },
        communication: {
          comment: 'Trả lời ngắn, thiếu chiều sâu phân tích.',
          quotes: ['chủ yếu làm các API CRUD thêm sửa xóa'],
        },
        relevance: {
          comment: 'Chưa đáp ứng kỳ vọng cho vai trò Senior Backend.',
          quotes: ['dự án nhỏ nên chưa cần dùng queue'],
        },
        evidence: {
          comment: 'Không đưa ra được ví dụ thực tế hoặc kết quả đo lường.',
          quotes: ['không có sự cố gì lớn'],
        },
      },
      candidateFeedback: {
        strengths: ['Trả lời thẳng thắn về kinh nghiệm thực tế đã làm.'],
        improvements: [
          'Cần đào sâu về tối ưu truy vấn SQL/PostgreSQL thay vì chỉ phụ thuộc ORM.',
          'Cần nắm rõ cơ chế retry, timeout và hàng đợi bất đồng bộ cho hệ thống production.',
        ],
        suggestions: [
          'Luyện phân tích EXPLAIN ANALYZE và thực hành thiết kế hệ thống chịu lỗi với Redis/BullMQ.',
        ],
      },
    },
    beEng: {
      cvScore: 64,
      cvRec: AiRecommendation.CONSIDER,
      finalStatus: ApplicationStatus.SCREENED,
      hasInterview: false,
    },
  },
  {
    email: 'thu.ha@demo.hireflow.vn',
    fullName: 'Võ Thu Hà',
    cvFileName: 'CV_Vo_Thu_Ha_Fullstack_Node.pdf',
    years: 3,
    summary:
      'Ứng viên Fullstack thiên Frontend chuyển sang Backend 3 năm gần đây, có nền tảng TypeScript/NodeJS tốt nhưng kinh nghiệm tối ưu hệ thống phân tán còn hạn chế.',
    strengths: [
      {
        point: 'Nền tảng TypeScript sạch, hiểu rõ luồng tích hợp giữa Frontend và RESTful API.',
        quote: '3 năm phát triển sản phẩm web với TypeScript, NodeJS, NestJS và PostgreSQL.',
      },
    ],
    gaps: [
      {
        skill: 'Docker',
        note: 'Ít trực tiếp vận hành Docker và triển khai hạ tầng.',
      },
    ],
    matchedReq: ['NodeJS', 'NestJS', 'TypeScript', 'PostgreSQL', 'RESTful API'],
    missingReq: ['Docker'],
    matchedPref: ['Redis', 'GraphQL'],
    missingPref: ['BullMQ', 'AWS S3', 'Microservices'],
    seniorBe: {
      cvScore: 74,
      cvRec: AiRecommendation.PASS,
      reqScore: 83,
      prefScore: 40,
      expScore: 100,
      relScore: 76,
      simScore: 72,
      relComment: 'Đạt ngưỡng CV (74/70), thiên về ứng dụng web hơn là backend chịu tải lớn.',
      hrCvNote: 'Đạt ngưỡng CV, mời phỏng vấn đánh giá chiều sâu Backend.',
      hrCvMessage:
        'Chào Thu Hà, hồ sơ của bạn đã qua vòng sàng lọc CV. Mời bạn tham gia phỏng vấn AI.',
      finalStatus: ApplicationStatus.FAILED,
      ivScores: { tech: 56, comm: 72, rel: 60, ev: 54, total: 59.6 },
      ivRec: AiRecommendation.REJECT,
      ivSummary:
        'Ứng viên giao tiếp tốt và có tư duy sản phẩm, nhưng kiến thức chuyên sâu về kiến trúc backend chịu tải cao và tối ưu PostgreSQL chưa đạt mức Senior.',
      ivDecisionNote: 'Phù hợp hơn với vị trí Fullstack/Frontend, chưa đủ sâu cho Senior Backend.',
      ivCandidateMessage:
        'Cảm ơn Thu Hà đã tham gia phỏng vấn. Chúng tôi đánh giá cao khả năng giao tiếp của bạn nhưng vị trí hiện tại cần chuyên sâu hơn về hạ tầng Backend.',
      turns: [
        {
          q: 'Bạn xử lý caching với Redis như thế nào để tránh tình trạng cache stampede hoặc dữ liệu cũ?',
          type: 'TECHNICAL',
          skill: 'Redis',
          a: 'Mình thường đặt TTL khoảng 5 đến 10 phút cho dữ liệu ít thay đổi và xóa cache khi cập nhật. Phần cache stampede thì mình chưa gặp thực tế nên chưa triển khai lock.',
        },
        {
          q: 'Khi API phản hồi chậm bất thường, bạn thường khoanh vùng nguyên nhân từ đâu?',
          type: 'TECHNICAL',
          skill: 'NodeJS / PostgreSQL',
          a: 'Mình kiểm tra log trên server xem API nào chậm, rồi xem lại code vòng lặp hoặc hỏi bạn DevOps kiểm tra CPU database.',
        },
        {
          q: 'Bạn thích làm việc theo phong cách phối hợp nào trong đội kỹ thuật?',
          type: 'BEHAVIORAL',
          skill: 'Communication',
          a: 'Mình thích làm việc gần với product và frontend để thống nhất API contract sớm bằng Swagger, giúp giảm hiểu nhầm khi tích hợp.',
        },
      ],
      evidenceQuotes: {
        technical: {
          comment:
            'Hiểu cơ bản về TTL caching nhưng thiếu kỹ năng chẩn đoán hiệu năng backend độc lập.',
          quotes: [
            'chưa gặp thực tế nên chưa triển khai lock',
            'hỏi bạn DevOps kiểm tra CPU database',
          ],
        },
        communication: {
          comment: 'Giao tiếp cởi mở, phối hợp liên phòng ban tốt.',
          quotes: ['thống nhất API contract sớm bằng Swagger, giúp giảm hiểu nhầm khi tích hợp'],
        },
        relevance: {
          comment: 'Thiên về phối hợp ứng dụng hơn là kỹ thuật hệ thống backend chuyên sâu.',
          quotes: ['làm việc gần với product và frontend'],
        },
        evidence: {
          comment: 'Ít dẫn chứng kỹ thuật sâu ở tầng database hoặc distributed system.',
          quotes: ['đặt TTL khoảng 5 đến 10 phút cho dữ liệu ít thay đổi'],
        },
      },
      candidateFeedback: {
        strengths: ['Kỹ năng giao tiếp và phối hợp thiết kế API contract (Swagger) rất tốt.'],
        improvements: [
          'Cần nâng cao kỹ năng tự chẩn đoán hiệu năng DB/NodeJS và xử lý cache ở tải cao.',
        ],
        suggestions: [
          'Tìm hiểu thêm về Redis distributed lock, query profiling và hệ thống giám sát APM.',
        ],
      },
    },
    beEng: {
      cvScore: 44,
      cvRec: AiRecommendation.REJECT,
      finalStatus: ApplicationStatus.REJECTED,
      hasInterview: false,
      hrNote: 'Chưa đáp ứng đủ kỹ năng bắt buộc cho vị trí Backend Core.',
      candidateMessage:
        'Cảm ơn Thu Hà đã quan tâm vị trí Backend Engineer. Rất tiếc hồ sơ chưa phù hợp ở đợt tuyển dụng này.',
    },
  },
];

const TEST_USERS = [
  { email: 'nguyenphathuy2805+1@gmail.com', fullName: 'Test User 1' },
  { email: 'nguyenphathuy2805+2@gmail.com', fullName: 'Test User 2' },
  { email: 'nguyenphathuy2805+3@gmail.com', fullName: 'Test User 3' },
];

const PRESERVED_DEMO_USERS = [
  { email: 'trollergamehuydk@gmail.com', fullName: 'Nguyễn Phát Huy' },
  { email: 'nguyenphathuy2805@gmail.com', fullName: 'Nguyễn Phát Huy' },
  { email: 'tungvuvanthanh@gmail.com', fullName: 'Thanh Tùng' },
];

async function main() {
  console.log('🌱 Starting database seed...');

  const company = await prisma.company.upsert({
    where: { singleton: true },
    update: SEED_COMPANY,
    create: SEED_COMPANY,
  });
  console.log(`✅ Seeded Company: ${company.name}`);

  const defaultPassword = process.env.SEED_DEFAULT_PASSWORD || '123456789';
  const passwordHash = await bcrypt.hash(defaultPassword, 10);

  const adminUser = await prisma.user.upsert({
    where: { email: 'admin@hireflow.vn' },
    update: {
      fullName: 'Quản trị viên Hệ thống (Admin)',
      passwordHash,
      role: Role.ADMIN,
    },
    create: {
      email: 'admin@hireflow.vn',
      fullName: 'Quản trị viên Hệ thống (Admin)',
      passwordHash,
      role: Role.ADMIN,
    },
  });

  const hrUser = await prisma.user.upsert({
    where: { email: 'hr@hireflow.vn' },
    update: {
      fullName: 'HR Rik Tech',
      passwordHash,
      role: Role.HR,
    },
    create: {
      email: 'hr@hireflow.vn',
      fullName: 'HR Rik Tech',
      passwordHash,
      role: Role.HR,
    },
  });

  for (const user of PRESERVED_DEMO_USERS) {
    await prisma.user.upsert({
      where: { email: user.email },
      update: { passwordHash },
      create: {
        email: user.email,
        fullName: user.fullName,
        passwordHash,
        role: Role.CANDIDATE,
      },
    });
  }

  for (const tu of TEST_USERS) {
    await prisma.user.upsert({
      where: { email: tu.email },
      update: { fullName: tu.fullName, passwordHash, role: Role.CANDIDATE },
      create: {
        email: tu.email,
        fullName: tu.fullName,
        passwordHash,
        role: Role.CANDIDATE,
      },
    });
  }

  console.log(
    `✅ Seeded Users: Admin (${adminUser.email}), HR (${hrUser.email}), 3 preserved users, 3 Test Users.`,
  );

  for (const job of SEED_JOBS) {
    const jobStatus = 'status' in job ? job.status : JobStatus.OPEN;
    await prisma.job.upsert({
      where: { id: job.id },
      update: {
        title: job.title,
        description: job.description,
        requirements: job.requirements,
        requiredSkills: job.requiredSkills,
        preferredSkills: job.preferredSkills,
        minYearsExperience: job.minYearsExperience,
        level: job.level,
        status: jobStatus,
        cvPassThreshold: job.cvPassThreshold,
        interviewQuestionCount: job.interviewQuestionCount,
        rubricWeights: job.rubricWeights,
        createdById: hrUser.id,
      },
      create: {
        id: job.id,
        title: job.title,
        description: job.description,
        requirements: job.requirements,
        requiredSkills: job.requiredSkills,
        preferredSkills: job.preferredSkills,
        minYearsExperience: job.minYearsExperience,
        level: job.level,
        status: jobStatus,
        cvPassThreshold: job.cvPassThreshold,
        interviewQuestionCount: job.interviewQuestionCount,
        rubricWeights: job.rubricWeights,
        createdById: hrUser.id,
      },
    });
  }
  console.log(`✅ Seeded ${SEED_JOBS.length} Jobs.`);

  const sampleVector = Array.from({ length: 768 }, (_, i) => (i === 0 ? 1 : 0));
  const vectorLiteral = `[${sampleVector.join(',')}]`;
  const targetJobId = SEED_JOBS[0].id;

  await prisma.$executeRaw`
    UPDATE "jobs"
    SET "embedding" = ${vectorLiteral}::vector(768)
    WHERE "id" = ${targetJobId}
  `;

  const rows = await prisma.$queryRaw<
    Array<{ id: string; title: string; dims: number; similarity: number }>
  >`
    SELECT
      "id",
      "title",
      vector_dims("embedding") AS "dims",
      1 - ("embedding" <=> ${vectorLiteral}::vector(768)) AS "similarity"
    FROM "jobs"
    WHERE "id" = ${targetJobId}
  `;
  console.log('✅ Verified pgvector(768):', rows[0]);

  const seniorBeJobId = SEED_JOBS[0].id;
  const beEngJobId = SEED_JOBS[1].id;
  const now = Date.now();
  const dayMs = 24 * 60 * 60 * 1000;

  for (let i = 0; i < DEMO_CANDIDATES.length; i++) {
    const spec = DEMO_CANDIDATES[i];
    const candidate = await prisma.user.upsert({
      where: { email: spec.email },
      update: { fullName: spec.fullName, passwordHash, role: Role.CANDIDATE },
      create: {
        email: spec.email,
        fullName: spec.fullName,
        passwordHash,
        role: Role.CANDIDATE,
      },
    });

    const submittedAt = new Date(now - (10 - i) * dayMs);
    const screenedAt = new Date(submittedAt.getTime() + 2 * 60 * 1000);
    const invitedAt = new Date(submittedAt.getTime() + 4 * 60 * 60 * 1000);
    const startedAt = new Date(submittedAt.getTime() + 26 * 60 * 60 * 1000);
    const completedAt = new Date(startedAt.getTime() + 11 * 60 * 1000);
    const evaluatedAt = new Date(completedAt.getTime() + 90 * 1000);
    const decidedAt = new Date(evaluatedAt.getTime() + 3 * 60 * 60 * 1000);
    const expiresAt = new Date(invitedAt.getTime() + 7 * dayMs);

    const existingApp1 = await prisma.application.findUnique({
      where: {
        unique_application_per_job: { jobId: seniorBeJobId, candidateId: candidate.id },
      },
      select: { id: true },
    });

    if (!existingApp1) {
      const isFinalDecided =
        spec.seniorBe.finalStatus === ApplicationStatus.PASSED ||
        spec.seniorBe.finalStatus === ApplicationStatus.FAILED;

      const app1 = await prisma.application.create({
        data: {
          jobId: seniorBeJobId,
          candidateId: candidate.id,
          cvS3Key: `cvs/${seniorBeJobId}/demo-${i + 1}.pdf`,
          cvFileName: spec.cvFileName,
          cvSizeBytes: 195000 + i * 12400,
          cvMimeType: 'application/pdf',
          cvText: `${spec.fullName} — ${spec.years} năm kinh nghiệm Backend (${spec.matchedReq.join(', ')}). ${spec.summary}`,
          status: spec.seniorBe.finalStatus,
          aiRecommendation: spec.seniorBe.cvRec,
          hrDecisionById: hrUser.id,
          hrDecisionAt: invitedAt,
          hrNote: spec.seniorBe.hrCvNote,
          candidateMessage: spec.seniorBe.hrCvMessage,
          createdAt: submittedAt,
          screeningResult: {
            create: {
              totalScore: spec.seniorBe.cvScore,
              breakdown: {
                requiredSkills: {
                  score: spec.seniorBe.reqScore,
                  weight: 35,
                  matched: spec.matchedReq,
                  missing: spec.missingReq,
                },
                preferredSkills: {
                  score: spec.seniorBe.prefScore,
                  weight: 10,
                  matched: spec.matchedPref,
                  missing: spec.missingPref,
                },
                experienceYears: {
                  score: spec.seniorBe.expScore,
                  weight: 15,
                  candidateYears: spec.years,
                  requiredYears: 3,
                },
                relevance: {
                  score: spec.seniorBe.relScore,
                  weight: 25,
                  comment: spec.seniorBe.relComment,
                },
                similarity: {
                  score: spec.seniorBe.simScore,
                  weight: 15,
                  cosine: Number((0.72 + spec.seniorBe.simScore / 400).toFixed(3)),
                },
                capped: false,
              },
              explanation: {
                summary: spec.summary,
                strengths: spec.strengths,
                gaps: spec.gaps,
              },
              timings: {
                parseCvMs: 480 + i * 30,
                embedMs: 190 + i * 15,
                scoreMs: 360 + i * 20,
                explainMs: 410 + i * 25,
                totalMs: 1440 + i * 90,
              },
              processingDurationMs: 1440 + i * 90,
            },
          },
          statusHistories: {
            create: [
              {
                fromStatus: null,
                toStatus: ApplicationStatus.SUBMITTED,
                changedAt: submittedAt,
              },
              {
                fromStatus: ApplicationStatus.SUBMITTED,
                toStatus: ApplicationStatus.SCREENING,
                changedAt: new Date(submittedAt.getTime() + 15_000),
              },
              {
                fromStatus: ApplicationStatus.SCREENING,
                toStatus: ApplicationStatus.SCREENED,
                changedAt: screenedAt,
              },
              {
                fromStatus: ApplicationStatus.SCREENED,
                toStatus: ApplicationStatus.INTERVIEW_INVITED,
                changedById: hrUser.id,
                reason: spec.seniorBe.hrCvNote,
                changedAt: invitedAt,
              },
              {
                fromStatus: ApplicationStatus.INTERVIEW_INVITED,
                toStatus: ApplicationStatus.INTERVIEWING,
                changedAt: startedAt,
              },
              {
                fromStatus: ApplicationStatus.INTERVIEWING,
                toStatus: ApplicationStatus.EVALUATED,
                changedAt: evaluatedAt,
              },
              ...(isFinalDecided
                ? [
                    {
                      fromStatus: ApplicationStatus.EVALUATED,
                      toStatus: spec.seniorBe.finalStatus,
                      changedById: hrUser.id,
                      reason: spec.seniorBe.ivDecisionNote,
                      changedAt: decidedAt,
                    },
                  ]
                : []),
            ],
          },
        },
      });

      await prisma.interview.create({
        data: {
          applicationId: app1.id,
          recordingConsentAt: startedAt,
          startedAt,
          completedAt,
          expiresAt,
          transcriptS3Key: `transcripts/demo-${app1.id}.txt`,
          createdAt: invitedAt,
          turns: {
            create: spec.seniorBe.turns.map((t, idx) => ({
              orderIndex: idx + 1,
              question: t.q,
              questionType: t.type,
              targetSkill: t.skill,
              answerText: t.a,
              source: idx % 2 === 0 ? AnswerSource.VOICE : AnswerSource.TEXT,
              transcriptStatus: TurnTranscriptStatus.DONE,
              transcriptEdited: false,
              askedAt: new Date(startedAt.getTime() + idx * 3 * 60 * 1000),
              answeredAt: new Date(startedAt.getTime() + (idx * 3 + 2) * 60 * 1000),
            })),
          },
          result: {
            create: {
              technicalScore: spec.seniorBe.ivScores.tech,
              communicationScore: spec.seniorBe.ivScores.comm,
              relevanceScore: spec.seniorBe.ivScores.rel,
              evidenceScore: spec.seniorBe.ivScores.ev,
              totalScore: spec.seniorBe.ivScores.total,
              feedbackSummary: spec.seniorBe.ivSummary,
              evidenceQuotes: spec.seniorBe.evidenceQuotes,
              aiRecommendation: spec.seniorBe.ivRec,
              candidateFeedback: spec.seniorBe.candidateFeedback,
              decisionById: isFinalDecided ? hrUser.id : null,
              decisionAt: isFinalDecided ? decidedAt : null,
              decisionNote: spec.seniorBe.ivDecisionNote ?? null,
              candidateMessage: spec.seniorBe.ivCandidateMessage ?? null,
              createdAt: evaluatedAt,
            },
          },
        },
      });
    }

    const existingApp2 = await prisma.application.findUnique({
      where: {
        unique_application_per_job: { jobId: beEngJobId, candidateId: candidate.id },
      },
      select: { id: true },
    });

    if (!existingApp2) {
      const b = spec.beEng;
      const app2Submitted = new Date(now - (8 - i) * dayMs);
      const app2Screened = new Date(app2Submitted.getTime() + 90_000);
      const app2Decided = new Date(app2Submitted.getTime() + 5 * 60 * 60 * 1000);
      const app2Started = new Date(app2Submitted.getTime() + 24 * 60 * 60 * 1000);
      const app2Completed = new Date(app2Started.getTime() + 10 * 60 * 1000);
      const app2Evaluated = new Date(app2Completed.getTime() + 60_000);
      const app2FinalAt = new Date(app2Evaluated.getTime() + 2 * 60 * 60 * 1000);

      const isApp2Final =
        b.finalStatus === ApplicationStatus.PASSED || b.finalStatus === ApplicationStatus.FAILED;
      const isApp2CvDecided = b.finalStatus !== ApplicationStatus.SCREENED;

      const app2 = await prisma.application.create({
        data: {
          jobId: beEngJobId,
          candidateId: candidate.id,
          cvS3Key: `cvs/${beEngJobId}/demo-${i + 1}.pdf`,
          cvFileName: spec.cvFileName,
          cvSizeBytes: 188000 + i * 9500,
          cvMimeType: 'application/pdf',
          cvText: `${spec.fullName} — ${spec.summary}`,
          status: b.finalStatus,
          aiRecommendation: b.cvRec,
          hrDecisionById: isApp2CvDecided ? hrUser.id : null,
          hrDecisionAt: isApp2CvDecided ? app2Decided : null,
          hrNote: b.hrNote ?? null,
          candidateMessage: b.candidateMessage ?? null,
          candidateFeedback:
            b.finalStatus === ApplicationStatus.REJECTED
              ? {
                  strengths: ['Có nền tảng TypeScript và tinh thần học hỏi tốt.'],
                  improvements: [
                    'Cần bổ sung kinh nghiệm triển khai Docker và xử lý hệ thống tải cao.',
                  ],
                  suggestions: ['Xây dựng thêm dự án backend sử dụng NestJS + Docker + Unit Test.'],
                }
              : undefined,
          createdAt: app2Submitted,
          screeningResult: {
            create: {
              totalScore: b.cvScore,
              breakdown: {
                requiredSkills: {
                  score: Math.min(100, b.cvScore + 4),
                  weight: 35,
                  matched: spec.matchedReq,
                  missing: spec.missingReq,
                },
                preferredSkills: {
                  score: Math.max(20, b.cvScore - 15),
                  weight: 10,
                  matched: spec.matchedPref,
                  missing: spec.missingPref,
                },
                experienceYears: {
                  score: spec.years >= 2 ? 100 : 75,
                  weight: 15,
                  candidateYears: spec.years,
                  requiredYears: 2,
                },
                relevance: {
                  score: b.cvScore,
                  weight: 25,
                  comment: spec.seniorBe.relComment,
                },
                similarity: {
                  score: Math.min(98, b.cvScore + 2),
                  weight: 15,
                  cosine: 0.84,
                },
                capped: b.cvScore < 50,
              },
              explanation: {
                summary: spec.summary,
                strengths: spec.strengths,
                gaps: spec.gaps,
              },
              timings: { parseCvMs: 450, embedMs: 180, scoreMs: 320, explainMs: 390, totalMs: 1340 },
              processingDurationMs: 1340,
            },
          },
          statusHistories: {
            create: [
              { fromStatus: null, toStatus: ApplicationStatus.SUBMITTED, changedAt: app2Submitted },
              {
                fromStatus: ApplicationStatus.SUBMITTED,
                toStatus: ApplicationStatus.SCREENED,
                changedAt: app2Screened,
              },
              ...(b.finalStatus === ApplicationStatus.REJECTED
                ? [
                    {
                      fromStatus: ApplicationStatus.SCREENED,
                      toStatus: ApplicationStatus.REJECTED,
                      changedById: hrUser.id,
                      reason: b.hrNote,
                      changedAt: app2Decided,
                    },
                  ]
                : []),
              ...(b.hasInterview
                ? [
                    {
                      fromStatus: ApplicationStatus.SCREENED,
                      toStatus: ApplicationStatus.INTERVIEW_INVITED,
                      changedById: hrUser.id,
                      reason: 'Đạt vòng sàng lọc CV, mời phỏng vấn AI.',
                      changedAt: app2Decided,
                    },
                    {
                      fromStatus: ApplicationStatus.INTERVIEW_INVITED,
                      toStatus: ApplicationStatus.EVALUATED,
                      changedAt: app2Evaluated,
                    },
                    ...(isApp2Final
                      ? [
                          {
                            fromStatus: ApplicationStatus.EVALUATED,
                            toStatus: b.finalStatus,
                            changedById: hrUser.id,
                            reason: b.hrNote,
                            changedAt: app2FinalAt,
                          },
                        ]
                      : []),
                  ]
                : []),
            ],
          },
        },
      });

      if (b.hasInterview && b.ivTotal !== undefined && b.ivRec) {
        await prisma.interview.create({
          data: {
            applicationId: app2.id,
            recordingConsentAt: app2Started,
            startedAt: app2Started,
            completedAt: app2Completed,
            expiresAt: new Date(app2Decided.getTime() + 7 * dayMs),
            transcriptS3Key: `transcripts/demo-${app2.id}.txt`,
            createdAt: app2Decided,
            turns: {
              create: spec.seniorBe.turns.map((t, idx) => ({
                orderIndex: idx + 1,
                question: t.q,
                questionType: t.type,
                targetSkill: t.skill,
                answerText: t.a,
                source: AnswerSource.VOICE,
                transcriptStatus: TurnTranscriptStatus.DONE,
                transcriptEdited: false,
                askedAt: new Date(app2Started.getTime() + idx * 3 * 60 * 1000),
                answeredAt: new Date(app2Started.getTime() + (idx * 3 + 2) * 60 * 1000),
              })),
            },
            result: {
              create: {
                technicalScore: b.ivTotal,
                communicationScore: Math.min(100, b.ivTotal + 2),
                relevanceScore: b.ivTotal,
                evidenceScore: Math.max(0, b.ivTotal - 2),
                totalScore: b.ivTotal,
                feedbackSummary: spec.seniorBe.ivSummary,
                evidenceQuotes: spec.seniorBe.evidenceQuotes,
                aiRecommendation: b.ivRec,
                candidateFeedback: spec.seniorBe.candidateFeedback,
                decisionById: isApp2Final ? hrUser.id : null,
                decisionAt: isApp2Final ? app2FinalAt : null,
                decisionNote: isApp2Final ? (b.hrNote ?? null) : null,
                candidateMessage: isApp2Final ? (b.candidateMessage ?? null) : null,
                createdAt: app2Evaluated,
              },
            },
          },
        });
      }
    }
  }

  const EXTRA_POOL_CANDIDATES = [
    { email: 'lan.phuong@demo.hireflow.vn', fullName: 'Trần Lan Phương' },
    { email: 'quoc.bao@demo.hireflow.vn', fullName: 'Lê Quốc Bảo' },
    { email: 'ngoc.han@demo.hireflow.vn', fullName: 'Phạm Ngọc Hân' },
    { email: 'hoang.nam@demo.hireflow.vn', fullName: 'Vũ Hoàng Nam' },
    { email: 'khanh.linh@demo.hireflow.vn', fullName: 'Đỗ Khánh Linh' },
    { email: 'tuan.kiethr@demo.hireflow.vn', fullName: 'Ngô Tuấn Kiệt' },
    { email: 'my.duyen@demo.hireflow.vn', fullName: 'Bùi Mỹ Duyên' },
    { email: 'thanh.phong@demo.hireflow.vn', fullName: 'Đặng Thanh Phong' },
    { email: 'kim.ngan@demo.hireflow.vn', fullName: 'Huỳnh Kim Ngân' },
    { email: 'nhat.minh@demo.hireflow.vn', fullName: 'Nguyễn Nhật Minh' },
    { email: 'phuong.thao@demo.hireflow.vn', fullName: 'Trịnh Phương Thảo' },
    { email: 'anh.khoi@demo.hireflow.vn', fullName: 'Lý Anh Khôi' },
  ];

  const extraPoolUsers: Array<{ id: string; email: string; fullName: string }> = [];
  for (const cand of EXTRA_POOL_CANDIDATES) {
    const u = await prisma.user.upsert({
      where: { email: cand.email },
      update: { fullName: cand.fullName, passwordHash, role: Role.CANDIDATE },
      create: {
        email: cand.email,
        fullName: cand.fullName,
        passwordHash,
        role: Role.CANDIDATE,
      },
    });
    extraPoolUsers.push(u);
  }

  interface DomainScenario {
    jobId: string;
    slug: string;
    yearsBase: number;
    questions: Array<{ q: string; type: string; skill: string; goodA: string; weakA: string }>;
  }

  const DOMAIN_SCENARIOS: DomainScenario[] = [
    {
      jobId: 'e28f8296-2826-57b3-85c3-f2f880b2e234',
      slug: 'Data_Analyst',
      yearsBase: 3,
      questions: [
        {
          q: 'Bạn thiết kế bộ chỉ số KPI và dashboard theo dõi chuyển đổi người dùng như thế nào?',
          type: 'TECHNICAL',
          skill: 'PowerBI / KPI',
          goodA: 'Mình tách funnel theo từng bước Activation → Retention, dùng cohort theo tuần trên PowerBI kết hợp DAX để tính tỷ lệ giữ chân D7/D30.',
          weakA: 'Em thường lấy tổng số người dùng theo tháng rồi vẽ biểu đồ cột trên Excel hoặc PowerBI.',
        },
        {
          q: 'Khi truy vấn SQL trên bảng sự kiện hàng chục triệu dòng bị chậm, bạn tối ưu ra sao?',
          type: 'TECHNICAL',
          skill: 'SQL',
          goodA: 'Mình partition bảng theo ngày, lọc sớm trong CTE, thay subquery tương quan bằng window function và kiểm tra execution plan.',
          weakA: 'Em chọn lọc lại điều kiện WHERE hoặc xuất bớt dữ liệu ra CSV để xử lý.',
        },
        {
          q: 'Hãy kể một phân tích dữ liệu của bạn giúp team sản phẩm hoặc kinh doanh ra quyết định cụ thể.',
          type: 'BEHAVIORAL',
          skill: 'Data Analysis',
          goodA: 'Phân tích drop-off ở bước thanh toán cho thấy user mobile thoát vì form dài; sau khi rút gọn 2 bước, conversion tăng 14%.',
          weakA: 'Em làm báo cáo doanh thu hằng tuần gửi cho quản lý xem.',
        },
      ],
    },
    {
      jobId: 'f39a9307-3937-68c4-96d4-a3a991c3f345',
      slug: 'Digital_Marketing',
      yearsBase: 3,
      questions: [
        {
          q: 'Bạn tối ưu chi phí CAC và ROAS khi chạy song song Google Ads và Meta Ads như thế nào?',
          type: 'TECHNICAL',
          skill: 'Google Ads / Meta Ads',
          goodA: 'Mình gắn UTM + GA4 conversion tracking chuẩn, chia phễu remarketing riêng và A/B test 3 mẫu creative mỗi tuần để cắt nhóm quảng cáo CPA cao.',
          weakA: 'Em theo dõi lượt click và tăng ngân sách cho bài nào có nhiều tương tác.',
        },
        {
          q: 'Chiến lược SEO nội dung của bạn để đưa từ khóa cạnh tranh lên top bền vững là gì?',
          type: 'TECHNICAL',
          skill: 'SEO',
          goodA: 'Mình gom cụm topic cluster theo search intent, tối ưu internal link, Core Web Vitals và cập nhật nội dung theo dữ liệu Search Console.',
          weakA: 'Em viết bài chuẩn SEO chèn từ khóa vào tiêu đề và thẻ mô tả.',
        },
        {
          q: 'Chia sẻ một chiến dịch có kết quả thấp hơn kỳ vọng và cách bạn xoay chuyển tình hình.',
          type: 'BEHAVIORAL',
          skill: 'Content Marketing',
          goodA: 'Chiến dịch B2B ban đầu CTR chỉ 0.7%, mình đổi thông điệp sang case study thực tế và landing page tối ưu form, giúp CPL giảm 32%.',
          weakA: 'Có chiến dịch ít lead nên em đề xuất tạm dừng và đổi sang chạy kênh khác.',
        },
      ],
    },
    {
      jobId: 'a1b2c3d4-1111-4aaa-8bbb-111111111105',
      slug: 'Senior_Frontend',
      yearsBase: 4,
      questions: [
        {
          q: 'Bạn tổ chức quản lý server state và tối ưu re-render trong ứng dụng React quy mô lớn ra sao?',
          type: 'TECHNICAL',
          skill: 'React / TanStack Query',
          goodA: 'Mình tách server state qua TanStack Query với queryKey chuẩn hóa, còn UI state cục bộ giữ ở component hoặc Zustand kết hợp memo hóa đúng chỗ.',
          weakA: 'Em lưu toàn bộ dữ liệu API vào Context hoặc Redux rồi dùng useEffect để gọi lại.',
        },
        {
          q: 'Quy trình bạn kiểm soát chất lượng TypeScript và tối ưu tốc độ tải trang (bundle size)?',
          type: 'TECHNICAL',
          skill: 'TypeScript / Vite',
          goodA: 'Bật strict mode, type-safe API schema, tách route bằng React.lazy và phân tích chunk bằng rollup-plugin-visualizer để giảm initial JS 40%.',
          weakA: 'Em khai báo interface cơ bản và build bằng Vite mặc định.',
        },
        {
          q: 'Hãy kể một bài toán UI/UX phức tạp bạn từng phối hợp với Designer để giải quyết.',
          type: 'BEHAVIORAL',
          skill: 'UI Engineering',
          goodA: 'Bảng lọc dữ liệu 10.000 dòng bị giật; mình áp dụng virtualization và debounce URL search params, giữ FPS ổn định 60fps.',
          weakA: 'Em code đúng theo file Figma Designer gửi sang.',
        },
      ],
    },
    {
      jobId: 'a1b2c3d4-2222-4aaa-8bbb-222222222206',
      slug: 'QA_Automation',
      yearsBase: 3,
      questions: [
        {
          q: 'Bạn xử lý flaky tests trong bộ test Playwright/Cypress khi chạy trên CI/CD như thế nào?',
          type: 'TECHNICAL',
          skill: 'Playwright / CI/CD',
          goodA: 'Mình loại bỏ hard wait, dùng auto-waiting locator theo role/testid, cô lập test data qua API seed và bật trace viewer khi retry trên CI.',
          weakA: 'Em tăng thời gian sleep/timeout lên cao hơn để test không bị fail ngẫu nhiên.',
        },
        {
          q: 'Cách bạn thiết kế bộ kiểm thử API tự động trước khi chạy E2E UI?',
          type: 'TECHNICAL',
          skill: 'API Testing',
          goodA: 'Dùng Playwright request context kiểm tra status, contract schema và edge cases phân quyền 401/403 trước khi vào luồng UI.',
          weakA: 'Em test API thủ công bằng Postman rồi mới viết kịch bản giao diện.',
        },
        {
          q: 'Kể về một lỗi nghiêm trọng ở production mà bạn rút kinh nghiệm để bổ sung vào regression suite.',
          type: 'BEHAVIORAL',
          skill: 'Test Strategy',
          goodA: 'Lỗi race condition khi nộp form 2 lần liên tiếp; mình bổ sung test double-submit và chặn nút gửi trên UI lẫn idempotency API.',
          weakA: 'Em ghi nhận bug lên Jira để dev sửa rồi test lại màn hình đó.',
        },
      ],
    },
    {
      jobId: 'a1b2c3d4-3333-4aaa-8bbb-333333333307',
      slug: 'DevOps_Cloud',
      yearsBase: 4,
      questions: [
        {
          q: 'Bạn thiết kế pipeline CI/CD zero-downtime deployment với Docker và Kubernetes như thế nào?',
          type: 'TECHNICAL',
          skill: 'Kubernetes / CI/CD',
          goodA: 'Dùng multi-stage Dockerfile nhẹ, rolling update với readinessProbe/livenessProbe và rollback tự động nếu healthcheck lỗi.',
          weakA: 'Em build Docker image rồi SSH lên server pull về và restart container.',
        },
        {
          q: 'Kinh nghiệm của bạn trong việc quản lý hạ tầng AWS bằng Terraform và giám sát hệ thống?',
          type: 'TECHNICAL',
          skill: 'AWS / Terraform',
          goodA: 'Tổ chức Terraform module theo môi trường, lưu remote state trên S3 + DynamoDB lock, giám sát qua Prometheus + Grafana cảnh báo Telegram/Slack.',
          weakA: 'Em tạo EC2 và RDS trực tiếp trên AWS Console khi cần.',
        },
        {
          q: 'Hãy chia sẻ một sự cố downtime hoặc spike CPU production mà bạn đã xử lý.',
          type: 'BEHAVIORAL',
          skill: 'Incident Response',
          goodA: 'Pod bị OOMKilled do memory leak; mình lấy heap dump, tăng HPA scale-out tạm thời trong 5 phút và cấu hình alert ngưỡng RAM 80%.',
          weakA: 'Em khởi động lại server để hệ thống chạy lại bình thường.',
        },
      ],
    },
    {
      jobId: 'a1b2c3d4-4444-4aaa-8bbb-444444444408',
      slug: 'Product_Designer',
      yearsBase: 3,
      questions: [
        {
          q: 'Bạn xây dựng và duy trì Design System trên Figma để đồng bộ với đội Frontend như thế nào?',
          type: 'TECHNICAL',
          skill: 'Figma / Design System',
          goodA: 'Chuẩn hóa color/spacing tokens, Auto Layout và component variants theo trạng thái (hover, disabled, error) khớp 1-1 với Tailwind.',
          weakA: 'Em tạo một trang tập hợp nút bấm và màu sắc để mọi người copy dùng chung.',
        },
        {
          q: 'Làm sao bạn kiểm chứng giải pháp UX mới thực sự cải thiện trải nghiệm người dùng?',
          type: 'TECHNICAL',
          skill: 'User Research',
          goodA: 'Kết hợp usability testing 5 người dùng với tracking tỷ lệ hoàn thành tác vụ và thời gian thao tác trước/sau khi phát hành.',
          weakA: 'Em tham khảo ý kiến nội bộ team xem giao diện có đẹp và dễ nhìn chưa.',
        },
        {
          q: 'Kể về lần bạn phải bảo vệ một phương án thiết kế trước các ý kiến trái chiều từ Stakeholder.',
          type: 'BEHAVIORAL',
          skill: 'Product Thinking',
          goodA: 'Dùng dữ liệu heatmap và feedback khách hàng chứng minh bước xác nhận rườm rà làm giảm 20% hoàn tất, giúp team thống nhất lược giản.',
          weakA: 'Em chỉnh sửa lại theo yêu cầu của sếp để kịp tiến độ.',
        },
      ],
    },
  ];

  const OUTCOME_PROFILES = [
    {
      status: ApplicationStatus.PASSED,
      cvScore: 90,
      cvRec: AiRecommendation.PASS,
      iv: { tech: 89, comm: 86, rel: 88, ev: 85, total: 87.3 },
      ivRec: AiRecommendation.PASS,
      hrCvNote: 'Hồ sơ rất khớp JD, nhiều kinh nghiệm thực tế. Mời phỏng vấn AI.',
      hrIvNote: 'Nắm vững chuyên môn và giao tiếp thuyết phục. Chốt Đạt.',
      candMsg: 'Chúc mừng bạn đã trúng tuyển! Bộ phận Tuyển dụng sẽ liên hệ gửi offer.',
      goodInterview: true,
      yearsDelta: 1,
      matchedRatio: 1,
    },
    {
      status: ApplicationStatus.PASSED,
      cvScore: 81,
      cvRec: AiRecommendation.PASS,
      iv: { tech: 79, comm: 82, rel: 80, ev: 76, total: 79.4 },
      ivRec: AiRecommendation.PASS,
      hrCvNote: 'Đáp ứng tốt kỹ năng cốt lõi. Duyệt vào vòng phỏng vấn AI.',
      hrIvNote: 'Trả lời mạch lạc, có dẫn chứng dự án cụ thể. Đề xuất nhận việc.',
      candMsg: 'Chúc mừng bạn đã vượt qua vòng phỏng vấn AI của Rik Tech!',
      goodInterview: true,
      yearsDelta: 0,
      matchedRatio: 0.85,
    },
    {
      status: ApplicationStatus.EVALUATED,
      cvScore: 76,
      cvRec: AiRecommendation.PASS,
      iv: { tech: 72, comm: 68, rel: 74, ev: 64, total: 70.1 },
      ivRec: AiRecommendation.CONSIDER,
      hrCvNote: 'CV đạt chuẩn, mời phỏng vấn AI kiểm tra thêm kinh nghiệm thực chiến.',
      hrIvNote: undefined,
      candMsg: 'Cảm ơn bạn đã hoàn thành phỏng vấn AI. HR đang xem xét kết quả.',
      goodInterview: true,
      yearsDelta: 0,
      matchedRatio: 0.8,
    },
    {
      status: ApplicationStatus.FAILED,
      cvScore: 73,
      cvRec: AiRecommendation.CONSIDER,
      iv: { tech: 49, comm: 56, rel: 52, ev: 42, total: 50.0 },
      ivRec: AiRecommendation.REJECT,
      hrCvNote: 'Hồ sơ có từ khóa phù hợp, cho cơ hội phỏng vấn AI để đánh giá sâu.',
      hrIvNote: 'Trả lời còn chung chung, thiếu dẫn chứng thực tế ở câu hỏi chuyên môn.',
      candMsg: 'Cảm ơn bạn đã tham gia phỏng vấn. Rất tiếc kết quả chưa phù hợp đợt này.',
      goodInterview: false,
      yearsDelta: -1,
      matchedRatio: 0.65,
    },
    {
      status: ApplicationStatus.SCREENED,
      cvScore: 67,
      cvRec: AiRecommendation.CONSIDER,
      iv: null,
      ivRec: null,
      hrCvNote: undefined,
      hrIvNote: undefined,
      candMsg: undefined,
      goodInterview: false,
      yearsDelta: -1,
      matchedRatio: 0.6,
    },
    {
      status: ApplicationStatus.REJECTED,
      cvScore: 46,
      cvRec: AiRecommendation.REJECT,
      iv: null,
      ivRec: null,
      hrCvNote: 'Thiếu nhiều kỹ năng bắt buộc và số năm kinh nghiệm chưa đạt.',
      hrIvNote: undefined,
      candMsg: 'Cảm ơn bạn đã ứng tuyển. Hồ sơ chưa phù hợp với yêu cầu vị trí hiện tại.',
      goodInterview: false,
      yearsDelta: -2,
      matchedRatio: 0.35,
    },
  ] as const;

  for (let dIdx = 0; dIdx < DOMAIN_SCENARIOS.length; dIdx++) {
    const scenario = DOMAIN_SCENARIOS[dIdx];
    const jobMeta = SEED_JOBS.find((j) => j.id === scenario.jobId);
    if (!jobMeta) continue;

    for (let pIdx = 0; pIdx < OUTCOME_PROFILES.length; pIdx++) {
      const profile = OUTCOME_PROFILES[pIdx];
      const poolUser = extraPoolUsers[(dIdx * 2 + pIdx) % extraPoolUsers.length];

      const existing = await prisma.application.findUnique({
        where: {
          unique_application_per_job: { jobId: scenario.jobId, candidateId: poolUser.id },
        },
        select: { id: true },
      });
      if (existing) continue;

      const matchedCount = Math.max(
        1,
        Math.round(jobMeta.requiredSkills.length * profile.matchedRatio),
      );
      const matchedReq = jobMeta.requiredSkills.slice(0, matchedCount);
      const missingReq = jobMeta.requiredSkills.slice(matchedCount);
      const matchedPref = jobMeta.preferredSkills.slice(0, profile.goodInterview ? 3 : 1);
      const missingPref = jobMeta.preferredSkills.slice(profile.goodInterview ? 3 : 1);
      const candYears = Math.max(1, scenario.yearsBase + profile.yearsDelta);

      const submittedAt = new Date(now - (12 - pIdx) * dayMs);
      const screenedAt = new Date(submittedAt.getTime() + 2 * 60 * 1000);
      const decidedCvAt = new Date(submittedAt.getTime() + 4 * 60 * 60 * 1000);
      const startedAt = new Date(submittedAt.getTime() + 25 * 60 * 60 * 1000);
      const completedAt = new Date(startedAt.getTime() + 10 * 60 * 1000);
      const evaluatedAt = new Date(completedAt.getTime() + 90 * 1000);
      const finalDecidedAt = new Date(evaluatedAt.getTime() + 3 * 60 * 60 * 1000);

      const isWaitingCv = profile.status === ApplicationStatus.SCREENED;
      const isFinalIv =
        profile.status === ApplicationStatus.PASSED || profile.status === ApplicationStatus.FAILED;

      const createdApp = await prisma.application.create({
        data: {
          jobId: scenario.jobId,
          candidateId: poolUser.id,
          cvS3Key: `cvs/${scenario.jobId}/${scenario.slug}-${pIdx + 1}.pdf`,
          cvFileName: `CV_${poolUser.fullName.replace(/\s+/g, '_')}_${scenario.slug}.pdf`,
          cvSizeBytes: 185000 + pIdx * 9800,
          cvMimeType: 'application/pdf',
          cvText: `${poolUser.fullName} — ${candYears} năm kinh nghiệm (${matchedReq.join(', ')}).`,
          status: profile.status,
          aiRecommendation: profile.cvRec,
          hrDecisionById: isWaitingCv ? null : hrUser.id,
          hrDecisionAt: isWaitingCv ? null : decidedCvAt,
          hrNote: profile.hrCvNote ?? null,
          candidateMessage: profile.candMsg ?? null,
          createdAt: submittedAt,
          screeningResult: {
            create: {
              totalScore: profile.cvScore,
              breakdown: {
                requiredSkills: {
                  score: Math.round((matchedReq.length / jobMeta.requiredSkills.length) * 100),
                  weight: 35,
                  matched: matchedReq,
                  missing: missingReq,
                },
                preferredSkills: {
                  score: Math.round((matchedPref.length / jobMeta.preferredSkills.length) * 100),
                  weight: 10,
                  matched: matchedPref,
                  missing: missingPref,
                },
                experienceYears: {
                  score: Math.min(100, Math.round((candYears / jobMeta.minYearsExperience) * 100)),
                  weight: 15,
                  candidateYears: candYears,
                  requiredYears: jobMeta.minYearsExperience,
                },
                relevance: {
                  score: profile.cvScore,
                  weight: 25,
                  comment: `Mức độ phù hợp với vị trí ${jobMeta.title}.`,
                },
                similarity: {
                  score: Math.max(40, profile.cvScore - 3),
                  weight: 15,
                  cosine: Number((0.62 + profile.cvScore / 350).toFixed(3)),
                },
                capped: missingReq.length >= 2,
              },
              explanation: {
                summary: `${poolUser.fullName} có ${candYears} năm kinh nghiệm liên quan đến ${matchedReq.join(', ')}.`,
                strengths: [
                  {
                    point: `Nắm vững nhóm kỹ năng ${matchedReq.slice(0, 3).join(', ')}.`,
                    quote: `${candYears} năm kinh nghiệm thực tế triển khai ${matchedReq.slice(0, 2).join(' & ')}.`,
                  },
                ],
                gaps: missingReq.map((skill) => ({
                  skill,
                  note: `CV chưa thể hiện rõ kinh nghiệm với ${skill}.`,
                })),
              },
              timings: {
                parseCvMs: 420 + pIdx * 20,
                embedMs: 180 + pIdx * 10,
                scoreMs: 340 + pIdx * 15,
                explainMs: 390 + pIdx * 20,
                totalMs: 1330 + pIdx * 65,
              },
              processingDurationMs: 1330 + pIdx * 65,
            },
          },
          statusHistories: {
            create: [
              {
                fromStatus: null,
                toStatus: ApplicationStatus.SUBMITTED,
                changedAt: submittedAt,
              },
              {
                fromStatus: ApplicationStatus.SUBMITTED,
                toStatus: ApplicationStatus.SCREENED,
                changedAt: screenedAt,
              },
              ...(profile.status === ApplicationStatus.REJECTED
                ? [
                    {
                      fromStatus: ApplicationStatus.SCREENED,
                      toStatus: ApplicationStatus.REJECTED,
                      changedById: hrUser.id,
                      reason: profile.hrCvNote,
                      changedAt: decidedCvAt,
                    },
                  ]
                : []),
              ...(profile.iv
                ? [
                    {
                      fromStatus: ApplicationStatus.SCREENED,
                      toStatus: ApplicationStatus.INTERVIEW_INVITED,
                      changedById: hrUser.id,
                      reason: profile.hrCvNote,
                      changedAt: decidedCvAt,
                    },
                    {
                      fromStatus: ApplicationStatus.INTERVIEW_INVITED,
                      toStatus: ApplicationStatus.EVALUATED,
                      changedAt: evaluatedAt,
                    },
                    ...(isFinalIv
                      ? [
                          {
                            fromStatus: ApplicationStatus.EVALUATED,
                            toStatus: profile.status,
                            changedById: hrUser.id,
                            reason: profile.hrIvNote,
                            changedAt: finalDecidedAt,
                          },
                        ]
                      : []),
                  ]
                : []),
            ],
          },
        },
      });

      if (profile.iv && profile.ivRec) {
        await prisma.interview.create({
          data: {
            applicationId: createdApp.id,
            recordingConsentAt: startedAt,
            startedAt,
            completedAt,
            expiresAt: new Date(decidedCvAt.getTime() + 7 * dayMs),
            transcriptS3Key: `transcripts/demo-${createdApp.id}.txt`,
            createdAt: decidedCvAt,
            turns: {
              create: scenario.questions.map((qItem, idx) => ({
                orderIndex: idx + 1,
                question: qItem.q,
                questionType: qItem.type,
                targetSkill: qItem.skill,
                answerText: profile.goodInterview ? qItem.goodA : qItem.weakA,
                source: AnswerSource.VOICE,
                transcriptStatus: TurnTranscriptStatus.DONE,
                transcriptEdited: false,
                askedAt: new Date(startedAt.getTime() + idx * 3 * 60 * 1000),
                answeredAt: new Date(startedAt.getTime() + (idx * 3 + 2) * 60 * 1000),
              })),
            },
            result: {
              create: {
                technicalScore: profile.iv.tech,
                communicationScore: profile.iv.comm,
                relevanceScore: profile.iv.rel,
                evidenceScore: profile.iv.ev,
                totalScore: profile.iv.total,
                feedbackSummary: profile.goodInterview
                  ? `Ứng viên thể hiện kiến thức thực tế tốt về ${jobMeta.requiredSkills.slice(0, 3).join(', ')}, trả lời có số liệu và ví dụ rõ ràng.`
                  : `Ứng viên trả lời ở mức cơ bản, còn thiếu chiều sâu kỹ thuật và dẫn chứng cụ thể cho vị trí ${jobMeta.title}.`,
                evidenceQuotes: {
                  technical: {
                    comment: profile.goodInterview ? 'Nắm chắc kiến thức chuyên môn.' : 'Cần củng cố nền tảng chuyên môn.',
                    quotes: [profile.goodInterview ? scenario.questions[0].goodA : scenario.questions[0].weakA],
                  },
                  communication: {
                    comment: profile.goodInterview ? 'Diễn đạt rõ ràng, có cấu trúc.' : 'Trả lời còn ngắn và rời rạc.',
                    quotes: [profile.goodInterview ? scenario.questions[1].goodA : scenario.questions[1].weakA],
                  },
                  relevance: {
                    comment: 'Mức độ bám sát yêu cầu vị trí.',
                    quotes: [profile.goodInterview ? scenario.questions[2].goodA : scenario.questions[2].weakA],
                  },
                  evidence: {
                    comment: profile.goodInterview ? 'Có số liệu/ví dụ thực tế.' : 'Thiếu số liệu chứng minh.',
                    quotes: [profile.goodInterview ? scenario.questions[0].goodA : scenario.questions[2].weakA],
                  },
                },
                aiRecommendation: profile.ivRec,
                candidateFeedback: {
                  strengths: profile.goodInterview
                    ? ['Trình bày rõ ràng, có dẫn chứng thực tế từ dự án']
                    : ['Thái độ hợp tác, trả lời đúng trọng tâm câu hỏi cơ bản'],
                  improvements: profile.goodInterview
                    ? ['Có thể đào sâu thêm các tình huống edge-case ở quy mô lớn']
                    : ['Bổ sung số liệu đo lường và quy trình xử lý vấn đề thực tế'],
                  suggestions: ['Tiếp tục trau dồi các kỹ năng ưu tiên của vị trí'],
                },
                decisionById: isFinalIv ? hrUser.id : null,
                decisionAt: isFinalIv ? finalDecidedAt : null,
                decisionNote: isFinalIv ? (profile.hrIvNote ?? null) : null,
                candidateMessage: isFinalIv ? (profile.candMsg ?? null) : null,
                createdAt: evaluatedAt,
              },
            },
          },
        });
      }
    }
  }

  console.log('✅ Seeded 8 jobs across fields and 5-6 candidates per job with full 2-round pipeline data.');
}

main()
  .catch((error) => {
    console.error('❌ Seed failed:', error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
