#!/usr/bin/env bash
# Prints the GitHub release notes for <version>: its CHANGELOG.md section and how to install
# it. Fails if CHANGELOG.md has no section for the version, so the Release workflow stops
# before publishing anything.
#
#   scripts/release-notes.sh <version>
set -euo pipefail

root="$(cd "$(dirname "$0")/.." && pwd)"
version="${1:?usage: scripts/release-notes.sh <version>}"

# The lines after "## [<version>]" up to the next heading of that level or the link
# references at the bottom, without surrounding blank lines.
section="$(awk -v heading="## [$version]" '
  index($0, heading) == 1 { found = 1; next }
  found && (/^## / || /^\[[^]]+\]: /) { exit }
  found { print }
' "$root/CHANGELOG.md" | sed -e '/./,$!d')"
if [[ -z "$section" ]]; then
  echo "CHANGELOG.md has no \"## [$version]\" section with notes" >&2
  exit 1
fi

printf '%s\n' "$section"
printf '\n## Install\n\nNeeds Node 24 or later. Download **enshrouded-save-%s.tgz** below, then:\n\n```sh\nnpm install -g enshrouded-save-%s.tgz   # the command\nnpm install enshrouded-save-%s.tgz      # or the library, in a project\n```\n\nOr install straight from its address: https://github.com/Kombuchelada/enshrouded-save/releases/download/v%s/enshrouded-save-%s.tgz\n' "$version" "$version" "$version" "$version" "$version"
