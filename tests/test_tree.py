"""python3 -m unittest discover tests"""
import datetime
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import zipfile
from contextlib import redirect_stdout
from io import StringIO
from pathlib import Path

HOME = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(HOME / "tools"))
import tree as tool  # noqa: E402


class Case(unittest.TestCase):
    def setUp(self):
        self.folder = Path(tempfile.mkdtemp())
        self.addCleanup(shutil.rmtree, self.folder)
        shutil.copytree(HOME / "example", self.folder / "tree")

    def run_tool(self, *args):
        said = StringIO()
        with redirect_stdout(said):
            code = tool.main(["--tree", str(self.folder / "tree"), "--out", str(self.folder / "out"), *args])
        return code, said.getvalue()

    def change(self, card, **values):
        path = self.folder / "tree" / f"{card}.json"
        path.write_text(json.dumps({**json.loads(path.read_text(encoding="utf-8")), **values}), encoding="utf-8")

    def data(self, name):
        html = (self.folder / "out" / name).read_text(encoding="utf-8")
        return json.loads(re.search(r'<script[^>]*id="data"[^>]*>(.*?)</script>', html, re.S)[1])


class Check(Case):
    def test_the_example_has_no_mistakes(self):
        code, said = self.run_tool("check")
        self.assertFalse(code)
        self.assertIn("0 errors, 0 warnings", said)

    def test_it_finds_mistakes(self):
        for values, message in [
            ({"father": "nobody"}, "nobody"),
            ({"colour": "red"}, "unknown key"),
            ({"birth": {"date": "11/04/1992"}}, "date"),
            ({"parents": None}, "parents must say"),
            ({"doubts": {"date": ""}}, "needs its reason"),
            ({"sources": ["lost"]}, "lost"),
        ]:
            with self.subTest(message):
                before = (self.folder / "tree/people/clara-montero.json").read_text(encoding="utf-8")
                self.change("people/clara-montero", **values)
                code, said = self.run_tool("check")
                self.assertTrue(code)
                self.assertIn(message, said)
                (self.folder / "tree/people/clara-montero.json").write_text(before, encoding="utf-8")

    def test_nobody_is_their_own_ancestor(self):
        self.change("people/manuel-montero", father="clara-montero", parents="family")
        self.assertTrue(self.run_tool("check")[0])

    def test_impossible_dates_are_pointed_out(self):
        self.change("people/julian-montero", birth={"date": "1890"})
        self.assertIn("would be", self.run_tool("check")[1])


class Pages(Case):
    def test_folder_with_the_images(self):
        self.run_tool("build")
        self.assertTrue((self.folder / "out/page/img/birth-pietro-ferrando.jpg").is_file())
        self.assertEqual(self.data("page/index.html")["mode"], "shared")

    def test_small_pictures_for_the_list(self):
        self.run_tool("build")
        small = self.data("page/index.html").get("small", {})
        for name, where in small.items():
            self.assertLess((self.folder / "out/page" / where).stat().st_size, (self.folder / "tree/files" / name).stat().st_size)
        (self.folder / "tree/files/birth-pietro-ferrando.jpg").write_bytes(b"not a picture")
        self.assertEqual(self.run_tool("build")[0], 0)
        self.assertNotIn("small", self.data("page/index.html"))

    def test_single_file_needs_nothing_else(self):
        self.run_tool("build", "--single")
        self.assertTrue(self.data("tree.html")["files"]["birth-pietro-ferrando.jpg"].startswith("data:image/jpeg"))

    def test_text_cannot_break_the_page(self):
        self.change("people/pietro-ferrando", life=[{"text": "</script><script>alert(1)</script>"}])
        self.run_tool("build", "--single")
        self.assertNotIn("<script>alert", (self.folder / "out/tree.html").read_text(encoding="utf-8"))
        self.assertIn("</script>", self.data("tree.html")["people"]["pietro-ferrando"]["life"][0]["text"])

    def test_the_owner_can_see_everything(self):
        self.run_tool("build", "--single", "--private")
        self.assertEqual(self.data("private.html")["people"]["clara-montero"]["birth"]["date"], "1992-04-11")


    @unittest.skipUnless(shutil.which("node"), "it needs node")
    def test_nobody_is_left_out_of_the_drawing(self):
        for pid, name in (("rosa-gil", "Rosa"), ("berta-gil", "Berta")):
            (self.folder / f"tree/people/{pid}.json").write_text(json.dumps({"name": name, "surname": "Gil"}), encoding="utf-8")
        self.change("people/rosa-gil", partners=[{"id": "ramon-montero"}])   # another marriage of an ancestor
        self.change("people/berta-gil", partners=[{"id": "milagros-montero"}])   # the partner of a great-aunt
        # Two brothers who marry two sisters: that couple comes out once
        self.change("people/bruno-ferrando", partners=[{"id": "odile-lefevre"}])
        card = {"name": "Odile", "surname": "Lefèvre", "father": "gaston-lefevre", "mother": "marguerite-perrin", "parents": "family"}
        (self.folder / "tree/people/odile-lefevre.json").write_text(json.dumps(card), encoding="utf-8")
        self.run_tool("build", "--single")
        done = subprocess.run(["node", str(HOME / "tests/layout.js"), str(self.folder / "out/tree.html")], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)


