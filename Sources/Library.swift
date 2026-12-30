import Foundation

struct Person {
    var key: String
    var name: String
    var first: String
    var photo: Data?
    var isContact: Bool
}

struct Chat {
    var isGroup: Bool
    var name: String
    var person: Int          // direct chats: the other person
    var members: Set<Int>
    var automated = false    // verification codes, delivery alerts, strangers never answered
}

struct Message {
    var row: Int             // its place in `messages`
    var guid: String
    var text: String
    var time: Double         // Unix seconds
    var day: Int             // local days since 1970
    var hour: Int
    var year: Int
    var me: Bool
    var sender: Int          // index into people, -1 for me
    var chat: Int
    var service: Int         // 0 iMessage, 1 SMS or MMS, 2 RCS
    var edited = false
    var unsent = false
    var voice = false
    var effect: String?
    var link = false
    var photos = 0
    var videos = 0
}

struct Tapback {
    var target: String
    var time: Double
    var year: Int
    var me: Bool
    var sender: Int
    var chat: Int
    var kind: Int            // 0 love, 1 like, 2 dislike, 3 laugh, 4 emphasis, 5 question, 6 emoji, 7 sticker
    var emoji: String?
}

/// Everything we need from chat.db, cleaned up and held in memory only.
final class Library {
    var people: [Person] = []
    var chats: [Chat] = []
    var messages: [Message] = []
    var tapbacks: [Tapback] = []
    var me = "you"
    var wording: [Wording?] = []      // what each text says, filled in the first time a year is counted

    /// Counts only: safe to share when something looks off.
    var report: [String: Int] = [:]
    private func note(_ k: String, _ n: Int = 1) { report[k, default: 0] += n }

