#!/usr/bin/env python3
"""
BitAnime Pro v178.0 (Build 260) — Verified Immutable Catalog Seed Generator

Merges curated user library (v175-9-index.html CURATED_SEED), multi-season Watch Orders
(posters.manifest.json + antigravity-v176 seed), mandatory Bleach 2026 (185874 / MAL 60636)
and 4 Ghibli/Shinkai reference films, then hydrates real metadata from key-free AniList GraphQL.
Emits compact, orange-free, placeholder-free src/v178/data/00-catalog-seed.js.
"""
import html as html_lib
import json
import math
import pathlib
import re
import subprocess
import sys
import time
import urllib.error
import urllib.request

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_PATH = ROOT / "src/v178/data/00-catalog-seed.js"
CACHE_PATH = pathlib.Path(
    "/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/"
    "33228e05-476e-49f9-ab6c-131c0d6a6a7e/scratch/v178_anilist_cache.json"
)

ANILIST_URL = "https://graphql.anilist.co"
AL_COV_PREFIX = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/"
AL_MED_PREFIX = "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/"
AL_BAN_PREFIX = "https://s4.anilist.co/file/anilistcdn/media/anime/banner/"
MAL_IMG_PREFIX = "https://cdn.myanimelist.net/images/anime/"

BLEACH_2026_AL = 185874
BLEACH_2026_MAL = 60636  # Locked canonical MAL ID (NEVER 60602)
BLEACH_2026_POSTER = AL_COV_PREFIX + "bx185874-aU3e6tBT6wwA.jpg"
BLEACH_2026_BANNER = AL_BAN_PREFIX + "185874-IdGyh1EBG91I.jpg"

