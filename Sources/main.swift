import AppKit

setvbuf(stdout, nil, _IONBF, 0)
let args = CommandLine.arguments
func option(_ name: String) -> String? {
    args.firstIndex(of: name).flatMap { $0 + 1 < args.count ? args[$0 + 1] : nil }
}

enum Paths {
    // In the sandbox the usual calls return the app's own container, so ask the system for the real home folder.
    static let home = getpwuid(getuid()).map { String(cString: $0.pointee.pw_dir) } ?? NSHomeDirectory()
    static let messages = option("--db") ?? home + "/Library/Messages/chat.db"
    static let contacts = option("--contacts") ?? home + "/Library/Application Support/AddressBook"
}

func ownerName() -> String {
    option("--name") ?? NSFullUserName().split(separator: " ").first.map(String.init) ?? "you"
}

// `--json 2026` and `--report` run without a window, for checking the numbers.
if args.contains("--json") || args.contains("--report") {
    do {
        let lib = try Library(messagesPath: Paths.messages, contactsPath: Paths.contacts, owner: ownerName())
        #if TEST
        if let zone = option("--then") {     // what a new time zone in Settings does
            let t0 = Date(); _ = lib.stats(year: 2026); let t1 = Date()
            UserDefaults.standard.setVolatileDomain(["timeZone": zone], forName: UserDefaults.argumentDomain)
            lib.retime(); _ = lib.stats(year: 2026)
            FileHandle.standardError.write(Data(String(format: "first count %.2f s, new time zone %.2f s\n", t1.timeIntervalSince(t0), Date().timeIntervalSince(t1)).utf8))
        }
        #endif
        let payload: Any
        if let y = option("--json").flatMap(Int.init) { payload = lib.stats(year: y) } else { payload = lib.report }
        let data = try JSONSerialization.data(withJSONObject: payload, options: [.sortedKeys])
        print(String(decoding: data, as: UTF8.self))
        exit(0)
    } catch {
        FileHandle.standardError.write(Data("Could not read Messages: \(error)\n".utf8))
        exit(1)
    }
}
let app = NSApplication.shared
let delegate = AppDelegate()
app.delegate = delegate
app.run()