class Same(Case):
    """Everybody gets the same page."""
    def test_only_the_page_of_build_passes(self):
        self.run_tool("build", "--single")
        page = self.folder / "out" / "tree.html"
        self.assertEqual(self.run_tool("same", str(page))[0], 0)
        page.write_text(page.read_text(encoding="utf-8").replace("border-radius", "border-radios"), encoding="utf-8")
        code, said = self.run_tool("same", str(page))
        self.assertEqual(code, 1)
        self.assertIn("style", said)

    def test_the_seal_is_up_to_date(self):
        self.assertTrue(tool.untouched(HOME / "app"), "app/ changed: run python3 tools/tree.py seal")

    def test_update_keeps_the_family(self):
        copy, pack = self.folder / "copy", self.folder / "main.zip"
        with zipfile.ZipFile(pack, "w") as z:
            for name in ("app", "tools", "guides", "AGENTS.md", ".gitignore"):
                path = HOME / name
                for one in [path] if path.is_file() else (p for p in path.rglob("*") if p.is_file()):
                    z.write(one, "main/" + one.relative_to(HOME).as_posix())
        shutil.copytree(HOME / "app", copy / "app")
        shutil.copytree(HOME / "example", copy / "tree")
        (copy / "app" / "style.css").write_text("old", encoding="utf-8")
        (copy / "app" / "own.js").write_text("old", encoding="utf-8")
        (copy / ".gitignore").write_text("mine", encoding="utf-8")
        self.assertTrue(tool.update(copy, pack))
        self.assertTrue(tool.untouched(copy / "app"))
        self.assertTrue((copy / "tree" / "settings.json").is_file())
        self.assertEqual((copy / ".gitignore").read_text(encoding="utf-8"), "mine")
        self.assertEqual((copy / "out" / "app-before" / "style.css").read_text(encoding="utf-8"), "old")
        self.assertFalse(tool.update(copy, pack))
        with zipfile.ZipFile(pack, "w") as z:
            z.writestr("main/tools/tree.py", "")
        with self.assertRaises(SystemExit):
            tool.update(copy, pack)
        self.assertTrue(tool.untouched(copy / "app"))


class Unlisted(Case):
    """Descendants who are only named on a card."""

    def test_mistakes(self):
        for wrong in ("Anna", [{"partner": "Luca"}], [{"name": "Anna", "born": "1990"}], [{"name": "Anna", "children": [""]}],
                      [{"name": "Anna", "partner": "Luca", "partnerFrom": "marta-ferrando"}]):
            with self.subTest(wrong=wrong):
                self.change("people/louise-lefevre", unlisted_children=wrong)
                self.assertEqual(self.run_tool("check")[0], 1)
        self.change("people/louise-lefevre", unlisted_children=["Anna", {"name": "Zoe", "partner": "Luca", "children": ["Sara"]}])
        self.assertEqual(self.run_tool("check")[0], 0)

    def test_a_partner_without_a_card(self):
        for wrong in ("", ["Inés"], {"name": "Inés"}):
            with self.subTest(wrong=wrong):
                self.change("people/hugo-montero", unlisted_partner=wrong)
                self.assertEqual(self.run_tool("check")[0], 1)
        self.change("people/hugo-montero", unlisted_partner="Inés Roca")
        self.assertEqual(self.run_tool("build", "--single")[0], 0)
        self.assertEqual(self.data("tree.html")["people"]["hugo-montero"]["unlisted_partner"], "Inés Roca")
        if shutil.which("node"):
            done = subprocess.run(["node", str(HOME / "tests/layout.js"), str(self.folder / "out/tree.html"), "count"], capture_output=True, text=True)
            self.assertIn("55 people", done.stdout)
            self.assertEqual(done.returncode, 0, done.stdout)
        self.change("people/pietro-ferrando", unlisted_partner="Teresa Giraudo")   # she has a card
        self.assertEqual(self.run_tool("check")[0], 1)

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_everybody_is_counted_once(self):
        self.run_tool("build", "--single")
        done = subprocess.run(["node", str(HOME / "tests/layout.js"), str(self.folder / "out/tree.html"), "count"], capture_output=True, text=True)
        self.assertRegex(done.stdout, "54 people, .*Rueda [+] .*Rueda 2-2")   # 44 cards and 10 more; the couple named on two cards counts once


