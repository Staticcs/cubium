#!/bin/sh
# Downloads the CC0 KayKit packs at fixed versions and trims them. Skipped when the models are already here.
set -e
[ -f client/models/props.glb ] && exit 0
P=$(mktemp -d); mkdir -p client/models
get() { git init -q "$P/$1"; git -C "$P/$1" fetch -q --depth 1 "https://github.com/KayKit-Game-Assets/$2" "$3"; git -C "$P/$1" checkout -q FETCH_HEAD; }
get adv KayKit-Character-Pack-Adventures-1.0 672074b73ba276876a19e8816ecdc5241817ab47
get skel KayKit-Character-Pack-Skeletons-1.0 15b62b9bad122f72926c10fb14d622c73819fa54
get hex KayKit-Medieval-Hexagon-Pack-1.0 84fa4e91af6a88989be7c99e0891cede11f2ca38
node tools/pack-models.mjs "$P" > /dev/null
ls client/models
