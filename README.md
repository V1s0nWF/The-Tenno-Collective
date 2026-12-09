# Warframe Coach

**A free companion app for Warframe on Windows that always knows what you should do next.**

Warframe Coach sits in your tray and keeps one question answered: *what's the best thing to do right now?* It works
out your next step from the live world state, your daily and weekly resets, your goals and what your game log says
you've done. Then it shows that step on a small HUD over the game, with directions to the right node.

Current version: **1.1.3**. Fan-made by a player; not affiliated with or endorsed by Digital Extremes.

## Features

### Your next step, always
- **Do this next:** one clear step, why it matters and how to do it, plus an *Up next* list. Click anything in it
  and the HUD and the where-to-go key follow your pick.
- **Pick a focus** and everything re-ranks: Balanced, Story and unlocks, Get stronger, Mastery Rank, Make Platinum,
  Endgame, Chill or Achievements.
- **Session plan:** say how long you're playing (15 minutes to 3 hours) and it fills the time with the best-value tasks.
- **Skip what you don't enjoy:** keep activities like Netracells, Deep Archimedea or Kahl's Garrison out of your plan.
- **Goals:** make any guide, item or achievement a goal and pin it to the top.
- **Reads your game log** for your quests, your Mastery Rank and where you are. Your own ticks always win.

### In-game HUD
A small see-through overlay that never takes your clicks:
- your next step, reset timers, a checklist, where you are, tips and your hotkeys;
- **where to go (F7):** directions to the node for your next step;
- **relic rewards:** pick the relic you're opening and the HUD prices its rewards when the reward screen comes up;
- **star chart help:** hover a node and the HUD shows its mission, enemy level and what drops there;
- every panel can be switched off, and the HUD can also run as a window on a second monitor.

Warframe writes its log about 10 seconds late, so the reward and star chart panels trail the game by that much.

### Today
29 daily, weekly and limited-time activities with their real reset times: Sortie, Archon Hunt, Steel Path
Incursions, Nightwave, the Circuit, Netracells, Archimedea, syndicate standing, Baro Ki'Teer, Arbitration and more.
Tick them off; the ticks clear themselves at reset.

### Guides
26 step-by-step farm guides, including *Your first 20 hours*, *Unlock the Steel Path*, *Get the Helminth*,
*Void Relics and Prime parts*, *Make Platinum without spending*, *Archon Shards*, *Arcanes and Vosfor*,
*Level gear fast*, *Raise your Mastery Rank*, *Incarnon Genesis*, *Eidolon hunts* and *Farm any Warframe*.
"Make this my goal" puts a guide at the top of your next steps and on the HUD.

### Find
Type any item, mod, Warframe or resource and see where it drops, the best node to farm it, which relics have it
and which vendor sells it.

### Market
- Live warframe.market prices for your platform.
- Copy a whisper or a trade-chat line in one click. The coach never signs in or trades for you.
- A price watchlist with alerts.

### Achievements
All 193 Warframe achievements on Steam, easiest first, with how to get each one and how many players have it. The
coach reads Steam's own file on your PC, so there's nothing to log in to. Any achievement can become a goal.

### Progress and World
- **Progress:** 48 quests, unlocks and key gear, filled in from your game log.
- **World:** live Sortie, Archon Hunt, Baro Ki'Teer, Void Fissures, Nightwave and the open-world day/night cycles,
  with alerts for Baro, resets and your price watches.

### Travel macro (optional, off by default)
Turn it on in Settings and F7 takes you there. It opens Navigation, zooms the star chart all the way out and puts
your pointer on the right planet in about 3 seconds. You click the planet, and it moves your pointer onto the mission
node. *Also start the mission* clicks the node for you too. All 19 planets are mapped (280 nodes).

> **Warning:** the travel macro presses keys and moves and clicks your mouse in the game. Digital Extremes' rules
> forbid automation that interacts with the game. Leave it off unless you accept that risk. Everything else in the
> coach only reads.

### Comfort
- Hotkeys: **F7** where to go, **F8** HUD, **F9** coach window (you can change them).
- 8 themes (Lotus, Tau, Orokin, Corpus, Grineer, Infested, 1999 and Daylight), plus motion, density and size options.
- Lives in the tray, borderless window, **Ctrl+K** searches everything, a one-minute tour, optional start with Windows.

## Safe by design

- **It reads** Warframe's log file (EE.log), Steam's achievement file on your PC, and public websites (world state,
  drop tables and warframe.market prices).
- **It never** reads the game's memory or network traffic, changes game files, looks at your screen, asks for a
  password, or sends anything about you anywhere. Your data stays in `C:\Users\<you>\.warframe_coach`, and the
  coach's page runs only on your own PC (127.0.0.1).
- **It never presses keys or clicks for you**, except the travel macro, which you have to switch on yourself.
- **Signed updates:** every update in this repository is signed. The app checks the signature and every file's
  fingerprint before using anything, and asks you before installing. If an update ever fails to start, the app goes
  back to the version it came with.

## Install

1. Unzip `WarframeCoach-1.1.3-windows.zip` anywhere and run `Warframe Coach.exe`.
2. If Windows says "Windows protected your PC", click **More info**, then **Run anyway**. Windows shows this for
   small apps from publishers it doesn't know yet.
3. Check you have the real file. In PowerShell:
   ```powershell
   Get-FileHash .\WarframeCoach-1.1.3-windows.zip
   ```
   It should show `F664961A1E063C79593F5769A3514FD9C298426F085CACF0484D15154AC82DB0`.
4. New versions arrive inside the app, which asks you first.

Needs Windows 10 or 11 with Microsoft Edge (built into Windows).

## What's in this repository

The signed update files the app downloads: `manifest.json` (the version, what's new and every file's fingerprint),
`manifest.sig` (its signature) and `files/`. They're published with the project's release tool. A file changed by
hand no longer matches the signature, and the app refuses it.

## Credits

World state and drop tables from [warframestat.us](https://warframestat.us) and the [WFCD](https://github.com/WFCD)
community data, prices from [warframe.market](https://warframe.market), achievement rates from Steam, and game facts
from the [Warframe Wiki](https://wiki.warframe.com). The guides are written in our own words, and each one credits its
sources in the app.

Warframe and its logos are trademarks of Digital Extremes Ltd. This project is not affiliated with or endorsed by
Digital Extremes.
