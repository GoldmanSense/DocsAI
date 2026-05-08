"use client"
import { useState } from "react"
import Link from "next/link"
import { useAuth } from "@/store/auth"

export default function Signup() {
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [msg, setMsg] = useState("")
  const [error, setError] = useState("")
  const [loading, setLoading] = useState(false)
  const { signup } = useAuth()

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    if (password.length < 6) { setError("密码至少 6 位"); return }
    setError(""); setLoading(true)
    try {
      const message = await signup(email, password)
      setMsg(message)
    } catch (err: any) {
      setError(err.response?.data?.detail || "注册失败")
    } finally {
      setLoading(false)
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-sm">
        <div className="text-center mb-8">
          <Link href="/" className="font-semibold text-xl">DocsAI</Link>
          <p className="text-ink-muted text-sm mt-2">创建免费账号</p>
        </div>
        {msg ? (
          <div className="card text-center">
            <div className="text-3xl mb-3">📬</div>
            <h2 className="font-semibold mb-2">验证邮件已发送</h2>
            <p className="text-sm text-ink-muted">{msg}</p>
            <Link href="/login" className="btn-primary mt-4 justify-center w-full">去登录</Link>
          </div>
        ) : (
          <form onSubmit={submit} className="card space-y-4">
            {error && <div className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{error}</div>}
            <div>
              <label className="text-sm font-medium mb-1 block">邮箱</label>
              <input className="input" type="email" value={email} onChange={e => setEmail(e.target.value)} required placeholder="you@example.com" />
            </div>
            <div>
              <label className="text-sm font-medium mb-1 block">密码（至少 6 位）</label>
              <input className="input" type="password" value={password} onChange={e => setPassword(e.target.value)} required placeholder="••••••••" />
            </div>
            <button type="submit" disabled={loading} className="btn-primary w-full justify-center">
              {loading ? "注册中..." : "免费注册"}
            </button>
          </form>
        )}
        <p className="text-center text-sm text-ink-muted mt-4">
          已有账号？<Link href="/login" className="text-accent hover:underline">登录</Link>
        </p>
      </div>
    </div>
  )
}
