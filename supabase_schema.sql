-- ============================================================
-- DocsAI 数据库初始化脚本
-- 在 Supabase Dashboard -> SQL Editor 中运行此文件
-- ============================================================

-- 1. 启用向量扩展
create extension if not exists vector;

-- 2. 用户配额表（扩展 auth.users）
create table if not exists public.user_profiles (
  id uuid references auth.users(id) on delete cascade primary key,
  plan text not null default 'free',         -- 'free' | 'pro' | 'team'
  stripe_customer_id text,
  stripe_subscription_id text,
  questions_used int not null default 0,
  questions_reset_at timestamptz not null default date_trunc('month', now()),
  created_at timestamptz not null default now()
);

-- 3. 文档表
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  name text not null,
  size_bytes bigint not null default 0,
  status text not null default 'processing',  -- 'processing' | 'ready' | 'error'
  chunk_count int not null default 0,
  created_at timestamptz not null default now()
);

-- 4. 文档向量块表
create table if not exists public.document_chunks (
  id uuid primary key default gen_random_uuid(),
  document_id uuid references public.documents(id) on delete cascade not null,
  user_id uuid references auth.users(id) on delete cascade not null,
  content text not null,
  embedding vector(1536),
  chunk_index int not null,
  created_at timestamptz not null default now()
);

-- 5. 对话历史表
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references auth.users(id) on delete cascade not null,
  title text not null default '新对话',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 6. 消息表
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid references public.conversations(id) on delete cascade not null,
  role text not null,   -- 'user' | 'assistant'
  content text not null,
  sources jsonb,        -- 引用的文档片段
  created_at timestamptz not null default now()
);

-- 7. 向量相似度搜索函数
create or replace function match_chunks(
  query_embedding vector(1536),
  match_user_id uuid,
  match_count int default 5,
  doc_ids uuid[] default null
)
returns table (
  id uuid,
  document_id uuid,
  content text,
  similarity float
)
language plpgsql
as $$
begin
  return query
  select
    dc.id,
    dc.document_id,
    dc.content,
    1 - (dc.embedding <=> query_embedding) as similarity
  from document_chunks dc
  where
    dc.user_id = match_user_id
    and (doc_ids is null or dc.document_id = any(doc_ids))
    and dc.embedding is not null
  order by dc.embedding <=> query_embedding
  limit match_count;
end;
$$;

-- 8. 自动创建 user_profile（新用户注册时触发）
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer as $$
begin
  insert into public.user_profiles (id)
  values (new.id)
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 9. RLS 行级安全策略
alter table public.user_profiles enable row level security;
alter table public.documents enable row level security;
alter table public.document_chunks enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

-- user_profiles: 只能读写自己的数据
create policy "users can view own profile" on public.user_profiles
  for select using (auth.uid() = id);
create policy "users can update own profile" on public.user_profiles
  for update using (auth.uid() = id);

-- documents
create policy "users manage own documents" on public.documents
  for all using (auth.uid() = user_id);

-- document_chunks
create policy "users manage own chunks" on public.document_chunks
  for all using (auth.uid() = user_id);

-- conversations
create policy "users manage own conversations" on public.conversations
  for all using (auth.uid() = user_id);

-- messages (通过 conversation 关联)
create policy "users manage own messages" on public.messages
  for all using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and c.user_id = auth.uid()
    )
  );

-- 10. 创建向量索引（加速搜索）
create index if not exists document_chunks_embedding_idx
  on public.document_chunks
  using ivfflat (embedding vector_cosine_ops)
  with (lists = 100);

select 'Database initialized successfully!' as status;
