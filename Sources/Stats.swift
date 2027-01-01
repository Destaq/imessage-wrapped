import Foundation

private let talkGap = 12.0 * 3600     // a reply later than this is a new conversation, not a slow reply
private let startGap = 8.0 * 3600     // silence after which the next text "starts" things
private let monthNames = ["January", "February", "March", "April", "May", "June", "July", "August",
                          "September", "October", "November", "December"]

private func median(_ v: [Double]) -> Double? {
    guard !v.isEmpty else { return nil }
    let s = v.sorted()
    return s.count % 2 == 1 ? s[s.count / 2] : (s[s.count / 2 - 1] + s[s.count / 2]) / 2
}

private func dateName(_ day: Int) -> String {
    let c = civil(day)
    return "\(monthNames[c.month - 1]) \(c.day)"
}

private func regex(_ p: String) -> NSRegularExpression {
    try! NSRegularExpression(pattern: p, options: [.caseInsensitive])
}

private extension NSRegularExpression {
    func hits(_ s: String) -> Int { numberOfMatches(in: s, range: NSRange(s.startIndex..., in: s)) }
}

private extension Character {
    var isEmojiGlyph: Bool {
        guard let f = unicodeScalars.first else { return false }
        if f.properties.isEmojiPresentation { return true }
        return f.properties.isEmoji && unicodeScalars.count > 1 && !f.isASCII
            || (f.isASCII && unicodeScalars.contains { $0.value == 0x20E3 })
    }
    /// The same emoji in every skin tone counts as one.
    var plainEmoji: String {
        var out = String.UnicodeScalarView()
        for s in unicodeScalars where !(0x1F3FB...0x1F3FF).contains(s.value) { out.append(s) }
        return String(out)
    }
}

/// Everything a text says that does not depend on when it was sent.
struct Wording {
    var words = 0
    var tokens: [String] = []
    var emoji: [String] = []
    var laughs: [(String, Int)] = []
    var letters = ""             // mine only
    var facts: [String] = []     // mine only
}

