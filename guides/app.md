# How the page is made

One HTML file with everything inside, no libraries and no connection needed. `tools/tree.py` puts it together from `app/`:

| File | What it has |
|---|---|
| `index.html`, `style.css` | the frame and the look |
| `core.js` | data, words, dates, address |
| `family.js` | who is what to whom, coverage, origins |
| `drawing.js` | the tree as a drawing |
| `export.js` | image and PDF |
| `views.js` | home, tree, fan, timeline, map, records, cards |
| `stars.js` | the constellation on the home page |
| `everyone.js` | the drawing of the whole family on the home page |
| `main.js` | bar, search, navigation |
| `words/*.json` | the texts in each language |
| `world.json` | outline of the countries |

What was decided, and why:

- An empty tree has a page too, with the places that the answers will fill: the person has their link before the first question.
- `app/worker.js` is the door of the website for relatives without Claude (`tree.py web`). It serves nothing without the password, and `tests/door.mjs` checks it.
- There is one page for the whole family, with every record and its images, and without data of the living. Two copies were a source of mistakes.
- It opens at the home page, with a large selector of the person. Everything else follows that person. Two figures come first: the family of that person (with everybody in the tree in small) and their direct ancestors, each one counted once. The family of somebody is their relatives by blood, the partners of these, and those named without a card, not the family where each partner comes from. The constellation and the bubbles of the home page show that same family. There are no buttons that repeat the menu.
- **Origins**: each parent counts for half. Each line counts for the oldest birthplace known in it. It is striped if a link is probable or the place is deduced. It is not DNA.
- **Percentages by generation** count direct ancestors only. The probable ones go apart.
- In the drawing, all the cards are the same size, brothers and sisters too. The tree of each person goes up to the oldest ancestors and down to today, with partners. Three buttons say how much is seen: direct ancestors (the person and 2, 4, 8, 16...), direct descendants with their partners, or the whole tree, with the brothers and sisters of each generation and everybody who comes from them. It opens with the whole tree. With one of the first two on, touching the other gives the whole tree. With descendants, the choice of the father's or mother's side is not there. Long names go on several lines and are never cut. Couples are joined, and brothers and sisters hang from the same bar.
- The tree has three views, on every screen: drawing, by generations and by surname, with the same filters. A wide screen opens with the drawing. By generations, from the grandparents up, there are always two columns: the father's side on the left and the mother's on the right, and in each one the father's line above the mother's. A side where nobody is known stays empty.
- **The controls of the tree** have one look and one height: the person, the view with the button for the image, who is seen and which side. They are joined buttons on a wide screen, and three rows with selectors on a phone. What is chosen stays when the view or the person changes. Centring and seeing it whole are next to the zoom, and highlighting doubts is under the tree. Do not add loose buttons above the tree.
- **The whole family** opens from the home page, which has the same drawing for the chosen person only: a bubble for each family, a dot for each person, a line where a marriage joins two families, and gold where two families that were already joined meet again. A dashed red line goes from a husband or wife up to the ancestor that both had and down to the other, when a couple were relatives, and below it says what they were to each other. There are no names on it: they come out with the mouse or the finger. On the page it stays still; the one with everybody can be moved. Those named in `unlisted_children` are the small grey dots. They count in the total and the search finds them, and on the card they are grey and open nothing.
- **Nobody is left out**: the partners of brothers and sisters of any generation, and the other marriages of an ancestor, are in the three views and in the image. `tests/layout.js` counts them.
- The **map** shows only births and the way from parents to children. Deaths and weddings are on the cards.
- The **fan** reaches the last known ancestor. The first six rings have names and show who is missing. From the seventh on they are thin, without names, and only the known ones are painted: the name appears with the mouse, and a click opens the card.
- The menu goes home, tree, fan, records, timeline and map, the same on the phone. The home page has no list of the latest records.
- In the **timeline**, the years stay on top and no name covers another.
- On the phone, the tree opens by generations, as a list, at the chosen person, and the card rises from the bottom.

For a new language, copy `words/en.json`, translate it and add its code to `LANGUAGES` in `tools/tree.py`. After any change: `python3 -m unittest discover tests`, and look at the example on a wide screen and on a phone.
