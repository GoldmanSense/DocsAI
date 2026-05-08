from fastapi import HTTPException, Depends
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from supabase import create_client
import os

bearer = HTTPBearer()

def get_supabase():
    return create_client(
        os.getenv("SUPABASE_URL"),
        os.getenv("SUPABASE_SERVICE_KEY")
    )

def get_supabase_anon():
    return create_client(
        os.getenv("SUPABASE_URL"),
        os.getenv("SUPABASE_ANON_KEY")
    )

async def get_current_user(
    credentials: HTTPAuthorizationCredentials = Depends(bearer)
):
    token = credentials.credentials
    sb = get_supabase()
    try:
        user = sb.auth.get_user(token)
        if not user or not user.user:
            raise HTTPException(status_code=401, detail="Invalid token")
        return user.user
    except Exception:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

async def get_user_profile(user=Depends(get_current_user)):
    sb = get_supabase()
    result = sb.table("user_profiles").select("*").eq("id", user.id).single().execute()
    if not result.data:
        raise HTTPException(status_code=404, detail="Profile not found")
    return result.data

PLAN_LIMITS = {
    "free":  {"questions": 30,   "documents": 3,  "file_mb": 5},
    "pro":   {"questions": 500,  "documents": 30, "file_mb": 50},
    "team":  {"questions": 3000, "documents": 999, "file_mb": 100},
}
