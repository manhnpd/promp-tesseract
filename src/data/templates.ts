/**
 * Curated prompt templates. Hardcoded for fastest iteration + zero
 * migration cost. Promote to a `templates` DB table if/when we exceed
 * ~100 entries or need PM-driven live editing (per roadmap §Phase 2
 * decision gate).
 */

export interface Template {
  id: string;
  category: TemplateCategory;
  /** Short label shown on the card */
  title: string;
  /** One-line description */
  blurb: string;
  /** The actual prompt body — what gets prefilled on click */
  prompt: string;
  /** Suggested framework (maps to existing Framework enum) */
  framework?: 'costar' | 'crispe' | 'risen' | 'ape';
  /** Tags shown on the card */
  tags: string[];
}

export type TemplateCategory =
  | 'marketing'
  | 'content'
  | 'engineering'
  | 'sales'
  | 'support'
  | 'research';

export const TEMPLATE_CATEGORIES: Array<{ id: TemplateCategory; name: string; icon: string }> = [
  { id: 'marketing', name: 'Marketing', icon: '📣' },
  { id: 'content', name: 'Content', icon: '✍️' },
  { id: 'engineering', name: 'Engineering', icon: '⚙️' },
  { id: 'sales', name: 'Sales', icon: '💼' },
  { id: 'support', name: 'Support', icon: '🎧' },
  { id: 'research', name: 'Research', icon: '🔍' },
];

