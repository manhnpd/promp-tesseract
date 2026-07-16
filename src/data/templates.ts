/**
 * Curated prompt templates. Hardcoded for fastest iteration + zero
 * migration cost. Promote to a `templates` DB table if/when we exceed
 * ~100 entries or need PM-driven live editing (per roadmap §Phase 2
 * decision gate).
 */

export interface Template {
  id: string;
  category: TemplateCategory;
  /** Optional sub-category (more specific bucket within a main category). */
  subCategory?: string;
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

/**
 * 18 sub-categories — 3 per main category — give templates a more
 * specific bucket than the top-level 6. Each sub-category has its
 * own label + tagline. Used by `/templates` to group the card grid
 * by parent category and to filter by `?sub=` query.
 */
export interface SubCategory {
  id: string;
  parent: TemplateCategory;
  label: string;
  blurb: string;
  /** Lucide icon name (lazy-imported in components that consume this). */
  icon?: string;
}

export const SUB_CATEGORIES: SubCategory[] = [
  // Marketing
  { id: 'email-marketing', parent: 'marketing', label: 'Email Marketing', blurb: 'Cold outreach, welcome sequence, abandoned cart.', icon: 'mail' },
  { id: 'social-media', parent: 'marketing', label: 'Social Media', blurb: 'LinkedIn, Twitter, TikTok, Instagram.', icon: 'share-2' },
  { id: 'paid-ads', parent: 'marketing', label: 'Paid Ads', blurb: 'Facebook, Google Search, retargeting copy.', icon: 'megaphone' },

  // Content
  { id: 'blog-articles', parent: 'content', label: 'Blog & Articles', blurb: 'SEO posts, listicles, how-to guides.', icon: 'file-text' },
  { id: 'video-podcast', parent: 'content', label: 'Video & Podcast', blurb: 'YouTube tutorial, TikTok hook, podcast show notes.', icon: 'video' },
  { id: 'newsletters', parent: 'content', label: 'Newsletters', blurb: 'Weekly digest, product update, re-engagement.', icon: 'newspaper' },

  // Engineering
  { id: 'code-review', parent: 'engineering', label: 'Code Review', blurb: 'PR feedback, refactor plan, migration plan.', icon: 'git-pull-request' },
  { id: 'documentation', parent: 'engineering', label: 'Documentation', blurb: 'README, API reference, onboarding guide.', icon: 'book-open' },
  { id: 'incidents', parent: 'engineering', label: 'Incidents & Bugs', blurb: 'Bug report, postmortem, incident comms.', icon: 'bug' },

  // Sales
  { id: 'cold-outreach', parent: 'sales', label: 'Cold Outreach', blurb: 'Cold email, cold call, LinkedIn request.', icon: 'phone' },
  { id: 'demos-pitches', parent: 'sales', label: 'Demos & Pitches', blurb: 'Demo script, follow-up, discovery questions.', icon: 'monitor-play' },
  { id: 'closing', parent: 'sales', label: 'Closing', blurb: 'Proposal, objection handling, renewal.', icon: 'file-signature' },

  // Research
  { id: 'user-research', parent: 'research', label: 'User Research', blurb: 'Interviews, usability tests, surveys.', icon: 'users' },
  { id: 'market-analysis', parent: 'research', label: 'Market Analysis', blurb: 'Competitive, sizing, personas.', icon: 'pie-chart' },
  { id: 'data-reporting', parent: 'research', label: 'Data & Reporting', blurb: 'A/B analysis, reports, VoC.', icon: 'database' },

  // Support
  { id: 'customer-tickets', parent: 'support', label: 'Customer Tickets', blurb: 'Bug replies, refunds, feature triage.', icon: 'wrench' },
  { id: 'kb-docs', parent: 'support', label: 'KB & Docs', blurb: 'KB articles, FAQs, troubleshooting.', icon: 'book-text' },
  { id: 'support-ops', parent: 'support', label: 'Operations', blurb: 'SLA responses, process docs, health score.', icon: 'activity' },
];

export function templatesByCategory(cat?: TemplateCategory): Template[] {
  if (!cat || cat === ('all' as TemplateCategory)) return TEMPLATES;
  return TEMPLATES.filter((t) => t.category === cat);
}

export function templatesBySubCategory(subId: string): Template[] {
  return TEMPLATES.filter((t) => t.subCategory === subId);
}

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

  // ── Marketing (extra) ───────────────────────────────────
  {
    id: 'mkt-seo-meta-description',
    category: 'marketing',
    title: 'SEO meta description',
    blurb: '5 phiên bản meta description cho A/B test',
    prompt: 'Viết 5 phiên bản meta description (mỗi cái < 160 ký tự) cho trang chủ của "[TÊN SẢN PHẨM]" — SaaS giải pháp [PROBLEM] cho [AUDIENCE]. Đa dạng góc tiếp cận: 1) Pain-point led 2) Outcome led 3) Social-proof led 4) Urgency/scarcity 5) Curiosity. Mỗi version có primary keyword 1 lần. Đảm bảo giới từ quan trọng ở 100 ký tự đầu (Google sẽ cắt sau ~155).',
    tags: ['SEO', 'meta'],
  },
  {
    id: 'mkt-landing-page-hero',
    category: 'marketing',
    title: 'Landing page hero copy',
    blurb: 'Hero section: headline + sub + CTA cho SaaS',
    prompt: 'Viết landing page hero section cho "[TÊN SẢN PHẨM]". Bao gồm: 1) Headline 8-12 từ (benefit-driven, không feature-led) 2) Sub-headline 1-2 câu (expand benefit, address objection chính) 3) Primary CTA button text (action verb + value) 4) Secondary CTA 5) Trust indicator (1 dòng: "Trusted by X" hoặc rating). 3 phiên bản A/B/C để test. Tone: confident, không buzzword.',
    framework: 'ape',
    tags: ['landing-page', 'copy'],
  },
  {
    id: 'mkt-lead-magnet',
    category: 'marketing',
    title: 'Lead magnet outline',
    blurb: 'Outline ebook 30 trang từ 1 ý tưởng',
    prompt: 'Viết outline chi tiết cho lead magnet ebook 25-30 trang về "[TOPIC]" nhằm thu lead cho sản phẩm "[TÊN]". Cấu trúc: 1) Cover + value proposition 2) 4-5 chapters (mỗi chapter outline 3-5 sub-sections với bullet points chính) 3) Mỗi chapter có 1 actionable exercise 4) 1 case study thực tế 5) Conclusion + CTA cho sản phẩm chính. Tone: practical, không fluff. Mỗi chapter 5-7 trang khi viết đầy đủ.',
    framework: 'costar',
    tags: ['lead-magnet', 'ebook'],
  },
  {
    id: 'mkt-retargeting-ad',
    category: 'marketing',
    title: 'Retargeting ad copy',
    blurb: '5 ad cho người đã visit pricing page nhưng chưa convert',
    prompt: 'Viết 5 Google Display retargeting ad (mỗi cái: headline 30 ký tự, description 90 ký tự) cho người đã visit pricing page của "[TÊN SẢN PHẨM]" nhưng chưa mua. Đa dạng góc: 1) Free trial reminder 2) Discount offer (15% off) 3) Case study social proof 4) Feature highlight (top 1 feature) 5) Urgency (limited time). Final URL: [URL]. Tone: conversational, không salesy.',
    tags: ['retargeting', 'ads'],
  },
  {
    id: 'mkt-webinar-promo',
    category: 'marketing',
    title: 'Webinar promotion sequence',
    blurb: 'Email sequence 3-email cho webinar launch',
    prompt: 'Viết email sequence 3-email để promote webinar "[TIÊU ĐỀ]" diễn ra vào [DATE]. Email 1 (3 tuần trước): Save the date + value tease. Email 2 (1 tuần trước): Full agenda + speaker intro + 1 takeaway preview. Email 3 (1 ngày trước): Reminder + "what you will learn" + urgency + calendar link. Mỗi email < 200 từ, có 1 CTA. Tone: excited, professional, không clickbait.',
    framework: 'crispe',
    tags: ['webinar', 'email-sequence'],
  },

  // ── Content (extra) ─────────────────────────────────────
  {
    id: 'cnt-podcast-show-notes',
    category: 'content',
    title: 'Podcast show notes',
    blurb: 'Show notes + timestamps + chapter list',
    prompt: 'Viết podcast show notes cho episode "[TIÊU ĐỀ]" về [TOPIC] với khách mời [GUEST_NAME, GUEST_TITLE]. Cấu trúc: 1) Episode summary 100 từ (hook-driven) 2) 5 chapter titles với timestamps (dựa trên transcript outline dưới đây) 3) 3 key takeaways (bullet points) 4) Resources mentioned (links, books, tools) 5) Where to find guest (Twitter, website) 6) Next episode teaser. Tone: enthusiastic nhưng không clickbait. < 500 từ.',
    framework: 'ape',
    tags: ['podcast', 'show-notes'],
  },
  {
    id: 'cnt-email-course',
    category: 'content',
    title: 'Email course 5-day',
    blurb: '5-email course sequence cho SaaS onboarding',
    prompt: 'Viết email course 5-day cho người dùng mới của "[TÊN SẢN PHẨM]". Mỗi email: 1 subject line, 1 preview text, body 300-400 từ. Ngày 1: Welcome + quick win (5 phút setup). Ngày 2: Core feature #1. Ngày 3: Core feature #2. Ngày 4: Advanced use case. Ngày 5: Power user tip + community invite. Tone: friendly, encouraging, không overwhelming. Mỗi email có 1 CTA rõ ràng.',
    tags: ['email-course', 'onboarding'],
  },
  {
    id: 'cnt-infographic',
    category: 'content',
    title: 'Infographic content',
    blurb: 'Outline infographic 10 section visual-friendly',
    prompt: 'Viết outline cho infographic về "[TOPIC]". Cấu trúc 10 sections, mỗi section: 1) Title ngắn (3-5 từ) 2) 1-2 sentence giải thích 3) 1 statistic/data point ấn tượng 4) Visual suggestion (icon/chart type). Toàn infographic 1 trang A3, scan-able trong 30 giây. Tone: factual, surprising, không cliché. Có callout box cho "actionable insight" chính.',
    tags: ['infographic', 'visual'],
  },
  {
    id: 'cnt-case-study',
    category: 'content',
    title: 'Customer case study',
    blurb: 'Case study 800 từ theo format Situation-Task-Action-Result',
    prompt: 'Viết customer case study 800 từ theo format STAR: 1) Situation (100 từ: về khách hàng trước khi dùng sản phẩm) 2) Task (100 từ: thách thức họ gặp) 3) Action (200 từ: họ làm gì với sản phẩm) 4) Result (300 từ: metrics cụ thể - revenue, time saved, NPS) 5) Quote từ customer (1-2 câu memorable) 6) Takeaway cho reader (1 câu). Tone: storytelling, data-driven. Permissions/quotes phải được customer approve.',
    framework: 'crispe',
    tags: ['case-study', 'social-proof'],
  },
  {
    id: 'cnt-video-ad-script',
    category: 'content',
    title: 'YouTube pre-roll ad',
    blurb: 'Script 30 giây cho YouTube pre-roll (skippable)',
    prompt: 'Viết script YouTube pre-roll 30 giây (skippable after 5s) cho "[TÊN SẢN PHẨM]". Cấu trúc: 1) Hook 0-5s (1 câu gây tò mò, kết nối với nội dung user đang xem) 2) Problem 5-15s (3 giây pain point) 3) Solution 15-25s (5 giây giới thiệu sản phẩm + 1 USP) 4) CTA 25-30s (specific action). Tone: conversational, không corporate, match vibe của YouTube content user đang xem. < 70 từ total.',
    tags: ['youtube', 'video-ad'],
  },

  // ── Engineering (extra) ─────────────────────────────────
  {
    id: 'eng-adr',
    category: 'engineering',
    title: 'Architecture Decision Record',
    blurb: 'ADR template theo MADR format',
    prompt: 'Viết Architecture Decision Record (ADR) cho quyết định: [DECISION]. Format MADR: 1) Status (Proposed/Accepted/Deprecated/Superseded) 2) Context và problem statement (vấn đề gì, forces nào) 3) Considered options (ít nhất 3) với pros/cons 4) Decision outcome (chọn gì, tại sao) 5) Consequences (positive + negative + risks) 6) Confirmation (làm sao biết decision đúng). Length: 400-800 từ. Tone: factual, có data references.',
    framework: 'risen',
    tags: ['ADR', 'architecture'],
  },
  {
    id: 'eng-refactor-plan',
    category: 'engineering',
    title: 'Refactor plan',
    blurb: 'Plan refactor 1 file/class thành các bước nhỏ',
    prompt: 'Viết refactor plan cho: [TARGET_FILE_OR_CLASS]. Cấu trúc: 1) Current state (3-5 bullet về code smell hoặc maintainability issue) 2) Desired state (sau refactor) 3) Approach (high-level, không code cụ thể) 4) Step-by-step migration (5-10 bước nhỏ, mỗi bước verifiable) 5) Risk assessment (mỗi step có risk gì, mitigation) 6) Test strategy (làm sao verify không break) 7) Rollback plan (nếu cần). Tone: practical, không perfectionist. < 1000 từ.',
    framework: 'ape',
    tags: ['refactor', 'planning'],
  },
  {
    id: 'eng-postmortem',
    category: 'engineering',
    title: 'Incident postmortem',
    blurb: 'Postmortem template blameless, không chỉ trích cá nhân',
    prompt: 'Viết incident postmortem (blameless) cho: [INCIDENT_SUMMARY]. Cấu trúc: 1) TL;DR (3 câu) 2) Impact (số user affected, duration, severity) 3) Timeline (UTC timestamps: detected, mitigated, resolved) 4) Root cause analysis (5 Whys hoặc fishbone) 5) What went well (3 điểm) 6) What went poorly (3 điểm) 7) Action items (3-5 items, mỗi item có owner + deadline) 8) Lessons learned (2-3 lessons). Tone: blameless, factual, learning-focused, không chỉ trích cá nhân.',
    framework: 'costar',
    tags: ['incident', 'postmortem'],
  },
  {
    id: 'eng-perf-analysis',
    category: 'engineering',
    title: 'Performance analysis',
    blurb: 'Phân tích flame graph + đề xuất optimization',
    prompt: 'Phân tích performance profile cho: [PERF_DATA]. Cấu trúc: 1) Tóm tắt (top 3 bottlenecks) 2) Phân tích chi tiết từng bottleneck: tên function, % CPU/Time, vì sao nóng, suggested fix 3) Quick wins (< 1 ngày implement) 4) Medium-term improvements (1 tuần) 5) Long-term architectural changes. Tone: data-driven, prioritization rõ ràng dựa trên impact vs effort. < 800 từ. Format: bullet points + table khi cần.',
    tags: ['performance', 'optimization'],
  },
  {
    id: 'eng-sql-explain',
    category: 'engineering',
    title: 'SQL query explain',
    blurb: 'Giải thích query SQL phức tạp + suggest optimization',
    prompt: 'Giải thích query SQL sau đây: [QUERY]. Cấu trúc: 1) Plain-language summary (1-2 câu: query này làm gì) 2) Step-by-step breakdown (mỗi JOIN, WHERE, GROUP BY, ORDER BY có vai trò gì) 3) Execution plan dự đoán (table scan, index scan, nested loop, etc) 4) Performance issues có thể có (N+1, missing index, etc) 5) Suggested optimizations 6) Alternative query (nếu có thể viết lại cleaner). Tone: educational, không giả định expert.',
    tags: ['SQL', 'explanation'],
  },

