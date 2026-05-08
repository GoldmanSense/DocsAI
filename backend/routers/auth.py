from fastapi import APIRouter, HTTPException, Depends
from pydantic import BaseModel, EmailStr
from deps import get_supabase_anon, get_supabase, get_current_user

router = APIRouter()

class AuthRequest(BaseModel):
    email: EmailStr
    password: str

@router.post("/signup")
def signup(body: AuthRequest):
    sb = get_supabase_anon()
    try:
        res = sb.auth.sign_up({"email": body.email, "password": body.password})
        return {"message": "注册成功，请检查邮箱验证", "user_id": res.user.id if res.user else None}
    except Exception as e:
        raise HTTPException(status_code=400, detail=str(e))

@router.post("/login")
def login(body: AuthRequest):
    sb = get_supabase_anon()
    try:
        res = sb.auth.sign_in_with_password({"email": body.email, "password": body.password})
        return {
            "access_token": res.session.access_token,
            "refresh_token": res.session.refresh_token,
            "user": {"id": res.user.id, "email": res.user.email}
        }
    except Exception as e:
        raise HTTPException(status_code=401, detail="邮箱或密码错误")

@router.post("/refresh")
def refresh(body: dict):
    sb = get_supabase_anon()
    try:
        res = sb.auth.refresh_session(body.get("refresh_token"))
        return {"access_token": res.session.access_token, "refresh_token": res.session.refresh_token}
    except Exception:
        raise HTTPException(status_code=401, detail="Token 已过期，请重新登录")

@router.get("/me")
def me(user=Depends(get_current_user)):
    sb = get_supabase()
    profile = sb.table("user_profiles").select("*").eq("id", user.id).single().execute()
    return {"user": {"id": user.id, "email": user.email}, "profile": profile.data}