    init(messagesPath: String, contactsPath: String, owner: String) throws {
        let db = try DB(path: messagesPath)
        let book = ContactBook(directory: contactsPath)
        report["contact handles"] = book.count
        me = owner

        // Every address this Mac receives on, so notes-to-self are not mistaken for a friend.
        let cols = db.columns("message")
        var mine = Set<String>()
        if cols.contains("destination_caller_id") {
            try? db.query("SELECT DISTINCT destination_caller_id FROM message WHERE destination_caller_id IS NOT NULL") {
                if let s = $0.string(0), !s.isEmpty { mine.insert(handleKey(s)) }
            }
        }

        // Handles become people. One contact with two numbers and an email is one person.
        var byIdentity: [String: Int] = [:]
        var byHandle: [Int64: Int] = [:]
        var selfPeople = Set<Int>()
        func person(for raw: String) -> Int {
            let key = handleKey(raw)
            let c = book.find(key)
            let identity = c.map { "c:" + $0.name.lowercased() } ?? "h:" + key
            if let i = byIdentity[identity] {
                if people[i].photo == nil { people[i].photo = c?.photo }
                if mine.contains(key) { selfPeople.insert(i) }
                return i
            }
            let shown = c?.name ?? Self.pretty(raw)
            people.append(Person(key: key, name: shown, first: c?.first ?? shown, photo: c?.photo, isContact: c != nil))
            byIdentity[identity] = people.count - 1
            if mine.contains(key) { selfPeople.insert(people.count - 1) }
            return people.count - 1
        }
        try db.query("SELECT ROWID, id FROM handle") { r in
            guard let id = r.string(1) else { return }
            byHandle[r.int(0)] = person(for: id)
        }
        note("handles", byHandle.count)

        // Chats. Messages splits one conversation over several rows (per service, per number), so merge them.
        var members: [Int64: Set<Int>] = [:]
        try db.query("SELECT chat_id, handle_id FROM chat_handle_join") { r in
            if let p = byHandle[r.int(1)] { members[r.int(0), default: []].insert(p) }
        }
        var chatIndex: [Int64: Int] = [:]
        var byChatKey: [String: Int] = [:]
        try db.query("SELECT ROWID, style, display_name, chat_identifier FROM chat") { r in
            let id = r.int(0), group = r.int(1) == 43
            let title = r.string(2)?.trimmingCharacters(in: .whitespacesAndNewlines) ?? ""
            let who = members[id] ?? []
            let key: String
            var chat: Chat
            if group {
                key = title.isEmpty ? "m:" + who.sorted().map(String.init).joined(separator: ",") + (who.isEmpty ? "#\(id)" : "")
                                    : "n:" + title.lowercased()
                chat = Chat(isGroup: true, name: title, person: -1, members: who)
            } else {
                let p = who.first ?? person(for: r.string(3) ?? "unknown")
                key = "p:\(p)"
                chat = Chat(isGroup: false, name: "", person: p, members: [p])
            }
            if let i = byChatKey[key] {
                chats[i].members.formUnion(who)
                chatIndex[id] = i
                note("chat rows merged")
            } else {
                chat.members = chat.members.subtracting(selfPeople)
                chats.append(chat)
                byChatKey[key] = chats.count - 1
                chatIndex[id] = chats.count - 1
            }
        }
        note("chats", chats.count)

        // Attachments, counted per message.
        var photos: [Int64: Int] = [:], videos: [Int64: Int] = [:]
        let sticker = db.columns("attachment").contains("is_sticker") ? "a.is_sticker" : "0"
        try? db.query("""
            SELECT j.message_id, a.mime_type, \(sticker), a.transfer_name FROM message_attachment_join j
            JOIN attachment a ON a.ROWID = j.attachment_id
            """) { r in
            guard r.int(2) == 0, let mime = r.string(1) else { return }
            if mime.hasPrefix("image/") { photos[r.int(0), default: 0] += 1 }
            if mime.hasPrefix("video/") { videos[r.int(0), default: 0] += 1 }
        }

        func col(_ c: String) -> String { cols.contains(c) ? "m." + c : "NULL" }
        let sql = """
            SELECT m.ROWID, m.guid, m.text, \(col("attributedBody")), m.date, m.is_from_me, m.handle_id, m.service,
                   \(col("item_type")), \(col("associated_message_type")), \(col("associated_message_guid")),
                   \(col("associated_message_emoji")), \(col("date_edited")), \(col("date_retracted")),
                   \(col("is_audio_message")), \(col("expressive_send_style_id")), \(col("balloon_bundle_id")),
                   m.cache_has_attachments, j.chat_id
            FROM message m LEFT JOIN chat_message_join j ON j.message_id = m.ROWID
            ORDER BY m.date, m.ROWID
            """
        var seen = Set<Int64>()
        var clock = LocalClock()
        // Latest state of each person's tapback on each message, so a removed or swapped one is not counted.
        var reactions: [String: Tapback] = [:]
        try db.query(sql) { r in
            autoreleasepool {
                let row = r.int(0)
                guard seen.insert(row).inserted else { note("rows in two chats"); return }
                note("rows")
                guard r.int(8) == 0 else { note("group events skipped"); return }
                let sentByMe = r.int(5) == 1
                let rawHandle = byHandle[r.int(6)]
                guard let chat = chatIndex[r.int(18)] ?? rawHandle.map({ p in
                    // Orphaned rows (deleted or synced late) still know who they are from.
                    note("rows without a chat")
                    if let i = byChatKey["p:\(p)"] { return i }
                    chats.append(Chat(isGroup: false, name: "", person: p, members: [p]))
                    byChatKey["p:\(p)"] = chats.count - 1
                    return chats.count - 1
                }) else { note("rows with no chat or sender"); return }
                if !chats[chat].isGroup, selfPeople.contains(chats[chat].person) { note("notes to self skipped"); return }

                let raw = Double(r.int(4))
                guard raw > 0 else { note("rows with no date"); return }
                let time = (raw > 1e11 ? raw / 1e9 : raw) + 978_307_200
                let when = clock.read(time)
                let sender = sentByMe ? -1 : (rawHandle ?? chats[chat].person)
                if !sentByMe, sender < 0 { note("group rows with unknown sender") }
                if sender >= 0, chats[chat].isGroup { chats[chat].members.insert(sender) }

                let type = r.int(9)
                if type >= 1000 {
                    guard type >= 2000, type < 4000, let target = r.string(10) else { note("stickers skipped"); return }
                    let guid = target.split(whereSeparator: { $0 == "/" || $0 == ":" }).last.map(String.init) ?? target
                    let slot = guid + "|\(sender)"
                    if type >= 3000 { reactions[slot] = nil; note("tapbacks removed"); return }
                    let kind = Int(type - 2000)
                    reactions[slot] = Tapback(target: guid, time: time, year: when.year, me: sentByMe, sender: sender,
                                              chat: chat, kind: min(kind, 7), emoji: r.string(11))
                    note("tapbacks")
                    return
                }

                var text = r.string(2) ?? ""
                let body = r.data(3)
                if text.isEmpty, let body {
                    if let decoded = Self.decode(body) { text = decoded; note("text from rich body") }
                    else { note("rich body not decoded") }
                }
                text = text.replacingOccurrences(of: "\u{FFFC}", with: "").replacingOccurrences(of: "\u{FFFD}", with: "")
                    .trimmingCharacters(in: .whitespacesAndNewlines)
                let balloon = r.string(16)
                let hasFile = r.int(17) == 1
                let edited = r.int(12) > 0
                let unsent = r.int(13) > 0 || (edited && text.isEmpty && body == nil && !hasFile)
                if text.isEmpty, !hasFile, balloon == nil, !unsent { note("empty rows skipped"); return }
                if text.isEmpty, balloon != nil { note("app messages") }

                let service: Int
                switch (r.string(7) ?? "").lowercased() {
                case "imessage", "imessagelite": service = 0
                case "rcs": service = 2
                case "sms", "mms": service = 1
                default: service = 1; note("other service")
                }
                messages.append(Message(
                    row: messages.count, guid: r.string(1) ?? "", text: text, time: time, day: when.day, hour: when.hour, year: when.year,
                    me: sentByMe, sender: sender, chat: chat, service: service, edited: edited && !unsent, unsent: unsent,
                    voice: r.int(14) == 1, effect: r.string(15).flatMap { $0.isEmpty ? nil : $0 },
                    link: balloon == "com.apple.messages.URLBalloonProvider" || text.contains("http://") || text.contains("https://"),
                    photos: photos[row] ?? 0, videos: videos[row] ?? 0))
            }
        }
        tapbacks = Array(reactions.values)
        note("messages kept", messages.count)

        // Machines: short codes, business senders, and unknown numbers never answered.
        var answered = Set<Int>()
        for m in messages where m.me { answered.insert(m.chat) }
        for i in chats.indices where !chats[i].isGroup {
            let p = people[chats[i].person]
            if p.isContact { continue }
            let key = p.key
            let digits = key.allSatisfy { $0.isASCII && $0.isNumber }
            let machine = key.hasPrefix("urn:") || (!key.contains("@") && (!digits || key.count <= 6))
            chats[i].automated = machine || !answered.contains(i)
        }
        note("automated chats", chats.filter(\.automated).count)
        for m in messages { note(["iMessage", "SMS", "RCS"][m.service]) }
        countYears()
        nameEverything()
        wording = Array(repeating: nil, count: messages.count)
    }

