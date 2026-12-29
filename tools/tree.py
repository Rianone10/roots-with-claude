#!/usr/bin/env python3
"""Everything the family tree needs, with Python 3.9 or later and nothing else to install.

  python3 tools/tree.py start [--language es]    create the empty folder tree/
  python3 tools/tree.py check                    look for mistakes in the cards
  python3 tools/tree.py build --single           out/tree.html, the page of the family, with the images inside
  python3 tools/tree.py build                    the same in out/page/, with the images in img/, if they are many
  python3 tools/tree.py build --private          with the dates of the living and the notes too, only for its owner
  python3 tools/tree.py same FILE                is that page the one of this project, or one that somebody wrote?
  python3 tools/tree.py update                   bring the latest version of the tool; tree/ and out/ are not touched
  python3 tools/tree.py web                      out/web.zip, the page with a password, for a website of the family
  python3 tools/tree.py serve                    see out/page in the browser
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
import hashlib
import http.server
import io
import json
import mimetypes
import re
import secrets
import shutil
import subprocess
import sys
import tempfile
import unicodedata
import urllib.request
import zipfile
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent
LANGUAGES = ("es", "en", "fr", "it")
SEXES = ("F", "M", "X")
LINKS = ("proven", "family", "probable")
DOUBTS = ("link", "name", "surname", "date", "place", "record")
KINDS = ("birth", "baptism", "marriage", "death", "census", "military", "travel", "press", "photo", "interview", "other")
READINGS = ("sure", "doubtful", "index")
PERSON_KEYS = {"name", "surname", "nickname", "sex", "birth", "death", "living", "father", "mother", "parents", "partners",
               "work", "photo", "doubts", "life", "sources", "notes", "audited", "unlisted_children", "unlisted_partner"}
SOURCE_KEYS = {"private", "title", "kind", "date", "place", "archive", "link", "files", "text", "reading", "note"}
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


def named(items):
    """All the descendants without a card of a list, of any generation, as {name, partner, partnerFrom, children}."""
    for item in items if isinstance(items, list) else []:
        if isinstance(item, dict):
            yield item
            yield from named(item.get("children"))
        else:
            yield {"name": item}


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

    def unlisted(where, items):
        """Descendants without a card: names, or {name, partner, partnerFrom, children}."""
        if not isinstance(items, list):
            errors.append(f"{where}: unlisted_children is a list")
            return
        for item in items:
            card = {"name": item} if isinstance(item, str) else item
            if not isinstance(card, dict) or set(card) - {"name", "partner", "partnerFrom", "children"} \
                    or not all(isinstance(card.get(k, "x"), str) and card.get(k, "x").strip() for k in ("name", "partner", "partnerFrom")) or "name" not in card:
                errors.append(f"{where}: unlisted_children has names, or {{name, partner, partnerFrom, children}}: {item}")
                continue
            other = card.get("partnerFrom")
            if other and not any(d.get("name") == card.get("partner") and d.get("partner") == card["name"] and f"people/{d.get('partnerFrom')}" == where
                                 for d in named(tree.people.get(other, {}).get("unlisted_children"))):
                errors.append(f"{where}: people/{other} does not name {card.get('partner')} with {card['name']} and \"partnerFrom\": \"{where[7:]}\"")
            unlisted(where, card.get("children", []))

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
        unlisted(where, card.get("unlisted_children", []))
        mate = card.get("unlisted_partner")
        if mate is not None and not (isinstance(mate, str) and mate.strip()):
            errors.append(f"{where}: unlisted_partner is a name")
        elif mate and any(pid in pair and plain(full_name(tree.people[other])) == plain(mate) for pair in tree.couples for other in pair if other != pid and other in tree.people):
            errors.append(f"{where}: {mate} already has a card: take unlisted_partner away")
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


def shared_data(tree):
    """(data, left out): the tree for the whole family, with every record and its images. Of the living, only the name, who
    their family is and where they were born. A record linked to somebody alive stays out whole."""
    data = private_data(tree)
    living = {pid for pid, card in data["people"].items() if card["living"]}
    dates = living_dates(tree, living)
    left_out = private_records(tree, living)
    hidden_files = {name for sid in left_out for name in tree.sources[sid].get("files") or []}
    hidden_files |= {tree.people[pid]["photo"] for pid in living if tree.people[pid].get("photo")}

    def tells(text):
        return bool(names_in(tree, living, text)) or any(d in text for d in dates)

    for pid, card in data["people"].items():
        for key in ("notes", "audited"):
            card.pop(key, None)
        if pid in living:
            place = (card.get("birth") or {}).get("place")
            kept = {k: card[k] for k in ("name", "surname", "sex", "father", "mother", "parents", "unlisted_children", "unlisted_partner") if card.get(k)}
            if place and tree.settings.get("livingPlaces", True):
                kept["birth"] = {"place": place}
            card.clear()
            card.update(kept, living=True)
            continue
        # What is told of the dead may name the living: that stays out
        card["life"] = [{**x, "sources": [s for s in x.get("sources") or [] if s not in left_out]}
                        for x in card.get("life") or [] if not tells(x["text"])]
        card["sources"] = [s for s in card.get("sources") or [] if s not in left_out]
        card["doubts"] = {k: "" if tells(v) else v for k, v in (card.get("doubts") or {}).items()}
        if card.get("photo") in hidden_files:
            card.pop("photo")
        for key in ("work", "nickname"):
            if tells(card.get(key) or ""):
                card.pop(key)
    for couple in data["couples"]:
        if living & set(couple["pair"]):
            couple.pop("date", None)
            couple.pop("place", None)
    data["sources"] = {sid: {**card, "files": [f for f in card.get("files") or [] if f not in hidden_files]}
                       for sid, card in tree.sources.items() if sid not in left_out}
    used = {(card.get(k) or {}).get("place") for card in data["people"].values() for k in ("birth", "death")}
    used |= {c.get("place") for c in data["couples"]}
    settings = {k: tree.settings[k] for k in ("title", "language", "main", "events", "spellings") if k in tree.settings}
    data.update(mode="shared", settings=settings, places={k: v for k, v in data["places"].items() if k in used})
    leaks = shared_leaks(tree, data, living, left_out, hidden_files)
    if leaks:
        raise SystemExit("The page was not written, because it would tell this of living people:\n  " + "\n  ".join(leaks))
    return data, left_out


def living_dates(tree, living):
    """The full dates of the living: births, and weddings of theirs."""
    found = [(tree.people[pid].get("birth") or {}).get("date") for pid in living]
    found += [facts.get("date") for pair, facts in tree.couples.items() if pair & living]
    return {d for d in found if d and len(d) == 10}


def names_in(tree, living, text):
    """The living whose full name is in a text, unless somebody dead has the same one: ancestors and descendants share names."""
    dead = {plain(full_name(card)) for pid, card in tree.people.items() if pid not in living}
    said = f" {' '.join(re.findall(r'[^\W_]+', plain(text)))} "
    return [pid for pid in living if tree.people[pid].get("name") and tree.people[pid].get("surname")
            and plain(full_name(tree.people[pid])) not in dead
            and f" {' '.join(re.findall(r'[^\W_]+', plain(full_name(tree.people[pid]))))} " in said]


def private_records(tree, living):
    """{record: why it is not in the shared page}"""
    out = {}
    for sid, card in tree.sources.items():
        if card.get("private"):
            out[sid] = "marked as private"
        elif card.get("kind") == "interview" and card.get("private") is not False:
            out[sid] = "a conversation; with \"private\": false it goes in"
        elif names_in(tree, living, " ".join(str(card.get(k) or "") for k in ("title", "text", "note", "archive"))):
            out[sid] = "it names somebody alive"
    for pid in living:
        card = tree.people[pid]
        for sid in [*(card.get("sources") or []), *(s for x in card.get("life") or [] for s in x.get("sources") or [])]:
            if sid in tree.sources:
                out[sid] = f"linked to {pid}, alive"
    return out


def shared_leaks(tree, data, living, left_out, hidden_files):
    """A second look at the finished data, without trusting how it was made."""
    out = []
    allowed = {"name", "surname", "sex", "father", "mother", "parents", "living", "birth", "unlisted_children", "unlisted_partner"}
    for pid in living:
        out += [f"{pid}: {key}" for key in sorted(set(data["people"][pid]) - allowed)]
        if set(data["people"][pid].get("birth") or {}) - {"place"}:
            out.append(f"{pid}: birth date")
    out += [f"wedding of {' and '.join(c['pair'])}" for c in data["couples"] if living & set(c["pair"]) and set(c) - {"pair"}]
    told = json.dumps([[{k: v for k, v in c.items() if k not in ("name", "surname", "father", "mother", "unlisted_children", "unlisted_partner")} for c in data["people"].values()],
                       list(data["sources"].values())], ensure_ascii=False)
    out += [f"{pid}: named in a text" for pid in names_in(tree, living, told)]
    texts = json.dumps([[c.get("life"), c.get("doubts")] for c in data["people"].values()]
                       + [[c.get("title"), c.get("text"), c.get("note")] for c in data["sources"].values()], ensure_ascii=False)
    out += [f"the date {d}, of somebody alive" for d in sorted(living_dates(tree, living)) if d in texts]
    cited = {s for c in data["people"].values() for s in [*(c.get("sources") or []), *(s for x in c.get("life") or [] for s in x.get("sources") or [])]}
    out += [f"record {sid}" for sid in sorted((cited | set(data["sources"])) & set(left_out))]
    shown = {f for c in data["sources"].values() for f in c.get("files") or []} | {c.get("photo") for c in data["people"].values()}
    out += [f"image {name}" for name in sorted(shown & hidden_files)]
    if any(c.get("notes") for c in data["people"].values()):
        out.append("research notes")
    return out


def page_parts(app):
    """What is the same on the page of every family."""
    words = {lang: json.loads((app / "words" / f"{lang}.json").read_text(encoding="utf-8")) for lang in LANGUAGES}
    return {
        "style": (app / "style.css").read_text(encoding="utf-8"),
        "words": safe(words),
        "world": (app / "world.json").read_text(encoding="utf-8"),
        "script": "\n".join((app / name).read_text(encoding="utf-8") for name in SCRIPTS),
    }


def safe(value):
    return json.dumps(value, ensure_ascii=False, separators=(",", ":")).replace("<", "\\u003c")


def page(data, file_url, small=None):
    """app/ and the data, in one HTML file."""
    app = HOME / "app"
    html = (app / "index.html").read_text(encoding="utf-8")
    files = {n for s in data["sources"].values() for n in s.get("files") or []}
    files |= {p["photo"] for p in data["people"].values() if p.get("photo")}
    data = dict(data, files={name: file_url(name) for name in sorted(files)}, **({"small": small} if small else {}))
    fixed = page_parts(app)
    language = data["settings"].get("language", "en")
    title = data["settings"].get("title") or json.loads(fixed["words"])[language]["title"]
    parts = {**fixed, "language": language, "data": safe(data), "title": title.replace("&", "&amp;").replace("<", "&lt;")}
    return re.sub(r"\{\{(\w+)\}\}", lambda m: parts[m.group(1)], html)


SINGLE_MOST = 15_000_000  # an artifact in one file can have 16 MiB
SCRIPTS = ("core.js", "family.js", "drawing.js", "export.js", "views.js", "lines.js", "stars.js", "everyone.js", "main.js")


def data_uri(path):
    kind = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    return f"data:{kind};base64," + base64.b64encode(path.read_bytes()).decode()


PICTURES = (".jpg", ".jpeg", ".png", ".webp", ".gif")


def shrink(source, target):
    """A small JPEG of a picture for the list of records, with what the computer has: Pillow, or the tool of a Mac. False if it cannot."""
    target.parent.mkdir(parents=True, exist_ok=True)
    try:
        from PIL import Image, ImageOps
        with Image.open(source) as picture:
            picture.draft("RGB", (640, 640))
            picture = ImageOps.exif_transpose(picture)
            picture.thumbnail((480, 640))
            picture.convert("RGB").save(target, "JPEG", quality=72)
    except ImportError:
        if not shutil.which("sips"):
            return False
        subprocess.run(["sips", "-s", "format", "jpeg", "-s", "formatOptions", "70", "-Z", "640", str(source), "--out", str(target)], capture_output=True)
    except Exception:  # a picture that cannot be read: the page shows the whole one
        target.unlink(missing_ok=True)
    if target.is_file() and target.stat().st_size < source.stat().st_size:
        return True
    target.unlink(missing_ok=True)
    return False


def build(tree, out, single=False, private=False):
    """(file, records left out). One page for everybody; `private` also has the living and the notes, for its owner only."""
    data, left_out = (private_data(tree), {}) if private else shared_data(tree)
    files = tree.folder / "files"
    if single:
        target = out / ("private.html" if private else "tree.html")
        out.mkdir(parents=True, exist_ok=True)
        target.write_text(page(data, lambda n: data_uri(files / n)), encoding="utf-8")
        return target, left_out
    folder = out / ("private" if private else "page")
    shutil.rmtree(folder / "img", ignore_errors=True)
    folder.mkdir(parents=True, exist_ok=True)
    used, small = [], {}
    for card in data["sources"].values():
        name = next((n for n in card.get("files") or [] if n.lower().endswith(PICTURES)), None)
        if name and name not in small and shrink(files / name, folder / "img" / "t" / f"{name}.jpg"):
            small[name] = f"img/t/{name}.jpg"
    html = page(data, lambda n: used.append(n) or f"img/{n}", small)
    for name in used:
        (folder / "img" / name).parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(files / name, folder / "img" / name)
    (folder / "index.html").write_text(html, encoding="utf-8")
    return folder / "index.html", left_out


WEB_FILES, WEB_MOST = 1000, 25 * 1024 * 1024  # what Cloudflare takes when the files are dropped on its page
EASY = "abcdefghjkmnpqrstuvwxyz23456789"  # without the letters and figures that look alike


def web_key(tree, renew=False):
    """The password of the family's website, in tree/web.json. It stays the same from one update to the next."""
    path = tree.folder / "web.json"
    if renew or not path.is_file():
        word = "-".join("".join(secrets.choice(EASY) for _ in range(4)) for _ in range(2))
        write_json(path, {"password": word, "salt": secrets.token_hex(16), "pass": secrets.token_hex(32)})
    return json.loads(path.read_text(encoding="utf-8"))


