#!/bin/sh
# Rebuilds the PDF from index.html with Microsoft Edge. Needs internet for the fonts.
cd "$(dirname "$0")" || exit 1
D="$(cygpath -m "$PWD")"
E="/c/Program Files (x86)/Microsoft/Edge/Application/msedge.exe"
U="$(cygpath -m "${TEMP:-/tmp}")/anivault-edge-$$"
rm -f ../AniVault-UI-Kit.pdf
"$E" --headless --allow-file-access-from-files --disable-gpu --user-data-dir="$U" --virtual-time-budget=20000 --no-pdf-header-footer --print-to-pdf="$D/../AniVault-UI-Kit.pdf" "file:///$D/index.html"
# Edge returns before the file is written, so wait for it
i=0; while [ ! -s ../AniVault-UI-Kit.pdf ] && [ $i -lt 90 ]; do sleep 1; i=$((i+1)); done; sleep 2
ls -la ../AniVault-UI-Kit.pdf
