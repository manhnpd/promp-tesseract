# ERD Diagrams — Rendered Images

Pre-rendered PNG + SVG outputs của tất cả Mermaid blocks trong `../01-erd.md`. Cập nhật ngày 8 tháng 7, 2026.

## Files

| Diagram | PNG | SVG | Nguồn Mermaid |
|---|---|---|---|
| Conceptual ERD (8 entities, quan hệ) | `conceptual-erd.png` (103 KB) | `conceptual-erd.svg` | `conceptual.mmd` |
| Logical ERD (full attributes + indexes) | `logical-erd.png` (77 KB) | `logical-erd.svg` | `logical.mmd` |
| Storage growth chart | `storage-growth.png` (26 KB) | `storage-growth.svg` | `storage-growth.mmd` |
| Migration history (gitGraph) | `migration-history.png` (11 KB) | `migration-history.svg` | `migrations.mmd` |

## Sử dụng

- **Trong README/docs**: embed bằng `![](conceptual-erd.png)` (PNG) hoặc `<img src="conceptual-erd.svg">` (SVG, scale tốt hơn)
- **Trong presentation**: dùng PNG — render ở 2x scale đã đủ nét cho slide
- **Trong docs/wiki có zoom**: dùng SVG

## Regenerate

Nếu schema thay đổi, regenerate bằng:

```bash
cd docs/database/diagrams
node regenerate.js     # clean .mmd sources
mmdc -i conceptual.mmd -o conceptual-erd.png -b white
mmdc -i logical.mmd -o logical-erd.png -b white
mmdc -i storage-growth.mmd -o storage-growth.png -b white
mmdc -i migrations.mmd -o migration-history.png -b white
```

`mmdc` cài qua: `npm install -g @mermaid-js/mermaid-cli` (cần Chromium qua puppeteer).

## Lưu ý về Mermaid v11 syntax

File `regenerate.js` chứa các transform cần thiết để .mmd render được trên Mermaid 11+:

- Thay `PK_FK` → `FK` (v11 không accept combined marker)
- Trong junction tables (nhiều cột PK), giữ PK chỉ ở cột đầu, các cột sau chỉ giữ `FK`
- Loại bỏ pseudo-attribute `__index__`, `__unique__`, `__primary_key__` (chỉ là hint cho reader, không phải cú pháp)
- Loại bỏ quoted comments `"..."` trên attribute lines (v11 parser lỗi)

Các thông tin index/unique/PK hint vẫn có trong `../01-erd.md` (Markdown gốc) — chỉ .mmd render bị strip.