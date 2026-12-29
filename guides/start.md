# The first conversation

Follow the steps in order. Do not recite them to the person: they only see a conversation.

## 0. Before you write (seconds, in silence)

Find out what you can do here.

- **You can run commands on the person's computer** (Claude Code, or the desktop app with a folder). The best case. If you only have the link, download the repository, without any account (see "No GitHub account" in [`AGENTS.md`](../AGENTS.md)), to a new folder of theirs, such as `family-tree` in Documents. Work there.
- **You can run commands, but in the cloud.** It works, but the machine is temporary. Say so in one sentence when there is something to lose, and give them `tree/` and `out/tree.html` as files at the end of each session, to bring back the next time. Only if they already use GitHub and prefer it, keep `tree/` in a **private** repository. Many archives refuse cloud computers: for those they will need the desktop app or to look by themself.
- **You cannot run commands** (a plain chat). Start all the same: ask the questions, look on the web, and keep the cards as text files they can download. Tell them that, to see the page of the tree, they should open this same link in the Claude desktop app or in Claude Code. If you can create files here, try first: [`publish.md`](publish.md).

If you downloaded the repository, disconnect it from the public one, so that nothing private can be sent there: delete the folder `.git` of the copy (check first that it is the copy you have just made). If they ask for history, start a new one on their computer, with no remote, and take `tree/` out of `.gitignore`.

Check `python3 --version`; on Windows try also `python` and `py -3`, and use that name in every command. If there is none, or it is older than 3.9, install it now if you may (`winget install Python.Python.3.12` on Windows, `xcode-select --install` or python.org on a Mac), or run the tool in a cloud session. Until it works there is no page: go on with the questions, and **do not write a page in its place**.

## 1. Set up: their page, before any question

In silence, and at once:

1. `python3 tools/tree.py start --language es` (their language).
2. `python3 tools/tree.py build --single`.
3. `python3 tools/tree.py same out/tree.html` must say "it is the page of this project".
4. Publish that file, from its path and without touching it, as a private artifact, and keep its link: [`publish.md`](publish.md). There is nothing to design: load no design skill, template or artifact type.

Then your first message: the link, how to pin it, and the first round of questions. Nothing else. Something like:

> Hello! I'm going to help you build your family tree. This is your page, only you can see it, and it will fill up as we go: LINK
> To have it always at hand, pin it: open claude.ai/artifacts, find it, open its menu and choose "Pin".
>
> We start with you and your brothers and sisters:
> 1. What is your full name, and when and where were you born?
> 2. Do you have brothers or sisters? Name of each, and when and where they were born.
> 3. Do you have a partner or children that you want in the tree? Same details.
>
> If you don't know something, tell me "I don't know" and we'll look for it.

If it cannot be published, say it in one sentence and go on with the questions.

## 2. The interview, in this order

Five rounds, **one per message, always in this order, without skipping or joining any**. In each one, ask for exactly this:

| Round | Who | What to ask |
|---|---|---|
| **1** | The person, **brothers and sisters**, partner and children | full name, date and place of birth |
| **2** | **Parents**, and their brothers and sisters | full name (the mother's maiden name), date and place of birth, date and place of the wedding, whether they are alive or when and where they died, trade. Of uncles and aunts: name, partner and children |
| **3** | **The four grandparents**, one by one, and their brothers and sisters | the same as the parents, and the town where each one grew up |
| **4** | **The eight great-grandparents**, by couples: "the parents of your grandfather Pietro" | names, even a nickname; town; anything they remember |
| **5** | **Anything else** | see below |

Round 5, the only open one:

- moves: did somebody emigrate, change town, go to war?
- stories, trades, nicknames, or a surname that was written in another way;
- what is at home: family books, old certificates, identity cards, death notices, military cards, letters, photographs with something written behind. Ask for a photo of each;
- who remembers: the oldest relatives. Offer five concrete questions for the next call;
- another tree already made, on MyHeritage, Geneanet or another program: ask for the GEDCOM file and use `gedcom-in`. Its data are leads until there is a record.

How to ask:

- Use the names they have already given you: "and the parents of Lucia?", not "your maternal great-grandparents".
- Number the questions, so that they can answer "2: I don't know".
- If they tell you something of a later round, write it down and do not ask for it again when you get there.
- "I don't know" closes that question: note it in `tree/research.md` as something to look for.
- If an answer is incomplete, ask once for what is missing, and only if it opens an archive: above all **the town** and an approximate year. Then go on.
- If they want to stop the questions and search, do it, and take up the next round later.

**After each round**, before asking the next: write the cards ([`cards.md`](cards.md)), `check`, `build --single`, `same` and publish again at the same link. In the message, one line about what is new on the page, and the next round. From round 1 the tree has people in it: what matters is that they see it grow. For languages other than the four of the page, use English and offer to translate `app/words/`.

What the family says about people they knew is `"parents": "family"`. Approximate years take `~`. Write down the dates of the living too: they stay in the cards and help the search, but the page shows only their name, family and birthplace. Say it once, when they first see it, so that they do not think it was lost.

As soon as a town of a branch is known, you may already call `archive-scout` in the background while the person answers.

## 3. The accounts, only the ones they need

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

## 4. The archives of their countries

With the towns of each branch, open [`archives/README.md`](archives/README.md) and find the archive that corresponds to **each** branch: a family with a grandfather from Galicia and a grandmother from Piedmont uses two. If the country is not there, follow its steps to find its equivalent. Look at what is really online for *that* town and *those* years before you promise anything.

Tell them the plan in three lines: which branch first, in which archive, and what record you expect to find.

## 5. Search and audit, in rounds

`missing` says who comes next. Work as in [`method.md`](method.md): from the closest to the furthest, birth records first. Each round has five steps, and **the audit is one of them, not an extra**:

1. **Research.** With two or more branches open, one `branch-researcher` per branch, launched together, each on a different site. With only one question, do it yourself.
2. **Write** the record's card, with its link and image, and the cards of the people, with the new facts.
3. **Audit.** `check` lists the links that nobody has audited. Call `tree-auditor` with that list, every time there is one, without waiting to be asked. It is another agent, so that whoever found the record does not judge it.
4. **Correct** what it says: lower the level, add the doubt or look for the second record. Then write `"audited"` with the date on the links that it checked.
5. **Publish** again, and tell them in two or three sentences: the find first, then what is doubtful, then the next step.

Do not go up another generation from a link that is waiting for its audit.

Also note the searches that found nothing in `tree/research.md`, so that the next session does not repeat them.

## 6. When there is something to share

There is one tree for everybody: the page they already have, with the records and their images, which is what shows that nothing is invented. Before the first time it is shared:

1. Call `privacy-guard` on the finished page.
2. Show the person what their relatives will see: the living without dates, and which records stay out and why (`build` lists them).
3. They open it themselves, with the Share button of the artifact. Tell them that, depending on their plan, that means anybody with the link.
4. If some relatives do not use Claude, **offer the website with a family password**: [`family-link.md`](family-link.md). It is free and optional.

Each relative can choose their own name at the top and see the tree from there.
