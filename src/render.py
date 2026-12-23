"""
HTML rendering and unit DB builder for SWLegion-FlashCards.
"""
import os
import re
import json

import requests

from src.config import HERE, CACHE_DIR, TEMPLATE_DIR, HEADERS, DIST_IMGDIR


def _weapon_list(card):
    """Weapons as [{n, d:{r,b,w}, k:[...], rg:[...]}] for the dice maths.

    "Unarmed" profiles are kept: in 2.6 they roll real dice (1 black on Scout
    Troopers and Shoretroopers) and belong in the unit's melee pool. The unit
    sheet hides them from its per-weapon table so they don't pad it.
    """
    out = []
    for w in (card.get('weapons') or []):
        name = w.get('name', '')
        dice = w.get('dice') or {}
        if not any(dice.get(c) for c in ('r', 'b', 'w')):
            continue
        kws = []
        for kw in (w.get('keywords') or []):
            if isinstance(kw, str):
                kws.append(kw)
            elif isinstance(kw, dict):
                n = kw.get('name', '')
                v = kw.get('value')
                kws.append(f"{n} {v}" if v is not None else n)
        entry = {'n': name,
                 'd': {c: dice.get(c, 0) for c in ('r', 'b', 'w') if dice.get(c)}}
        if kws:
            entry['k'] = kws
        rg = w.get('range')
        if rg:
            entry['rg'] = rg
        out.append(entry)
    return out


def build_unit_db_js():
    """Return a compact JavaScript const UNIT_DB = {...}; string from the LegionHQ2 bundle.

    Downloads and parses the LegionHQ2 JS bundle (cached to legionhq2_units.json).
    Returns an empty object string if download fails.
    """
    cache_path = os.path.join(CACHE_DIR, "legionhq2_units.json")
    unit_db = None

    if os.path.exists(cache_path):
        try:
            with open(cache_path, "r", encoding="utf-8") as f:
                unit_db = json.load(f)
            print(f"  (unit DB loaded from cache: {len(unit_db)} units)")
        except Exception:
            unit_db = None

    if unit_db is None:
        print("  Fetching LegionHQ2 unit database...")
        try:
            r = requests.get("https://legionhq2.com/list/empire", headers=HEADERS, timeout=15)
            m = re.search(r'src="(/static/js/main\.[^"]+\.js)"', r.text)
            if not m:
                print("  WARN: could not find JS bundle URL")
                return "const UNIT_DB = {};"
            bundle_url = "https://legionhq2.com" + m.group(1)
            print(f"  Fetching bundle: {bundle_url}")
            rb = requests.get(bundle_url, headers=HEADERS, timeout=60)
            rb.raise_for_status()
            content = rb.text

            start_marker = "JSON.parse('"
            start = content.find(start_marker)
            if start < 0:
                print("  WARN: could not find unit JSON in bundle")
                return "const UNIT_DB = {};"
            start += len(start_marker)

            i = start
            json_end = -1
            while i < len(content):
                c = content[i]
                if c == '\\':
                    i += 2
                    continue
                if c == "'":
                    json_end = i
                    break
                i += 1

            if json_end < 0:
                print("  WARN: could not find end of unit JSON")
                return "const UNIT_DB = {};"

            json_str = content[start:json_end]

            def js_unescape(s):
                result = []
                i = 0
                while i < len(s):
                    if s[i] == '\\' and i + 1 < len(s):
                        nc = s[i+1]
                        if nc == '\\': result.append('\\')
                        elif nc == "'": result.append("'")
                        elif nc == '"': result.append('"')
                        elif nc == 'n': result.append('\n')
                        elif nc == 'r': result.append('\r')
                        elif nc == 't': result.append('\t')
                        elif nc == '/': result.append('/')
                        else: result.append('\\'); result.append(nc)
                        i += 2
                    else:
                        result.append(s[i]); i += 1
                return ''.join(result)

            json_decoded = js_unescape(json_str)
            data = json.loads(json_decoded)

            def extract_kw_names(kw_list):
                names = []
                for kw in (kw_list or []):
                    if isinstance(kw, str):
                        names.append(kw)
                    elif isinstance(kw, dict):
                        n = kw.get('name', '')
                        v = kw.get('value')
                        names.append(f"{n} {v}" if v is not None else n)
                return names

            def all_kw_names(card):
                """Collect keywords from both the card level and all weapon entries."""
                seen = set()
                result = []
                for kw in extract_kw_names(card.get('keywords', [])):
                    if kw not in seen:
                        seen.add(kw); result.append(kw)
                for weapon in card.get('weapons', []):
                    for kw in extract_kw_names(weapon.get('keywords', [])):
                        if kw not in seen:
                            seen.add(kw); result.append(kw)
                return result

            unit_db = {}
            for uid, card in data.items():
                if card.get('cardType') != 'unit':
                    continue
                stats = card.get('stats') or {}
                unit_db[uid] = {
                    'n': card.get('cardName', ''),
                    't': card.get('title', ''),
                    'f': card.get('faction', ''),
                    'r': card.get('rank', ''),
                    'c': card.get('cost', 0),
                    'k': all_kw_names(card),
                    'i': card.get('imageName', ''),
                    # Dice maths for the unit sheet: defence die + surge charts,
                    # miniature count, and each weapon's pool.
                    'dd': stats.get('defense', ''),
                    'ds': stats.get('defsurge', ''),
                    'hs': stats.get('hitsurge', ''),
                    'mc': stats.get('minicount', 1),
                    'w': _weapon_list(card),
                    # Upgrade slot ("grenades", "heavy weapon", "gear"...).
                    's': card.get('cardSubtype', '') or '',
                }

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(unit_db, f, ensure_ascii=False)
            print(f"  Unit DB: {len(unit_db)} units cached to legionhq2_units.json")

        except Exception as e:
            print(f"  WARN: could not build unit DB: {e}")
            return "const UNIT_DB = {};"

    _apply_unit_corrections(unit_db)
    lines = ['const UNIT_DB = {']
    for uid, u in sorted(unit_db.items()):
        entry = json.dumps({k: v for k, v in u.items() if v}, ensure_ascii=False)
        lines.append(f'  {json.dumps(uid)}:{entry},')
    lines.append('};')
    return '\n'.join(lines)


