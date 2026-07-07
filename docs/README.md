# Prompt Optimizer — Documentation

> Tài liệu tổng hợp cho dự án Prompt Optimizer.
> **Cập nhật:** 2026-07-07 · **Owner:** PM lead + Tech lead

## Cấu trúc

```
docs/
├── README.md                       ← bạn đang ở đây (index)
│
├── architecture/                   ← Tài liệu kiến trúc & overview
│   └── 01-overview.md              ← Project overview, ERD mô tả, FR/NFR
│
├── database/                       ← Tài liệu cơ sở dữ liệu
│   ├── 01-erd.md                   ← ERD với Mermaid diagrams
│   └── 02-schema.md                ← DDL reference (raw SQL)
│
├── api/                            ← (reserved) API reference, OpenAPI, sequence diagrams
│
├── guides/                         ← (reserved) how-to guides cho dev
│
└── decisions/                      ← Architecture Decision Log (ADL)
    └── 001-accountmenu-rebuild.md  ← Example: rebuild panel với single-layer glass
```

## Quick links

### Cho PM / Stakeholder
- 📄 [Project Overview](./architecture/01-overview.md) — mục đích, phạm vi, lợi ích
- 📄 [ERD](./database/01-erd.md) — sơ đồ quan hệ + diagrams

### Cho Dev mới onboard
- 📄 [Project Overview § 2.2 Mô tả](./architecture/01-overview.md) — tech stack
- 📄 [Schema DDL](./database/02-schema.md) — raw SQL schema
- 📄 [ERD](./database/01-erd.md) — sơ đồ quan hệ với Mermaid

### Cho Dev đang làm việc
- 📄 [ERD — Query patterns](./database/01-erd.md#7-query-patterns-index) — câu SQL thường gặp
- 📄 [Schema DDL — Indexes](./database/02-schema.md) — indexes cho từng bảng

### Cho kiến trúc sư / Tech lead
- 📄 [Architecture Overview § 3.3 System Architecture](./architecture/01-overview.md) — diagram
- 📄 [Decisions ADL](./decisions/) — lý do tại sao code là như vậy

## Quy trình cập nhật

| Loại thay đổi | File cần update | Người chịu trách nhiệm |
|---|---|---|
| Thêm/sửa bảng DB | `database/01-erd.md` + `02-schema.md` | Tech lead |
| Thêm FR/NFR | `architecture/01-overview.md` § 2.3, 2.4 | PM lead |
| Thay đổi kiến trúc | `architecture/01-overview.md` + `decisions/00N-*.md` | Tech lead |
| Đổi pricing/plan | `architecture/01-overview.md` § 2.2 | PM lead |
| Đổi API | `api/*.md` (when created) | Backend dev |

## Review cadence

- Mỗi sprint (2 tuần): PM + tech lead review docs
- Mỗi major release: full doc review
- Khi có breaking change: update ngay trong cùng PR

## Contributing

Khi update docs:
1. Sửa file trong branch riêng
2. Mở PR với title `docs: <mô tả ngắn>`
3. Tag reviewer là owner của file đó (xem header comment ở mỗi file)
4. Merge sau khi được approve
5. CI check: link không broken, Mermaid syntax valid

## Liên hệ

- PM lead: tài liệu product, scope, requirements
- Tech lead: tài liệu technical, ERD, schema
- Dev: cập nhật docs khi thay đổi code liên quan
