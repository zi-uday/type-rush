# TYPE RUSH

**Your Speed. Your Focus. Your Race.**

TYPE RUSH is a keyboard racing game. Your real typing speed drives a sports car against AI rivals. It plays in the browser, free, with no install or sign-up.

**▶ Play now: https://type-rush.vercel.app**

---

## Ways to play

| Where | What to do |
|---|---|
| **Website** (recommended) | Open **https://type-rush.vercel.app** and send the same link to friends. It works on desktop, and on phones or tablets with a keyboard. |
| **Google Colab** | Open [`colab/TYPE_RUSH_COLAB.ipynb`](colab/TYPE_RUSH_COLAB.ipynb) in Colab and choose **Runtime → Run all**. Cell 3 prints a temporary public `https://….gradio.live` link. |
| **Your own computer** | Needs Node.js 18+. Run `npm install` and then `npm run dev`, then open http://localhost:5173. |

## How to play

1. Press **PLAY NOW**.
2. Pick a **mode**. Only that mode's settings are shown: difficulty, length and track for races, or duration for time trials.
3. After **3‑2‑1‑GO**, type the highlighted word and press **space**.
4. Correct letters turn green and wrong letters turn red. You can't move on until you fix the red letters with **Backspace**, and every mistake makes your car stall for a moment.
5. Your car moves forward with each correct character. The first car across the checkered line wins.
6. The results screen shows your position, WPM, accuracy and time. **View details** opens the full analytics.

Press **Esc** to quit a race; it is recorded as a DNF.

### Modes
- **Quick Race**: one race against 3–5 AI rivals.
- **Practice**: no rivals and no clock. Press *Finish* whenever you like.
- **Time Trial**: type as far as you can in 30, 60 or 120 seconds.
- **Championship**: four races against the same rivals, with points awarded 10‑7‑5‑3‑2‑1.
- **Challenge**: five levels of faster rivals. Win a level to unlock the next one.

### AI difficulty
| Difficulty | Rivals |
|---|---|
| Easy | Rookie, Rookie, Casual |
| Normal | Rookie, Casual, Pro |
| Hard | Casual, Pro, Expert, Expert |
| Insane | Pro, Expert, Legend, Legend, Expert |

Speed range for each AI class: Rookie 20–30 WPM, Casual 35–45, Pro 50–65, Expert 70–85, Legend 90–110.

## How the numbers work

Every player statistic comes from real input events. Nothing is estimated or randomised.

- **Net WPM**: correctly placed characters ÷ 5 ÷ minutes. This is also the distance your car covers.
- **Raw WPM**: all typed characters ÷ 5 ÷ minutes, including mistakes.
- **Accuracy**: correct keystrokes ÷ all keystrokes. A keystroke only counts as correct if every character before it in the word is also correct.
- **Live WPM** (shown during a race): correct progress over the last 5 seconds.
- **Peak WPM**: your best 5‑second stretch.
- **Consistency**: 100 × (1 − σ/μ) of your per‑second WPM.
- **Race clock**: starts at **GO**, so your reaction time counts. Your finish time is the moment of your last correct keystroke.
- **Distance**: 1 correct character = 10 m of track.

**AI racers** type the same passage one key at a time. Each AI has:
- a base speed taken from its class range;
- a personality: steady, fast starter, strong closer, or streaky;
- natural timing jitter;
- hesitations between words;
- real typos, each followed by a backspace and a correction.

An AI car only moves when it lands a correct character. All cars glide on spring physics instead of jumping, and the camera pans and zooms so every car stays in view.

## Project structure

```
├── index.html               page shell, fonts, meta tags
├── vercel.json              Vercel build + caching config
├── vite.config.js           normal build (Vercel) and single-file build (Colab)
├── .env.example             optional VITE_SITE_URL for the share link
├── colab/
│   └── TYPE_RUSH_COLAB.ipynb   self-contained Colab + Gradio launcher
└── src/
    ├── engine/              game logic, no UI
    │   ├── typing.js        keystroke handling and live stats
    │   ├── ai.js            AI profiles and typing simulation
    │   ├── race.js          race state, car physics, standings
    │   ├── analytics.js     post-race metrics and coaching
    │   ├── storage.js       saved profile, XP, achievements
    │   ├── audio.js         Web Audio synthesiser (all sounds generated in code)
    │   └── texts.js         race passages and word lists
    ├── render/track.js      Canvas track: camera, cars, kerbs, scenery
    ├── components/          React screens (home, setup, race, results, profile)
    ├── App.jsx              screen flow, championship and challenge state, sharing
    └── styles.css           design tokens (one accent colour, two fonts, spacing scale)
```

Stack: React 18, Vite, Canvas 2D, Framer Motion, Recharts. Progress is saved in the browser's `localStorage`.

## Scripts

| Command | What it does |
|---|---|
| `npm run dev` | Local dev server with hot reload |
| `npm run build` | Production build to `dist/` (what Vercel serves) |
| `npm run preview` | Serve the production build locally |
| `npm run build:single` | Builds the whole game as one HTML file in `dist-single/index.html`. The Colab notebook embeds this file. |

## Deployment (Vercel)

The site is hosted on Vercel, and the Vercel project is linked to this GitHub repository. **Every push to `main` redeploys the live site automatically.** Pushes to other branches get their own preview URLs.

To set up your own copy:
1. Fork or clone this repository, then import it at vercel.com/new.
2. Vercel reads `vercel.json`, so no settings need changing. The framework is Vite, the build command is `npm run build`, and the output folder is `dist`.
3. Environment variables are optional. `VITE_SITE_URL` only sets the link shown by **Share** when the game runs somewhere without a real address, such as Colab. See `.env.example`.
4. Under Project → Settings → Deployment Protection, make sure Vercel Authentication does not cover production, so anyone can open the link.

## Updating the Colab notebook

After changing the game, run:

```bash
npm run build:single
python scripts/make_colab.py
```

This re-embeds the new build into `colab/TYPE_RUSH_COLAB.ipynb`, so the notebook never depends on any file outside itself.
