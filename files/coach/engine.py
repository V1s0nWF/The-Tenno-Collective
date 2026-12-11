"""The coach's brain: from what we know about the player and today's world state, decide what to do next."""
import datetime as dt
import json
from pathlib import Path

from . import builds, world as W

DB = Path(__file__).resolve().parent.parent / "db"


def load_db():
    return {name: json.loads((DB / f"{name}.json").read_text("utf-8"))
            for name in ("quests", "activities", "guides", "essentials", "tierlists", "builds", "incarnons", "rivens",
                         "baro")}


FOCUS_LABELS = {"balanced": "Balanced", "progress": "Story and unlocks", "power": "Get stronger",
                "mastery": "Mastery Rank", "plat": "Make Platinum", "endgame": "Endgame", "chill": "Chill (low effort)",
                "achievements": "Achievement hunter"}
KIND_BASE = {"quest": 60, "task": 50, "goal": 75, "unlock": 55, "essential": 35, "event": 58, "info": 40}
# Recurring events DE's data doesn't describe (no tooltip); checked on the wiki 2026-12-11.
EVENT_TIPS = {
    "Razorback Armada": "Everyone needs a Razorback Cipher to get in: the blueprint comes by inbox and takes 4 "
                        "Cryptographic ALU (Archwing missions), Polymer Bundles and Gallium. Win 3 times for 200,000 "
                        "credits and an Orokin Catalyst.",
}
# Activities that matter most, before focus bonuses (rough value per minute from the research).
TASK_VALUE = {"archon_hunt": 30, "sortie": 22, "incursions": 20, "circuit_sp": 24, "circuit": 18, "deep_archimedea": 20,
              "temporal_archimedea": 18, "netracells": 16, "nightwave": 14, "maroo": 15, "baro": 26, "teshin": 12,
              "acrithis": 14, "bird3": 14, "standing": 10, "descendia": 14, "palladino": 8, "yonta": 8, "kaya": 8,
              "kahl": 10, "icebind": 12, "kuva_trades": 6, "focus": 6, "clan_initiative": 6, "clem": 2, "login": 1,
              "relay_blessing": 3, "varzia": 9, "arbitration": 9}


def now_utc():
    return W.utcnow()


def _parse(ts):
    try:
        return dt.datetime.fromisoformat(str(ts).replace("Z", "+00:00"))
    except ValueError:
        return None


# ---------------- what the player has done ----------------

def player_view(player, log, db, steam=None):
    """Merge the player's own ticks with what the log and Steam achievements show. A manual tick always wins."""
    steam = steam or {}
    detected = dict(steam.get("quests") or {})
    source = dict.fromkeys(detected, "steam")  # the Progress tab says where a "done" came from
    by_key = {q["key"]: q["id"] for q in db["quests"]["quests"] if q.get("key")}
    for key, done in (log or {}).get("quests", {}).items():
        short = key.replace("/Lotus/Types/Keys/", "").replace("/Lotus/Types/Gameplay/", "")
        if short in by_key:
            detected[by_key[short]] = done
            source[by_key[short]] = "log"
    quests = {}
    order = db["quests"]["quests"]
    for q in order:
        manual = (player.get("quests") or {}).get(q["id"])
        quests[q["id"]] = manual if manual is not None else detected.get(q["id"])
    # A detected later main quest implies the earlier ones in its chain.
    changed = True
    while changed:
        changed = False
        for q in order:
            if quests.get(q["id"]):
                for r in q.get("requires", []):
                    if quests.get(r) is None:
                        quests[r] = True
                        changed = True
    band = (log or {}).get("mr_band")
    mr, mr_source = player.get("mr"), "manual"
    if mr is None and steam.get("mr") is not None:
        mr, mr_source = steam["mr"], "steam"  # exact: the highest Mastery Rank achievement on Steam
    if band and (mr is None or (mr_source == "steam" and band[0] > mr)):
        mr, mr_source = band[0], "log"  # Steam misses ranks earned outside Steam; the game's own icon doesn't
    flags = dict(player.get("flags") or {})
    standing = dict(player.get("standing") or {})
    return {"quests": {k: bool(v) for k, v in quests.items()}, "known": {k: v is not None for k, v in quests.items()},
            "detected": detected, "detected_from": source, "mr": mr if mr is not None else 0,
            "mr_known": mr is not None, "mr_band": band,
            "mr_source": mr_source if mr is not None else None,
            "flags": flags, "standing": standing, "owned": player.get("owned") or {}}


