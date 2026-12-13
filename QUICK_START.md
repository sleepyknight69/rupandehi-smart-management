# 🚀 Quick Start Guide (Windows)

## Prerequisites: Install Docker Desktop
**This is required for the database to work.**

### Step 1: Download Docker Desktop
1. Open browser → Go to: **https://docker.com/products/docker-desktop**
2. Click **"Download for Windows"**
3. Run the downloaded `Docker Desktop Installer.exe`
4. **Check** "Use WSL 2 instead of Hyper-V" (if prompted)
5. Click **Install** → Wait for completion
6. **Restart your computer** (required!)

### Step 2: Start Docker Desktop
1. Open **Start Menu** → Search "Docker Desktop" → Open it
2. Accept the license agreement
3. Wait for the **whale icon** in system tray (bottom-right) to stop animating (steady = ready)

---

## 🎯 Run the Application (3 Commands)

Open **PowerShell** in the project folder:
```powershell
cd C:\Users\pande\rupandehi-smart-management
```

### 1️⃣ Start Database
```powershell
docker-compose up -d mysql
```
> Wait 15 seconds for MySQL to initialize

### 2️⃣ Start Backend (Terminal 1)
```powershell
cd server
npm run dev
```
> Keep this window open. You'll see: `Server running on http://localhost:5000`

### 3️⃣ Start Frontend (Terminal 2 - NEW WINDOW)
```powershell
cd client
npm run dev
```
> Keep this window open. You'll see: `Local: http://localhost:5173`

---

## 🌐 Open the App
**Go to:** http://localhost:5173

**Login:**
- Username: `Rupandehi`
- Password: `Shriamsh`

---

## 🤖 Enable RSM AI Staff (DeepSeek)
1. Click the **purple sparkle button** (bottom-right) or press `Alt+Shift+A`
2. Click **⚙️ Settings** (gear icon) in the AI Staff header
3. Get an API key: https://platform.deepseek.com/api_keys
4. Set **Provider** to `DeepSeek`, keep model `deepseek-flash`
5. Paste the key → click **Test & Save** → tick **Enable AI Staff** → **Save**

The assistant answers live ERP questions such as *"Who owes me the most money?"*, *"Which items are low on stock?"*, *"Check my calendar and show pending cheques with dates"*, or *"What were my sales this week?"* — with tables, insights and a practical next step. If a calendar reminder is overdue or due soon, the AI panel shows a reminder banner when it opens. Ask in English, नेपाली, or Roman Nepali and it replies in the same language.

It can also prepare sales invoices, purchases, receipts, payments, returns, account/item changes and cancellations. Every write appears as a confirmation card in the chat; nothing is posted until you click **Confirm**. Auth, user management, master-admin, backup/restore, email sending and AI configuration changes are intentionally blocked.

The assistant is restricted to RSM ERP work. Obvious off-topic requests (code, essays, general knowledge, weather, etc.) are blocked before AI credits are used. After 3 consecutive off-topic requests, it asks for the verification password — default `RSM@123` (change `AI_OVERRIDE_PASSWORD` in production).

> Optional for deployments: set the `AI_*` environment variables (`AI_PROVIDER`, `AI_MODEL`, `AI_ENDPOINT`, `AI_API_KEY`, `AI_ENABLED`) in Docker/Render. For local use, the in-app AI Settings screen is all you need.

---

## 🛑 Stop Everything
```powershell
# Press Ctrl+C in both terminal windows
docker-compose down
```

---

## 🆘 Troubleshooting

| Error | Fix |
|-------|-----|
| `docker-compose not recognized` | Install Docker Desktop (Step 1 above) |
| `Port 3306 in use` | `net stop mysql80` (Run PowerShell as Admin) |
| `ECONNREFUSED` | Wait 15s after `docker-compose up`, check `docker-compose logs mysql` |
| `Module not found` | Run `npm install` in both `server` and `client` folders |

---

## 📱 Useful URLs
| Service | URL |
|---------|-----|
| App | http://localhost:5173 |
| API | http://localhost:5000 |
| Database UI (phpMyAdmin) | http://localhost:8080 (root/rootpassword) |