# Code Review — Gỡ hiệu ứng tilt ở trang chi tiết template

- **Commit:** `1424dd2` — *Remove pointer-tilt effect from template detail page*
- **Ngày review:** 2026-07-16
- **Reviewer:** Claude Code
- **Phạm vi:** `src/components/templates/detail/index.tsx`, `src/components/templates/detail/useHologramTilt.ts` (deleted), `CLAUDE.md`

---

## Tóm tắt chung

Thay đổi gỡ bỏ hoàn toàn hiệu ứng tilt 3D theo con trỏ ở modal chi tiết template: xoá hook `useHologramTilt`, biến `cardRef`/`tilt`/`light`, các inline style `transform`/`perspective`/`transformStyle`, và lớp glare `radial-gradient` đi kèm. Đây là một thao tác gỡ tính năng gọn gàng, đồng thời loại bỏ được một `pointermove` listener + vòng lặp `requestAnimationFrame`.

## Điểm mạnh

- **Gỡ triệt để, không để lại tham chiếu chết.** Import, file hook, `cardRef`, cả `perspective` wrapper lẫn div glare đều được xoá cùng lúc — `tsc --noEmit` sạch, không còn symbol mồ côi (điểm này sửa được cái `ref={cardRef}` từng làm file lỗi).
- **Tốt cho hiệu suất và accessibility.** Bỏ listener `pointermove` + rAF loop giảm việc trên main thread; đồng thời loại một chuyển động phản hồi chuột vốn có thể gây khó chịu cho người nhạy cảm với motion.
- **Dọn cả `perspective: '1400px'` ở wrapper** — style này chỉ tồn tại để phục vụ tilt 3D, giữ lại sẽ thành rác.

## Đề xuất cải tiến

### P0: Khẩn cấp
Không có. Không phát hiện lỗi nghiêm trọng hay vấn đề bảo mật.

### P1: Quan trọng
Không có vấn đề bắt buộc về thiết kế/hiệu suất.

### P2: Không bắt buộc

**1. Tách commit theo mối quan tâm**
- **Vị trí:** commit `1424dd2` (tổng thể)
- **Ví dụ:**
  ```
  commit 1: refactor(templates): remove pointer-tilt effect
  commit 2: docs: refresh CLAUDE.md
  ```
- **Lý do:** Commit đang trộn hai mối quan tâm không liên quan (gỡ hiệu ứng UI + cập nhật `CLAUDE.md`); tách ra giúp lịch sử git dễ revert/truy vết hơn.

**2. Xem lại class `cursor-default`**
- **Vị trí:** `src/components/templates/detail/index.tsx:135`
- **Ví dụ:**
  ```tsx
  <div className="relative cursor-default rounded-2xl animate-docIn">
  ```
- **Lý do:** Class `cursor-default` trước đây đi kèm vùng tương tác tilt; giờ card đã tĩnh nên nó không còn ý nghĩa rõ ràng — cân nhắc bỏ (giữ lại cũng vô hại).

**3. Soát keyframe CSS còn sót**
- **Vị trí:** `src/components/templates/detail/index.tsx` (khối `<style jsx global>`)
- **Ví dụ:** kiểm tra `holoFloat`, `borderShift`, `gradientShift` xem còn dùng không.
- **Lý do:** `holoFloat` vẫn được `TemplateHeader.tsx` dùng nên **giữ đúng**, nhưng nên soát nhanh các keyframe còn lại để tránh CSS chết tích tụ sau khi gỡ tính năng.

## Câu hỏi làm rõ

- Bạn gỡ tilt vì lý do **hiệu suất**, **accessibility (reduced-motion)**, hay đơn thuần là **quyết định thiết kế**? Câu trả lời ảnh hưởng tới việc có nên xem lại các animation liên tục còn lại (`holoSpin`, `meshA/B/C`, `scanLine`, `grainShift`) hay không.
- Hiệu ứng trôi nhẹ `holoFloat` trên icon ở `TemplateHeader` có nên gỡ luôn để đồng bộ cảm giác "tĩnh", hay muốn giữ lại một chút chuyển động?

## Kết luận

**APPROVE** — thay đổi đúng mục tiêu, sạch, đã qua typecheck/lint và không để lại tham chiếu chết. Các điểm P2 chỉ mang tính dọn dẹp, không cản trở việc merge (commit này cũng đã được deploy và push).
