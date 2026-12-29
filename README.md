# iMessage Wrapped

A Mac app that turns a year of Messages into a story you click through: totals, a map of every day, an hour-by-hour heatmap, your people, who texts first, reply times, group chats, reactions, emoji, laughs, your words and your texting type. The last slide is a card you can save or share.

## Run it

```bash
./build.sh
open "iMessage Wrapped.app"
```

The first time, macOS wants you to allow it: open System Settings > Privacy & Security > Full Disk Access, drag the app from Finder onto that list (or click + and pick it), and turn its switch on. The app shows the same steps and opens both windows for you. If you want it in Applications, move it there first. To see it without your own texts, choose "Try it with made-up texts".

Needs macOS 13 or later and Xcode's command line tools. `build.sh` signs with a Developer ID if there is one, so the permission survives a rebuild. The app is not notarized, so another Mac will warn before opening it.

Keys: arrows or click to move, `H` hides names.

## Privacy

- It opens `~/Library/Messages/chat.db` and your Contacts database read-only. If Messages has the file busy, it reads a private temporary copy and deletes it.
- Nothing is sent anywhere. The page inside the app may only load its own files.
- It writes one file, `~/Library/Logs/iMessage Wrapped/diagnostics.json`: counts of what it could and couldn't read, without names or text. Saved images go only where you choose. Sharing one leaves a copy in the Mac's temporary folder, which macOS clears by itself.

## What counts

- A text belongs to the year on your Mac's clock when it was sent.
- Reactions, group renames and people joining or leaving are not texts. If someone changes a reaction, the last one counts.
- One person with a number and an email is one person. Two people with the same first name stay apart.
- Short codes, businesses and strangers you never answered are left out of the totals and shown as "robots".
- "Texting first" means after eight quiet hours.
- Only texts on this Mac are counted. If a year looks thin, turn on Messages in iCloud and let it finish.

## Code

| Path | What it does |
| --- | --- |
| `Sources/DB.swift`, `Contacts.swift`, `Library.swift` | Read the databases, including text stored only in `attributedBody` |
| `Sources/Stats.swift` | Everything shown, as one JSON object per year |
| `Sources/App.swift` | Window, permission, saving and sharing |
| `web/` | The story. Open `web/index.html` in a browser to see it with made-up data |
| `tools/` | Makes the icon, and the accented letters added to the display font |

Print the numbers without the window: `"iMessage Wrapped.app/Contents/MacOS/iMessage Wrapped" --json 2026` (the terminal then needs Full Disk Access).

## Tests

All test data is invented by `tests/make_fixture.py`.

```bash
APP="iMessage Wrapped.app/Contents/MacOS/iMessage Wrapped"
python3 tests/make_fixture.py /tmp/fx
"$APP" --db /tmp/fx/chat.db --contacts /tmp/fx/AddressBook --name Simon --json 2026 > /tmp/fx/stats.json
python3 tests/check.py /tmp/fx/stats.json /tmp/fx/truth.json   # numbers against the known answer
node tests/edge.cjs                                            # every slide with awkward data and window sizes
node tests/flow.cjs /tmp/fx                                    # clicking and typing through the story
"$APP" --db /tmp/fx/chat.db --contacts /tmp/fx/AddressBook --selftest /tmp/fx   # the real app draws every slide, unseen
```

The two `node` tests need `playwright-core` and its WebKit. Set `PLAYWRIGHT` and `WEBKIT` if they are not where Node looks.

The display font is Bagel Fat One (SIL Open Font License, see `web/fonts/OFL.txt`).
