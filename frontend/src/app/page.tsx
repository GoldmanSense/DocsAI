"use client"
import Link from "next/link"
import { FileText, MessageSquare, Zap, Shield } from "lucide-react"

export default function Home() {
  return (
    <div className="min-h-screen flex flex-col">
      {/* Nav */}
      <nav className="flex items-center justify-between px-8 py-4 border-b border-paper-3 bg-white/80 backdrop-blur sticky top-0 z-10">
        <span className="font-semibold text-lg tracking-tight">DocsAI</span>
        <div className="flex items-center gap-3">
          <Link href="/login" className="btn-ghost">登录</Link>
          <Link href="/signup" className="btn-primary">免费开始</Link>
        </div>
      </nav>

      {/* Hero */}
      <main className="flex-1 flex flex-col items-center justify-center px-6 py-24 text-center">
        <div className="inline-flex items-center gap-2 px-3 py-1.5 bg-accent-light text-accent text-xs font-medium rounded-full mb-8">
          <Zap size={12} /> 基于 Claude AI · 精准引用原文
        </div>
        <h1 className="text-5xl font-bold tracking-tight leading-tight mb-6 max-w-2xl">
          上传文档，<br />
          <span className="text-accent">立即和它对话</span>
        </h1>
        <p className="text-ink-muted text-lg max-w-md mb-10 leading-relaxed">
          上传 PDF、Word、TXT，AI 自动建立知识库，每次回答都精确引用原文段落。
        </p>
        <Link href="/signup" className="btn-primary text-base px-6 py-3">
          免费试用 · 无需信用卡
        </Link>

        {/* Features */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mt-24 w-full max-w-3xl text-left">
          {[
            { icon: FileText, title: "多格式支持", desc: "PDF、TXT、Markdown，自动解析提取文字内容" },
            { icon: MessageSquare, title: "精准引用", desc: "每个答案附带原文来源，有据可查" },
            { icon: Shield, title: "数据安全", desc: "文档仅属于你，行级安全隔离，不会泄露" },
          ].map(({ icon: Icon, title, desc }) => (
            <div key={title} className="card">
              <div className="w-9 h-9 bg-accent-light rounded-lg flex items-center justify-center mb-3">
                <Icon size={18} className="text-accent" />
              </div>
              <h3 className="font-semibold mb-1">{title}</h3>
              <p className="text-sm text-ink-muted leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </main>

      {/* Pricing preview */}
      <section className="py-16 px-6 bg-paper-2 text-center">
        <h2 className="text-2xl font-bold mb-2">简单透明的定价</h2>
        <p className="text-ink-muted mb-10">按月订阅，随时取消</p>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-5 max-w-3xl mx-auto text-left">
          {[
            { name: "免费版", price: "¥0", desc: "3 个文档 · 30 次/月", highlight: false },
            { name: "专业版", price: "¥59", desc: "30 个文档 · 500 次/月", highlight: true },
            { name: "团队版", price: "¥199", desc: "无限文档 · 3000 次/月", highlight: false },
          ].map((p) => (
            <div key={p.name} className={`card ${p.highlight ? "border-accent ring-1 ring-accent/20" : ""}`}>
              {p.highlight && <div className="text-xs text-accent font-medium mb-2">最受欢迎</div>}
              <div className="font-semibold mb-1">{p.name}</div>
              <div className="text-2xl font-bold mb-1">{p.price}<span className="text-sm font-normal text-ink-muted">/月</span></div>
              <div className="text-sm text-ink-muted">{p.desc}</div>
            </div>
          ))}
        </div>
      </section>

      <footer className="text-center py-6 text-xs text-ink-faint border-t border-paper-3">
        © 2025 DocsAI · 由 Claude AI 驱动
      </footer>
    </div>
  )
}
