package io.github.ahmedamgod.rehla;

import io.github.ahmedamgod.shared.WebShell;

/** The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "rehla" in gate.json. */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/rehla/"; }
    @Override protected String gateId() { return "rehla"; }
    @Override protected String backgroundColor() { return "#FFF9EB"; }
}
