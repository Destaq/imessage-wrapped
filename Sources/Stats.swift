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

extension Library {
    func stats(year: Int) -> [String: Any] {
        let first = dayNumber(year, 1, 1), length = dayNumber(year + 1, 1, 1) - first
        var clock = LocalClock()
        let today = clock.read(Date().timeIntervalSince1970).day
        let elapsed = max(1, min(length, today - first + 1))

        let robots = messages.filter { $0.year == year && chats[$0.chat].automated }
        let all = messages.filter { $0.year == year && !chats[$0.chat].automated }
        let taps = tapbacks.filter { $0.year == year && !chats[$0.chat].automated }
        let previous = messages.lazy.filter { $0.year == year - 1 && !self.chats[$0.chat].automated }.count

        // One pass over the year.
        var sent = 0, received = 0, sentWords = 0, receivedWords = 0, sentChars = 0
        var service = [[0, 0], [0, 0], [0, 0]]
        var letters: [Character: Int] = [:]
        var days = [Int](repeating: 0, count: length), mineByDay = days
        var hours = [Int](repeating: 0, count: 24), weekdays = [Int](repeating: 0, count: 7)
        var week = [[Int]](repeating: [Int](repeating: 0, count: 24), count: 7)
        var dayPeople: [Int: [Int: Int]] = [:]
        var nightPeople: [Int: Int] = [:], night = 0
        var emoji: [String: Int] = [:], theirEmoji: [String: Int] = [:]
        var emojiMessages = 0
        var personEmoji: [Int: [String: Int]] = [:]
        var myWords: [String: Int] = [:], theirWords: [String: Int] = [:]
        var laughMine: [String: Int] = [:], laughTheirs: [String: Int] = [:]
        var effects: [String: Int] = [:]
        var facts: [String: Int] = [:]
        var longest = (words: 0, chat: -1)
        func fact(_ k: String, _ n: Int = 1) { facts[k, default: 0] += n }

        let laughs: [(String, NSRegularExpression)] = [
            ("lol", regex(#"\bl+o+l+(ol)*\b"#)), ("lmao", regex(#"\bl+m+f?a+o+\b"#)),
            ("haha", regex(#"\b[ah]*(ha){2,}h?[ah]*\b"#)), ("hehe", regex(#"\b(he){2,}h?\b"#)),
            ("rofl", regex(#"\brofl\b"#)), ("xd", regex(#"\bx+d+\b"#)),
            ("😂", regex("😂")), ("🤣", regex("🤣")), ("💀", regex("💀")), ("😭", regex("😭")),
        ]
        let sorry = regex(#"\b(sorry|sry|apologies|promiň|promin|omlouvám)\b"#)
        let love = regex(#"\b(love (you|u|ya)|ily|ilysm|miluju t[eě]|miluji t[eě])\b"#)
        let thanks = regex(#"\b(thanks|thank you|thx|ty|tysm|díky|diky|děkuju|dekuju|děkuji)\b"#)
        let url = regex(#"(https?://|www\.)\S+"#)

        for m in all {
            let d = m.day - first
            days[d] += 1
            if m.me { sent += 1; mineByDay[d] += 1; service[m.service][0] += 1 } else { received += 1; service[m.service][1] += 1 }
            hours[m.hour] += m.me ? 1 : 0
            let weekday = ((m.day % 7) + 7 + 3) % 7       // 0 = Monday
            week[weekday][m.hour] += 1
            if m.me { weekdays[weekday] += 1 }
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
                if m.link { fact("links") }
                fact("photos", m.photos); fact("videos", m.videos)
                if let e = m.effect { effects[e.components(separatedBy: ".").last ?? e, default: 0] += 1 }
            }
            guard !m.text.isEmpty else { continue }

            let text = m.link ? url.stringByReplacingMatches(in: m.text, range: NSRange(m.text.startIndex..., in: m.text), withTemplate: "") : m.text
            var words = 0, any = false
            text.enumerateSubstrings(in: text.startIndex..., options: .byWords) { w, _, _, _ in
                guard let w else { return }
                words += 1
                let k = w.lowercased().replacingOccurrences(of: "’", with: "'")
                guard k.count >= 3, k.count <= 18, !k.contains(where: \.isNumber), k.contains(where: \.isLetter) else { return }
                if m.me { myWords[k, default: 0] += 1 } else { theirWords[k, default: 0] += 1 }
            }
            for ch in text {
                if m.me, ch.isASCII, ch.isLetter { letters[Character(ch.lowercased()), default: 0] += 1 }
                if ch.isEmojiGlyph {
                    any = true
                    let e = ch.plainEmoji
                    if m.me { emoji[e, default: 0] += 1 } else { theirEmoji[e, default: 0] += 1 }
                    if !chat.isGroup { personEmoji[chat.person, default: [:]][e, default: 0] += 1 }
                }
            }
            for (name, r) in laughs {
                let n = r.hits(text)
                if n > 0 { if m.me { laughMine[name, default: 0] += n } else { laughTheirs[name, default: 0] += n } }
            }
            if m.me {
                sentWords += words; sentChars += text.count
                if any { emojiMessages += 1 }
                if words > longest.words { longest = (words, m.chat) }
                if text.contains("?") { fact("questions") }
                if text.contains("!") { fact("exclaims") }
                let up = text.filter(\.isLetter)
                if up.count >= 5, !up.contains(where: \.isLowercase) { fact("caps") }
                if sorry.hits(text) > 0 { fact("sorry") }
                if love.hits(text) > 0 { fact("love") }
                if thanks.hits(text) > 0 { fact("thanks") }
            } else { receivedWords += words }
        }

        // Direct conversations: pace, openings, streaks.
        let direct = Dictionary(grouping: all.filter { !chats[$0.chat].isGroup }, by: { chats[$0.chat].person })
        var earlier: [Int: Double] = [:]
        for m in messages where m.year < year && !chats[m.chat].isGroup { earlier[chats[m.chat].person] = m.time }
        var allMine: [Double] = [], allTheirs: [Double] = []
        var iStart = 0, theyStart = 0, doubles = 0, runs = 0, runMessages = 0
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
                if m.me { runMessages += 1; if last?.me != true { runs += 1 } }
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
                "sent": s, "recv": r, "days": dayMine.union(dayTheirs).count, "months": months, "weeks": weeks,
                "streak": best, "streakEnd": best > 0 ? dateName(bestEnd) : "", "iStart": a, "theyStart": b,
            ]
            if best > 0 { j["streakStart"] = dateName(bestEnd - best + 1) }
            if mine.count >= 5, let v = median(mine) { j["mine"] = v }
            if theirs.count >= 5, let v = median(theirs) { j["theirs"] = v }
            if let e = personEmoji[p]?.max(by: { ($0.value, $1.key) < ($1.value, $0.key) }), e.value >= 3 { j["emoji"] = e.key }
            if earlier[p] == nil, let f = list.first { j["since"] = dateName(f.day) }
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
        var fans: [Int: Int] = [:], laughedAt: [Int: Int] = [:], laughsAtMe: [Int: Int] = [:]
        let index = Dictionary(all.enumerated().map { ($1.guid, $0) }, uniquingKeysWith: { a, _ in a })
        var hits: [Int: [Tapback]] = [:]
        var givenTotal = 0, gotTotal = 0
        for t in taps {
            guard let i = index[t.target] else { continue }
            let m = all[i]
            if t.me, !m.me {
                givenTotal += 1
                if t.kind < 6 { given[t.kind] += 1 } else if let e = t.emoji { customGiven[e, default: 0] += 1 }
                let funny = t.kind == 3 || ["😂", "🤣", "💀"].contains(t.emoji ?? "")
                if funny, m.sender >= 0 { laughedAt[m.sender, default: 0] += 1 }
            } else if !t.me, m.me {
                gotTotal += 1
                if t.kind < 6 { got[t.kind] += 1 }
                if t.sender >= 0 {
                    fans[t.sender, default: 0] += 1
                    if t.kind == 3 || ["😂", "🤣", "💀"].contains(t.emoji ?? "") { laughsAtMe[t.sender, default: 0] += 1 }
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
        tap["fan"] = leader(fans); tap["funniest"] = leader(laughedAt); tap["laughsAtMe"] = leader(laughsAtMe)
        let hit = hits.filter { (2...140).contains(all[$0.key].text.count) && !all[$0.key].link }
            .max { ($0.value.count, all[$0.key].time) < ($1.value.count, all[$1.key].time) }
        if let hit, hit.value.count >= 2 {
            let m = all[hit.key]
            let icons = ["❤️", "👍", "👎", "😂", "‼️", "❓"]
            tap["hit"] = ["text": m.text, "n": hit.value.count, "date": dateName(m.day),
                          "where": chats[m.chat].isGroup ? chats[m.chat].name : people[chats[m.chat].person].first,
                          "group": chats[m.chat].isGroup,
                          "icons": hit.value.map { $0.kind < 6 ? icons[$0.kind] : ($0.emoji ?? "👍") }]
        }

        // Words you use far more than the people texting you. Filler cancels out in any language.
        let myTotal = Double(max(1, myWords.values.reduce(0, +))), theirTotal = Double(max(1, theirWords.values.reduce(0, +)))
        let names = Set(people.flatMap { $0.name.lowercased().components(separatedBy: " ") })
        let floor = max(4, sent / 2500)
        let signature = myWords.filter { $0.value >= floor && !names.contains($0.key) }
            .map { w, n -> (String, Int, Double, Double) in
                let t = Double(theirWords[w] ?? 0)
                let pm = (Double(n) + 0.5) / myTotal, pt = (t + 0.5) / theirTotal
                let z = log(pm / pt) / sqrt(1 / (Double(n) + 0.5) + 1 / (t + 0.5))
                return (w, n, z, pm / pt)
            }
            .filter { $0.2 > 1.6 && $0.3 > 1.3 }.sorted { ($0.2, $1.0) > ($1.2, $0.0) }.prefix(9)

        // Calendar highlights.
        let loud = days.indices.max { (days[$0], $1) < (days[$1], $0) } ?? 0
        var busiest: [String: Any] = ["index": loud, "date": dateName(first + loud), "n": days[loud]]
        if let p = leader(dayPeople[loud] ?? [:], 1) { busiest["with"] = p }
        var quietRun = 0, quietBest = 0, quietEnd = 0
        for d in 0..<elapsed {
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

        // Who you are, by the numbers. Each score is your value over what would be striking.
        let mineMed = median(allMine), theirMed = median(allTheirs)
        let s = Double(max(1, sent))
        let early = Double(hours[5..<8].reduce(0, +))
        let perRun = Double(runMessages) / Double(max(1, runs))
        var traits: [(String, Double)] = [
            ("owl", Double(night) / s / 0.09), ("lark", early / s / 0.10),
            ("novelist", Double(sentWords) / s / 13), ("rapid", perRun / 2.6),
            ("hype", Double(givenTotal) / Double(max(1, received)) / 0.16),
            ("ringleader", Double(groupSent) / s / 0.5), ("poet", Double(emojiMessages) / s / 0.3),
        ]
        if iStart + theyStart >= 10 { traits.append(("icebreaker", Double(iStart) / Double(iStart + theyStart) / 0.6)) }
        if let t = ranked.first { traits.append(("loyalist", Double(t.total) / Double(max(1, ranked.reduce(0) { $0 + $1.total })) / 0.42)) }
        if let v = mineMed { traits.append(("sprinter", min(2, 75 / max(v, 1)))); traits.append(("ghost", min(2, v / 2700))) }
        traits.sort { $0.1 > $1.1 }

        var out: [String: Any] = [
            "year": year, "me": me, "length": length, "elapsed": elapsed, "partial": elapsed < length,
            "startWeekday": ((first % 7) + 7 + 3) % 7,
            "sent": sent, "received": received, "previous": previous,
            "sentWords": sentWords, "receivedWords": receivedWords, "sentChars": sentChars,
            "service": service, "letters": Dictionary(uniqueKeysWithValues: letters.map { (String($0), $1) }),
            "days": days, "mineByDay": mineByDay, "activeDays": days.lazy.filter { $0 > 0 }.count,
            "hours": hours, "weekdays": weekdays, "week": week, "busiest": busiest, "quiet": quiet, "night": night,
            "peopleCount": direct.count, "groupCount": groups.count,
            "top": top, "iStart": iStart, "theyStart": theyStart, "startRows": startRows,
            "groups": groupRows, "groupSent": groupSent, "tap": tap,
            "emoji": Self.rank(emoji, 24), "emojiTotal": emoji.values.reduce(0, +), "theirEmoji": Self.rank(theirEmoji, 5),
            "laughMine": Self.rank(laughMine, 10), "laughTheirs": Self.rank(laughTheirs, 10),
            "signature": signature.map { ["w": $0.0, "n": $0.1, "x": min(99, $0.3)] },
            "facts": facts, "effects": Self.rank(effects, 3), "longestWords": longest.words,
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
            var j: [String: Any] = ["name": p.name, "first": p.first, "contact": p.isContact]
            if let d = p.photo { j["photo"] = "data:image/\(d.starts(with: [0xFF, 0xD8]) ? "jpeg" : d.starts(with: [0x89, 0x50]) ? "png" : "heic");base64," + d.base64EncodedString() }
            return (String(i), j)
        })
        return out
    }

    private static func rank(_ d: [String: Int], _ n: Int) -> [[String: Any]] {
        d.sorted { ($0.value, $1.key) > ($1.value, $0.key) }.prefix(n).map { ["k": $0.key, "n": $0.value] }
    }
}