# Verified AniList IDs for titles that lacked IDs in reference seed or are mandatory fixtures
KNOWN_ANILIST_IDS = {
    "my neighbor totoro": 523,
    "weathering with you": 106286,
    "spirited away": 199,
    "grave of the fireflies": 578,
    "bleach thousand year blood war the calamity": 185874,
    "naruto shippuden": 1735,
    "hunter x hunter": 11061,
    "sakamoto days": 177709,
    "akame ga kill": 20613,
    "samurai champloo": 205,
    "dororo": 101347,
    "fullmetal alchemist brotherhood": 5114,
    "hell s paradise": 128893,
    "hells paradise": 128893,
    "dragon ball z": 813,
    "dragon ball super": 21175,
    "ranking of kings": 113717,
    "darling in the franxx": 99423,
    "delicious in dungeon": 153518,
    "konosuba": 21202,
    "the eminence in shadow": 130298,
    "the rising of the shield hero": 99263,
    "no game no life": 19815,
    "tsukimichi moonlit fantasy": 125206,
    "made in abyss": 97986,
    "fairy tail": 6702,
    "the seven deadly sins": 20789,
    "to your eternity": 114535,
    "fate zero": 10087,
    "battle through the heavens": 101908,
    "soul land": 101920,
    "fog hill of five elements": 120776,
    "your lie in april": 20665,
    "my dress up darling": 132405,
    "toradora": 4224,
    "violet evergarden": 21827,
    "jujutsu kaisen 0": 131573,
    "shiki": 7724,
    "kaguya sama love is war": 101921,
    "fruits basket": 105334,
    "horimiya": 124080,
    "clannad": 2167,
    "clannad after story": 4181,
    "a silent voice": 20954,
    "your name": 21519,
    "suzume": 142770,
    "i want to eat your pancreas": 99750,
    "howl s moving castle": 431,
    "howls moving castle": 431,
    "princess mononoke": 164,
    "look back": 174788,
    "code geass": 1575,
    "steins gate": 9253,
    "death note": 1535,
    "monster": 19,
    "cowboy bebop": 1,
    "neon genesis evangelion": 30,
    "berserk": 33,
    "gurren lagann": 2001,
    "mob psycho 100": 21507,
    "one punch man": 21087,
    "re zero": 21355,
    "mushoku tensei": 108465,
    "that time i got reincarnated as a slime": 101280,
    "overlord": 20832,
    "sword art online": 11757,
    "black clover": 97940,
    "my hero academia": 21459,
    "haikyuu": 20464,
    "blue lock": 137822,
    "bocchi the rock": 130003,
    "oshi no ko": 150672,
    "cyberpunk edgerunners": 120377,
    "erased": 21234,
    "parasyte": 20623,
    "tokyo ghoul": 20605,
    "tokyo revengers": 120120,
    "promised neverland": 101759,
    "the promised neverland": 101759,
    "dr stone": 105333,
    "fire force": 105310,
    "classroom of the elite": 98659,
    "rascal does not dream of bunny girl senpai": 101291,
    "oregairu": 14813,
    "link click": 126403,
    "the daily life of the immortal king": 114121,
    "heaven official s blessing": 113260,
    "heaven officials blessing": 113260,
    "scissor seven": 107912,
    "the king s avatar": 98861,
    "the kings avatar": 98861,
    "gintama": 918,
    "jojo s bizarre adventure": 14719,
    "jojos bizarre adventure": 14719,
    "yu yu hakusho": 392,
    "inuyasha": 249,
    "ranma 1 2": 178773,
    "pluto": 99088,
    "86": 116589,
    "86 eighty six": 116589,
    "odd taxi": 128547,
    "baccano": 2251,
    "durarara": 6746,
    "psycho pass": 13601,
    "bungo stray dogs": 21311,
    "noragami": 20447,
    "soul eater": 3588,
    "assassination classroom": 20755,
    "food wars": 20923,
    "grand blue": 100922,
    "k on": 5680,
    "nichijou": 10165,
    "saiki k": 21804,
    "the disastrous life of saiki k": 21804,
    "mashle": 151801,
    "shangri la frontier": 151970,
    "tower of god": 115230,
    "god of high school": 116006,
    "the god of high school": 116006,
    "noblesse": 116005,
    "record of ragnarok": 127399,
    "baki": 97888,
    "kengan ashura": 100891,
    "hajime no ippo": 263,
    "slam dunk": 170,
    "kuroko s basketball": 11771,
    "kurokos basketball": 11771,
    "ao ashi": 134732,
    "yuri on ice": 21709,
    "sk8 the infinity": 124153,
    "ping pong the animation": 20607,
    "march comes in like a lion": 21366,
    "mushishi": 457,
    "natsume s book of friends": 4081,
    "barakamon": 20722,
    "laid back camp": 98444,
    "a place further than the universe": 99426,
    "anohana": 9989,
    "angel beats": 6547,
    "charlotte": 20997,
    "plastic memories": 20872,
    "orange": 21647,
    "blue box": 170942,
    "dangers in my heart": 153152,
    "the dangers in my heart": 153152,
    "my happy marriage": 147103,
    "skip and loafer": 141911,
    "insomniacs after school": 143653,
    "call of the night": 141391,
    "lycoris recoil": 143270,
    "vivy fluorite eye s song": 128546,
    "summertime rendering": 129201,
    "summer time rendering": 129201,
    "heavenly delusion": 155783,
    "tengoku daimakyo": 155783,
    "dark gathering": 152802,
    "another": 11111,
    "higurashi": 934,
    "paranoia agent": 323,
    "perfect blue": 437,
    "paprika": 1943,
    "akira": 47,
    "ghost in the shell": 43,
    "redline": 6675,
    "sword of the stranger": 2418,
    "wolf children": 12355,
    "the girl who leapt through time": 2236,
    "summer wars": 5681,
    "maquia": 99457,
    "josee the tiger and the fish": 113596,
    "5 centimeters per second": 1689,
    "the garden of words": 16782,
    "kiki s delivery service": 512,
    "kikis delivery service": 512,
    "castle in the sky": 513,
    "nausicaa of the valley of the wind": 572,
    "ponyo": 2890,
    "the wind rises": 16662,
    "the boy and the heron": 100978,
    "dandadan": 171018,
    "solo leveling": 151807,
    "frieren beyond journey s end": 154587,
    "the apothecary diaries": 161645,
    "kaiju no 8": 153288,
    "wind breaker": 163270,
    "blue exorcist": 9919,
    "seraph of the end": 20829,
    "black butler": 4898,
    "vanitas no carte": 131646,
    "the case study of vanitas": 131646,
    "moriarty the patriot": 114124,
    "tomodachi game": 141014,
    "darwin s game": 105190,
    "high rise invasion": 125428,
    "deadman wonderland": 6880,
    "elfen lied": 226,
    "hellsing ultimate": 777,
    "castlevania": 98952,
    "devilman crybaby": 98460,
    "trigun": 6,
    "trigun stampede": 151040,
    "claymore": 1818,
    "d gray man": 1482,
    "katekyo hitman reborn": 1604,
    "beelzebub": 9513,
    "magi": 14513,
    "sinbad": 21394,
    "log horizon": 17265,
    "grimgar": 21428,
    "gate": 20994,
    "saga of tanya the evil": 21613,
    "cautious hero": 105156,
    "so i m a spider so what": 103632,
    "uncle from another world": 135806,
    "campfire cooking in another world": 155723,
    "handyman saitou": 144092,
    "the wrong way to use healing magic": 137908,
    "chillin in another world": 170130,
    "7th time loop": 168374,
    "why raeliana ended up at the duke s mansion": 151847,
    "doctor elise": 162144,
    "a sign of affection": 166794,
    "kimi ni todoke": 6045,
    "lovely complex": 2034,
    "wotakoi": 99578,
    "relife": 21049,
    "golden time": 17895,
    "hyouka": 12189,
    "chuunibyou": 14741,
    "nisekoi": 18897,
    "quintessential quintuplets": 103572,
    "the quintessential quintuplets": 103572,
    "rent a girlfriend": 113813,
    "more than a married couple": 141949,
    "alya sometimes hides her feelings in russian": 162804,
    "makeine too many losing heroines": 171457,
    "pseudo harem": 163623,
    "days with my stepsister": 152681,
    "giji harem": 163623,
    "komi can t communicate": 133965,
    "shikimori s not just a cutie": 127911,
    "kubo won t let me be invisible": 148969,
    "teasing master takagi san": 99468,
    "uzaki chan": 115113,
    "nagatoro": 120697,
    "tonikawa": 116267,
    "snow white with the red hair": 21058,
    "yona of the dawn": 20770,
    "kamisama kiss": 14713,
    "ouran high school host club": 853,
    "maid sama": 7054,
    "nana": 877,
    "paradise kiss": 322,
    "beck": 57,
    "given": 108430,
    "banana fish": 100388,
    "great pretender": 110349,
    "super crooks": 109946,
    "terror in resonance": 20661,
    "91 days": 21711,
    "black lagoon": 889,
    "jormungand": 12413,
    "gangsta": 20773,
    "phantom requiem for the phantom": 5682,
    "darker than black": 2025,
    "ergo proxy": 790,
    "texhnolyze": 26,
    "serial experiments lain": 339,
    "monster": 19,
    "rainbow": 6114,
    "kaiji": 3002,
    "akagi": 658,
    "one outs": 5040,
    "death parade": 20931,
    "id invaded": 110350,
    "link click": 126403,
    "monogatari": 5081,
    "bakemonogatari": 5081,
    "madoka magica": 9756,
    "puella magi madoka magica": 9756,
    "fate stay night unlimited blade works": 19603,
    "fate stay night heaven s feel": 20791,
    "kara no kyoukai": 2593,
    "land of the lustrous": 98707,
    "sonny boy": 132126,
    "tatami galaxy": 7785,
    "flcl": 227,
    "kill la kill": 18679,
    "promare": 99425,
    "cyberpunk edgerunners": 120377,
    "trigun": 6,
    "space dandy": 20057,
    "redline": 6675,
    "afro samurai": 1292,
    "ninja scroll": 617,
    "vampire hunter d bloodlust": 543,
    "hellsing": 270,
    "drifters": 21123,
    "golden kamuy": 99699,
    "kingdom": 12031,
    "arslan senki": 20935,
    "yona of the dawn": 20770,
    "moribito": 1827,
    "twelve kingdoms": 153,
    "spice and wolf": 2966,
    "maoyuu": 14833,
    "ascendance of a bookworm": 108268,
    "frieren": 154587,
    "dungeon meshi": 153518,
    "goblin slayer": 101165,
    "danmachi": 20920,
    "is it wrong to try to pick up girls in a dungeon": 20920,
    "akatsuki no yona": 20770,
    "magi the labyrinth of magic": 14513,
    "world trigger": 20729,
    "undead unluck": 154116,
    "mission yozakura family": 158898,
    "ranger reject": 158417,
    "go go loser ranger": 158417,
    "elusive samurai": 162896,
    "the elusive samurai": 162896,
    "wistoria wand and sword": 174576,
    "ossan newbie adventurer": 163292,
    "i parry everything": 170695,
    "failure frame": 173694,
    "gachiakuta": 178025,
    "lazarus": 167336,
    "lord of mysteries": 166613,
    "to be hero x": 156092,
    "renegade immortal": 151377,
    "swallowed star": 126576,
    "a record of a mortal s journey to immortality": 120829,
    "perfect world": 132645,
    "throne of seal": 149572,
    "shrouding the heavens": 156093,
    "the demon hunter": 164663,
    "jade dynasty": 141913,
    "soul land 2": 163414,
}

