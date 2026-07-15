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
}

export const SUB_CATEGORIES: SubCategory[] = [
  // Marketing
  { id: 'email-marketing', parent: 'marketing', label: 'Email Marketing', blurb: 'Cold outreach, welcome sequence, abandoned cart.' },
  { id: 'social-media', parent: 'marketing', label: 'Social Media', blurb: 'LinkedIn, Twitter, TikTok, Instagram.' },
  { id: 'paid-ads', parent: 'marketing', label: 'Paid Ads', blurb: 'Facebook, Google Search, retargeting copy.' },

  // Content
  { id: 'blog-articles', parent: 'content', label: 'Blog & Articles', blurb: 'SEO posts, listicles, how-to guides.' },
  { id: 'video-podcast', parent: 'content', label: 'Video & Podcast', blurb: 'YouTube tutorial, TikTok hook, podcast show notes.' },
  { id: 'newsletters', parent: 'content', label: 'Newsletters', blurb: 'Weekly digest, product update, re-engagement.' },

  // Engineering
  { id: 'code-review', parent: 'engineering', label: 'Code Review', blurb: 'PR feedback, refactor plan, migration plan.' },
  { id: 'documentation', parent: 'engineering', label: 'Documentation', blurb: 'README, API reference, onboarding guide.' },
  { id: 'incidents', parent: 'engineering', label: 'Incidents & Bugs', blurb: 'Bug report, postmortem, incident comms.' },

  // Sales
  { id: 'cold-outreach', parent: 'sales', label: 'Cold Outreach', blurb: 'Cold email, cold call, LinkedIn request.' },
  { id: 'demos-pitches', parent: 'sales', label: 'Demos & Pitches', blurb: 'Demo script, follow-up, discovery questions.' },
  { id: 'closing', parent: 'sales', label: 'Closing', blurb: 'Proposal, objection handling, renewal.' },

  // Research
  { id: 'user-research', parent: 'research', label: 'User Research', blurb: 'Interviews, usability tests, surveys.' },
  { id: 'market-analysis', parent: 'research', label: 'Market Analysis', blurb: 'Competitive, sizing, personas.' },
  { id: 'data-reporting', parent: 'research', label: 'Data & Reporting', blurb: 'A/B analysis, reports, VoC.' },

  // Support
  { id: 'customer-tickets', parent: 'support', label: 'Customer Tickets', blurb: 'Bug replies, refunds, feature triage.' },
  { id: 'kb-docs', parent: 'support', label: 'KB & Docs', blurb: 'KB articles, FAQs, troubleshooting.' },
  { id: 'support-ops', parent: 'support', label: 'Operations', blurb: 'SLA responses, process docs, health score.' },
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
];

export function findTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}