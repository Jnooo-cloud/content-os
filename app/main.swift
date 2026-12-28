// Content OS: a window around the local dashboard. Starts the server on launch, stops it on quit.
import Cocoa
import WebKit

let home = URL(string: "http://127.0.0.1:4848/")!

final class App: NSObject, NSApplicationDelegate, WKNavigationDelegate, WKUIDelegate, WKScriptMessageHandler {
    var window: NSWindow!, web: WKWebView!, server: Process?, tries = 0

    func applicationDidFinishLaunching(_ n: Notification) {
        startServer()
        let conf = WKWebViewConfiguration()
        conf.userContentController.add(self, name: "theme")
        conf.userContentController.addUserScript(WKUserScript(source: """
            const send = () => webkit.messageHandlers.theme.postMessage(document.documentElement.dataset.theme);
            new MutationObserver(send).observe(document.documentElement, {attributes: true, attributeFilter: ['data-theme']}); send();
            """, injectionTime: .atDocumentEnd, forMainFrameOnly: true))
        web = WKWebView(frame: .zero, configuration: conf)
        web.navigationDelegate = self
        web.uiDelegate = self
        web.underPageBackgroundColor = .clear
        window = NSWindow(contentRect: NSRect(x: 0, y: 0, width: 1360, height: 880),
                          styleMask: [.titled, .closable, .miniaturizable, .resizable], backing: .buffered, defer: false)
        window.title = "Content OS"
        window.titleVisibility = .hidden
        window.titlebarAppearsTransparent = true
        window.minSize = NSSize(width: 420, height: 560)
        window.contentView = web
        window.isReleasedWhenClosed = false
        window.center()
        window.setFrameAutosaveName("main")
        paint("dark")
        window.makeKeyAndOrderFront(nil)
        NSApp.activate(ignoringOtherApps: true)
        load()
    }

    func startServer() {
        let fm = FileManager.default
        guard let py = ["/opt/homebrew/bin/python3", "/usr/local/bin/python3", "/usr/bin/python3"].first(where: fm.isExecutableFile),
              let res = Bundle.main.resourceURL else { return }
        let cache = fm.urls(for: .applicationSupportDirectory, in: .userDomainMask)[0].appendingPathComponent("Content OS")
        try? fm.createDirectory(at: cache, withIntermediateDirectories: true)
        let log = cache.appendingPathComponent("server.log")
        fm.createFile(atPath: log.path, contents: nil)
        let p = Process()
        p.executableURL = URL(fileURLWithPath: py)
        p.arguments = ["-B", res.appendingPathComponent("server.py").path]
        p.environment = ProcessInfo.processInfo.environment.merging(["CONTENT_OS_CACHE": cache.path, "CONTENT_OS_WITH_PARENT": "1"]) { $1 }
        if let h = try? FileHandle(forWritingTo: log) { p.standardOutput = h; p.standardError = h }
        try? p.run()
        server = p
    }

    func load() { web.load(URLRequest(url: home)) }
    @objc func reload() { tries = 0; load() }

    // The server needs a moment on launch: retry quietly, then say what is wrong.
    func webView(_ w: WKWebView, didFailProvisionalNavigation nav: WKNavigation!, withError error: Error) {
        tries += 1
        if tries < 40 { DispatchQueue.main.asyncAfter(deadline: .now() + 0.25) { self.load() }; return }
        let a = NSAlert()
        a.messageText = "Content OS could not start"
        a.informativeText = "The local server did not answer. Quit and reopen the app. Details are in ~/Library/Application Support/Content OS/server.log."
        a.runModal()
    }

    // Links to Instagram, TikTok and YouTube open in the normal browser.
    func webView(_ w: WKWebView, createWebViewWith c: WKWebViewConfiguration, for a: WKNavigationAction, windowFeatures f: WKWindowFeatures) -> WKWebView? {
        if let u = a.request.url, u.scheme == "https" { NSWorkspace.shared.open(u) }
        return nil
    }
    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler done: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url, a.targetFrame != nil else { return done(.allow) }
        done(u.host == home.host && u.port == home.port ? .allow : .cancel)
    }

    // Questions and notices from the page, a web view shows none on its own.
    func webView(_ w: WKWebView, runJavaScriptConfirmPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping (Bool) -> Void) {
        let a = NSAlert(); a.messageText = m; a.addButton(withTitle: "OK"); a.addButton(withTitle: "Cancel")
        done(a.runModal() == .alertFirstButtonReturn)
    }
    func webView(_ w: WKWebView, runJavaScriptAlertPanelWithMessage m: String, initiatedByFrame f: WKFrameInfo, completionHandler done: @escaping () -> Void) {
        let a = NSAlert(); a.messageText = m; a.runModal(); done()
    }

    func userContentController(_ c: WKUserContentController, didReceive m: WKScriptMessage) { paint(m.body as? String ?? "dark") }
    func paint(_ theme: String) {
        let light = theme == "light"
        window.appearance = NSAppearance(named: light ? .aqua : .darkAqua)
        window.backgroundColor = light ? NSColor(srgbRed: 0.79, green: 0.85, blue: 0.94, alpha: 1) : NSColor(srgbRed: 0.11, green: 0.13, blue: 0.18, alpha: 1)
    }

    func applicationShouldTerminateAfterLastWindowClosed(_ s: NSApplication) -> Bool { true }
    func applicationWillTerminate(_ n: Notification) { server?.terminate() }
}

func menu() -> NSMenu {
    let bar = NSMenu()
    func add(_ title: String, _ items: [(String, Selector, String)]) {
        let top = NSMenuItem(), m = NSMenu(title: title)
        items.forEach { m.addItem(withTitle: $0.0, action: $0.1, keyEquivalent: $0.2) }
        top.submenu = m
        bar.addItem(top)
    }
    add("Content OS", [("Hide Content OS", #selector(NSApplication.hide(_:)), "h"), ("Quit Content OS", #selector(NSApplication.terminate(_:)), "q")])
    add("Edit", [("Cut", #selector(NSText.cut(_:)), "x"), ("Copy", #selector(NSText.copy(_:)), "c"), ("Paste", #selector(NSText.paste(_:)), "v"), ("Select All", #selector(NSText.selectAll(_:)), "a")])
    add("View", [("Reload", #selector(App.reload), "r")])
    add("Window", [("Minimize", #selector(NSWindow.performMiniaturize(_:)), "m"), ("Close", #selector(NSWindow.performClose(_:)), "w")])
    return bar
}

let app = NSApplication.shared
let delegate = App()
app.delegate = delegate
app.setActivationPolicy(.regular)
app.mainMenu = menu()
app.run()
