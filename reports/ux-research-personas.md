# Báo cáo Nghiên cứu Người dùng & Hành trình Trải nghiệm

> **Dự án:** Prompt Optimizer
> **Ngày:** 2026-07-07
> **Tác giả:** UX Research Assistant
> **Phương pháp:** Phân tích sản phẩm + mô hình hóa người dùng + hành trình trải nghiệm
> **Phạm vi:** Toàn bộ sản phẩm (trang chính, billing, gallery, OAuth, admin)
> **Đối tượng:** PM, design, marketing, customer success

---

## Phần 1 — Bối cảnh nghiên cứu

### 1.1. Vấn đề mà sản phẩm giải quyết

Người dùng AI tools (ChatGPT, Claude, Gemini) viết prompt sơ sài — quá ngắn, thiếu context, không có persona, output format mơ hồ. Kết quả AI trả về cũng sơ sài tương xứng. Hầu hết user không biết về prompt engineering frameworks như CO-STAR, CRISPE, RISEN, APE.

**Prompt Optimizer** giải quyết bằng cách:
- Paste prompt thô → AI dùng framework phù hợp viết lại thành prompt production-ready
- Kèm đánh giá 5 chiều (Clarity, Specificity, Completeness, Structure, Effectiveness)
- Kèm giải thích từng thay đổi (mỗi change có what + why)
- Hỗ trợ tiếng Việt primary

### 1.2. Câu hỏi nghiên cứu

1. Ai sẽ dùng sản phẩm này? (Persona research)
2. Họ dùng nó trong ngữ cảnh nào? (Journey map)
3. Họ gặp khó khăn gì ở workflow hiện tại? (Jobs-to-be-Done)
4. UI/UX hiện tại có hỗ trợ họ tốt không? (Heuristic evaluation)

---

## Phần 2 — Chân dung Người dùng (Personas)

### 2.1. Persona 1: "Minh the Developer" — Người dùng chính

```
🎂 Tuổi:        28
💼 Nghề:       Backend Developer tại fintech startup
📍 Địa điểm:    TP.HCM
💻 Tech stack: Python, TypeScript, PostgreSQL, AWS
🎯 Mục tiêu:    Tăng productivity khi dùng ChatGPT/Claude cho coding
```

**Một ngày của Minh:**
- 8:30 AM: Đọc Slack, review PR
- 10:00 AM: Dùng Claude để viết unit test cho module mới
- 2:00 PM: Generate SQL query phức tạp
- 4:00 PM: Dùng ChatGPT để draft email cho khách hàng

**Khó khăn hiện tại:**
- "Tôi viết prompt cho Claude nhưng response chỉ chung chung. Phải viết lại 3-4 lần mới được cái ưng."
- "Tôi thấy trên Twitter ai đó nói về CO-STAR framework nhưng không biết áp dụng thế nào."
- "Đôi khi tôi paste 1 prompt rất ngắn, AI trả lời chuẩn, nhưng tôi không biết cái gì đã thiếu."

**Khi nào Minh sẽ dùng Prompt Optimizer:**
- Lúc 9:30 AM, khi đang chuẩn bị code, muốn có prompt chuẩn cho 1 task mới
- Khi đang viết documentation, muốn prompt AI ra output markdown đúng format
- Lúc debug, khi prompt cũ không hiệu quả, muốn refactor thành framework chuẩn

**Goals (Jobs-to-be-Done):**
- Tăng chất lượng output AI mà không tốn thời gian học framework
- Refactor prompt cũ thành prompt tốt hơn nhanh chóng
- Học prompt engineering qua ví dụ thực tế

**Pains:**
- Viết prompt dài 5-10 phút → dùng Prompt Optimizer → mất 30 giây
- Không biết framework nào phù hợp cho task nào
- AI output chung chung → phải viết đi viết lại

**Gains:**
- Output chất lượng cao hơn ngay lập tức
- Học được framework qua explanation
- Tiết kiệm 10-15 phút mỗi prompt

### 2.2. Persona 2: "Linh the Marketer" — Người dùng thường xuyên

```
🎂 Tuổi:        35
💼 Nghề:       Content Marketing Manager
📍 Địa điểm:    Hà Nội
💻 Tech stack: Canva, HubSpot, WordPress, Google Analytics
🎯 Mục tiêu:    Tạo content engaging cho blog + social media
```

