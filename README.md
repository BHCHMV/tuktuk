# ŤukŤuk – psaní česky

Psací hra s účty, hrami, zápasy, světem a admin panelem.

## Spuštění lokálně

```
npm install
npm start
```

Otevři http://localhost:3000. **První zaregistrovaný účet je admin.**
Ostatní na stejné Wi-Fi se připojí přes `http://<IP-tvého-PC>:3000`.
Hosting zdarma na internetu: viz [HOSTING.md](HOSTING.md).

## Co obsahuje

- **Účty** – registrace a přihlášení, profil (XP, mince, předměty, rekordy) se ukládá na server
- **Trénink** – 6 sekcí (základní, horní, dolní řada, slova, věty, rychlost), úrovně s hvězdami a XP + volný test
- **Psaní bez diakritiky** – jen a–z; špatné písmeno se nenapíše, jen zabliká červeně
- **Hry** – Meteority, Obrana hradu, Invaze, Přestřelka (pohyb i střelba psaním), Balónky, Ovoce; zvuky, power-upy, vlny
- **Žebříčky** – XP, výhry, rychlost a každá hra zvlášť; klik na jméno = profil hráče
- **Bedny** – skiny, doplňky a zbraně (losuje server)
- **Svět** (max 50), **zápasy** 1v1/2v2/3v3 s boty, **globální chat**, výzvy na 1v1 odkudkoli
- **Admin** – přehled serveru, hráči (dát XP/mince, předměty, umlčet, kick, reset, admin), bany (důvod, délka, IP),
  filtr sprostých slov, oznámení, neškodné trolly, log aktivit

Data: `data/db.json` (účty), `data/activity.log` (log). Na hostingu volitelně Upstash Redis.
