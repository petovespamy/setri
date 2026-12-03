#!/usr/bin/env bash
# Uloží zmeny v data/ do repozitára (ak nejaké sú).
set -e
git config user.name "setri-bot"
git config user.email "setri-bot@users.noreply.github.com"
git add data
git diff --cached --quiet || git commit -m "Aktualizácia letákov"
git pull --rebase --autostash
git push
