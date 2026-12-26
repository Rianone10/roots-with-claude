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
| `main.js` | bar, search, navigation |
| `words/*.json` | the texts in each language |
| `world.json` | outline of the countries |

What was decided, and why:

- It opens at the home page, with a large selector of the person. Everything else follows that person.
- **Origins**: each parent counts for half. Each line counts for the oldest birthplace known in it. It is striped if a link is probable or the place is deduced. It is not DNA.
- **Percentages by generation** count direct ancestors only. The probable ones go apart.
- **Average years lived**: direct ancestors with both years, each one once, without those who died in a disaster. It says who was left out and why, and what the average cannot tell.
- In the drawing, all the cards are the same size, brothers and sisters too. The tree of each person goes up to the oldest ancestors and down to today, with partners. The button for brothers and sisters also shows or hides everybody who comes from them. Long names go on several lines and are never cut. Couples are joined, and brothers and sisters hang from the same bar.
- The **map** shows only births and the way from parents to children. Deaths and weddings are on the cards.
- In the **timeline**, the years stay on top and no name covers another.
- On the phone, the tree is a list by generations, which opens at the chosen person, and the card rises from the bottom.

For a new language, copy `words/en.json`, translate it and add its code to `LANGUAGES` in `tools/tree.py`. After any change: `python3 -m unittest discover tests`, and look at the example on a wide screen and on a phone.
