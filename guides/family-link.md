# A website for relatives without Claude

The page is an artifact: opening it to others is easy, but some relatives have no Claude account or do not manage with it. For them there is a second way: **the same page on a free website, with a family password**. They open a link on any phone, type the password once and that device remembers it.

It is an option, not a step of the tree. **Offer it** when the person first wants to share, or when a relative cannot open the page, in two sentences:

> If some of your relatives do not use Claude, I can prepare the same page as a free website with a password for the family. You need a free Cloudflare account, and I will guide you.

Say also what it means: the page and the images of the records will be on Cloudflare's servers, behind the password, and anybody who has the password can pass it on.

## 1. Prepare it

1. Call `privacy-guard`, as before any sharing.
2. `python3 tools/tree.py web` writes `out/web.zip` and says the password. It is the page for everybody, without the dates of the living, and never the private one.
3. Give the person the file `out/web.zip` and the password. The password is only for them and the family: do not write it on the page, on a card or in a repository. The zip is not to be passed on either: it is only for uploading.

## 2. They upload it

The person creates the account and uploads the file themselves. **Do not ask for their Cloudflare password, nor for a key.** Guide them one step at a time, in their language:

1. Open https://dash.cloudflare.com and create a free account, or sign in. It needs no card and no domain.
2. Go to **Workers & Pages** and choose to create an application. If the screen only talks of Workers, look for the link **Continue to Pages** (it is small, usually at the bottom). There, choose to drag and drop files.
3. Give the project a name: the address will be `NAME.pages.dev`. Suggest one without surnames or towns, such as `our-family-story`.
4. Drag `web.zip` as it is, without opening it, and press **Deploy site**.
5. Open the address. **It has to ask for the password.** If the tree comes out without asking, they must delete the project at once and tell you: the zip was opened or changed on the way.

The names of the buttons change from time to time: if they do not find one, ask what they see. Cloudflare's own page: https://developers.cloudflare.com/pages/get-started/direct-upload/

When they give you the address, check that without the password it answers with the door (status 401), at `/` and at `/index.html`. Write it in `tree/research.md`, so that the next session knows that this website exists.

## 3. They send it

The person sends the link, and the password in another message. Prepare a short text for them if they want; sending it is theirs.

## Update

The website does not change by itself. After several finds, offer to renew it: `python3 tools/tree.py web` again, and the person uploads the new zip in the same project, with **Create a new deployment**, in production. The address and the password stay the same, and nobody has to type it again.

To change the password, `python3 tools/tree.py web --new-password`, and upload. Each earlier upload keeps an address of its own, with the old password: the person has to delete them in the list of deployments of the project.

To take the website down, the person deletes the project in its settings.

## Limits

- Up to 1,000 files, of 25 MiB each. `web` says so if the tree goes over.
- The password keeps out search engines and strangers. It is one for everybody: it does not say who came in.
