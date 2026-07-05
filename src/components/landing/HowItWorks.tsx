const STEPS = [
  { n: '01', title: 'Paste prompt của bạn', desc: 'Càng ngắn càng tốt — chỉ cần 1 dòng' },
  { n: '02', title: 'Chọn cách tối ưu', desc: 'Framework, mức độ thay đổi, ngôn ngữ, model AI' },
  { n: '03', title: 'Nhận prompt hoàn chỉnh', desc: 'Cùng giải thích + diff + điểm chất lượng' },
];

export function HowItWorks() {
  return (
    <section id="how" className="border-b border-border/40 bg-secondary/30">
      <div className="mx-auto max-w-6xl px-4 py-20">
        <div className="mx-auto max-w-2xl text-center">
          <h2 className="text-3xl font-bold tracking-tight sm:text-4xl">
            3 bước đơn giản
          </h2>
        </div>
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {STEPS.map(({ n, title, desc }) => (
            <div key={n} className="relative rounded-2xl border border-border bg-card p-6">
              <span className="text-5xl font-bold text-primary/20">{n}</span>
              <h3 className="mt-3 font-semibold">{title}</h3>
              <p className="mt-1 text-sm text-muted-foreground">{desc}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
