# GiftDrawNY — ระบบจับสลากของขวัญปีใหม่ (Multi-Tenant Gift Exchange)

เว็บแอปพลิเคชันจับสลากของขวัญปีใหม่แบบ Multi-Tenant แยกห้องเด็ดขาด 100% ด้วย **Supabase Row Level Security (RLS)** รองรับทั้ง **Secret Santa**, **จับเบอร์ของขวัญ**, **ผู้เข้าร่วมงานอย่างเดียว (ไม่จับสลาก)**, **Dynamic Branding** และรองรับการใช้งานบน **Free Tier 100%** (GitHub + Vercel Hobby + Supabase Free).

---

## Tech Stack
- **Frontend & Backend:** Next.js 15 (App Router, TypeScript), Tailwind CSS v4, shadcn/ui (Mobile-First)
- **Authentication:** Auth.js v5 (Google Login + LINE Login) + Short-lived Supabase JWT Minting (`jose`)
- **Database & Storage:** Supabase (PostgreSQL + RLS + Anti-Escalation Triggers + Storage WebP ≤ 1 MB)
- **Draw Engine:** PostgreSQL Transactional RPC (`FOR UPDATE` Row Locking + CSPRNG Sattolo Derangement)

---

## การติดตั้งและทดสอบบนเครื่อง (Local Development)

1. **ติดตั้ง Dependencies:**
   ```bash
   npm install
   ```
2. **รัน SQL Schema บน Supabase:**
   - เปิด Supabase Dashboard → **SQL Editor → New Query**
   - คัดลอกเนื้อหาทั้งหมดในไฟล์ `supabase/schema.sql` แล้วกด **Run**
3. **ตั้งค่า `.env.local`:**
   - คัดลอก `.env.example` เป็น `.env.local` และเติมค่าครบทุกตัวแปร (Google, LINE, Supabase URL/Keys/JWT Secret, `GLOBAL_ADMIN_EMAILS`)
   - สร้าง `AUTH_SECRET` ด้วยคำสั่ง `openssl rand -base64 32`
4. **รันโปรเจกต์ & ทดสอบ:**
   ```bash
   npm run dev
   node --test src/lib/draw/derangement.test.ts
   npm run typecheck && npm run lint && npm run build
   ```

---

## คู่มือ Deploy ขึ้น Vercel (Free Tier 100%)

### ขั้นที่ 1: Push โค้ดขึ้น GitHub
```bash
git init
git add .
git commit -m "feat: initial multi-tenant new year gift exchange app"
git branch -M main
git remote add origin https://github.com/<your-username>/<your-repo>.git
git push -u origin main
```
*(ตรวจสอบให้แน่ใจว่า `.env.local` ถูก Ignore โดย `.gitignore` แล้ว ไม่ถูก Commit ขึ้น GitHub)*

### ขั้นที่ 2: Import เข้า Vercel Hobby Plan
1. ไปที่ [Vercel Dashboard](https://vercel.com/new) → **Add New Project** → เลือก Repository จาก GitHub
2. ตั้งค่า **Environment Variables** ใน Vercel (Production & Preview):
   - `NEXT_PUBLIC_APP_URL` = `https://<your-project>.vercel.app`
   - `AUTH_URL` = `https://<your-project>.vercel.app`
   - `AUTH_SECRET` = *(สร้างใหม่สำหรับ Production ด้วย `openssl rand -base64 32`)*
   - `AUTH_GOOGLE_ID` & `AUTH_GOOGLE_SECRET`
   - `AUTH_LINE_ID` & `AUTH_LINE_SECRET`
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_ANON_KEY`
   - `SUPABASE_SERVICE_ROLE_KEY`
   - `SUPABASE_JWT_SECRET`
   - `GLOBAL_ADMIN_EMAILS` = `you@example.com`
3. กด **Deploy**

### ขั้นที่ 3: อัปเดต OAuth Callback URLs สำหรับ Production
- **Google Cloud Console → Credentials → OAuth 2.0 Client:**
  - Authorized JavaScript origins: `https://<your-project>.vercel.app`
  - Authorized redirect URIs: `https://<your-project>.vercel.app/api/auth/callback/google`
- **LINE Developers Console → LINE Login Channel:**
  - Callback URL: `https://<your-project>.vercel.app/api/auth/callback/line`
  - เปลี่ยนสถานะ Channel จาก **Developing** เป็น **Published** เพื่อให้บุคคลทั่วไปล็อกอินได้

---

## Edge Cases & Security Verification Checklist
- **Multi-Tenant Isolation (Room A vs B):** บังคับ RLS ทุกตาราง (`events`, `event_members`, `draw_assignments`, `event_audit_logs`, `storage.objects`) และใช้ UUID v4 + Room Code 6 หลักป้องกันการเดา URL ข้ามห้อง
- **Anti-Brute-Force:** `/api/join/preview` มี Sliding-Window Rate Limiter (20 req/min/IP)
- **Anti-Escalation Triggers:** แม้ผู้ใช้ยิง REST PATCH ไปยัง Supabase โดยตรง Trigger บน PostgreSQL จะบล็อกการเปลี่ยน `role`, `status`, `global_role`, `is_suspended` หรือ `participation_type` หลังเริ่มจับสลาก
- **Anti-Peek Draw Security:** ตาราง `draw_assignments` อนุญาตให้ `SELECT` เฉพาะแถวของตัวเองเมื่อ `revealed_at IS NOT NULL` เท่านั้น (ก่อนกดเปิดผลไม่มีข้อมูลส่งไปใน SSR HTML และ Host/Staff ดูได้เฉพาะ Progress ไม่เห็นผลจับคู่)
- **Concurrency Safety:** `start_event_draw` ล็อก `events` + `event_members` ด้วย `FOR UPDATE`; `reveal_my_draw` ล็อกแถว `draw_assignments` ด้วย `FOR UPDATE` และมี `UNIQUE` + `CHECK (drawer_member_id <> target_member_id)` ในระดับ Database
- **LINE Login Without Email:** รองรับ 100% ผ่านตาราง `user_accounts (provider, provider_account_id)` โดย `users.email` เป็น nullable
- **Free Tier Quota Protection:** รูปโลโก้/แบนเนอร์ถูกบีบอัด WebP ฝั่ง Client, จำกัดขนาด 1 MB ทั้ง API และ Storage Bucket, เขียนทับไฟล์เดิม (`upsert: true`) และลบไฟล์อัตโนมัติเมื่อลบห้อง
