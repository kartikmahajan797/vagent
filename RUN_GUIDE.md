# VoiceFlow AI – Project kaise chalayein

Ye guide batati hai ki project ko roz kaise start karna hai, pehli baar setup kaise karna hai, aur problem aaye to kya karna hai.

Project ke 4 hisse hain:

| Hissa | Kaam | Address |
|---|---|---|
| Database (PostgreSQL, Docker mein) | Saara data store karta hai | `localhost:5433` |
| Backend (`backend/` folder) | API + phone call logic | http://localhost:4000 |
| Frontend (project root) | Website / dashboard | http://localhost:3000 |
| ngrok | Twilio ko aapke laptop tak pahunchata hai (sirf calls ke liye) | `https://....ngrok-free.dev` |

---

## A. Roz project start karna (setup ho chuka ho to)

**4 terminal tabs** kholo (Terminal mein `Cmd + T` se naya tab). Har command alag tab mein chalao aur tab ko **chalne do, band mat karo**.

### Tab 1 – Database
Pehle **Docker Desktop** app kholo (Applications → Docker) aur ruko jab tak wo "running" na dikhaye. Phir:
```bash
cd ~/Desktop/VAGENT
docker compose up -d
```

### Tab 2 – Backend
```bash
cd ~/Desktop/VAGENT/backend
npm run dev
```
Ye dikhna chahiye: `VoiceFlow backend listening on http://localhost:4000`

### Tab 3 – Frontend
```bash
cd ~/Desktop/VAGENT
npm run dev
```

### Tab 4 – ngrok (sirf phone call karni ho tab)
```bash
ngrok http 4000
```
Free account ka URL har baar same rehta hai, isliye `.env` dobara badalne ki zaroorat nahi.

### Website kholo
Browser mein **http://localhost:3000** kholo.
Demo login: `kartik@brightdesk.in` / `VoiceFlow123!`

> ⚠️ Commands ke saath `# comment` mat likhna. zsh terminal use command ka hissa samajh ke error deta hai.

---

## B. Pehli baar setup (sirf ek baar)

### 1. Packages install
```bash
cd ~/Desktop/VAGENT
npm install
```
```bash
cd ~/Desktop/VAGENT/backend
npm install
```

### 2. Backend ki `.env` file
`backend/.env` file honi chahiye. Na ho to:
```bash
cd ~/Desktop/VAGENT/backend
cp .env.example .env
```
Usme ye values check karo:
```
DATABASE_URL="postgresql://postgres:postgres@localhost:5433/vflow"
JWT_SECRET="koi-lambi-random-string"
ENCRYPTION_KEY="koi-aur-lambi-random-string"
PORT=4000
FRONTEND_URL="http://localhost:3000"
PUBLIC_URL="https://aapka-ngrok-url.ngrok-free.dev"
```
> `ENCRYPTION_KEY` ko Sarvam/Twilio keys save karne ke baad **mat badalna**, warna keys dobara daalni padengi.

### 3. Database start karke tables banao
Docker Desktop khula hona chahiye.
```bash
cd ~/Desktop/VAGENT
docker compose up -d
```
```bash
cd ~/Desktop/VAGENT/backend
npm run db:generate
npm run db:push
npm run db:seed
```
`db:seed` demo user aur 3 demo agents banata hai.

> Code update ke baad agar `prisma/schema.prisma` badla ho, to `npm run db:push` dobara chalana.

---

## C. Phone calls ka setup (ek baar)

### 1. Sarvam AI (agent ka dimaag)
1. https://dashboard.sarvam.ai pe login → **API Keys** → nayi key banao aur copy karo.
2. Website mein: **Settings → Sarvam AI** → key paste → **Connect** → green **Connected**.
3. Test: **Voice Agents** → kisi agent ka **›** button → right side **"Test this agent"** mein kuch type karo. Agent jawab de to Sarvam theek hai.