def _apply_unit_corrections(unit_db):
    """Patch UNIT_DB fields LegionHQ2 has not caught up with.

    data/unit_corrections.json maps "Name|Title" to the fields to overwrite,
    e.g. the April 2026 Scout Troopers Strike Team is a 1-miniature Support
    unit, but LegionHQ2 still reports 4 miniatures. Applied after the cache
    load so it holds whether or not the bundle was re-fetched.
    """
    path = os.path.join(HERE, 'data', 'unit_corrections.json')
    if not os.path.exists(path):
        return
    with open(path, encoding='utf-8') as f:
        fixes = {k: v for k, v in json.load(f).items() if not k.startswith('_')}
    for u in unit_db.values():
        fix = fixes.get(f"{u.get('n', '')}|{u.get('t') or ''}")
        if fix:
            u.update(fix)


def build_upgrade_text_js():
    """const UPGRADE_TEXT = {"name|cost": {t, w, m}}; -- upgrade card text read
    off the art by ocr_upgrades.py (data/upgrade_ocr.json, committed)."""
    path = os.path.join(HERE, 'data', 'upgrade_ocr.json')
    data = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            data = json.load(f)
    return 'const UPGRADE_TEXT = ' + json.dumps(data, ensure_ascii=False,
                                                 separators=(',', ':')) + ';'


def build_expend_js():
    """const EXPEND_UPGRADES = {"103.webp":1, ...}; -- upgrades with the expend
    icon, by Tabletop Admiral art file (data/expend_upgrades.json, committed)."""
    path = os.path.join(HERE, 'data', 'expend_upgrades.json')
    data = {}
    if os.path.exists(path):
        with open(path, encoding='utf-8') as f:
            data = {k: 1 for k in json.load(f) if not k.startswith('_')}
    return 'const EXPEND_UPGRADES = ' + json.dumps(data, separators=(',', ':')) + ';'


