"use client"
import { useEffect, useState, useRef, useCallback } from "react"
import { useRouter } from "next/navigation"
import { useAuth } from "@/store/auth"
import api from "@/lib/api"
import { useDropzone } from "react-dropzone"
import ReactMarkdown from "react-markdown"
import { Upload, FileText, Trash2, Send, LogOut, MessageSquare, Plus, ChevronRight, Loader2, X } from "lucide-react"
import clsx from "clsx"

interface Doc { id: string; name: string; status: string; chunk_count: number; created_at: string }
interface Message { id?: string; role: "user" | "assistant"; content: string; sources?: any[] }
interface Conversation { id: string; title: string; updated_at: string }

const PLAN_LABELS: Record<string, string> = { free: "免费版", pro: "专业版", team: "团队版" }

export default function Dashboard() {
  const { user, profile, loading, fetchMe, logout } = useAuth()
  const router = useRouter()

  const [docs, setDocs] = useState<Doc[]>([])
  const [convos, setConvos] = useState<Conversation[]>([])
  const [messages, setMessages] = useState<Message[]>([])
  const [convId, setConvId] = useState<string | null>(null)
  const [question, setQuestion] = useState("")
  const [streaming, setStreaming] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [uploadError, setUploadError] = useState("")
  const [selectedDocs, setSelectedDocs] = useState<string[]>([])
  const [tab, setTab] = useState<"chat" | "docs">("chat")
  const bottomRef = useRef<HTMLDivElement>(null)

  useEffect(() => { fetchMe() }, [])
  useEffect(() => {
    if (!loading && !user) router.push("/login")
  }, [loading, user])

  useEffect(() => {
    if (user) { loadDocs(); loadConvos() }
  }, [user])

  useEffect(() => { bottomRef.current?.scrollIntoView({ behavior: "smooth" }) }, [messages])

  async function loadDocs() {
    try { const r = await api.get("/api/documents/"); setDocs(r.data) } catch {}
  }
  async function loadConvos() {
    try { const r = await api.get("/api/chat/conversations"); setConvos(r.data) } catch {}
  }
  async function loadMessages(cid: string) {
    try {
      const r = await api.get(`/api/chat/conversations/${cid}/messages`)
      setMessages(r.data)
      setConvId(cid)
    } catch {}
  }

  const onDrop = useCallback(async (files: File[]) => {
    if (!files.length) return
    setUploading(true); setUploadError("")
    for (const file of files) {
      const form = new FormData(); form.append("file", file)
      try {
        await api.post("/api/documents/upload", form, { headers: { "Content-Type": "multipart/form-data" } })
      } catch (e: any) {
        setUploadError(e.response?.data?.detail || "上传失败")
      }
    }
    setUploading(false); loadDocs()
  }, [])

  const { getRootProps, getInputProps, isDragActive } = useDropzone({ onDrop, accept: { "application/pdf": [], "text/plain": [], "text/markdown": [] }, disabled: uploading })

  async function deleteDoc(id: string) {
    await api.delete(`/api/documents/${id}`); loadDocs()
    setSelectedDocs(d => d.filter(x => x !== id))
  }

  async function sendQuestion() {
    if (!question.trim() || streaming) return
    const q = question.trim(); setQuestion("")
    setMessages(m => [...m, { role: "user", content: q }])
    setStreaming(true)
    let aiMsg = ""
    const aiIdx = messages.length + 1

    try {
      const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/chat/ask`, {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("access_token")}` },
        body: JSON.stringify({ question: q, conversation_id: convId, doc_ids: selectedDocs.length ? selectedDocs : null })
      })
      const reader = res.body!.getReader(); const decoder = new TextDecoder()
      setMessages(m => [...m, { role: "assistant", content: "" }])
      while (true) {
        const { done, value } = await reader.read(); if (done) break
        const lines = decoder.decode(value).split("\n").filter(l => l.startsWith("data:"))
        for (const line of lines) {
          const data = JSON.parse(line.slice(5))
          if (data.type === "conv_id") { setConvId(data.conv_id); loadConvos() }
          if (data.type === "text") {
            aiMsg += data.text
            setMessages(m => m.map((msg, i) => i === m.length - 1 ? { ...msg, content: aiMsg } : msg))
          }
          if (data.type === "done") {
            setMessages(m => m.map((msg, i) => i === m.length - 1 ? { ...msg, sources: data.sources } : msg))
          }
        }
      }
    } catch (e: any) {
      const detail = "出错了，请重试"
      setMessages(m => m.map((msg, i) => i === m.length - 1 ? { ...msg, content: detail } : msg))
    }
    setStreaming(false)
    await fetchMe()
  }

  if (loading) return <div className="min-h-screen flex items-center justify-center text-ink-muted text-sm">加载中…</div>

  const planLimit = { free: 30, pro: 500, team: 3000 }[profile?.plan || "free"] || 30
  const used = profile?.questions_used || 0

  return (
    <div className="min-h-screen flex bg-paper">
      {/* Sidebar */}
      <aside className="w-64 bg-white border-r border-paper-3 flex flex-col">
        <div className="p-4 border-b border-paper-3">
          <span className="font-semibold">DocsAI</span>
        </div>

        {/* New chat */}
        <div className="p-3">
          <button onClick={() => { setMessages([]); setConvId(null) }} className="btn-ghost w-full justify-start text-xs">
            <Plus size={14} /> 新对话
          </button>
        </div>

        {/* Conversations */}
        <div className="flex-1 overflow-y-auto px-2 pb-2">
          <p className="text-xs text-ink-faint px-2 py-1">历史对话</p>
          {convos.map(c => (
            <button key={c.id} onClick={() => loadMessages(c.id)}
              className={clsx("w-full text-left px-3 py-2 rounded-lg text-xs truncate transition-colors flex items-center gap-2",
                convId === c.id ? "bg-accent-light text-accent font-medium" : "hover:bg-paper-2 text-ink-muted")}>
              <MessageSquare size={12} className="shrink-0" />{c.title}
            </button>
          ))}
          {convos.length === 0 && <p className="text-xs text-ink-faint px-2 py-1">暂无对话</p>}
        </div>

        {/* User info */}
        <div className="p-3 border-t border-paper-3">
          <div className="text-xs text-ink-muted mb-1 truncate">{user?.email}</div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs bg-accent-light text-accent px-2 py-0.5 rounded-full font-medium">
              {PLAN_LABELS[profile?.plan || "free"]}
            </span>
            <span className="text-xs text-ink-faint">{used}/{planLimit} 次</span>
          </div>
          <div className="h-1 bg-paper-3 rounded-full mb-3">
            <div className="h-1 bg-accent rounded-full transition-all" style={{ width: `${Math.min(100, (used / planLimit) * 100)}%` }} />
          </div>
          <button onClick={logout} className="btn-ghost w-full justify-start text-xs text-ink-muted">
            <LogOut size={12} /> 退出
          </button>
        </div>
      </aside>

      {/* Main */}
      <main className="flex-1 flex flex-col overflow-hidden">
        {/* Tabs */}
        <div className="flex border-b border-paper-3 bg-white px-4">
          {(["chat", "docs"] as const).map(t => (
            <button key={t} onClick={() => setTab(t)}
              className={clsx("px-4 py-3 text-sm font-medium border-b-2 transition-colors",
                tab === t ? "border-accent text-accent" : "border-transparent text-ink-muted hover:text-ink")}>
              {t === "chat" ? "对话" : `文档 (${docs.length})`}
            </button>
          ))}
        </div>

        {tab === "chat" ? (
          <div className="flex-1 flex flex-col overflow-hidden">
            {/* Doc filter */}
            {docs.filter(d => d.status === "ready").length > 0 && (
              <div className="px-4 py-2 bg-paper flex gap-2 flex-wrap border-b border-paper-3">
                <span className="text-xs text-ink-faint self-center">范围：</span>
                {docs.filter(d => d.status === "ready").map(d => (
                  <button key={d.id} onClick={() => setSelectedDocs(s => s.includes(d.id) ? s.filter(x => x !== d.id) : [...s, d.id])}
                    className={clsx("text-xs px-2 py-1 rounded-full border transition-colors",
                      selectedDocs.includes(d.id) ? "bg-accent text-white border-accent" : "border-paper-3 text-ink-muted hover:border-accent/40")}>
                    {d.name.length > 20 ? d.name.slice(0, 20) + "…" : d.name}
                  </button>
                ))}
                {selectedDocs.length > 0 && <button onClick={() => setSelectedDocs([])} className="text-xs text-ink-faint hover:text-ink"><X size={12} /></button>}
              </div>
            )}

            {/* Messages */}
            <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
              {messages.length === 0 && (
                <div className="flex flex-col items-center justify-center h-full text-center">
                  <MessageSquare size={40} className="text-ink-faint mb-4" />
                  <h2 className="font-semibold text-lg mb-2">开始提问</h2>
                  <p className="text-ink-muted text-sm max-w-sm">先上传文档，然后用自然语言提问，AI 会从文档中找到答案并引用原文。</p>
                </div>
              )}
              {messages.map((m, i) => (
                <div key={i} className={clsx("flex", m.role === "user" ? "justify-end" : "justify-start")}>
                  <div className={clsx("max-w-2xl rounded-xl px-4 py-3 text-sm leading-relaxed",
                    m.role === "user" ? "bg-accent text-white" : "bg-white border border-paper-3")}>
                    {m.role === "assistant" ? (
                      <>
                        <ReactMarkdown className="prose prose-sm max-w-none">{m.content || "▌"}</ReactMarkdown>
                        {m.sources && m.sources.length > 0 && (
                          <div className="mt-3 pt-3 border-t border-paper-3 space-y-1">
                            <p className="text-xs text-ink-faint font-medium">引用来源</p>
                            {m.sources.map((s, si) => (
                              <p key={si} className="text-xs text-ink-muted bg-paper px-2 py-1 rounded line-clamp-2">
                                {s.content}
                              </p>
                            ))}
                          </div>
                        )}
                      </>
                    ) : m.content}
                  </div>
                </div>
              ))}
              {streaming && messages[messages.length - 1]?.role !== "assistant" && (
                <div className="flex"><div className="bg-white border border-paper-3 rounded-xl px-4 py-3"><Loader2 size={16} className="animate-spin text-ink-faint" /></div></div>
              )}
              <div ref={bottomRef} />
            </div>

            {/* Input */}
            <div className="border-t border-paper-3 bg-white px-4 py-4">
              <div className="flex gap-3 max-w-3xl mx-auto">
                <input className="input flex-1" value={question} onChange={e => setQuestion(e.target.value)}
                  onKeyDown={e => e.key === "Enter" && !e.shiftKey && sendQuestion()}
                  placeholder={docs.length === 0 ? "请先上传文档…" : "输入问题，按 Enter 发送"}
                  disabled={streaming || docs.length === 0} />
                <button onClick={sendQuestion} disabled={streaming || !question.trim() || docs.length === 0} className="btn-primary px-4">
                  {streaming ? <Loader2 size={16} className="animate-spin" /> : <Send size={16} />}
                </button>
              </div>
            </div>
          </div>
        ) : (
          /* Docs tab */
          <div className="flex-1 overflow-y-auto p-6">
            <div className="max-w-2xl mx-auto space-y-6">
              {/* Upload */}
              <div {...getRootProps()} className={clsx(
                "border-2 border-dashed rounded-xl p-10 text-center cursor-pointer transition-colors",
                isDragActive ? "border-accent bg-accent-light" : "border-paper-3 hover:border-accent/40"
              )}>
                <input {...getInputProps()} />
                {uploading ? (
                  <div className="flex flex-col items-center gap-2">
                    <Loader2 size={28} className="animate-spin text-accent" />
                    <p className="text-sm text-ink-muted">处理中，请稍候…</p>
                  </div>
                ) : (
                  <div className="flex flex-col items-center gap-2">
                    <Upload size={28} className="text-ink-faint" />
                    <p className="text-sm font-medium">{isDragActive ? "松开上传" : "拖拽文件或点击上传"}</p>
                    <p className="text-xs text-ink-faint">支持 PDF、TXT、MD</p>
                  </div>
                )}
              </div>
              {uploadError && <div className="text-sm text-red-600 bg-red-50 px-3 py-2 rounded-lg">{uploadError}</div>}

              {/* Doc list */}
              <div className="space-y-2">
                {docs.length === 0 && <p className="text-center text-ink-muted text-sm py-8">还没有文档，上传一个开始使用</p>}
                {docs.map(d => (
                  <div key={d.id} className="card flex items-center gap-3">
                    <FileText size={18} className={clsx("shrink-0", d.status === "ready" ? "text-accent" : d.status === "error" ? "text-red-400" : "text-ink-faint")} />
                    <div className="flex-1 min-w-0">
                      <p className="text-sm font-medium truncate">{d.name}</p>
                      <p className="text-xs text-ink-faint">
                        {d.status === "ready" ? `${d.chunk_count} 个段落` : d.status === "processing" ? "处理中…" : "处理失败"}
                      </p>
                    </div>
                    <button onClick={() => deleteDoc(d.id)} className="text-ink-faint hover:text-red-500 transition-colors p-1">
                      <Trash2 size={15} />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}
      </main>
    </div>
  )
}
