package io.github.ahmedamgod.nursy;

import io.github.ahmedamgod.shared.WebShell;

/** The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "nursy" in gate.json. */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/nursy/"; }
    @Override protected String gateId() { return "nursy"; }
    @Override protected String backgroundColor() { return "#0F9D8A"; }
}