def build_upgrade_db_js():
    """Return a compact JS const UPGRADE_DB = {...}; mapping 2-char upgrade ID ->
    {n, c, k, i} (name, cost, keywords, card-art filename).

    Reuses the LegionHQ2 bundle cache (legionhq2_units.json stores only units, so we
    fetch the full raw bundle and pull upgrade cardType entries separately, cached to
    legionhq2_upgrades.json).
    """
    cache_path = os.path.join(CACHE_DIR, "legionhq2_upgrades.json")
    upgrade_db = None

    if os.path.exists(cache_path):
        try:
            with open(cache_path, "r", encoding="utf-8") as f:
                upgrade_db = json.load(f)
            print(f"  (upgrade DB loaded from cache: {len(upgrade_db)} upgrades)")
        except Exception:
            upgrade_db = None

    # Caches written before the slot field ('s') existed are refetched once so
    # the dice maths can tell grenade cards apart. If that refetch fails
    # (offline), the old cache is still used rather than an empty DB.
    stale_db = None
    if upgrade_db and not any('s' in u for u in upgrade_db.values()):
        print("  (upgrade DB cache predates upgrade slots -- refetching)")
        stale_db, upgrade_db = upgrade_db, None

    if upgrade_db is None:
        print("  Fetching LegionHQ2 upgrade database...")
        try:
            r = requests.get("https://legionhq2.com/list/empire", headers=HEADERS, timeout=15)
            m = re.search(r'src="(/static/js/main\.[^"]+\.js)"', r.text)
            if not m:
                raise ValueError("could not find JS bundle URL for upgrades")
            bundle_url = "https://legionhq2.com" + m.group(1)
            rb = requests.get(bundle_url, headers=HEADERS, timeout=60)
            rb.raise_for_status()
            content = rb.text

            start_marker = "JSON.parse('"
            start = content.find(start_marker)
            if start < 0:
                raise ValueError("no card JSON in the LegionHQ2 bundle")
            start += len(start_marker)

            i = start
            json_end = -1
            while i < len(content):
                c = content[i]
                if c == '\\':
                    i += 2
                    continue
                if c == "'":
                    json_end = i
                    break
                i += 1

            if json_end < 0:
                raise ValueError("card JSON in the LegionHQ2 bundle is unterminated")

            json_str = content[start:json_end]

            def js_unescape(s):
                result = []
                i = 0
                while i < len(s):
                    if s[i] == '\\' and i + 1 < len(s):
                        nc = s[i+1]
                        if nc == '\\': result.append('\\')
                        elif nc == "'": result.append("'")
                        elif nc == '"': result.append('"')
                        elif nc == 'n': result.append('\n')
                        elif nc == 'r': result.append('\r')
                        elif nc == 't': result.append('\t')
                        elif nc == '/': result.append('/')
                        else: result.append('\\'); result.append(nc)
                        i += 2
                    else:
                        result.append(s[i]); i += 1
                return ''.join(result)

            data = json.loads(js_unescape(json_str))

            def extract_kw_names(kw_list):
                names = []
                for kw in (kw_list or []):
                    if isinstance(kw, str):
                        names.append(kw)
                    elif isinstance(kw, dict):
                        n = kw.get('name', '')
                        v = kw.get('value')
                        names.append(f"{n} {v}" if v is not None else n)
                return names

            def all_upgrade_kw_names(card):
                seen = set()
                result = []
                for kw in extract_kw_names(card.get('keywords', [])):
                    if kw not in seen:
                        seen.add(kw); result.append(kw)
                for weapon in card.get('weapons', []):
                    for kw in extract_kw_names(weapon.get('keywords', [])):
                        if kw not in seen:
                            seen.add(kw); result.append(kw)
                return result

            upgrade_db = {}
            for uid, card in data.items():
                if card.get('cardType') != 'upgrade':
                    continue
                # Include EVERY upgrade, even keyword-less ones. Two reasons:
                #  - freeform-text upgrades (Fire Control, Hit the Dirt) are
                #    themselves flashcards and must be name-matchable
                #  - the print-by-unit sheet needs cost + card art for whatever
                #    is actually equipped, keywords or not (Improvised Orders...)
                upgrade_db[uid] = {
                    'n': card.get('cardName', ''),
                    'c': card.get('cost', 0),
                    'k': all_upgrade_kw_names(card),
                    'i': card.get('imageName', ''),
                    'w': _weapon_list(card),
                    # Upgrade slot ("grenades", "heavy weapon", "gear"...).
                    's': card.get('cardSubtype', '') or '',
                }

            with open(cache_path, "w", encoding="utf-8") as f:
                json.dump(upgrade_db, f, ensure_ascii=False)
            print(f"  Upgrade DB: {len(upgrade_db)} upgrades with keywords cached")

        except Exception as e:
            print(f"  WARN: could not build upgrade DB: {e}")
            if not stale_db:
                return "const UPGRADE_DB = {};"
            print("  (using the older upgrade DB cache, without upgrade slots)")
            upgrade_db = stale_db

    lines = ['const UPGRADE_DB = {']
    for uid, u in sorted(upgrade_db.items()):
        entry = json.dumps(u, ensure_ascii=False)
        lines.append(f'  {json.dumps(uid)}:{entry},')
    lines.append('};')
    return '\n'.join(lines)