# Signature art-matched non-orange coverColors for the 4 Ghibli/Shinkai reference films
SIGNATURE_COLORS = {
    523: "#3D9970",     # My Neighbor Totoro — forest green
    106286: "#3B82F6",  # Weathering With You — sky blue
    199: "#C85A7C",     # Spirited Away — warm floral plum-rose
    578: "#C94A4A",     # Grave of the Fireflies — dark/warm crimson-ember
    185874: "#E03A6B",  # Bleach TYBW Part 4: The Calamity — crimson-pink
}

# Clean canonical multi-season definitions for top franchises (ensuring accurate Watch Order)
BLEACH_SEASONS = [
    {"name": "Bleach (Original)", "anilistId": 269, "malId": 269, "format": "TV", "year": 2004, "episodes": 366, "status": "FINISHED", "score": 7.9, "poster": AL_COV_PREFIX + "bx269-d2GmRkJbMopq.png", "banner": AL_BAN_PREFIX + "269-08ar2HJOUAuL.jpg"},
    {"name": "TYBW Part 1: Blood Warfare", "anilistId": 116674, "malId": 41467, "format": "TV", "year": 2022, "episodes": 13, "status": "FINISHED", "score": 8.8, "poster": AL_COV_PREFIX + "bx116674-p3zK4PUX2Aag.jpg", "banner": AL_BAN_PREFIX + "116674-l2YlIyJzvGSV.jpg"},
    {"name": "TYBW Part 2: The Separation", "anilistId": 159322, "malId": 53998, "format": "TV", "year": 2023, "episodes": 13, "status": "FINISHED", "score": 8.6, "poster": AL_COV_PREFIX + "bx159322-Sp1GflRhE6Po.jpg", "banner": AL_BAN_PREFIX + "159322-biJjvtNkhkxR.jpg"},
    {"name": "TYBW Part 3: The Conflict", "anilistId": 169755, "malId": 56784, "format": "TV", "year": 2024, "episodes": 14, "status": "FINISHED", "score": 8.6, "poster": AL_COV_PREFIX + "bx169755-Rqb7MjnzdTc6.jpg", "banner": AL_BAN_PREFIX + "169755-hCWjp9ajjMYV.jpg"},
    {"name": "TYBW Part 4: The Calamity", "anilistId": BLEACH_2026_AL, "malId": BLEACH_2026_MAL, "format": "TV", "year": 2026, "episodes": 10, "status": "FINISHED", "score": 8.9, "poster": BLEACH_2026_POSTER, "banner": BLEACH_2026_BANNER},
]

# Mandatory entries guaranteed present in catalog
MANDATORY_ENTRIES = [
    {"id": "al_185874", "anilistId": 185874, "malId": 60636, "title": "Bleach: Thousand-Year Blood War - The Calamity", "cat": "action", "hindiDub": True, "airDay": "Saturday", "defaultWeekly": True, "defaultListStatus": "WATCHING"},
    {"id": "seed_my_neighbor_totoro", "anilistId": 523, "malId": 523, "title": "My Neighbor Totoro", "cat": "movies", "hindiDub": True, "airDay": "Friday", "defaultWeekly": False, "defaultListStatus": "COMPLETED"},
    {"id": "seed_weathering_with_you", "anilistId": 106286, "malId": 38826, "title": "Weathering With You", "cat": "movies", "hindiDub": True, "airDay": "Friday", "defaultWeekly": False, "defaultListStatus": "COMPLETED"},
    {"id": "seed_spirited_away", "anilistId": 199, "malId": 199, "title": "Spirited Away", "cat": "movies", "hindiDub": True, "airDay": "Friday", "defaultWeekly": False, "defaultListStatus": "COMPLETED"},
    {"id": "seed_grave_of_the_fireflies", "anilistId": 578, "malId": 578, "title": "Grave of the Fireflies", "cat": "movies", "hindiDub": False, "airDay": "Friday", "defaultWeekly": False, "defaultListStatus": "COMPLETED"},
]


def norm_title(s):
    return re.sub(r"[^a-z0-9]+", " ", str(s or "").lower().replace("'", " ").replace("\u2019", " ")).strip()


def clean_synopsis(raw, max_len=130):
    if not raw:
        return ""
    txt = html_lib.unescape(str(raw))
    txt = re.sub(r"<[^>]+>", " ", txt)
    txt = re.sub(r"\(Source:[^)]*\)", "", txt, flags=re.I)
    txt = re.sub(r"\[Written by[^\]]*\]", "", txt, flags=re.I)
    txt = re.sub(r"\s+", " ", txt).strip()
    if len(txt) <= max_len:
        return txt
    cut = txt[: max_len - 1].rsplit(" ", 1)[0].rstrip(" ,;:-")
    return cut + "\u2026"


def hex_to_rgb(hx):
    c = str(hx or "").strip().lstrip("#")
    if len(c) == 3:
        c = "".join(ch * 2 for ch in c)
    if len(c) != 6 or not re.fullmatch(r"[0-9a-fA-F]{6}", c):
        return None
    return (int(c[0:2], 16), int(c[2:4], 16), int(c[4:6], 16))