def web(tree, out, renew=False):
    """(zip, password, records left out). The page for everybody, never the private one, behind a password."""
    index, left_out = build(tree, out)
    key, language = web_key(tree, renew), tree.settings.get("language", "en")
    words = json.loads((HOME / "app" / "words" / f"{language}.json").read_text(encoding="utf-8"))
    parts = {
        "hash": hashlib.sha256((key["salt"] + key["password"].lower().replace("-", "")).encode()).hexdigest(),
        "salt": key["salt"], "pass": key["pass"],
        "words": {"language": language, "title": words["title"], **{k: words["web." + k] for k in ("password", "enter", "wrong")}},
    }
    door = re.sub(r"\{\{(\w+)\}\}", lambda m: json.dumps(parts[m.group(1)], ensure_ascii=False), (HOME / "app" / "worker.js").read_text(encoding="utf-8"))
    files = [index] + [path for path in sorted((index.parent / "img").rglob("*")) if path.is_file()]
    if len(files) >= WEB_FILES:  # the small pictures are the first to go: the page shows the whole ones in their place
        files = [path for path in files if path.parent != index.parent / "img" / "t" and index.parent / "img" / "t" not in path.parents]
    large = [path.name for path in files if path.stat().st_size > WEB_MOST]
    if large or len(files) >= WEB_FILES:
        raise SystemExit(f"Cloudflare takes up to {WEB_FILES} files of 25 MiB: there are {len(files) + 1}. Too large: {', '.join(large) or 'none'}")
    target = out / "web.zip"
    with zipfile.ZipFile(target, "w", zipfile.ZIP_DEFLATED) as pack:
        pack.writestr("_worker.js", door)
        for path in files:
            pack.write(path, path.relative_to(index.parent).as_posix())
    return target, key["password"], left_out


