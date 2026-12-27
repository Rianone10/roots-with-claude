#!/usr/bin/env python3
"""Everything the family tree needs, with Python 3.9 or later and nothing else to install.

  python3 tools/tree.py start [--language es]    create the empty folder tree/
  python3 tools/tree.py check                    look for mistakes in the cards
  python3 tools/tree.py build                    out/private/index.html, the whole tree
  python3 tools/tree.py build --single           the same in one file, with the images inside
  python3 tools/tree.py family                   out/family.html, the copy for relatives
  python3 tools/tree.py serve                    see out/private in the browser
  python3 tools/tree.py find TEXT                people and records that mention a text
  python3 tools/tree.py missing                  which ancestors come next, and what to look for
  python3 tools/tree.py audit                    which links hold the most ancestors, the weakest first
  python3 tools/tree.py gedcom-in FILE           bring people from another program
  python3 tools/tree.py gedcom-out               out/tree.ged, for other programs

`--tree FOLDER` works on another tree (for example `--tree example`).
"""
import argparse
import base64
import datetime
import functools
import http.server
import json
import mimetypes
import re
import shutil
import sys
import unicodedata
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent
LANGUAGES = ("es", "en", "fr", "it")
SEXES = ("F", "M", "X")
LINKS = ("proven", "family", "probable")
DOUBTS = ("link", "name", "surname", "date", "place", "record")
KINDS = ("birth", "baptism", "marriage", "death", "census", "military", "travel", "press", "photo", "interview", "other")
READINGS = ("sure", "doubtful", "index")
PERSON_KEYS = {"name", "surname", "nickname", "sex", "birth", "death", "living", "father", "mother", "parents", "partners",
               "work", "photo", "doubts", "life", "sources", "notes", "audited"}
SOURCE_KEYS = {"title", "kind", "date", "place", "archive", "link", "files", "text", "reading", "note"}
DATE = re.compile(r"^([~<>]?)(\d{4})(?:-(\d\d)(?:-(\d\d))?)?$")
ID = re.compile(r"^[a-z0-9]+(?:-[a-z0-9]+)*$")
LIVING_YEARS = 100


# ---------------------------------------------------------------- reading

def plain(text):
    """Lower case, without accents: to compare and to search."""
    text = str(text).lower().replace("ß", "ss").replace("ø", "o").replace("ł", "l").replace("đ", "d").replace("æ", "ae")
    text = unicodedata.normalize("NFD", text)
    return "".join(c for c in text if not unicodedata.combining(c))


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", plain(text)).strip("-") or "unknown"


def year(date):
    found = DATE.match(date or "")
    return int(found.group(2)) if found else None


def full_name(person):
    return " ".join(x for x in (person.get("name"), person.get("surname")) if x) or "?"