  // ── Sales (extra) ───────────────────────────────────────
  {
    id: 'sal-cold-call-script',
    category: 'sales',
    title: 'Cold call script',
    blurb: 'Script cold call 60 giây với objection handling',
    prompt: 'Viết cold call script 60 giây cho B2B SaaS sale. Cấu trúc: 1) Pattern interrupt opener (5s, không "Hi, tôi là X từ Y") 2) Permission-based hook (10s: "Bạn có 30s không?") 3) Value prop 1 câu (15s) 4) Pattern interrupt 2 (10s, social proof hoặc insight ngành) 5) 3 câu hỏi discovery (20s) 6) Next step ask (calendar link). Tone: confident, không pushy, peer-to-peer. Kèm 3-4 phản hồi cho objection thường gặp (busy, not interested, not the right person).',
    framework: 'crispe',
    tags: ['sales', 'cold-call'],
  },
  {
    id: 'sal-demo-script',
    category: 'sales',
    title: 'Demo script 30 phút',
    blurb: 'Demo structure cho SaaS B2B với discovery',
    prompt: 'Viết demo script 30 phút cho B2B SaaS. Cấu trúc: 1) Setup & agenda (2 phút) 2) Discovery recap (3 phút: confirm pain points) 3) Demo flow: 4-5 feature showcaser (15 phút), mỗi feature: 1 pain it addresses, 30s walkthrough, 1 question cho prospect 4) Custom use case (5 phút, dùng data họ share) 5) Pricing & next steps (3 phút) 6) Q&A buffer (2 phút). Tone: consultative, focused on their problems, không showboat. Mỗi feature demo: "Đây là cách [pain] được giải" → walkthrough → "Có apply được cho case của bạn không?"',
    framework: 'ape',
    tags: ['sales', 'demo'],
  },
  {
    id: 'sal-proposal-email',
    category: 'sales',
    title: 'Proposal email sau demo',
    blurb: 'Email gửi proposal PDF + terms sau demo',
    prompt: 'Viết proposal email sau demo cho prospect [COMPANY] về [SOLUTION]. Cấu trúc: 1) Subject line (specific, không "Proposal") 2) Opening (1 câu recap value từ demo) 3) What\'s in the proposal (3-4 bullet chính) 4) Pricing (2-3 options nếu có) 5) Timeline (2-3 milestones) 6) Next steps (khi nào follow up, sign by date nếu có urgency) 7) Attachments (proposal PDF, case study). Tone: professional, confident, không pushy. < 350 từ.',
    tags: ['sales', 'proposal'],
  },
  {
    id: 'sal-win-back',
    category: 'sales',
    title: 'Win-back email churn',
    blurb: 'Email sequence 3-step cho customer cancel',
    prompt: 'Viết win-back email sequence 3-step cho customer đã cancel subscription 30 ngày trước. Email 1 (ngày 30): "We miss you" + 1 update chính về sản phẩm (feature mới, improvement). Email 2 (ngày 45): Case study từ customer tương tự đã reactivate + offer 30% off 3 tháng. Email 3 (ngày 60): Final "Should we close your file?" - 1-click reactivate hoặc feedback 1 câu. Tone: warm, không desperate, value-first. Mỗi email < 150 từ.',
    tags: ['sales', 'win-back'],
  },
  {
    id: 'sal-linkedin-outreach',
    category: 'sales',
    title: 'LinkedIn outreach message',
    blurb: 'Connection request + 3 follow-up messages',
    prompt: 'Viết LinkedIn outreach sequence cho prospect [NAME, TITLE] tại [COMPANY]: 1) Connection request (300 ký tự max, không pitch ngay, mention 1 shared context) 2) Follow-up #1 (sau accept, 2 ngày, value-first: 1 insight ngành + 1 case study liên quan, soft ask) 3) Follow-up #2 (sau #1, 5 ngày, social proof, specific ask: 15 min call) 4) Break-up (sau #2, 1 tuần, "no hard feelings" + referral ask). Tone: peer-to-peer, không corporate. < 800 ký tự mỗi tin nhắn.',
    tags: ['sales', 'linkedin'],
  },
  {
    id: 'sal-case-study-pitch',
    category: 'sales',
    title: 'Case study pitch',
    blurb: 'Pitch case study phù hợp với prospect',
    prompt: 'Viết case study pitch (3 đoạn) cho prospect từ [INDUSTRY] dùng để chứng minh [TÊN SẢN PHẨM] phù hợp. Cấu trúc: 1) Hook (1 câu mô tả customer tương tự: company size, industry, situation trước khi dùng) 2) Challenge (2-3 câu về problem họ gặp — nhấn mạnh parallels với prospect) 3) Outcome (2-3 câu về kết quả, có 1-2 specific metrics, có 1 quote từ customer) Tone: factual, không boastful. Length: < 200 từ total. Mục đích: trong email hoặc call deck.',
    tags: ['sales', 'case-study'],
  },

  // ── Support (extra) ─────────────────────────────────────
  {
    id: 'sup-feature-request-triage',
    category: 'support',
    title: 'Feature request triage',
    blurb: 'Triage feature request theo impact vs effort',
    prompt: 'Viết feature request triage cho request: "[FEATURE]". Cấu trúc: 1) Request summary (1 câu) 2) Problem to solve (2-3 câu: user gặp vấn đề gì, bao nhiêu người bị ảnh hưởng) 3) Proposed solution (high-level) 4) Impact assessment (Reach × Impact × Confidence × Effort matrix — 1-10 mỗi dimension) 5) Recommendation (Now/Next/Later/Decline + lý do) 6) Implementation sketch (1-2 đoạn về approach) 7) Open questions. Tone: data-driven, có estimates. < 500 từ.',
    framework: 'risen',
    tags: ['support', 'triage'],
  },
  {
    id: 'sup-kb-article',
    category: 'support',
    title: 'Knowledge base article',
    blurb: 'KB article giải thích 1 feature, dễ search',
    prompt: 'Viết knowledge base article cho "[FEATURE/TOPIC]". Cấu trúc: 1) Title (searchable, dạng "How to [action] in [tool]") 2) TL;DR 1-2 câu 3) When to use (3 use cases) 4) Step-by-step với numbered list 5) Common issues + fixes (3 Q&A) 6) Related articles (3 links). SEO: 1 primary keyword ở title + 1 trong heading đầu + 2-3 trong body. Tone: helpful, clear, không jargon. < 600 từ.',
    framework: 'costar',
    tags: ['docs', 'KB'],
  },
  {
    id: 'sup-escalation',
    category: 'support',
    title: 'Escalation email',
    blurb: 'Email escalate lên engineering khi bug chưa có fix',
    prompt: 'Viết escalation email từ support lên engineering về bug "[BUG]". Cấu trúc: 1) Subject (severity + summary) 2) TL;DR (1 đoạn: bug gì, user impact, current status) 3) Timeline (khi nào phát hiện, escalate lần nào rồi) 4) Customer impact (số tickets, doanh thu ảnh hưởng, churn risk) 5) What we tried (workarounds, attempted fixes) 6) What we need (specific ask: investigate root cause, ship fix, communicate timeline) 7) Owner. Tone: urgent nhưng factual, không drama. < 400 từ.',
    tags: ['support', 'escalation'],
  },
  {
    id: 'sup-refund-response',
    category: 'support',
    title: 'Refund request reply',
    blurb: 'Reply refund request với empathy + policy',
    prompt: 'Viết reply cho refund request từ user [USER_NAME]: "[LÝ DO REFUND]". Decision tree: 1) Trong policy (trong 30 ngày, dùng < 10 lần) → approve + apologize + offer credit 2) Ngoài policy nhưng valid reason (medical, duplicate charge) → escalate lên manager 3) Ngoài policy, no reason → politely decline + offer alternatives (downgrade, pause, training). Tone: empathetic nhưng firm. Cấu trúc: 1) Acknowledge frustration 2) Decision (nếu auto-approve: "Tôi đã refund X vào [method], sẽ thấy trong 5-7 ngày") 3) Next step 4) Offer giúp 5) Sign off. < 200 từ.',
    tags: ['support', 'refund'],
  },

  // ── Research (extra) ────────────────────────────────────
  {
    id: 'res-user-persona',
    category: 'research',
    title: 'User persona',
    blurb: 'Persona 1-trang với empathy map',
    prompt: 'Viết user persona 1-trang cho [SẢN PHẨM]. Cấu trúc: 1) Header (tên fictional, role, avatar placeholder) 2) Demographics (tuổi, location, job, income range) 3) Goals (3 short-term + 1 long-term) 4) Frustrations (3 daily pain points) 5) Behaviors (tools used, where they learn, who influences them) 6) Empathy map (Thinks/Feels/Says/Does ở 1 tình huống cụ thể) 7) Quote (1 câu memorable) 8) Channels (where to reach them) 9) What success looks like. Tone: specific, không generic. < 500 từ.',
    framework: 'risen',
    tags: ['research', 'persona'],
  },
  {
    id: 'res-market-sizing',
    category: 'research',
    title: 'Market sizing (TAM/SAM/SOM)',
    blurb: 'TAM/SAM/SOM analysis với top-down + bottom-up',
    prompt: 'Viết market sizing analysis cho [MARKET] (sản phẩm SaaS cho [AUDIENCE]). Cấu trúc: 1) TAM (Total Addressable Market) — top-down estimate, 2-3 data sources cited 2) SAM (Serviceable Addressable Market) — segment TAM by geography, vertical, company size 3) SOM (Serviceable Obtainable Market) — bottom-up estimate, realistic 3-year share 4) Assumptions (3-5 key numbers + source) 5) Sensitivity (best case / base case / worst case) 6) Comparable (1-2 public companies hoặc analyst estimates để sanity check). Format: table + 200 từ giải thích. Tone: analytical, cung cấp sources.',
    framework: 'costar',
    tags: ['research', 'market-sizing'],
  },
  {
    id: 'res-ab-test-analysis',
    category: 'research',
    title: 'A/B test analysis',
    blurb: 'Phân tích A/B test result với statistical significance',
    prompt: 'Phân tích A/B test result: variant A [METRIC_A]%, variant B [METRIC_B]%, sample size [N_A] vs [N_B]. Cấu trúc: 1) Result summary (1 câu: winner với confidence bao nhiêu) 2) Statistical analysis: p-value, confidence interval, statistical power, effect size 3) Practical significance (có đủ lớn để ship không) 4) Segment analysis (variant B thắng tất cả segments hay chỉ 1-2) 5) Recommendation (ship B / keep A / run longer / kill test) 6) Next steps. Tone: data-driven, có calculations, không overclaim significance. < 400 từ.',
    tags: ['research', 'ab-test'],
  },

  // ── Marketing v2 ──────────────────────────────────────
  {
    id: 'mkt-seo-content-brief',
    category: 'marketing',
    title: 'SEO content brief',
    blurb: 'Brief bài viết SEO cho writer',
    prompt: 'Viết SEO content brief cho bài viết về "[TOPIC]" targeting keyword "[KEYWORD]". Cấu trúc: 1) Search intent analysis (informational/commercial/transactional, người tìm muốn gì) 2) Target keyword + LSI keywords (5-10) 3) Title tag (50-60 chars) + Meta description (155 chars) 4) H2/H3 outline (8-12 H2) 5) Internal links tới 3 bài cũ 6) External links tới 2-3 nguồn uy tín 7) Word count target (1500-2500) 8) Tone + angle. Tone: strategic, data-driven. < 800 từ.',
    framework: 'costar',
    tags: ['SEO', 'content-brief'],
  },
  {
    id: 'mkt-ad-creative-brief',
    category: 'marketing',
    title: 'Ad creative brief',
    blurb: 'Brief cho designer làm creative quảng cáo',
    prompt: 'Viết ad creative brief cho designer về campaign "[CAMPAIGN_NAME]". Cấu trúc: 1) Campaign goal (1 câu) 2) Target audience (demographics + psychographics) 3) Key message (1-2 USP cần truyền tải) 4) Tone & mood (5 keywords mô tả vibe) 5) Visual direction (color palette, imagery style, typography) 6) Format specs (kích thước, safe area) 7) 3 reference ads (link + lý do chọn) 8) DO/DON\'T list. Tone: rõ ràng, có ví dụ. < 600 từ.',
    tags: ['ads', 'creative-brief'],
  },
  {
    id: 'mkt-social-calendar',
    category: 'marketing',
    title: 'Social media calendar 30 ngày',
    blurb: 'Lịch 30 ngày post cho 4 platforms',
    prompt: 'Viết social media content calendar 30 ngày cho "[TÊN BRAND]". 4 platforms: Instagram, LinkedIn, Twitter, TikTok. Mỗi ngày 1 post trên 1 platform (rotate đều). Format: ngày, platform, format (image/carousel/video/text), topic, caption idea, hashtag set. Đa dạng content pillars: educational / inspirational / product / community. Tone: phù hợp với Gen Z + millennials, có trending audio/format cho TikTok. Format: table.',
    tags: ['social-media', 'content-calendar'],
  },
  {
    id: 'mkt-referral-program',
    category: 'marketing',
    title: 'Referral program copy',
    blurb: 'Email + landing page copy cho referral',
    prompt: 'Viết copy cho referral program "[TÊN PROGRAM]". Bao gồm: 1) Program overview (1 đoạn: cơ chế, reward structure) 2) Email cho người giới thiệu (existing customer) 3) Email cho người được giới thiệu (new user) 4) Landing page hero copy 5) In-app share prompt (2-3 variants) 6) Terms & conditions summary. Tone: enthusiastic, value-focused, có specific reward numbers. Mỗi piece < 200 từ.',
    tags: ['referral', 'growth'],
  },
  {
    id: 'mkt-abandoned-cart',
    category: 'marketing',
    title: 'Abandoned cart email series',
    blurb: '3 email sequence cho giỏ hàng bỏ rơi',
    prompt: 'Viết abandoned cart email sequence 3-email cho "[TÊN SẢN PHẨM]". Email 1 (1 giờ sau abandon): Reminder nhẹ nhàng + ảnh sản phẩm. Email 2 (24 giờ): Social proof + urgency (stock thấp hoặc deal sắp hết). Email 3 (72 giờ): Discount nhẹ (10-15%) hoặc free shipping + 1 testimonial. Mỗi email < 150 từ, có 1 CTA rõ ràng. Tone: helpful không desperate, có timing & frequency hint.',
    framework: 'crispe',
    tags: ['email', 'e-commerce'],
  },
  {
    id: 'mkt-sms-campaign',
    category: 'marketing',
    title: 'SMS marketing campaign',
    blurb: '3 SMS variants cho promotion',
    prompt: 'Viết 3 SMS marketing variants cho promotion "[PROMOTION]". Mỗi SMS < 160 ký tự (1 segment) hoặc < 320 ký tự (2 segments). Variant A: Direct offer (giảm giá + CTA link). Variant B: Curiosity-driven (hint về deal chưa reveal). Variant C: Urgency (countdown). Tone: ngắn gọn, conversational, có emoji, link rút gọn (bit.ly). Tuân thủ TCPA: có opt-out keyword (STOP, UNSUB) khi cần.',
    tags: ['SMS', 'campaign'],
  },
  {
    id: 'mkt-podcast-pitch',
    category: 'marketing',
    title: 'Podcast guest pitch email',
    blurb: 'Email pitch để được mời làm guest podcast',
    prompt: 'Viết podcast guest pitch email cho host của podcast "[PODCAST_NAME]" về [TOPIC]. Cấu trúc: 1) Hook (1 câu: lý do host nên quan tâm) 2) Credibility (2-3 bullet: kinh nghiệm, publications, achievements) 3) Topic pitches (3 gợi ý episodes, mỗi cái 1 câu + 1 takeaway cho audience) 4) Past guesting experience (1-2 bullet) 5) Audience fit (1 câu: lý do audience của họ sẽ thích) 6) Logistics (1-2 bullet: remote OK, promote channels) 7) CTA (1 câu). < 250 từ. Tone: peer-to-peer, không fanboy.',
    tags: ['podcast', 'PR'],
  },
  {
    id: 'mkt-press-release',
    category: 'marketing',
    title: 'Press release',
    blurb: 'Press release cho sản phẩm/sự kiện mới',
    prompt: 'Viết press release 500 từ cho "[ANNOUNCEMENT]" từ "[TÊN CÔNG TY]". Cấu trúc chuẩn PR: 1) HEADLINE (tóm tắt, 1 dòng) 2) Dateline (CITY, DATE) 3) Lead paragraph (5W+H: who, what, when, where, why) 4) Body paragraph 2-3 (chi tiết về announcement) 5) Quote từ CEO/founder (1-2 câu) 6) Customer/partner quote (1-2 câu) 7) About company boilerplate (3 câu) 8) Media contact. Tone: formal, factual, không superlative. Include 3-spaces-after-period formatting.',
    framework: 'ape',
    tags: ['PR', 'announcement'],
  },

