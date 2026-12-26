# Techniques for awkward sites

Most archive sites are free, slow and old. This page is about finding what they publish, within their rules.

## When a site says no

Archives block automated visits to protect small servers. **Respect it**: a 403, a CAPTCHA, a "checking your browser" page or a login is an answer, not an obstacle to defeat. Do not disguise the browser, solve or bypass challenges, rotate addresses, use a VPN, ignore certificate errors or use someone else's session. Instead, in this order:

1. **An official route to the same data**: an API, open data, a bulk download, another institution with the same register (many are both in the archive and on FamilySearch).
2. **The user's own browser**, if your tools can use it and the site's terms allow it: the user signs in themself, and you read at a person's pace, one page at a time. Many sites that refuse cloud computers (Antenati and FamilySearch among them) open normally this way. Claude's desktop app can do it on the user's computer.
3. **Ask the user** to do that one search. Say exactly what to type, which result to look for and what to send back (a screenshot is enough).

A refusal counts for everybody: if several searches run at once, they share the connection, so all of them stop on that site. Open one page at a time even if the site is slow.

Never ask for a password. In the user's account, only read: never attach, edit, merge, message, buy or change settings. Do not download whole registers: open the pages the question needs. Check the site's terms before keeping or republishing images.

## Plain HTTP

- `curl -sL --max-time 60 -c jar -b jar <url>`, one request every second or two, with a pause after an error. Some state servers are very slow; retry a 502 or 504 a couple of times and then leave it for later.
- If a certificate is not valid, open the page in the browser and let the user decide; do not switch the check off.
- Old hosts get renamed: if a documented address fails, search for the institution's current site.

## JavaScript catalogues

Search pages often call a public JSON address that you can see in the network requests. If the site allows it, calling that address is lighter for its server than loading the whole page. Otherwise, use a normal browser (Playwright or the user's) and wait for the page: patience works better than clever selectors.

## Search forms that lie

- Try two different queries. If the results are identical, the parameter is being ignored: look at what the form itself sends.
- When a site has no good search, use a web search restricted to it (`site:example.org "<name>"`).
- Search the surname alone, then with the spouse, then with the mother's surname. Exact forms miss variants.

- With too few results, take words away: a search by name, town and years **without** the spouse often finds more. With too many, add the old name of the town.
- Search for the death of the person whose parents you want: the entry often shows the parents and the age before you open it.

## Register viewers

- **Antenati** (Italy): the viewer can stay blank or slow. Reload it, reset the zoom, and open one or two pages at a time. If it answers that the header is too large, its own cookies have piled up: ask the user to clear the cookies of that site.
- **FamilySearch**: besides the index search, the full-text search reads handwriting: `https://www.familysearch.org/en/search/full-text/results?q.text=%2BNAME%20%2BSURNAME` (`%2B` is a plus sign, which makes the word compulsory). It needs a free account. Search also by spouse and by parents. Always open the image: automatic reading makes mistakes.
- Learn the register's order first (index, first record of each month), then jump instead of turning every page.
- Keep the archive's permanent link, the register, the record number and the image number. With those four, anybody can find it again.

## OCR, PDFs and images

- `pdftotext -layout` and `grep -i`, with expressions that tolerate reading errors (`rodr.gu.z`, optional accents, words split at line ends).
- OCR is a finder, not evidence: open the page, read it and keep a crop together with the whole page.
- Tables are misread easily (a digit in a year, rows shifted). Check against another column or document.
- When the date is known but the search finds nothing, read that issue: obituaries are usually on the last pages.

## Pages that no longer exist

`https://web.archive.org/web/<year>/<url>` goes to the nearest copy kept by the Internet Archive.