class Tree:
    """The folder of a tree, read whole."""

    def __init__(self, folder):
        self.folder = Path(folder)
        self.problems = []
        self.settings = self._file("settings.json", {})
        self.places = self._file("places.json", {})
        self.people = self._cards("people")
        self.sources = self._cards("sources")

    def _file(self, name, default):
        path = self.folder / name
        if not path.is_file():
            return default
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except ValueError as error:
            self.problems.append(f"{name}: not valid JSON ({error})")
            return default

    def _cards(self, kind):
        cards = {}
        for path in sorted((self.folder / kind).glob("*.json")):
            card = self._file(f"{kind}/{path.name}", None)
            if isinstance(card, dict):
                cards[path.stem] = card
            elif card is not None:
                self.problems.append(f"{kind}/{path.name}: a card is an object {{…}}")
        return cards

    def parents(self, pid):
        card = self.people.get(pid, {})
        return [card[k] for k in ("father", "mother") if card.get(k) in self.people]

    @functools.cached_property
    def children(self):
        out = {pid: [] for pid in self.people}
        for pid in self.people:
            for parent in self.parents(pid):
                out[parent].append(pid)
        return out

    @functools.cached_property
    def couples(self):
        """{frozenset of two ids: {date, place}}: it is enough that one of the two cards says it."""
        out = {}
        for pid, card in self.people.items():
            for item in card.get("partners") or []:
                pair = frozenset((pid, item.get("id")))
                known = out.setdefault(pair, {})
                for key in ("date", "place"):
                    if item.get(key):
                        known.setdefault(key, item[key])
        return out

    def partners(self, pid):
        return [other for pair in self.couples if pid in pair for other in pair if other != pid]

    def birth_year(self, pid):
        """The year of birth, or the one that the closest relatives suggest."""
        seen, wave = {pid}, [(pid, 0)]
        while wave:
            following = []
            for one, offset in wave:
                card = self.people[one]
                known = year((card.get("birth") or {}).get("date"))
                if known:
                    return known + offset
                for others, step in ((self.children[one], -28), (self.parents(one), 28), (self.partners(one), 0)):
                    for other in others:
                        if other in self.people and other not in seen:
                            seen.add(other)
                            following.append((other, offset + step))
            wave = following
        return None

    def is_living(self, pid, today=None):
        """Whether someone is alive or may be: when in doubt, yes."""
        card = self.people[pid]
        if card.get("death"):
            return False
        if isinstance(card.get("living"), bool):
            return card["living"]
        born = self.birth_year(pid)
        return born is None or born > (today or datetime.date.today()).year - LIVING_YEARS


# ---------------------------------------------------------------- check

def good_date(value):
    found = DATE.match(value) if isinstance(value, str) else None
    if not found:
        return False
    try:
        datetime.date(int(found.group(2)), int(found.group(3) or 1), int(found.group(4) or 1))
    except ValueError:
        return False
    return True