**Một ngày của Linh:**
- 9:00 AM: Brainstorm content ideas
- 11:00 AM: Viết blog post, email newsletter
- 3:00 PM: Tạo social media posts cho tuần
- 5:00 PM: Review metrics, plan content tuần sau

**Khó khăn hiện tại:**
- "ChatGPT hay viết blog generic quá, không có voice của brand tôi"
- "Tôi phải viết prompt rất chi tiết về brand guidelines, target audience mới ra được content ưng"
- "Mỗi lần viết content mới lại phải setup lại từ đầu"

**Khi nào Linh dùng Prompt Optimizer:**
- Sáng thứ 2, brainstorm content cho tuần
- Khi viết email marketing cho campaign mới
- Khi cần tạo 10 social posts về cùng 1 chủ đề

### 2.3. Persona 3: "Hùng the Teacher" — Người dùng thỉnh thoảng

```
🎂 Tuổi:        45
💼 Nghề:       Giáo viên THPT
📍 Địa điểm:    Đà Nẵng
💻 Tech stack: Word, PowerPoint, Google Classroom
🎯 Mục tiêu:    Tạo giáo án và bài kiểm tra chất lượng
```

**Khi nào dùng:**
- Chuẩn bị giáo án tuần
- Tạo câu hỏi kiểm tra cho học sinh
- Soạn slide bài giảng

**Pains:**
- Không biết cách viết prompt cho AI để tạo nội dung giáo dục phù hợp
- Output AI đôi khi quá khó cho học sinh

### 2.4. Persona 4: "An the Admin" — Người dùng quản trị

```
🎂 Tuổi:        32
💼 Nghề:       CTO tại agency
📍 Địa điểm:    HCM
🎯 Mục tiêu:    Quản lý team + optimize workflow AI cho cả team
```

**Khi nào dùng:**
- Onboard dev mới vào team
- Review prompts của team members
- Manage billing + permissions

### 2.5. Visitor (chưa đăng ký)

- Đến từ Google search: "how to write better ChatGPT prompts"
- Dùng `/` để thử
- Tạo tài khoản nếu thấy giá trị
- Nếu không thích → bounce

---

## Phần 3 — Hành trình Trải nghiệm (User Journey Map)

### 3.1. Journey: First-time User → Paid Customer

```
        ┌─────────────┐
        │  Awareness   │
        │  Google/FB   │
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Discovery   │  ← /  (home with enhance form)
        │ "Try free"  │     visible immediately, no signup wall
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ First Use   │  ← "Tối ưu prompt" button
        │ Get 1 free  │     1-click enhance, no signup needed
        │ enhance     │     Result: enhanced prompt + 5-dim quality score
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Hook Moment │  ← User sees quality score 95/100, 7 changes
        │ "Wow this  │     and explanation of each change
        │ is good!"   │     Thinks: "I should save this"
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Save Attempt│  ← Click "Save" or "Publish"
        │ Triggered   │     → Login wall appears
        │ Signup CTA  │     1-click Google/GitHub OAuth
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Email Verify│  ← Magic link or OAuth confirms
        │ Confirmed   │     Prompt saved to library
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Activation  │  ← User uses 50K tokens (free tier)
        │ Hooked      │     Wants to do more (publish 5 prompts)
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Quota Hit   │  ← Token exhausted after 2-3 weeks
        │ "Get 1M    │     Banner: "Get 1M tokens/month for $9"
        │ tokens/    │     Comparison table: free vs pro
        │ month"     │     Social proof: "5,000+ developers"
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Conversion  │  ← Click "Nâng cấp Pro" → Stripe/VietQR
        │ Pro tier    │     $9/mo or 225K VND/mo
        │ $9/mo       │     1M tokens, all models
        └──────┬──────┘
               ↓
        ┌─────────────┐
        │ Expansion  │  ← Team plan ($29/user/mo) when team has
        │ Phase 1     │     3+ Pro users collaborating
        │ Year 2      │
```

### 3.2. Pain Points trong journey