def rgb_to_hex(r, g, b):
    cl = lambda v: max(0, min(255, int(round(v))))
    return f"#{cl(r):02X}{cl(g):02X}{cl(b):02X}"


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
    return (round(h) % 360, s * 100.0, l * 100.0)


def hsl_to_rgb(h, s, l):
    hn = ((h % 360) + 360) % 360 / 360.0
    sn = max(0.0, min(100.0, s)) / 100.0
    ln = max(0.0, min(100.0, l)) / 100.0
    if sn == 0.0:
        v = round(ln * 255)
        return (v, v, v)
    q = ln * (1.0 + sn) if ln < 0.5 else ln + sn - ln * sn
    p = 2.0 * ln - q

    def h2r(t):
        if t < 0:
            t += 1.0
        if t > 1:
            t -= 1.0
        if t < 1 / 6:
            return p + (q - p) * 6.0 * t
        if t < 1 / 2:
            return q
        if t < 2 / 3:
            return p + (q - p) * (2 / 3 - t) * 6.0
        return p

    return (round(h2r(hn + 1 / 3) * 255), round(h2r(hn) * 255), round(h2r(hn - 1 / 3) * 255))


def rel_lum(rgb):
    def lin(c):
        n = c / 255.0
        return n / 12.92 if n <= 0.03928 else ((n + 0.055) / 1.055) ** 2.4

    return 0.2126 * lin(rgb[0]) + 0.7152 * lin(rgb[1]) + 0.0722 * lin(rgb[2])


def contrast_ratio(hex_a, hex_b="#121319"):
    a, b = hex_to_rgb(hex_a), hex_to_rgb(hex_b)
    if not a or not b:
        return 1.0
    la, lb = rel_lum(a), rel_lum(b)
    hi, lo = max(la, lb), min(la, lb)
    return (hi + 0.05) / (lo + 0.05)


def sanitize_cover_color(raw_hex, seed_key="", al_id=None):
    if al_id and int(al_id) in SIGNATURE_COLORS:
        return SIGNATURE_COLORS[int(al_id)]
    rgb = hex_to_rgb(raw_hex)
    if not rgb:
        return "#FF4081"
    h, s, l = rgb_to_hsl(*rgb)
    # Hard no-orange guard (18..62 deg) -> deterministic remap to rose-crimson/mauve/sage/burgundy
    if 18 <= h <= 62:
        remaps = [338, 316, 152, 350]
        bucket = sum(ord(ch) for ch in str(seed_key)) % len(remaps)
        h = remaps[bucket]
        s = max(52.0, min(78.0, s if s >= 35 else 62.0))
        l = max(58.0, min(70.0, l))
    # Enforce WCAG AA >= 4.5:1 on #121319 dark card
    rgb = hsl_to_rgb(h, s, l)
    hx = rgb_to_hex(*rgb)
    tries = 0
    while contrast_ratio(hx, "#121319") < 4.5 and l < 88.0 and tries < 24:
        l = min(88.0, l + 3.0)
        rgb = hsl_to_rgb(h, s, l)
        hx = rgb_to_hex(*rgb)
        tries += 1
    fh, fs, fl = rgb_to_hsl(*rgb)
    if 18 <= fh <= 62:
        return "#FF4081"
    return hx if contrast_ratio(hx, "#121319") >= 4.5 else "#FF80AB"


def compact_url(u):
    s = str(u or "").strip()
    if not s:
        return ""
    if s.startswith(AL_COV_PREFIX):
        return "C:" + s[len(AL_COV_PREFIX):]
    if s.startswith(AL_MED_PREFIX):
        return "M:" + s[len(AL_MED_PREFIX):]
    if s.startswith(AL_BAN_PREFIX):
        return "B:" + s[len(AL_BAN_PREFIX):]
    if s.startswith(MAL_IMG_PREFIX):
        return "J:" + s[len(MAL_IMG_PREFIX):]
    return s


def post_anilist(query, variables=None, retries=3):
    payload = json.dumps({"query": query, "variables": variables or {}}).encode("utf-8")
    for attempt in range(retries):
        req = urllib.request.Request(
            ANILIST_URL,
            data=payload,
            headers={
                "Content-Type": "application/json",
                "Accept": "application/json",
                "User-Agent": "BitAnimePro-SeedGen/178.0",
            },
        )
        try:
            with urllib.request.urlopen(req, timeout=22) as resp:
                return json.loads(resp.read().decode("utf-8"))
        except urllib.error.HTTPError as e:
            if e.code == 429:
                wait = int(e.headers.get("Retry-After", "8") or 8)
                print(f"  [AniList 429] waiting {wait}s...", file=sys.stderr)
                time.sleep(min(wait + 1, 20))
            else:
                time.sleep(1.5 * (attempt + 1))
        except Exception as e:
            print(f"  [AniList err attempt {attempt+1}]: {e}", file=sys.stderr)
            time.sleep(1.5 * (attempt + 1))
    return None


def load_cache():
    if CACHE_PATH.exists():
        try:
            return json.loads(CACHE_PATH.read_text(encoding="utf-8"))
        except Exception:
            pass
    return {"byId": {}, "bySearch": {}}


def save_cache(cache):
    CACHE_PATH.parent.mkdir(parents=True, exist_ok=True)
    CACHE_PATH.write_text(json.dumps(cache), encoding="utf-8")


def _needs_hydrate(cached):
    if not cached:
        return True
    edges = (cached.get("characters") or {}).get("edges") or []
    return not any("voiceActorRoles" in ed for ed in edges) and cached.get("_v2cast") != True