def check(tree):
    """(errors, warnings) of a tree."""
    errors, warnings = list(tree.problems), []
    settings = tree.settings
    if settings.get("language", "en") not in LANGUAGES:
        errors.append(f"settings.json: language must be one of {', '.join(LANGUAGES)}")
    if settings.get("page") and not str(settings["page"]).startswith("https://"):
        errors.append("settings.json: page is the link where the tree is published")
    groups = settings.get("spellings") or []
    if not isinstance(groups, list) or not all(isinstance(g, list) and len(g) > 1 and all(isinstance(s, str) and s for s in g) for g in groups):
        errors.append("settings.json: spellings is a list of groups, each with the ways of writing one surname")
        settings.pop("spellings")
    if tree.people and settings.get("main") not in tree.people:
        errors.append("settings.json: main must be the id of a person")

    def event(where, value):
        if value is None:
            return
        if not isinstance(value, dict) or set(value) - {"date", "place"}:
            errors.append(f"{where}: expected {{date, place}}")
            return
        if value.get("date") and not good_date(value["date"]):
            errors.append(f"{where}: date «{value['date']}» (write 1890, 1890-05, 1890-05-31, ~1890, <1890 or >1890)")
        place = value.get("place")
        if place and place not in tree.places:
            warnings.append(f"{where}: «{place}» is not in places.json, so it is not on the map")

    def cited(where, ids):
        for sid in ids or []:
            if sid not in tree.sources:
                errors.append(f"{where}: there is no record «{sid}»")

    for pid, card in tree.people.items():
        where = f"people/{pid}"
        if not ID.match(pid):
            errors.append(f"{where}: the file name has only a-z, 0-9 and hyphens")
        for key in sorted(set(card) - PERSON_KEYS):
            errors.append(f"{where}: unknown key «{key}»")
        if not card.get("name") and not card.get("surname"):
            errors.append(f"{where}: it needs a name or a surname")
        if card.get("sex", "X") not in SEXES:
            errors.append(f"{where}: sex is F, M or X")
        if card.get("audited") and not good_date(card["audited"]):
            errors.append(f"{where}: audited is the date of the check, such as 2026-05-31")
        event(f"{where} birth", card.get("birth"))
        event(f"{where} death", card.get("death"))
        for role in ("father", "mother"):
            if card.get(role) and card[role] not in tree.people:
                errors.append(f"{where}: there is no person «{card[role]}» ({role})")
        if (card.get("father") or card.get("mother")) and card.get("parents") not in LINKS:
            errors.append(f"{where}: parents must say {', '.join(LINKS)}")
        for item in card.get("partners") or []:
            if not isinstance(item, dict) or item.get("id") not in tree.people or item.get("id") == pid:
                errors.append(f"{where}: partner not found: {item}")
            else:
                event(f"{where} partner {item['id']}", {k: v for k, v in item.items() if k != "id"})
        for kind, reason in (card.get("doubts") or {}).items():
            if kind not in DOUBTS:
                errors.append(f"{where}: unknown doubt «{kind}» ({', '.join(DOUBTS)})")
            if not reason:
                errors.append(f"{where}: the doubt «{kind}» needs its reason")
        for item in card.get("life") or []:
            if not isinstance(item, dict) or not item.get("text"):
                errors.append(f"{where}: each item of life has a text")
            else:
                cited(where, item.get("sources"))
        cited(where, card.get("sources"))
        if card.get("photo") and not (tree.folder / "files" / card["photo"]).is_file():
            errors.append(f"{where}: photo not found: files/{card['photo']}")
        if card.get("parents") == "proven" and not card.get("sources"):
            warnings.append(f"{where}: its parents are «proven», but it has no record")
        # Dates that cannot be
        born, died = (year((card.get(k) or {}).get("date")) for k in ("birth", "death"))
        if born and died and not 0 <= died - born <= 115:
            warnings.append(f"{where}: born in {born}, died in {died}")
        for role, oldest in (("father", 80), ("mother", 52)):
            other = tree.people.get(card.get(role))
            theirs = other and year((other.get("birth") or {}).get("date"))
            if born and theirs and not 13 <= born - theirs <= oldest:
                warnings.append(f"{where}: the {role} would be {born - theirs} years old at the birth")

    # Nobody is their own ancestor
    state = {}

    def climb(pid, path):
        if state.get(pid) == "open":
            errors.append("someone is their own ancestor: " + " > ".join(path[path.index(pid):] + [pid]))
            return
        if pid in state:
            return
        state[pid] = "open"
        for parent in tree.parents(pid):
            climb(parent, path + [pid])
        state[pid] = "done"

    sys.setrecursionlimit(10000)
    for pid in tree.people:
        climb(pid, [])

    links = {}
    for sid, card in tree.sources.items():
        where = f"sources/{sid}"
        for key in sorted(set(card) - SOURCE_KEYS):
            errors.append(f"{where}: unknown key «{key}»")
        if not card.get("title"):
            errors.append(f"{where}: it needs a title")
        if card.get("kind", "other") not in KINDS:
            errors.append(f"{where}: kind is one of {', '.join(KINDS)}")
        if card.get("reading", "sure") not in READINGS:
            errors.append(f"{where}: reading is one of {', '.join(READINGS)}")
        event(where, {k: card[k] for k in ("date",) if card.get(k)})
        for name in card.get("files") or []:
            if not (tree.folder / "files" / name).is_file():
                errors.append(f"{where}: file not found: files/{name}")
        if card.get("link"):
            if not card["link"].startswith(("https://", "http://")):
                errors.append(f"{where}: the link must start with https://")
            if card["link"] in links:
                warnings.append(f"{where}: same link as sources/{links[card['link']]}: is it the same record?")
            links[card["link"]] = sid
    for place, spot in tree.places.items():
        if not isinstance(spot, dict) or not all(isinstance(spot.get(k), (int, float)) for k in ("lat", "lon")):
            errors.append(f"places.json: «{place}» needs lat and lon")
        elif not spot.get("region"):
            warnings.append(f"places.json: «{place}» has no region, so it does not count in the origins")
    twins = {}
    for pid, card in tree.people.items():
        key = (plain(full_name(card)), year((card.get("birth") or {}).get("date")))
        if key[1] and key in twins:
            warnings.append(f"people/{pid}: same name and year as people/{twins[key]}: is it the same person?")
        twins[key] = pid
    return errors, warnings


