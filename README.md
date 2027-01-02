# Cedar

75 short Bible stories for new Christians, the whole Bible with highlights, notes and related verses, and a full Traditional Chinese version. Part of the vLin Labs family of apps. Plain HTML, CSS and JavaScript; no build step.

- `js/config.js`: the vLin Labs apps and the support link, the same block as in every app
- `js/stories.js`, `js/stories-zh.js`: story content in English and Traditional Chinese, matched by id
- `js/i18n.js`: interface text. The English wording is the key
- `js/bible.js`: book list, reading references such as "John 3:16", loading and offline downloads
- `js/speech.js`: the words that are read aloud, used by the app and the recording script
- `audio/`, `js/voice.js`: recordings made with Kokoro (af_heart in English, zf_001 in Mandarin) and when each part starts. All the stories and the Gospel of John. Any other chapter, and any text changed since it was recorded, is read by the device's own voice. To record more, see `tools/lines.js` and `tools/record.py`
- `js/verses.js`: key verse text in both versions
- `data/`: Bible text and related verses, one file per book. Rebuild with `tools/build-bible.py`
- `js/firebase-config.js`, `js/auth.js`: Google and email/password sign-in. The site's domain must be listed in Firebase under Authentication > Settings > Authorized domains
- `js/book.js`: merges what a person saved on different devices; newest change wins
- `sw.js`: offline cache

## Accounts and sync

Notes, highlights, bookmarks and progress sync to Firestore at `users/{uid}`, in a field named `cedar`. Altar and Deeper use other fields of the same record, and Cedar writes only its own. The Firestore rules must let a signed-in person read and write their own record:

```
match /users/{uid} {
  allow read, write: if request.auth != null && request.auth.uid == uid;
}
```

**When you change any file,** raise `V` in `sw.js` and every `?v=` in `index.html` and `manifest.webmanifest` to the same new number, or people will keep seeing the old copy. When `data/` changes, also rename `cedar-bible-1` in `sw.js` and `js/bible.js`.

## Sources

- Berean Standard Bible and Chinese Union Version (和合本, 1919): public domain, from github.com/scrollmapper/bible_databases
- Reading voice: [Kokoro](https://github.com/hexgrad/kokoro), Apache 2.0
- Related verses: [OpenBible.info](https://www.openbible.info/labs/cross-references/), CC BY

## Privacy

Personal content is encrypted on the person's device before it is stored (`js/lock.js`, the same file in every vLin Labs app). Signing in opens it, because the key is kept in the account, so never say that vLin Labs can't read it. A few people kept their own recovery code from January 2, 2027; for them that is true until they turn it off.

- Never log a key, a code or anything a person wrote.
- Keep `privacy.html` true: change it, and its date, whenever the app changes what it stores or shares.