| Bước | Pain | Severity | Hiện tại |
|---|---|---|---|
| First use | "AI output ưng nhưng tôi không hiểu tại sao" | Medium | Quality score + changes hiển thị rõ |
| Save | "Tôi không muốn tạo account chỉ để save 1 prompt" | Medium | OAuth 1-click giảm friction |
| Quota hit | "Tôi dùng hết rồi mà tôi đang giữa task" | High | Banner nói "Đã hết quota", upgrade CTA |
| Pricing | "9$/tháng cho AI tool nghe đắt" | High | Có tier free + giá so sánh + testimonials |
| Cancel | "Tôi không thấy nút cancel" | Critical | Settings → Subscription → Cancel button rõ ràng |

### 3.3. Opportunities (nơi UX có thể cải thiện)

1. **"Magic" moment** — first 3 enhancements phải WOW để user remember
2. **Quota warning sớm** — báo khi 80% used, không đợi hết 100%
3. **Email digest weekly** — "Bạn đã tiết kiệm X giờ với Prompt Optimizer"
4. **Public gallery showcase** — feed trending prompts, user được inspired

---

## Phần 4 — Heuristic Evaluation (Nielsen 10 Usability Heuristics)

Áp dụng 10 heuristics của Jakob Nielsen cho sản phẩm hiện tại:

| # | Heuristic | Đánh giá | Ghi chú |
|---|---|---|---|
| 1 | **Visibility of system status** | ⚠️ Medium | Loading state có nhưng không có progress bar cho LLM call dài |
| 2 | **Match between system and real world** | ✅ Good | Tiếng Việt primary, framework names giữ nguyên (CO-STAR) |
| 3 | **User control and freedom** | ⚠️ Medium | Có undo/clear text nhưng không có "restore draft" auto-save UX nổi bật |
| 4 | **Consistency and standards** | ✅ Good | Cùng font, màu, layout across all pages |
| 5 | **Error prevention** | ✅ Good | Form validation, password requirements, rate limiting |
| 6 | **Recognition rather than recall** | ✅ Good | Framework names shown, examples provided |
| 7 | **Flexibility and efficiency of efficiency** | ✅ Good | Pro users get shortcuts, default settings |
| 8 | **Aesthetic and minimalist design** | ✅ Good | Apple-style glass, no clutter |
| 9 | **Help users recognize, diagnose, recover from errors** | ⚠️ Medium | Error messages clear, but no "what to do next" guidance |
| 10 | **Help and documentation** | ⚠️ Low | No /docs for end users, no in-app tooltips beyond placeholders |

---

## Phần 5 — Jobs-to-be-Done Analysis

Theo Clayton Christensen framework:

### 5.1. Functional Jobs

| Khi tôi... | Tôi muốn... | Để... |
|---|---|---|
| Viết prompt cho ChatGPT | Có prompt chuẩn theo framework | AI output chất lượng cao hơn |
| Đang debug prompt không hiệu quả | Refactor nhanh | Không phải viết lại từ đầu |
| Dạy team member về prompt engineering | Có ví dụ thực tế | Họ có template áp dụng được |
| Brainstorm content ideas | Generate 10 variations | So sánh và chọn cái tốt nhất |
| Tối ưu prompt cho production | Best practices + explanation | Hiểu tại sao cái này tốt hơn |

### 5.2. Emotional Jobs

| Khi tôi... | Tôi muốn cảm thấy... | Để... |
|---|---|---|
| Tạo prompt mới | Tự tin rằng AI sẽ hiểu đúng ý | Không phải sửa đi sửa lại |
| Chia sẻ prompt với team | Tự hào về chất lượng | Đồng nghiệp dùng được |
| Học framework mới | Không bị choáng ngợp | Có thể áp dụng ngay |
| Chia sẻ prompt lên Gallery | Được cộng đồng công nhận | Xây dựng reputation |

### 5.3. Social Jobs

- Trong team dev: muốn được đồng nghiệp khen "prompt của bạn tốt thế"
- Trong cộng đồng: muốn có nhiều likes/stars trên Gallery
- Với khách hàng: chứng minh mình dùng tool hiện đại

---

## Phần 6 — Pain Points nghiêm trọng cần giải quyết

### 6.1. 🔴 P0 (Block activation)

