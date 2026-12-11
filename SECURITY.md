# Security policy

The Tenno Collective is a free, fan-made companion app for Warframe on Windows. This page says how to report a
security problem and how the app keeps you safe.

## Reporting a security problem

Please report it privately, not in a public issue:

1. Open this repository's **Security** tab and press **Report a vulnerability**. That's GitHub's private reporting:
   only the maintainer sees it.
2. Say what you found, how to make it happen, and which version you have (the app shows it under
   **Settings > About and safety**).

If that button isn't there, open an issue that only says you have a security report, without any details, and you'll
be contacted.

This is a one-person fan project, so replies come as soon as possible. Fixes ship as signed updates that the app
offers to install.

## Supported versions

Only the newest version gets fixes. The app checks for updates by itself and asks before installing, so staying
current takes one click.

## What's in scope

- The app: the download in `download/` and the code it runs, in `files/`.
- The update system: `manifest.json`, `manifest.sig` and the app's signature check.

Not in scope: Warframe itself and Digital Extremes' services (report those to Digital Extremes), and the public sites
the app reads (warframe.market, warframestat.us, the Warframe wiki and WFCD's item data on GitHub).

## How the app protects you

- **Signed updates.** Every update is signed with Ed25519. Before using anything, the app checks the signature
  against the public key built into it, then checks every file's SHA-256 against the signed list, and it asks you
  before installing. If an updated version fails to start, the app goes back to the version it came with. The private
  signing key is never stored in this repository.
  Public key: `583e4d7d8a846cbba3b0cf657a5f0406ab76ff365dff10196cea2436b6700c7f`
- **Read-only.** It reads Warframe's log file (EE.log), Steam's achievement file for Warframe and public websites. It
  never reads the game's memory or network traffic, never looks at your screen, never changes game files, and never
  presses keys or clicks in the game. It never asks for a password and sends nothing about you anywhere: your data
  stays in `%USERPROFILE%\.warframe_coach` on your PC.
- **Local only.** The coach's window is a page served on your own PC at 127.0.0.1. It answers only requests addressed
  to itself (which stops DNS-rebinding tricks), changes need a header ordinary web pages can't add (which stops
  cross-site requests), and the page runs under a strict Content Security Policy.

## Checking your download

Compare the zip's SHA-256 with the one in the README:

```powershell
Get-FileHash "$env:USERPROFILE\Downloads\WarframeCoach-windows.zip"
```

You can also upload it to [VirusTotal](https://www.virustotal.com). A generic flag from one or two scanners is a common
false positive for packaged Python apps.

---

Fan-made; not affiliated with or endorsed by Digital Extremes.
