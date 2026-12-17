<div align="center">

# The Tenno Collective (TTC)

**A free Warframe companion for Windows that always knows what you should do next.**

[![Download for Windows](https://img.shields.io/badge/Download_for_Windows-v1.2.8_%C2%B7_16_MB-2ea44f?style=for-the-badge)](https://github.com/V1s0nWF/The-Tenno-Collective/raw/main/download/WarframeCoach-windows.zip)
[![Join the Discord](https://img.shields.io/badge/Join_the_Discord-5865F2?style=for-the-badge&logo=discord&logoColor=white)](https://discord.gg/3Y4n2999bb)

**[Download The Tenno Collective for Windows](https://github.com/V1s0nWF/The-Tenno-Collective/raw/main/download/WarframeCoach-windows.zip)** (version 1.2.8, 16 MB)<br>
Free · Windows 10 and 11 · Updates itself · Not a cheat

<img src="screenshots/coach.png" alt="TTC's Coach page: the next step with every relic to farm, the session plan, reset timers and goals" width="100%">

</div>

---

## What it does

TTC sits in your tray and keeps one question answered: *what's the best thing to do right now?*

- **Your next step:** one clear thing to do, worked out from the live world state, your resets, your goals and
  what your game log says you've done.
- **In-game HUD:** a see-through overlay that never takes your clicks, with your next step, reset timers,
  directions, relic reward prices and star chart node info.
- **Builds:** credited community builds and starter builds for any Warframe or weapon, your own build library, and
  import from Overframe.
- **Market:** live warframe.market prices, one-click whispers, and price alerts that tell you on the HUD when
  someone sells at your price.
- **Rivens:** grade a riven, see how rare its stats are and what similar rivens sell for.
- **Relics:** which relics drop right now, which are vaulted, and where to farm each one.
- **And more:** daily and weekly tasks with real reset times, 26 farm guides, tier lists, Baro Ki'Teer alerts and
  all 193 achievements.

<table>
<tr>
<td width="50%"><img src="screenshots/builds.png" alt="Builds: the community's top Brysko builds with every mod and arcane"><br><sub><b>Builds:</b> the community's top builds, every mod listed</sub></td>
<td width="50%"><img src="screenshots/market.png" alt="Market: live warframe.market prices, a price history and price alerts"><br><sub><b>Market:</b> live prices, price history and alerts</sub></td>
</tr>
<tr>
<td width="50%"><img src="screenshots/tiers.png" alt="Tier lists: Warframes ranked from current community tier lists"><br><sub><b>Tier lists:</b> ranked from current community lists</sub></td>
<td width="50%"><img src="screenshots/hud.png" alt="The in-game HUD: next step, today's progress and reset timers"><br><sub><b>HUD:</b> your next step over the game</sub></td>
</tr>
</table>

## Install in 3 steps

1. **Download** the zip with the green button above.
2. **Extract it:** right-click `WarframeCoach-windows.zip`, choose **Extract All…**, then **Extract**.
3. **Start it:** open the `The Tenno Collective` folder and double-click **The Tenno Collective.exe**.

> [!TIP]
> **"Windows protected your PC"?** Click **More info**, then **Run anyway**. Windows shows this once for small apps
> from publishers it doesn't know yet. Run the app from the extracted folder, not from inside the zip.

A short setup opens on the first start. On its last page, **Add shortcuts** puts the app on your Desktop and in the
Start menu, and **Start with Windows** keeps it waiting in the tray.

**In game:**

| Key | What it does |
|---|---|
| **F7** | Shows the way to your next node on the HUD |
| **F8** | Shows or hides the HUD |
| **F9** | Opens the app |
| **F10** | Copies a price alert's whisper for chat |

Keys can be changed in Settings. New versions arrive inside the app, which asks before installing.

## Is TTC safe?

**It's not a cheat.** It never changes the game or its files, never reads the game's memory or network traffic, never
looks at your screen and never presses keys or clicks for you. It can't get you anything you couldn't get by playing.

- **It only reads** Warframe's log file (EE.log), Steam's achievement file on your PC and public websites (world
  state, drop tables, warframe.market prices).
- **Your data stays on your PC** in `C:\Users\<you>\.warframe_coach`. It never asks for a password, and its window
  runs only on your own PC (127.0.0.1).
- **Updates are signed.** The app checks every update's signature and every file's fingerprint first, asks before
  installing, and goes back to the version it came with if an update ever fails to start.

<details>
<summary><b>Check the download yourself</b></summary>

<br>

Upload it to [VirusTotal](https://www.virustotal.com) (a generic flag from one or two scanners is a common false
positive for packaged Python apps), or compare its fingerprint in PowerShell:

```powershell
Get-FileHash "$env:USERPROFILE\Downloads\WarframeCoach-windows.zip"
```

For version 1.2.8 it should show `8111BD7861007AD81784B2D1593AED65EC515956F1602C1F7387AFA6D86A25BB`.

</details>

Found a security problem? Please report it privately: see [SECURITY.md](SECURITY.md).

## Help and news

- **Questions, bug reports, ideas or a squad:** join [The Tenno Collective (TTC) on Discord](https://discord.gg/3Y4n2999bb).
- **What changed in each version:** see [Releases](https://github.com/V1s0nWF/The-Tenno-Collective/releases).

## Every feature

<details>
<summary><b>Your next step and the HUD</b></summary>

<br>

- **Do this next:** one clear step, why it matters and how to do it, plus an *Up next* list. Click anything in it
  and the HUD and the where-to-go key follow your pick.
- **Pick a focus** and everything re-ranks: Balanced, Story and unlocks, Get stronger, Mastery Rank, Make Platinum,
  Endgame, Chill or Achievements.
- **Session plan:** say how long you're playing (15 minutes to 3 hours, or no limit) and it fills the time with the
  best-value tasks.
- **Goals:** make any guide, item, achievement or build a goal and pin it to the top.
- **Reads your game log** for your quests, your Mastery Rank, where you are and your loadout: finish a quest and your
  next step moves on by itself. Your own ticks always win.
- **The HUD** shows your next step, reset timers, a checklist, where you are, directions (F7), relic reward prices on
  the reward screen, star chart node info as you hover, and price alerts. Every panel can be switched off, and the
  HUD can also run as a window on a second monitor. Warframe writes its log about 10 seconds late, so the reward and
  star chart panels trail the game by that much.

</details>

<details>
<summary><b>Builds and tier lists</b></summary>

<br>

- **My builds:** every build you save, import or start, grouped by Warframe or weapon. Rename them and save copies
  to keep variants.
- **Import from Overframe:** open a build there, press Ctrl+A then Ctrl+C, and paste it into the app: it reads the
  item, every mod (aura and exilus too) and the arcanes.
- **Your current loadout**, read from the game's log, saved as a build in one click.
- **Find builds** for any Warframe or weapon: the community's top builds credited to their creators, starter builds
  made from the item's own crit and status numbers, and a link to more on Overframe. Weapons with an Incarnon form
  show how to get it, whether it's in this week's Steel Path Circuit, and the best place for each evolution.
- For every piece you're missing: **where to farm it**, its **warframe.market price**, the **Endo** to max it and a
  **cheaper swap** (Primed Flow → Flow, Galvanized Chamber → Split Chamber, Kronen Prime → Kronen).
- **Tier lists:** Warframes, primaries, secondaries, melee and mods, ranked from current community tier lists
  (sources shown). Make anything a goal, see how to farm it, find builds for it or buy it.

</details>

<details>
<summary><b>Market, price alerts and rivens</b></summary>

<br>

- Live warframe.market prices for your platform: who's selling in game right now, what it sold for, what to list at.
- Copy a whisper or a trade-chat line in one click. The app never signs in or trades for you.
- **Price alerts:** set the price you'd pay and press *Alert me*. While Warframe is running the app checks every
  5 minutes; when someone in game sells at your price, the HUD tells you and **F10** copies their whisper.
- **Riven helper:** type your riven's weapon, rank, cycles and traits as the game shows them. Each trait gets a score
  out of 100 with the range it could roll, and the riven gets a grade. It shows how many cycles and how much Kuva the
  stats take to roll, what rivens with your stats ask on warframe.market, and which stats sell best for that weapon.

</details>

<details>
<summary><b>Relics, guides and the rest</b></summary>

<br>

- **Void Fissures:** pick a relic tier to see which relics drop right now, which are vaulted, and which hold a Prime
  from Varzia's current Prime Resurgence. Type a code like **A21** for the best place to farm it.
- **Today:** 32 daily, weekly and limited-time activities with their real reset times; ticks clear themselves at reset.
- **Guides:** 26 step-by-step farm guides, from *Your first 20 hours* and *Tau: start here* to *Archon Shards* and
  *Farm any Warframe*.
- **Find:** where any item drops, the best node to farm it, which relics have it and which vendor sells it.
- **Achievements:** all 193 on Steam, easiest first, with how to get each one.
- **World:** Sortie, Archon Hunt, Nightwave and the open-world cycles, live.
- **Baro Ki'Teer:** an alert when he arrives, then his whole stock with how rare each item is, its warframe.market
  price, and the mods your builds still need highlighted.
- 8 themes, changeable hotkeys, a borderless window that lives in the tray, **Ctrl+K** to search everything and a
  one-minute tour.

</details>

## For developers and reviewers

<details>
<summary><b>What's in this repository</b></summary>

<br>

- `download/WarframeCoach-windows.zip`: the app for Windows (the Download button).
- The signed update files the app downloads: `manifest.json` (the version, what's new and every file's fingerprint),
  `manifest.sig` (its signature) and `files/`. They're published with the project's release tool. A file changed by
  hand no longer matches the signature, and the app refuses it.

The app's whole source is in `files/`, exactly as the app runs it: Python's standard library only (no third-party
packages), and the window is a plain HTML and JavaScript page the app serves on 127.0.0.1. Every Python file opens with
a note on what it does.

- `files/wf_coach.py` starts the app; `files/coach/` holds its parts: `app.py` (the app's state, background workers
  and every change the page asks for), `engine.py` (what to do next), `market.py`, `rivens.py` and `net.py` (everything
  sent to warframe.market, see below), `world.py` and `gamedata.py` (world state and game data from warframestat.us and
  WFCD), `eelog.py` (reads EE.log), `server.py` (the page's local server), `hud.py`, `winapp.py` and `tray.py` (the
  HUD, the window and the tray icon), `updater.py` and `ed25519.py` (signed updates), `achievements.py`, `baro.py`,
  `builds.py` and `starchart.py` (Steam achievements, Baro's stock, builds and star chart directions) and `store.py`
  (saving the player's data).
- `files/web/app.js` is the app window and the HUD (the same page with `?hud=1`); its header explains how the page
  works. `files/db/` holds the curated data: guides, quests, tier lists, builds and tips.

</details>

<details>
<summary><b>How it uses warframe.market</b></summary>

<br>

The code is in `files/coach/market.py`, `rivens.py` and `net.py`.

- Read-only public API: no account, no sign-in, nothing posted. Trades happen in game; the app only copies a whisper
  for the player to paste in chat.
- Every request names the app and where to find it:
  `User-Agent: TheTennoCollective/<version> (+https://github.com/V1s0nWF/The-Tenno-Collective)`.
- Whispers the app copies for chat use the site's own wording and name the app, as the site's developers asked:
  `/w Player Hi! I want to buy: "Item" for 10 platinum. (warframe.market via TheTennoCollective)` (or "sell"),
  and `/w Player Hi! (warframe.market via TheTennoCollective)` for a riven's seller. All are built in
  `files/coach/market.py`.
- At most 10 riven searches a minute (the site's limit for contracts), on top of the 3 requests a second below.
- At most about 3 requests a second per app (0.36 s apart). When the site answers 429 (or 509), the app waits as long
  as `Retry-After` says (or 5, 10, 20 s and so on, up to 10 minutes) and sends it nothing meanwhile.
- Answers are reused instead of asked again: prices for 15 minutes, an item's orders for a minute, its sales
  statistics for 30 minutes, riven auctions for 15 minutes. The item and riven lists are kept on the player's PC and
  downloaded again only when `/v2/versions` shows they changed (checked at most once a day).
- Requests follow what the player does (opening an item, a build or Baro's stock, grading a riven, the relic reward
  screen in game), plus price alerts: those check only the items on the player's watchlist, every 5 minutes and only
  while Warframe is running, each copy of the app starting at its own random moment.
- Requests for the same thing at the same moment share one answer, and opening a build asks for each price once.
- Endpoints: v2 `/items`, `/orders/item/{slug}/top`, `/riven/weapons` and `/riven/attributes`; v1
  `/items/{slug}/statistics` and `/auctions/search`, which have no v2 version yet.

</details>

## Credits

World state and drop tables from [warframestat.us](https://warframestat.us) and the [WFCD](https://github.com/WFCD)
community data, prices from [warframe.market](https://warframe.market), achievement rates from Steam, and game facts
from the [Warframe Wiki](https://wiki.warframe.com). Builds come from Overframe's community builders and DE's
Community Build Guides, credited to their creators in the app. The farm guides are written in our own words, and each
one credits its sources in the app.

Fan-made by V1s0n. Warframe and its logos are trademarks of Digital Extremes Ltd. This project is not affiliated with
or endorsed by Digital Extremes.