def check(req, pv, db):
    """Is a requirement met? Returns (ok, [plain-words reasons it isn't])."""
    req = req or {}
    names = {q["id"]: q["name"] for q in db["quests"]["quests"]}
    missing = []
    for qid in req.get("quests", []):
        if not pv["quests"].get(qid):
            name = names.get(qid, qid)
            # "Finish Tau" reads like the system
            missing.append(f"Finish {name}" if " " in name else f"Finish the {name} quest")
    if req.get("mr") and pv["mr"] < req["mr"]:
        missing.append(f"Reach Mastery Rank {req['mr']}")
    for f in req.get("flags", []):
        if not pv["flags"].get(f):
            missing.append({"steel_path": "Unlock the Steel Path",
                            "arbitrations": "Unlock Arbitrations (Eris junction)",
                            "clan": "Join a clan"}.get(f, f))
    if req.get("standing") and not pv["standing"].get(req["standing"]):
        missing.append(req["standing"])
    return not missing, missing


# ---------------- daily and weekly tasks ----------------

def period_key(act, world, now):
    p = act["period"]
    if p == "daily":
        return "D" + W.daily_key(now), W.next_daily(now)
    if p == "weekly":
        return W.weekly_key(now), W.next_weekly(now)
    if p == "sortie":
        exp = (world.get("sortie") or {}).get("expiry")
        if not exp:  # no world state yet (offline): a daily key, so a tick isn't lost on a ghost key
            return "S" + W.daily_key(now), W.next_daily(now)
        return "S" + str(exp), _parse(exp)
    if act["id"] == "baro":
        b = world.get("baro") or {}
        return ("B" + str(b.get("activation")),
                _parse(b.get("expiry")) if b.get("active") else _parse(b.get("activation")))
    if act["id"] == "varzia":
        v = world.get("varzia") or {}
        return "V" + str(v.get("expiry")), _parse(v.get("expiry"))
    if act["id"] == "nightwave":
        return "N" + W.daily_key(now), W.next_daily(now)
    if act["id"] == "arbitration":
        nxt = (now + dt.timedelta(hours=1)).replace(minute=0, second=0, microsecond=0)
        return "A" + now.strftime("%Y%m%d%H"), nxt
    return "D" + W.daily_key(now), W.next_daily(now)


def tasks(pv, player, world, db, settings, now):
    done = player.get("done") or {}
    avoid = set(settings.get("avoid") or [])
    out = []
    for act in db["activities"]["activities"]:
        if act["id"] in avoid:
            continue
        ok, missing = check(act.get("requires"), pv, db)
        if act["id"] == "baro" and not (world.get("baro") or {}).get("active"):
            b = world.get("baro") or {}
            if b.get("activation"):
                t = _task(act, "B" + str(b["activation"]), _parse(b["activation"]), done, ok, missing, world, db,
                          upcoming=True)
                t["name"] = "Baro Ki'Teer arrives"  # the activity's own name says he's here
                out.append(t)
            continue
        if act["id"] == "varzia" and not world.get("varzia"):
            continue
        key, resets = period_key(act, world, now)
        out.append(_task(act, key, resets, done, ok, missing, world, db))
    return out


def _task(act, key, resets, done, ok, missing, world, db=None, upcoming=False):
    t = {k: act.get(k) for k in ("id", "name", "period", "minutes", "where", "reward", "why", "focus", "travel")}
    t.update(key=key, resets=W.iso(resets) if resets else None, done=act["id"] in (done.get(key) or []),
             locked=not ok, missing=missing, upcoming=upcoming)
    detail = world_detail(act.get("world") or act["id"], world, act["id"], db)
    if detail:
        t["detail"] = detail
    return t


