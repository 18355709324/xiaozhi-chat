# Vercel 极速上线（推荐）——给零基础老师的最短步骤

目标：让学生在家用公网访问你的“小智老师”（多账号 + 历史记录），并且稳定。

> 你已选择方案 A：Vercel。为了让“账号/历史记录”稳定保存，数据库必须用**云端 Postgres**（不能用本地 SQLite 文件）。

---

## 1）准备：创建一个免费的云数据库（Neon，最省事）

1. 打开 Neon 控制台，新建一个 Project（区域选离国内近的也行）
2. 在 Neon 里找到连接串 **`DATABASE_URL`**（通常以 `postgresql://` 开头）
3. 先不要把连接串发到任何群里，它等同于数据库钥匙

---

## 2）把代码上传到 GitHub（私有仓库更安全）

1. 在 GitHub 新建一个私有仓库
2. 在你本地项目根目录按 GitHub 页面提示执行 `git init` / `git remote add` / `git add` / `git commit` / `git push`

---

## 3）Vercel 一键部署

1. 打开 Vercel → Add New → Project → 选择你的 GitHub 仓库
2. Framework 选 Next.js（一般自动识别）
3. 进入 Environment Variables，添加下面变量（照抄变量名）

### 必填环境变量

- `DATABASE_URL`：粘贴 Neon 给你的那条 `postgresql://...`（通常带 `sslmode=require`）
- `SESSION_SECRET`：随便生成一个**至少 32 位**随机字符串（只要英文数字即可）

### AI（百炼）环境变量（必填）

- `AI_PROVIDER`：`openai`
- `OPENAI_API_KEY`：你的百炼 Key（sk-...）
- `OPENAI_BASE_URL`：`https://dashscope.aliyuncs.com/compatible-mode`
- `OPENAI_MODEL`：`qwen-turbo`

4. 点击 Deploy

---

## 4）初始化数据库（创建表 + 预置 15 个学生账号）

第一次上线后，你需要对云数据库执行一次“建表 + seed”。

最简单做法（在你本地电脑执行，但连接到云数据库）：

1. 打开你本地项目根目录
2. 临时把 `DATABASE_URL` 指向 Neon（只在本地终端环境里，不要改到仓库）

在 macOS / Linux：

```bash
export DATABASE_URL="把 Neon 的 postgresql://... 粘贴到这里"
npx prisma migrate deploy
npm run db:seed
```

在 Windows PowerShell：

```powershell
$env:DATABASE_URL="把 Neon 的 postgresql://... 粘贴到这里"
npx prisma migrate deploy
npm run db:seed
```

完成后，数据库里会有：
- `student1` ~ `student15`
- 密码统一：`123456`

---

## 5）访问你的公网网站

Vercel 部署完成会给你一个域名，打开：

`https://你的-vercel-域名/login`

用 `student1 / 123456` 登录即可。

---

## 6）以后你更新代码（最省事）

你只要在本地改完 → `git push`，Vercel 会自动重新部署。

如果你改了 Prisma 数据模型（schema），要记得再次执行：

```bash
npx prisma migrate dev
git add prisma/migrations prisma/schema.prisma
git commit -m "db: add migration"
git push
```

然后本地再对云数据库跑一次：

```bash
export DATABASE_URL="Neon 的连接串"
npx prisma migrate deploy
```