def fetch_anilist_by_ids(id_list, cache):
    missing = [int(i) for i in id_list if i and _needs_hydrate(cache["byId"].get(str(int(i))))]
    missing = sorted(set(missing))
    if not missing:
        return
    q = """
    query ($ids: [Int]) {
      Page(perPage: 50) {
        media(id_in: $ids, type: ANIME) {
          id
          idMal
          format
          status
          episodes
          duration
          season
          seasonYear
          startDate { year }
          averageScore
          popularity
          trending
          genres
          description(asHtml: false)
          title { english romaji }
          synonyms
          coverImage { extraLarge large color }
          bannerImage
          trailer { id site }
          studios(isMain: true) { nodes { name isAnimationStudio } }
          staff(perPage: 8, sort: [RELEVANCE, ROLE]) {
            edges { role node { name { full } } }
          }
          characters(perPage: 3, role: MAIN, sort: [FAVOURITES_DESC]) {
            edges {
              voiceActorRoles(language: JAPANESE) {
                voiceActor { name { full } }
              }
            }
          }
        }
      }
    }
    """
    for idx in range(0, len(missing), 45):
        chunk = missing[idx : idx + 45]
        print(f"  Hydrating AniList IDs {idx+1}..{idx+len(chunk)} / {len(missing)}...", file=sys.stderr)
        res = post_anilist(q, {"ids": chunk})
        if res and res.get("data", {}).get("Page", {}).get("media"):
            for m in res["data"]["Page"]["media"]:
                m["_v2cast"] = True
                cache["byId"][str(m["id"])] = m
            save_cache(cache)
        time.sleep(0.85)


def fetch_anilist_cast_batch(id_list, cache):
    """AniList CharacterEdge requires node { id } to join voiceActorRoles cleanly."""
    missing = []
    for i in id_list:
        if not i:
            continue
        rec = cache["byId"].get(str(int(i)))
        if rec and not rec.get("_castV2"):
            missing.append(int(i))
    missing = list(dict.fromkeys(missing))
    if not missing:
        return
    q = """
    query ($ids: [Int]) {
      Page(perPage: 10) {
        media(id_in: $ids, type: ANIME) {
          id
          characters(perPage: 3, role: MAIN, sort: [FAVOURITES_DESC]) {
            edges {
              node { id }
              voiceActorRoles(language: JAPANESE) {
                voiceActor { name { full } }
              }
            }
          }
        }
      }
    }
    """
    for idx in range(0, len(missing), 9):
        chunk = missing[idx : idx + 9]
        print(f"  Hydrating real Japanese cast {idx+1}..{idx+len(chunk)} / {len(missing)}...", file=sys.stderr)
        res = post_anilist(q, {"ids": chunk})
        if res and res.get("data", {}).get("Page", {}).get("media"):
            for m in res["data"]["Page"]["media"]:
                rec = cache["byId"].get(str(m["id"]))
                if rec:
                    rec["characters"] = m.get("characters") or {"edges": []}
                    rec["_castV2"] = True
            save_cache(cache)
        time.sleep(0.75)


def search_anilist_missing_titles(titles, cache):
    to_search = [t for t in titles if norm_title(t) not in cache["bySearch"]]
    if not to_search:
        return
    # Batch 8 search aliases per GraphQL request to stay fast & well within rate limits
    for idx in range(0, len(to_search), 8):
        chunk = to_search[idx : idx + 8]
        parts = []
        variables = {}
        var_defs = []
        for j, t in enumerate(chunk):
            vn = f"s{j}"
            var_defs.append(f"${vn}: String")
            variables[vn] = t
            parts.append(
                f'm{j}: Media(search: ${vn}, type: ANIME, sort: [POPULARITY_DESC]) {{ id idMal title {{ english romaji }} }}'
            )
        q = f"query ({', '.join(var_defs)}) {{\n  " + "\n  ".join(parts) + "\n}"
        print(f"  Resolving missing titles {idx+1}..{idx+len(chunk)} / {len(to_search)}...", file=sys.stderr)
        res = post_anilist(q, variables)
        if res and res.get("data"):
            for j, t in enumerate(chunk):
                m = res["data"].get(f"m{j}")
                cache["bySearch"][norm_title(t)] = m["id"] if m else None
            save_cache(cache)
        time.sleep(0.95)


def extract_credits(media):
    studio = ""
    studios = (media.get("studios") or {}).get("nodes") or []
    for st in studios:
        if st and st.get("name"):
            if st.get("isAnimationStudio"):
                studio = st["name"].strip()
                break
            if not studio:
                studio = st["name"].strip()

    director = ""
    staff_edges = (media.get("staff") or {}).get("edges") or []
    for priority in (r"^director$", r"chief director", r"director", r"original creator", r"series composition"):
        for ed in staff_edges:
            role = str(ed.get("role") or "").strip().lower()
            name = ((ed.get("node") or {}).get("name") or {}).get("full") or ""
            if name and re.search(priority, role):
                director = name.strip()
                break
        if director:
            break

    cast = []
    seen_va = set()
    for ed in (media.get("characters") or {}).get("edges") or []:
        roles = ed.get("voiceActorRoles") or []
        if roles:
            va = (roles[0].get("voiceActor") or {})
            nm = ((va.get("name") or {}).get("full") or "").strip()
            if nm and nm not in seen_va:
                seen_va.add(nm)
                cast.append(nm)
        if len(cast) >= 3:
            break

    return studio, director, cast


def parse_curated_seed():
    v175 = (ROOT / "v175-9-index.html").read_text(encoding="utf-8")
    m = re.search(r"const CURATED_SEED = \[(.*?)\];", v175, re.S)
    curated = {}
    if m:
        for row in re.findall(r"\{([^}]+)\}", m.group(1)):
            t_m = re.search(r'title:\s*"([^"]+)"', row)
            if not t_m:
                continue
            title = t_m.group(1).strip()
            cat_m = re.search(r'cat:\s*"([^"]+)"', row)
            st_m = re.search(r'status:\s*"([^"]+)"', row)
            wk_m = re.search(r"weekly:\s*(true|false)", row)
            day_m = re.search(r'day:\s*"([^"]+)"', row)
            syn_m = re.search(r'syn:\s*"([^"]+)"', row)
            ep_m = re.search(r"ep:\s*(\d+)", row)
            st_raw = (st_m.group(1) if st_m else "").strip().upper()
            list_st = st_raw if st_raw in ("WATCHING", "COMPLETED", "PLAN") else ""
            curated[norm_title(title)] = {
                "title": title,
                "cat": cat_m.group(1) if cat_m else "action",
                "defaultListStatus": list_st,
                "defaultWeekly": (wk_m.group(1) == "true") if wk_m else False,
                "airDay": day_m.group(1) if day_m else "",
                "syn": syn_m.group(1) if syn_m else "",
                "ep": int(ep_m.group(1)) if ep_m else 12,
            }

    hindi_set = set()
    m2 = re.search(r"const HINDI_DUB_CATALOG_TITLES = \[(.*?)\];", v175, re.S)
    if m2:
        for t in re.findall(r'"([^"]+)"', m2.group(1)):
            hindi_set.add(norm_title(t))
    return curated, hindi_set