def world_detail(key, world, act_id=None, db=None):
    if key == "sortie" and world.get("sortie"):
        s = world["sortie"]
        return [f'{m["type"]} on {m["node"]}: {m["modifier"]}' for m in s["missions"]]
    if key == "archonHunt" and world.get("archonHunt"):
        a = world["archonHunt"]
        return [f'{a.get("boss") or "Archon"} '
                f'({a.get("faction") or ""})'] + [f'{m["type"]} on {m["node"]}' for m in a["missions"]]
    if key == "teshin" and world.get("teshin"):
        t = world["teshin"]
        return [f'This week: {t["item"]} for {t["cost"]} Steel Essence']
    if key == "circuit" and world.get("circuit"):
        c = world["circuit"]
        lines = []
        if c.get("normal") and act_id != "circuit_sp":  # each Circuit card shows only its own rewards
            lines.append("Warframes this week: " + ", ".join(c["normal"]))
        if c.get("hard") and act_id != "circuit":
            lines.append("Incarnon adapters this week: " + ", ".join(c["hard"]))
            later = builds.circuit_next((db or {}).get("incarnons", {}).get("circuit"), c["hard"])
            if later:
                lines.append("Next week: " + ", ".join(later))
        return lines
    if key == "baro" and world.get("baro"):
        b = world["baro"]
        if b.get("active"):
            top = [i["item"] for i in b.get("inventory", []) if "Primed" in (i.get("item") or "")][:6]
            return [f'At {b.get("location")}'] + ([f'Primed mods: {", ".join(top)}'] if top else [])
        return [f'Arrives at {b.get("location")}']
    if key == "nightwave" and world.get("nightwave"):
        return [f'{c.get("title")}' + (f': {c["desc"]}' if c.get("desc") else "")
                + (f' ({c["standing"]:,})' if isinstance(c.get("standing"), int) else "")
                for c in world["nightwave"]["challenges"]][:8]
    if key == "varzia" and world.get("varzia"):
        return ["Prime Resurgence: " + ", ".join(world["varzia"]["items"][:8])]
    if key == "archimedea" and world.get("archimedea"):
        want = {"deep_archimedea": "CT_LAB", "temporal_archimedea": "CT_HEX"}.get(act_id)
        return [f'{m["type"] or "?"}: {m.get("deviation") or "no deviation"}'
                + (f' (risks: {", ".join(m["risks"])})' if m.get("risks") else "")
                for a in world["archimedea"] if not want or a["type"] == want for m in a["missions"]]
    if key == "clan" and world.get("clan"):
        return [f'Bonus region: {world["clan"]["region"]}']
    return None


# ---------------- the next step ----------------

def _unlocks(text):
    """'Unlocks your Operator...': the quest list keeps the capital, where the text is a subtitle."""
    return text[0].lower() + text[1:] if text.split(" ", 1)[0] in ("Your", "The", "Part", "A", "An") else text