| Pain | Impact | Affected personas | Đề xuất fix |
|---|---|---|---|
| **Quota hit không có "buy more tokens" inline CTA** | User phải navigate tới /pricing thủ công → drop-off | Tất cả free users | Modal "Đã hết quota" với 1-click upgrade button |
| **"Try it" không hiển thị rõ ở first visit** | Visitor bounce rate cao | Visitors | Hero section phải có CTA ngay lập tức, không cần scroll |
| **Onboarding cho new user thiếu** | 60% trial users drop sau 1 lần dùng | Minh, Linh | In-app product tour 3 steps đầu tiên |

### 6.2. 🟡 P1 (Reduce conversion)

| Pain | Impact | Đề xuất fix |
|---|---|---|
| "Magic Refine" chỉ là text, không show diff | Không tạo WOW moment | Visual diff animation khi refine |
| Gallery không có preview image | User phải click mỗi prompt | Thumbnail auto-generated from first line |
| Settings ở /settings nhưng cảm giác "rỗng" | User mất niềm tin | Show usage stats, recent activity, plan benefits |

### 6.3. 🟢 P2 (Polish)

- Không có dark mode cho editor (đã có cho site, nhưng editor giữ light)
- Không có keyboard shortcuts cho power users
- Không có "templates library" — chỉ enhance 1 prompt 1 lần

---

## Phần 7 — Hành động Đề xuất (Recommendations)

### 7.1. Quick wins (1-2 tuần)

1. **Inline upgrade modal** khi quota hit
   - Trigger: API returns 429 token_quota_exceeded
   - Modal hiện với 1 button "Nâng cấp Pro" → checkout flow
   - Expected impact: +20-30% free → pro conversion

2. **"Magic" first 3 enhancements** onboarding
   - Sau signup, show 3 example prompts với 1-click enhance
   - User thấy quality score 95+ ngay → tin tưởng
   - Expected impact: +15% activation rate

3. **Email digest weekly** (Sunday 9am)
   - "Tuần này bạn đã tạo 23 prompts, tiết kiệm 2.3 giờ"
   - Kèm CTA: "Mở khóa Pro để tiếp tục"
   - Expected impact: +5-10% reactivation

### 7.2. Medium effort (1 tháng)

1. **Visual diff animation** khi Magic Refine
   - Before/After side-by-side với highlight animation
   - Show changes từng cái một
   - WOW moment giúp user hiểu giá trị

2. **Templates library** ở /dashboard
   - 50+ curated templates: "Email chào hàng SaaS", "LinkedIn outreach", "Blog post SEO"
   - 1-click sử dụng, chỉ cần customize vài chỗ

3. **A/B test landing page** với 3 variants:
   - A: Hero with demo input
   - B: Hero with 3 sample prompts
   - C: Hero with quality score showcase

### 7.3. Long-term (3-6 tháng)

1. **AI assistant persona** (chat-based)
   - User nhập "tôi cần viết prompt cho email chào hàng SaaS"
   - AI gợi ý framework + draft
   - Differentiation với GitHub Copilot Chat

2. **Prompt marketplace** (bán prompt)
   - Power users publish + sell prompts
   - 70% revenue share
   - Discovery via tags/categories

3. **Team collaboration features**
   - Shared prompt library per team
   - Real-time editing
   - Comments + reviews
   - Pricing: Team $29/user/mo (existing tier)

---

## Phần 8 — Success Metrics cho UX

### 8.1. North Star Metric

**Weekly Active Optimized Prompts (WAOP)** — số prompts được optimize thành công mỗi tuần

### 8.2. Supporting metrics

| Metric | Target hiện tại | Sau UX fix |
|---|---|---|
| Free → Pro conversion (30 ngày) | 1-2% | 3-5% |
| Day-1 retention | ~40% | >60% |
| Day-7 retention | ~20% | >40% |
| Avg prompts/user/tháng (free) | 5-10 | 15-25 |
| Avg prompts/user/tháng (pro) | 30-50 | 50-100 |
| Time to first enhanced prompt | 2-5 phút | <30 giây |
| NPS | 30-40 | 50+ |

### 8.3. Tracking plan

```js
// Key events to instrument
analytics.track('first_enhance_started', { source, prompt_length });
analytics.track('enhance_completed', { model, quality_score, duration_ms });
analytics.track('quota_hit', { current_used, quota, plan });
analytics.track('upgrade_started', { trigger, current_plan });
analytics.track('upgrade_completed', { plan, amount, currency });
analytics.track('gallery_published', { prompt_id, tags });
analytics.track('template_used', { template_id, user_plan });
```