  // ── Content v2 ────────────────────────────────────────
  {
    id: 'cnt-twitter-thread-v2',
    category: 'content',
    title: 'Twitter thread contrarian',
    blurb: 'Thread 5-tweet với góc contrarian',
    prompt: 'Viết Twitter thread 5 tweet với góc nhìn contrarian về "[TOPIC]". Tweet 1: contrarian hook (đi ngược lại mainstream belief) 2: data/chứng cứ thách thức consensus 3: case study cụ thể 4: implications cho người đọc 5: CTA + soft pitch. Mỗi tweet < 270 ký tự. Tone: confident nhưng không condescending, có số liệu cụ thể. Thread phải đứng được một mình (mỗi tweet có value riêng).',
    tags: ['twitter', 'contrarian'],
  },
  {
    id: 'cnt-linkedin-carousel',
    category: 'content',
    title: 'LinkedIn carousel script',
    blurb: '10-slide carousel script cho LinkedIn',
    prompt: 'Viết LinkedIn carousel script 10 slides về "[TOPIC]". Mỗi slide: 1) Headline ngắn (3-7 từ) 2) Body 1-2 câu 3) 1 visual cue suggestion. Slide 1 phải hook cực mạnh. Slide 10 có CTA. Tone: actionable, professional nhưng accessible. Đảm bảo mỗi slide đọc độc lập (người xem không cần slide trước để hiểu slide sau). < 1500 từ tổng. Format: numbered list với heading + body + visual mỗi slide.',
    framework: 'costar',
    tags: ['linkedin', 'carousel'],
  },
  {
    id: 'cnt-youtube-description',
    category: 'content',
    title: 'YouTube description tối ưu SEO',
    blurb: 'Description 5000 chars với timestamps + links',
    prompt: 'Viết YouTube video description tối ưu SEO cho video "[TIÊU ĐỀ]" về [TOPIC]. Cấu trúc: 1) 2-3 câu hook (xuất hiện trước "Show more") 2) Primary keyword trong 150 ký tự đầu 3) Chapters/timestamps (5-8 chapters) 4) Detailed description (mô tả đầy đủ với LSI keywords) 5) Resources mentioned (links, tools) 6) Related videos (3 cross-promote) 7) Social links 8) Affiliate disclosure (nếu có) 9) Hashtags (3-5, mix trending + niche). Tone: SEO + clickbait hook, dài < 5000 chars.',
    tags: ['youtube', 'SEO'],
  },
  {
    id: 'cnt-blog-newsletter-hybrid',
    category: 'content',
    title: 'Blog post thành newsletter',
    blurb: 'Adapt blog 2000 từ thành newsletter 600 từ',
    prompt: 'Biến blog post "[TIÊU ĐỀ]" 2000 từ thành newsletter 600 từ. Cấu trúc: 1) Subject line (50-70 chars, có hook) 2) Preview text (40-90 chars) 3) Intro 1-2 câu (móc vào blog) 4) TL;DR 3 bullet 5) 3-4 key insights từ blog (paraphrase, không copy nguyên) 6) "Read full post" CTA 7) P.S. (1 câu, cross-promote hoặc tease post tới). Tone: conversational, "cùng uống cà phê nói chuyện", không formal như blog. < 600 từ.',
    tags: ['newsletter', 'repurpose'],
  },
  {
    id: 'cnt-ebook-chapter',
    category: 'content',
    title: 'Ebook chapter outline',
    blurb: 'Outline 1 chapter ebook 15-20 trang',
    prompt: 'Viết outline cho 1 chapter ebook về "[CHAPTER_TOPIC]" trong ebook về [BOOK_TOPIC]. Cấu trúc: 1) Chapter title (SEO-friendly) 2) Subtitle (1 câu) 3) Opening hook (câu đầu tiên - 1 đoạn) 4) Learning objectives (3-5 bullet, sau khi đọc xong họ làm được gì) 5) 3-4 main sections, mỗi section: heading + 2-3 sub-points + 1 example + 1 exercise 6) Key takeaways (3 bullet) 7) Transition to next chapter. Tone: practical, không fluff. Mỗi section outline 3-4 trang khi viết đầy đủ. < 1000 từ tổng outline.',
    framework: 'costar',
    tags: ['ebook', 'long-form'],
  },
  {
    id: 'cnt-reddit-answer',
    category: 'content',
    title: 'Reddit answer authority-builder',
    blurb: 'Reply trên Reddit xây dựng uy tín',
    prompt: 'Viết Reddit reply cho post trong subreddit [SUBREDDIT] về "[TOPIC]". Cấu trúc: 1) Opening: acknowledge OP\'s experience ngắn gọn 2) Personal anecdote (1-2 câu: trải nghiệm cá nhân liên quan) 3) Actionable advice (3-5 bullet, cụ thể) 4) Caveat (1 câu: cái này có thể không work cho mọi case) 5) Soft resource mention (link hoặc book nếu relevant, không salesy). Tone: conversational, peer-to-peer, không corporate. Tránh self-promotion rõ ràng. 200-400 từ. Phù hợp subreddit: r/entrepreneur, r/sales, r/SEO, r/sysadmin, v.v.',
    tags: ['reddit', 'authority'],
  },
  {
    id: 'cnt-quora-answer',
    category: 'content',
    title: 'Quora answer',
    blurb: 'Answer dài 800 từ trên Quora để build authority',
    prompt: 'Viết Quora answer cho câu hỏi "[QUESTION]". Cấu trúc: 1) Opening (1 đoạn ngắn: trả lời trực tiếp câu hỏi) 2) Personal credibility (1 câu: tại sao mình biết) 3) Main body: 3-5 sections với heading 4) 1 specific example hoặc case study 5) Counter-arguments addressed (1-2 câu: những trường hợp ngoại lệ) 6) Conclusion + actionable takeaway 7) Sources (nếu có). Tone: authoritative nhưng accessible, không lecturing. 600-800 từ. SEO: chèn 1-2 lần primary keyword tự nhiên.',
    tags: ['quora', 'authority'],
  },
  {
    id: 'cnt-medium-draft',
    category: 'content',
    title: 'Medium draft 1500 từ',
    blurb: 'Article Medium tối ưu reach + claps',
    prompt: 'Viết Medium article 1500 từ về "[TOPIC]". Cấu trúc: 1) Catchy title (8-12 từ, có curiosity) 2) Subtitle (giải thích value, 1 câu) 3) Hero image suggestion 4) Hook paragraph (3 câu, gây tò mò) 5) Subheadings (5-7 H2, 200-300 từ mỗi cái) 6) 1 personal story (mid-article, 1-2 đoạn) 7) 1 actionable framework/list 8) Conclusion + 1 thought-provoking question. Tone: conversational, first-person, dùng contractions, có white space giữa paragraphs. < 1500 từ. Include 1-2 inline images suggestions.',
    framework: 'crispe',
    tags: ['medium', 'long-form'],
  },

  // ── Engineering v2 ──────────────────────────────────────
  {
    id: 'eng-ts-migration-plan',
    category: 'engineering',
    title: 'TypeScript migration plan',
    blurb: 'Plan migrate JS codebase sang TS từng bước',
    prompt: 'Viết plan migrate codebase từ JavaScript sang TypeScript. Cấu trúc: 1) Current state (kích thước, độ phức tạp) 2) Target state (full TS, strict mode, no any) 3) Strategy (incremental: rename .js to .ts file-by-file với JSDoc-check, hoặc allowJs + checkJs 4) Phases (5-7 phases, mỗi phase 1-2 tuần, ví dụ: Phase 1: setup tsconfig + tooling, Phase 2: shared types, Phase 3: utilities, Phase 4: services, Phase 5: routes, Phase 6: components, Phase 7: enforce strict) 5) Risk assessment (mỗi phase) 6) Tooling (tsc, eslint TS plugin, type coverage tool) 7) Success metrics (% typed, no any). < 1000 từ.',
    framework: 'ape',
    tags: ['typescript', 'migration'],
  },
  {
    id: 'eng-graphql-schema',
    category: 'engineering',
    title: 'GraphQL schema design',
    blurb: 'Thiết kế GraphQL schema cho 1 feature',
    prompt: 'Thiết kế GraphQL schema (SDL) cho feature "[FEATURE]". Bao gồm: 1) Types (input, output, enums) với docstring 2) Queries + mutations + subscriptions 3) Field-level descriptions 4) Error handling (union types cho partial failures) 5) Pagination (cursor-based) 6) Input validation 7) Deprecation strategy (directive @deprecated) 8) Versioning approach. Tone: API-first design, focused on consumer ergonomics. 200-400 lines SDL. Include 2-3 example queries showing real use cases.',
    tags: ['GraphQL', 'API-design'],
  },
  {
    id: 'eng-error-message-audit',
    category: 'engineering',
    title: 'Error message audit',
    blurb: 'Audit + rewrite error messages user-friendly',
    prompt: 'Audit và rewrite tất cả error messages trong codebase. Cho mỗi error class: 1) Old message (developer-speak) 2) New message (user-friendly) 3) Suggested action user can take 4) Error code (machine-readable, kebab-case) 5) Documentation link nếu cần. Format: table. Rules: 1) No "Error:" prefix (redundant) 2) No internal terms (exception class names, stack traces) 3) Avoid "Sorry" (patronizing) 4) Lead with the problem, not the solution 5) Use plain language, no jargon. < 1500 từ tổng.',
    tags: ['UX', 'error-handling'],
  },
  {
    id: 'eng-log-format',
    category: 'engineering',
    title: 'Log format design',
    blurb: 'Structured logging schema cho production',
    prompt: 'Thiết kế structured log format cho production. Cấu trúc: 1) Common fields (timestamp ISO8601, level, service, env, version, request_id, user_id) 2) Per-log-type schemas (request, error, audit, metric, event) 3) Format: JSON Lines với examples 4) Level semantics (DEBUG/INFO/WARN/ERROR) 5) Sampling strategy (info 100%, warn 100%, error 100%, debug 1%) 6) PII handling (redaction rules) 7) Retention policy 8) Searchable fields (indexed). Tone: operational, ưu tiên debuggability. < 800 từ + JSON examples.',
    tags: ['logging', 'observability'],
  },
  {
    id: 'eng-cicd-pipeline',
    category: 'engineering',
    title: 'CI/CD pipeline doc',
    blurb: 'Document CI/CD pipeline stages + secrets',
    prompt: 'Viết CI/CD pipeline document cho repo "[REPO]". Cấu trúc: 1) Overview diagram (text-based) 2) Stages: lint → typecheck → unit test → integration test → build → e2e test → preview deploy → staging → production 3) Per-stage: tool, command, timeout, cache, fail conditions 4) Secrets management (where stored, how injected, rotation policy) 5) Branch strategy (trunk-based vs gitflow) 6) Preview deployments (Vercel preview, Netlify, etc) 7) Production deploy (manual gate, auto, rollback) 8) Monitoring + alerting 9) On-call runbook 10) Common failure modes + fixes. Tone: operational, có examples. < 1500 từ.',
    tags: ['CI/CD', 'devops'],
  },
  {
    id: 'eng-security-checklist',
    category: 'engineering',
    title: 'Security review checklist',
    blurb: 'Checklist security cho 1 feature trước khi ship',
    prompt: 'Viết security review checklist cho feature "[FEATURE]" trước khi ship. Cấu trúc: 1) Authentication (auth required, MFA, session timeout) 2) Authorization (RBAC, principle of least privilege, scope checks) 3) Input validation (SQL injection, XSS, CSRF) 4) Output encoding 5) Data protection (encryption at rest/in transit, PII handling, log redaction) 6) Rate limiting 7) Audit logging 8) Dependency check (Snyk/npm audit) 9) Secret management (no secrets in code) 10) OWASP Top 10 coverage. Tone: paranoid, có specific test cases. Format: checklist. < 800 từ.',
    tags: ['security', 'review'],
  },
  {
    id: 'eng-dependency-audit',
    category: 'engineering',
    title: 'Dependency audit',
    blurb: 'Audit npm dependencies cho vulnerabilities + license',
    prompt: 'Viết dependency audit cho repo (assume 200 npm packages). Cấu trúc: 1) Vulnerability scan summary (critical/high/medium/low counts) 2) Top 10 highest-risk dependencies (CVSS score, fixed version) 3) License compliance (check GPL/AGPL contamination in MIT/BSD project) 4) Unmaintained packages (last publish > 2 năm) 5) Bloat (packages có thể replace bằng native API) 6) Recommended actions (priority order) 7) Tooling (npm audit, snyk, dependabot) 8) Cadence (weekly auto-scan). Tone: actionable, prioritize security. < 1000 từ. Format: table + recommendations.',
    tags: ['dependencies', 'security'],
  },
  {
    id: 'eng-coverage-report',
    category: 'engineering',
    title: 'Code coverage report',
    blurb: 'Phân tích + tăng test coverage report',
    prompt: 'Viết code coverage report cho repo. Cấu trúc: 1) Current state (overall %, per-file breakdown) 2) Critical paths with low coverage (auth, payments, data layer - red flag) 3) Uncovered lines analysis (why aren\'t they tested? trivial getters? complex branches?) 4) Target: 80% overall, 95% for critical paths 5) Strategy: prioritize critical paths first, then utility, then happy path UI 6) Tests to add (concrete examples: edge case X, error path Y) 7) Anti-patterns to avoid (testing implementation details, low-value coverage) 8) Cadence (track weekly). Tone: data-driven, prioritized. < 800 từ.',
    tags: ['testing', 'coverage'],
  },

