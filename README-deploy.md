# 小智老师（Next.js + Prisma + SQLite）公网部署傻瓜教程（Ubuntu）

这份文档面向**零 Linux 基础**老师，目标是把本项目部署到阿里云/腾讯云等 **Ubuntu 云服务器**上，让学生在家通过公网访问。

> 重要提醒：请不要把 `.env.local`、API Key、`SESSION_SECRET` 公开发到群里或提交到 GitHub。

---

## 0. 你需要准备什么

- 一台 Ubuntu 云服务器（建议 **2 核 4G** 起步）
- 服务器的公网 IP（或域名）
- 一把云服务器的 SSH 登录方式（密码或密钥）
- 你已经在本地能正常跑起来的小智老师项目（你现在这个项目）

---

## 1. 服务器准备：用 SSH 连接服务器

### 1.1 Windows（推荐用 Xshell 或 PowerShell）

PowerShell 方式（最简单）：

1. 打开 PowerShell
2. 输入（把 `root` 和 IP 改成你自己的）：

```bash
ssh root@你的服务器公网IP
```

第一次连接会问是否信任，输入 `yes` 回车。

> 如果你不是 root 用户，云厂商可能给的是 `ubuntu@IP`，按实际账号填。

### 1.2 macOS

打开「终端」，输入：

```bash
ssh root@你的服务器公网IP
```

---

## 2. 环境安装：在 Ubuntu 安装 Node.js（用 nvm）与 PM2

下面所有命令都在服务器 SSH 里执行。

### 2.1 更新系统

```bash
sudo apt update -y
sudo apt upgrade -y
```

### 2.2 安装 nvm（Node 版本管理器）

```bash
curl -o- https://raw.githubusercontent.com/nvm-sh/nvm/v0.39.7/install.sh | bash
```

安装完成后，让它生效（复制执行，二选一）

```bash
source ~/.bashrc
```

或如果你用的是 zsh：

```bash
source ~/.zshrc
```

检查 nvm 是否可用：

```bash
nvm -v
```

### 2.3 安装 Node.js（推荐 LTS）

```bash
nvm install --lts
nvm use --lts
node -v
npm -v
```

### 2.4 安装 PM2（进程守护）

```bash
npm i -g pm2
pm2 -v
```

---

## 3. 代码上传到服务器（推荐 2 种方式）

你选一种就行：**A 用 Git（最省事）**，或 **B 用 SFTP（适合不会 Git）**。

### 方案 A：用 Git（推荐）

#### A1. 把代码推到 GitHub/Gitee（私有仓库更安全）

在你本地把项目上传到 Git 仓库（如果你已经有仓库可跳过）。

#### A2. 在服务器拉取代码

先在服务器上创建一个目录：

```bash
mkdir -p /srv/xiaozhi
cd /srv/xiaozhi
```

拉取代码（把仓库地址改成你自己的）：

```bash
git clone 你的仓库地址 .
```

> 如果服务器没有 git：`sudo apt install -y git`

### 方案 B：用 SFTP/宝塔上传（不会 Git 就用这个）

你可以：

- 用 **FinalShell / FileZilla** 之类 SFTP 工具，把整个项目文件夹上传到服务器 `/srv/xiaozhi`
- 或使用宝塔面板上传/解压到 `/srv/xiaozhi`

无论哪种方式，最终确保服务器上存在项目目录：

```bash
cd /srv/xiaozhi
ls
```

你应该能看到 `package.json`、`app/`、`prisma/`、`ecosystem.config.js` 等。

---

## 4. 关键：`.env.local` 和 SQLite 数据库怎么处理

### 4.1 `.env.local`（必须在服务器上单独创建）

**不要把本地的 `.env.local` 直接上传到公开仓库。**

在服务器项目根目录（`/srv/xiaozhi`）创建 `.env.local`：

```bash
cd /srv/xiaozhi
nano .env.local
```

把下面内容粘贴进去，然后按提示修改（尤其是 Key 和 SESSION_SECRET）：

```env
# 数据库（SQLite，文件在 prisma/dev.db）
DATABASE_URL="file:./dev.db"

# 会话签名密钥（至少 16 字符；生产环境务必改成随机长串，建议 32+）
SESSION_SECRET="请改成随机长字符串_例如_一串英文数字"

# AI（阿里云百炼 OpenAI 兼容）
AI_PROVIDER=openai
OPENAI_API_KEY=sk-你的百炼Key
OPENAI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode
OPENAI_MODEL=qwen-turbo
```

保存 nano：
- 按 `Ctrl + O` 保存
- 回车确认
- 按 `Ctrl + X` 退出

