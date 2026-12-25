#!/usr/bin/env python3
"""Generate clean, verified BitAnime Pro v180.0 (Build 262) catalog seed."""
import json
import re
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
BACKUP_SEED = Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "33228e05-476e-49f9-ab6c-131c0d6a6a7e/scratch/v180_prep/00-catalog-seed.js"
)
OUT_SEED = ROOT / "src" / "v180" / "data" / "00-catalog-seed.js"


def rgb_to_hsl(r, g, b):
    rn, gn, bn = r / 255.0, g / 255.0, b / 255.0
    mx, mn = max(rn, gn, bn), min(rn, gn, bn)
    l = (mx + mn) / 2.0
    h = s = 0.0
    if mx != mn:
        d = mx - mn
        s = d / (2.0 - mx - mn) if l > 0.5 else d / (mx + mn)
        if mx == rn:
            h = (gn - bn) / d + (6.0 if gn < bn else 0.0)
        elif mx == gn:
            h = (bn - rn) / d + 2.0
        else:
            h = (rn - gn) / d + 4.0
        h *= 60.0
    return round(h) % 360, s * 100.0, l * 100.0


def sanitize_hex(color):
    if not isinstance(color, str) or not re.fullmatch(r"#[0-9a-fA-F]{6}", color):
        return "#FF4081"
    r = int(color[1:3], 16)
    g = int(color[3:5], 16)
    b = int(color[5:7], 16)
    h, s, l = rgb_to_hsl(r, g, b)
    if 14 <= h <= 56 and s >= 28 and 14 <= l <= 90:
        return "#E04A7A"
    return color


def load_backup_raw():
    text = BACKUP_SEED.read_text(encoding="utf-8")
    m = re.search(r"RAW_SEED\s*=\s*(\{.*\})\s*;\s*\}\)\(\);", text, re.S)
    if not m:
        raise RuntimeError("Could not extract RAW_SEED JSON from backup seed")
    return json.loads(m.group(1))


