// Safety Hero for iPhone: a full-screen WKWebView.
// Online it opens the live game (always the newest version, same progress every time);
// offline it falls back to the copy bundled in the app (served from safetyhero://app/).
import SwiftUI
import WebKit

@main
struct SafetyHeroApp: App {
    var body: some Scene {
        WindowGroup {
            GameView()
                .ignoresSafeArea()
                .background(Color(red: 11 / 255, green: 23 / 255, blue: 54 / 255))
                .preferredColorScheme(.dark)
        }
    }
}

let bg = UIColor(red: 11 / 255, green: 23 / 255, blue: 54 / 255, alpha: 1)

struct GameView: UIViewRepresentable {
    func makeCoordinator() -> Nav { Nav() }

    func makeUIView(context: Context) -> WKWebView {
        let c = WKWebViewConfiguration()
        c.setURLSchemeHandler(LocalFiles(), forURLScheme: "safetyhero")
        c.allowsInlineMediaPlayback = true
        c.mediaTypesRequiringUserActionForPlayback = []
        c.applicationNameForUserAgent = "Mobile/15E148 SafetyHeroIOS"
        let w = WKWebView(frame: .zero, configuration: c)
        w.isOpaque = false
        w.backgroundColor = bg
        w.scrollView.backgroundColor = bg
        w.scrollView.contentInsetAdjustmentBehavior = .never
        w.scrollView.bounces = false
        w.allowsLinkPreview = false
        w.navigationDelegate = context.coordinator
        w.load(URLRequest(url: Nav.live, cachePolicy: .useProtocolCachePolicy, timeoutInterval: 15))
        return w
    }

    func updateUIView(_ v: WKWebView, context: Context) {}
}

final class Nav: NSObject, WKNavigationDelegate {
    static let live = URL(string: "https://ahmedamgod.github.io/safety-game/")!
    static let local = URL(string: "safetyhero://app/index.html")!
    private var usedLocal = false

    func webView(_ w: WKWebView, decidePolicyFor a: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let u = a.request.url else { return decisionHandler(.allow) }
        if u.scheme == "safetyhero" || u.scheme == "about" || u.scheme == "blob" || u.scheme == "data"
            || (u.host == "ahmedamgod.github.io" && u.path.hasPrefix("/safety-game")) {
            return decisionHandler(.allow)
        }
        // WhatsApp, phone calls, other sites: open outside the game
        UIApplication.shared.open(u)
        decisionHandler(.cancel)
    }

    func webView(_ w: WKWebView, didFailProvisionalNavigation n: WKNavigation!, withError e: Error) { offline(w) }

    func webView(_ w: WKWebView, didFinish n: WKNavigation!) {}

    private func offline(_ w: WKWebView) {
        guard !usedLocal else { return }
        usedLocal = true
        w.load(URLRequest(url: Nav.local))
    }
}

/// Serves the game files bundled in the app (folder "game") for offline play.
final class LocalFiles: NSObject, WKURLSchemeHandler {
    func webView(_ w: WKWebView, start task: WKURLSchemeTask) {
        guard let url = task.request.url, let base = Bundle.main.resourceURL?.appendingPathComponent("game").standardizedFileURL else { return }
        var path = url.path
        if path.isEmpty || path == "/" { path = "/index.html" }
        let file = base.appendingPathComponent(String(path.dropFirst())).standardizedFileURL
        guard file.path.hasPrefix(base.path), let data = try? Data(contentsOf: file) else {
            task.didReceive(HTTPURLResponse(url: url, statusCode: 404, httpVersion: "HTTP/1.1", headerFields: nil)!)
            task.didFinish()
            return
        }
        let h = ["Content-Type": LocalFiles.mime(file.pathExtension), "Content-Length": "\(data.count)",
                 "Access-Control-Allow-Origin": "*", "Cache-Control": "no-cache"]
        task.didReceive(HTTPURLResponse(url: url, statusCode: 200, httpVersion: "HTTP/1.1", headerFields: h)!)
        task.didReceive(data)
        task.didFinish()
    }

    func webView(_ w: WKWebView, stop task: WKURLSchemeTask) {}

    static func mime(_ e: String) -> String {
        switch e.lowercased() {
        case "html": return "text/html; charset=utf-8"
        case "js": return "text/javascript; charset=utf-8"
        case "css": return "text/css; charset=utf-8"
        case "svg": return "image/svg+xml"
        case "png": return "image/png"
        case "woff2": return "font/woff2"
        case "json", "webmanifest": return "application/json; charset=utf-8"
        default: return "application/octet-stream"
        }
    }
}