def load_v176_catalog():
    r = subprocess.run(
        ["git", "show", "antigravity-v176:android/app/src/main/assets/public/data/catalog-seed.js"],
        capture_output=True,
        text=True,
        cwd=str(ROOT),
    )
    if r.returncode != 0:
        raise RuntimeError(f"Could not read antigravity-v176 seed: {r.stderr}")
    raw = r.stdout.strip()
    obj = json.loads(raw[raw.find("=") + 1 :].rstrip().rstrip(";"))
    return obj["catalog"]


def main():
    curated, hindi_titles_v175 = parse_curated_seed()
    v176_cat = load_v176_catalog()
    cache = load_cache()

    # Build unified base entries keyed cleanly by id
    entries = []
    seen_ids = set()
    seen_al_ids = set()
    seen_norms = set()

    # 1. Start with all 293 v176 catalog items (already includes 219 curated + 2025/2026 trending)
    for item in v176_cat:
        nt = norm_title(item["title"])
        al_id = item.get("anilistId") or KNOWN_ANILIST_IDS.get(nt)
        if not al_id:
            alias_nt = norm_title(item.get("alias") or "")
            al_id = KNOWN_ANILIST_IDS.get(alias_nt)
        c_info = curated.get(nt) or {}
        hindi = bool(item.get("hindiDub")) or (nt in hindi_titles_v175) or (c_info.get("cat") == "hindidub")
        entry = {
            "id": item["id"],
            "anilistId": int(al_id) if al_id else None,
            "malId": int(item["malId"]) if item.get("malId") else None,
            "title": item["title"].strip(),
            "alias": str(item.get("alias") or "").strip(),
            "category": c_info.get("cat") or item.get("category") or "action",
            "poster": item.get("poster") or "",
            "banner": item.get("banner") or "",
            "coverColor": item.get("color") or "",
            "year": item.get("year") or 0,
            "episodes": item.get("episodes") or c_info.get("ep") or 12,
            "score": item.get("score") or 0,
            "format": item.get("format") or "TV",
            "status": item.get("status") or "FINISHED",
            "popularity": item.get("popularity") or 0,
            "trending": item.get("trending") or 0,
            "genres": [g for g in (item.get("genres") or []) if g and g.lower() != "anime"],
            "synopsis": item.get("synopsis") or c_info.get("syn") or "",
            "trailerYtId": item.get("trailerYtId") or "",
            "hindiDub": hindi,
            "airDay": c_info.get("airDay") or item.get("defaultDay") or "",
            "defaultListStatus": c_info.get("defaultListStatus") or "",
            "defaultWeekly": bool(c_info.get("defaultWeekly")),
            "seasons": item.get("seasons") or [],
        }
        entries.append(entry)
        seen_ids.add(entry["id"])
        seen_norms.add(nt)
        if entry["anilistId"]:
            seen_al_ids.add(entry["anilistId"])

    # 2. Ensure all 5 mandatory entries (Bleach 2026 al_185874 + 4 Ghibli/Shinkai films) exist & are locked
    for mand in MANDATORY_ENTRIES:
        nt = norm_title(mand["title"])
        existing = next(
            (e for e in entries if e["id"] == mand["id"] or (e["anilistId"] and e["anilistId"] == mand["anilistId"]) or norm_title(e["title"]) == nt),
            None,
        )
        if existing:
            existing["anilistId"] = mand["anilistId"]
            existing["malId"] = mand["malId"]
            existing["category"] = mand["cat"]
            if mand["hindiDub"]:
                existing["hindiDub"] = True
            if mand.get("airDay"):
                existing["airDay"] = mand["airDay"]
            if mand.get("defaultListStatus") and not existing.get("defaultListStatus"):
                existing["defaultListStatus"] = mand["defaultListStatus"]
            if mand.get("defaultWeekly"):
                existing["defaultWeekly"] = True
        else:
            entries.insert(
                0 if mand["anilistId"] == BLEACH_2026_AL else len(entries),
                {
                    "id": mand["id"],
                    "anilistId": mand["anilistId"],
                    "malId": mand["malId"],
                    "title": mand["title"],
                    "alias": "",
                    "category": mand["cat"],
                    "poster": BLEACH_2026_POSTER if mand["anilistId"] == BLEACH_2026_AL else "",
                    "banner": BLEACH_2026_BANNER if mand["anilistId"] == BLEACH_2026_AL else "",
                    "coverColor": SIGNATURE_COLORS.get(mand["anilistId"], ""),
                    "year": 2026 if mand["anilistId"] == BLEACH_2026_AL else 0,
                    "episodes": 10 if mand["anilistId"] == BLEACH_2026_AL else 1,
                    "score": 8.9 if mand["anilistId"] == BLEACH_2026_AL else 0,
                    "format": "TV" if mand["anilistId"] == BLEACH_2026_AL else "MOVIE",
                    "status": "FINISHED",
                    "popularity": 280000 if mand["anilistId"] == BLEACH_2026_AL else 0,
                    "trending": 95 if mand["anilistId"] == BLEACH_2026_AL else 0,
                    "genres": ["Action", "Adventure", "Supernatural"] if mand["anilistId"] == BLEACH_2026_AL else [],
                    "synopsis": "",
                    "trailerYtId": "",
                    "hindiDub": mand["hindiDub"],
                    "airDay": mand["airDay"],
                    "defaultListStatus": mand["defaultListStatus"],
                    "defaultWeekly": mand["defaultWeekly"],
                    "seasons": [],
                },
            )
            seen_ids.add(mand["id"])
            seen_al_ids.add(mand["anilistId"])
            seen_norms.add(nt)

    # 3. Resolve any remaining entries missing anilistId via AniList search
    unresolved = [e["title"] for e in entries if not e.get("anilistId")]
    if unresolved:
        print(f"Resolving {len(unresolved)} unresolved titles via AniList search...", file=sys.stderr)
        search_anilist_missing_titles(unresolved, cache)
        for e in entries:
            if not e.get("anilistId"):
                found_id = cache["bySearch"].get(norm_title(e["title"]))
                if found_id:
                    e["anilistId"] = int(found_id)

    # 4. Batch-hydrate full metadata (studio, director, duration, real score, coverColor, genres, synopsis, banner)
    all_al_ids = [e["anilistId"] for e in entries if e.get("anilistId")]
    fetch_anilist_by_ids(all_al_ids, cache)

    # 4b. Hydrate real Japanese voice cast (perPage<=10) for mandatory + top 120 titles
    mand_ids = [m["anilistId"] for m in MANDATORY_ENTRIES]
    ranked_ids = [
        e["anilistId"]
        for e in sorted(entries, key=lambda x: -int(x.get("popularity") or 0))
        if e.get("anilistId")
    ][:120]
    fetch_anilist_cast_batch(mand_ids + ranked_ids, cache)

    # 5. Merge live hydrated AniList data cleanly & pack compact seed rows
    cat_fallback_genres = {
        "action": ["Action", "Adventure"],
        "fantasy": ["Adventure", "Fantasy"],
        "romance": ["Drama", "Romance"],
        "thriller": ["Mystery", "Thriller"],
        "horror": ["Horror", "Mystery", "Supernatural"],
        "scifi": ["Action", "Sci-Fi"],
        "comedy": ["Comedy", "Slice of Life"],
        "sports": ["Drama", "Sports"],
        "donghua": ["Action", "Adventure", "Fantasy"],
        "movies": ["Drama", "Fantasy"],
        "hindidub": ["Action", "Adventure"],
    }

    genre_table = []
    genre_idx = {}
    studio_table = []
    studio_idx = {}

    def intern(val, tbl, mp):
        if val not in mp:
            mp[val] = len(tbl)
            tbl.append(val)
        return mp[val]

    packed_rows = []
    used_ids = set()

    for e in entries:
        if e["id"] in used_ids:
            continue
        used_ids.add(e["id"])

        al_id = int(e["anilistId"]) if e.get("anilistId") else 0
        m = cache["byId"].get(str(al_id)) if al_id else None

        romaji = ""
        aliases = []
        studio = ""
        director = ""
        cast = []
        duration = 0
        season_name = ""

        if m:
            t_obj = m.get("title") or {}
            romaji = str(t_obj.get("romaji") or "").strip()
            eng = str(t_obj.get("english") or "").strip()
            for cand_a in [eng, e.get("alias") or ""] + list((m.get("synonyms") or [])[:2]):
                ca = str(cand_a or "").strip()
                if (
                    ca
                    and norm_title(ca) != norm_title(e["title"])
                    and norm_title(ca) != norm_title(romaji)
                    and ca not in aliases
                    and len(ca) <= 48
                ):
                    aliases.append(ca)
            aliases = aliases[:2]

            if m.get("idMal"):
                e["malId"] = int(m["idMal"])
            if m.get("format"):
                e["format"] = str(m["format"]).upper()
            if m.get("status"):
                e["status"] = str(m["status"]).upper()
            if m.get("episodes"):
                e["episodes"] = int(m["episodes"])
            if m.get("duration"):
                duration = int(m["duration"])
            if m.get("season"):
                season_name = str(m["season"]).upper()
            yr = m.get("seasonYear") or (m.get("startDate") or {}).get("year")
            if yr:
                e["year"] = int(yr)
            if m.get("averageScore"):
                e["score"] = round(float(m["averageScore"]) / 10.0, 1)
            if m.get("popularity"):
                e["popularity"] = int(m["popularity"])
            if m.get("trending") is not None:
                e["trending"] = max(int(e.get("trending") or 0), int(m["trending"]))
            if m.get("genres"):
                e["genres"] = [g for g in m["genres"] if g and g.lower() != "anime"][:4]
            cov = m.get("coverImage") or {}
            if cov.get("extraLarge") or cov.get("large"):
                e["poster"] = cov.get("extraLarge") or cov.get("large")
            if cov.get("color"):
                e["coverColor"] = cov["color"]
            if m.get("bannerImage"):
                e["banner"] = m["bannerImage"]
            tr = m.get("trailer") or {}
            if tr.get("site") == "youtube" and tr.get("id"):
                e["trailerYtId"] = str(tr["id"]).strip()
            if m.get("description"):
                cleaned = clean_synopsis(m["description"])
                if len(cleaned) >= 30:
                    e["synopsis"] = cleaned
            studio, director, cast = extract_credits(m)
        else:
            if e.get("alias") and norm_title(e["alias"]) != norm_title(e["title"]):
                aliases.append(e["alias"][:48])

        # Hard-lock Bleach 2026 (anilistId 185874 -> malId 60636, 10 eps, FINISHED, 2026)
        if al_id == BLEACH_2026_AL:
            e["malId"] = BLEACH_2026_MAL
            e["year"] = 2026
            e["episodes"] = 10
            e["status"] = "FINISHED"
            e["format"] = "TV"
            e["poster"] = BLEACH_2026_POSTER
            e["banner"] = BLEACH_2026_BANNER
            e["hindiDub"] = True
            if "Bleach TYBW Part 4" not in aliases:
                aliases.append("Bleach TYBW Part 4")
            if "Bleach: The Calamity" not in aliases:
                aliases.append("Bleach: The Calamity")

        # NEVER allow bogus MAL ID 60602 anywhere!
        if e.get("malId") == 60602:
            e["malId"] = BLEACH_2026_MAL if al_id == BLEACH_2026_AL else None

        # Ensure Bleach main franchise entry has exact 5 chronological seasons with Part 4 = 185874 / MAL 60636
        if e["id"] == "seed_bleach":
            e["seasons"] = BLEACH_SEASONS

        # Clean synopsis fallback (never empty, never HTML)
        syn = clean_synopsis(e.get("synopsis") or "")
        if not syn:
            continue  # Skip any broken entry with zero real synopsis
        if not str(e.get("poster") or "").startswith("http"):
            continue  # Skip any broken entry with zero real poster

        genres = [g for g in (e.get("genres") or []) if g and g.lower() != "anime"]
        if not genres:
            genres = cat_fallback_genres.get(e["category"], ["Action", "Drama"])
        g_ids = [intern(g, genre_table, genre_idx) for g in genres]

        cover_color = sanitize_cover_color(e.get("coverColor"), e["id"], al_id)

        # Pack seasons compactly: only store seasons array if multi-season (>1)
        packed_seasons = []
        raw_seasons = e.get("seasons") or []
        if len(raw_seasons) > 1:
            for s in raw_seasons:
                s_al = int(s.get("anilistId") or 0)
                s_mal = int(s.get("malId") or 0)
                if s_al == BLEACH_2026_AL or s_mal == 60602:
                    s_al = BLEACH_2026_AL
                    s_mal = BLEACH_2026_MAL
                s_fmt = str(s.get("format") or "TV").upper()
                s_st = str(s.get("status") or "FINISHED").upper()
                s_obj = {
                    "n": str(s.get("name") or "Season 1")[:46],
                    "a": s_al,
                    "y": int(s.get("year") or e.get("year") or 0),
                    "e": max(1, int(s.get("episodes") or 12)),
                }
                if s_mal:
                    s_obj["m"] = s_mal
                if s_fmt != "TV":
                    s_obj["f"] = s_fmt
                if s_st != "FINISHED":
                    s_obj["st"] = s_st
                if s.get("score"):
                    s_obj["sc"] = round(float(s["score"]), 1)
                sp = compact_url(s.get("poster") or "")
                sb = compact_url(s.get("banner") or "")
                if sp and sp != compact_url(e["poster"]):
                    s_obj["p"] = sp
                if sb and sb != compact_url(e.get("banner") or ""):
                    s_obj["b"] = sb
                packed_seasons.append(s_obj)

        fmt = str(e.get("format") or "TV").upper()
        st = str(e.get("status") or "FINISHED").upper()
        mal_val = int(e["malId"]) if e.get("malId") else 0
        tr_val = int(e.get("trending") or 0)

        row = {
            "id": e["id"],
            "a": al_id,
            "t": e["title"],
            "c": e["category"],
            "p": compact_url(e["poster"]),
            "cl": cover_color,
            "y": int(e.get("year") or 0),
            "e": max(1, int(e.get("episodes") or 1)),
            "sc": round(float(e.get("score") or 0), 1),
            "pop": int(e.get("popularity") or 0),
            "g": g_ids,
            "sy": syn,
        }
        if mal_val:
            row["m"] = mal_val
        if fmt != "TV":
            row["f"] = fmt
        if st != "FINISHED":
            row["st"] = st
        if tr_val:
            row["tr"] = tr_val
        if romaji and norm_title(romaji) != norm_title(e["title"]):
            row["r"] = romaji[:52]
        if aliases:
            row["al"] = aliases
        if e.get("banner"):
            row["b"] = compact_url(e["banner"])
        if duration:
            row["d"] = duration
        if season_name:
            row["sn"] = season_name
        if studio:
            row["stu"] = intern(studio, studio_table, studio_idx)
        if director:
            row["dir"] = director
        if cast:
            row["cst"] = cast
        if e.get("trailerYtId"):
            row["yt"] = e["trailerYtId"]
        if e.get("hindiDub"):
            row["hd"] = 1
        if e.get("airDay"):
            row["dy"] = e["airDay"][:3]
        if e.get("defaultListStatus"):
            row["ls"] = e["defaultListStatus"][0]  # W / C / P
        if e.get("defaultWeekly"):
            row["wk"] = 1
        if packed_seasons:
            row["ss"] = packed_seasons

        packed_rows.append(row)

    # Sort deterministically: Bleach 2026 & popular franchises first, then popularity desc
    packed_rows.sort(key=lambda r: (-int(r["a"] == BLEACH_2026_AL), -int(r["pop"]), r["t"]))

    seed_payload = {
        "v": "178.0",
        "b": 260,
        "pfx": {
            "C": AL_COV_PREFIX,
            "M": AL_MED_PREFIX,
            "B": AL_BAN_PREFIX,
            "J": MAL_IMG_PREFIX,
        },
        "G": genre_table,
        "S": studio_table,
        "items": packed_rows,
    }

    js_body = (
        "// BitAnime Pro v178.0 (Build 260) — Verified Immutable Catalog Seed\n"
        "// Generated by tools/generate-v178-seed.py (zero placeholders, zero orange, Bleach 2026 = 185874 / MAL 60636)\n"
        "(function initRawSeed() {\n"
        "  const BA = (window.__BA178 = window.__BA178 || {});\n"
        "  BA.RAW_SEED = "
        + json.dumps(seed_payload, ensure_ascii=True, separators=(",", ":"))
        + ";\n"
        "})();\n"
    )

    OUT_PATH.parent.mkdir(parents=True, exist_ok=True)
    OUT_PATH.write_text(js_body, encoding="utf-8")

    # Print rich audit summary
    total_count = len(packed_rows)
    with_al = sum(1 for r in packed_rows if r["a"] > 0)
    with_studio = sum(1 for r in packed_rows if r.get("stu"))
    with_dir = sum(1 for r in packed_rows if r.get("dir"))
    with_cast = sum(1 for r in packed_rows if r.get("cst"))
    with_banner = sum(1 for r in packed_rows if r.get("b"))
    hindi_count = sum(1 for r in packed_rows if r.get("hd"))
    multi_season = sum(1 for r in packed_rows if r.get("ss"))
    print(
        f"Generated {OUT_PATH.relative_to(ROOT)}: {len(js_body)/1024:.2f} KB ({len(js_body)} bytes)\n"
        f"  Total titles: {total_count} (>=250 required)\n"
        f"  With AniList ID: {with_al}/{total_count} | With banner: {with_banner}/{total_count}\n"
        f"  Real Studio: {with_studio} | Real Director: {with_dir} | Real Cast: {with_cast}\n"
        f"  Hindi Dub (reconciled single flag): {hindi_count} | Multi-season franchises: {multi_season}"
    )


if __name__ == "__main__":
    main()
