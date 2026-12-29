<p align="center">
  <a href="https://messages.simonilincev.com"><img src="site/media/icon-180.png" width="96" alt="iMessage Wrapped's website"></a>
</p>

<h1 align="center">iMessage Wrapped</h1>

<p align="center"><strong>Your year in texts.</strong></p>

<p align="center">
  <a href="https://github.com/Destaq/imessage-wrapped/releases/latest/download/iMessage-Wrapped.dmg"><b>Download for Mac</b></a> ·
  <a href="https://messages.simonilincev.com">Website</a>
</p>

<p align="center"><sub>Free and open source, for macOS 13 or later</sub></p>

<img src="site/img/hello.webp" alt="A chat: hey Simon, remember 2026? your phone does. The reply says show me.">

| | |
| --- | --- |
| <img src="site/img/days.webp" alt="A dot for every day of the year, darker for more texts"> | <img src="site/img/dial.webp" alt="A clock showing which hours you text"> |
| <img src="site/img/people.webp" alt="The five people you text most"> | <img src="site/img/heat.webp" alt="A heatmap of every hour of the week"> |
| <img src="site/img/emoji.webp" alt="A pile of the emoji you sent"> | <img src="site/img/type.webp" alt="Your texting type: the Night Owl"> |

The people and texts in these pictures are made up.

## Your texts stay on your Mac

macOS blocks the app from the internet. Check the copy you downloaded:

```bash
codesign -d --entitlements - "/Applications/iMessage Wrapped.app"
```

That prints everything the app may do, and macOS enforces the list. Going online would need `com.apple.security.network.client`, which isn't there. The same list is in [`app.entitlements`](app.entitlements).

- Of your own files, the app can open Messages and Contacts, and it can't change either.
- It needs Full Disk Access because macOS has no smaller permission for Messages. You can switch it off when you're done.
- If Messages is busy, the app reads a temporary copy and deletes it. Otherwise it only saves the pictures you ask it to. A picture you share also sits in the app's temporary folder until macOS clears it.
- A story link holds your first name, your numbers, your top emoji and signature words, and your friends' first names and small photos. Press Hide names and photos first and those stay out, signature words too. Messages and group names are never in it. All of it comes after the `#`, a part browsers don't send to the website. Anyone who has the link can read what's in it.

## Build it yourself

You need Xcode's command line tools and [Node](https://nodejs.org), which compiles the TypeScript.

```bash
./build.sh
```

The app appears next to the script. Move it to Applications before you open it, so that the permission sticks.

## How it counts

- Reactions, renamed groups and people joining or leaving are not texts.
- Someone's number and email count as one person.
- Short codes, businesses and strangers you never answered are left out, and turn up as "robots".
- Texting first means after eight quiet hours.
- Hours and days follow your Mac's clock. If you texted from somewhere else, pick that time zone in Settings (⌘,).
- Your texting type is the habit furthest from a typical texter's. What's typical is my estimate, in [`Stats.swift`](Sources/Stats.swift).
- Only texts on your Mac count. If a year looks thin, turn on Messages in iCloud and let it catch up.

## Code

| Path | What it does |
| --- | --- |
| `Sources/DB.swift`, `Contacts.swift`, `Library.swift` | Read the databases, including text stored only in `attributedBody` |
| `Sources/Stats.swift` | Works out everything shown, as one JSON object per year |
| `Sources/App.swift`, `Settings.swift` | The window, the permission, saving, sharing and the time zone |
| `web/` | The slides, in TypeScript, the story links in `link.ts` and the tiny photos inside them in `photos.ts`. Run `npx tsc`, then open `web/index.html` in a browser to see them |
| `site/` | The website |
| `tests/` | Invented messages, and the checks that run on them |

The slides run in WebKit's older `WebView`, because the newer `WKWebView` won't start in an app that has no network permission.

## Tests

```bash
tests/run.sh
```

It makes a year of invented messages, then checks the numbers against known answers, every slide with awkward data and window sizes, clicking, saving and sharing, damaged story links, and how the app itself draws. The page tests need `playwright-core` and its WebKit. Set `PLAYWRIGHT` and `WEBKIT` if Node can't find them.

## License

[MIT](LICENSE). The display font is Bagel Fat One, under the [SIL Open Font License](web/fonts/OFL.txt). iMessage is Apple's trademark, and Apple has nothing to do with this app.