def _tta_cost(rec):
    """Current points for a Tabletop Admiral unit/upgrade record.

    TTA carries four cost columns and picking the wrong one silently skews a
    whole list's total. Verified precedence, checked against what TTA's own
    listbuilder renders:

      revamp_cost        current (2.6 "revamp" edition) points -- authoritative
      current_cost       latest points update for cards with no revamp entry
      recent_active_cost
      original_cost      launch points; only right when nothing above is set

    e.g. XS-IV Assault Cannon is revamp 49 but original 48 / current 55, and
    Improvised Orders is current 5 but original 10.
    """
    for field in ('revamp_cost', 'current_cost', 'recent_active_cost', 'original_cost'):
        value = rec.get(field)
        if value is not None:
            return value
    return 0


def _js_unescape(s):
    out = []
    i = 0
    while i < len(s):
        if s[i] == '\\' and i + 1 < len(s):
            nc = s[i + 1]
            out.append({'\\': '\\', "'": "'", '"': '"', 'n': '\n',
                        'r': '\r', 't': '\t', '/': '/'}.get(nc, '\\' + nc))
            i += 2
        else:
            out.append(s[i])
            i += 1
    return ''.join(out)


def _fetch_legionhq2_bundle():
    """Return the whole LegionHQ2 card dictionary (units, upgrades, commands).

    Cached raw so the several builders that need it only download once.
    """
    cache_path = os.path.join(CACHE_DIR, "legionhq2_raw.json")
    if os.path.exists(cache_path):
        with open(cache_path, encoding='utf-8') as f:
            return json.load(f)

    r = requests.get("https://legionhq2.com/list/empire", headers=HEADERS, timeout=15)
    m = re.search(r'src="(/static/js/main\.[^"]+\.js)"', r.text)
    if not m:
        raise RuntimeError("could not find LegionHQ2 JS bundle URL")
    rb = requests.get("https://legionhq2.com" + m.group(1), headers=HEADERS, timeout=60)
    rb.raise_for_status()
    content = rb.text

    marker = "JSON.parse('"
    start = content.find(marker)
    if start < 0:
        raise RuntimeError("could not find card JSON in LegionHQ2 bundle")
    start += len(marker)
    i = start
    while i < len(content):
        c = content[i]
        if c == '\\':
            i += 2
            continue
        if c == "'":
            break
        i += 1
    data = json.loads(_js_unescape(content[start:i]))
    with open(cache_path, 'w', encoding='utf-8') as f:
        json.dump(data, f, ensure_ascii=False)
    return data