class Web(Case):
    """The website of the family: the same page as always, and nothing of it without the password."""

    def test_only_the_shared_page_goes_in(self):
        said = self.run_tool("web")[1]
        with zipfile.ZipFile(self.folder / "out/web.zip") as pack:
            names, page, door = set(pack.namelist()), pack.read("index.html").decode(), pack.read("_worker.js").decode()
        self.assertEqual(page, (self.folder / "out/page/index.html").read_text(encoding="utf-8"))
        self.assertTrue(all(n in ("index.html", "_worker.js") or n.startswith("img/") for n in names), names)
        password = re.search(r"password: (\S+)", said)[1]
        for text in (page, door):
            self.assertNotIn(password, text)
        self.assertNotIn("{{", door)

    def test_the_password_stays_until_it_is_renewed(self):
        first, again, new = (re.search(r"password: (\S+)", self.run_tool("web", *more)[1])[1] for more in ((), (), ("--new-password",)))
        self.assertEqual(first, again)
        self.assertNotEqual(first, new)

    @unittest.skipUnless(shutil.which("node"), "needs node")
    def test_the_door(self):
        password = re.search(r"password: (\S+)", self.run_tool("web")[1])[1]
        with zipfile.ZipFile(self.folder / "out/web.zip") as pack:
            (self.folder / "door.mjs").write_bytes(pack.read("_worker.js"))
        done = subprocess.run(["node", str(HOME / "tests/door.mjs"), str(self.folder / "door.mjs"), password], capture_output=True, text=True)
        self.assertEqual(done.returncode, 0, done.stdout + done.stderr)


class Living(Case):
    """The page is for the whole family: every record is there, and nothing of the living except name, family and birthplace."""

    def shared(self):
        said = self.run_tool("build", "--single")[1]
        return self.data("tree.html"), (self.folder / "out/tree.html").read_text(encoding="utf-8"), said

    def test_the_living_have_only_name_and_place(self):
        self.change("people/clara-montero", work="Pilot", notes="Secret", life=[{"text": "Lives by the sea"}])
        self.change("people/julian-montero", life=[{"text": "Taught Clara Montero Lefèvre to swim"}, {"text": "Played the clarinet"}])
        data, html, _ = self.shared()
        clara = data["people"]["clara-montero"]
        self.assertLessEqual(set(clara), {"name", "surname", "sex", "father", "mother", "parents", "living", "birth"})
        self.assertEqual(clara["birth"], {"place": "Valencia, Valencia, Spain"})
        for secret in ("1992-04-11", "1989-06-17", "Pilot", "Secret", "Lives by the sea", "to swim"):
            self.assertFalse(secret in html, secret)
        self.assertEqual([x["text"] for x in data["people"]["julian-montero"]["life"]], ["Played the clarinet"])

    def test_places_can_be_hidden(self):
        self.change("settings", livingPlaces=False)
        self.assertNotIn("birth", self.shared()[0]["people"]["clara-montero"])

    def test_records_of_the_dead_go_in_with_their_images(self):
        data = self.shared()[0]
        self.assertEqual(data["people"]["pietro-ferrando"]["sources"], ["birth-pietro-ferrando"])
        self.assertIn("Giovanni Ferrando", data["sources"]["birth-pietro-ferrando"]["text"])
        self.assertIn("birth-pietro-ferrando.jpg", data["files"])

    def test_a_record_linked_to_somebody_alive_stays_out_whole(self):
        self.change("people/clara-montero", sources=["birth-pietro-ferrando"])
        data, html, said = self.shared()
        self.assertIn("sources/birth-pietro-ferrando (linked to clara-montero, alive)", said)
        self.assertNotIn("birth-pietro-ferrando", html)
        self.assertEqual(data["people"]["pietro-ferrando"]["sources"], [])

    def test_a_record_that_names_somebody_alive_stays_out(self):
        self.change("sources/birth-pietro-ferrando", text="Copy asked for by Clara Montero Lefèvre")
        self.assertNotIn("birth-pietro-ferrando", self.shared()[0]["sources"])

    def test_an_ancestor_with_the_name_of_somebody_alive_keeps_the_record(self):
        self.change("people/hugo-montero", name="Giovanni", surname="Ferrando")
        self.assertIn("birth-pietro-ferrando", self.shared()[0]["sources"])

    def test_conversations_only_if_asked(self):
        self.assertNotIn("interview-pilar", self.shared()[0]["sources"])
        self.change("sources/interview-pilar", private=False)
        self.assertIn("interview-pilar", self.shared()[0]["sources"])

    def test_the_last_check_stops_a_mistake(self):
        tree = tool.Tree(self.folder / "tree")
        data = tool.private_data(tree)
        living = {p for p in tree.people if tree.is_living(p)}
        leaks = tool.shared_leaks(tree, data, living, {"interview-pilar": ""}, set())
        self.assertIn("clara-montero: birth date", leaks)
        self.assertIn("record interview-pilar", leaks)

    def test_when_in_doubt_somebody_is_alive(self):
        card = {"name": "Ana", "surname": "Gil", "birth": {"date": str(datetime.date.today().year - 90)}}
        (self.folder / "tree/people/ana-gil.json").write_text(json.dumps(card), encoding="utf-8")
        self.assertTrue(self.shared()[0]["people"]["ana-gil"]["living"])