  // ── Sales v2 ──────────────────────────────────────────
  {
    id: 'sal-cold-email-sequence',
    category: 'sales',
    title: 'Cold email 4-step',
    blurb: 'Email sequence 4 bước cho outbound',
    prompt: 'Viết cold email sequence 4 bước cho prospect [INDUSTRY]. Bước 1 (ngày 0): Pattern interrupt + value (1-2 câu, không "Hi I am X"). Bước 2 (ngày 3): Social proof (1 case study ngắn). Bước 3 (ngày 7): Insight ngành (1 đoạn vấn đề họ gặp + 1 câu hỏi mở). Bước 4 (ngày 14): Break-up ("still relevant?" + 1 CTA reply). Mỗi email < 80 từ, có 1 CTA rõ ràng. Tone: peer-to-peer, value-first, không pushy.',
    framework: 'crispe',
    tags: ['sales', 'cold-email'],
  },
  {
    id: 'sal-demo-followup',
    category: 'sales',
    title: 'Demo follow-up 2-day',
    blurb: '2 email trong 48h sau demo',
    prompt: 'Viết 2 email follow-up trong 48 giờ sau demo với prospect [PROSPECT]. Email 1 (4 giờ sau demo): Recap 2-3 điểm chính, attach custom ROI calculator. Email 2 (48 giờ): Reply to common objections (top 3), case study tương tự, 1 video 2-phút custom. Mỗi email < 150 từ. Tone: helpful consultant, không salesy. CTA: book technical deep-dive session.',
    tags: ['sales', 'demo-followup'],
  },
  {
    id: 'sal-roi-calculator',
    category: 'sales',
    title: 'ROI calculator prompt',
    blurb: 'Template tính ROI cho prospect',
    prompt: 'Viết ROI calculator cho "[TÊN SẢN PHẨM]" cho industry [INDUSTRY]. Cấu trúc: 1) Input (current cost of status quo, time wasted, error rate) 2) Output (annual savings, time saved, productivity gain) 3) Formula (transparent, không magic numbers) 4) Worked example (realistic company, mid-size, 100 employees) 5) Assumptions documented 6) Sensitivity table (best/base/worst case) 7) Comparison vs alternatives. Format: simple table, easy to copy into spreadsheet. Tone: conservative estimates, no exaggeration. < 600 từ.',
    tags: ['sales', 'ROI'],
  },
  {
    id: 'sal-contract-redline',
    category: 'sales',
    title: 'Contract red-line',
    blurb: 'Suggest red-lines cho SaaS contract',
    prompt: 'Viết red-line suggestions cho SaaS contract với enterprise prospect. Các điều khoản thường bị khách ép: 1) Payment terms (Net 30 → Net 60) 2) Auto-renewal (opt-out vs opt-in) 3) SLA (uptime guarantee, credit structure) 4) Data ownership (who owns customer data on termination) 5) Liability cap (12 months fees vs unlimited) 6) Termination for convenience (notice period) 7) Audit rights (right to audit security) 8) Cross-border data transfer. Cho mỗi điều khoản: vendor standard position + acceptable compromise + walk-away point. Tone: pragmatic, không litigious. < 1200 từ.',
    tags: ['sales', 'legal'],
  },
  {
    id: 'sal-expansion-revenue',
    category: 'sales',
    title: 'Expansion revenue playbook',
    blurb: 'Tăng doanh thu từ customer hiện tại',
    prompt: 'Viết expansion revenue playbook cho [SẢN PHẨM]. 5 motion: 1) Seat expansion (user → team → org) 2) Tier upgrade (Pro → Team) 3) Volume-based pricing (overage) 4) Add-on features (premium module) 5) Multi-product (cross-sell). Mỗi motion: trigger event, signal to look for, conversation starter, expected uplift, time-to-close. Format: table. Tone: practical, not pushy. < 1000 từ.',
    tags: ['sales', 'expansion'],
  },
  {
    id: 'sal-churn-prediction',
    category: 'sales',
    title: 'Churn risk prediction',
    blurb: 'Identify + respond to churn signals',
    prompt: 'Viết churn risk playbook. Phần 1: Top 10 leading indicators of churn (login drop, support ticket sentiment, NPS detractor, key user leaves, missed renewal meeting, payment failure, feature usage drop > 50%, contract review clause, competitor engagement, silence 30+ days). Phần 2: Risk scoring matrix (low/med/high với score ranges). Phần 3: Response play for each tier (save plan: training, exec sponsor call, pricing review; accept-and-document: graceful exit). Tone: data-driven, not paranoid. < 1000 từ.',
    tags: ['sales', 'churn'],
  },
  {
    id: 'sal-playbook',
    category: 'sales',
    title: 'Sales playbook one-pager',
    blurb: '1-page sales playbook for entire funnel',
    prompt: 'Viết 1-page sales playbook cho [SẢN PHẨM]. Format: timeline from awareness → close. Stages: 1) Lead (source, qualification criteria) 2) MQL (marketing qualified - explicit signal) 3) SQL (sales qualified - BANT verified) 4) Demo (script) 5) POC/Trial (success criteria, duration) 6) Proposal (template) 7) Close (contract signing) 8) Onboarding handoff. Mỗi stage: owner, time-in-stage, exit criteria, common failure modes. Tone: operational, có specific numbers. < 800 từ. Format: timeline diagram (text-based) + table.',
    tags: ['sales', 'playbook'],
  },
  {
    id: 'sal-account-handoff',
    category: 'sales',
    title: 'Account handoff doc',
    blurb: 'Handoff doc từ sales → success',
    prompt: 'Viết account handoff doc template từ sales → customer success team. Sections: 1) Customer info (company, contacts, deal size, contract terms) 2) Sales process notes (objections raised, how addressed, what sealed the deal) 3) Stakeholder map (champion, decision maker, end users, blockers) 4) Use case (intended use, success criteria) 5) Onboarding plan (kickoff call date, milestones) 6) Risks (anything that could derail adoption) 7) Upsell opportunities. Tone: complete handoff, không leave CS guessing. < 600 từ.',
    tags: ['sales', 'onboarding'],
  },

  // ── Research v2 ────────────────────────────────────────
  {
    id: 'res-market-trends',
    category: 'research',
    title: 'Market trends 2026',
    blurb: '5 xu hướng ngành với data',
    prompt: 'Viết market trends report cho industry [INDUSTRY] năm 2026. Phân tích 5 xu hướng chính. Mỗi xu hướng: 1) Tên + 1-2 câu mô tả 2) Data chứng minh (1-2 stats với source) 3) Impact cho [AUDIENCE] 4) Recommended action 5) Risk nếu ignore. Tone: data-driven, không hype, có contrarian view. < 1500 từ. Include 1 chart suggestion ở cuối báo cáo.',
    framework: 'costar',
    tags: ['research', 'trends'],
  },
  {
    id: 'res-competitor-matrix',
    category: 'research',
    title: 'Competitor feature matrix',
    blurb: 'Ma trận tính năng vs 4 đối thủ',
    prompt: 'Xây feature matrix so sánh "[SẢN PHẨM CỦA MÌNH]" với 4 đối thủ chính. Format: bảng 2D. Rows: 25-30 tính năng (chia nhóm: Core / Advanced / Enterprise). Columns: mỗi đối thủ. Cells: ✓ (có) / △ (partial) / — (không). Sau bảng: 1) White space analysis (top 5 features không đối thủ nào có) 2) Parity features (có ở 3+ đối thủ - không phải competitive advantage) 3) Differentiation features (chỉ mình có) 4) Recommendations. Tone: factual, không subjective. < 1200 từ + table.',
    framework: 'ape',
    tags: ['research', 'competitive'],
  },
  {
    id: 'res-user-story',
    category: 'research',
    title: 'User story with acceptance criteria',
    blurb: 'User story chuẩn INVEST với criteria',
    prompt: 'Viết user story cho feature "[FEATURE]". Format: 1) Title (1 dòng) 2) As a [persona] 3) I want [action] 4) So that [benefit]. 5) Acceptance criteria (5-7 Gherkin-format scenarios: Given/When/Then). 6) Out of scope (3-5 items). 7) Open questions (2-3). Tone: chuẩn INVEST (Independent, Negotiable, Valuable, Estimable, Small, Testable). < 600 từ. Ví dụ: "Given a user with 10 saved prompts, When they click \'export\', Then a JSON file is downloaded with all prompts and metadata".',
    framework: 'risen',
    tags: ['user-story', 'agile'],
  },
  {
    id: 'res-jtbd',
    category: 'research',
    title: 'Jobs-to-be-done analysis',
    blurb: 'JTBD framework cho 1 product',
    prompt: 'Viết Jobs-to-be-done analysis cho [SẢN PHẨM]. Cấu trúc: 1) Main job (1 câu: "When I [situation], I want to [motivation], so I can [expected outcome]") 2) Sub-jobs (5-7 jobs phụ) 3) Functional jobs (what they\'re trying to accomplish) 4) Emotional jobs (how they want to feel) 5) Social jobs (how they want to be perceived) 6) Triggering events (what makes them seek a solution) 7) Forces: push (current pain), pull (new solution appeal), habit (status quo), anxiety (change risk) 8) Personas grouped by job (3-4 job-personas). Tone: insight-driven, not feature-driven. < 1500 từ.',
    framework: 'costar',
    tags: ['research', 'JTBD'],
  },
  {
    id: 'res-usability-test',
    category: 'research',
    title: 'Usability test plan',
    blurb: 'Plan usability test 5 user × 5 task',
    prompt: 'Viết usability test plan cho feature "[FEATURE]". Cấu trúc: 1) Research goals (3 câu hỏi cần trả lời) 2) Hypotheses (1-2 dự đoán có thể bác bỏ) 3) Participant criteria (5 personas, screener questions) 4) Test format (moderated/unmoderated, remote/in-person) 5) Tasks (5-7 tasks, mỗi task có success criteria) 6) Metrics (success rate, time-on-task, error rate, satisfaction SUS) 7) Procedure (60-min script: intro 5min + tasks 40min + debrief 15min) 8) Analysis plan. Tone: practical, no jargon. < 1200 từ.',
    framework: 'risen',
    tags: ['research', 'usability'],
  },
  {
    id: 'res-data-analysis',
    category: 'research',
    title: 'Data analysis report',
    blurb: 'Phân tích dataset + insights + recommendations',
    prompt: 'Phân tích dataset có sẵn ([DATA]). Cấu trúc: 1) Summary (1 đoạn: dataset có gì, tóm tắt findings) 2) Methodology (tools, statistical methods used) 3) Top 5 findings (mỗi cái 1 đoạn: data shows X, we believe Y because Z) 4) Visualizations suggested (4-5 chart types + what they show) 5) Anomalies (outliers, missing data, data quality issues) 6) Limitations (what the data can\'t tell us) 7) Recommendations (3-5 actionable next steps) 8) Open questions. Tone: data-driven, not anecdotal. < 1500 từ. Format: section headers + bullet points + chart suggestions.',
    framework: 'costar',
    tags: ['research', 'data'],
  },
  {
    id: 'res-survey-analysis',
    category: 'research',
    title: 'Survey response analysis',
    blurb: 'Phân tích 100+ survey responses',
    prompt: 'Phân tích survey có [N] responses. Cấu trúc: 1) Response rate + demographics 2) Quantitative findings (top 3 highest-rated + top 3 lowest-rated questions với % breakdown) 3) Cross-tabulation (1-2 interesting correlations: ví dụ "users who X are 2x more likely to Y") 4) Open-ended themes (top 5 themes từ free-text với representative quotes) 5) Verbatim highlights (3-5 powerful quotes) 6) Actionable insights (3-5 specific things to change) 7) Limitations (sample bias, etc). Tone: balanced, không cherry-pick. < 1500 từ. Format: sections + tables + bullet quotes.',
    tags: ['research', 'survey'],
  },
  {
    id: 'res-persona-interview',
    category: 'research',
    title: 'Persona interview guide',
    blurb: 'Interview guide 45 phút validate persona',
    prompt: 'Viết persona validation interview guide 45 phút để test 1 persona hypothesis "[PERSONA HYPOTHESIS]". Cấu trúc: 1) Intro + consent (3 min) 2) Warm-up (2 min) 3) Background questions (5 min: role, day-in-the-life) 4) Validate persona hypothesis (15 min: 5-7 questions specifically testing each persona attribute) 5) Behavior questions (10 min: how they actually solve the problem today) 6) Pain + gain questions (8 min) 7) Wrap-up (2 min). Tone: non-leading, exploratory. Mỗi câu hỏi có follow-up probe. < 1200 từ.',
    framework: 'risen',
    tags: ['research', 'persona'],
  },
  {
    id: 'res-feature-adoption',
    category: 'research',
    title: 'Feature adoption analysis',
    blurb: 'Đo lường + improve feature adoption rate',
    prompt: 'Phân tích feature adoption cho feature "[FEATURE]" ra mắt 30 ngày trước. Cấu trúc: 1) Adoption funnel (impression → click → try → retain) với % mỗi step 2) Segments: power users vs casual vs dormant (top 3 đặc điểm mỗi segment) 3) Time-to-value (median time from first click to "aha moment") 4) Friction points (top 3 drop-off points + hypothesis tại sao) 5) Comparison: adopters vs non-adopters (differ ở đâu) 6) Recommendations (3 thứ nên làm tiếp theo). Tone: data-driven, actionable. < 1200 từ. Include funnel chart suggestion.',
    tags: ['research', 'analytics'],
  },