# ---------------------------------------------------------------- the same page for everybody
PROJECT = "roots-with-claude"
LATEST = f"https://github.com/Rianone10/{PROJECT}/archive/refs/heads/main.zip"
SEAL = "seal.txt"  # in app/: what its files add up to, to notice that somebody changed them


def seal(app):
    total = hashlib.sha256()
    for path in sorted(p for p in app.rglob("*") if p.is_file() and p.name != SEAL and not p.name.startswith(".")):
        total.update(path.relative_to(app).as_posix().encode() + b"\0" + path.read_bytes().replace(b"\r\n", b"\n") + b"\0")
    return total.hexdigest()


def untouched(app):
    path = app / SEAL
    return path.is_file() and path.read_text(encoding="utf-8").strip() == seal(app)


def not_the_same(text):
    """The parts of the page of this project that a finished page does not have, letter by letter."""
    text = text.replace("\r\n", "\n")
    return [name for name, part in page_parts(HOME / "app").items() if part.strip() not in text]


def update(home, source=None):
    """Everything new from the project, except what belongs to the family. Says whether the page changes."""
    config = home / ".git" / "config"
    if config.is_file() and re.search(rf"{PROJECT}|family-tree-starter", config.read_text(encoding="utf-8")):
        raise SystemExit("this copy is still joined to the public repository: use git pull")
    try:
        raw = Path(source).read_bytes() if source else urllib.request.urlopen(LATEST, timeout=60).read()
    except OSError as error:
        raise SystemExit(f"it cannot be downloaded ({error}). Get {LATEST} in another way and run: update --file main.zip")
    before = seal(home / "app")
    with tempfile.TemporaryDirectory() as folder:
        with zipfile.ZipFile(io.BytesIO(raw)) as pack:
            pack.extractall(folder)
        new = next((path.parent.parent for path in Path(folder).glob("*/tools/tree.py")), None)
        if not new or not untouched(new / "app"):
            raise SystemExit("that file is not a whole copy of the project: nothing was changed")
        if not untouched(home / "app"):
            shutil.copytree(home / "app", home / "out" / "app-before", dirs_exist_ok=True)
        for path in new.iterdir():
            target = home / path.name
            if path.name in ("tree", "out") or path.name == ".gitignore" and target.exists():
                continue
            if path.is_file():
                shutil.copyfile(path, target)
                continue
            if path.name != ".claude":  # there may be other things of theirs in it
                shutil.rmtree(target, ignore_errors=True)
            shutil.copytree(path, target, dirs_exist_ok=True)
    return before != seal(home / "app")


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
    for stream in (sys.stdout, sys.stderr):  # a Windows console may not have every letter
        if hasattr(stream, "reconfigure"):
            stream.reconfigure(encoding="utf-8", errors="replace")
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    parser.add_argument("--tree", default=str(HOME / "tree"))
    parser.add_argument("--out", default=str(HOME / "out"))
    commands = parser.add_subparsers(dest="command", required=True)
    commands.add_parser("start").add_argument("--language", choices=LANGUAGES, default="en")
    commands.add_parser("check")
    making = commands.add_parser("build")
    making.add_argument("--single", action="store_true", help="one file, with the images inside")
    making.add_argument("--private", action="store_true", help="with the living and the notes: never to be shared")
    commands.add_parser("same").add_argument("file")
    commands.add_parser("update").add_argument("--file", help="the ZIP of the project, if it is already downloaded")
    commands.add_parser("seal")
    commands.add_parser("web").add_argument("--new-password", action="store_true", help="everybody will have to type it again")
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
    if args.command == "seal":
        (HOME / "app" / SEAL).write_text(seal(HOME / "app") + "\n", encoding="utf-8")
        return 0
    if args.command == "update":
        print("updated: build and publish the page again at its link" if update(HOME, args.file) else "updated: the page is the same as before")
        return 0
    if args.command == "same":
        different = not_the_same(Path(args.file).read_text(encoding="utf-8", errors="replace"))
        print(f"NOT the page of this project, different: {', '.join(different)}. Do not publish it: publish what build makes, as it is"
              if different else "it is the page of this project")
        return 1 if different else 0
    if args.command == "serve":
        if not (out / "page" / "index.html").is_file():
            raise SystemExit("There is no page yet: run build first")
        handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(out / "page"))
        print(f"http://127.0.0.1:{args.port}/   (Ctrl+C to stop)", flush=True)
        http.server.ThreadingHTTPServer(("127.0.0.1", args.port), handler).serve_forever()
    if not (folder / "settings.json").is_file():
        raise SystemExit(f"There is no tree in {folder}: run start first")
    tree = Tree(folder)
    if args.command == "check":
        return 0 if report(tree) else 1
    if args.command == "build":
        if not report(tree):
            return 1
        target, left_out = build(tree, out, args.single, args.private)
        for sid, why in sorted(left_out.items()):
            print(f"not on the page: sources/{sid} ({why})")
        if not untouched(HOME / "app"):
            print("warning: app/ was changed, so this page is not like everybody's. If the person did not ask for it, run update and build again")
        print(target)
        if args.private:
            print("it has the dates of the living: only for its owner, not to be published")
        elif args.single and target.stat().st_size > SINGLE_MOST:
            print("too large for one file: run build without --single and publish the folder, see guides/publish.md")
        else:
            where = tree.settings.get("page")
            print(f"now publish it again at {where}" if where else
                  "not published yet: see guides/publish.md, and write its link as «page» in settings.json")
    elif args.command == "web":
        if not report(tree):
            return 1
        target, password, left_out = web(tree, out, args.new_password)
        for sid, why in sorted(left_out.items()):
            print(f"not on the page: sources/{sid} ({why})")
        print(target)
        print(f"password: {password}")
        print("the person uploads it: see guides/family-link.md")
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
