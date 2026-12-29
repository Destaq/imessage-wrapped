import Foundation

struct Contact {
    var name: String
    var first: String
    var photo: Data?
}

/// Turns a phone number or email into a comparable key.
func handleKey(_ raw: String) -> String {
    let s = raw.trimmingCharacters(in: .whitespaces).lowercased()
    if s.contains("@") { return s }
    let digits = s.filter { $0.isASCII && $0.isNumber }
    return digits.count >= 7 && !s.contains(where: { $0.isLetter }) ? digits : s
}

/// Reads names and photos from the Mac's own Contacts files.
final class ContactBook {
    private var exact: [String: Contact] = [:]
    private var tail: [String: Contact] = [:]
    var count: Int { exact.count }

    init(directory: String) {
        let root = URL(fileURLWithPath: directory)
        let file = "AddressBook-v22.abcddb"
        var stores = [root.appendingPathComponent(file)]
        let sources = root.appendingPathComponent("Sources")
        for s in (try? FileManager.default.contentsOfDirectory(at: sources, includingPropertiesForKeys: nil)) ?? [] {
            stores.append(s.appendingPathComponent(file))
        }
        for store in stores where FileManager.default.fileExists(atPath: store.path) { load(store) }
    }

    private func load(_ store: URL) {
        guard let db = try? DB(path: store.path) else { return }
        let cols = db.columns("ZABCDRECORD")
        func col(_ c: String) -> String { cols.contains(c) ? c : "NULL" }
        let external = store.deletingLastPathComponent()
            .appendingPathComponent(".AddressBook-v22_SUPPORT/_EXTERNAL_DATA")
        var people: [Int64: Contact] = [:]
        try? db.query("""
            SELECT Z_PK, \(col("ZFIRSTNAME")), \(col("ZLASTNAME")), \(col("ZNICKNAME")), \(col("ZORGANIZATION")),
                   \(col("ZTHUMBNAILIMAGEDATA")), \(col("ZIMAGEDATA")) FROM ZABCDRECORD
            """) { r in
            let first = r.string(1)?.trimmingCharacters(in: .whitespaces) ?? ""
            let last = r.string(2)?.trimmingCharacters(in: .whitespaces) ?? ""
            let nick = r.string(3) ?? "", org = r.string(4) ?? ""
            let full = [first, last].filter { !$0.isEmpty }.joined(separator: " ")
            let name = [full, nick, org].first { !$0.isEmpty } ?? ""
            guard !name.isEmpty else { return }
            let photo = Self.image(r.data(5), external) ?? Self.image(r.data(6), external)
            people[r.int(0)] = Contact(name: name, first: first.isEmpty ? name : first, photo: photo)
        }
        for (table, column) in [("ZABCDPHONENUMBER", "ZFULLNUMBER"), ("ZABCDEMAILADDRESS", "ZADDRESS")] {
            try? db.query("SELECT ZOWNER, \(column) FROM \(table)") { r in
                guard let c = people[r.int(0)], let raw = r.string(1) else { return }
                add(handleKey(raw), c)
            }
        }
    }

    private func add(_ key: String, _ c: Contact) {
        // The same person often sits in several accounts. Keep the entry that has a photo.
        if let old = exact[key], old.photo != nil || c.photo == nil { return }
        exact[key] = c
        if !key.contains("@"), key.count >= 9 { tail[String(key.suffix(9))] = c }
    }

    func find(_ key: String) -> Contact? {
        if let c = exact[key] { return c }
        guard !key.contains("@"), key.count >= 9, key.allSatisfy(\.isNumber) else { return nil }
        return tail[String(key.suffix(9))]
    }

    /// Core Data stores a blob inline (leading 1) or as a file name in the support folder (leading 2).
    private static func image(_ blob: Data?, _ external: URL) -> Data? {
        guard let blob, blob.count > 1 else { return nil }
        let body = blob.dropFirst()
        if blob.first == 2 {
            let name = String(decoding: body.prefix { $0 != 0 }, as: UTF8.self)
            guard UUID(uuidString: name) != nil else { return nil }
            return (try? Data(contentsOf: external.appendingPathComponent(name))).flatMap(known)
        }
        return known(Data(blob.first == 1 ? body : blob[...]))
    }

    private static func known(_ d: Data) -> Data? {
        let jpeg = d.starts(with: [0xFF, 0xD8]), png = d.starts(with: [0x89, 0x50])
        let heic = d.count > 12 && d.dropFirst(4).starts(with: Array("ftyp".utf8))
        return (jpeg || png || heic) ? d : nil
    }
}
