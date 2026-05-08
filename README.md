# DocsAI — 部署手册

## 目录结构

```
docsai/
├── backend/          # Python FastAPI 后端
│   ├── main.py
│   ├── deps.py
│   ├── routers/
│   │   ├── auth.py
│   │   ├── documents.py
│   │   ├── chat.py
│   │   └── billing.py
│   ├── requirements.txt
│   └── .env
├── frontend/         # Next.js 前端
│   ├── src/
│   │   ├── app/
│   │   │   ├── page.tsx         # 落地页
│   │   │   ├── login/page.tsx
│   │   │   ├── signup/page.tsx
│   │   │   └── dashboard/page.tsx
│   │   ├── lib/api.ts
│   │   └── store/auth.ts
│   ├── package.json
│   └── .env.local
├── supabase_schema.sql   # 数据库初始化脚本
└── start.bat             # 一键启动（Windows）
```

---

## 第一步：初始化数据库（只做一次）

1. 打开 https://supabase.com/dashboard
2. 选择你的项目 → 左侧菜单 **SQL Editor**
3. 新建查询，把 `supabase_schema.sql` 的全部内容粘贴进去
4. 点击 **Run** 执行
5. 看到 `Database initialized successfully!` 表示成功

---

## 第二步：安装后端依赖

打开 PowerShell / CMD，进入项目目录：

```bash
cd docsai\backend
pip install -r requirements.txt
```

---

## 第三步：安装前端依赖

```bash
cd docsai\frontend
npm install
```

---

## 第四步：启动项目

双击 `start.bat`，会自动打开两个终端窗口：
- **后端** 运行在 http://localhost:8000
- **前端** 运行在 http://localhost:3000

也可以手动分别启动：

```bash
# 终端 1 - 后端
cd docsai\backend
python -m uvicorn main:app --reload --port 8000

# 终端 2 - 前端
cd docsai\frontend
npm run dev
```

---

## 第五步：验证运行

1. 打开 http://localhost:3000 → 看到 DocsAI 落地页
2. 打开 http://localhost:8000/docs → 看到 API 文档（Swagger UI）
3. 点击「免费注册」创建账号
4. 上传一个 PDF，然后开始提问

---

## 第六步：配置 Stripe 订阅（正式上线前）

### 创建产品和价格

1. 登录 https://dashboard.stripe.com
2. **Products** → Add product
   - 创建「专业版」：¥59/月，记下 Price ID（`price_xxxxx`）
   - 创建「团队版」：¥199/月，记下 Price ID
3. 打开 `backend/routers/billing.py`，替换：
   ```python
   PRICE_IDS = {
       "pro":  "price_你的专业版ID",
       "team": "price_你的团队版ID",
   }
   ```

### 配置 Webhook

1. Stripe Dashboard → **Developers → Webhooks** → Add endpoint
2. URL 填写：`https://你的域名/api/billing/webhook`
3. 监听事件：`checkout.session.completed`、`customer.subscription.deleted`、`customer.subscription.updated`
4. 复制 Webhook Secret，填入 `backend/.env`：
   ```
   STRIPE_WEBHOOK_SECRET=whsec_xxxxx
   ```

---

## 功能说明

| 功能 | 说明 |
|------|------|
| 注册/登录 | 邮箱密码，Supabase Auth 管理 |
| 上传文档 | PDF / TXT / MD，自动分块向量化 |
| 文档对话 | 流式输出，附带原文引用 |
| 范围过滤 | 可选择只在特定文档中搜索 |
| 对话历史 | 自动保存，侧边栏快速切换 |
| 用量配额 | 按计划限制，月度自动重置 |
| Stripe 订阅 | 升级/取消/账单门户 |

---

## 常见问题

**Q: 上传后状态一直是"处理中"？**
A: 检查后端终端是否有报错，通常是 OpenAI API Key 无效或余额不足

**Q: 提问时报 429 错误？**
A: 当月问答次数已用完，等下月重置或升级计划

**Q: 向量搜索没有结果？**
A: 确认 Supabase SQL 中 `vector` 扩展已启用，且文档状态为 `ready`

**Q: 登录后自动跳回登录页？**
A: 清除浏览器 localStorage，重新登录

---

## 上线部署

- **前端**：推送到 GitHub，在 https://vercel.com 导入项目，自动部署
- **后端**：在 https://railway.app 新建 Python 项目，上传 backend/ 目录，添加环境变量
- 前端 `.env.local` 中把 `NEXT_PUBLIC_API_URL` 改为 Railway 的公网地址

---

## 注意事项

⚠️ 你的 API Keys 已经写入 `.env` 和 `.env.local`，**不要把这两个文件上传到 GitHub**
（`.gitignore` 已配置忽略 `.env` 文件）

建议上线后在各平台重新生成 API Key。