def build_commands_db_js():
    """const COMMANDS = [{n,p,c,f,i,d}]; -- every Command Card, all factions.

    Roster and card art come from the LegionHQ2 bundle, which lists all ~236
    cards with an imageName, commander and pip count. Rules text comes from
    Tabletop Admiral, which has a description for only about half of them --
    for the rest the card image carries the text, which is why art matters here.

    n=name, p=pips, c=commander ('' = generic), f=faction ('' = generic),
    i=image filename, d=description (may be missing).
    """
    cache_path = os.path.join(CACHE_DIR, "commands.json")
    if os.path.exists(cache_path):
        try:
            with open(cache_path, encoding='utf-8') as f:
                cards = json.load(f)
            print(f"  (command cards loaded from cache: {len(cards)})")
            return _commands_to_js(cards)
        except Exception:
            pass

    print("  Building command card database...")
    cards = []
    try:
        data = _fetch_legionhq2_bundle()
        for c in data.values():
            if c.get('cardType') != 'command':
                continue
            pips = c.get('cardSubtype') or ''
            # commander is a list on cards shared by several commanders
            # (e.g. Flow of the Force -> Jedi Knight / Jedi Knight General).
            commander = c.get('commander') or ''
            if isinstance(commander, list):
                commander = ' / '.join(str(x) for x in commander if x)
            cards.append({
                'n': c.get('cardName', ''),
                'p': int(pips) if str(pips).isdigit() else 0,
                'c': commander,
                'f': c.get('faction', '') or '',
                'i': c.get('imageName', '') or '',
                'd': '',
            })
    except Exception as e:
        print(f"  WARN: could not read LegionHQ2 command cards: {e}")
        return "const COMMANDS = [];"

    # Merge in Tabletop Admiral rules text where it exists.
    try:
        seen = {}
        for fid in range(1, 8):
            r = requests.get(f'https://tabletopadmiral.com/api/commands/{fid}',
                             headers=HEADERS, timeout=30)
            if r.status_code != 200:
                continue
            for c in r.json():
                seen.setdefault(c['id'], c)
        by_name = {}
        for c in seen.values():
            desc = (c.get('description') or '').strip()
            if desc:
                by_name[c.get('name', '').strip().lower()] = desc
        merged = 0
        for card in cards:
            desc = by_name.get(card['n'].strip().lower())
            if desc:
                card['d'] = desc
                merged += 1
        print(f"  Command cards: {len(cards)} total, {merged} with rules text")
    except Exception as e:
        print(f"  WARN: could not merge TTA command text: {e}")

    # Fill the remaining gaps from OCR of the card art (see ocr_commands.py).
    # Flagged with o=1 so the UI can mark it as machine-read rather than
    # sourced, since OCR drops inline icons and can garble small-caps.
    ocr_path = os.path.join(HERE, 'data', 'command_ocr.json')
    if os.path.exists(ocr_path):
        try:
            with open(ocr_path, encoding='utf-8') as f:
                ocr_text = json.load(f)
            filled = 0
            for card in cards:
                if not card['d'] and ocr_text.get(card['n']):
                    card['d'] = ocr_text[card['n']]
                    card['o'] = 1
                    filled += 1
            print(f"  Command cards: {filled} descriptions filled from OCR")
        except Exception as e:
            print(f"  WARN: could not merge command OCR text: {e}")

    cards.sort(key=lambda c: (c['p'], c['n'].lower()))
    with open(cache_path, 'w', encoding='utf-8') as f:
        json.dump(cards, f, ensure_ascii=False)
    return _commands_to_js(cards)


def _apply_command_text(cards):
    """Put data/command_text.json (hand-checked against the art) over a card's
    text. Applied after the cache load, so a cached build gets it too."""
    path = os.path.join(HERE, 'data', 'command_text.json')
    if not os.path.exists(path):
        return cards
    with open(path, encoding='utf-8') as f:
        text = json.load(f)
    return [{**{k: v for k, v in c.items() if k != 'o'}, 'd': text[c['n']]}
            if c.get('n') in text else c for c in cards]


def _commands_to_js(cards):
    cards = _apply_command_text(cards)
    lines = ['const COMMANDS = [']
    for c in cards:
        lines.append('  ' + json.dumps({k: v for k, v in c.items() if v not in ('', None)},
                                       ensure_ascii=False) + ',')
    lines.append('];')
    return '\n'.join(lines)


def fetch_tta_keywords():
    """Return Tabletop Admiral's keyword table as {id: record}, cached to disk.

    This is the authoritative keyword source: units and upgrades reference these
    by numeric id, so resolving a card's keywords needs no name matching at all
    (LegionHQ2 name lookups were ambiguous -- 32 unit and 13 upgrade names are
    shared by multiple cards). The DESCRIPTIONS are a different matter: for
    rules text the rulebook and Legion Helper come first, and these only fill
    gaps (see apply_tta_keyword_text).
    """
    cache_path = os.path.join(CACHE_DIR, "tta_keywords.json")
    if os.path.exists(cache_path):
        try:
            with open(cache_path, encoding='utf-8') as f:
                data = json.load(f)
            print(f"  (TTA keywords loaded from cache: {len(data)} keywords)")
            return data
        except Exception:
            pass
    print("  Fetching TTA keyword database...")
    try:
        r = requests.get('https://tabletopadmiral.com/api/keywords',
                         headers=HEADERS, timeout=30)
        r.raise_for_status()
        data = {str(k['id']): k for k in r.json()}
        with open(cache_path, 'w', encoding='utf-8') as f:
            json.dump(data, f, ensure_ascii=False)
        print(f"  TTA keyword DB: {len(data)} keywords cached")
        return data
    except Exception as e:
        print(f"  WARN: could not fetch TTA keywords: {e}")
        return {}


