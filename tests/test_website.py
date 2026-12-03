from html.parser import HTMLParser
import json
from pathlib import Path
import unittest


ROOT = Path(__file__).resolve().parents[1]
WEBSITE = ROOT / "website"


class CharacterPage(HTMLParser):
    def __init__(self, path):
        super().__init__()
        self.choices = []
        self.names = []
        self.cards = []
        self.card = None
        self.text = None
        self.text_tag = None
        self.choices_depth = 0
        self.built_in_depth = 0
        self.feed(path.read_text())

    def handle_starttag(self, tag, attributes):
        attrs = dict(attributes)
        if tag == "div":
            if self.choices_depth or attrs.get("id") == "live-chars":
                self.choices_depth += 1
            if self.built_in_depth or "built-in-grid" in attrs.get("class", "").split():
                self.built_in_depth += 1
        if (self.choices_depth and tag == "button" and "data-char" in attrs
                and "hidden" not in attrs and "disabled" not in attrs):
            self.choices.append(attrs["data-char"])
            self.text, self.text_tag = [], tag
        if self.built_in_depth and tag == "article":
            self.card = {"image": None, "preview": None, "name": None}
        elif self.card is not None:
            if tag == "img":
                self.card["image"] = attrs.get("src")
            elif tag == "h3":
                self.text, self.text_tag = [], tag
            elif (tag == "button" and "data-preview" in attrs
                  and "hidden" not in attrs and "disabled" not in attrs):
                self.card["preview"] = attrs["data-preview"]

    def handle_data(self, data):
        if self.text is not None:
            self.text.append(data)

    def handle_endtag(self, tag):
        if self.text is not None and tag == self.text_tag:
            name = "".join(self.text).strip()
            if self.card is None:
                self.names.append(name)
            else:
                self.card["name"] = name
            self.text = None
        if tag == "div":
            if self.choices_depth:
                self.choices_depth -= 1
            if self.built_in_depth:
                self.built_in_depth -= 1
        if tag == "article" and self.card is not None:
            if self.card["preview"]:
                self.cards.append(self.card)
            self.card = None


class WebsiteCharacterTests(unittest.TestCase):
    def setUp(self):
        self.built_in = json.loads((ROOT / "characters/built-in.json").read_text())

    def test_both_live_previews_offer_every_built_in(self):
        for filename in ("index.html", "characters.html"):
            with self.subTest(page=filename):
                page = CharacterPage(WEBSITE / filename)
                self.assertCountEqual(page.choices, self.built_in)

    def test_built_in_cards_have_previews_and_images(self):
        page = CharacterPage(WEBSITE / "characters.html")
        self.assertCountEqual([card["preview"] for card in page.cards], self.built_in)
        for card in page.cards:
            with self.subTest(character=card["preview"]):
                self.assertTrue(card["image"])
                self.assertTrue((WEBSITE / card["image"]).is_file())

    def test_built_ins_are_in_name_order(self):
        characters = CharacterPage(WEBSITE / "characters.html")
        for where, names in (("index.html chips", CharacterPage(WEBSITE / "index.html").names),
                             ("characters.html chips", characters.names),
                             ("characters.html cards", [card["name"] for card in characters.cards])):
            with self.subTest(where=where):
                self.assertEqual(len(names), len(self.built_in))
                self.assertEqual(names, sorted(names, key=str.casefold))


if __name__ == "__main__":
    unittest.main()