private struct Reader {
    let laughs: [(String, NSRegularExpression)] = [
        ("lol", regex(#"\bl+o+l+(ol)*\b"#)), ("lmao", regex(#"\bl+m+f?a+o+\b"#)),
        ("haha", regex(#"\b[ah]*(ha){2,}h?[ah]*\b"#)), ("hehe", regex(#"\b(he){2,}h?\b"#)),
        ("rofl", regex(#"\brofl\b"#)), ("xd", regex(#"\bx+d+\b"#)),
        ("😂", regex("😂")), ("🤣", regex("🤣")), ("💀", regex("💀")), ("😭", regex("😭")),
    ]
    let phrases: [(String, NSRegularExpression)] = [
        ("sorry", regex(#"\b(sorry|sry|apologies|promiň|promin|omlouvám)\b"#)),
        ("love", regex(#"\b(love (you|u|ya)|ily|ilysm|miluju t[eě]|miluji t[eě])\b"#)),
        ("thanks", regex(#"\b(thanks|thank you|thx|ty|tysm|díky|diky|děkuju|dekuju|děkuji)\b"#)),
    ]
    let url = regex(#"(https?://|www\.)\S+"#)

    func read(_ m: Message) -> Wording {
        let text = m.link ? url.stringByReplacingMatches(in: m.text, range: NSRange(m.text.startIndex..., in: m.text), withTemplate: "") : m.text
        var out = Wording()
        text.enumerateSubstrings(in: text.startIndex..., options: .byWords) { w, _, _, _ in
            guard let w else { return }
            out.words += 1
            let k = w.lowercased().replacingOccurrences(of: "’", with: "'")
            if k.count >= 3, k.count <= 18, !k.contains(where: \.isNumber), k.contains(where: \.isLetter) { out.tokens.append(k) }
        }
        for ch in text {
            if m.me, ch.isASCII, ch.isLetter { out.letters += ch.lowercased() }
            if ch.isEmojiGlyph { out.emoji.append(ch.plainEmoji) }
        }
        for (name, r) in laughs { let n = r.hits(text); if n > 0 { out.laughs.append((name, n)) } }
        guard m.me else { return out }
        if text.contains("?") { out.facts.append("questions") }
        let up = text.filter(\.isLetter)
        if up.count >= 5, !up.contains(where: \.isLowercase) { out.facts.append("caps") }
        for (name, r) in phrases where r.hits(text) > 0 { out.facts.append(name) }
        return out
    }
}

extension Library {
    /// The slow part, so it runs on every core and is kept for the next time zone.
    private func readWording(_ list: [Message]) {
        let todo = list.filter { wording[$0.row] == nil && !$0.text.isEmpty }, reader = Reader(), size = 256
        let texts = messages.count
        wording.withUnsafeMutableBufferPointer { out in
            precondition(out.count == texts)
            let out = UnsafeMutableBufferPointer(rebasing: out[...])     // each text writes only its own place
            DispatchQueue.concurrentPerform(iterations: (todo.count + size - 1) / size) { part in
                autoreleasepool { for m in todo[(part * size)..<min(todo.count, (part + 1) * size)] { out[m.row] = reader.read(m) } }
            }
        }
    }

    func stats(year: Int) -> [String: Any] {
        let first = dayNumber(year, 1, 1), length = dayNumber(year + 1, 1, 1) - first
        var clock = LocalClock()
        let today = clock.read(Date().timeIntervalSince1970).day
        var elapsed = max(1, min(length, today - first + 1))

        let robots = messages.filter { $0.year == year && chats[$0.chat].automated }
        let all = messages.filter { $0.year == year && !chats[$0.chat].automated }
        let taps = tapbacks.filter { $0.year == year && !chats[$0.chat].automated }

        readWording(all)

        // One pass over the year.
        var sent = 0, received = 0, sentWords = 0
        var letters: [Character: Int] = [:]
        var days = [Int](repeating: 0, count: length)
        var hours = [Int](repeating: 0, count: 24), theirHours = hours
        var week = [[Int]](repeating: [Int](repeating: 0, count: 24), count: 7)
        var dayPeople: [Int: [Int: Int]] = [:]
        var nightPeople: [Int: Int] = [:], night = 0
        var emoji: [String: Int] = [:], theirEmoji: [String: Int] = [:]
        var emojiMessages = 0, theirEmojiMessages = 0, receivedWords = 0
        var personEmoji: [Int: [String: Int]] = [:]
        var myWords: [String: Int] = [:], wordDays: [String: (days: Int, last: Int)] = [:], theirWords: [String: Int] = [:]
        var laughMine: [String: Int] = [:], laughTheirs: [String: Int] = [:]
        var facts: [String: Int] = [:]
        var longest = (words: 0, chat: -1)
        func fact(_ k: String, _ n: Int = 1) { facts[k, default: 0] += n }

        // Today only counts once it has a message: just after midnight it is not a day off.
        if elapsed > 1, first + elapsed - 1 == today, !all.contains(where: { $0.day == today }) { elapsed -= 1 }
        // Last year up to the same day, and the day this Mac's history begins.
        let lastYear = dayNumber(year - 1, 1, 1), soFar = elapsed >= length ? first : lastYear + elapsed
        let previous = messages.lazy.filter { $0.year == year - 1 && $0.day < soFar && !self.chats[$0.chat].automated }.count
        let begins = messages.lazy.filter { !self.chats[$0.chat].automated }.map(\.day).min() ?? first

        for m in all {
            let d = m.day - first
            days[d] += 1
            if m.me { sent += 1 } else { received += 1 }
            hours[m.hour] += m.me ? 1 : 0
            if !m.me { theirHours[m.hour] += 1 }
            let weekday = ((m.day % 7) + 7 + 3) % 7       // 0 = Monday
            week[weekday][m.hour] += 1
            let chat = chats[m.chat]
            let other = chat.isGroup ? m.sender : chat.person
            if other >= 0 { dayPeople[d, default: [:]][other, default: 0] += 1 }
            if m.hour < 5, m.me {
                night += 1
                if !chat.isGroup { nightPeople[chat.person, default: 0] += 1 }
            }
            if m.me {
                if m.edited { fact("edited") }
                if m.unsent { fact("unsent") }
                if m.voice { fact("voice") }
                fact("photos", m.photos); fact("videos", m.videos)
            }
            guard let w = wording[m.row] else { continue }

            for k in w.tokens {
                if m.me {
                    myWords[k, default: 0] += 1
                    if let seen = wordDays[k] { if seen.last != d { wordDays[k] = (seen.days + 1, d) } } else { wordDays[k] = (1, d) }
                } else { theirWords[k, default: 0] += 1 }
            }
            for e in w.emoji {
                if m.me { emoji[e, default: 0] += 1 } else { theirEmoji[e, default: 0] += 1 }
                if !chat.isGroup { personEmoji[chat.person, default: [:]][e, default: 0] += 1 }
            }
            for (name, n) in w.laughs { if m.me { laughMine[name, default: 0] += n } else { laughTheirs[name, default: 0] += n } }
            if m.me {
                for ch in w.letters { letters[ch, default: 0] += 1 }
                sentWords += w.words
                if !w.emoji.isEmpty { emojiMessages += 1 }
                if w.words > longest.words { longest = (w.words, m.chat) }
                w.facts.forEach { fact($0) }
            } else { receivedWords += w.words; if !w.emoji.isEmpty { theirEmojiMessages += 1 } }
        }

        // Direct conversations: pace, openings, streaks.
        let direct = Dictionary(grouping: all.filter { !chats[$0.chat].isGroup }, by: { chats[$0.chat].person })
        var earlier: [Int: Double] = [:]
        for m in messages where m.year < year && !chats[m.chat].isGroup { earlier[chats[m.chat].person] = m.time }
        var allMine: [Double] = [], allTheirs: [Double] = []
        var iStart = 0, theyStart = 0, doubles = 0, runs = 0, runMessages = 0, theirRuns = 0, theirRunMessages = 0
        var ranked: [(person: Int, total: Int, json: [String: Any])] = []
        var startRows: [[String: Any]] = []

        for (p, list) in direct {
            var mine: [Double] = [], theirs: [Double] = []
            var a = 0, b = 0, s = 0, r = 0
            var months = [[Int]](repeating: [0, 0], count: 12)
            var weeks = [Int](repeating: 0, count: 53)
            var dayMine = Set<Int>(), dayTheirs = Set<Int>()
            var last: Message?
            for m in list {
                if m.me { s += 1; dayMine.insert(m.day) } else { r += 1; dayTheirs.insert(m.day) }
                months[civil(m.day).month - 1][m.me ? 0 : 1] += 1
                weeks[min(52, (m.day - first) / 7)] += 1
                let gap = m.time - (last?.time ?? earlier[p] ?? -1e12)
                if gap >= startGap { if m.me { a += 1 } else { b += 1 } }
                if let l = last {
                    if l.me != m.me, gap <= talkGap { if m.me { mine.append(gap) } else { theirs.append(gap) } }
                    if l.me, m.me, gap >= 3600, gap < startGap * 6 { doubles += 1 }
                }
                let fresh = last?.me != m.me || gap >= startGap       // a text days later is not the same burst
                if m.me { runMessages += 1; if fresh { runs += 1 } } else { theirRunMessages += 1; if fresh { theirRuns += 1 } }
                last = m
            }
            iStart += a; theyStart += b
            allMine += mine; allTheirs += theirs
            let both = dayMine.intersection(dayTheirs).sorted()
            var best = 0, run = 0, prev = Int.min, bestEnd = 0
            for d in both {
                run = d == prev &+ 1 ? run + 1 : 1
                prev = d
                if run > best { best = run; bestEnd = d }
            }
            var j: [String: Any] = [
                "sent": s, "days": dayMine.union(dayTheirs).count, "months": months, "weeks": weeks,
                "streak": best, "streakEnd": best > 0 ? dateName(bestEnd) : "", "iStart": a, "theyStart": b,
            ]
            if mine.count >= 5, let v = median(mine) { j["mine"] = v }
            if theirs.count >= 5, let v = median(theirs) { j["theirs"] = v }
            if let e = personEmoji[p]?.max(by: { ($0.value, $1.key) < ($1.value, $0.key) }), e.value >= 3 { j["emoji"] = e.key }
            if earlier[p] == nil, let f = list.first, f.day > begins + 60 { j["since"] = dateName(f.day) }
            ranked.append((p, s + r, j))
        }
        ranked.sort { ($0.total, $1.person) > ($1.total, $0.person) }

        var used = Set<Int>()
        func ref(_ p: Int) -> Int { used.insert(p); return p }
        let top = ranked.prefix(12).map { row -> [String: Any] in
            var j = row.json; j["id"] = ref(row.person); j["total"] = row.total; return j
        }
        startRows = top.compactMap { j in
            let a = j["iStart"] as! Int, b = j["theyStart"] as! Int
            return a + b >= 6 ? ["id": j["id"]!, "me": a, "them": b] : nil
        }

        // Groups.
        let groups = Dictionary(grouping: all.filter { chats[$0.chat].isGroup }, by: \.chat)
            .sorted { ($0.value.count, $1.key) > ($1.value.count, $0.key) }
        let groupSent = groups.reduce(0) { $0 + $1.value.lazy.filter(\.me).count }
        let groupRows = groups.prefix(6).map { id, list -> [String: Any] in
            var by: [Int: Int] = [:]
            for m in list where !m.me && m.sender >= 0 { by[m.sender, default: 0] += 1 }
            let ordered = by.sorted { ($0.value, $1.key) > ($1.value, $0.key) }
            return ["name": chats[id].name, "total": list.count, "me": list.lazy.filter(\.me).count,
                    "size": chats[id].members.filter { $0 >= 0 }.count + 1,
                    "members": ordered.prefix(9).map { ["id": ref($0.key), "n": $0.value] }]
        }

        // Tapbacks.
        var given = [Int](repeating: 0, count: 6), got = given
        var customGiven: [String: Int] = [:]
        var fans: [Int: Int] = [:], laughedAt: [Int: Int] = [:]
        let index = Dictionary(all.enumerated().map { ($1.guid, $0) }, uniquingKeysWith: { a, _ in a })
        var hits: [Int: [Tapback]] = [:]
        var givenTotal = 0, gotTotal = 0
        for t in taps {
            guard let i = index[t.target] else { continue }
            let m = all[i]
            if t.me, !m.me {
                givenTotal += 1
                if t.kind < 6 { given[t.kind] += 1 } else if let e = t.emoji { customGiven[e, default: 0] += 1 }
                let funny = t.kind == 3
                if funny, m.sender >= 0 { laughedAt[m.sender, default: 0] += 1 }
            } else if !t.me, m.me {
                gotTotal += 1
                if t.kind < 6 { got[t.kind] += 1 }
                if t.sender >= 0 {
                    fans[t.sender, default: 0] += 1
                }
                hits[i, default: []].append(t)
            }
        }
        func leader(_ d: [Int: Int], _ least: Int = 3) -> [String: Any]? {
            guard let m = d.max(by: { ($0.value, $1.key) < ($1.value, $0.key) }), m.value >= least else { return nil }
            return ["id": ref(m.key), "n": m.value]
        }
        var tap: [String: Any] = ["given": given, "got": got, "givenTotal": givenTotal, "gotTotal": gotTotal,
                                  "custom": customGiven.sorted { ($0.value, $1.key) > ($1.value, $0.key) }.prefix(5).map(\.key)]
        tap["fan"] = leader(fans); tap["funniest"] = leader(laughedAt)
        let hit = hits.filter { (2...140).contains(all[$0.key].text.count) && !all[$0.key].link }
            .max { ($0.value.count, all[$0.key].time) < ($1.value.count, all[$1.key].time) }
        if let hit, hit.value.count >= 2 {
            let m = all[hit.key]
            let icons = ["❤️", "👍", "👎", "HA", "‼️", "❓"]
            tap["hit"] = ["text": m.text, "n": hit.value.count, "date": dateName(m.day),
                          "where": chats[m.chat].isGroup ? chats[m.chat].name : people[chats[m.chat].person].first,
                          "group": chats[m.chat].isGroup,
                          "icons": hit.value.sorted { ($0.time, $0.kind) < ($1.time, $1.kind) }.map { $0.kind < 6 ? icons[$0.kind] : ($0.emoji ?? "👍") }]
        }

        // Words you use far more than the people texting you, on enough different days to be a habit.
        // x compares shares: how much of your writing the word is, against how much of theirs.
        let myTotal = Double(max(1, myWords.values.reduce(0, +))), theirTotal = Double(max(1, theirWords.values.reduce(0, +)))
        let names = Set(people.flatMap { $0.name.lowercased().components(separatedBy: " ") })
        let floor = max(4, sent / 2500), habit = max(3, days.filter { $0 > 0 }.count / 40)
        var habits: [(w: String, n: Int, x: Double, score: Double)] = []
        for (w, n) in myWords where n >= floor && wordDays[w]!.days >= habit && !names.contains(w) && !everyday.contains(w) {
            let mine = Double(n) + 0.5, theirs = Double(theirWords[w] ?? 0) + 0.5
            let x = (mine / myTotal) / (theirs / theirTotal), sure = log(x) / (1 / mine + 1 / theirs).squareRoot()
            if x > 1.3, sure > 2 { habits.append((w, n, x, log(min(x, 12)) * log(Double(n)))) }     // a word nobody else uses does not win on that alone
        }
        let signature = habits.sorted { ($0.score, $1.w) > ($1.score, $0.w) }.prefix(8)

        // Calendar highlights.
        let loud = days.indices.max { (days[$0], $1) < (days[$1], $0) } ?? 0
        var busiest: [String: Any] = ["index": loud, "date": dateName(first + loud), "n": days[loud]]
        if let p = leader(dayPeople[loud] ?? [:], 1) { busiest["with"] = p }
        var quietRun = 0, quietBest = 0, quietEnd = 0
        for d in min(elapsed, max(0, begins - first))..<elapsed {
            quietRun = days[d] == 0 ? quietRun + 1 : 0
            if quietRun > quietBest { quietBest = quietRun; quietEnd = d }
        }
        var quiet: [String: Any] = ["days": quietBest]
        if quietBest > 0 { quiet["from"] = dateName(first + quietEnd - quietBest + 1); quiet["to"] = dateName(first + quietEnd) }

        // Robots.
        let codes = regex(#"\b\d{4,8}\b"#), codeWord = regex(#"\b(code|kód|kod|otp|verif\w*|passcode|pin)\b"#)
        facts["robots"] = robots.filter { !$0.me }.count
        facts["codes"] = robots.filter { !$0.me && codes.hits($0.text) > 0 && codeWord.hits($0.text) > 0 }.count
        facts["doubles"] = doubles

        // Your texting type is whatever is most unusual about you. Each habit is measured in steps away from a typical
        // texter, so that no type is easier to get than another. The typical values and step sizes are estimates, set so
        // that simulated students, couples, parents, group chat regulars and light texters all get a good mix.
        let mineMed = median(allMine), theirMed = median(allTheirs)
        let s = Double(max(1, sent)), r = Double(max(1, received))
        let perRun = Double(runMessages) / Double(max(1, runs))
        // Everyone in a group can react to a text of yours, so what you get is counted per person who saw it.
        let audience = all.reduce(0) { $0 + (!$1.me ? 0 : chats[$1.chat].isGroup ? max(1, chats[$1.chat].members.count) : 1) }
        func steps(_ value: Double, typical: Double, step: Double) -> Double { log(max(value, typical / 50) / typical) / step }
        // A student crowd is up at 2 AM, so friends who do something a lot raise the bar, but only within fixed limits:
        // 5% of your texts at night is never a night owl, and 25% always counts, whatever everyone else does.
        func bar(_ typical: Double, _ friends: Double, _ limits: ClosedRange<Double>) -> Double {
            min(limits.upperBound, max(limits.lowerBound, cbrt(typical * friends * friends)))
        }
        func usual(_ typical: Double, _ friends: Double, atMost: Double) -> Double {
            received >= 200 ? bar(typical, friends, typical...atMost) : typical
        }
        // The share of your texts, leaning on the typical one while there are few of them.
        func share(_ count: Int, _ guess: Double) -> Double { (Double(count) + 50 * guess) / (s + 50) }
        func theirShare(_ span: Range<Int>) -> Double { Double(theirHours[span].reduce(0, +)) / r }
        var traits: [(String, Double)] = [
            ("owl", steps(share(night, 0.055), typical: usual(0.055, theirShare(0..<5), atMost: 0.15), step: 0.65)),
            ("lark", steps(share(hours[5..<8].reduce(0, +), 0.03), typical: usual(0.03, theirShare(5..<8), atMost: 0.1), step: 0.7)),
            ("novelist", steps(Double(sentWords) / s, typical: usual(7, Double(receivedWords) / r, atMost: 14), step: 0.3)),
            ("rapid", steps(perRun, typical: usual(1.9, Double(theirRunMessages) / Double(max(1, theirRuns)), atMost: 3), step: 0.23)),
            ("hype", steps(Double(givenTotal) / r, typical: usual(0.08, Double(gotTotal) / Double(max(1, audience)), atMost: 0.25), step: 0.75)),
            ("ringleader", steps(Double(groupSent) / s, typical: 0.3, step: 1)),
            ("poet", steps(share(emojiMessages, 0.08), typical: usual(0.08, Double(theirEmojiMessages) / r, atMost: 0.25), step: 0.8)),
        ]
        if iStart + theyStart >= 10 {
            traits.append(("icebreaker", steps(Double(iStart + 10) / Double(iStart + theyStart + 20), typical: 0.5, step: 0.15)))
        }
        if let t = ranked.first, ranked.count >= 3 {
            traits.append(("loyalist", steps(Double(t.total) / Double(max(1, ranked.reduce(0) { $0 + $1.total })), typical: 0.38, step: 0.62)))
        }
        if let v = mineMed, allMine.count >= 20 {
            let theirs = max(1, theirMed ?? 80)
            traits.append(("sprinter", -steps(v, typical: bar(80, theirs, 30...90), step: 1)))
            traits.append(("ghost", steps(v, typical: bar(80, theirs, 180...1800), step: 1)))
        }
        traits.sort { $0.1 > $1.1 }

        var out: [String: Any] = [
            "year": year, "me": me, "length": length, "elapsed": elapsed, "partial": elapsed < length,
            "startWeekday": ((first % 7) + 7 + 3) % 7,
            "sent": sent, "received": received, "previous": previous,
            "sentWords": sentWords,
            "letters": Dictionary(uniqueKeysWithValues: letters.map { (String($0), $1) }),
            "days": days, "activeDays": days.lazy.filter { $0 > 0 }.count,
            "hours": hours, "week": week, "busiest": busiest, "quiet": quiet, "night": night,
            "peopleCount": direct.count, "groupTotal": groups.reduce(0) { $0 + $1.value.count }, "groupCount": groups.count,
            "top": top, "iStart": iStart, "theyStart": theyStart, "startRows": startRows,
            "groups": groupRows, "groupSent": groupSent, "tap": tap,
            "emoji": Self.rank(emoji, 80), "emojiKinds": emoji.count, "emojiTotal": emoji.values.reduce(0, +), "theirEmoji": Self.rank(theirEmoji, 5),
            "laughMine": Self.rank(laughMine, 10), "laughTheirs": Self.rank(laughTheirs, 10),
            "signature": signature.map { ["w": $0.w, "n": $0.n, "x": min(99, $0.x)] },
            "facts": facts, "longestWords": longest.words,
            "traits": traits.map { ["id": $0.0, "score": $0.1] },
        ]
        if longest.chat >= 0 {
            out["longestTo"] = chats[longest.chat].isGroup ? ["group": chats[longest.chat].name] : ["id": ref(chats[longest.chat].person)]
        }
        if let p = leader(nightPeople) { out["nightPerson"] = p }
        if let v = mineMed { out["replyMine"] = v }
        if let v = theirMed { out["replyTheirs"] = v }
        out["people"] = Dictionary(uniqueKeysWithValues: used.map { i -> (String, Any) in
            let p = people[i]
            var j: [String: Any] = ["name": p.name, "first": p.first]
            if let d = p.photo { j["photo"] = "data:image/\(d.starts(with: [0xFF, 0xD8]) ? "jpeg" : d.starts(with: [0x89, 0x50]) ? "png" : "heic");base64," + d.base64EncodedString() }
            return (String(i), j)
        })
        return out
    }

    private static func rank(_ d: [String: Int], _ n: Int) -> [[String: Any]] {
        d.sorted { ($0.value, $1.key) > ($1.value, $0.key) }.prefix(n).map { ["k": $0.key, "n": $0.value] }
    }
}

/// Words everyone uses all day, so they say nothing about anyone. "Dont" counts as "don't".
private let everyday = Set("""
the and for you are was that this with have not but what your its it's from they will just can all one out get got has had him her she his now when
there then than them been too how who did don't i'm about after again also always another any anything around ask away back bad because before being
best better between big bit both bring buy call came can't cannot come coming could couldn't day days didn't does doesn't doing done down during each
either else end enough even ever every everyone everything far few find first friend getting give goes going gone good great guess happy hasn't
haven't he'd he'll he's hear help here hers hope hour hours how's i'd i'll i've idea into isn't it'd it'll itself job keep kind knew know last late
later least leave left less let let's like little long look looking lot love made make makes making many may maybe mean might mine minute month more
morning most much must myself need needs never new next nice night nothing off often old only open other our over own part people person place please
pretty probably put quite rather read real really right said same saw say saying see seen send sent should shouldn't show since some someone something
soon sorry start started still stuff such sure take talk tell thank thanks that'll that's their there's these they'd they'll they're they've thing
things think third those though thought three through time times today together told tomorrow tonight took try trying two under until upon use used
very wait want wanted wants wasn't way we'd we'll we're we've week weekend well went were weren't what's where where's which while who's why without
won't work working would wouldn't yeah year years yes yesterday yet you'd you'll you're you've yours yourself ale ani asi aby bude budu bych byl byla bylo
být což dnes dobře ještě jak jako jen jestli jsem jsi jsme jsou jste když kde který mám máš mně moc může můžu nebo není nic pak pro proto protože tak
taky tady tam teď tím toho tom tomu vám více však zase zítra
""".split(whereSeparator: \.isWhitespace).flatMap { [String($0), $0.replacingOccurrences(of: "'", with: "")] })