def apply_tta_keyword_text(cards):
    """Fill keyword definitions nothing better supplied with Tabletop Admiral's.

    Rules text is trusted in this order (highest first):
      1. hand-written overrides/ files  -- applied AFTER this, always win
      2. the AMG rulebook PDF           -- the official wording
      3. Legion Helper (legion.takras.net)
      4. Tabletop Admiral               -- this function: last resort only
    So TTA text is used only where a card has no definition yet, and for TTA
    keywords that have no card at all.

    `cards` is a list of dicts with 'name' and 'definition'. Returns
    (filled, missing) where missing is [(display name, text)] for TTA
    keywords with no card yet -- each caller adds those in its own format.
    """
    tta_kws = fetch_tta_keywords()
    if not tta_kws:
        return 0, []

    def norm(n):
        n = re.sub(r'\[\]', '', n)
        n = re.sub(r'\s+X$', '', n)
        n = re.sub(r':\s*.+$', '', n)
        return n.strip().lower()

    by_norm = {}
    for k in tta_kws.values():
        desc = (k.get('description') or '').strip()
        if desc:
            by_norm.setdefault(norm(k.get('name', '')), (k.get('name', ''), desc))

    updated = 0
    for c in cards:
        hit = by_norm.get(norm(c['name']))
        # Anything already here came from the rulebook or Legion Helper.
        if hit and len((c.get('definition') or '').strip()) < 15:
            c['definition'] = hit[1]
            c['credit'] = 'tabletopadmiral.com'
            updated += 1

    existing = {norm(c['name']) for c in cards}
    missing = [v for n, v in by_norm.items() if n not in existing]
    return updated, missing


def build_tta_keywords_db_js():
    """const TTA_KEYWORDS = {id: name}; -- just the id->name map the page needs.

    Definitions are not shipped here; they get overlaid onto CARDS at build time
    so the override system still wins over them.
    """
    data = fetch_tta_keywords()
    lines = ['const TTA_KEYWORDS = {']
    for kid, k in sorted(data.items(), key=lambda x: int(x[0])):
        lines.append(f'  {json.dumps(kid)}:{json.dumps(k.get("name", ""), ensure_ascii=False)},')
    lines.append('};')
    return '\n'.join(lines)


# Cache format marker: caches written before 'tn' existed are refetched.
_TTA_CACHE_VERSION = 2


def _tta_cache_current(data):
    return isinstance(data, dict) and data.get('_v') == _TTA_CACHE_VERSION


def _tta_export_fields(entry, u, display_name):
    """Add the fields the JSON-export importer needs to match a card by name.

    TTA's "export JSON" names cards by `tts_name` where one is set, not by
    `name`: the four bearer-specific Darksabers are all named "The Darksaber"
    but export as "The Darksaber (Gideon)" etc., and Delta Squad exports as
    "Clone Commandos Delta Squad". `hide` marks superseded duplicates (e.g. an
    old Darksaber record) that the list builder never offers, so name matching
    skips them; URL imports still resolve them by public_id.
    """
    tts = (u.get('tts_name') or '').strip()
    if tts and tts != display_name:
        entry['tn'] = tts
    if u.get('hide'):
        entry['h'] = 1