### 2. Twilio (phone call lagata hai)
1. https://www.twilio.com pe account banao ("Limited trial" se shuru kar sakte ho).
2. Twilio Console ke **Home** page pe **Account SID** aur **Auth Token** milenge.
3. Trial number: Home → **Try it out → Voice / Make a call** → wahan **From** wala number aapka Twilio number hai.
4. Apna mobile verify karo: Console sidebar ke **Search** mein "Verified Caller IDs" → apna `+91` number add karo.
5. India calling on karo: **Voice → Settings → Geo permissions** → **India** ✅ → Save.
6. Website mein: **Settings → Telephony (Twilio)** → Account SID, Auth Token, Twilio number → **Connect** → green **Connected**.

> 🔒 Auth Token password jaisa hai. Kisi ko mat bhejo.

### 3. ngrok (Twilio ko backend tak pahunchane ke liye)
```bash
brew install ngrok
```
https://dashboard.ngrok.com pe free account → **Your Authtoken** copy karo:
```bash
ngrok config add-authtoken YAHAN_APNA_TOKEN
```
```bash
ngrok http 4000
```
Jo `https://....ngrok-free.dev` URL dikhe, use `backend/.env` mein `PUBLIC_URL="..."` mein daalo aur backend restart karo (`Ctrl + C`, phir `npm run dev`).

Check: http://localhost:4000/health kholo, wahan `publicUrl` mein aapka ngrok URL dikhna chahiye.

---

## D. Customers ko call karna

1. **Customers → Add Customer** (ek-ek karke), ya **Import CSV** (poori list).
   CSV ka format:
   ```
   name,phone,amount,due date
   Aarav Sharma,9876543210,12500,15/12/2026
   ```
   10-digit number pe `+91` apne aap lag jata hai. Same number dobara aaye to update hota hai, duplicate nahi banta.
2. Call karo:
   - Ek customer: row pe 📞 icon
   - Kuch customers: checkbox select karo → **Call selected**
   - Sab unpaid: **Call all unpaid**
3. Agent chuno → **Start calls**.
4. **Call History** mein live status, transcript, aur call ke baad AI summary dikhega.

**Agent customise karna:** Voice Agents → ✏️ → language (Hinglish / Hindi / English), voice, welcome message, system prompt.
Welcome message mein `{{customer}}` likhoge to call pe customer ka naam bola jayega.

> Twilio trial account mein sirf verified numbers pe call jaati hai, aur shuru mein Twilio ka trial message bajta hai. Sabko call karne ke liye Twilio account upgrade karna padega.

---

## E. Problem aaye to

| Error / Problem | Kya karein |
|---|---|
| `failed to connect to the docker API` | Docker Desktop app kholo, phir `docker compose up -d` |
| `Can't reach database server at localhost:5433` | Database chal nahi raha – Tab 1 wala step karo |
| `Port 4000 already in use` | Backend pehle se kisi tab mein chal raha hai – wahi use karo, ya use `Ctrl + C` se band karo |
| `npm error Invalid tag name "#"` | Command ke saath `# comment` mat likho |
| Website pe "Cannot reach the backend" | Tab 2 (backend) chalao |
| Call History: `PUBLIC_URL is not set` | ngrok chalao aur `.env` mein `PUBLIC_URL` daalo, backend restart |
| Call History: `...unverified...` | Number Twilio ke Verified Caller IDs mein verify karo |
| Call History: `...not authorized to call...` | Twilio Geo permissions mein India on karo |
| Call aati hai par turant kat jaati hai | ngrok chal raha hai? `PUBLIC_URL` sahi hai? Backend terminal mein error dekho |
| Agent "technical issue" bol ke kaat deta hai | Settings → Sarvam AI → **Test Connection** |
| "Test this agent" mein "Connect Sarvam AI in Settings first" | Sarvam key Settings mein daalo |

---

## F. Code check karna (developers ke liye)

Frontend:
```bash
cd ~/Desktop/VAGENT
npm run lint
npm run typecheck
npm run build
```
Backend:
```bash
cd ~/Desktop/VAGENT/backend
npm run build
```

## G. Band karna
Har terminal tab mein `Ctrl + C`. Database band karne ke liye:
```bash
cd ~/Desktop/VAGENT
docker compose down
```
(Data safe rehta hai, agli baar `docker compose up -d` se wapas aa jayega.)