### 4.2 SQLite 数据库文件（`prisma/dev.db`）

你有两种策略：

- **策略 1（推荐新部署）**：不拷贝旧库，让服务器自己建库并 seed 15 个账号
- **策略 2（保留原数据）**：把你本地的 `prisma/dev.db` 上传到服务器同路径

> 本项目数据库文件位置是：`/srv/xiaozhi/prisma/dev.db`

---

## 5. 运行部署：安装依赖 → 初始化数据库 → 构建 → PM2 启动

### 5.1 安装依赖

```bash
cd /srv/xiaozhi
npm install
```

### 5.2 初始化数据库（首次部署必做）

本项目使用 Prisma + SQLite。

#### 方式 1：推荐（有迁移文件）

```bash
cd /srv/xiaozhi
npx prisma migrate deploy
```

然后初始化 15 个学生账号（student1~student15，密码 123456）：

```bash
npm run db:seed
```

> 如果你想重置账号数据，可以删库再做一次（谨慎！）：
> `rm -f prisma/dev.db` 然后重新 `migrate deploy` + `db:seed`

#### 方式 2：如果你不想用迁移（可选）

```bash
npm run db:push
npm run db:seed
```

### 5.3 构建 Next.js（生产模式）

```bash
npm run build
```

### 5.4 用 PM2 启动（自动重启）

先创建日志目录（PM2 配置里会写日志到 `./logs`）：

```bash
mkdir -p /srv/xiaozhi/logs
```

启动：

```bash
cd /srv/xiaozhi
pm2 start ecosystem.config.js
pm2 status
```

访问地址（先用服务器公网 IP 测试）：

```text
http://你的服务器公网IP:3000/login
```

### 5.5 设置开机自启（非常重要）

```bash
pm2 startup
```

它会输出一条需要你复制粘贴执行的 `sudo ...` 命令，把那条命令复制执行即可。

然后保存当前 PM2 进程列表：

```bash
pm2 save
```

---

## 6. 开放端口：云厂商防火墙放行 3000

你需要同时检查两处：

1. **云厂商控制台安全组**：入站规则放行 TCP 3000（来源可先 `0.0.0.0/0` 测试，稳定后再按需收紧）
2. **服务器系统防火墙（如果启用 ufw）**：

```bash
sudo ufw allow 3000/tcp
sudo ufw status
```

---

## 7. 更新代码（以后你改了功能怎么重新部署）

### 7.1 Git 方式更新

```bash
cd /srv/xiaozhi
git pull
npm install
npm run build
pm2 restart xiaozhi-ai-chat
```

如果你改了 Prisma schema（新增字段/表），还要：

```bash
npx prisma migrate deploy
```

### 7.2 SFTP 方式更新

把更新后的代码覆盖到 `/srv/xiaozhi`，然后：

```bash
cd /srv/xiaozhi
npm install
npm run build
pm2 restart xiaozhi-ai-chat
```

---

## 8. 常见问题（遇到报错先看这里）

### 8.1 打不开网页

按顺序排查：

1. 服务器程序是否在跑：

```bash
pm2 status
```

2. 看错误日志：

```bash
pm2 logs xiaozhi-ai-chat --lines 200
```

3. 服务器本机能否访问（在服务器里执行）：

```bash
curl -sI http://127.0.0.1:3000/login
```

如果服务器本机能访问但外网不行，几乎都是 **安全组/端口没开**。

### 8.2 登录失败（提示 SESSION_SECRET）

说明 `.env.local` 没配置好：
- `SESSION_SECRET` 必须存在且长度 ≥ 16
- 改了 `.env.local` 后需要重启 PM2：

```bash
pm2 restart xiaozhi-ai-chat
```

### 8.3 Prisma 找不到表 / 数据库

确认你的数据库在项目目录里：

```bash
ls -la /srv/xiaozhi/prisma/dev.db
```

并重新执行：

```bash
cd /srv/xiaozhi
npx prisma migrate deploy
```

### 8.4 AI 调用失败

通常是：
- 百炼 Key 不对 / 没开通 / 没额度
- `.env.local` 没写 `OPENAI_BASE_URL` 或写错
- 改了 `.env.local` 没重启服务

---

## 9. 强烈建议的安全加固（可选，但很推荐）

- 用 Nginx 反向代理到 3000，并配置 HTTPS（学生在家访问更顺滑）
- 限制服务器登录（禁用 root 密码登录、改用密钥）
- 保护 `.env.local`：不要备份到网盘公开链接

如果你需要我继续给你生成 **Nginx 配置 + HTTPS（证书）** 的傻瓜教程，我也可以继续补一份。

