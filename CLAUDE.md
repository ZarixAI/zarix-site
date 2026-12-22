# Website rules for zarix.ai (read before every change)
1. No prices anywhere on the site.
2. No meeting lengths anywhere on the site (no minutes or hours for calls or assessments). Only exceptions, word for word: "The free strategy call is 30 minutes." and "In 30 minutes, find out what your biggest bottleneck is costing you, and whether AI can fix it."
3. No name or photo of the founder on any page, in schema or in alt text.
4. Name only the locations already on the site (Canada, Toronto, the UAE, Dubai); add no other country or city.
5. Use the existing colours and fonts in styles.css only; add no new colours or fonts.
6. One URL style: clean addresses without .html (https://zarix.ai/contact, never /contact.html) in every internal link, canonical tag, schema url, redirect and sitemap entry. The homepage is always "/" (https://zarix.ai/), never index.html.
7. Every page <title> starts with "Zarix AI".
8. Run `git fetch origin` and pull before every push; another editor pushes to the same branch.
9. Nothing goes live without the owner's explicit OK: show the diff first.
10. Never add internal company documents, approval rules, contact lists, prospect data, skill files or a .claude/ folder to this repo.