  // ── Support v2 ────────────────────────────────────────
  {
    id: 'sup-sla-definition',
    category: 'support',
    title: 'SLA definition',
    blurb: 'Định nghĩa SLA cho SaaS tier',
    prompt: 'Định nghĩa SLA cho [TÊN SẢN PHẨM] SaaS. Cấu trúc: 1) Uptime guarantee (99.9% monthly = 43min downtime allowed) 2) Response time targets per severity (P0/P1/P2/P3 - 1h/4h/24h/72h) 3) Resolution time targets 4) Scheduled maintenance window (advance notice) 5) Credits (refund structure khi miss SLA: 5%/10%/25% for P0/P1/P2 violations) 6) Exclusions (planned downtime, force majeure, customer-side issues) 7) Measurement methodology (external status page, synthetic monitoring) 8) Reporting (monthly SLA report). Tone: contractual but fair. < 1000 từ.',
    tags: ['SLA', 'contracts'],
  },
  {
    id: 'sup-status-page-postmortem',
    category: 'support',
    title: 'Status page postmortem',
    blurb: 'Public incident report cho status page',
    prompt: 'Viết public incident postmortem cho status page sau sự cố "[INCIDENT_SUMMARY]". Cấu trúc: 1) TL;DR (1 đoạn: incident, impact, resolved) 2) Impact (số user affected, duration, services impacted) 3) Timeline (UTC: detected, investigating, identified, mitigating, resolved) 4) Root cause (technical explanation dành cho user) 5) Resolution (what we did) 6) Prevention (3-4 thứ sẽ làm để tránh lặp lại) 7) Action items with owners + deadlines. Tone: transparent, không blame-shifting, technical detail vừa đủ để tech lead đọc nhưng vẫn accessible. < 800 từ. Format: sections + timeline table.',
    tags: ['support', 'incident'],
  },
  {
    id: 'sup-customer-health',
    category: 'support',
    title: 'Customer health score',
    blurb: 'Định nghĩa health score 0-100',
    prompt: 'Định nghĩa customer health score (0-100) cho [SẢN PHẨM] SaaS. Cấu trúc: 1) Score components (5-7 signals, mỗi cái weight: %): product usage (login frequency, feature breadth), engagement (support ticket sentiment, NPS), financial (paying on time, expansion), relationship (champion engagement, exec sponsor) 2) Score formula (weighted sum → 0-100) 3) Buckets: healthy (>80), neutral (50-80), at-risk (<50) 4) Signals trong mỗi bucket (data signatures) 5) Action: at-risk triggers customer success call within 48h 6) Reporting dashboard: per-account + cohort view. Tone: data-driven, not surveillance-feeling. < 1000 từ. Format: sections + table.',
    tags: ['support', 'CS'],
  },
  {
    id: 'sup-ticket-triage',
    category: 'support',
    title: 'Ticket triage process',
    blurb: 'Process triage ticket trong 2 giờ',
    prompt: 'Viết ticket triage process cho support team. Cấu trúc: 1) Initial response SLA (P0: 1h, P1: 4h, P2: 24h) 2) Triage questions (5 câu hỏi first-touch: reproduction? environment? impact? workaround tried? business impact) 3) Severity rubric (P0 = production down, P1 = major feature broken, P2 = minor issue, P3 = cosmetic) 4) Routing rules (billing → finance, bug → eng, feature request → product, how-to → docs) 5) Escalation triggers (re-open 3+ times, customer churn risk, SLA breach) 6) Documentation template 7) KPIs (median first response, time-to-resolve by severity, escalation rate). Tone: operational, clear. < 800 từ.',
    tags: ['support', 'triage'],
  },
  {
    id: 'sup-voice-of-customer',
    category: 'support',
    title: 'Voice of customer report',
    blurb: 'Quarterly report từ support tickets',
    prompt: 'Viết Voice of Customer quarterly report template. Cấu trúc: 1) Executive summary (top 3 themes, top 3 pain points) 2) Volume by category (top 10 ticket topics) 3) Sentiment trend (NPS, CSAT over 90 ngày) 4) Top feature requests (with frequency + business impact) 5) Top complaints (root cause if known) 6) Competitive mentions (khi nào + tần suất) 7) Quotes (5-7 verbatim, anonymized) 8) Recommendations for product/engineering/marketing. Tone: customer voice, not internal jargon. < 1500 từ. Format: sections + tables + verbatim callouts.',
    tags: ['support', 'CS'],
  },
  {
    id: 'sup-nps-followup',
    category: 'support',
    title: 'NPS follow-up email',
    blurb: 'Email follow-up cho NPS detractor',
    prompt: 'Viết NPS follow-up email cho 3 segments: Promoters (score 9-10), Passives (7-8), Detractors (0-6). Mỗi segment: 1) Subject line 2) Opening (acknowledge score) 3) For Promoters: thank + referral ask + case study share 4) For Passives: gentle feedback ask + feature highlight 5) For Detractors: empathy + personal reply from CSM + free month or training. Tone: personalized (not bulk), authentic. Mỗi email < 200 từ. Include 1 specific question per segment.',
    tags: ['support', 'NPS'],
  },
  {
    id: 'sup-feature-announcement',
    category: 'support',
    title: 'Feature announcement email',
    blurb: 'Email announce feature mới cho customers',
    prompt: 'Viết feature announcement email cho "[TÊN FEATURE]" mới ship. Cấu trúc: 1) Subject line (curiosity-driven, không clickbait) 2) Preview text 3) Opening (1-2 câu: feature này giải quyết pain point gì) 4) 1 visual suggestion (screenshot/GIF placeholder) 5) "How it works" 3 bước 6) "What you can do now" 3-5 bullets 7) Try it CTA 8) "Need help getting started?" link to docs. Tone: enthusiastic nhưng không hype. < 250 từ. Include 1 customer quote nếu có.',
    tags: ['support', 'announcement'],
  },
  {
    id: 'sup-integration-support',
    category: 'support',
    title: 'Integration support reply',
    blurb: 'Reply user bị stuck khi integrate SDK',
    prompt: 'Viết reply cho support ticket từ developer bị stuck khi integrate SDK "[SDK_NAME]". Cấu trúc: 1) Acknowledge frustration (1 câu) 2) Quick question để pinpoint issue (3-5 câu hỏi specific: SDK version, language, error code, sample request/response, last working config) 3) Most likely causes (top 2-3 với brief explanation) 4) Workaround ngay (nếu có) 5) Link to relevant docs 6) Offer 1-on-1 call 7) Timeline for full response. Tone: developer-to-developer, peer, không condescending. < 300 từ. Format: clear sections, có code snippet placeholder.',
    tags: ['support', 'developer'],
  },
  {
    id: 'sup-sla-breach',
    category: 'support',
    title: 'SLA breach response',
    blurb: 'Response khi miss SLA + remediation',
    prompt: 'Viết SLA breach response email cho customer khi miss uptime. Cấu trúc: 1) Direct acknowledgment (we missed the SLA, no excuses) 2) What happened (technical summary, 2-3 câu, honest) 3) Impact on customer (specific to their usage nếu có data) 4) What we did to fix (immediate) 5) What we are doing to prevent (long-term) 6) SLA credit (specific amount, applied automatically) 7) Reply ask: anything else we can do. Tone: accountable, không defensive, professional. < 350 từ. Send within 1h of restoration.',
    tags: ['support', 'SLA'],
  },

  // ── 54 specific templates (3 per sub-category) ─────────────────────
  // All written as concrete prompts with specific placeholders, not
  // generic "email about X" framings.

  // ── Marketing › Email Marketing ─────────────────────────────
  {
    id: 'em-b2b-cold-first-touch',
    category: 'marketing',
    subCategory: 'email-marketing',
    title: 'B2B cold email first touch',
    blurb: 'Email đầu tiên tới CEO/CFO chưa biết sản phẩm, có case study cụ thể',
    prompt: 'Viết cold outreach email đầu tiên (first touch) bằng tiếng Việt cho [TÊN NGƯỜI NHẬN] — [CHỨC DANH] tại [CÔNG TY]. Điều kiện: (1) [CÔNG TY] thuộc ngành [NGÀNH] với [QUY MÔ] nhân viên; (2) chúng tôi bán [SẢN PHẨM] giúp giải [VẤN ĐỀ CỤ THỂ] trong khoảng [thời gian/bao nhiêu %]. Cấu trúc: a) Subject line ≤ 8 từ, không clickbait, đặt cụ thể về pain point; b) Opening 1 câu nêu lý do viết (vd: "tôi thấy bài post LinkedIn của anh về X"), không phải "Hi, I am from Y"; c) Value 2 câu có 1 social proof cụ thể (vd: "ABC Corp giảm 30% chi phí X trong 60 ngày"); d) 1 câu hỏi mở cụ thể về workflow của họ; e) CTA 1 link calendar 15 phút, 2 khung giờ. Tổng ≤ 120 từ. Tone: peer-to-peer, không salesy. Tránh: "I hope this email finds you well", "synergy", "cutting-edge".',
    framework: 'crispe',
    tags: ['cold-outreach', 'B2B', 'email'],
  },
  {
    id: 'em-trial-activation-3',
    category: 'marketing',
    subCategory: 'email-marketing',
    title: 'Trial activation 3-email sequence',
    blurb: 'Sequence 3-email cho user mới đăng ký trial 14 ngày',
    prompt: 'Viết email sequence 3-email cho user vừa đăng ký trial 14 ngày sản phẩm [TÊN SẢN PHẨM]. Audience: [PERSONA] (vd: marketing manager, dev lead). Mỗi email ≤ 150 từ, có 1 CTA duy nhất, không quá 1 link. Email 1 (gửi ngay sau signup): Welcome + 1 quick win trong 5 phút đầu (vd: "import 10 contacts, generate 3 prompts"). Email 2 (ngày 3): Surface 1 use case nâng cao họ chưa thử, với 2-min walkthrough (3 bước cụ thể). Email 3 (ngày 7, 7 ngày còn lại của trial): 1 social proof cụ thể (công ty nào, metric gì) + soft CTA upgrade. Mỗi email phải có 1 "if you only do one thing this week" cụ thể. Tone: practical, không hype. Tránh "limited time" hoặc "act now" — đã có trial rồi.',
    framework: 'crispe',
    tags: ['lifecycle', 'onboarding', 'email'],
  },
  {
    id: 'em-cart-abandon',
    category: 'marketing',
    subCategory: 'email-marketing',
    title: 'Cart abandonment 3-email series',
    blurb: 'Series 3-email recover cart abandoned trên e-commerce site',
    prompt: 'Viết email series 3-email recover cart abandoned cho site e-commerce bán [LOẠI SẢN PHẨM]. Customer: [TÊN], đã add [SẢN PHẨM] giá [GIÁ] vào cart lúc [GIỜ] ngày [HÔM QUA] nhưng chưa checkout. Email 1 (1 giờ sau abandon): Reminder nhẹ nhàng, dùng tên sản phẩm cụ thể trong subject line, 1 ảnh sản phẩm, 1 CTA "Quay lại giỏ hàng". Không discount. Email 2 (24 giờ): Social proof (1 review quote cụ thể cho đúng sản phẩm đó, không generic), 1 ảnh sản phẩm, CTA giống email 1. Email 3 (48 giờ): Discount 10% (expire 24h) — chỉ email này mới có discount, copy rõ "last chance" + "expire [GIỜ CỤ THỂ]". Mỗi email ≤ 100 từ, có 1 CTA, 1 link. Tone: helpful concierge, không desperate. Tổng subject lines dùng tên sản phẩm cụ thể, không generic "Your cart is waiting".',
    framework: 'crispe',
    tags: ['e-commerce', 'cart', 'email'],
  },

  // ── Marketing › Social Media ─────────────────────────────
  {
    id: 'sm-linkedin-thought-leadership',
    category: 'marketing',
    subCategory: 'social-media',
    title: 'LinkedIn thought-leadership post',
    blurb: 'Bài LinkedIn 1300 ký tự dạng contrarian insight cho B2B',
    prompt: 'Viết bài LinkedIn 1300 ký tự cho [PERSONA] tại [CÔNG TY] về [TOPIC]. Tone: contrarian insight, không motivational. Cấu trúc: 1) Hook 1 dòng contrarian (không "I am excited to share" mà là "Most teams get [TOPIC] wrong because they focus on X instead of Y"); 2) Setup 2-3 câu về belief phổ biến đang sai; 3) Body 3-4 insights có dẫn chứng cụ thể (case study ngắn, số liệu có nguồn); 4) Counter-intuitive conclusion 1 câu; 5) Câu hỏi mở 1 câu để drive comments. Tránh buzzword: "synergy", "leverage", "unlock". Không emoji. Có line break mỗi 1-2 câu. End bằng 1 hành động cụ thể (vd: "What is one thing your team will try this week?").',
    framework: 'risen',
    tags: ['linkedin', 'B2B', 'thought-leadership'],
  },
  {
    id: 'sm-twitter-educational',
    category: 'marketing',
    subCategory: 'social-media',
    title: 'Twitter educational thread',
    blurb: 'Thread 7-tweet dạy 1 khái niệm kỹ thuật',
    prompt: 'Viết Twitter thread 7-tweet dạy 1 khái niệm kỹ thuật về [TOPIC] cho audience [AUDIENCE] (vd: junior dev, PM, designer). Mỗi tweet < 270 ký tự. Tweet 1: hook contrarian (không "Let me explain X" mà là "Most people think X. They are wrong."). Tweet 2-3: từng bước của concept, mỗi bước 1 ví dụ cụ thể. Tweet 4-5: pitfalls thường gặp, mỗi cái 1 dòng, có code snippet nếu phù hợp. Tweet 6: 1 takeaway action-able. Tweet 7: CTA — link tới bài viết đầy đủ + câu hỏi "what is your experience with X?" reply dưới. Tone: confident nhưng không condescending. Mỗi tweet 1 idea rõ ràng. Có thể dùng emoji cho visual rhythm nhưng ≤ 2 per tweet.',
    framework: 'costar',
    tags: ['twitter', 'thread', 'educational'],
  },
  {
    id: 'sm-tiktok-hook',
    category: 'marketing',
    subCategory: 'social-media',
    title: 'TikTok viral hook 30s',
    blurb: 'Script TikTok 30-giây với hook 3-giây đầu viral',
    prompt: 'Viết script TikTok 30-giây về [TOPIC]. Cấu trúc chặt: 0-3s: HOOK — 1 câu + 1 visual tạo pattern interrupt (zoom in/out, text on screen, hoặc bắt đầu giữa câu chuyện). 3-12s: PROBLEM/INSIGHT — 1 insight ngắn, nhanh, dùng "X" placeholder. 12-25s: SOLUTION/DEMO — 3 bước cụ thể hoặc 1 ví dụ. 25-30s: CTA — "follow for part 2" + cliffhanger cho video tiếp theo. Tone: năng lượng, conversational, không corporate. Mỗi 5 giây phải có 1 visual cue (text, gesture, jump cut). Tránh: intro dài, music quá loud, talking head không thay đổi. Có 1 "bí mật" hoặc "sai lầm phổ biến" để giữ viewer đến hết.',
    tags: ['tiktok', 'short-form', 'video'],
  },

  // ── Marketing › Paid Ads ─────────────────────────────────
  {
    id: 'pa-fb-ig-3-variants',
    category: 'marketing',
    subCategory: 'paid-ads',
    title: 'Facebook/IG ad copy 3 variants',
    blurb: '3 phiên bản copy A/B test cho launch sản phẩm mới',
    prompt: 'Viết 3 phiên bản Facebook/Instagram ad copy cho launch sản phẩm [TÊN SẢN PHẨM] — giải quyết [PAIN POINT] cho [AUDIENCE]. Mỗi version có primary text ≤ 125 ký tự, headline ≤ 40 ký tự, description ≤ 30 ký tự, CTA rõ ràng. Version A (problem-solution): mở đầu bằng pain point, đưa ra giải pháp ở dòng 3. Version B (social proof): 1 case study cụ thể với số liệu (vd: "30% conversion rate tăng trong 60 ngày"). Version C (offer): 1 offer cụ thể với deadline (vd: "Miễn phí 14 ngày, không cần thẻ"). Mỗi version phải có 1 hook riêng biệt, không copy nhau. Đa dạng angle để A/B test. Tone: brand voice nhất quán, không corporate. CTA rõ ràng không ambiguous.',
    framework: 'ape',
    tags: ['ads', 'facebook', 'A-B-test'],
  },
  {
    id: 'pa-google-search-rsa',
    category: 'marketing',
    subCategory: 'paid-ads',
    title: 'Google Search RSA copy',
    blurb: 'Responsive Search Ad 15 headlines + 4 descriptions',
    prompt: 'Viết Google Search RSA (Responsive Search Ad) cho keyword [PRIMARY KEYWORD]. Audience: [INTENT] (informational/commercial/transactional). Tạo 15 headlines (≤ 30 ký tự mỗi cái) và 4 descriptions (≤ 90 ký tự). Headlines: 1) keyword chính trong 5 cái đầu, 2) unique selling point cụ thể với số liệu ở 5 cái tiếp, 3) CTA + urgency ở 5 cái còn lại. Descriptions: 1) pain point + solution, 2) social proof cụ thể, 3) feature list cụ thể, 4) CTA + offer. Tránh lặp từ giữa các headlines (Google sẽ dedup). Tone: search intent phù hợp — informational dùng "How to", commercial dùng "Best", transactional dùng "Buy". Mỗi headline phải hoàn chỉnh (không cụt).',
    tags: ['ads', 'google-search', 'RSA'],
  },
  {
    id: 'pa-retargeting-cart',
    category: 'marketing',
    subCategory: 'paid-ads',
    title: 'Retargeting cart abandoners',
    blurb: 'Ad retargeting cho người đã add cart nhưng chưa checkout',
    prompt: 'Viết Meta retargeting ad copy cho người đã add [SẢN PHẨM] vào cart trên [WEBSITE] trong 7 ngày qua nhưng chưa checkout. Primary text ≤ 125 ký tự, headline ≤ 40 ký tự, description ≤ 30 ký tự. Cấu trúc: 1) Nhắc sản phẩm cụ thể (tên + ảnh), 2) 1 social proof cho category này (vd: "4.7/5 từ 2,341 đánh giá"), 3) 1 urgency cụ thể (stock còn lại hoặc deal hết hạn). CTA: "Complete Purchase" hoặc "Buy Now". Tone: gentle reminder, không pushy. Thêm 1 variant với discount 10% (offer hết hạn 24h) cho segment đã abandon > 3 ngày. Mỗi segment một angle: cart-viewer vs cart-abandoner-3-day vs cart-abandoner-7-day.',
    tags: ['retargeting', 'cart-abandon', 'meta-ads'],
  },

