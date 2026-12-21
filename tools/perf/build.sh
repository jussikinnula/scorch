#!/bin/bash
# build.sh <out dir> [<source dir>]: a production build of the game with the page of the bench (bench.html) beside
# it, made from a copy of the source, so that the working copy is not touched. The source is this working copy by
# default; give another (e.g. `git worktree add /tmp/old 0.123.0`) to measure an older version. With MINIFY=false the
# build is not minified, for the profiler (prof.mjs).
set -e
HERE=$(cd "$(dirname "$0")" && pwd)
REPO=$(cd "$HERE/../.." && pwd)
OUT=$(mkdir -p "$1" && cd "$1" && pwd)
SRC=$(cd "${2:-$REPO}" && pwd)
COPY=$(mktemp -d)
# The link to node_modules is taken away first, so that removing the copy does not reach into the real one
trap 'node -e "fs.rmSync(process.argv[1], { force: true })" "$COPY/node_modules"; rm -rf "$COPY"' EXIT
# tar rather than rsync, which Git Bash on Windows does not have
tar -C "$SRC" --exclude ./node_modules --exclude ./dist --exclude ./.git --exclude ./.claude -cf - . | tar -C "$COPY" -xf -
# An older version has no bench of its own: this one's is used
mkdir -p "$COPY/tools/perf" && cp "$HERE"/bench.html "$HERE"/bench.tsx "$HERE"/stress.worker.ts "$HERE"/scenes.ts "$COPY/tools/perf/"
cp "$HERE/bench.html" "$COPY/client/bench.html"
# A link made by Node: a junction on Windows, where ln -s of Git Bash would copy the folder
node -e "fs.symlinkSync(process.argv[1], process.argv[2], 'junction')" "$REPO/node_modules" "$COPY/node_modules"
cd "$COPY"
# The bench is another page of the build, beside the game. The first form is that of the config since the pages of
# text (0.152.0), the second that of older versions
sed -i.bak -e 's#main: page("index.html"),#main: page("index.html"), bench: page("bench.html"),#' \
  -e 's#main: fileURLToPath(new URL("./client/index.html", import.meta.url)),#main: fileURLToPath(new URL("./client/index.html", import.meta.url)), bench: fileURLToPath(new URL("./client/bench.html", import.meta.url)),#' vite.config.mts
grep -q "bench:" vite.config.mts || { echo "build.sh: the bench page could not be added to vite.config.mts" >&2; exit 1; }
npx vite build --outDir "$OUT" --emptyOutDir ${MINIFY:+--minify $MINIFY} 2>&1 | grep -v "^\.\./" | tail -5