export const TEMPLATES: Template[] = [
  // ── Marketing ───────────────────────────────────────────
  {
    id: 'mkt-saas-cold-outreach',
    category: 'marketing',
    title: 'Email chào hàng SaaS',
    blurb: 'Cold outreach tới CEO doanh nghiệp vừa và nhỏ Việt Nam',
    prompt: 'Viết email chào hàng lạnh bằng tiếng Việt cho CEO của một doanh nghiệp logistics 50-200 nhân viên tại Việt Nam. Sản phẩm là SaaS quản lý kho vận. Email phải ngắn gọn (dưới 120 từ), đi thẳng vào value proposition, có 1 social proof, 1 CTA duy nhất, và subject line hấp dẫn (không clickbait).',
    framework: 'crispe',
    tags: ['email', 'B2B', 'cold-outreach'],
  },
  {
    id: 'mkt-fb-ad-copy',
    category: 'marketing',
    title: 'Facebook Ad copy',
    blurb: '3 phiên bản ad cho launch sản phẩm mới',
    prompt: 'Viết 3 phiên bản Facebook ad copy cho sản phẩm [TÊN SẢN PHẨM] — phần mềm kế toán cho hộ kinh doanh cá thể. Mỗi version: primary text 125 ký tự, headline 40 ký tự, CTA rõ ràng. Đa dạng góc tiếp cận (problem-solution / social-proof / offer).',
    framework: 'ape',
    tags: ['ads', 'facebook'],
  },
  {
    id: 'mkt-product-launch-tweet',
    category: 'marketing',
    title: 'Twitter thread launch',
    blurb: 'Thread 7 tweet giới thiệu sản phẩm mới',
    prompt: 'Viết Twitter thread 7 tweet để launch sản phẩm [TÊN]. Tweet 1 phải hook cực mạnh (curiosity hoặc contrarian). Tweet 2-6 giải thích problem → insight → solution → how it works → who uses it. Tweet 7 là CTA với link. Mỗi tweet < 280 ký tự. Thêm emoji + whitespace cho dễ đọc.',
    framework: 'costar',
    tags: ['twitter', 'launch'],
  },
  {
    id: 'mkt-newsletter-welcome',
    category: 'marketing',
    title: 'Email onboarding subscriber',
    blurb: 'Welcome email sequence cho newsletter mới',
    prompt: 'Viết email đầu tiên trong chuỗi welcome cho newsletter về [TOPIC]. Người đăng ký vừa confirm email. Tone: ấm áp, personable, không corporate. Giới thiệu bản thân ngắn (2 câu), giải thích tại sao bắt đầu newsletter, hứa value họ sẽ nhận được, dặn dò reply nếu có câu hỏi. < 200 từ.',
    tags: ['email', 'newsletter'],
  },
  {
    id: 'mkt-app-store-aso',
    category: 'marketing',
    title: 'App Store description',
    blurb: 'App Store / Play Store listing cho mobile app',
    prompt: 'Viết App Store description cho app mobile tên "[TÊN]" — ứng dụng theo dõi thói quen tập gym. Yêu cầu: subtitle 30 ký tự, promotional text 170 ký tự, description 4000 ký tự tối đa (mở đầu hook, sau đó bullet points benefits, cuối cùng social proof). Tối ưu ASO cho keywords: gym, workout, habit tracker, fitness.',
    framework: 'ape',
    tags: ['ASO', 'mobile'],
  },

  // ── Content ────────────────────────────────────────────
  {
    id: 'cnt-blog-seo',
    category: 'content',
    title: 'Blog post SEO 1500 từ',
    blurb: 'Blog post tối ưu SEO cho keyword mục tiêu',
    prompt: 'Viết bài blog 1500 từ về "[TOPIC]" tối ưu SEO cho keyword chính "[KEYWORD]". Cấu trúc: 1) Hook mở bài (3 câu) 2) TL;DR cho người vội 3) 5-7 H2 sections, mỗi section 150-200 từ 4) FAQ ở cuối (5 câu hỏi) 5) CTA. Tone: chuyên gia nhưng accessible. Internal links tới 3 bài liên quan. Meta description 155 ký tự.',
    framework: 'costar',
    tags: ['SEO', 'blog'],
  },
  {
    id: 'cnt-linkedin-post',
    category: 'content',
    title: 'LinkedIn thought leadership',
    blurb: 'Bài LinkedIn 1300 ký tự thể hiện chuyên môn',
    prompt: 'Viết bài LinkedIn 1300 ký tự về "[TOPIC]" theo phong cách thought leadership. Mở bài bằng 1 dòng contrarian hoặc personal story. Thân bài: 3-4 insights có dẫn chứng cụ thể (số liệu, case study). Cuối: 1 câu hỏi mở để kích thích comment. Tránh jargon và buzzword. Có line breaks cho dễ scan.',
    tags: ['linkedin', 'thought-leadership'],
  },
  {
    id: 'cnt-youtube-script',
    category: 'content',
    title: 'YouTube script 10 phút',
    blurb: 'Script video YouTube giáo dục 10 phút',
    prompt: 'Viết script YouTube 10 phút (1500 từ) cho video "[TIÊU ĐỀ]" về [TOPIC]. Cấu trúc: 1) Hook 15 giây đầu (câu hỏi hoặc tuyên bố gây sốc) 2) Intro 30 giây (giới thiệu + promise) 3) 4-5 main sections, mỗi section có visual cue trong ngoặc vuông 4) Recap 5) CTA subscribe. Tone: năng lượng, conversational, không quá corporate.',
    framework: 'crispe',
    tags: ['youtube', 'video'],
  },
  {
    id: 'cnt-tiktok-hook',
    category: 'content',
    title: 'TikTok hook 30 giây',
    blurb: 'Script TikTok viral về insight ngành',
    prompt: 'Viết script TikTok 30-45 giây về [TOPIC]. Mở bằng hook 3 giây (visual + 1 câu gây tò mò). Thân bài: 3 điểm chính, mỗi điểm 5-10 giây, dùng pattern interrupt (zoom, jump cut). Cuối: cliffhanger + CTA follow. Có chú thích visual cho editor.',
    tags: ['tiktok', 'short-form'],
  },
  {
    id: 'cnt-newsletter-curated',
    category: 'content',
    title: 'Newsletter curated',
    blurb: 'Weekly digest với 5 link + 1 take chính',
    prompt: 'Viết newsletter weekly về [TOPIC]. Cấu trúc: 1) Intro 1-2 câu (1 take cá nhân về tuần qua) 2) 5 link đáng đọc (mỗi link 1-2 câu mô tả + 1 câu "why it matters") 3) 1 chart/visual summary 4) "Reply và cho mình biết" CTA. Tone: curator cá nhân, không corporate. < 800 từ.',
    tags: ['newsletter', 'curation'],
  },

  // ── Engineering ───────────────────────────────────────────
  {
    id: 'eng-code-review',
    category: 'engineering',
    title: 'Code review polite',
    blurb: 'PR review với feedback constructive, không judgmental',
    prompt: 'Review code change dưới đây. Đưa ra feedback theo format: 1) Summary 1-2 câu về approach tổng thể 2) Strengths (2-3 điểm tốt) 3) Suggestions (theo priority, mỗi suggestion có code example cụ thể) 4) Questions (cần tác giả clarify) 5) Verdict: approve / approve with comments / request changes. Tone: supportive, không condescending, giả định tác giả có lý do riêng. Code:\n\n[CODE_DIFF]',
    framework: 'risen',
    tags: ['code-review', 'PR'],
  },
  {
    id: 'eng-bug-report',
    category: 'engineering',
    title: 'Bug report chuẩn',
    blurb: 'GitHub issue format với repro steps đầy đủ',
    prompt: 'Viết bug report theo template: 1) Title 1 dòng mô tả vấn đề 2) Environment (browser, OS, version) 3) Steps to reproduce (numbered list, cụ thể đến từng click) 4) Expected behavior 5) Actual behavior (kèm error message/screenshot) 6) Workaround (nếu có) 7) Impact (số user bị ảnh hưởng, severity) 8) Possible cause (nếu có hint từ code/log). Bug: [MÔ TẢ NGẮN]',
    tags: ['bug', 'github'],
  },
  {
    id: 'eng-explain-regex',
    category: 'engineering',
    title: 'Explain regex cho junior',
    blurb: 'Giải thích regex phức tạp thành ngôn ngữ tự nhiên',
    prompt: 'Giải thích regex sau đây cho 1 junior dev mới học regex. 1) Phân tích từng phần (capture group, character class, quantifier) 2) Visualize: biến thành flowchart ASCII 3) 3 ví dụ input → match hay không 4) Edge cases có thể gặp 5) Cách đọc nhanh khi gặp regex tương tự. Regex: [REGEX]',
    tags: ['regex', 'tutorial'],
  },
  {
    id: 'eng-pr-description',
    category: 'engineering',
    title: 'PR description chuẩn',
    blurb: 'Pull request description với context đầy đủ',
    prompt: 'Viết PR description theo template: 1) TL;DR 1 câu 2) Why (vấn đề gì, tại sao cần fix) 3) What changed (3-5 bullet points, tổng quan) 4) How (approach + alternative considered + why this approach) 5) Testing (manual steps + automated test coverage) 6) Screenshots/GIFs placeholder 7) Migration / rollback plan 8) Related issues. Diff scope: [SCOPE]',
    framework: 'risen',
    tags: ['PR', 'github'],
  },
  {
    id: 'eng-tech-debt-rfc',
    category: 'engineering',
    title: 'Tech debt RFC',
    blurb: 'RFC cho quyết định kiến trúc lớn',
    prompt: 'Viết RFC (Request for Comments) cho quyết định: [DECISION]. Cấu trúc: 1) Status (Proposed/Accepted/Rejected) 2) Context (vấn đề hiện tại, tại sao cần quyết ngay) 3) Decision (chọn gì) 4) Consequences (positive + negative) 5) Alternatives considered (ít nhất 2 alternatives, tại sao reject) 6) Open questions 7) Implementation plan (milestones) 8) Rollback plan. Length: 600-1000 từ. Tone: factual, có data.',
    framework: 'costar',
    tags: ['RFC', 'architecture'],
  },

  // ── Sales ───────────────────────────────────────────
  {
    id: 'sal-discovery-call',
    category: 'sales',
    title: 'Discovery call script',
    blurb: 'Câu hỏi discovery cho sales call 30 phút',
    prompt: 'Viết discovery call script 30 phút cho B2B SaaS sale. Cấu trúc: 1) Rapport (2 phút) 2) Agenda setting (1 phút) 3) Context questions (10 phút) — về công ty, vai trò, quy trình hiện tại 4) Pain questions (10 phút) — challenges, cost of inaction, failed alternatives 5) Vision questions (5 phút) — ideal state, success metrics 6) Next steps (2 phút). Mỗi câu hỏi có mục đích rõ ràng + follow-up probe.',
    framework: 'crispe',
    tags: ['sales', 'discovery'],
  },
  {
    id: 'sal-objection-handling',
    category: 'sales',
    title: 'Objection handling',
    blurb: 'Phản hồi cho 5 objection thường gặp',
    prompt: 'Viết response cho 5 objection thường gặp của khách hàng B2B SaaS: 1) "Đắt quá" 2) "Đang dùng competitor rồi" 3) "Chưa phải lúc" 4) "Cần nói với sếp" 5) "Gửi email thông tin đi". Mỗi response: 1) Acknowledge (không phản bác) 2) Reframe (câu hỏi để hiểu rõ hơn) 3) Provide value (data point hoặc case study) 4) Move forward (CTA tiếp theo). Tone: confident, không defensive.',
    tags: ['sales', 'objection'],
  },
  {
    id: 'sal-follow-up-email',
    category: 'sales',
    title: 'Follow-up sau demo',
    blurb: 'Email follow-up sau demo với 3 phiên bản',
    prompt: 'Viết 3 phiên bản follow-up email sau demo với prospect [TÊN] từ [CÔNG TY]: A) Friendly reminder (3 ngày sau demo), B) Value-add (1 tuần, share 1 case study liên quan), C) Break-up (2 tuần, "still interested?" — tạo urgency). Mỗi email < 100 từ, có 1 CTA rõ ràng. Tone: warm, không pushy.',
    tags: ['sales', 'follow-up'],
  },

  // ── Support ───────────────────────────────────────────
  {
    id: 'sup-canned-response',
    category: 'support',
    title: 'Canned response ticket',
    blurb: 'Reply ticket support với empathy + giải pháp',
    prompt: 'Viết reply cho ticket support: "[TÓM TẮT VẤN ĐỀ]". Cấu trúc: 1) Greeting + acknowledge frustration 2) Apologize (nếu lỗi do mình) 3) Explain ngắn gọn nguyên nhân (nếu biết) 4) Provide solution (step-by-step nếu cần) 5) Offer follow-up (nếu vấn đề phức tạp) 6) Sign off. Tone: empathetic, professional. < 250 từ. Tránh technical jargon trừ khi user đã dùng trước đó.',
    tags: ['support', 'customer-service'],
  },
  {
    id: 'sup-help-doc',
    category: 'support',
    title: 'Help doc step-by-step',
    blurb: 'Tài liệu hướng dẫn user cho 1 feature',
    prompt: 'Viết help documentation cho feature: "[FEATURE]". Cấu trúc: 1) 1 câu tóm tắt feature là gì 2) Khi nào nên dùng (use cases) 3) Prerequisites (account, plan, permissions) 4) Step-by-step với screenshots placeholder 5) Tips & tricks (3 pro tips) 6) Troubleshooting (3 common issues + fix) 7) Related docs (3 links). Tone: clear, friendly. < 800 từ.',
    framework: 'costar',
    tags: ['docs', 'help'],
  },

  // ── Research ───────────────────────────────────────────
  {
    id: 'res-user-interview',
    category: 'research',
    title: 'User interview script',
    blurb: '30 câu hỏi interview user 45 phút',
    prompt: 'Viết user interview script 45 phút để research về [TOPIC]. Cấu trúc: 1) Intro + consent (3 phút) 2) Warm-up (2 phút, 2-3 câu hỏi easy) 3) Context (10 phút, về behavior hiện tại) 4) Pain points (10 phút, problems + frequency + workaround) 5) Goals (8 phút, ideal state) 6) Concept reactions (10 phút, nếu có concept test) 7) Wrap-up (2 phút). Mỗi câu hỏi có "intent" (tại sao hỏi) + probe (follow-up).',
    framework: 'risen',
    tags: ['research', 'UX'],
  },
  {
    id: 'res-competitive-analysis',
    category: 'research',
    title: 'Competitive analysis',
    blurb: 'So sánh tính năng với 3 đối thủ',
    prompt: 'Viết competitive analysis giữa sản phẩm của mình và 3 đối thủ: [COMPETITORS]. Cấu trúc: 1) Executive summary (1 đoạn) 2) Feature comparison matrix (bảng: feature × company, có/không/partial) 3) Positioning analysis (mỗi đối thủ phục vụ segment nào) 4) Strengths/gaps (mình mạnh/yếu ở đâu) 5) Opportunities (3 cơ hội chưa khai thác) 6) Threats (2 mối đe doạ chính) 7) Recommended actions (3 việc nên làm next quarter).',
    framework: 'costar',
    tags: ['research', 'strategy'],
  },
  {
    id: 'res-survey-design',
    category: 'research',
    title: 'Survey design',
    blurb: 'NPS survey 10 câu hỏi với branching logic',
    prompt: 'Viết NPS survey 10 câu hỏi: 1) NPS score 0-10 2) 1 câu open "Tại sao bạn cho điểm này?" 3) 4 câu đo các khía cạnh cụ thể (5-point Likert) 4) 2 câu về demographics 5) 1 câu email opt-in. Mỗi câu có: mục đích, loại câu hỏi, response options, skip logic (ví dụ: detractors skip happy questions, promoters skip pain questions). Tone: neutral, không leading.',
    tags: ['research', 'survey'],
  },
];

export function templatesByCategory(cat?: TemplateCategory): Template[] {
  if (!cat || cat === ('all' as TemplateCategory)) return TEMPLATES;
  return TEMPLATES.filter((t) => t.category === cat);
}

export function findTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}