# ---------------------------------------------------------------- the page

def private_data(tree):
    """The whole tree, for its owner."""
    people = {}
    for pid, card in tree.people.items():
        people[pid] = {k: v for k, v in card.items() if k not in ("living", "partners")}
        people[pid]["living"] = tree.is_living(pid)
    couples = [{"pair": sorted(pair), **facts} for pair, facts in tree.couples.items() if pair <= set(people)]
    return {"mode": "private", "settings": tree.settings, "places": tree.places, "people": people, "couples": couples,
            "sources": tree.sources}


def family_data(tree, living_places=False):
    """The copy for relatives: of the living, the name and who their family is; no records and no research notes."""
    data = private_data(tree)
    living = {pid for pid, card in data["people"].items() if card["living"]}
    names = [plain(full_name(tree.people[p])) for p in living]
    dates = {d for p in living for k in ("birth",) for d in [(tree.people[p].get(k) or {}).get("date")] if d and len(d) == 10}
    for pid, card in data["people"].items():
        for key in ("notes", "sources", "photo", "audited"):
            card.pop(key, None)
        if pid in living:
            place = (card.get("birth") or {}).get("place")
            kept = {k: card[k] for k in ("name", "surname", "sex", "father", "mother", "parents") if card.get(k)}
            if living_places and place:
                kept["birth"] = {"place": place}
            card.clear()
            card.update(kept, living=True)
            continue
        # What is told of the dead may name the living: that item stays out
        card["life"] = [{"text": x["text"]} for x in card.get("life") or []
                        if not any(n in plain(x["text"]) for n in names) and not any(d in x["text"] for d in dates)]
        if card.get("doubts"):
            card["doubts"] = {k: "" for k in card["doubts"]}
    for couple in data["couples"]:
        if living & set(couple["pair"]):
            couple.pop("date", None)
            couple.pop("place", None)
    used = {(card.get(k) or {}).get("place") for card in data["people"].values() for k in ("birth", "death")}
    used |= {c.get("place") for c in data["couples"]}
    settings = {k: tree.settings[k] for k in ("title", "language", "main", "events", "spellings") if k in tree.settings}
    data.update(mode="family", sources={}, settings=settings, places={k: v for k, v in data["places"].items() if k in used})
    leaks = family_leaks(tree, data, living, living_places)
    if leaks:
        raise SystemExit("The copy was not written, because it would tell this of living people:\n  " + "\n  ".join(leaks))
    return data


def family_leaks(tree, data, living, living_places):
    """A second look at the finished copy, without trusting how it was made."""
    out = []
    allowed = {"name", "surname", "sex", "father", "mother", "parents", "living"} | ({"birth"} if living_places else set())
    for pid in living:
        out += [f"{pid}: {key}" for key in sorted(set(data["people"][pid]) - allowed)]
        if set(data["people"][pid].get("birth") or {}) - {"place"}:
            out.append(f"{pid}: birth date")
    told = json.dumps([[c.get("life"), c.get("work"), c.get("doubts"), c.get("nickname")] for c in data["people"].values()],
                      ensure_ascii=False)
    for pid in living:
        if plain(full_name(tree.people[pid])) in plain(told) and tree.people[pid].get("surname"):
            out.append(f"{pid}: named in the life of someone else")
    if data["sources"] or any(c.get("notes") for c in data["people"].values()):
        out.append("records or research notes")
    return out


