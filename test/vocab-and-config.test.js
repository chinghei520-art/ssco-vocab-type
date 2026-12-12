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
  assert.equal(json.length, 80);
  const units = [];
  for (const item of json) {
    if (!units.includes(item.unit)) units.push(item.unit);
  }
  assert.equal(units.length, 20);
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
    "EAL101-UE-2026-11-28",
    "Stage3-Interview-UE-2026-12-07",
    "EAL004-UE-2026-12-07",
    "HKTS074-OA",
    "HKTS038-LocalInCharge"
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

function clozeText(card) {
  return card.words.map((word) => (word.en == null ? "_____" : word.en)).reduce((text, token) => {
    if (!text) return token;
    if (token === "." || token === ",") return text + token;
    return text + " " + token;
  }, "");
}

test("2026-12-07 interview and platform cards accept only the approved answers", function () {
  const json = JSON.parse(fs.readFileSync(path.join(root, "vocab.json"), "utf8"));
  const prior = json.slice(0, 72);
  const appropriate = json[72];
  const relevant = json[73];
  const congestion = json[74];
  assert.equal(json.length, 80);
  assert.equal(prior.length, 72);
  assert.equal(prior.some((item) => (
    item.unit === "Stage3-Interview-UE-2026-12-07" || item.unit === "EAL004-UE-2026-12-07"
  )), false);
  assert.equal(prior[71].unit, "EAL101-UE-2026-11-28");
  assert.deepEqual(prior[71].answers, ["obstruction", "Obstruction"]);
  assert.equal(json.filter((item) => item.answers.includes("stated")).length, 1);

  const cards = [
    {
      card: appropriate,
      unit: "Stage3-Interview-UE-2026-12-07",
      zh: "視情況／適當地（提供急救）",
      cloze: "I would provide first aid as _____.",
      blankIndex: 6,
      answers: ["appropriate", "Appropriate"],
      ens: ["I", "would", "provide", "first", "aid", "as", null, "."]
    },
    {
      card: relevant,
      unit: "Stage3-Interview-UE-2026-12-07",
      zh: "相關（資料）",
      cloze: "I would also check whether he has any further request and record the _____ information.",
      blankIndex: 13,
      answers: ["relevant", "Relevant"],
      ens: ["I", "would", "also", "check", "whether", "he", "has", "any", "further", "request", "and", "record", "the", null, "information."]
    },
    {
      card: congestion,
      unit: "EAL004-UE-2026-12-07",
      zh: "擠迫（月台人多）",
      cloze: "Station controllers of strategic locations shall inform the Traffic Controller of any _____ on platforms.",
      blankIndex: 12,
      answers: ["congestion", "Congestion"],
      ens: ["Station", "controllers", "of", "strategic", "locations", "shall", "inform", "the", "Traffic", "Controller", "of", "any", null, "on", "platforms."]
    }
  ];

  assert.equal(appropriate.unit, relevant.unit);
  assert.equal(json.indexOf(relevant), json.indexOf(appropriate) + 1);
  const { isCorrect } = appAnswerChecker();
  const banned = ["from", "Rotem", "rotem", "appropriately", "Appropriately", "relevance", "Relevance", "congestions", "Congestions", "statue", "stated"];

  for (const spec of cards) {
    const card = spec.card;
    assert.equal(card.unit, spec.unit);
    assert.equal(card.zh, spec.zh);
    assert.equal(card.blankIndex, spec.blankIndex);
    assert.deepEqual(card.answers, spec.answers);
    assert.equal(Object.prototype.hasOwnProperty.call(card, "gloss"), false);
    assert.equal(clozeText(card), spec.cloze);
    assert.deepEqual(card.words.map((word) => word.en), spec.ens);
    assert.equal(card.words.filter((word) => word.en == null).length, 1);
    assert.equal(card.words[spec.blankIndex].en, null);
    assert.equal(card.words[spec.blankIndex].gloss, spec.zh);
    card.words.forEach((word, index) => {
      if (index !== spec.blankIndex) assert.equal(word.gloss, "");
    });
    for (const answer of spec.answers) {
      assert.equal(new RegExp(answer, "i").test(card.zh), false, answer);
      assert.equal(new RegExp(answer, "i").test(card.words[spec.blankIndex].gloss), false, answer);
    }
    for (const accepted of spec.answers) {
      assert.equal(isCorrect(accepted, card.answers), true, accepted);
    }
    for (const rejected of banned) {
      assert.equal(card.answers.includes(rejected), false, rejected);
      assert.equal(isCorrect(rejected, card.answers), false, rejected);
    }
  }

  assert.equal(appropriate.words[appropriate.words.length - 1].en, ".");
  assert.equal(relevant.words[relevant.words.length - 1].en, "information.");
  assert.equal(congestion.words[congestion.words.length - 1].en, "platforms.");
  assert.equal(congestion.words[8].en, "Traffic");
  assert.equal(congestion.words[9].en, "Controller");
});