def build_tta_db_js():
    """Return a compact JS const TTA_UNITS = {...}; mapping hex unit ID -> {n, f} from TTA API."""
    cache_path = os.path.join(CACHE_DIR, "tta_units.json")
    data = None

    if os.path.exists(cache_path):
        try:
            with open(cache_path, encoding='utf-8') as f:
                data = json.load(f)
            if not _tta_cache_current(data):
                print("  (TTA units cache predates tts_name -- refetching)")
                data = None
            else:
                print(f"  (TTA units loaded from cache: {len(data)} units)")
        except Exception:
            data = None

    if data is None:
        print("  Fetching TTA unit database...")
        try:
            r = requests.get('https://tabletopadmiral.com/api/units', headers=HEADERS, timeout=30)
            r.raise_for_status()
            units = r.json()
            faction_map = {'1': 'rebels', '2': 'empire', '3': 'neutral',
                           '4': 'republic', '5': 'separatist', '6': 'mercenary'}
            # TTA's rank enum, decoded by sampling known units per value.
            rank_map = {1: 'commander', 2: 'corps', 3: 'special',
                        4: 'support', 5: 'heavy', 6: 'operative'}
            data = {}
            for u in units:
                pub_id = u.get('public_id')
                if pub_id is None:
                    continue  # no public_id means this unit can't appear in a listbuilder URL
                hex_id = format(int(pub_id), 'x')
                # Title is needed to tell same-named variants apart when matching
                # across to UNIT_DB (e.g. Stormtroopers vs Stormtroopers "Heavy
                # Response Unit"). 32 unit names are shared by 2+ cards.
                entry = {'n': u.get('name', ''), 'c': _tta_cost(u),
                         't': u.get('title') or '',
                         'kw': [str(i) for i in (u.get('keyword_ids') or [])]}
                # Current TTA unit card art (see the upgrade builder above).
                art_name = f"{u.get('id')}.webp"
                if os.path.exists(os.path.join(DIST_IMGDIR, 'units', 'tta', art_name)):
                    entry['a'] = art_name
                full = entry['n'] + (' ' + entry['t'] if entry['t'] else '')
                _tta_export_fields(entry, u, full)
                fkey = str(u.get('faction_fkey') or '')
                if fkey in faction_map:
                    entry['f'] = faction_map[fkey]
                rank = rank_map.get(u.get('rank_fkey'))
                if rank:
                    entry['r'] = rank
                data[hex_id] = entry
            data['_v'] = _TTA_CACHE_VERSION
            with open(cache_path, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False)
            print(f"  TTA DB: {len(data)} units cached to tta_units.json")
        except Exception as e:
            print(f"  WARN: could not build TTA DB: {e}")
            return "const TTA_UNITS = {};"

    lines = ['const TTA_UNITS = {']
    for hex_id, u in sorted(((h, u) for h, u in data.items() if h != '_v'),
                            key=lambda x: int(x[0], 16)):
        entry = json.dumps(u, ensure_ascii=False)
        lines.append(f'  {json.dumps(hex_id)}:{entry},')
    lines.append('};')
    return '\n'.join(lines)


def build_tta_upgrades_db_js():
    """Return a compact JS const TTA_UPGRADES = {...}; mapping hex upgrade ID -> {n} from TTA API.

    Mirrors build_tta_db_js() but for /api/upgrades. Tabletop Admiral listbuilder URLs encode
    both units and upgrades using each card's `public_id` field (NOT the database `id` field --
    those only coincide by chance for a handful of early/base-game cards, which is why only
    Stormtroopers/Scout Troopers used to resolve while everything else silently vanished).
    """
    cache_path = os.path.join(CACHE_DIR, "tta_upgrades.json")
    data = None

    if os.path.exists(cache_path):
        try:
            with open(cache_path, encoding='utf-8') as f:
                data = json.load(f)
            if not _tta_cache_current(data):
                print("  (TTA upgrades cache predates tts_name -- refetching)")
                data = None
            else:
                print(f"  (TTA upgrades loaded from cache: {len(data)} upgrades)")
        except Exception:
            data = None

    if data is None:
        print("  Fetching TTA upgrade database...")
        try:
            r = requests.get('https://tabletopadmiral.com/api/upgrades', headers=HEADERS, timeout=30)
            r.raise_for_status()
            upgrades = r.json()
            data = {}
            for u in upgrades:
                pub_id = u.get('public_id')
                if pub_id is None:
                    continue
                hex_id = format(int(pub_id), 'x')
                entry = {'n': u.get('name', ''), 'c': _tta_cost(u),
                         'kw': [str(i) for i in (u.get('keyword_ids') or [])]}
                _tta_export_fields(entry, u, entry['n'])
                # Current TTA card art, addressed by the record id and fetched
                # ahead of the build by download_tta_card_images(). Exact for
                # this card (no name matching) and the post-revamp layout --
                # the API's own image_url still serves the old scans.
                art_name = f"{u.get('id')}.webp"
                art_path = os.path.join(DIST_IMGDIR, 'upgrades', 'tta', art_name)
                if os.path.exists(art_path):
                    entry['a'] = art_name
                data[hex_id] = entry
            data['_v'] = _TTA_CACHE_VERSION
            with open(cache_path, 'w', encoding='utf-8') as f:
                json.dump(data, f, ensure_ascii=False)
            print(f"  TTA upgrade DB: {len(data)} upgrades cached to tta_upgrades.json")
        except Exception as e:
            print(f"  WARN: could not build TTA upgrade DB: {e}")
            return "const TTA_UPGRADES = {};"

    lines = ['const TTA_UPGRADES = {']
    for hex_id, u in sorted(((h, u) for h, u in data.items() if h != '_v'),
                            key=lambda x: int(x[0], 16)):
        entry = json.dumps(u, ensure_ascii=False)
        lines.append(f'  {json.dumps(hex_id)}:{entry},')
    lines.append('};')
    return '\n'.join(lines)