    private func countYears() {
        for k in report.keys where k.hasPrefix("year ") || k.hasPrefix("people in ") { report[k] = nil }
        for m in messages {
            note("year \(m.year)")
            if !chats[m.chat].automated { note("people in \(m.year)") }
        }
    }

    /// After a new time zone, only the hours and days are worked out again.
    func retime() {
        var clock = LocalClock()
        for i in messages.indices { (messages[i].day, messages[i].hour, messages[i].year) = clock.read(messages[i].time) }
        for i in tapbacks.indices { tapbacks[i].year = clock.read(tapbacks[i].time).year }
        countYears()
    }

    /// Years with enough texts to tell a story about.
    var wrappable: [Int] { Set(messages.map(\.year)).filter { (report["people in \($0)"] ?? 0) >= 40 }.sorted(by: >) }

    /// Two Annas become "Anna K." and "Anna P."; nameless groups are named after who is in them.
    private func nameEverything() {
        var active = Set<Int>()
        for c in chats where !c.automated { active.formUnion(c.members) }
        let same = Dictionary(grouping: active.filter { people[$0].isContact }, by: { people[$0].first.lowercased() })
        for (_, group) in same where group.count > 1 {
            for i in group {
                let last = people[i].name.dropFirst(people[i].first.count).trimmingCharacters(in: .whitespaces)
                if let l = last.first { people[i].first += " \(l)." }
            }
        }
        for i in chats.indices where chats[i].isGroup && chats[i].name.isEmpty {
            let names = chats[i].members.filter { $0 >= 0 }.map { people[$0].first }.sorted()
            chats[i].name = names.isEmpty ? "Group chat"
                : names.count <= 3 ? names.joined(separator: ", ")
                : names.prefix(2).joined(separator: ", ") + " + \(names.count - 2)"
        }
    }