def next_steps(pv, task_list, player, world, db, settings, gamedata, now, achievements=None):
    focus = settings.get("focus", "balanced")
    budget = None if settings.get("session_unlimited") else settings.get("session_minutes", 60)  # None: no clock
    avoid = set(settings.get("avoid") or [])
    dismissed = player.get("dismissed") or {}
    cards = []

    def add(card):
        until = dismissed.get(card["id"])
        if until and (until == "forever" or (_parse(until) and _parse(until) > now)):
            return
        if card.get("tag") and card["tag"] in avoid:  # only a tagged card can be on the "never suggest" list
            return
        bonus = 12 if focus in (card.get("focus") or []) or "all" in (card.get("focus") or []) else 0
        if focus == "balanced":
            bonus = 6
        if focus == "progress" and card["kind"] in ("quest", "unlock"):
            bonus += 20  # "Story and unlocks": the story beats a weekly activity, however long the quest
        mins = card.get("minutes") or 20
        effort = 8 if budget and mins > budget else 0
        card["score"] = KIND_BASE.get(card["kind"], 40) + card.pop("value", 0) + bonus - effort + card.pop("urgency", 0)
        cards.append(card)

    # 1. The story: next main quest (the Tau chain is urgent this week).
    qmap = {q["id"]: q for q in db["quests"]["quests"]}
    for q in db["quests"]["quests"]:
        if not q.get("main") or pv["quests"].get(q["id"]):
            continue
        before = q.get("requires", []) + q.get("needs", [])  # needs: suggested first, never assumed done
        ok, missing = check({"quests": before}, pv, db)
        avail = _parse(q.get("available")) if q.get("available") else None
        if avail and avail > now:
            if ok:
                add({"id": f"quest:{q['id']}:soon", "kind": "info", "title": f"{q['name']} unlocks soon",
                     "why": f"You're ready: it goes live {W.iso(avail)}.", "when": W.iso(avail),
                     "steps": [q["unlocks"]], "minutes": q.get("minutes"), "focus": ["all"], "value": 5})
            break
        tau_chain = q.get("arc") == "Tau"
        if not ok:
            side = [r for r in before if not pv["quests"].get(r) and not qmap.get(r, {}).get("main")]
            # only a side quest stands in the way (Tau needs Rising Tide): say so
            if side and len(side) == len(missing):
                s = qmap[side[0]]
                add({"id": f"quest:{s['id']}", "kind": "quest", "title": f"Play {s['name']}",
                     "why": f"Needed before you can play {q['name']}. Unlocks {_unlocks(s['unlocks'])}.",
                     "steps": [s.get("start", "Codex > Quests"),
                               "Already done it? Press 'I finished it' so the coach knows."],
                     "where": s.get("where", "Codex > Quests"), "minutes": s.get("minutes"), "quest": s["id"],
                     "focus": ["progress", "all"] if tau_chain else ["progress"],
                     "value": 18 if tau_chain else 8, "urgency": 10 if tau_chain else 0})
                break
            continue
        add({"id": f"quest:{q['id']}", "kind": "quest", "title": f"Play {q['name']}",
             "why": f"Unlocks {_unlocks(q['unlocks'])}."
                    + (" Needed for the Tau quest."
                       if tau_chain and q["id"] != "tau" and "Tau quest" not in q["unlocks"] else ""),
             "steps": [q.get("start", "Codex > Quests"),
                       "Further along? Tick the last story quest you finished in Progress: the ones before it "
                       "tick themselves."],
             "where": q.get("where", "Codex > Quests"), "minutes": q.get("minutes"),
             "quest": q["id"], "focus": ["progress", "all"] if tau_chain else ["progress"],
             "value": 18 if tau_chain else 8, "urgency": 10 if tau_chain else 0})
        break

    # 1b. Side quests that open weekly activities (lower than the story; one at a time).
    for qid in ("veilbreaker", "zariman", "stolen_dreams", "sayas_vigil", "new_strange", "rising_tide", "clem"):
        q = qmap.get(qid)
        if not q or pv["quests"].get(qid) or any(c["id"] == f"quest:{qid}" for c in cards):
            continue
        ok, _ = check({"quests": q.get("requires", []), "mr": q.get("mr")}, pv, db)
        if ok:
            add({"id": f"quest:{qid}", "kind": "quest", "title": f"Play {q['name']}",
                 "why": f"Unlocks {_unlocks(q['unlocks'])}.",
                 "steps": [q.get("start", "Codex > Quests"),
                           "Already done it? Press 'I finished it' so the coach knows."],
                 "where": q.get("where", "Codex > Quests"), "minutes": q.get("minutes"), "quest": qid,
                 "focus": ["progress", "power"], "value": 0})
            break

    # 2. Daily and weekly tasks that are open.
    for t in task_list:
        if t["done"] or t["locked"] or t.get("upcoming"):
            continue
        urgency = 0
        resets = _parse(t.get("resets"))
        if resets:
            hours = (resets - now).total_seconds() / 3600
            if t["period"] in ("weekly",) and hours < 36:
                urgency = 12
            elif hours < 3:
                urgency = 10
        add({"id": f"task:{t['id']}:{t['key']}", "kind": "task", "title": t["name"],
             "why": t.get("why") or t.get("reward"),
             "steps": [t["where"]] + (t.get("detail") or [])[:3], "minutes": t.get("minutes"), "activity": t["id"],
             "expires": t.get("resets"), "focus": t.get("focus"), "value": TASK_VALUE.get(t["id"], 5),
             "urgency": urgency})

    # 3. The player's own goals.
    guides = {g["id"]: g for g in db["guides"]["guides"]}
    for goal in player.get("goals") or []:
        if goal.get("done"):
            continue
        g = guides.get(goal.get("guide") or "")
        if g:
            prog = set((player.get("guide_progress") or {}).get(g["id"], []))
            nxt = next(((i, s) for i, s in enumerate(g["steps"]) if i not in prog), None)
            if not nxt:
                continue
            add({"id": f"goal:{goal['id']}", "kind": "goal", "title": g["title"],
                 "why": f"Your goal. Step {nxt[0] + 1} of {len(g['steps'])}.",
                 "steps": [nxt[1]["text"]], "guide": g["id"], "step": nxt[0],
                 "where": nxt[1].get("where") or nxt[1].get("node"),
                 "minutes": g.get("minutes"), "focus": ["all"], "value": 10 if goal.get("pinned") else 0})
        elif goal.get("achievement") and achievements:
            a = achievements.get(goal["achievement"])
            if a and not a["done"]:
                add({"id": f"goal:{goal['id']}", "kind": "goal", "title": f"Achievement: {a['name']}", "why": a["desc"],
                     "steps": a["steps"][:3], "guide": a.get("guide"), "quest": a.get("quest"), "achievement": a["api"],
                     "minutes": 30, "focus": ["all"], "value": 10 if goal.get("pinned") else 0})
        elif goal.get("item") and gamedata and gamedata.ready:
            info = gamedata.info(goal["item"])
            add({"id": f"goal:{goal['id']}", "kind": "goal", "title": f"Get {info['name']}", "why": "Your goal.",
                 "steps": where_lines(info) or ["Check the Market tab: it may be quicker to buy."],
                 "item": info["name"],
                 "minutes": 30, "focus": ["all"], "value": 10 if goal.get("pinned") else 0})
        elif goal.get("build"):
            b = next((x for x in player.get("builds") or [] if x["id"] == goal["build"]), None)
            if not b:
                continue
            owned = set(b.get("have") or []) | set(player.get("_fitted") or [])
            if owned & {"Orokin Reactor", "Orokin Catalyst"}:
                owned.add("Orokin Reactor or Catalyst")
            parts = ([b["item"]] + b["mods"] + b["arcanes"] + (["Forma"] if b.get("forma") else [])
                     + (["Orokin Reactor or Catalyst"] if b.get("reactor") else []))
            missing = [x for x in parts if x not in owned]
            steps = []
            for x in missing[:3]:
                lines = where_lines(gamedata.info(x)) if x != "Forma" and gamedata and gamedata.ready else []
                steps.append(f"{x}: {lines[0]}" if lines else f"{x}: check the Market tab")
            add({"id": f"goal:{goal['id']}", "kind": "goal", "title": f"Build: {b['name']}",
                 "why": f"Your build: {len(parts) - len(missing)} of {len(parts)} pieces ready." if missing
                 else "Everything for this build is ready: fit it in your Arsenal.",
                 "steps": steps or ["Fit the mods in your Arsenal, then tick this goal off on the Builds page."],
                 "minutes": 30, "focus": ["all"], "value": 10 if goal.get("pinned") else 0})

    # 4. Big unlocks.
    unlocks = [
        ("steel_path", "Unlock the Steel Path", "steel_path_unlock", {"quests": ["war_within"], "mr": 5},
         "30 Steel Essence a day, Incarnon Genesis, Acolyte arcanes, double star-chart mastery."),
        ("arbitrations", "Unlock Arbitrations", "galvanized", {"quests": ["second_dream"]},
         "Galvanized mods, Endo, Ayatans: clear the Eris junction ('Equip a Focus Lens')."),
    ]
    for flag, title, guide, req, why in unlocks:
        if pv["flags"].get(flag) is True:
            continue
        ok, _ = check(req, pv, db)
        if ok:
            add({"id": f"unlock:{flag}", "kind": "unlock", "title": title, "why": why, "guide": guide,
                 "steps": [guides[guide]["steps"][0]["text"]] if guide in guides else [], "minutes": 120,
                 "focus": ["progress", "endgame", "power"], "value": 6, "flag": flag})
    if pv["owned"].get("Helminth") is None and pv["quests"].get("heart_of_deimos") and pv["mr"] >= 8:
        add({"id": "unlock:helminth", "kind": "unlock", "title": "Build the Helminth", "guide": "helminth",
             "why": "Put any ability on any Warframe; later holds Archon Shards.",
             "steps": [guides["helminth"]["steps"][0]["text"]],
             "minutes": 240, "focus": ["power", "progress"], "value": 5})

    # 5. Time-limited world events.
    for ev in world.get("events") or []:
        if ev.get("rewards"):
            tip = EVENT_TIPS.get(ev["name"]) or (f"Its pieces drop in Archwing missions: {', '.join(ev['drops'])}."
                                                 if ev.get("drops") else None)
            where = f"Its node sits next to {ev['victim']}." if ev.get("victim") else ev.get("node")
            add({"id": f"event:{ev['name']}", "kind": "event", "title": f"Event: {ev['name']}",
                 "why": f"Limited-time rewards: {', '.join(ev['rewards'][:3])}.",
                 "steps": [x for x in (ev.get("tooltip"), tip, where) if x],
                 "expires": ev.get("expiry"), "minutes": 20, "focus": ["all"], "value": 8})
    for inv in world.get("invasions") or []:
        rewards = " / ".join(dict.fromkeys(x for x in (inv["attacker"]["reward"], inv["defender"]["reward"]) if x))
        if any(k in rewards for k in ("Orokin Catalyst", "Orokin Reactor", "Forma", "Exilus", "Wraith", "Vandal")):
            add({"id": f"event:inv:{inv['node']}:{rewards}", "kind": "event", "title": f"Invasion: {rewards}",
                 "why": "Rare reward from an invasion: three quick missions.",
                 "steps": [f"{inv['node']} ({inv['desc']})"],
                 "minutes": 15, "focus": ["progress", "power"], "value": 10})

    # 5b. Achievement hunter focus: the easiest missing achievements.
    if focus == "achievements" and achievements:
        easy = sorted((a for a in achievements.values() if not a["done"] and a["cat"] != "Mastery Rank"),
                      key=lambda a: -(a["rate"] or 0))[:3]
        for i, a in enumerate(easy):
            rate = f" ({a['rate']}% of players have it.)" if a["rate"] is not None else ""
            add({"id": f"ach:{a['api']}", "kind": "goal", "title": f"Achievement: {a['name']}",
                 "why": f"{a['desc']}{rate}",
                 "steps": a["steps"][:3], "guide": a.get("guide"), "quest": a.get("quest"), "achievement": a["api"],
                 "minutes": 30, "focus": ["achievements"], "value": 8 - i * 2})

    # 6. Missing essentials for this Mastery Rank.
    for e in missing_essentials(pv, db)[:2]:
        add({"id": f"essential:{e['name']}", "kind": "essential", "title": f"Get {e['name']}",
             "why": f"{e['why']}. {e['from']}.",
             "steps": [e["from"]], "item": e["name"] if e.get("kind") is None else None, "minutes": 20,
             "focus": ["power"], "value": 4})

    # Your own choices come first: the step you picked, then your pinned goals, then the coach's ranking.
    chosen = player.get("next_id")
    pinned = {f"goal:{g['id']}" for g in player.get("goals") or [] if g.get("pinned")}
    cards.sort(key=lambda c: (c["id"] != chosen, c["id"] not in pinned, -c["score"]))
    return cards