class Work(Case):
    def test_missing_goes_from_the_closest_to_the_furthest(self):
        lines = self.run_tool("missing")[1].splitlines()
        steps = [int(line.split()[0]) for line in lines]
        self.assertEqual(steps, sorted(steps))
        self.assertIn("(amparo-soler): a record of the parents", lines[0])

    def test_audit_begins_with_the_weakest_and_heaviest(self):
        lines = self.run_tool("audit")[1].splitlines()
        self.assertEqual([line.split()[0] for line in lines], sorted((line.split()[0] for line in lines), key=["probable", "family", "proven"].index))
        family = [line for line in lines if line.startswith("family")]
        self.assertIn("29 above  Clara", family[0])

    def test_a_new_link_waits_for_the_audit(self):
        self.assertNotIn("not audited", self.run_tool("check")[1])
        self.change("people/pietro-ferrando", audited=None)
        self.assertIn("1 links not audited yet, call tree-auditor: pietro-ferrando", self.run_tool("check")[1])

    def test_find_does_not_mind_accents(self):
        self.assertIn("etienne-lefevre", self.run_tool("find", "etienne lefevre")[1])

    def test_a_surname_written_in_two_ways(self):
        self.assertNotIn("carlo-ferrando", self.run_tool("find", "Ferrandi")[1])
        self.change("settings", spellings=[["Ferrando", "Ferrandi"]])
        self.assertIn("carlo-ferrando", self.run_tool("find", "Ferrandi")[1])
        self.change("settings", spellings=["Ferrando"])
        self.assertIn("spellings is a list", self.run_tool("check")[1])

    def test_gedcom_goes_and_comes_back(self):
        self.run_tool("gedcom-out")
        text = (self.folder / "out/tree.ged").read_text(encoding="utf-8")
        people = tool.import_gedcom(text)
        self.assertEqual(len(people), 44)
        pietro = next(p for p in people.values() if p["name"] == "Pietro")
        self.assertEqual(pietro["birth"]["date"], "1904-06-29")
        self.assertEqual(pietro["parents"], "probable")

    def test_start(self):
        shutil.rmtree(self.folder / "tree")
        self.run_tool("start", "--language", "fr")
        self.assertIn("0 people", self.run_tool("check")[1])
        self.assertIn("not published yet", self.run_tool("build", "--single")[1])
        self.assertEqual(self.data("tree.html")["people"], {})
        with self.assertRaises(SystemExit):
            self.run_tool("start")


class Repository(unittest.TestCase):
    def test_all_the_languages_have_the_same_texts(self):
        words = {p.stem: json.loads(p.read_text(encoding="utf-8")) for p in (HOME / "app/words").glob("*.json")}
        self.assertEqual(set(words), set(tool.LANGUAGES))
        for language, texts in words.items():
            self.assertEqual(set(texts), set(words["en"]), language)
            for key, text in texts.items():
                if isinstance(text, str):
                    self.assertEqual(set(re.findall(r"\{\w+\}", text)), set(re.findall(r"\{\w+\}", words["en"][key])), f"{language} {key}")

    def test_the_agents_can_be_loaded_and_are_in_the_instructions(self):
        instructions = (HOME / "AGENTS.md").read_text(encoding="utf-8")
        agents = list((HOME / ".claude/agents").glob("*.md"))
        self.assertTrue(agents)
        for agent in agents:
            head = re.match(r"---\nname: (\S+)\ndescription: .+\n(tools: .+\n)?color: \w+\n---\n", agent.read_text(encoding="utf-8"))
            self.assertTrue(head, agent.name)
            self.assertEqual(head[1], agent.stem)
            self.assertIn(f"`{agent.stem}`", instructions)

    def test_links_between_files_exist(self):
        for page in HOME.rglob("*.md"):
            if {"tree", "out"} & set(page.relative_to(HOME).parts):
                continue
            for link in re.findall(r"\]\((?!https?:)([^)#]+)|<img src=\"([^\"]+)", page.read_text(encoding="utf-8")):
                self.assertTrue((page.parent / (link[0] or link[1])).exists(), f"{page.name}: {link}")


if __name__ == "__main__":
    unittest.main()
