import type { Metadata } from "next"
import { DM_Sans, JetBrains_Mono } from "next/font/google"
import "./globals.css"

const dmSans = DM_Sans({ subsets: ["latin"], variable: "--font-sans" })
const jetbrains = JetBrains_Mono({ subsets: ["latin"], variable: "--font-mono" })

export const metadata: Metadata = {
  title: "DocsAI — 和你的文档对话",
  description: "上传文档，立即提问，AI 精准引用原文回答",
}

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className={`${dmSans.variable} ${jetbrains.variable} font-sans bg-paper text-ink antialiased`}>
        {children}
      </body>
    </html>
  )
}