def page(data, file_url):
    """app/ and the data, in one HTML file."""
    app = HOME / "app"
    html = (app / "index.html").read_text(encoding="utf-8")
    script = "\n".join((app / name).read_text(encoding="utf-8") for name in SCRIPTS)
    files = {n for s in data["sources"].values() for n in s.get("files") or []}
    files |= {p["photo"] for p in data["people"].values() if p.get("photo")}
    data = dict(data, files={name: file_url(name) for name in sorted(files)})
    words = {lang: json.loads((app / "words" / f"{lang}.json").read_text(encoding="utf-8")) for lang in LANGUAGES}

    def safe(value):
        return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")

    title = data["settings"].get("title") or words[data["settings"].get("language", "en")]["title"]
    parts = {
        "language": data["settings"].get("language", "en"),
        "title": title.replace("&", "&amp;").replace("<", "&lt;"),
        "style": (app / "style.css").read_text(encoding="utf-8"),
        "data": safe(data), "words": safe(words),
        "world": (app / "world.json").read_text(encoding="utf-8"),
        "script": script,
    }
    return re.sub(r"\{\{(\w+)\}\}", lambda m: parts[m.group(1)], html)


SCRIPTS = ("core.js", "family.js", "drawing.js", "export.js", "views.js", "stars.js", "main.js")


def data_uri(path):
    kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return f"data:{kind};base64," + base64.b64encode(path.read_bytes()).decode()


