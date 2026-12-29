# The page as an artifact

The person sees their tree on a private page of their Claude account, always at the same link. **Publishing it is the first thing you do**, before the questions, and you publish it again after each find.

## Publish

1. `python3 tools/tree.py build --single` writes `out/tree.html`. It works with an empty tree too: it shows the places that the answers will fill.
2. `python3 tools/tree.py same out/tree.html` must answer "it is the page of this project".
3. Publish **that file, as it is, from its path**. Title: the one of the tree. Icon: `tree`. Which tool:

   | You have | Do this |
   |---|---|
   | `Artifact` (Claude Code, the desktop app) | give it the path of `out/tree.html` |
   | `publish_files`, or another that takes files | `out/tree.html`, served as `index.html` |
   | a chat that runs code and hands over files | copy `out/tree.html` with a command to the folder of the files for the person, and hand it over |
   | only one that wants the text of the page (`publish_version`, or an artifact written in the chat) | **do not use it**: the page is too long to write and would come out different. See "If it cannot be published" |

   Some of these tools ask you to read a design guide, or to choose a type or a template first. That is for new pages. This one is finished.
4. Ask for the `downloads` capability in the same step, or right after it. Without it, the buttons "Save image" and "Save PDF" do not work.
5. Write the link in `tree/settings.json`, as `"page"`.

6. Look at it, if you can open it, next to `docs/screenshots/en-home.webp` (or `es`, `fr`, `it`).

**Never write a page of your own**, not even a provisional one, a summary or a nicer version. All of it comes out of `build`. What changes from one family to another is only the data.

## How to know that it is the right one

- Cream background and a light bar at the top: the name of the family next to a small ring of colours, and in this order home, tree, fan, everybody, timeline, map and records; then "Seen by" and the person, the search and the language. The page that is open has a black pill. On a phone they are at the bottom, with everybody and the map under "More".
- Home, on the left: a selector with the name of a person, a large title, a sentence with how many people and generations there are, a box with where the person comes from, and up to six figures. On the right, the constellation, on a light background, with a colour for each surname. Below, the list of surnames and the drawing with bubbles.
- The tree has three views (by generations, by surname, tree) and a brown button for the image. By surname, there is a button for each surname of the great-grandparents, and below one couple in each generation, joined by a line that goes down to the chosen person: the one of that line in a solid colour, and the partner in white.

If anything of this is missing, or there are things that are not here, it is not this page: the copy is old, or somebody wrote another one. Update, build, and publish at the same link.

## Update

Build and publish again **at the link of `page`**, never as a new artifact: the person has it pinned. If another session published in between, read which version is live and publish over it, as the cards are what counts. In a new session, without the link in sight, it is in `settings.json`.

In every new session run `python3 tools/tree.py update` first: the page gets better, and a copy downloaded days ago makes the page of that day. It replaces `app/`, `tools/` and the guides, never `tree/` or `out/`.

### An old copy

If the copy does not know `update`, or the page was written by hand: download the project again to a new folder, move the folder `tree/` of the old one into it, and go on from there with `check`, `build --single`, `same` and publish **at the same link**. If there are no cards in `tree/`, because the data were only on a page or in the conversation, write them first ([`cards.md`](cards.md)). Do not delete the old folder until the person has seen the new page.

## Tell them how to pin it

If you have a tool to pin artifacts, offer to do it and do it when they say yes. If not, explain it in two lines, in their language:

> This is your page, only you can see it: LINK
> To have it always at hand: open claude.ai/artifacts, find it, open its menu (the three dots, or the right button) and choose "Pin". On the phone it is in the Claude app, under Artifacts; you can also open the link in the browser and add it to the home screen.

The names of the menus change from time to time. If they do not find it, ask what they see and guide them.

## If it cannot be published

Artifacts need a paid plan in Claude Code, the person signed in with their Claude account (not an API key) and, in a company, the administrator's permission. If the tool is missing or refuses:

- say it in one sentence, with the reason, and carry on: it does not stop the tree;
- give them `out/tree.html` as a file, which opens with a double click, and again after each find;
- try once more in the next session.

In a plain chat, turn on file creation in Settings, Capabilities: then you can run the tool there and publish. If it still cannot download this repository, ask them to open the link in the Claude desktop app or in Claude Code, and meanwhile do the interview. Do not make up a page to fill the gap.

## When there are many images

`build --single` puts the images inside the file, and says so when it is too large. Then:

1. `python3 tools/tree.py build` writes the folder `out/page/`: `index.html` and the images, loose, in `img/`. The page asks for each one only when its record is opened, so a phone does not download them all. In `img/t/` there are small copies for the list of records, if the computer can make them (with Pillow, or on a Mac): publish them too.
2. Publish the folder with the tool that publishes from files, keeping the paths (`img/...`), at the same link. The limit is 256 files and 64 MiB per call: when updating, send first the new images and at the end `index.html`, so that the page never points to one that is not there yet. The ones already there are kept. A new artifact needs `index.html` in the first call.
3. If your tool only publishes one file, make the largest images smaller, still readable, and go on with `--single`.

If a record leaves the page, take its images away from the artifact too: the ones already there are kept until somebody removes them.

## One page for everybody

There is no private copy and family copy: it is the same page, at the same link, from the first day. `build` makes it fit to be shared:

- **Records**: all of them, with what they say, the archive and the images. They are the proof.
- **The living**: name, family and birthplace. No dates, weddings, trade, stories, photograph or records. With `"livingPlaces": false` in `settings.json`, no place either.
- **Out, whole**: any record linked to somebody alive, or that names them, and conversations. `build` says which and why.
- **Never**: research notes and pending tasks.

At the end it looks at the result again, and it does not write the page if something of a living person is left.

What it cannot see is inside the images: a certificate of somebody dead may name a son who is alive. Link that record to him, or put `"private": true` on it.

The page is born private. The person opens it to others, with the Share button, when they want: see the last step of [`start.md`](start.md). For relatives without Claude there is also a website with a password: [`family-link.md`](family-link.md). If they want to see the dates of the living and the notes, `build --single --private` makes `out/private.html`, a file only for them that is not published.
