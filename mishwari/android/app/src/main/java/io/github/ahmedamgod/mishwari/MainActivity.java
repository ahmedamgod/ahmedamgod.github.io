package io.github.ahmedamgod.mishwari;

import io.github.ahmedamgod.shared.WebShell;

/** The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "mishwari" in gate.json. */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/mishwari/"; }
    @Override protected String gateId() { return "mishwari"; }
    @Override protected String backgroundColor() { return "#0F1420"; }
}