def build(tree, out, single=False):
    files = tree.folder / "files"
    if single:
        target = out / "tree.html"
        out.mkdir(parents=True, exist_ok=True)
        target.write_text(page(private_data(tree), lambda n: data_uri(files / n)), encoding="utf-8")
        return target
    folder = out / "private"
    shutil.rmtree(folder / "files", ignore_errors=True)
    folder.mkdir(parents=True, exist_ok=True)
    used = []
    html = page(private_data(tree), lambda n: used.append(n) or f"files/{n}")
    for name in used:
        (folder / "files" / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(files / name, folder / "files" / name)
    (folder / "index.html").write_text(html, encoding="utf-8")
    return folder / "index.html"


# ---------------------------------------------------------------- what to look for

def missing(tree):
    """[(generation, person, what)], the closest first: the ancestors whose parents are not known or not proven."""
    out, wave, seen = [], [tree.settings.get("main")], set()
    generation = 0
    while wave:
        following = []
        for pid in wave:
            if pid not in tree.people or pid in seen:
                continue
            seen.add(pid)
            card, lacks = tree.people[pid], []
            lacks += [role for role in ("father", "mother") if not card.get(role)]
            if card.get("parents") == "probable" or card.get("parents") == "family" and not tree.is_living(pid):
                lacks.append(f"a record of the parents (now: {card['parents']})")
            if not (card.get("birth") or {}).get("date"):
                lacks.append("birth date")
            if not (card.get("birth") or {}).get("place"):
                lacks.append("birthplace")
            if lacks:
                out.append((generation, pid, lacks))
            following += tree.parents(pid)
        wave, generation = following, generation + 1
    return out


def audit(tree):
    """[(ancestors above, child, parents, level, records)]: the links between the main person and the ancestors, the heaviest
    first. If the link is wrong, everybody above it is wrong too."""
    def above(pid, seen):
        for parent in tree.parents(pid):
            if parent not in seen:
                seen.add(parent)
                above(parent, seen)
        return seen

    main = tree.settings.get("main")
    if main not in tree.people:
        return []
    line = [main, *sorted(above(main, set()))]
    order = {"probable": 0, "family": 1, "proven": 2}
    out = [(len(above(pid, set())), pid, tree.parents(pid), tree.people[pid].get("parents", "probable"),
            tree.people[pid].get("sources") or []) for pid in line if tree.parents(pid)]
    return sorted(out, key=lambda link: (order.get(link[3], 0), -link[0], link[1]))


def find(tree, text):
    """The cards that have all the words, without minding accents or capitals."""
    words = plain(text).split()
    groups = [[plain(s) for s in group] for group in tree.settings.get("spellings") or []]

    def fits(card, name):
        inside = plain(json.dumps(card, ensure_ascii=False)) + " " + name
        inside += " ".join(["", *(s for group in groups if plain(card.get("surname") or "") in group for s in group)])
        return all(word in inside for word in words)

    for pid, card in tree.people.items():
        if fits(card, pid):
            life = "-".join(str(year((card.get(k) or {}).get("date")) or "") for k in ("birth", "death"))
            yield f"people/{pid}.json   {full_name(card)}   {life}"
    for sid, card in tree.sources.items():
        if fits(card, sid):
            yield f"sources/{sid}.json   {card.get('title', '')}   {card.get('date', '')}"


# ---------------------------------------------------------------- GEDCOM

MONTHS = "JAN FEB MAR APR MAY JUN JUL AUG SEP OCT NOV DEC".split()
MARKS = {"~": "ABT ", "<": "BEF ", ">": "AFT "}


def to_gedcom_date(date):
    mark, y, m, d = DATE.match(date).groups()
    return MARKS.get(mark, "") + " ".join(x for x in (str(int(d)) if d else "", MONTHS[int(m) - 1] if m else "", y) if x)


def from_gedcom_date(text):
    found = re.search(r"(?:(\d{1,2}) )?(?:(" + "|".join(MONTHS) + r") )?(\d{4})", text.upper())
    if not found:
        return ""
    head = text.upper()[:3]
    mark = {"ABT": "~", "EST": "~", "CAL": "~", "BET": "~", "BEF": "<", "AFT": ">"}.get(head, "")
    d, m, y = found.groups()
    date = mark + y + (f"-{MONTHS.index(m) + 1:02d}" + (f"-{int(d):02d}" if d else "") if m else "")
    return date if good_date(date) else mark + y


def gedcom(tree):
    lines = ["0 HEAD", "1 SOUR roots-with-claude", "1 GEDC", "2 VERS 5.5.1", "2 FORM LINEAGE-LINKED", "1 CHAR UTF-8"]
    number = {pid: f"@I{i}@" for i, pid in enumerate(tree.people, 1)}
    families = {}
    for pid in tree.people:
        card = tree.people[pid]
        pair = tuple(card.get(r) if card.get(r) in tree.people else None for r in ("father", "mother"))
        if any(pair):
            families.setdefault(pair, []).append(pid)
    for couple in tree.couples:
        ids = sorted(couple, key=lambda p: tree.people[p].get("sex") != "M")
        if len(ids) == 2 and not any(set(f) == set(ids) for f in families):
            families[tuple(ids)] = []
    known = {pair: f"@F{i}@" for i, pair in enumerate(families, 1)}

    def event(tag, facts):
        facts = facts or {}
        if facts.get("date") or facts.get("place"):
            lines.append(f"1 {tag}")
            if facts.get("date"):
                lines.append("2 DATE " + to_gedcom_date(facts["date"]))
            if facts.get("place"):
                lines.append("2 PLAC " + facts["place"])

    for pid, card in tree.people.items():
        lines.append(f"0 {number[pid]} INDI")
        lines.append(f"1 NAME {card.get('name', '')} /{card.get('surname', '')}/")
        lines.append("1 SEX " + {"X": "U"}.get(card.get("sex", "X"), card.get("sex", "U")))
        event("BIRT", card.get("birth"))
        event("DEAT", card.get("death"))
        if card.get("work"):
            lines.append("1 OCCU " + card["work"])
        lines += [f"1 FAMS {ref}" for pair, ref in known.items() if pid in pair]
        lines += [f"1 FAMC {known[pair]}" for pair, kids in families.items() if pid in kids]
    for pair, kids in families.items():
        lines.append(f"0 {known[pair]} FAM")
        lines += [f"1 {tag} {number[p]}" for tag, p in zip(("HUSB", "WIFE"), pair) if p]
        lines += [f"1 CHIL {number[k]}" for k in kids]
        if all(pair):
            event("MARR", tree.couples.get(frozenset(pair)))
    return "\n".join(lines + ["0 TRLR"]) + "\n"


def import_gedcom(text, taken=()):
    """The cards of the people of a GEDCOM file: {id: card}. Its links are «probable» until a record proves them."""
    records, path = {}, []
    for line in text.lstrip("\ufeff").splitlines():
        found = re.match(r"\s*(\d+) (?:(@[^@]+@) )?(\w+) ?(.*)", line)
        if not found:
            continue
        level, ref, tag, value = int(found[1]), found[2], found[3], found[4].strip()
        node = {"tag": tag, "value": value, "nodes": []}
        path = path[:level]
        if level == 0:
            if ref:
                records[ref] = node
        elif path:
            path[-1]["nodes"].append(node)
        path.append(node)

    def get(node, tag):
        return next((n for n in node["nodes"] if n["tag"] == tag), None)

    def value(node, tag):
        found = node and get(node, tag)
        return found["value"] if found else ""

    def event(node, tag):
        found = get(node, tag)
        date = from_gedcom_date(value(found, "DATE"))
        out = {k: v for k, v in (("date", date), ("place", value(found, "PLAC"))) if v}
        return out or ({"date": ""} if found else {})

    cards, ids, used = {}, {}, set(taken)
    for ref, node in records.items():
        if node["tag"] != "INDI":
            continue
        name, _, rest = value(node, "NAME").partition("/")
        card = {"name": name.strip(), "surname": rest.strip("/ ").replace("/", " ").strip(), "sex": value(node, "SEX")[:1]}
        card["sex"] = card["sex"] if card["sex"] in SEXES else "X"
        if not card["name"] and not card["surname"]:
            card["name"] = "?"
        for key, tag in (("birth", "BIRT"), ("death", "DEAT")):
            facts = event(node, tag)
            if facts and (key == "death" or facts.get("date") or facts.get("place")):
                card[key] = facts
        if value(node, "OCCU"):
            card["work"] = value(node, "OCCU")
        base = pid = slug(full_name(card))
        n = 2
        while pid in used:
            pid, n = f"{base}-{n}", n + 1
        used.add(pid)
        ids[ref], cards[pid] = pid, card
    for node in records.values():
        if node["tag"] != "FAM":
            continue
        father, mother = (ids.get(value(node, t)) for t in ("HUSB", "WIFE"))
        for child in (ids.get(n["value"]) for n in node["nodes"] if n["tag"] == "CHIL"):
            if child:
                cards[child].update({k: v for k, v in (("father", father), ("mother", mother)) if v})
                if father or mother:
                    cards[child]["parents"] = "probable"
        if father and mother:
            facts = event(node, "MARR")
            cards[father].setdefault("partners", []).append({"id": mother, **{k: v for k, v in facts.items() if v}})
    return cards


# ---------------------------------------------------------------- commands

def write_json(path, value):
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")


def start(folder, language):
    if (folder / "settings.json").exists():
        raise SystemExit(f"{folder} already has a tree")
    for name in ("people", "sources", "files"):
        (folder / name).mkdir(parents=True, exist_ok=True)
    write_json(folder / "settings.json", {"language": language, "title": "", "main": ""})
    write_json(folder / "places.json", {})
    (folder / "research.md").write_text("# Research log\n\n## To ask the family\n\n## To look for\n\n## Searched\n\n"
                                        "| Date | Where | What | Result |\n|---|---|---|---|\n", encoding="utf-8")


def unaudited(tree):
    """The people whose parents were found by research and that nobody else has checked. What the family says is not counted."""
    return [pid for pid, card in tree.people.items()
            if tree.parents(pid) and card.get("parents") in ("proven", "probable") and not card.get("audited")]


def report(tree):
    errors, warnings = check(tree)
    for text in warnings:
        print("warning:", text)
    for text in errors:
        print("ERROR:", text)
    print(f"{len(tree.people)} people, {len(tree.sources)} records, {len(errors)} errors, {len(warnings)} warnings")
    waiting = unaudited(tree)
    if waiting:
        print(f"{len(waiting)} links not audited yet, call tree-auditor: {', '.join(waiting)}")
    return not errors


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tree", default=str(HOME / "tree"))
    parser.add_argument("--out", default=str(HOME / "out"))
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("start").add_argument("--language", choices=LANGUAGES, default="en")
    commands.add_parser("check")
    commands.add_parser("build").add_argument("--single", action="store_true")
    commands.add_parser("family").add_argument("--living-places", action="store_true",
                                               help="also show where the living were born")
    commands.add_parser("serve").add_argument("--port", type=int, default=8800)
    commands.add_parser("find").add_argument("text")
    commands.add_parser("missing")
    commands.add_parser("audit")
    commands.add_parser("gedcom-in").add_argument("file")
    commands.add_parser("gedcom-out")
    args = parser.parse_args(argv)
    folder, out = Path(args.tree), Path(args.out)

    if args.command == "start":
        start(folder, args.language)
        print(f"created {folder}")
        return 0
    if args.command == "serve":
        if not (out / "private" / "index.html").is_file():
            raise SystemExit("There is no page yet: run build first")
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(out / "private"))
        print(f"http://127.0.0.1:{args.port}/   (Ctrl+C to stop)", flush=True)
        http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()
    if not (folder / "settings.json").is_file():
        raise SystemExit(f"There is no tree in {folder}: run start first")
    tree = Tree(folder)
    if args.command == "check":
        return 0 if report(tree) else 1
    if args.command in ("build", "family"):
        if not report(tree):
            return 1
        if not tree.people and args.command == "family":
            raise SystemExit("There is nobody in the tree yet")
        if args.command == "build":
            print(build(tree, out, args.single))
            if args.single:
                where = tree.settings.get("page")
                print(f"now publish this file again at {where}" if where else
                      "not published yet: see guides/publish.md, and write its link as «page» in settings.json")
        else:
            target = out / "family.html"
            html = page(family_data(tree, args.living_places), lambda n: "")
            out.mkdir(parents=True, exist_ok=True)
            target.write_text(html, encoding="utf-8")
            print(target)
    elif args.command == "find":
        print("\n".join(find(tree, args.text)) or "nothing found")
    elif args.command == "missing":
        for generation, pid, lacks in missing(tree):
            print(f"{generation}  {full_name(tree.people[pid])} ({pid}): {', '.join(lacks)}")
    elif args.command == "audit":
        for count, pid, parents, level, records in audit(tree):
            print(f"{level:8}  {count:3} above  {full_name(tree.people[pid])} ({pid}) <- {' + '.join(parents)}  "
                  f"[{', '.join(records) or 'no record'}]")
    elif args.command == "gedcom-in":
        raw = Path(args.file).read_bytes()
        try:
            text = raw.decode("utf-8-sig")
        except UnicodeDecodeError:
            text = raw.decode("cp1252", "replace")
        cards = import_gedcom(text, tree.people)
        for pid, card in cards.items():
            write_json(folder / "people" / f"{pid}.json", card)
        print(f"{len(cards)} people added; next: set main in settings.json, places.json and check")
    elif args.command == "gedcom-out":
        out.mkdir(parents=True, exist_ok=True)
        (out / "tree.ged").write_text(gedcom(tree), encoding="utf-8")
        print(out / "tree.ged", "(it has the living too: do not share it)")
    return 0


if __name__ == "__main__":
    sys.exit(main())
