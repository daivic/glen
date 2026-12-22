import { test } from "node:test";
import assert from "node:assert/strict";
import {
  SEARCH_THRESHOLD,
  filterProperties,
  findTypeaheadMatch,
  isPrintableKey,
  resolveHighlightedIndex,
  stepHighlightedIndex,
} from "./propertyDropdown.js";

test("filterProperties handles case-insensitive substring matching and empty queries", () => {
  const portfolio = [
    "Oakridge Apartments",
    "Cedar Court",
    "Maple Terrace",
    "Pineview Lofts",
  ];
  assert.deepEqual(filterProperties(portfolio, ""), portfolio);
  assert.deepEqual(filterProperties(portfolio, "   "), portfolio);
  assert.deepEqual(filterProperties(portfolio, "cedar"), ["Cedar Court"]);
  assert.deepEqual(filterProperties(portfolio, "LOFTS"), ["Pineview Lofts"]);
  assert.deepEqual(filterProperties(portfolio, "nonexistent"), []);
});

test("findTypeaheadMatch prefers prefix matches from current position and falls back to substring", () => {
  const portfolio = [
    "Alder Court",
    "Birch Terrace",
    "Cedar House",
    "Crestview Manor",
    "Oakridge",
  ];
  assert.equal(findTypeaheadMatch(portfolio, "c", -1), 2);
  assert.equal(findTypeaheadMatch(portfolio, "c", 2), 3);
  assert.equal(findTypeaheadMatch(portfolio, "cr", -1), 3);
  assert.equal(findTypeaheadMatch(portfolio, "ridge", -1), 4);
  assert.equal(findTypeaheadMatch(portfolio, "zzz", -1), -1);
});

test("resolveHighlightedIndex selects top match when filtering and active value otherwise", () => {
  const portfolio = Array.from({ length: 60 }, (_, i) => `Complex ${i + 1}`);
  assert.equal(SEARCH_THRESHOLD <= portfolio.length, true);
  assert.equal(resolveHighlightedIndex(portfolio, "Complex 42", ""), 41);
  assert.equal(resolveHighlightedIndex(portfolio, "Unknown", ""), 0);
  assert.equal(resolveHighlightedIndex(["Complex 42", "Complex 43"], "Complex 43", "4"), 0);
  assert.equal(resolveHighlightedIndex([], "Complex 1", "zzz"), -1);
});

test("stepHighlightedIndex clamps ArrowDown/ArrowUp and jumps on Home/End", () => {
  assert.equal(stepHighlightedIndex(0, "ArrowDown", 5), 1);
  assert.equal(stepHighlightedIndex(4, "ArrowDown", 5), 4);
  assert.equal(stepHighlightedIndex(2, "ArrowUp", 5), 1);
  assert.equal(stepHighlightedIndex(0, "ArrowUp", 5), 0);
  assert.equal(stepHighlightedIndex(3, "Home", 5), 0);
  assert.equal(stepHighlightedIndex(1, "End", 5), 4);
  assert.equal(stepHighlightedIndex(1, "Enter", 5), null);
  assert.equal(stepHighlightedIndex(0, "ArrowDown", 0), null);
});

test("isPrintableKey accepts printable characters and ignores modifiers and space", () => {
  assert.equal(isPrintableKey({ key: "a" }), true);
  assert.equal(isPrintableKey({ key: "5" }), true);
  assert.equal(isPrintableKey({ key: " " }), false);
  assert.equal(isPrintableKey({ key: "Enter" }), false);
  assert.equal(isPrintableKey({ key: "a", ctrlKey: true }), false);
  assert.equal(isPrintableKey({ key: "a", metaKey: true }), false);
  assert.equal(isPrintableKey({ key: "a", altKey: true }), false);
});