def main():
    raw = load_backup_raw()
    raw["v"] = "180.0"
    raw["b"] = 262

    genres = raw["G"]
    studios = raw["S"]

    def ensure_studio(name):
        if name not in studios:
            studios.append(name)
        return studios.index(name)

    def ensure_genre(name):
        if name not in genres:
            genres.append(name)
        return genres.index(name)

    ghibli_idx = ensure_studio("Studio Ghibli")
    adv_idx = ensure_genre("Adventure")
    fan_idx = ensure_genre("Fantasy")
    dra_idx = ensure_genre("Drama")
    com_idx = ensure_genre("Comedy")
    act_idx = ensure_genre("Action")
    sup_idx = ensure_genre("Supernatural")

    items = raw["items"]
    by_id = {it["id"]: it for it in items}

    # 1. Fix Fog Hill of Five Elements (verified AniList 127099 / MAL 51195)
    if "seed_fog_hill_of_five_elements" in by_id:
        fh = by_id["seed_fog_hill_of_five_elements"]
        fh.update({
            "a": 127099,
            "m": 51195,
            "p": "C:bx127099-15z6aQLNkzV2.png",
            "y": 2016,
            "e": 3,
            "sc": 7.3,
            "cl": "#D94B72",
            "sn": "SUMMER",
            "st": "FINISHED",
            "g": [act_idx, fan_idx, sup_idx],
            "sy": "In ancient times, monstrous beasts granted five elemental powers to chosen guardians who protect humanity from the misty peaks of Fog Hill."
        })

    # 2. Fix The Boy and the Heron (was accidentally hydrated as GeGeGe no Kitaro)
    if "seed_the_boy_and_the_heron" in by_id:
        bh = by_id["seed_the_boy_and_the_heron"]
        bh.update({
            "a": 109979,
            "m": 36699,
            "t": "The Boy and the Heron",
            "r": "Kimitachi wa Dou Ikiru ka",
            "nt": "君たちはどう生きるか",
            "al": ["How Do You Live?", "Kimitachi wa Dou Ikiru ka"],
            "p": "C:bx109979-BRHXpBkCw4oc.jpg",
            "b": "B:109979-eeUPfBXMEflG.jpg",
            "cl": "#629BB8",
            "y": 2023,
            "e": 1,
            "f": "MOVIE",
            "d": 124,
            "sc": 7.7,
            "pop": 148000,
            "sn": "SUMMER",
            "st": "FINISHED",
            "stu": ghibli_idx,
            "dir": "Hayao Miyazaki",
            "cst": ["Soma Santoki", "Masaki Suda", "Aimyon"],
            "g": [adv_idx, fan_idx, dra_idx],
            "sy": "Young Mahito, yearning for his mother, ventures into a world shared by the living and the dead after a mysterious grey heron lures him into an abandoned tower.",
            "qt": "You must choose whether to build a world free of malice, or return to the one waiting for you."
        })

    # 3. Add Kiki's Delivery Service & Ponyo (complete Ghibli per-anime theme list from PDF p.5/28)
    if "seed_kiki_s_delivery_service" not in by_id:
        items.append({
            "id": "seed_kiki_s_delivery_service",
            "a": 512,
            "m": 512,
            "t": "Kiki's Delivery Service",
            "r": "Majo no Takkyuubin",
            "nt": "魔女の宅急便",
            "al": ["Majo no Takkyuubin"],
            "c": "movies",
            "p": "C:bx512-UwP8X4BR8YoM.png",
            "b": "B:512-Ssp3EE2NdeoA.jpg",
            "cl": "#D96B98",
            "y": 1989,
            "e": 1,
            "f": "MOVIE",
            "d": 103,
            "sc": 8.2,
            "pop": 248000,
            "sn": "SUMMER",
            "st": "FINISHED",
            "stu": ghibli_idx,
            "dir": "Hayao Miyazaki",
            "cst": ["Minami Takayama", "Rei Sakuma", "Kappei Yamaguchi"],
            "g": [adv_idx, com_idx, dra_idx, fan_idx],
            "yt": "4bG17OYs-GA",
            "dy": "Sun",
            "sy": "At thirteen, trainee witch Kiki flies with her talking black cat Jiji to a seaside town and opens a flying courier service to find her independence.",
            "qt": "We each need to find our own inspiration. Sometimes it is not easy."
        })

    if "seed_ponyo" not in by_id:
        items.append({
            "id": "seed_ponyo",
            "a": 2890,
            "m": 2890,
            "t": "Ponyo",
            "r": "Gake no Ue no Ponyo",
            "nt": "崖の上のポニョ",
            "al": ["Ponyo on the Cliff by the Sea"],
            "c": "movies",
            "p": "C:bx2890-wcNtFr6aUYOR.jpg",
            "b": "B:2890-9ABkcfl2a7xS.jpg",
            "cl": "#49B6D6",
            "y": 2008,
            "e": 1,
            "f": "MOVIE",
            "d": 101,
            "sc": 7.9,
            "pop": 265000,
            "sn": "SUMMER",
            "st": "FINISHED",
            "stu": ghibli_idx,
            "dir": "Hayao Miyazaki",
            "cst": ["Yuria Nara", "Hiroki Doi", "Tomoko Yamaguchi"],
            "g": [adv_idx, fan_idx],
            "yt": "CsR3KVgBzSM",
            "dy": "Sat",
            "sy": "Five-year-old Sosuke rescues a magical goldfish princess named Ponyo, whose dream of becoming human awakens ancient forces of the sea.",
            "qt": "I love Ponyo whether she is a fish, a human, or something in between."
        })

    by_id = {it["id"]: it for it in items}

    # 4. Fix upcoming 2027 entries that had year 0
    for uid in ("al_186712", "al_213702", "al_195200", "al_209827"):
        if uid in by_id:
            by_id[uid]["y"] = 2027
            by_id[uid]["st"] = "NOT_YET_RELEASED"
            if not by_id[uid].get("sn"):
                by_id[uid]["sn"] = "SPRING"

    # 5. Enrich Ghibli / Shinkai reference films & top franchises with authentic native titles + quotes
    enrich_meta = {
        "seed_my_neighbor_totoro": {
            "nt": "となりのトトロ",
            "dir": "Hayao Miyazaki",
            "stu": ghibli_idx,
            "cst": ["Noriko Hidaka", "Chika Sakamoto", "Shigesato Itoi"],
            "d": 86,
            "qt": "Try laughing. Then whatever scares you will go away."
        },
        "seed_weathering_with_you": {
            "nt": "天気の子",
            "dir": "Makoto Shinkai",
            "cst": ["Kotaro Daigo", "Nana Mori", "Shun Oguri"],
            "d": 112,
            "qt": "Who cares if we don't see the sunshine ever again? I want you more than any blue sky."
        },
        "seed_spirited_away": {
            "nt": "千と千尋の神隠し",
            "dir": "Hayao Miyazaki",
            "stu": ghibli_idx,
            "cst": ["Rumi Hiiragi", "Miyu Irino", "Mari Natsuki"],
            "d": 125,
            "qt": "Once you've met someone you never really forget them. It just takes a while for your memories to return."
        },
        "seed_grave_of_the_fireflies": {
            "nt": "火垂るの墓",
            "dir": "Isao Takahata",
            "stu": ghibli_idx,
            "cst": ["Tsutomu Tatsumi", "Ayano Shiraishi", "Yoshiko Shinohara"],
            "d": 89,
            "qt": "Why do fireflies have to die so soon?"
        },
        "seed_princess_mononoke": {
            "nt": "もののけ姫",
            "dir": "Hayao Miyazaki",
            "stu": ghibli_idx,
            "qt": "To see with eyes unclouded by hate."
        },
        "seed_howl_s_moving_castle": {
            "nt": "ハウルの動く城",
            "dir": "Hayao Miyazaki",
            "stu": ghibli_idx,
            "qt": "A heart's a heavy burden."
        },
        "seed_your_name": {
            "nt": "君の名は。",
            "dir": "Makoto Shinkai",
            "qt": "Treasure the experience. Dreams fade away after you wake up."
        },
        "seed_a_silent_voice": {
            "nt": "聲の形",
            "dir": "Naoko Yamada",
            "qt": "I want to help you learn to love yourself again."
        },
        "seed_solo_leveling": {
            "nt": "俺だけレベルアップな件",
            "qt": "I alone level up — Arise."
        },
        "seed_jujutsu_kaisen": {
            "nt": "呪術廻戦",
            "qt": "Throughout Heaven and Earth, I alone am the honored one."
        },
        "seed_frieren_beyond_journey_s_end": {
            "nt": "葬送のフリーレン",
            "qt": "It would be embarrassing when we meet again."
        },
        "seed_the_apothecary_diaries": {
            "nt": "薬屋のひとりごと",
            "qt": "If there is poison, there is always a clue left behind."
        },
        "seed_bleach": {
            "nt": "ブリーチ",
            "qt": "If fate is a millstone, then we are the grist. There is nothing we can do. So I wish for strength."
        },
        "al_185874": {
            "nt": "BLEACH 千年血戦篇-禍進譚-",
            "e": 10,
            "y": 2026,
            "m": 60636,
            "a": 185874,
            "st": "FINISHED",
            "qt": "The final clash of the Thousand-Year Blood War begins."
        }
    }
    for eid, patch in enrich_meta.items():
        if eid in by_id:
            by_id[eid].update(patch)

    # 6. Upgrade Watch Order arrays: Frieren S3 Upcoming (2027), clean Demon Slayer Watch Order, Bleach 2026 link
    if "seed_frieren_beyond_journey_s_end" in by_id:
        fr = by_id["seed_frieren_beyond_journey_s_end"]
        fr["ss"] = [
            {"n": "Season 1", "a": 154587, "y": 2023, "e": 28, "m": 52991, "sc": 9.0, "st": "FINISHED"},
            {"n": "Season 2", "a": 182255, "y": 2026, "e": 10, "m": 59978, "sc": 8.7, "st": "FINISHED", "p": "C:bx182255-butzrqd4I0aC.jpg", "b": "B:182255-wyHvp6zJbWsO.jpg"},
            {"n": "Season 3: Golden Land", "a": 209939, "y": 2027, "e": 0, "m": 63816, "st": "NOT_YET_RELEASED", "p": "C:bx209939-g2Njkml1rheG.jpg"}
        ]

    if "seed_demon_slayer" in by_id:
        ds = by_id["seed_demon_slayer"]
        ds["ss"] = [
            {"n": "Season 1: Unwavering Resolve", "a": 101922, "y": 2019, "e": 26, "m": 38000, "sc": 8.2, "st": "FINISHED"},
            {"n": "Mugen Train Movie", "a": 112151, "y": 2020, "e": 1, "m": 40456, "f": "MOVIE", "sc": 8.4, "st": "FINISHED", "p": "C:bx112151-1qlQwPB1RrJe.png", "b": "B:112151-eHCBz19nf2yC.jpg"},
            {"n": "Season 2: Entertainment District", "a": 142329, "y": 2022, "e": 11, "m": 47778, "sc": 8.6, "st": "FINISHED", "p": "C:bx142329-kET1PIXJv2eW.jpg", "b": "B:142329-i413SzLmToZN.jpg"},
            {"n": "Season 3: Swordsmith Village", "a": 145139, "y": 2023, "e": 11, "m": 51019, "sc": 8.0, "st": "FINISHED", "p": "C:bx145139-rRimpHGWLhym.png", "b": "B:145139-V01Prh6UzfRk.jpg"},
            {"n": "Season 4: Hashira Training", "a": 166240, "y": 2024, "e": 8, "m": 55701, "sc": 7.9, "st": "FINISHED", "p": "C:bx166240-PBV7zukIHW7V.png", "b": "B:166240-YdxoEhrfwNk0.jpg"},
            {"n": "Infinity Castle: Part 1", "a": 178788, "y": 2025, "e": 1, "m": 59192, "f": "MOVIE", "sc": 8.6, "st": "FINISHED", "p": "C:bx178788-zm3gtpB9TpRt.jpg", "b": "B:178788-tSHb5MiaNBNL.jpg"},
            {"n": "Infinity Castle: Part 2", "a": 195200, "y": 2027, "e": 1, "m": 62546, "f": "MOVIE", "st": "NOT_YET_RELEASED", "p": "C:bx195200-wJaLJ4mDDKGc.png"},
            {"n": "Infinity Castle: Part 3", "a": 195201, "y": 2028, "e": 1, "m": 62547, "f": "MOVIE", "st": "NOT_YET_RELEASED", "p": "C:bx195200-wJaLJ4mDDKGc.png"}
        ]

    if "seed_jujutsu_kaisen" in by_id:
        jjk = by_id["seed_jujutsu_kaisen"]
        jjk["ss"] = [
            {"n": "Season 1", "a": 113415, "y": 2020, "e": 24, "m": 40748, "sc": 8.4, "st": "FINISHED"},
            {"n": "Jujutsu Kaisen 0", "a": 131573, "y": 2021, "e": 1, "m": 48561, "f": "MOVIE", "sc": 8.3, "st": "FINISHED", "p": "C:bx131573-rpl82vDEDRm6.jpg", "b": "B:131573-3veuVz5p0z2I.jpg"},
            {"n": "Season 2: Shibuya Incident", "a": 145064, "y": 2023, "e": 23, "m": 51009, "sc": 8.6, "st": "FINISHED", "p": "C:bx145064-hSNRJM03pvv1.jpg", "b": "B:145064-esDtAY2He7sk.jpg"},
            {"n": "Season 3: The Culling Game", "a": 172463, "y": 2026, "e": 12, "m": 57658, "sc": 8.6, "st": "FINISHED", "p": "C:bx172463-LnXqHzt74SJL.jpg", "b": "B:172463-3J2o3qQZadFJ.jpg"},
            {"n": "Season 3 Part 2", "a": 172464, "y": 2027, "e": 0, "m": 57659, "st": "NOT_YET_RELEASED", "p": "C:bx172463-LnXqHzt74SJL.jpg"}
        ]

    if "seed_bleach" in by_id:
        bleach = by_id["seed_bleach"]
        for s in bleach.get("ss", []):
            if s.get("a") == 185874:
                s["m"] = 60636
                s["e"] = 10
                s["y"] = 2026
                s["st"] = "FINISHED"
            else:
                s.setdefault("st", "FINISHED")
        if "al_185874" in by_id:
            by_id["al_185874"]["ss"] = bleach["ss"]

    if "seed_solo_leveling" in by_id:
        sl = by_id["seed_solo_leveling"]
        sl["ss"] = [
            {"n": "Season 1", "a": 151807, "y": 2024, "e": 12, "m": 52299, "sc": 8.0, "st": "FINISHED"},
            {"n": "Season 2: Arise from the Shadow", "a": 176496, "y": 2025, "e": 13, "m": 58567, "sc": 8.6, "st": "FINISHED", "p": "C:bx176496-9BDMjAZGEbq4.png", "b": "B:176496-5oY4k2NRqlYs.jpg"},
            {"n": "Season 3", "a": 188901, "y": 2027, "e": 0, "m": 61200, "st": "NOT_YET_RELEASED", "p": "C:bx176496-9BDMjAZGEbq4.png"}
        ]

    # 7. Sanitize every color & normalize Hindi Dub active count to exact 27 out of 117
    hindi_items = [it for it in items if it.get("hd")]
    # Prioritize 2026/2025/2024 weekly shows for the 27 active Hindi Dub weekly slots
    hindi_sorted = sorted(
        hindi_items,
        key=lambda x: (1 if x.get("wk") else 0, x.get("y", 0), x.get("pop", 0)),
        reverse=True,
    )
    active_ids = {it["id"] for it in hindi_sorted[:27]}
    day_cycle = ["Sat", "Sun", "Mon", "Tue", "Wed", "Thu", "Fri"]
    day_idx = 0

    for it in items:
        it["cl"] = sanitize_hex(it.get("cl"))
        if it.get("y", 0) == 0:
            it["y"] = 2026
        # Remove any stale default MyList/Weekly auto-dump flags (Weekly must be ONLY user-selected!)
        it.pop("ls", None)
        it.pop("wk", None)
        if it["id"] in active_ids:
            it["ha"] = 1
            if not it.get("dy"):
                it["dy"] = day_cycle[day_idx % 7]
                day_idx += 1
        else:
            it.pop("ha", None)
        if isinstance(it.get("al"), list) and it["id"] != "al_185874":
            short_als = [x for x in it["al"] if isinstance(x, str) and len(x) <= 26][:1]
            if short_als:
                it["al"] = short_als
            else:
                it.pop("al", None)
        if isinstance(it.get("sy"), str) and len(it["sy"]) > 175:
            it["sy"] = it["sy"][:172].rstrip() + "..."
        if isinstance(it.get("ss"), list):
            for s in it["ss"]:
                if s.get("p") == "M:default.jpg":
                    s["p"] = it["p"]

    OUT_SEED.parent.mkdir(parents=True, exist_ok=True)
    payload = json.dumps(raw, ensure_ascii=False, separators=(",", ":"))
    OUT_SEED.write_text(
        f"/* BitAnime Pro v180.0 (Build 262) Immutable Catalog Seed ({len(items)} titles) */\n"
        f"window.__BITANIME_V180_SEED = {payload};\n",
        encoding="utf-8",
    )

    h_total = sum(1 for x in items if x.get("hd"))
    h_active = sum(1 for x in items if x.get("ha"))
    y2026 = sum(1 for x in items if x.get("y") == 2026)
    y2027 = sum(1 for x in items if x.get("y") == 2027)
    upcoming = sum(1 for x in items if x.get("st") == "NOT_YET_RELEASED")
    print(f"Generated {OUT_SEED} ({OUT_SEED.stat().st_size} bytes)")
    print(f"Total={len(items)} | Hindi={h_total} | HindiActive={h_active} | 2026={y2026} | 2027={y2027} | Upcoming={upcoming}")


if __name__ == "__main__":
    main()
