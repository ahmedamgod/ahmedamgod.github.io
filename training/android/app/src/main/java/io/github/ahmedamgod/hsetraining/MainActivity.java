package io.github.ahmedamgod.hsetraining;

import io.github.ahmedamgod.shared.WebShell;

/** The whole app: the shared WebShell (/shared/android/web) showing the live website. Gate id "training" in gate.json. */
public class MainActivity extends WebShell {
    @Override protected String startUrl() { return "https://ahmedamgod.github.io/training/"; }
    @Override protected String gateId() { return "training"; }
    @Override protected String backgroundColor() { return "#08111F"; }
}
