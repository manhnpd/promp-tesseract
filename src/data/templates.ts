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
];

export function templatesByCategory(cat?: TemplateCategory): Template[] {
  if (!cat || cat === ('all' as TemplateCategory)) return TEMPLATES;
  return TEMPLATES.filter((t) => t.category === cat);
}

export function findTemplate(id: string): Template | undefined {
  return TEMPLATES.find((t) => t.id === id);
}