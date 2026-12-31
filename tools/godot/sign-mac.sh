#!/bin/bash
# Signs the application of the native game for Mac in its place, inside out as macOS wants it: the programs of the rules
# first, and then the application, whose signature covers them and all its other files.
#
#   tools/godot/sign-mac.sh <the application> <the identity, or - for nobody>
#
# With - it tries all but the certificate: the game has to work with the hardened runtime, which notarisation needs.
set -euo pipefail

application=$1
identity=$2
options=(--force --options runtime --sign "$identity")
# Only a signature of somebody can have the time of the signing, without which it would end with the certificate
if [ "$identity" != "-" ]; then options+=(--timestamp); fi

for program in "$application"/Contents/Helpers/quickjs/*; do
  codesign "${options[@]}" --identifier "mobile.scorch.godot.$(basename "$program")" "$program"
done
codesign "${options[@]}" "$application"
codesign --verify --deep --strict --verbose "$application"
