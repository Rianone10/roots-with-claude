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

`{"language": "es", "title": "La familia López", "main": "maria-lopez"}`. Languages: `es`, `en`, `fr`, `it`. Optional `events`: `[{"from": 1936, "to": 1939, "name": "Guerra civil"}]` replaces the history in the timeline with one that fits the family.

Optional `disasters`: `[{"from": "1885-04", "to": "1885-12", "name": "Cólera de 1885"}]`. The home page gives the average years lived by the ancestors, and leaves out those who died in those months. The flu of 1918 is always there. Add the epidemics, famines and earthquakes of **the places where this family lived**, checking the months first, and only where an ancestor's death falls in them. The page says that only the date coincides.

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
  "notes": "Private notes for the research."
}
```

- Only a name or a surname is compulsory. **Leave out what is not known.** No "unknown", no guesses.
- **Dates**: `1890`, `1890-05`, `1890-05-31`. Before them, `~` around, `<` before, `>` after.
- **Places**: always the same text for the same place, with town, province or region, and country of today.
- `surname`: the one of birth, never the married one. `sex`: `F`, `M` or `X`.
- `living`: `true` for the living. Without a death, anybody born less than 100 years ago, or whose age is not known, is treated as living in the family copy. Put `"living": false` for those known to be dead without a date.
- `"disaster"` inside `death`, with its name (`"First World War"`), only if a record or the family says that this was the cause. It is left out of the average even without the month.
- `parents` says how the link is known: `proven` (a record read says it), `family` (relatives say it about people they knew), `probable` (it fits, but nothing says it).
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
- `archive` must let anybody find it again. Check the site's terms before keeping an image.

## A place

```json
{"Cuneo, Cuneo, Italy": {"lat": 44.39, "lon": 7.548, "region": "Cuneo", "name": "Cuneo"}}
```

`region` is the province, department or state **of today**. The percentages of where somebody comes from are made with it, so every place needs one. Use approximate coordinates of the town, never the address of a living person.
