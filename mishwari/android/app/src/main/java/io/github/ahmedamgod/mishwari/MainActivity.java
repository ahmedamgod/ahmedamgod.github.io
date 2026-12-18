package io.github.ahmedamgod.mishwari;

import android.os.Bundle;
import android.webkit.JavascriptInterface;

import io.github.ahmedamgod.shared.WebShell;

/**
 * The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "mishwari" in gate.json.
 * window.MishwariApp: version() + checkUpdate() (Updater: in-app update from the mishwari-latest release, auto every 6 h).
 * Plus window.MishwariWidget.state(json): the page tells the home-screen widget (StepsWidget) what's done / next.
 * Widget and shortcuts open the app with the "url" extra ".../mishwari/?do=<step>" (WebShell loads it).
 */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/mishwari/"; }
    @Override protected String gateId() { return "mishwari"; }
    @Override protected String backgroundColor() { return "#0F1420"; }

    @Override protected void onCreate(Bundle b) {
        super.onCreate(b);
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public void state(String json) { StepsWidget.save(getApplicationContext(), json); }
        }, "MishwariWidget");
        web.addJavascriptInterface(new Object() {
            @JavascriptInterface public String version() { return Updater.myName(MainActivity.this); }
            @JavascriptInterface public void checkUpdate() { runOnUiThread(() -> Updater.check(MainActivity.this, true)); }
        }, "MishwariApp");
        web.postDelayed(() -> { if (!isFinishing()) Updater.check(this, false); }, 3000);
    }
}
