package io.github.ahmedamgod.haram;

import io.github.ahmedamgod.shared.WebShell;

/** The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "haram" in gate.json. */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/haram/"; }
    @Override protected String gateId() { return "haram"; }
    @Override protected String backgroundColor() { return "#7EC8F0"; }
}
