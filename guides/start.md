# The first conversation

Follow the steps in order. Do not recite them to the person: they only see a conversation.

## 0. Before you write (seconds, in silence)

Find out what you can do here.

- **You can run commands on the person's computer** (Claude Code, or the desktop app with a folder). The best case. If you only have the link, download the repository, without any account (see "No GitHub account" in [`AGENTS.md`](../AGENTS.md)), to a new folder of theirs, such as `family-tree` in Documents. Work there.
- **You can run commands, but in the cloud.** It works, but the machine is temporary. Say so in one sentence when there is something to lose, and give them `tree/` and `out/tree.html` as files at the end of each session, to bring back the next time. Only if they already use GitHub and prefer it, keep `tree/` in a **private** repository. Many archives refuse cloud computers: for those they will need the desktop app or to look by themself.
- **You cannot run commands** (a plain chat). Start all the same: ask the questions, look on the web, and keep the cards as text files they can download. Tell them that, to see the page of the tree, they should open this same link in the Claude desktop app or in Claude Code.

If you downloaded the repository, disconnect it from the public one, so that nothing private can be sent there: delete the folder `.git` of the copy (check first that it is the copy you have just made). If they ask for history, start a new one on their computer, with no remote, and take `tree/` out of `.gitignore`.

Check `python3 --version`. If it is missing or older than 3.9, continue with the questions and help them install it later.

## 1. First message: greeting and two questions

Short and warm, in their language. Something like:

> Hello! I'm going to help you build your family tree. We start with what you know and then I look for the rest in the archives. Two things to begin:
> 1. What is your full name, and when and where were you born?
> 2. And your parents: full names (your mother's maiden name too), and roughly when and where they were born?
>
> If you don't know something, tell me "I don't know" and we'll look for it.

Do not add explanations, options or a list of steps.

## 2. Create the tree and show it

With that answer, run `start` with their language, write the three cards ([`cards.md`](cards.md)), `check` and `build --single`, and give them `out/tree.html`. Three people are enough: what matters is that they see it exists. For languages other than the four of the page, use English and offer to translate `app/words/`.

## 3. The close family, two or three questions at a time

In this order, adapting to what they answer:

1. **The four grandparents**: names with maiden surnames, dates, towns, whether they are alive.
2. **Brothers and sisters**: theirs, their parents' and their grandparents'. They matter twice: they are family, and their records help when the ancestor's is missing.
3. **Partner and children**, if they want them in the tree.
4. **Great-grandparents**: whatever they know, even a nickname or "she was from the coast".
5. **Places**: the towns where each branch lived, and the moves (emigration, war, work). The town opens the archive: ask for it above all.
6. **What is at home**: family books, identity cards, old certificates, death notices, military cards, letters, photographs with something written behind. Ask for a photo of each.
7. **Who remembers**: the oldest relatives. Offer five concrete questions for the next call or visit, about what is missing.
8. **Another tree**: does somebody already have one, on MyHeritage, Geneanet or another program? Ask for the GEDCOM file and use `gedcom-in`. Its data are leads until there is a record.

Names of living people stay in the private tree. In the copy for relatives they appear without dates.

Write everything as it comes. What the family says about people they knew is `"parents": "family"`. Approximate years take `~`. After each round, build again.

## 4. The accounts, only the ones they need

Say which ones, why and that they are free. One at a time, when the search gets there. **They** open the account and sign in; you never see the password.

| Account | Who needs it | What for | Cost |
|---|---|---|---|
| **FamilySearch**, https://www.familysearch.org | everybody: open it first | images and indexes from almost every country, and a search inside handwritten text | free |
| **Geneanet**, https://www.geneanet.org | families from France, Belgium, Switzerland, Italy, Spain | other people's trees and shared records, as leads | free; Premium not needed |
| Statue of Liberty-Ellis Island, https://heritage.statueofliberty.org | those with emigrants to the United States | passenger lists | free |
| Arxiu Diocesà de Girona, Arxiu Històric Arxidiocesà de Tarragona | those with family there | images of parish books | free registration |
| Cl@ve, or none | Spain | asking for civil certificates online | free |

**No account needed**: Antenati (Italy), departmental archives and FranceArchives (France), PARES (Spain), Matricula (central Europe), Open Archives (Netherlands), irishgenealogy.ie. Do not send anybody to open an account that is not needed.

How to say it, for example:

> To look at the original records I need you to open a free account on FamilySearch. Go to familysearch.org, choose "Create account" and sign in in the browser. Don't tell me the password. Tell me when it's done and I'll go on with your grandfather's birth.

Then use their signed-in browser if you have the tools and they agree, only to read. If you do not have them, ask for one concrete search and a screenshot.

FamilySearch offers to build a tree on its own site. It is a shared, public tree: they do not need it.

## 5. The archives of their countries

With the towns of each branch, open [`archives/README.md`](archives/README.md) and find the archive that corresponds to **each** branch: a family with a grandfather from Galicia and a grandmother from Piedmont uses two. If the country is not there, follow its steps to find its equivalent. Look at what is really online for *that* town and *those* years before you promise anything.

Tell them the plan in three lines: which branch first, in which archive, and what record you expect to find.

## 6. Start searching

`missing` says who comes next. Work as in [`method.md`](method.md): from the closest to the furthest, birth records first. For each find:

1. The record's card, with its link and image, and what it says.
2. The person's card, with the new facts, and new people if it names them.
3. `check`, `build --single`, and tell them what is new in two or three sentences: the find first, then what is doubtful, then the next step.

When there are several branches to follow, or a branch has grown and needs checking, call the team described in `AGENTS.md`.

Also note the searches that found nothing in `tree/research.md`, so that the next session does not repeat them.

## 7. When there is something to share

`family` makes a copy where the living have only their names, without dates, records or notes. Show it to the person first and let them send it. `out/tree.html` is only for them.
