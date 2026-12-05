# Repo notes for Claude

This repo is Ahmed Amgad's GitHub Pages site. Several apps live here, each built in its own chat:

- `training/` — **HSE Training Tracker**. Before working on it, read `training/CLAUDE.md` (full handoff notes).
- `touchlock/` — **Touch Lock** Android app (APK built by CI). Read `touchlock/CLAUDE.md` first.
- `powerlock/` — **Power Lock** Android app (power menu needs PIN; APK built by CI). Read `powerlock/CLAUDE.md` first.
- Other folders (`rehla/`, `souq/`, `souq-el-mantka/`, root portfolio files) belong to other apps/chats; leave them alone unless asked.

Publishing: GitHub Pages serves `main`. Always `git fetch origin main && git merge origin/main` before pushing, because other chats push there too.
