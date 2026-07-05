import {
  Wand2,
  GitCompareArrows,
  GraduationCap,
  Layers,
  ShieldCheck,
  Languages,
} from 'lucide-react';

const FEATURES = [
  {
    icon: Wand2,
    title: 'AI Enhance Engine',
    desc: 'Áp dụng CO-STAR, CRISPE, RISEN — biến prompt mơ hồ thành prompt có vai trò, ngữ cảnh, format rõ ràng.',
  },
  {
    icon: GitCompareArrows,
    title: 'Diff trực quan',
    desc: 'Xem chính xác từng dòng thay đổi. Dễ học, dễ tin tưởng.',
  },
  {
    icon: GraduationCap,
    title: 'Giải thích thay đổi',
    desc: 'Mỗi thay đổi đều có lý do — bạn không chỉ nhận prompt tốt, mà còn hiểu vì sao.',
  },
  {
    icon: Layers,
    title: 'Đa framework',
    desc: 'Chọn CO-STAR (mặc định), CRISPE, RISEN, APE hoặc để AI tự chọn.',
  },
  {
    icon: Languages,
    title: 'Đa ngôn ngữ',
    desc: 'Tối ưu prompt tiếng Việt hay tiếng Anh — AI tự thích nghi.',
  },
  {
    icon: ShieldCheck,
    title: 'Miễn phí, an toàn',
    desc: 'Không đăng nhập. Cảnh báo nếu prompt chứa API key hoặc PII.',
  },
];

export function Features() {
  return (
    <section id="features" className="border-b border-border/40">
      <div className="mx-auto max-w-6xl px-4 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            Mọi thứ bạn cần để viết prompt tốt hơn
          </h2>
          <p className="mt-3 text-muted-foreground">
            Không cần học lý thuyết — chỉ cần dán prompt và bấm nút.
          </p>
        </div>

        <div className="mt-12 grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {FEATURES.map(({ icon: Icon, title, desc }) => (
            <div
              key={title}
              className="group rounded-2xl border border-border bg-card/50 p-6 transition hover:border-primary/40 hover:shadow-lg"
            >
              <div className="mb-4 inline-flex h-10 w-10 items-center justify-center rounded-lg bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground transition">
                <Icon className="h-5 w-5" />
              </div>
              <h3 className="font-semibold">{title}</h3>
              <p className="mt-2 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