def where_lines(info):
    """Where to get an item, best first, as short lines: one per part for things built from parts."""
    parts = info.get("partSources") or []
    # else its own line (the Dojo, a vendor)
    if parts and (any(p["sources"] for p in parts) or not info.get("sources")):
        return [f'{p["part"]}: {_source_text(p["sources"][0]) if p["sources"] else "no known drop"}'
                for p in info["partSources"]][:4]
    return [_source_text(s) for s in (info.get("sources") or [])[:2]]


def _source_text(s):
    if not s:
        return ""
    if s["kind"] == "mission":
        info = s.get("node_info") or {}
        lv = info.get("levels") or [None, None]
        lvl = f", lv {lv[0]}-{lv[1]}" if lv[0] else ""
        rot = f", rotation {s['rotation']}" if s.get("rotation") else ""
        return f'{s["label"]}: {s["type"]}{rot}{lvl} ({s.get("chance")}%)'
    if s["kind"] == "relic":
        state = "vaulted" if s.get("vaulted") else "farmable"
        farm = s.get("farm") or []
        where = f'; farm it at {farm[0]["label"]}' if farm else ""
        return f'{s["label"]} ({state}, {s.get("chance")}%){where}'
    return f'{s["label"]}' + (f' ({s.get("chance")}%)' if s.get("chance") and s["kind"] != "vendor" else "")