def get_version():
    """Return version string from git describe, e.g. 'v5.0.0' or 'v5.0.0-3-gabc1234'."""
    import subprocess
    try:
        ver = subprocess.check_output(
            ['git', 'describe', '--tags', '--always', '--dirty'],
            cwd=HERE, text=True, stderr=subprocess.DEVNULL
        ).strip()
        return ver
    except Exception:
        return 'dev'


LEGION_FONT_FILE = 'Legionfont0.1.4.ttf'


def legion_font_b64():
    """The Legion symbol font (github.com/Owen-A/Legion-font, MIT) as base64.

    Inlined into the CSS rather than shipped as a file: the page is a single
    HTML file, and an embedded font is already loaded when window.print()
    snapshots the keyword sheets, so the icons can't print blank.
    """
    import base64
    path = os.path.join(TEMPLATE_DIR, 'fonts', LEGION_FONT_FILE)
    with open(path, 'rb') as f:
        return base64.b64encode(f.read()).decode('ascii')


def build_html(card_data):
    with open(os.path.join(TEMPLATE_DIR, 'index.html'), encoding='utf-8') as f:
        html = f.read()
    with open(os.path.join(TEMPLATE_DIR, 'app.css'), encoding='utf-8') as f:
        css = f.read()
    with open(os.path.join(TEMPLATE_DIR, 'app.js'), encoding='utf-8') as f:
        js = f.read()
    css = css.replace("/*LEGION_FONT_B64*/", legion_font_b64())

    fish_js    = json.dumps(card_data, ensure_ascii=False)
    base_names = json.dumps([c["name"] for c in card_data], ensure_ascii=False)
    unit_db_js       = build_unit_db_js()
    upgrade_db_js    = build_upgrade_db_js()
    tta_db_js        = build_tta_db_js()
    tta_upgrades_js  = build_tta_upgrades_db_js()
    tta_keywords_js  = build_tta_keywords_db_js()
    commands_js      = build_commands_db_js()
    upgrade_text_js  = build_upgrade_text_js()
    js = js.replace("/*CARD_JSON*/", fish_js)
    js = js.replace("/*BASE_NAMES*/", base_names)
    js = js.replace("/*UNIT_DB_JSON*/", unit_db_js)
    js = js.replace("/*UPGRADE_DB_JSON*/", upgrade_db_js)
    js = js.replace("/*TTA_DB_JS*/", tta_db_js)
    js = js.replace("/*TTA_UPGRADES_JSON*/", tta_upgrades_js)
    js = js.replace("/*TTA_KEYWORDS_JSON*/", tta_keywords_js)
    js = js.replace("/*COMMANDS_JSON*/", commands_js)
    js = js.replace("/*UPGRADE_TEXT_JSON*/", upgrade_text_js)
    js = js.replace("/*EXPEND_JSON*/", build_expend_js())

    html = html.replace("/*STYLE_CSS*/", css)
    html = html.replace("/*APP_JS*/", js)

    ver = get_version()
    from datetime import datetime, timezone
    build_date = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
    html = html.replace("{{VERSION}}", ver)
    html = html.replace("{{BUILD_DATE}}", build_date)
    print(f"  Version: {ver}  Built: {build_date}")
    return html