  // ── Content › Blog & Articles ──────────────────────────
  {
    id: 'bl-seo-blog-1500',
    category: 'content',
    subCategory: 'blog-articles',
    title: 'SEO blog post 1500 từ',
    blurb: 'Blog post SEO tối ưu cho keyword chính + LSI',
    prompt: 'Viết bài blog 1500 từ về [TOPIC] tối ưu SEO cho keyword chính "[KEYWORD]". Cấu trúc: 1) Hook 1 đoạn 3 câu (số liệu surprising hoặc contrarian); 2) TL;DR 50 từ cho người vội; 3) 5-7 H2 sections, mỗi section 200-300 từ, có 1 ví dụ cụ thể; 4) FAQ 5 câu ở cuối (Schema.org FAQ markup); 5) CTA 1 cái. Tone: chuyên gia nhưng accessible, không jargon. Internal links tới 3 bài cũ trên site. Meta description ≤ 155 ký tự với primary keyword. H1 có keyword, H2 có LSI variations. < 1500 từ total.',
    framework: 'costar',
    tags: ['SEO', 'blog', 'long-form'],
  },
  {
    id: 'bl-listicle-top-10',
    category: 'content',
    subCategory: 'blog-articles',
    title: 'Top 10 listicle',
    blurb: 'Bài "Top 10 X cho Y" 1200 từ có ranking cụ thể',
    prompt: 'Viết bài listicle "Top 10 [TOOL/PHƯƠNG PHÁP] cho [AUDIENCE] năm 2026" 1200 từ. Cấu trúc: 1) Intro 2 đoạn (tại sao listicle này quan trọng, cách chọn); 2) Top 10 items, mỗi item 1 H3 với: tên tool/method, 1-2 câu mô tả, 1 use case cụ thể, 1 limitation/caveat. Có ranking rõ ràng (#1 tốt nhất, #10 OK); 3) Comparison table (2-3 cột: tên, giá, tốt cho); 4) "Cách chọn" guide (3-4 câu hỏi cần tự hỏi); 5) CTA. Tone: helpful, không hyped, có data backing (giá, rating, year). 1 ảnh screenshot mỗi item nếu có. Tránh generic "great tool" — phải specific về use case. < 1200 từ.',
    framework: 'ape',
    tags: ['listicle', 'blog'],
  },
  {
    id: 'bl-how-to-code',
    category: 'content',
    subCategory: 'blog-articles',
    title: 'How-to guide with code',
    blurb: 'Tutorial 1000 từ giải 1 vấn đề cụ thể với code example',
    prompt: 'Viết bài tutorial 1000 từ giải quyết 1 vấn đề cụ thể: "[PROBLEM]" trong [TECH STACK]. Audience: developer [LEVEL]. Cấu trúc: 1) Problem 1 đoạn (1-2 câu ngắn gọn về pain point); 2) Prerequisites (3-4 bullets); 3) Step-by-step 5-7 bước, mỗi bước có: explanation ngắn + code snippet 5-15 dòng (commented) + "Why this works" 1 câu; 4) Common pitfalls 3-4 cái; 5) Next steps 1-2 ideas. Code phải chạy được (không pseudo-code), mỗi file/snippet có tên file ở đầu. Tone: helpful senior dev, không condescending. Tránh: "simply", "just", "obviously". Có working demo link ở cuối. < 1000 từ.',
    framework: 'ape',
    tags: ['tutorial', 'code', 'how-to'],
  },

  // ── Content › Video & Podcast ─────────────────────────
  {
    id: 'vp-youtube-tutorial-8min',
    category: 'content',
    subCategory: 'video-podcast',
    title: 'YouTube tutorial 8 phút',
    blurb: 'Script YouTube tutorial 8 phút với timestamps + hook',
    prompt: 'Viết script YouTube tutorial 8 phút (1100-1200 từ) về [TOPIC] cho [AUDIENCE]. Cấu trúc: 1) Hook 15 giây (câu hỏi surprising hoặc tuyên bố contrarian); 2) Intro 30 giây (giới thiệu + promise: "sau 8 phút bạn sẽ biết X"); 3) 4-5 main sections, mỗi section có 1 visual cue [in brackets] (vd: [show code], [zoom on line 23]); 4) Recap 30 giây (3 điểm chính); 5) CTA (subscribe + next video). Tone: năng lượng, conversational, không corporate. Thêm chỉ dẫn visual cho editor ở mỗi section transition. Có timestamps chính xác cho từng section (vd: "0:45 — installing X"). 1 ảnh thumbnail suggestion cuối script (text ngắn + contrast cao). < 1200 từ.',
    framework: 'crispe',
    tags: ['youtube', 'video', 'tutorial'],
  },
  {
    id: 'vp-tiktok-reel-30',
    category: 'content',
    subCategory: 'video-podcast',
    title: 'TikTok/Reel 30 giây',
    blurb: 'Script ngắn cho TikTok/Reel với caption + visual cues',
    prompt: 'Viết script TikTok/Reel 30 giây cho [TOPIC] với caption + 1 visual cue mỗi 5 giây. Tone: ngắn, dễ nhớ, surprising. Cấu trúc: 0-3s HOOK (visual + 1 câu gây tò mò), 3-15s CORE (3 points nhanh, mỗi cái 1 visual cue [in brackets]), 15-25s PAYOFF (kết quả hoặc twist), 25-30s CTA + cliffhanger ("part 2?"). Caption riêng: dùng 3-5 hashtag mix trending + niche, emoji cho visual rhythm. Tránh: talking head không thay đổi, voiceover dài, no visual movement. Có 1 punchline ở giây 25-30s để keep viewers đến hết (algorithm reward).',
    tags: ['tiktok', 'reel', 'short-form'],
  },
  {
    id: 'vp-podcast-show-notes',
    category: 'content',
    subCategory: 'video-podcast',
    title: 'Podcast show notes',
    blurb: 'Show notes 500 từ với chapters + timestamps + resources',
    prompt: 'Viết podcast show notes 500 từ cho episode "[TITLE]" với khách mời [GUEST NAME, TITLE]. Cấu trúc: 1) Episode summary 100 từ (hook + value); 2) 5-7 chapter titles với timestamps (mỗi cái có 1 câu mô tả); 3) 3 key takeaways (bullets); 4) Resources mentioned (links, books, tools, người reference); 5) Where to find guest (Twitter, LinkedIn, website); 6) Next episode teaser (1-2 câu với 1-2 key topics). Tone: enthusiastic nhưng không clickbait. Không spoil nội dung chính — chỉ tease. < 500 từ total.',
    framework: 'ape',
    tags: ['podcast', 'show-notes'],
  },

  // ── Content › Newsletters ─────────────────────────────
  {
    id: 'nl-weekly-digest',
    category: 'content',
    subCategory: 'newsletters',
    title: 'Weekly digest newsletter',
    blurb: 'Newsletter curated 5 link + 1 take chính',
    prompt: 'Viết weekly digest newsletter về [TOPIC]. Cấu trúc: 1) Subject line 50-70 ký tự (cá nhân, không clickbait); 2) Preview text 40-90 ký tự; 3) Intro 2-3 câu (1 take cá nhân về tuần qua, không "I hope you are well"); 4) 5 link đáng đọc (mỗi link 2-3 câu: 1 mô tả nội dung + 1 "why it matters"); 5) 1 chart/visual 1 câu takeaway; 6) "Reply và cho mình biết" CTA cá nhân; 7) P.S. với 1 link bonus hoặc tease tuần sau. Tone: curator cá nhân, không corporate. Tránh: emoji overload (> 2 per email), template cứng, "this week in [TOPIC]". < 600 từ.',
    tags: ['newsletter', 'curation'],
  },
  {
    id: 'nl-product-update',
    category: 'content',
    subCategory: 'newsletters',
    title: 'Product update newsletter',
    blurb: 'Email thông báo feature mới cho existing users',
    prompt: 'Viết email product update cho existing users về feature mới [FEATURE_NAME] trong [PRODUCT]. Audience: user đã dùng [PRODUCT] ít nhất 30 ngày. Cấu trúc: 1) Subject (≤ 60 ký tự, không hype); 2) Preview (1 câu hook); 3) Intro 2-3 câu (1 câu "what changed" + 1 câu "why it matters for you specifically"); 4) Feature breakdown 3-5 bullets, mỗi bullet có 1 use case cụ thể (không chỉ là mô tả feature); 5) How to try it (2-3 bước, 1 link CTA); 6) What is next (1-2 bullet tease, optional). Tone: chuyên nghiệp, không salesy. Không "We are excited to announce" — chỉ nói thẳng feature là gì. CTA chính: "Try it now". < 400 từ.',
    tags: ['newsletter', 'product-update'],
  },
  {
    id: 'nl-re-engagement',
    category: 'content',
    subCategory: 'newsletters',
    title: 'Re-engagement newsletter',
    blurb: 'Email win-back cho user không mở trong 60 ngày',
    prompt: 'Viết email re-engagement cho user cuối cùng mở [PRODUCT] cách đây 60+ ngày. Cấu trúc: 1) Subject (cá nhân, thừa nhận "we noticed you are gone", không clickbait); 2) Open với empathy (không guilt trip) - 2-3 câu: "bạn đang bận, OK, nhưng đây là 1 thứ mới có thể hữu ích"; 3) 1 feature mới value-driven (cụ thể, 1 use case); 4) Social proof: 1 câu customer story; 5) 2 CTAs: "Bật lại notifications" (low commitment) + "Try new feature" (medium). Tone: thân thiện, không desperate. Tránh "we miss you", "come back", "limited time offer" — sounds needy. Có 1 P.S. với 1-line value prop. < 250 từ.',
    tags: ['newsletter', 're-engagement'],
  },

  // ── Engineering › Code Review ─────────────────────────
  {
    id: 'cr-pr-review',
    category: 'engineering',
    subCategory: 'code-review',
    title: 'PR review comments',
    blurb: 'Code review polite với code example cụ thể',
    prompt: 'Review code change dưới đây. Đưa ra feedback theo format: 1) Summary 1-2 câu về approach tổng thể; 2) Strengths 2-3 điểm tốt (specific); 3) Suggestions theo priority (P0/P1/P2) — mỗi suggestion: file:line + code example cụ thể showing better approach + 1 câu "why"; 4) Questions cần tác giả clarify (không assume); 5) Verdict: APPROVE / APPROVE WITH COMMENTS / REQUEST CHANGES. Tone: supportive, không condescending, giả định tác giả có lý do riêng. Nếu có design issue, hỏi "Did you consider X?" thay vì "Why did you not do X?". Phân biệt critical bugs (P0) vs style nits (P2). Code: [CODE_DIFF]',
    framework: 'risen',
    tags: ['PR', 'code-review'],
  },
  {
    id: 'cr-refactor-plan',
    category: 'engineering',
    subCategory: 'code-review',
    title: 'Refactor plan',
    blurb: 'Plan refactor file/class thành các bước nhỏ verifiable',
    prompt: 'Viết refactor plan cho [TARGET_FILE_OR_CLASS] (Cấu trúc: 1) Current state: 3-5 bullet về code smell (duplication, coupling, dead code, etc.); 2) Desired state: sau refactor thì file/class này làm gì, tên gì, public API ra sao; 3) Approach: high-level, không code cụ thể; 4) Step-by-step migration: 5-7 bước nhỏ, mỗi bước verifiable (test pass, no regression), ước lượng thời gian; 5) Risk assessment: mỗi step có risk gì, mitigation; 6) Test strategy: làm sao verify không break existing functionality (unit test, integration test, manual smoke); 7) Rollback plan: nếu cần revert. Tone: practical, không perfectionist. < 800 từ.',
    framework: 'ape',
    tags: ['refactor', 'planning'],
  },
  {
    id: 'cr-migration-plan',
    category: 'engineering',
    subCategory: 'code-review',
    title: 'Migration plan (JS → TS)',
    blurb: 'Plan migrate codebase JS sang TS từng bước',
    prompt: 'Viết migration plan cho việc chuyển codebase JavaScript sang TypeScript. Current state: ~[X] files JS, ~[Y] dòng code, dependencies: [LIST]. Cấu trúc: 1) Strategy: incremental (rename .js to .ts file-by-file với JSDoc check, hoặc allowJs + checkJs strict); 2) 6 phases, mỗi phase 1-2 tuần: Phase 1: setup tsconfig + tsc strict + baseline build; Phase 2: utility types + shared models; Phase 3: services layer; Phase 4: routes/controllers; Phase 5: components; Phase 6: enable strict + remove all `any`; 3) Tooling: tsc, eslint @typescript-eslint, type-coverage tool; 4) Risk per phase; 5) Success metrics: % files typed, no `any` (linter rule), tsc passes, all tests pass. Tone: incremental, không big-bang. < 1000 từ.',
    tags: ['typescript', 'migration'],
  },

  // ── Engineering › Documentation ─────────────────────
  {
    id: 'dc-readme',
    category: 'engineering',
    subCategory: 'documentation',
    title: 'README',
    blurb: 'README 200 dòng cho open source project',
    prompt: 'Viết README.md cho open source project [NAME] (mô tả: 1 câu). Cấu trúc: 1) Logo + 1 tagline; 2) Badges (npm version, license, build status); 3) 1 paragraph giới thiệu problem project giải quyết; 4) 30s demo (gif placeholder hoặc 1-2 line code); 5) Features bullet (3-5 items, mỗi cái 1 câu + 1 emoji); 6) Quick start (3-4 numbered steps: install, configure, run, test); 7) Usage section (2-3 code example ngắn); 8) Configuration (table các env vars); 9) Contributing (link tới CONTRIBUTING.md); 10) License (MIT, Apache 2.0, etc); 11) Acknowledgments; 12) Badges/CI at bottom. Tone: friendly, professional, không overpromise. Không "We are super excited to announce". Có 1-2 sơ đồ ASCII nếu phù hợp. < 200 dòng.',
    framework: 'ape',
    tags: ['readme', 'docs'],
  },
  {
    id: 'dc-api-reference',
    category: 'engineering',
    subCategory: 'documentation',
    title: 'API reference',
    blurb: 'API reference cho REST endpoint với curl examples',
    prompt: 'Viết API reference cho endpoint [METHOD] [PATH] của [API_NAME]. Cấu trúc: 1) Endpoint signature (METHOD + path); 2) Description 1-2 câu; 3) Authentication required (type, where); 4) Path parameters (table: name, type, required, description, example); 5) Query parameters (same); 6) Request body schema (with example); 7) Response 200 schema (with example); 8) Response codes (table: code, when, body); 9) Rate limit info; 10) curl example (with -X METHOD, -H headers, --data); 11) JavaScript fetch example; 12) Common pitfalls. Tone: precise, no fluff. Mỗi example phải copy-paste được. < 600 từ.',
    tags: ['api', 'docs', 'reference'],
  },
  {
    id: 'dc-onboarding',
    category: 'engineering',
    subCategory: 'documentation',
    title: 'Onboarding guide',
    blurb: 'Onboarding guide 600 từ cho new user',
    prompt: 'Viết onboarding guide 600 từ cho new user của [PRODUCT]. Cấu trúc: 1) Welcome 1 paragraph (2-3 câu, cá nhân, không generic); 2) 5-min quick start (3-4 numbered steps, mỗi step ≤ 2 câu); 3) Core concepts 3-5 cái (mỗi cái 1 paragraph ngắn với 1 example); 4) Sample workflow (numbered: 1. do X, 2. see Y, 3. share Z); 5) Next steps 3-4 cái (each 1 link); 6) FAQ 3-4 câu. Tone: friendly, supportive, không overwhelming. Đảm bảo user có 1 "win" trong 5 phút đầu. Tránh marketing speak, jargon. < 600 từ.',
    tags: ['onboarding', 'docs', 'guide'],
  },

