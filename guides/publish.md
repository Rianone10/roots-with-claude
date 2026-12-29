# The page as an artifact

The person sees their tree on a private page of their Claude account, always at the same link. **Publishing it is the first thing you do**, before the questions, and you publish it again after each find.

## Publish

1. `python3 tools/tree.py build --single` writes `out/tree.html`. It works with an empty tree too: it shows the places that the answers will fill.
2. Publish **that file, as it is**, with the tool you have for artifacts: `Artifact` in Claude Code and the desktop app, or the one that publishes from files. Title: the one of the tree. Icon: `tree`.
3. Ask for the `downloads` capability in the same step, or right after it. Without it, the buttons "Save image" and "Save PDF" do not work.
4. Write the link in `tree/settings.json`, as `"page"`.

**Never write a page of your own**, not even a provisional one, a summary or a nicer version. The design is already made: home with the selector, tree, fan, timeline, map, constellation, the drawing of the whole family, image and PDF. It all comes out of `build`. If something is missing on the page, it is missing on the cards. The file is long because it carries the outline of the countries and the texts in four languages; what changes from one time to the next is only the data.

## Update

Build and publish again **at the link of `page`**, never as a new artifact: the person has it pinned. If another session published in between, read which version is live and publish over it, as the cards are what counts. In a new session, without the link in sight, it is in `settings.json`.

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

1. `python3 tools/tree.py build` writes the folder `out/page/`: `index.html` and the images, loose, in `img/`. The page asks for each one only when its record is opened, so a phone does not download them all.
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
