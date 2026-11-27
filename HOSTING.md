# Hosting zdarma (Render + Upstash)

ŤukŤuk potřebuje Node.js server s WebSockety. Nejjednodušší bezplatná varianta:

- **Render.com** (free web service) – spustí server, podporuje WebSockety, dá ti adresu `https://tuktuk-xxxx.onrender.com`.
- **Upstash Redis** (free) – trvalé úložiště účtů. Bez něj se na Renderu **účty smažou** při každém restartu
  (free služba se po 15 min nečinnosti uspí a disk se vymaže).

## 1) Kód na GitHub
1. Vytvoř si účet na github.com a nový **prázdný** repozitář (např. `tuktuk`).
2. Ve složce projektu:
   ```
   git init
   git add .
   git commit -m "TukTuk"
   git branch -M main
   git remote add origin https://github.com/<tvuj-ucet>/tuktuk.git
   git push -u origin main
   ```
   (`data/` a `node_modules/` se nenahrávají – je to v `.gitignore`.)

## 2) Databáze Upstash (zdarma)
1. Zaregistruj se na upstash.com → **Create Database** → Redis, region Europe.
2. V detailu databáze sekce **REST API** zkopíruj `UPSTASH_REDIS_REST_URL` a `UPSTASH_REDIS_REST_TOKEN`.

## 3) Render
1. Zaregistruj se na render.com (přes GitHub).
2. **New → Blueprint** → vyber repozitář (načte se `render.yaml`).
   Nebo **New → Web Service**: Build `npm install`, Start `npm start`, plán **Free**.
3. Do **Environment** vlož obě hodnoty z Upstash.
4. Deploy. Hotovo – adresu pošli kamarádům.

## Poznámky
- **První účet, který se zaregistruje, je admin.** Zaregistruj se hned po nasazení jako první!
- Free služba na Renderu se po nečinnosti uspí; první načtení pak trvá ~30–60 s.
- Lokálně dál stačí `npm start` – data jsou v `data/db.json`, log v `data/activity.log`.