  // ── Engineering › Incidents & Bugs ───────────────────
  {
    id: 'in-bug-report',
    category: 'engineering',
    subCategory: 'incidents',
    title: 'Bug report (GitHub issue)',
    blurb: 'Bug report chuẩn với repro steps + impact + suggested fix',
    prompt: 'Viết GitHub bug report cho: [BUG_SUMMARY]. Cấu trúc: 1) Title 1 dòng mô tả vấn đề (specific, không "bug" hay "broken"); 2) Environment (browser, OS, version của [PRODUCT], account tier); 3) Steps to reproduce (numbered, cụ thể đến từng click/keystroke); 4) Expected behavior (1 câu); 5) Actual behavior (1-2 câu + error message exact text + screenshot/GIF placeholder); 6) Workaround nếu có (1-2 câu); 7) Impact (số user affected, severity: critical/high/medium/low, business impact); 8) Possible cause (1-2 câu, nếu có hint từ code/log); 9) Proposed fix (optional, code-level). Tone: factual, không blame, có data. < 500 từ.',
    tags: ['bug', 'github-issue'],
  },
  {
    id: 'in-postmortem',
    category: 'engineering',
    subCategory: 'incidents',
    title: 'Blameless postmortem',
    blurb: 'Postmortem blameless với timeline + 5 whys + action items',
    prompt: 'Viết blameless postmortem cho incident: [INCIDENT_SUMMARY]. Cấu trúc: 1) TL;DR 3 câu (severity, duration, customer impact); 2) Impact (số user affected, downtime, $ loss nếu estimate được, severity: SEV1-3); 3) Timeline (UTC timestamps: detected t0, escalated t1, mitigated t2, resolved t3, post-mortem started t4); 4) Root cause analysis (5 Whys hoặc fishbone — tại sao hệ thống cho phép issue này, không phải tại sao con người sai); 5) What went well (3-4 điểm, như monitoring detected within X min); 6) What went poorly (3-4 điểm, system/process); 7) Action items (3-5 items, mỗi cái: owner + deadline + measurable outcome); 8) Lessons learned (2-3 lessons). Tone: blameless, factual, learning-focused. < 1000 từ.',
    framework: 'costar',
    tags: ['incident', 'postmortem'],
  },
  {
    id: 'in-status-update',
    category: 'engineering',
    subCategory: 'incidents',
    title: 'Status page update',
    blurb: 'Status page incident update (live, 30-min, resolved)',
    prompt: 'Viết status page incident update cho [SYSTEM] đang gặp [ISSUE_SUMMARY]. Cấu trúc 1 update (3-4 câu): 1) Status tag (Investigating | Identified | Monitoring | Resolved); 2) 1 câu về vấn đề user-facing (không technical jargon); 3) 1 câu về impact (which services affected); 4) 1 câu về next step hoặc ETA. Tone: factual, calm, transparent, không hype. Tránh: "we apologize for the inconvenience" (overused), "we are working hard" (cliché). 3 updates total: investigating → identified → resolved. Mỗi update ≤ 4 câu. < 200 từ per update.',
    tags: ['status-page', 'communication'],
  },

  // ── Sales › Cold Outreach ─────────────────────────
  {
    id: 'so-cold-call-60s',
    category: 'sales',
    subCategory: 'cold-outreach',
    title: 'Cold call script 60s',
    blurb: 'Script cold call 60 giây với pattern interrupt opener',
    prompt: 'Viết cold call script 60 giây cho B2B SaaS sale. Audience: [TITLE] tại [COMPANY] ([INDUSTRY]). Cấu trúc: 1) Pattern interrupt opener 5s (không "Hi, I am from X" mà là "[NAME]? Đợi 1 giây — tôi vừa thấy [specific thing about their company] và muốn hỏi 30 giây"); 2) Permission-based hook 10s ("Bạn có 30 giây không? Nếu không phù hợp tôi sẽ cúp máy"); 3) Value prop 1 câu 15s (specific outcome: "Chúng tôi giúp [INDUSTRY] giảm [METRIC] trong [TIME]"); 4) 2-3 discovery questions 20s; 5) Next step ask 10s (specific calendar link, 2 khung giờ). Tone: confident, peer-to-peer, không pushy. Kèm 3 phản hồi cho objection thường gặp (busy, not interested, gatekeeper). < 60 giây total. < 500 từ.',
    framework: 'crispe',
    tags: ['sales', 'cold-call'],
  },
  {
    id: 'so-linkedin-connection',
    category: 'sales',
    subCategory: 'cold-outreach',
    title: 'LinkedIn connection request',
    blurb: 'Connection request ≤ 300 ký tự + 2 follow-up messages',
    prompt: 'Viết LinkedIn connection request cho [TITLE] tại [COMPANY]. Tối đa 300 ký tự. Tone: peer-to-peer, không salesy. Cấu trúc: 1) 1 câu cá nhân hóa (vd: "thấy bài post của anh về X"), 2) 1 câu value (specific insight ngành họ quan tâm), 3) 1 câu CTA (kết nối để chia sẻ thêm). KHÔNG pitch sản phẩm trong connection request. Kèm 2 follow-up messages sau khi accept: Message 1 (ngay sau accept, 100-150 từ: cảm ơn, recap bài post họ quan tâm, 1 insight liên quan); Message 2 (3-5 ngày sau, nếu chưa reply: 1 case study ngắn liên quan đến insight đó + 1 CTA calendar). Tránh: "I would love to connect", "synergize", "valuable". Mỗi message phải specific đến [COMPANY] và [INDUSTRY]. < 300 ký tự mỗi cái.',
    tags: ['sales', 'linkedin'],
  },
  {
    id: 'so-cold-call-voicemail',
    category: 'sales',
    subCategory: 'cold-outreach',
    title: 'Voicemail script',
    blurb: 'Voicemail 30-giây để lại khi không nghe máy',
    prompt: 'Viết voicemail script 30-giây (75-90 từ) khi cold call [NAME] tại [COMPANY] mà không nghe máy. Tone: confident, casual, không formal. Cấu trúc: 1) Tên + công ty (5s): "Hi [NAME], đây là [YOUR_NAME] từ [COMPANY]"; 2) Hook reason for call (10s): 1 câu ngắn tại sao gọi, cụ thể cho [INDUSTRY] của họ; 3) Value/insight 1 câu (10s): 1 stat có nguồn hoặc 1 case study liên quan; 4) Call back ask (5s): "Số của tôi là [PHONE], gọi lại bất cứ lúc nào trong hôm nay"; 5) Repeat số điện thoại chậm (slow + clear). Không: "Xin lỗi đã làm phiền", "tôi hy vọng được nói chuyện", "gọi lại khi rảnh". Tổng tối đa 30 giây. < 100 từ.',
    tags: ['sales', 'voicemail'],
  },

  // ── Sales › Demos & Pitches ─────────────────────────
  {
    id: 'dp-demo-script-30',
    category: 'sales',
    subCategory: 'demos-pitches',
    title: 'Demo script 30 phút',
    blurb: 'Demo 30 phút với discovery recap + custom use case',
    prompt: 'Viết demo script 30 phút cho B2B SaaS. Audience: [PROSPECT_NAME], [TITLE] tại [COMPANY], pain: [MAIN_PAIN]. Cấu trúc: 1) Setup & agenda (2 phút, set expectations); 2) Discovery recap (3 phút: confirm 2-3 pain points từ call trước); 3) Demo flow: 4-5 feature showcases (15 phút), mỗi feature: 1 pain it addresses + 30s walkthrough + 1 question cho prospect ("Có apply cho case của anh không?"); 4) Custom use case (5 phút, dùng data họ share về [COMPANY]); 5) Pricing & next steps (3 phút); 6) Q&A buffer (2 phút). Tone: consultative, focus on their problems, không showboat. Mỗi feature demo: "Đây là cách [pain] được giải" → walkthrough → "Áp dụng cho bạn?". 1 case study cụ thể tương tự industry. CTA: book technical deep-dive 30 phút với engineer. < 600 từ.',
    framework: 'ape',
    tags: ['sales', 'demo'],
  },
  {
    id: 'dp-demo-follow-up',
    category: 'sales',
    subCategory: 'demos-pitches',
    title: 'Demo follow-up email',
    blurb: 'Email follow-up trong 4 giờ sau demo',
    prompt: 'Viết demo follow-up email cho prospect [PROSPECT_NAME] tại [COMPANY] gửi trong 4 giờ sau demo. Cấu trúc: 1) Subject (cá nhân, refer demo); 2) Opening 1 câu cảm ơn + recap 2-3 điểm chính đã discuss; 3) 1 ROI calculation cụ thể (estimate của họ với assumption realistic — nêu rõ assumption); 4) Address 1-2 concerns họ raise trong demo (top concerns); 5) Attach: 1 case study tương tự industry, 1 video 2-min custom demo; 6) CTA: book technical deep-dive 30 phút với engineer, 2 khung giờ. Tone: helpful consultant, không salesy. Tránh: "Just checking in", "circle back". Mỗi element phải specific cho [COMPANY] và industry của họ. < 350 từ.',
    tags: ['sales', 'demo-followup'],
  },
  {
    id: 'dp-discovery-questions',
    category: 'sales',
    subCategory: 'demos-pitches',
    title: 'Discovery questions',
    blurb: '15 câu hỏi discovery theo SPIN framework',
    prompt: 'Viết 15 câu hỏi discovery cho B2B SaaS sale call 30 phút theo SPIN framework (Situation, Problem, Implication, Need-payoff). Phân bổ: 4 Situation, 4 Problem, 4 Implication, 3 Need-payoff. Audience: [TITLE] tại [COMPANY], industry [INDUSTRY]. Mỗi câu phải mở, không leading (không gợi ý answer), ưu tiên số liệu đo lường được (vd: "Bao nhiêu % time" hơn là "Có nhiều không"). Cấu trúc gợi ý cho mỗi câu: câu hỏi + 1-2 follow-up probe. Tone: curious consultant, không interrogator. Tránh: closed yes/no, multiple choice, leading. < 800 từ.',
    framework: 'crispe',
    tags: ['sales', 'discovery', 'SPIN'],
  },

  // ── Sales › Closing ────────────────────────────────
  {
    id: 'cl-proposal-email',
    category: 'sales',
    subCategory: 'closing',
    title: 'Proposal email',
    blurb: 'Email proposal sau demo với options + ROI',
    prompt: 'Viết proposal email cho [PROSPECT_NAME] tại [COMPANY] sau demo. Đính kèm proposal PDF. Cấu trúc: 1) Subject (cá nhân, không "Proposal for X"); 2) Opening 1 câu recap value từ demo; 3) What is in the proposal (3-4 bullets cụ thể, không generic features); 4) Pricing — 2-3 options nếu có (Good/Better/Best model) với price cụ thể; 5) Timeline 2-3 milestones (week 1 setup, week 2 onboarding, week 4 go-live); 6) Next steps (sign by [DATE] nếu urgency, calendar link cho legal review call); 7) Attach: proposal PDF, 1 case study. Tone: professional, confident, không pushy. < 350 từ. Tránh: "Please review at your earliest convenience", "I look forward to your response" (cliché).',
    tags: ['sales', 'proposal'],
  },
  {
    id: 'cl-objection-price',
    category: 'sales',
    subCategory: 'closing',
    title: 'Objection: "Đắt quá"',
    blurb: 'Phản hồi objection "Đắt quá" với reframe + value',
    prompt: 'Viết phản hồi cho objection "quá đắt" từ prospect [PROSPECT_NAME] khi đã dùng thử [PRODUCT] 14 ngày. Tone: confident, không defensive. Cấu trúc: 1) Acknowledge (1 câu, không validate hay invalidate); 2) Reframe: hỏi 2-3 câu clarify thực sự về cost concern (đắt so với cái gì? budget? alternative cost?); 3) Provide value: 1 data point cụ thể (ROI của customer tương tự: "ABC Corp thấy $X savings in 60 days"); 4) Reframe cost in terms of value ("$Y/month per user = $Z per day — that is the cost of one [BIZ outcome] lost"); 5) Move forward: 1 specific CTA (lower-tier option, or pilot smaller scope, or payment plan). Tránh: discount ngay lập tức (devalues product), defensive. < 250 từ.',
    tags: ['sales', 'objection'],
  },
  {
    id: 'cl-renewal-email',
    category: 'sales',
    subCategory: 'closing',
    title: 'Renewal / expansion email',
    blurb: 'Email renew hoặc upsell 60 ngày trước khi hết hạn',
    prompt: 'Viết renewal email cho customer [NAME] tại [COMPANY] sử dụng [PRODUCT] 11 tháng, gửi 60 ngày trước khi hết hạn. Tone: helpful account manager, không sales-y. Cấu trúc: 1) Subject (cá nhân, không "Renewal reminder" hay "Action required"); 2) Open với 1 thành tựu cụ thể trong năm qua (3-4 data points: usage stats, ROI đo được, feature mới họ dùng); 3) 2-3 highlights product phù hợp với usage pattern của họ (mention tên feature họ dùng nhiều); 4) Renewal options (2-3 tiers, từ continue đến upgrade); 5) 1 ask cụ thể (call 30 phút với CSM để discuss renewal, calendar link); 6) Tránh dọa dẫm "auto-renewal" hoặc "cancelled" — focus vào value. < 400 từ.',
    tags: ['sales', 'renewal', 'expansion'],
  },

  // ── Research › User Research ──────────────────────
  {
    id: 'ur-interview-45',
    category: 'research',
    subCategory: 'user-research',
    title: 'User interview 45 phút',
    blurb: 'Interview script 45 phút với 15 câu hỏi mở',
    prompt: 'Viết user interview script 45 phút với [PERSONA] về [TOPIC]. Cấu trúc: 1) Intro + consent (3 phút: lý do thu hình, recording, bảo mật, quyền dừng); 2) Warm-up (2 phút: 2-3 câu easy về role của họ); 3) Context (10 phút: behavior hiện tại, tools họ dùng, workflow); 4) Pain points (10 phút: frustrations cụ thể với [TOPIC], workaround họ tự tìm, cost of status quo); 5) Goals (8 phút: ideal state, success metrics, willing to pay); 6) Concept reactions (10 phút: nếu có concept test, 1 concept cụ thể); 7) Wrap-up (2 phút). Mỗi câu có "intent" (tại sao hỏi) + 1-2 follow-up probe. Tone: curious, non-leading. Tránh leading yes/no. < 1200 tờ.',
    framework: 'risen',
    tags: ['research', 'UX'],
  },
  {
    id: 'ur-usability-test',
    category: 'research',
    subCategory: 'user-research',
    title: 'Usability test plan',
    blurb: 'Test plan 5 user × 5 task với metrics + analysis',
    prompt: 'Viết usability test plan cho [FEATURE]. Cấu trúc: 1) Research goals (3 câu hỏi cần trả lời); 2) Hypotheses (1-2 dự đoán có thể bác bỏ: "We think X will struggle with Y because Z"); 3) Participant criteria (5 personas, screener questions: role, frequency of use, device); 4) Test format (unmoderated remote — user does tasks on own device; 5 participants, 1 hour each); 5) Tasks (5-7 tasks, mỗi cái có success criteria, không leading); 6) Metrics (success rate %, time-on-task, error rate, satisfaction 1-5); 7) Procedure (60-min script: intro 5min + tasks 40min + debrief 15min); 8) Analysis plan (qualitative themes + quantitative scoring). < 1000 từ.',
    framework: 'risen',
    tags: ['research', 'usability'],
  },
  {
    id: 'ur-survey-design',
    category: 'research',
    subCategory: 'user-research',
    title: 'Survey design 10 Q',
    blurb: 'Survey 10 câu với NPS + Likert + branching logic',
    prompt: 'Viết survey 10 câu cho [TOPIC] với branching logic. Cấu trúc: 1) NPS score 0-10 (mở đầu, dễ answer); 2) 1 câu open "Tại sao cho điểm này?"; 3) 4 câu Likert 5-point (specific dimensions, không leading); 4) 2 câu demographics (role, company size); 5) 1 câu opt-in email follow-up. Mỗi câu có: mục đích, loại câu hỏi, response options, skip logic (detractors skip happy questions, promoters skip pain questions). Tone: neutral, không leading. Tránh: double-barreled questions, jargon. < 800 từ.',
    tags: ['research', 'survey'],
  },