    static func pretty(_ raw: String) -> String {
        let d = raw.filter { $0.isASCII && $0.isNumber }
        guard !raw.contains("@") else { return raw }
        if raw.hasPrefix("+1"), d.count == 11 {
            let s = Array(d)
            return "(\(String(s[1...3]))) \(String(s[4...6]))-\(String(s[7...10]))"
        }
        return raw
    }

    /// Since Ventura most messages keep their text only in `attributedBody`, an archived attributed string.
    /// The plain string sits right after the first NSString class marker, with a variable-length size prefix.
    static func decode(_ blob: Data) -> String? {
        let b = [UInt8](blob)
        let marker = Array("NSString".utf8), mutable = Array("NSMutableString".utf8)
        func find(_ needle: [UInt8]) -> Int? {
            guard b.count > needle.count else { return nil }
            for i in 0...(b.count - needle.count) where b[i] == needle[0] {
                if b[i..<(i + needle.count)].elementsEqual(needle) { return i + needle.count }
            }
            return nil
        }
        guard var i = find(marker) ?? find(mutable) else { return nil }
        // Skip the class description up to the '+' that introduces the character data.
        let limit = min(i + 40, b.count)
        while i < limit, b[i] != 0x2B { i += 1 }
        guard i < limit else { return nil }
        i += 1
        guard i < b.count else { return nil }
        var length = Int(b[i])
        i += 1
        let wide = length == 0x81 ? 2 : length == 0x82 ? 4 : length == 0x83 ? 8 : 0
        if wide > 0 {
            guard i + wide <= b.count else { return nil }
            length = 0
            for k in 0..<min(wide, 4) { length |= Int(b[i + k]) << (8 * k) }
            i += wide
        }
        guard length >= 0, i + length <= b.count else { return nil }
        return String(decoding: b[i..<(i + length)], as: UTF8.self)
    }
}

/// Fast local dates: a time zone lookup once per hour instead of a Calendar call per message.
struct LocalClock {
    private var bucket = -1
    private var offset = 0
    private let zone = Clock.zone

    mutating func read(_ t: Double) -> (day: Int, hour: Int, year: Int) {
        let quarter = Int(t) / 900
        if quarter != bucket {
            bucket = quarter
            offset = zone.secondsFromGMT(for: Date(timeIntervalSince1970: t))
        }
        let local = Int(t.rounded(.down)) + offset
        let day = Int((Double(local) / 86400).rounded(.down))
        return (day, (local - day * 86400) / 3600, civil(day).year)
    }
}

/// Days since 1970 to a calendar date, and back.
func civil(_ z0: Int) -> (year: Int, month: Int, day: Int) {
    let z = z0 + 719_468
    let era = (z >= 0 ? z : z - 146_096) / 146_097
    let doe = z - era * 146_097
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100)
    let mp = (5 * doy + 2) / 153
    let m = mp < 10 ? mp + 3 : mp - 9
    return (yoe + era * 400 + (m <= 2 ? 1 : 0), m, doy - (153 * mp + 2) / 5 + 1)
}

func dayNumber(_ year: Int, _ m: Int, _ d: Int) -> Int {
    let y = m <= 2 ? year - 1 : year
    let era = (y >= 0 ? y : y - 399) / 400
    let yoe = y - era * 400
    let doy = (153 * (m > 2 ? m - 3 : m + 9) + 2) / 5 + d - 1
    return era * 146_097 + yoe * 365 + yoe / 4 - yoe / 100 + doy - 719_468
}
