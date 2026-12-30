# Cedar

75 short Bible stories for new Christians: a 15-story "Start Here" path, full key verses (BSB and KJV, both public domain), and private notes. Plain HTML, CSS and JavaScript; no build step.

- `js/stories.js`: story content, in Bible order
- `js/verses.js`: verse text, from github.com/scrollmapper/bible_databases
- `sw.js`: offline cache; bump the version there and the `?v=` in `index.html` when files change
- `js/firebase-config.js`: Firebase web config; sign-in stays hidden until it is filled in
- `js/auth.js`: Google and email/password sign-in. The site's domain must be listed in Firebase under Authentication > Settings > Authorized domains
