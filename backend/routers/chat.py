from fastapi import APIRouter, HTTPException, Depends
from fastapi.responses import StreamingResponse
from pydantic import BaseModel
from deps import get_supabase, get_current_user, get_user_profile, PLAN_LIMITS
from openai import OpenAI
import anthropic
import os
import json
from datetime import datetime, timezone

router = APIRouter()
oai = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))
claude = anthropic.Anthropic(api_key=os.getenv("ANTHROPIC_API_KEY"))

class ChatRequest(BaseModel):
    question: str
    conversation_id: str | None = None
    doc_ids: list[str] | None = None   # None = 所有文档

def check_quota(profile: dict):
    plan = profile["plan"]
    limit = PLAN_LIMITS[plan]["questions"]
    used = profile.get("questions_used", 0)
    reset_at = profile.get("questions_reset_at")
    # 月度重置检查
    if reset_at:
        reset_dt = datetime.fromisoformat(reset_at.replace("Z", "+00:00"))
        now = datetime.now(timezone.utc)
        if now.month != reset_dt.month or now.year != reset_dt.year:
            return True  # 让后端重置
    if used >= limit:
        raise HTTPException(
            status_code=429,
            detail=f"本月问答次数已用完（{limit} 次），请升级计划或等待下月重置"
        )

@router.post("/ask")
async def ask(body: ChatRequest, user=Depends(get_current_user), profile=Depends(get_user_profile)):
    sb = get_supabase()
    check_quota(profile)

    # 1. 向量化问题
    q_emb = oai.embeddings.create(
        model="text-embedding-3-small",
        input=body.question
    ).data[0].embedding

    # 2. 检索相关片段
    rpc_params = {
        "query_embedding": q_emb,
        "match_user_id": user.id,
        "match_count": 5,
    }
    if body.doc_ids:
        rpc_params["doc_ids"] = body.doc_ids

    chunks_res = sb.rpc("match_chunks", rpc_params).execute()
    chunks = chunks_res.data or []

    if not chunks:
        raise HTTPException(status_code=404, detail="未找到相关文档内容，请先上传文档")

    # 3. 构建 context
    context = "\n\n---\n\n".join([
        f"【片段 {i+1}】\n{c['content']}"
        for i, c in enumerate(chunks)
    ])

    system_prompt = """你是一个专业的文档问答助手。
严格根据用户提供的文档内容回答问题。
- 如果文档中有答案，直接引用相关内容并给出清晰解释
- 如果文档中没有相关信息，明确告知用户
- 回答用中文，简洁准确
- 在回答末尾标注参考了哪些片段（片段编号）"""

    user_content = f"""文档内容：
{context}

用户问题：{body.question}"""

    # 4. 管理对话
    conv_id = body.conversation_id
    if not conv_id:
        conv_res = sb.table("conversations").insert({
            "user_id": user.id,
            "title": body.question[:40]
        }).execute()
        conv_id = conv_res.data[0]["id"]

    # 保存用户消息
    sb.table("messages").insert({
        "conversation_id": conv_id,
        "role": "user",
        "content": body.question
    }).execute()

    # 5. 流式调用 Claude
    def generate():
        full_response = ""
        yield f"data: {json.dumps({'type': 'conv_id', 'conv_id': conv_id})}\n\n"

        with claude.messages.stream(
            model="claude-sonnet-4-20250514",
            max_tokens=1500,
            system=system_prompt,
            messages=[{"role": "user", "content": user_content}]
        ) as stream:
            for text in stream.text_stream:
                full_response += text
                yield f"data: {json.dumps({'type': 'text', 'text': text})}\n\n"

        # 保存 AI 回复
        sources = [{"content": c["content"][:200], "similarity": round(c["similarity"], 3)} for c in chunks]
        sb.table("messages").insert({
            "conversation_id": conv_id,
            "role": "assistant",
            "content": full_response,
            "sources": sources
        }).execute()

        # 更新对话时间
        sb.table("conversations").update({"updated_at": "now()"}).eq("id", conv_id).execute()

        # 增加用量计数
        sb.table("user_profiles").update({
            "questions_used": profile["questions_used"] + 1
        }).eq("id", user.id).execute()

        yield f"data: {json.dumps({'type': 'done', 'sources': sources})}\n\n"

    return StreamingResponse(generate(), media_type="text/event-stream")

@router.get("/conversations")
def list_conversations(user=Depends(get_current_user)):
    sb = get_supabase()
    result = sb.table("conversations").select("*").eq("user_id", user.id).order("updated_at", desc=True).limit(50).execute()
    return result.data

@router.get("/conversations/{conv_id}/messages")
def get_messages(conv_id: str, user=Depends(get_current_user)):
    sb = get_supabase()
    conv = sb.table("conversations").select("id").eq("id", conv_id).eq("user_id", user.id).execute()
    if not conv.data:
        raise HTTPException(status_code=404, detail="对话不存在")
    msgs = sb.table("messages").select("*").eq("conversation_id", conv_id).order("created_at").execute()
    return msgs.data

@router.delete("/conversations/{conv_id}")
def delete_conversation(conv_id: str, user=Depends(get_current_user)):
    sb = get_supabase()
    conv = sb.table("conversations").select("id").eq("id", conv_id).eq("user_id", user.id).execute()
    if not conv.data:
        raise HTTPException(status_code=404, detail="对话不存在")
    sb.table("messages").delete().eq("conversation_id", conv_id).execute()
    sb.table("conversations").delete().eq("id", conv_id).execute()
    return {"message": "已删除"}