def missing_essentials(pv, db):
    out = []
    for grp in db["essentials"]["groups"]:
        for e in grp["items"]:
            if e["name"] in pv["owned"]:
                continue
            if e["mr"] <= pv["mr"] + 1:
                out.append(dict(e, group=grp["name"]))
    return sorted(out, key=lambda e: e["mr"])


def session_plan(cards, minutes):
    """Fill the player's session: everything that fits, best first; a long top pick gets the time that's left.
    minutes None (no time limit): the top steps in order, however long they take."""
    if minutes is None:
        plan = [{"id": c["id"], "title": c["title"], "minutes": c.get("minutes") or 20}
                for c in cards if c["kind"] != "info"][:6]
        return {"items": plan, "minutes": sum(p["minutes"] for p in plan)}
    plan, used, big = [], 0, None
    for c in cards:
        if c["kind"] == "info":
            continue
        m = c.get("minutes") or 20
        if used + m <= minutes:
            plan.append({"id": c["id"], "title": c["title"], "minutes": m})
            used += m
        elif big is None and not plan:
            big = c
        if used >= minutes:
            break
    if big:  # the top pick is longer than the session: keep half the time for it, quick wins first
        keep = max(30, minutes // 2) if minutes >= 45 else minutes
        while plan and used > minutes - keep:
            used -= plan.pop()["minutes"]
        plan.append({"id": big["id"], "title": f'{big["title"]} (start it)', "minutes": minutes - used})
        used = minutes
    return {"items": plan, "minutes": used}


def progress(pv, db):
    out = []
    for q in db["quests"]["quests"]:
        ok, missing = check({"quests": q.get("requires", []), "mr": q.get("mr")}, pv, db)
        out.append({"id": q["id"], "name": q["name"], "arc": q["arc"], "main": q["main"],
                    "done": pv["quests"].get(q["id"], False), "detected": pv["detected"].get(q["id"]),
                    "from": pv["detected_from"].get(q["id"]), "available": ok, "missing": missing,
                    "unlocks": q["unlocks"], "start": q.get("start"), "minutes": q.get("minutes"),
                    "spoiler": q.get("spoiler", False)})
    return out
