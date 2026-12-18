#!/bin/sh
# Install Almanac, the GNOME Shell extension, for the current user:
#
#   curl -fsSL https://sandbranch.github.io/almanac-gnome-shell-extension/install.sh | sh
#
# Downloads the latest release from GitHub, installs it with gnome-extensions,
# and turns it on from the next login. Nothing needs root. To remove it:
#   gnome-extensions uninstall almanac@sandbranch.github.io
set -eu

uuid=almanac@sandbranch.github.io
repo=sandbranch/almanac-gnome-shell-extension

say() { printf '%s\n' "$*"; }
fail() { say "Almanac: $*" >&2; exit 1; }

command -v gnome-extensions >/dev/null 2>&1 ||
    fail "gnome-extensions was not found. Almanac needs GNOME Shell 50."
command -v curl >/dev/null 2>&1 || fail "curl was not found."

shell=$(gnome-shell --version 2>/dev/null | grep -o '[0-9][0-9]*' | head -1 || true)
case "$shell" in
    50) ;;
    "") say "Could not tell which GNOME Shell this is; installing anyway." ;;
    *) fail "this is GNOME Shell $shell, and Almanac needs GNOME Shell 50." ;;
esac

url=$(curl -fsSL "https://api.github.com/repos/$repo/releases/latest" |
    grep -o '"browser_download_url": *"[^"]*\.shell-extension\.zip"' |
    head -1 | sed 's/.*"\(https[^"]*\)"/\1/')
[ -n "$url" ] || fail "could not find the latest release on GitHub."

dir=$(mktemp -d)
trap 'rm -rf "$dir"' EXIT
say "Downloading ${url##*/}"
curl -fsSL -o "$dir/almanac.shell-extension.zip" "$url"
gnome-extensions install --force "$dir/almanac.shell-extension.zip"

# gnome-extensions enable only knows extensions the running shell has loaded,
# and a new one is loaded at the next login. Adding it to the enabled list
# directly is what enable does, and works now.
enabled=$(gsettings get org.gnome.shell enabled-extensions)
case "$enabled" in
    *"'$uuid'"*) ;;
    "@as []"|"[]") gsettings set org.gnome.shell enabled-extensions "['$uuid']" ;;
    *) gsettings set org.gnome.shell enabled-extensions "${enabled%]}, '$uuid']" ;;
esac

say ""
say "Almanac is installed. Log out and back in, then click the clock in the top bar."
