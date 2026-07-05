# ✨ Prompt Optimizer

> Từ prompt sơ sài → prompt production-ready. Miễn phí, không cần đăng nhập.

Paste prompt ngắn gọn của bạn, AI sẽ phân tích, áp dụng framework (CO-STAR, CRISPE, RISEN, APE) và viết lại thành prompt chi tiết cho **Claude**, **ChatGPT** hay **Gemini**, kèm:

- 📊 **Quality Score** — radar chart 5 chiều
- 🔍 **Diff visual** — xem chính xác dòng nào đã thay đổi
- 💡 **Giải thích thay đổi** — biết vì sao
- ⚗️ **Test trực tiếp** — gửi tới model xem kết quả thật

## 🚀 Quick Start

```bash
# 1. Cài dependencies
npm install

# 2. Copy env và điền ít nhất 1 API key
cp .env.example .env.local

# 3. Dev
npm run dev
```

Mở [http://localhost:3000](http://localhost:3000).

## 🔑 API Keys

Cần **ít nhất 1** trong 3:

| Provider | Biến môi trường | Lấy ở đâu |
|---|---|---|
| Anthropic (Claude) | `ANTHROPIC_API_KEY` | https://console.anthropic.com |
| OpenAI (GPT) | `OPENAI_API_KEY` | https://platform.openai.com/api-keys |
| Google (Gemini) | `GOOGLE_GENERATIVE_AI_API_KEY` | https://aistudio.google.com/app/apikey |

App tự chọn provider khả dụng + có fallback nếu 1 cái lỗi.

## 📂 Cấu trúc dự án

```
src/
├── app/
│   ├── api/
│   │   ├── enhance/route.ts   ← Core API (POST)
│   │   └── test/route.ts      ← Test API (POST)
│   ├── layout.tsx
│   ├── page.tsx
│   └── globals.css
├── components/
│   ├── EnhanceWorkspace.tsx   ← Orchestrator + history
│   ├── enhance/
│   │   ├── EnhanceForm.tsx
│   │   ├── EnhanceControls.tsx
│   │   ├── EnhanceResult.tsx
│   │   ├── DiffView.tsx
│   │   ├── ExplainPanel.tsx
│   │   ├── QualityScore.tsx
│   │   ├── TestButton.tsx
│   │   └── Select.tsx         ← Button / Select / Card / Badge
│   └── landing/
│       ├── Header.tsx
│       ├── Hero.tsx
│       ├── Features.tsx
│       ├── HowItWorks.tsx
│       └── Footer.tsx
└── lib/
    ├── ai/
    │   ├── claude.ts          ← Anthropic SDK
    │   ├── openai.ts          ← OpenAI SDK
    │   ├── gemini.ts          ← Google SDK
    │   └── provider.ts        ← Fallback logic
    ├── prompts/
    │   └── enhance-system.ts  ← System prompt + JSON parser
    ├── cache.ts               ← In-memory response cache
    ├── ratelimit.ts           ← IP rate limit + PII detector
    ├── types.ts               ← Shared TypeScript types
    └── utils.ts               ← cn(), hash, estimateTokens…
```

## 🛡️ Bảo vệ chi phí (vì free!)

| Cơ chế | Mặc định |
|---|---|
| Rate limit / IP / 24h | 15 lần enhance + 20 lần test |
| Caching theo hash prompt | 24h trong RAM |
| Max input chars | 4.000 |
| PII / API key warning | Header `X-Sensitive-Warning` |
| Fallback giữa providers | Tự động nếu 1 cái lỗi |

## 🧪 Scripts

```bash
npm run dev         # Dev server
npm run build       # Build production
npm run start       # Run production
npm run lint        # ESLint
npm run typecheck   # TypeScript check
```

## 🗺️ Roadmap

Xem `/tasks` trong session để theo dõi. MVP hiện tại bao gồm:

✅ Enhance Engine (CO-STAR/CRISPE/RISEN/APE)
✅ Diff + Explain + Quality Score
✅ Multi-model + fallback
✅ Test trực tiếp
✅ Rate limit + cache
✅ History (localStorage)
🚧 SEO landing pages
🚧 Chrome extension
🚧 Prompt Chaining
🚧 Batch Enhance (CSV/TXT)

## 📄 License

MIT — dùng thoải mái.
