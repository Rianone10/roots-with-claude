"""python3 -m unittest discover tests"""
import datetime
import json
import re
import shutil
import sys
import tempfile
import unittest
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
    def test_private(self):
        self.run_tool("build")
        self.assertTrue((self.folder / "out/private/files/birth-pietro-ferrando.jpg").is_file())
        self.assertEqual(self.data("private/index.html")["mode"], "private")

    def test_single_file_needs_nothing_else(self):
        self.run_tool("build", "--single")
        self.assertTrue(self.data("tree.html")["files"]["birth-pietro-ferrando.jpg"].startswith("data:image/jpeg"))

    def test_text_cannot_break_the_page(self):
        self.change("people/clara-montero", notes="</script><script>alert(1)</script>")
        self.run_tool("build", "--single")
        self.assertNotIn("<script>alert", (self.folder / "out/tree.html").read_text(encoding="utf-8"))
        self.assertIn("</script>", self.data("tree.html")["people"]["clara-montero"]["notes"])


class Family(Case):
    def test_the_living_have_only_a_name(self):
        self.change("people/clara-montero", work="Pilot", notes="Secret", life=[{"text": "Lives by the sea"}])
        self.change("people/julian-montero", life=[{"text": "Taught Clara Montero Lefèvre to swim"}, {"text": "Played the clarinet"}])
        self.run_tool("family")
        data, html = self.data("family.html"), (self.folder / "out/family.html").read_text(encoding="utf-8")
        clara = data["people"]["clara-montero"]
        self.assertLessEqual(set(clara), {"name", "surname", "sex", "father", "mother", "parents", "living"})
        for secret in ("1992-04-11", "1989-06-17", "Pilot", "Secret", "Lives by the sea", "to swim"):
            self.assertFalse(secret in html, secret)
        self.assertEqual(data["people"]["julian-montero"]["life"], [{"text": "Played the clarinet"}])
        self.assertEqual(data["sources"], {})

    def test_places_only_if_asked(self):
        self.run_tool("family", "--living-places")
        self.assertEqual(self.data("family.html")["people"]["clara-montero"]["birth"], {"place": "Valencia, Valencia, Spain"})

    def test_when_in_doubt_somebody_is_alive(self):
        card = {"name": "Ana", "surname": "Gil", "birth": {"date": str(datetime.date.today().year - 90)}}
        (self.folder / "tree/people/ana-gil.json").write_text(json.dumps(card), encoding="utf-8")
        self.run_tool("family")
        self.assertTrue(self.data("family.html")["people"]["ana-gil"]["living"])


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