test("appended EAL004 cards accept strategic, Chief Controller, and implemented", function () {
  const json = JSON.parse(fs.readFileSync(path.join(root, "vocab.json"), "utf8"));
  assert.equal(json.length, 80);
  const cards = [
    {
      card: json[75],
      unit: "EAL004-UE-2026-12-07",
      zh: "策略（地點）",
      cloze: "Station controllers of the following _____ locations shall inform the Traffic Controller of any congestion on platforms.",
      blankIndex: 5,
      answers: ["strategic", "Strategic"]
    },
    {
      card: json[76],
      unit: "EAL004-UE-2026-12-07",
      zh: "OCC 入面負責決定 Control Plan 嘅職位。",
      cloze: "Subject to the decision of the _____ in OCC, Control Plan A and Control Plan B may be implemented in EAL subject to the crowding conditions of the above stations.",
      blankIndex: 6,
      answers: ["Chief Controller"]
    },
    {
      card: json[77],
      unit: "EAL004-UE-2026-12-07",
      zh: "實施（過去分詞）",
      cloze: "Subject to the decision of the Chief Controller in OCC, Control Plan A and Control Plan B may be _____ in EAL subject to the crowding conditions of the above stations.",
      blankIndex: 19,
      answers: ["implemented", "Implemented"]
    }
  ];

  const { isCorrect } = appAnswerChecker();
  for (const spec of cards) {
    const card = spec.card;
    assert.equal(card.unit, spec.unit);
    assert.equal(card.zh, spec.zh);
    assert.equal(card.blankIndex, spec.blankIndex);
    assert.deepEqual(card.answers, spec.answers);
    assert.equal(clozeText(card), spec.cloze);
    assert.equal(card.words.filter((word) => word.en == null).length, 1);
    assert.equal(card.words[spec.blankIndex].en, null);
    assert.equal(card.words[spec.blankIndex].gloss, spec.zh);
    card.words.forEach((word, index) => {
      if (index !== spec.blankIndex) assert.equal(word.gloss, "");
    });
    assert.equal(card.answers.includes("from"), false);
    assert.equal(card.answers.includes("Rotem"), false);
    for (const accepted of spec.answers) {
      assert.equal(isCorrect(accepted, card.answers), true, accepted);
    }
    for (const rejected of ["from", "Rotem"]) {
      assert.equal(isCorrect(rejected, card.answers), false, rejected);
    }
  }

  assert.equal(json[77].answers.includes("implement"), false);
  assert.equal(isCorrect("implement", json[77].answers), false);

  const chiefBlank = json[76].words[json[76].blankIndex];
  assert.equal(chiefBlank.en, null);
  assert.equal(new RegExp("Chief Controller", "i").test(json[76].zh), false);
  assert.equal(new RegExp("Chief Controller", "i").test(chiefBlank.gloss), false);
});

test("appended HKTS074-OA card accepts only delegate and Delegate", function () {
  const json = JSON.parse(fs.readFileSync(path.join(root, "vocab.json"), "utf8"));
  assert.equal(json.length, 80);
  const card = json[78];
  assert.equal(card.unit, "HKTS074-OA");
  assert.equal(card.zh, "指定代表");
  assert.equal(card.blankIndex, 15);
  assert.deepEqual(card.answers, ["delegate", "Delegate"]);
  assert.equal(
    clozeText(card),
    "Station OA equipment data and input must be verified by the Station Landlord or his/her _____."
  );
  assert.equal(card.words.filter((word) => word.en == null).length, 1);
  assert.equal(card.words[15].en, null);
  assert.equal(card.words[15].gloss, "指定代表");
  card.words.forEach((word, index) => {
    if (index !== card.blankIndex) assert.equal(word.gloss, "");
  });
  assert.equal(/delegate/i.test(card.zh), false);
  assert.equal(/delegate/i.test(card.words[15].gloss), false);
  for (const banned of ["delegated", "consensus", "from", "Rotem"]) {
    assert.equal(card.answers.includes(banned), false, banned);
  }

  const { isCorrect } = appAnswerChecker();
  for (const accepted of ["delegate", "Delegate"]) {
    assert.equal(isCorrect(accepted, card.answers), true, accepted);
  }
  for (const rejected of ["delegated", "Delegated", "DELEGATED", "consensus", "from", "Rotem"]) {
    assert.equal(isCorrect(rejected, card.answers), false, rejected);
  }
});

test("appended HKTS038-LocalInCharge card accepts only consensus and Consensus", function () {
  const json = JSON.parse(fs.readFileSync(path.join(root, "vocab.json"), "utf8"));
  assert.equal(json.length, 80);
  assert.equal(json[78].unit, "HKTS074-OA");
  assert.deepEqual(json[78].answers, ["delegate", "Delegate"]);
  const card = json[79];
  assert.equal(card.unit, "HKTS038-LocalInCharge");
  assert.equal(card.zh, "共識");
  assert.equal(card.blankIndex, 8);
  assert.deepEqual(card.answers, ["consensus", "Consensus"]);
  assert.equal(
    clozeText(card),
    "The Duty SC and TC will reach a _____ to identify a Station Local In-Charge."
  );
  assert.deepEqual(card.words.map((word) => word.en), [
    "The", "Duty", "SC", "and", "TC", "will", "reach", "a", null,
    "to", "identify", "a", "Station", "Local", "In-Charge."
  ]);
  assert.equal(card.words.filter((word) => word.en == null).length, 1);
  assert.equal(card.words[8].en, null);
  assert.equal(card.words[8].gloss, "共識");
  assert.equal(/consensus/i.test(card.zh), false);
  assert.equal(/consensus/i.test(card.words[8].gloss), false);
  card.words.forEach((word, index) => {
    if (index !== card.blankIndex) assert.equal(word.gloss, "");
  });
  assert.equal(json.filter((item) => item.answers.some((answer) => answer.toLowerCase() === "consensus")).length, 1);
  for (const banned of ["from", "Rotem", "rotem"]) {
    assert.equal(card.answers.includes(banned), false, banned);
    assert.equal(json.some((item) => item.answers.includes(banned)), false, banned);
  }

  const { isCorrect } = appAnswerChecker();
  for (const accepted of ["consensus", "Consensus"]) {
    assert.equal(isCorrect(accepted, card.answers), true, accepted);
  }
  for (const rejected of ["from", "Rotem", "rotem", "delegate", "consensuses"]) {
    assert.equal(isCorrect(rejected, card.answers), false, rejected);
  }
});