  // ── Research › Market Analysis ───────────────────
  {
    id: 'ma-competitive',
    category: 'research',
    subCategory: 'market-analysis',
    title: 'Competitive analysis',
    blurb: 'So sánh tính năng với 3-4 đối thủ + market positioning',
    prompt: 'Viết competitive analysis giữa [SẢN PHẨM CỦA MÌNH] và 3-4 đối thủ trong [MARKET] giai đoạn [STAGE]. Cấu trúc: 1) Executive summary 1 đoạn (positioning hiện tại, gap lớn nhất); 2) Feature comparison matrix (table: feature × company, có/partial/không, 25-30 features chia nhóm Core/Advanced/Enterprise); 3) Positioning analysis (mỗi đối thủ segment nào, price point, positioning statement); 4) Strengths/gaps (5 mỗi cái, specific); 5) White space opportunities (3-4 cái, sized TAM nếu có data); 6) Threats (2-3 cái, monitoring plan); 7) Recommended actions next quarter (3-5, owner + outcome). Tone: data-driven, factual, không subjective. < 1500 tờ.',
    framework: 'costar',
    tags: ['research', 'strategy', 'competitive'],
  },
  {
    id: 'ma-market-sizing',
    category: 'research',
    subCategory: 'market-analysis',
    title: 'Market sizing (TAM/SAM/SOM)',
    blurb: 'TAM/SAM/SOM analysis với top-down + bottom-up',
    prompt: 'Viết market sizing analysis cho [MARKET] giai đoạn [STAGE]. Cấu trúc: 1) TAM (Total Addressable Market) — top-down estimate với 2-3 data sources cited (Gartner, IDC, etc.); 2) SAM (Serviceable Addressable Market) — segment TAM bởi geography, vertical, company size; 3) SOM (Serviceable Obtainable Market) — bottom-up estimate, realistic 3-year share; 4) Assumptions table (5-7 key numbers + source + confidence); 5) Sensitivity table (best/base/worst case); 6) Comparable (1-2 public companies hoặc analyst estimates để sanity check); 7) Method note (top-down cross-check bottom-up). Format: tables + 200 từ explanation. Tone: analytical, có data references. < 1200 tờ.',
    framework: 'costar',
    tags: ['research', 'market-sizing'],
  },
  {
    id: 'ma-persona',
    category: 'research',
    subCategory: 'market-analysis',
    title: 'User persona 1-trang',
    blurb: 'Persona 1-trang với empathy map + jobs-to-be-done',
    prompt: 'Viết user persona 1-trang cho [PRODUCT] target [AUDIENCE]. Cấu trúc: 1) Header (tên fictional, role, avatar placeholder); 2) Demographics (tuổi, location, job title, income range, team size); 3) Goals (3 short-term, 1 long-term); 4) Frustrations (3 daily pain points, specific); 5) Behaviors (tools, learning channels, who influences); 6) Empathy map (Thinks/Feels/Says/Does ở 1 tình huống cụ thể); 7) 1 memorable quote; 8) Channels (where to reach them, content format they prefer); 9) What success looks like; 10) Jobs-to-be-done (1 main job, 3 sub-jobs). Tone: specific, không generic. < 500 tờ.',
    framework: 'risen',
    tags: ['research', 'persona'],
  },

  // ── Research › Data & Reporting ───────────────────
  {
    id: 'dr-ab-test',
    category: 'research',
    subCategory: 'data-reporting',
    title: 'A/B test result analysis',
    blurb: 'Phân tích A/B test với p-value + recommendation',
    prompt: 'Phân tích A/B test result: variant A [METRIC_A]% (sample [N_A]), variant B [METRIC_B]% (sample [N_B]), duration [DURATION]. Cấu trúc: 1) Result summary 1 câu (winner + confidence); 2) Statistical analysis: p-value, confidence interval, statistical power, effect size; 3) Practical significance (effect size đủ lớn để ship không?); 4) Segment analysis (variant B thắng all segments hay chỉ 1-2?); 5) Recommendation (SHIP B / KEEP A / RUN LONGER / KILL TEST); 6) Next steps (next test hypothesis). Tone: data-driven, có calculations, không overclaim significance. < 400 tờ. Format: section headers + numbers.',
    tags: ['research', 'ab-test'],
  },
  {
    id: 'dr-data-analysis',
    category: 'research',
    subCategory: 'data-reporting',
    title: 'Data analysis report',
    blurb: 'Phân tích dataset + insights + recommendations',
    prompt: 'Phân tích dataset [DATA_SOURCE] về [TOPIC]. Cấu trúc: 1) Summary 1 đoạn (dataset có gì, 3 findings chính); 2) Methodology (tools, statistical methods, time period); 3) Top 5 findings (mỗi cái 1 đoạn: data shows X, we believe Y because Z); 4) Visualizations suggested (4-5 chart types + what they show); 5) Anomalies (outliers, missing data, data quality); 6) Limitations (what data không tell us); 7) Recommendations (3-5 actionable, specific); 8) Open questions. Tone: data-driven, không anecdotal. < 1500 tờ + chart suggestions.',
    framework: 'costar',
    tags: ['research', 'data'],
  },
  {
    id: 'dr-voc',
    category: 'research',
    subCategory: 'data-reporting',
    title: 'Voice of customer report',
    blurb: 'Quarterly VoC report từ tickets + surveys + interviews',
    prompt: 'Viết Voice of Customer quarterly report tổng hợp từ tickets ([N_TICKETS] support tickets), surveys ([N_SURVEY] responses), và interviews ([N_INTERVIEW] interviews) trong Q[N]. Cấu trúc: 1) Executive summary 1 đoạn (top 3 themes, top 3 pain points, sentiment trend); 2) Volume by category (top 10 topics, frequency); 3) Sentiment trend (NPS / CSAT over 90 days, % change); 4) Top feature requests (5, mỗi cái 1 dòng: feature + # requests + estimated business impact); 5) Top complaints (3-5, root cause nếu known); 6) Competitive mentions (khi nào + tần suất, context); 7) 5-7 verbatim quotes (anonymized, dramatic); 8) Recommendations cho product/engineering/marketing (3-5, each with owner + measurable outcome). Tone: customer voice, không internal jargon. < 1500 tờ.',
    tags: ['research', 'VoC'],
  },

  // ── Support › Customer Tickets ──────────────────────
  {
    id: 'ct-bug-reply',
    category: 'support',
    subCategory: 'customer-tickets',
    title: 'Bug report reply',
    blurb: 'Reply ticket bug report với empathy + timeline',
    prompt: 'Viết reply cho ticket support từ user [NAME] về bug: [BUG_SUMMARY] (severity: [LOW/MED/HIGH]). Cấu trúc: 1) Greeting + acknowledge frustration (1 câu cảm thông, không defensive); 2) Apologize nếu lỗi do mình (1 câu ngắn); 3) Explain ngắn gọn nguyên nhân (nếu biết, 1-2 câu plain language, không technical jargon trừ khi user đã dùng); 4) Provide solution (step-by-step, 2-4 numbered steps, cụ thể); 5) Offer follow-up (nếu vấn đề phức tạp, 1 câu "we are investigating, will update by [DATE]"); 6) Sign off (cá nhân, không "Best regards"). Tone: empathetic, professional, không dismissive. < 250 tờ. Tránh: "I understand your frustration" (cliché), "Per our policy" (corporate).',
    framework: 'costar',
    tags: ['support', 'bug'],
  },
  {
    id: 'ct-refund-reply',
    category: 'support',
    subCategory: 'customer-tickets',
    title: 'Refund request reply',
    blurb: 'Reply refund request với empathy + policy + decision',
    prompt: 'Viết reply cho refund request từ user [NAME]: [REFUND_REASON]. Decision tree: 1) Trong policy (trong 30 ngày, dùng < 10 lần) → approve + apologize + offer credit thêm (vd: 1 tháng free); 2) Ngoài policy nhưng valid reason (medical issue, duplicate charge) → escalate lên manager, offer partial refund; 3) Ngoài policy, no valid reason → politely decline, offer alternative (downgrade, pause, training). Tone: empathetic nhưng firm. Cấu trúc: 1) Acknowledge (1 câu, không invalidate); 2) Decision (nếu approve: "Refund [AMOUNT] processed, will appear in 5-7 days"; nếu decline: 1-2 câu explain policy, có empathy); 3) Next step (nếu decline: offer alternative); 4) Offer further help; 5) Sign off. < 200 tờ. Tránh: "Per our policy" (corporate), "I understand" (cliché), over-explain. Không apologize quá mức nếu từ chối.',
    tags: ['support', 'refund'],
  },
  {
    id: 'ct-feature-triage',
    category: 'support',
    subCategory: 'customer-tickets',
    title: 'Feature request triage',
    blurb: 'Triage feature request với impact × effort matrix',
    prompt: 'Viết feature request triage cho request: [FEATURE_REQUEST]. Cấu trúc: 1) Request summary 1 câu (user muốn gì, tại sao); 2) Problem to solve 2-3 câu (user gặp vấn đề gì, bao nhiêu user bị ảnh hưởng, estimated frequency); 3) Proposed solution high-level (1 đoạn, không code-level); 4) Impact assessment (Reach × Impact × Confidence × Effort matrix — 1-10 mỗi dimension, final score / weighted); 5) Recommendation (Now/Next/Later/Decline + 1-2 câu lý do); 6) Implementation sketch 1-2 câu (approach, files affected); 7) Open questions 2-3 (cần user clarify gì). Tone: data-driven, prioritization rõ ràng. < 500 tờ.',
    tags: ['support', 'triage'],
  },

  // ── Support › KB & Docs ───────────────────────────
  {
    id: 'kb-article',
    category: 'support',
    subCategory: 'kb-docs',
    title: 'KB article',
    blurb: 'KB article giải thích feature, dễ search',
    prompt: 'Viết KB article cho "[FEATURE/TOPIC]" — searchable, dễ hiểu, từng bước. Cấu trúc: 1) SEO-friendly title (dạng "How to [action] in [tool]" hoặc "[Topic] explained"); 2) TL;DR 1-2 câu (answer ngay cho người vội); 3) When to use (3 use case cụ thể); 4) Prerequisites (1-2 bullet nếu cần); 5) Step-by-step (3-6 numbered steps với screenshot placeholder); 6) Common issues + fixes (3 Q&A cụ thể); 7) Related articles (3 links). SEO: 1 primary keyword ở title, 1 trong heading đầu, 2-3 trong body tự nhiên. Tone: helpful, clear, không jargon. < 600 tờ.',
    tags: ['docs', 'KB'],
  },
  {
    id: 'kb-faq',
    category: 'support',
    subCategory: 'kb-docs',
    title: 'FAQ entry',
    blurb: 'FAQ entry 200 từ với Q&A cụ thể',
    prompt: 'Viết FAQ entry cho câu hỏi: "[QUESTION]". Cấu trúc: 1) Question ngắn gọn (1 câu, cụ thể); 2) Short answer (1-2 câu, direct answer ngay); 3) Long answer (3-5 câu, context + details + example); 4) Related questions (2-3 link). Tone: clear, friendly, không quá technical. Tránh: "It depends" (vague), mở bài bằng "Great question!". Câu trả lời phải actionable — user đọc xong biết phải làm gì. < 200 tờ.',
    tags: ['docs', 'FAQ'],
  },
  {
    id: 'kb-troubleshooting',
    category: 'support',
    subCategory: 'kb-docs',
    title: 'Troubleshooting guide',
    blurb: 'Troubleshooting guide 600 từ cho common issues',
    prompt: 'Viết troubleshooting guide 600 tờ cho "[FEATURE]" common issues. Cấu trúc: 1) Quick checks (3-4 bullet 30-giây mỗi cái); 2) Common issues + solutions (4-6 vấn đề, mỗi vấn đề: symptom → cause → solution 2-3 bước); 3) Advanced debugging (cho technical user, 2-3 cái với CLI commands cụ thể); 4) When to contact support (criteria rõ ràng: đã thử A, B, C mà vẫn fail, hoặc có error message cụ thể); 5) Related resources (3 link). Tone: practical, giống experienced engineer viết cho junior. Tránh: "Have you tried turning it off and on again" (mặc dù đúng, condescending). Mỗi issue có specific error message cụ thể (không generic "does not work"). < 600 tờ.',
    tags: ['docs', 'troubleshooting'],
  },

  // ── Support › Operations ────────────────────────
  {
    id: 'so-sla-breach-resp',
    category: 'support',
    subCategory: 'support-ops',
    title: 'SLA breach response',
    blurb: 'Public response khi miss SLA + remediation',
    prompt: 'Viết SLA breach response cho [CUSTOMER_NAME] tại [COMPANY] khi miss uptime target. Cấu trúc: 1) Direct acknowledgment (1 câu, no excuses); 2) What happened (technical summary 2-3 câu, honest, plain language); 3) Impact (specific to customer usage nếu có data: "your service was unavailable for X minutes between Y and Z"); 4) What we did to fix (1-2 câu immediate); 5) What we are doing to prevent (long-term fix, 1 câu); 6) SLA credit (specific amount, applied automatically, when it shows up); 7) Reply ask: "Anything else we can do?". Tone: accountable, không defensive, professional. Send within 1h of restoration. < 350 tờ. Tránh: "We apologize for any inconvenience" (overused), "We are working hard to..." (cliché).',
    tags: ['support', 'SLA'],
  },
  {
    id: 'so-process-doc',
    category: 'support',
    subCategory: 'support-ops',
    title: 'Process documentation',
    blurb: 'Internal process doc 500 tờ với RACI + checklist',
    prompt: 'Viết internal process documentation 500 tờ cho [PROCESS_NAME] (vd: "How to handle a critical bug report"). Cấu trúc: 1) Overview 1 paragraph (what this process is, when to use); 2) When to use (criteria cụ thể); 3) Step-by-step (5-8 numbered steps, mỗi step: action + time estimate + who); 4) RACI table (Responsible, Accountable, Consulted, Informed per step); 5) Common pitfalls 3-4 cái + how to avoid; 6) Escalation paths (when to escalate to whom); 7) Related processes (3 links); 8) Version control note (cập nhật lần cuối + owner). Tone: practical, cho người mới, không ambiguous. Có 1 checklist ngắn ở cuối. < 500 tờ.',
    tags: ['process', 'internal'],
  },
  {
    id: 'so-health-score',
    category: 'support',
    subCategory: 'support-ops',
    title: 'Customer health score report',
    blurb: 'Customer health score 0-100 với signals + actions',
    prompt: 'Viết monthly customer health score report cho [ACCOUNT_NAME] tại [COMPANY] với [PRODUCT]. Cấu trúc: 1) Overall score (0-100, 1 dòng, color-coded: green > 80, yellow 50-80, red < 50); 2) Component breakdown (4-5 signals: usage frequency, login trend, support ticket sentiment, feature adoption, payment status) — mỗi cái 1 dòng với score + trend arrow (↑↓→); 3) Risk signals (2-3 specific issues: "Last login 14 days ago", "Support tickets 3 trong 30 ngày", "Tính năng X chưa dùng"); 4) Recommended actions (3-4 specific: "Schedule 30-min check-in", "Offer training on Y", "Proactive outreach on Z"); 5) Trend vs last month (up/down/same, 1 câu explain). Tone: factual, không alarmist. 1 paragraph summary. < 400 tờ.',
    tags: ['CS', 'health-score'],
  },
];

export function findTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}