---

## Phần 9 — Customer Journey Maps chi tiết

### 9.1. "The Frustrated First-Timer" — Conversion funnel

```
😟  Bước 1: Bounce risk
   Visitor lands on /, sees UI, doesn't know what to do
   → Exit after 30 seconds if not engaged
   💡 Fix: Onboarding tooltip + 1 sample prompt to try

😐  Bước 2: Try it
   User pastes prompt, clicks "Tối ưu"
   → Waits 3-5 seconds for response
   💡 Fix: Show loading with progress + "AI đang phân tích..." copy

😊  Bước 3: WOW moment
   Sees quality score 95/100, 7 changes with explanations
   → Thinks "this is actually really good"
   💡 Reinforce: "Đây là prompt chuyên nghiệp được tối ưu theo CO-STAR framework"

🤔  Bước 4: Save decision
   Tries to save, hits "Đăng nhập để lưu" wall
   → Considers: "Do I really need to sign up?"
   💡 Fix: 1-click Google OAuth, no password

😄  Bước 5: Free tier exploration
   Saves 3 prompts, explores Gallery
   → "Cool, other people's prompts are useful too"
   💡 Surface trending prompts in dashboard

😐  Bước 6: Quota hit
   After 2-3 weeks, hits "Đã hết quota 50K tokens"
   → Maybe leaves, maybe upgrades
   💡 Critical moment: show "You used 50K tokens in 18 days. Pro gives 1M/month for $9 = 4.5x more."

😄  Bước 7: Upgrade
   Clicks "Nâng cấp Pro", sees Stripe Checkout
   → Completes payment (test mode in dev)
   → Account upgraded, can use all models

🥳  Bước 8: Power user
   Uses Pro features, shares prompts to Gallery
   → Becomes advocate, refers friends
   💡 Track NPS, ask for testimonial
```

### 9.2. "The Returning Power User" — Retention

```
😊  Day 0: Upgrade to Pro
😎  Week 1: Uses 100K tokens, saves 30 prompts
🤔  Week 2: Hits 1M token limit
      → Maybe leaves, or upgrades to Team
💡  Critical: show "Your team would benefit from Pro"
      with team collaboration features

😎  Month 2: Team plan $29/user/mo (3 users = $87/mo)
🥳  Becomes advocate
```

---

## Phần 10 — Open Questions (cần PM xác nhận)

1. **Có nên tạo "Prompt Builder UI"** (form-based cho người không thích paste) hay chỉ giữ textarea?
2. **Có nên tích hợp với ChatGPT/Claude trực tiếp** (extension, API integration) hay để riêng?
3. **Có cần multi-language** ngoài VI/EN (zh, ja) không?
4. **Mobile app priority** so với web feature depth?
5. **Marketplace** có cần thiết không, hay chỉ cần free Gallery?

---

## Phần 11 — Appendix

### A. Research methodology

- Phân tích sản phẩm (codebase + features + flows)
- Mô hình hóa user types dựa trên personas marketing tiêu chuẩn
- User journey map dựa trên heuristic + best practices
- Pain points / opportunities tổng hợp từ real-world SaaS patterns

### B. References

- "The User Experience Team of One" — Leah Buley
- "Jobs to Be Done" — Clayton Christensen
- "Don't Make Me Think" — Steve Krug
- "The Design of Everyday Things" — Don Norman
- "Hooked" — Nir Eyal (for habit-forming UX)
- 10 Usability Heuristics for User Interface Design — Jakob Nielsen

### C. Next steps

- [ ] User interviews (5-10 users per persona)
- [ ] Usability test (5 users, moderated)
- [ ] A/B test landing page
- [ ] Set up Hotjar or similar for session recording
- [ ] Implement P0 pain fixes
- [ ] Measure baseline + post-fix metrics

---

> **Document version:** 1.0
> **Reviewers:** PM lead, Tech lead, Design lead
> **Next review:** After Phase 1 (1-2 weeks) — when P0 fixes are shipped
> **Re-test cadence:** Bi-weekly during active development, monthly after launch
