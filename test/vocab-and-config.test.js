"use strict";

const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const sync = require("../history-sync.js");

const root = path.join(__dirname, "..");

test("bundled vocab.js matches vocab.json and deleted units stay deleted", function () {
  const json = JSON.parse(fs.readFileSync(path.join(root, "vocab.json"), "utf8"));
  const js = fs.readFileSync(path.join(root, "vocab.js"), "utf8");
  const context = { window: {} };
  vm.runInNewContext(js, context);
  assert.deepEqual(JSON.parse(JSON.stringify(context.window.SSCO_ITEMS)), json);
  assert.equal(json.length, 72);
  const units = [];
  for (const item of json) {
    if (!units.includes(item.unit)) units.push(item.unit);
  }
  assert.equal(units.length, 16);
  assert.deepEqual(units, [
    "Station Ops / Service English",
    "OP295A-UE-2026-11-01",
    "EAL021-UE-2026-11-03",
    "DailyLOG-UE-2026-11-04",
    "Serious-Injury-UE-2026-11-04",
    "DailyLOG-UE-2026-11-05",
    "Stage3-CCTV-UE-2026-11-06",
    "Stage3-CCTV-UE-2026-11-06b",
    "Stage3-CCTV-UE-2026-11-11",
    "Stage3-CCTV-UE-2026-11-11b",
    "SMO-2C6.8",
    "EAL018",
    "EAL037-UE-2026-11-17",
    "EAL036-UE-2026-11-17",
    "DailyLOG-UE-2026-11-19",
    "EAL101-UE-2026-11-28"
  ]);
  const blob = js + "\n" + JSON.stringify(json);
  for (const gone of [
    "Point Secure (EAL/118)",
    "EAL022-spell-2026-10-22",
    "Injury-Severity-2026-11-02",
    "Track Access (EAL/014)"
  ]) {
    assert.equal(blob.includes(gone), false, gone);
  }
});

test("committed firebase config is the public web config and not a service account", function () {
  const src = fs.readFileSync(path.join(root, "firebase-config.js"), "utf8");
  assert.doesNotMatch(src, /private_key|BEGIN PRIVATE KEY|client_secret|service_account/i);
  const context = { window: {} };
  vm.runInNewContext(src, context);
  const cfg = context.window.SSCO_FIREBASE_CONFIG;
  assert.equal(sync.inspectConfig(cfg).ok, true);
  assert.equal(cfg.projectId, "ssco-vocab");
  assert.equal(cfg.authDomain, "ssco-vocab.firebaseapp.com");
  assert.equal(cfg.messagingSenderId, "824416630235");
  assert.equal(cfg.appId, "1:824416630235:web:dcb6ea98d5262a10daa3fe");
  assert.equal(cfg.storageBucket, "ssco-vocab.firebasestorage.app");
  assert.match(cfg.apiKey, /^AIza[0-9A-Za-z_-]{30,}$/);
});

test("shell version is v2.3 in the page shell", function () {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const version = fs.readFileSync(path.join(root, "VERSION"), "utf8");
  assert.match(html, /data-app-ver="2\.3"/);
  assert.match(html, /<title>SSCO Vocab v2\.3<\/title>/);
  assert.match(html, /class="app-ver">v2\.3</);
  assert.match(version, /^v2\.3 — /);
  assert.equal(html.includes("ssco-vocab-attempt-log-v1"), true);
  assert.equal(html.includes("ssco-vocab-items-v1"), true);
  assert.equal(html.includes("ssco-vocab-session-v1"), true);
});

function appAnswerChecker() {
  const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
  const start = html.indexOf("    function normalize(s) {");
  const end = html.indexOf("    function updateProgress() {");
  assert.ok(start > 0 && end > start);
  const context = {};
  vm.runInNewContext(
    html.slice(start, end) + "\nthis.normalize = normalize;\nthis.isCorrect = isCorrect;\n",
    context
  );
  return context;
}

test("DailyLOG stated card accepts only stated/Stated and rejects statue", function () {
  const json = JSON.parse(fs.readFileSync(path.join(root, "vocab.json"), "utf8"));
  const causedIndex = json.findIndex((item) => (
    item.unit === "DailyLOG-UE-2026-11-19" && item.answers[0] === "caused"
  ));
  const caused = json[causedIndex];
  const card = json[causedIndex + 1];
  const laterDaily = json.findIndex((item, index) => (
    index > causedIndex + 1 && item.unit === "DailyLOG-UE-2026-11-19"
  ));
  assert.equal(causedIndex >= 0, true);
  assert.equal(laterDaily, -1);
  assert.deepEqual(caused.answers, ["caused", "Caused"]);
  assert.equal(caused.words.some((word) => word.en === "stated"), true);
  assert.equal(card.unit, "DailyLOG-UE-2026-11-19");
  assert.equal(card.zh, "表示／述稱（過去式；唔係 statue）。");
  assert.equal(card.blankIndex, 3);
  assert.deepEqual(card.answers, ["stated", "Stated"]);
  assert.equal(card.words.map((word) => (word.en == null ? "_____" : word.en)).join(" "),
    "A female passenger _____ that the incident had occurred in the 2nd car.");
  assert.equal(card.words[3].en, null);
  assert.equal(card.words[3].gloss, "表示／述稱（過去式；唔係 statue）");
  assert.equal(card.words[4].en, "that");
  assert.equal(card.words[card.words.length - 1].en, "car.");
  assert.equal(card.words.filter((word) => word.en == null).length, 1);
  card.words.forEach((word, index) => {
    if (index !== card.blankIndex) assert.equal(word.gloss, "");
  });
  assert.equal(/stated/i.test(card.zh), false);
  assert.equal(/stated/i.test(card.words[3].gloss), false);
  assert.equal(card.answers.includes("statue"), false);
  assert.equal(card.answers.includes("from"), false);
  assert.equal(json.filter((item) => item.answers.includes("stated")).length, 1);

  const { isCorrect } = appAnswerChecker();
  for (const accepted of ["stated", "Stated"]) {
    assert.equal(isCorrect(accepted, card.answers), true, accepted);
  }
  for (const rejected of ["statue", "Statue", "STATUE", "from", "state", "status", "stated from"]) {
    assert.equal(isCorrect(rejected, card.answers), false, rejected);
  }
});
