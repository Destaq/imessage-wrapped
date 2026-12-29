import Foundation
import SQLite3

/// Thin read-only wrapper around SQLite. Nothing in this app ever writes to a database.
final class DB {
    private var handle: OpaquePointer?
    private var tempDir: URL?

    struct Failure: Error, CustomStringConvertible {
        let code: Int32
        let description: String
    }

    init(path: String) throws {
        do {
            try open(path)
        } catch let direct as Failure {
            // A database whose journal files are missing or locked can refuse a read-only open.
            // Read a private copy instead, and delete it when done.
            guard FileManager.default.isReadableFile(atPath: path) else { throw direct }
            let dir = FileManager.default.temporaryDirectory
                .appendingPathComponent("imessage-wrapped-\(UUID().uuidString)")
            try FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true,
                                                    attributes: [.posixPermissions: 0o700])
            tempDir = dir
            let copy = dir.appendingPathComponent("copy.db").path
            do {
                try FileManager.default.copyItem(atPath: path, toPath: copy)
                try? FileManager.default.copyItem(atPath: path + "-wal", toPath: copy + "-wal")
                try open(copy, flags: SQLITE_OPEN_READWRITE)
            } catch {
                try? FileManager.default.removeItem(at: dir)
                throw direct
            }
        }
    }

    private func open(_ path: String, flags: Int32 = SQLITE_OPEN_READONLY) throws {
        var h: OpaquePointer?
        var rc = sqlite3_open_v2(path, &h, flags, nil)
        if rc == SQLITE_OK {
            sqlite3_busy_timeout(h, 4000)
            rc = sqlite3_exec(h, "SELECT count(*) FROM sqlite_master", nil, nil, nil)
        }
        guard rc == SQLITE_OK else {
            let message = h.map { String(cString: sqlite3_errmsg($0)) } ?? "cannot open"
            sqlite3_close(h)
            throw Failure(code: rc, description: message)
        }
        handle = h
    }

    deinit {
        sqlite3_close(handle)
        if let tempDir { try? FileManager.default.removeItem(at: tempDir) }
    }

    func columns(_ table: String) -> Set<String> {
        var out = Set<String>()
        try? query("PRAGMA table_info(\(table))") { out.insert($0.string(1) ?? "") }
        return out
    }

    func query(_ sql: String, _ each: (Row) -> Void) throws {
        var stmt: OpaquePointer?
        guard sqlite3_prepare_v2(handle, sql, -1, &stmt, nil) == SQLITE_OK, let stmt else {
            throw Failure(code: sqlite3_errcode(handle), description: String(cString: sqlite3_errmsg(handle)))
        }
        defer { sqlite3_finalize(stmt) }
        while true {
            let rc = sqlite3_step(stmt)
            if rc == SQLITE_DONE { return }
            guard rc == SQLITE_ROW else {
                throw Failure(code: rc, description: String(cString: sqlite3_errmsg(handle)))
            }
            each(Row(stmt: stmt))
        }
    }
}

struct Row {
    let stmt: OpaquePointer
    func int(_ i: Int32) -> Int64 { sqlite3_column_int64(stmt, i) }
    func string(_ i: Int32) -> String? { sqlite3_column_text(stmt, i).map { String(cString: $0) } }
    func data(_ i: Int32) -> Data? {
        guard let p = sqlite3_column_blob(stmt, i) else { return nil }
        return Data(bytes: p, count: Int(sqlite3_column_bytes(stmt, i)))
    }
}
