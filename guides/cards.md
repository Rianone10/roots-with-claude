# How to write the cards

Everything is in `tree/`, in JSON. `check` finds the mistakes. The folder `example/` is a complete invented family to look at.

```
tree/
  settings.json     language, title, main person
  places.json       where each place is
  people/ID.json    one per person
  sources/ID.json   one per record
  files/            images of records and photographs
  research.md       what has been searched and what is left
```

An ID has only `a-z`, `0-9` and hyphens: `maria-lopez`, or `maria-lopez-1870` if there are two.

## settings.json

`{"language": "es", "title": "La familia López", "main": "maria-lopez"}`. Languages: `es`, `en`, `fr`, `it`. `page`: the link where the tree is published ([`publish.md`](publish.md)). Optional `events`: `[{"from": 1936, "to": 1939, "name": "Guerra civil"}]` replaces the history in the timeline with one that fits the family. Optional `spellings`: `[["Ferrando", "Ferrandi"]]`, when the records write one surname in several ways. Each card keeps the most usual form, the others appear on it as "Also written", and the search finds the person by any of them.

## A person

```json
{
  "name": "Lucia",
  "surname": "Ferrando",
  "nickname": "Cia",
  "sex": "F",
  "birth": {"date": "1934-12-13", "place": "Cuneo, Cuneo, Italy"},
  "death": {"date": "2019-06-01", "place": "Lyon, Rhône, France"},
  "father": "pietro-ferrando",
  "mother": "teresa-giraudo",
  "parents": "proven",
  "partners": [{"id": "etienne-lefevre", "date": "1960-04-23", "place": "Lyon, Rhône, France"}],
  "work": "Teacher",
  "doubts": {"place": "Her marriage says Cuneo; her identity card, Saluzzo."},
  "life": [{"text": "Crossed the Alps in 1948.", "sources": ["interview-pilar"]}],
  "sources": ["marriage-lefevre-ferrando"],
  "notes": "Notes for the research, which are not on the page."
}
```

- Only a name or a surname is compulsory. **Leave out what is not known.** No "unknown", no guesses.
- **Dates**: `1890`, `1890-05`, `1890-05-31`. Before them, `~` around, `<` before, `>` after.
- **Places**: always the same text for the same place, with town, province or region, and country of today.
- `surname`: the one of birth, never the married one. `sex`: `F`, `M` or `X`.
- `living`: `true` for the living. Without a death, anybody born less than 100 years ago, or whose age is not known, is treated as living, and the page shows only their name, family and birthplace. Put `"living": false` for those known to be dead without a date.
- `parents` says how the link is known: `proven` (a record read says it), `family` (relatives say it about people they knew), `probable` (it fits, but nothing says it).
- `audited`: the date when `tree-auditor` checked the link with the parents. Only after its report, never by whoever found the record. If the parents or their records change, delete it. `check` lists the links that lack it.
- `unlisted_partner`: the name of a partner without a card of their own, such as `"Inés Roca"`. In grey under Partners, and counted like the ones below. If they get a card, take this away.
- `unlisted_children`: descendants without a card of their own, such as the cousins' families. They are in grey on this card, they do not open, and they count in the total, in the search and in the drawing of the whole family. Each one is a name, or `{"name": "Anna Rossi", "partner": "Luca Neri", "children": ["Sara"]}`, with as many generations as needed. No dates or anything else: they may be alive. Write them on one parent only. If the two families of a couple name them, write the couple on both cards, each with `"partnerFrom"` and the id of the other card: that is how the drawing knows that two branches meet.
- `partners` is written on one of the two cards. Brothers, sisters and children are worked out from `father` and `mother`.
- `doubts`, each with its reason: `link` (the parents), `name`, `surname`, `date`, `place`, `record`. A `probable` link carries its tag by itself. An approximate year is not a doubt.
- `life`: one fact each, with its record: trades, addresses, journeys, war, stories. It is what relatives read most. Fill it in with each find.
- `photo`: the name of a file in `files/`.

## A record

```json
{
  "title": "Birth of Pietro Ferrando",
  "kind": "birth",
  "date": "1904-06-30",
  "place": "Saluzzo, Cuneo, Italy",
  "archive": "Archive, register, year, number, image",
  "link": "https://...",
  "files": ["birth-pietro-ferrando.jpg"],
  "text": "What it says, transcribed or translated.",
  "reading": "sure",
  "note": ""
}
```

- `kind`: `birth`, `baptism`, `marriage`, `death`, `census`, `military`, `travel`, `press`, `photo`, `interview`, `other`. What a relative tells is a record too: `interview`, with who and when.
- `reading`: `sure`; `doubtful`, if a word is hard to read; `index`, if only an index was seen and not the record.
- **Link a record to everybody it names**, the living too: that is what decides whether it goes on the page. With somebody alive, it stays out whole. `"private": true` keeps out any other. Conversations stay out unless they have `"private": false`.
- `archive` must let anybody find it again. Check the site's terms before keeping an image.

## A place

```json
{"Cuneo, Cuneo, Italy": {"lat": 44.39, "lon": 7.548, "region": "Cuneo", "name": "Cuneo"}}
```

`region` is the province, department or state **of today**. The percentages of where somebody comes from are made with it, so every place needs one. Use approximate coordinates of the town, never the address of a living person.
