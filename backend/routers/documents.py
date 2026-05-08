from fastapi import APIRouter, UploadFile, File, HTTPException, Depends
from deps import get_supabase, get_current_user, get_user_profile, PLAN_LIMITS
import fitz  # pymupdf
import uuid
import os
from openai import OpenAI

router = APIRouter()
oai = OpenAI(api_key=os.getenv("OPENAI_API_KEY"))

def extract_text(file_bytes: bytes, filename: str) -> str:
    ext = filename.lower().split(".")[-1]
    if ext == "pdf":
        doc = fitz.open(stream=file_bytes, filetype="pdf")
        return "\n".join(page.get_text() for page in doc)
    elif ext in ("txt", "md"):
        return file_bytes.decode("utf-8", errors="ignore")
    else:
        raise HTTPException(status_code=400, detail="只支持 PDF、TXT、MD 格式")

def chunk_text(text: str, chunk_size: int = 800, overlap: int = 100) -> list[str]:
    chunks, start = [], 0
    while start < len(text):
        end = min(start + chunk_size, len(text))
        chunks.append(text[start:end].strip())
        start += chunk_size - overlap
    return [c for c in chunks if len(c) > 50]

def embed_texts(texts: list[str]) -> list[list[float]]:
    resp = oai.embeddings.create(model="text-embedding-3-small", input=texts)
    return [r.embedding for r in resp.data]

@router.post("/upload")
async def upload(
    file: UploadFile = File(...),
    user=Depends(get_current_user),
    profile=Depends(get_user_profile)
):
    sb = get_supabase()
    plan = profile["plan"]
    limits = PLAN_LIMITS[plan]

    # 检查文档数量限制
    doc_count = sb.table("documents").select("id", count="exact").eq("user_id", user.id).execute()
    if doc_count.count >= limits["documents"]:
        raise HTTPException(status_code=403, detail=f"{plan} 计划最多上传 {limits['documents']} 个文档，请升级")

    # 检查文件大小
    content = await file.read()
    max_bytes = limits["file_mb"] * 1024 * 1024
    if len(content) > max_bytes:
        raise HTTPException(status_code=413, detail=f"文件超过 {limits['file_mb']}MB 限制")

    # 创建文档记录
    doc_id = str(uuid.uuid4())
    sb.table("documents").insert({
        "id": doc_id,
        "user_id": user.id,
        "name": file.filename,
        "size_bytes": len(content),
        "status": "processing"
    }).execute()

    try:
        # 解析 + 分块 + 向量化
        text = extract_text(content, file.filename)
        chunks = chunk_text(text)
        if not chunks:
            raise HTTPException(status_code=400, detail="文档内容为空或无法解析")

        embeddings = embed_texts(chunks)

        # 批量插入向量块
        rows = [
            {
                "document_id": doc_id,
                "user_id": user.id,
                "content": chunk,
                "embedding": emb,
                "chunk_index": i
            }
            for i, (chunk, emb) in enumerate(zip(chunks, embeddings))
        ]
        sb.table("document_chunks").insert(rows).execute()

        # 更新文档状态
        sb.table("documents").update({
            "status": "ready",
            "chunk_count": len(chunks)
        }).eq("id", doc_id).execute()

        return {"id": doc_id, "name": file.filename, "chunks": len(chunks), "status": "ready"}

    except HTTPException:
        raise
    except Exception as e:
        sb.table("documents").update({"status": "error"}).eq("id", doc_id).execute()
        raise HTTPException(status_code=500, detail=f"处理失败: {str(e)}")

@router.get("/")
def list_documents(user=Depends(get_current_user)):
    sb = get_supabase()
    result = sb.table("documents").select("*").eq("user_id", user.id).order("created_at", desc=True).execute()
    return result.data

@router.delete("/{doc_id}")
def delete_document(doc_id: str, user=Depends(get_current_user)):
    sb = get_supabase()
    doc = sb.table("documents").select("id").eq("id", doc_id).eq("user_id", user.id).execute()
    if not doc.data:
        raise HTTPException(status_code=404, detail="文档不存在")
    sb.table("document_chunks").delete().eq("document_id", doc_id).execute()
    sb.table("documents").delete().eq("id", doc_id).execute()
    return {"message": "删除成功"}
