#!/usr/bin/env python3
"""Offline copy of a website for its WebShell app, so the app opens with NO internet, even the first time.

    python3 shared/android/web/bundle.py <app folder>        (run from the repo root, by the app's APK workflow, before gradle)

Writes <app>/android/app/src/main/assets/web-bundle/ (not in git):
    site/        the app folder itself (without android/, CLAUDE.md, README.md)
    shared/web/  /shared/web (the «عن المطوّر» card…)
    ext/ + ext.json   files from other sites (CDN scripts, Google Fonts…) listed one URL per line in <app>/android/offline-urls.txt
                      (Google Fonts CSS: the font files inside it are fetched too). A URL that can't be downloaded is skipped, never fatal.
WebShell.java answers from this copy whenever the phone has no internet (or the live page fails to load).
"""
import json, os, re, shutil, sys, urllib.request

UA = "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Mobile Safari/537.36"
SKIP_DIRS = {"android", ".git", "node_modules"}
SKIP_FILES = {"CLAUDE.md", "README.md", "SETUP.md"}


def get(url):
    req = urllib.request.Request(url, headers={"User-Agent": UA})
    with urllib.request.urlopen(req, timeout=60) as r:
        return r.read(), r.headers.get_content_type()


def main(app):
    out = os.path.join(app, "android/app/src/main/assets/web-bundle")
    shutil.rmtree(out, ignore_errors=True)
    site = os.path.join(out, "site")
    shutil.copytree(app, site, ignore=lambda d, names: [n for n in names if n in SKIP_DIRS or n in SKIP_FILES])
    shutil.copytree("shared/web", os.path.join(out, "shared/web"))

    urls, ext, done = [], {}, set()
    lst = os.path.join(app, "android/offline-urls.txt")
    if os.path.exists(lst):
        urls = [l.strip() for l in open(lst, encoding="utf-8") if l.strip() and not l.startswith("#")]
    os.makedirs(os.path.join(out, "ext"), exist_ok=True)
    while urls:
        u = urls.pop(0)
        if u in done:
            continue
        done.add(u)
        try:
            body, mime = get(u)
        except Exception as e:  # offline extras are a bonus: never fail the build for one
            print("skip", u, e)
            continue
        if mime == "text/css":  # Google Fonts: also take the font files it points to
            urls += re.findall(r"url\((https://[^)]+)\)", body.decode("utf-8", "replace"))
        if mime in ("text/plain", "application/octet-stream") and u.endswith(".js"):
            mime = "text/javascript"
        name = str(len(ext))
        with open(os.path.join(out, "ext", name), "wb") as f:
            f.write(body)
        ext[u] = [name, mime]
        print("ok  ", u, mime, len(body))
    with open(os.path.join(out, "ext.json"), "w", encoding="utf-8") as f:
        json.dump(ext, f, ensure_ascii=False)
    n = sum(len(fs) for _, _, fs in os.walk(out))
    print(f"web-bundle for {app}: {n} files")


if __name__ == "__main__":
    main(sys.argv[1].rstrip("/"))
