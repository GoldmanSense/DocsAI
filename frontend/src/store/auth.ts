import { create } from "zustand"
import api from "@/lib/api"

interface User { id: string; email: string }
interface Profile { plan: string; questions_used: number }

interface AuthStore {
  user: User | null
  profile: Profile | null
  loading: boolean
  login: (email: string, password: string) => Promise<void>
  signup: (email: string, password: string) => Promise<string>
  logout: () => void
  fetchMe: () => Promise<void>
}

export const useAuth = create<AuthStore>((set) => ({
  user: null,
  profile: null,
  loading: true,

  login: async (email, password) => {
    const res = await api.post("/api/auth/login", { email, password })
    localStorage.setItem("access_token", res.data.access_token)
    localStorage.setItem("refresh_token", res.data.refresh_token)
    set({ user: res.data.user })
    await useAuth.getState().fetchMe()
  },

  signup: async (email, password) => {
    const res = await api.post("/api/auth/signup", { email, password })
    return res.data.message
  },

  logout: () => {
    localStorage.clear()
    set({ user: null, profile: null })
    window.location.href = "/login"
  },

  fetchMe: async () => {
    try {
      const res = await api.get("/api/auth/me")
      set({ user: res.data.user, profile: res.data.profile, loading: false })
    } catch {
      set({ loading: false })
    }
  },
}))
