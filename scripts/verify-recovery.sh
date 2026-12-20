#!/usr/bin/env bash
set -euo pipefail
source_count="$(find src -type f | wc -l | tr -d ' ')"
worker_count="$(find recovery/worker-export/shariaearn -type f | wc -l | tr -d ' ')"
printf 'Recovered source files: %s\nWorker export files: %s\n' "$source_count" "$worker_count"
test "$source_count" = "95"
test "$worker_count" = "271"
