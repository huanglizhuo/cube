#!/bin/sh
# Compiles the original MagicCube4D sources together with the bake tool, then
# (re)generates the puzzle data and test vectors for the Godot project.
# Needs a JDK (tested with Java 21). Add puzzles by extending the list below:
# "<schlafli>:<length>" bakes a puzzle, a trailing ":v" also writes test vectors.
set -e
cd "$(dirname "$0")"
ROOT=../..
BUILD=build

mkdir -p "$BUILD"
javac -nowarn -encoding UTF-8 -d "$BUILD" $(find "$ROOT/magiccube4d/src" src -name '*.java') 2>&1 | grep -v '^Note:' || true

java -Djava.awt.headless=true -Xmx4g -cp "$BUILD" com.superliminal.magiccube4d.Bake \
    "$ROOT/data/puzzles" "$ROOT/data/vectors" \
    "{4,3,3}:2:v" "{4,3,3}:3:v" "{4,3,3}:4:v" "{4,3,3}:5" "{4,3,3}:6" "{4,3,3}:7" \
    "{3,3,3}:2" "{3,3,3}:3:v" "{3,3,3}:4" "{3,3,3}:5" \
    "{3}x{4}:3" "{5}x{4}:3:v" "{6}x{4}:3" \
    "{3}x{3}:3" "{5}x{5}:3" "{6}x{6}:3" \
    "{5,3}x{}:3" \
    "{5,3,3}:3"
