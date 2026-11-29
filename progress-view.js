/* Display helpers for the progress table and homepage trial metric.

   Labels, sort order, today's miss list, and retired-unit marking only.
   This file does not grade reviews or change due dates. Status stays
   新卡 / 到期 / 未到期. Overdue is still 到期. A helped success is not
   labeled 獨立正確. The big count is not a mastery rate or an exam score.
*/
(function (root, factory) {
  "use strict";
  const api = factory();
  if (typeof module === "object" && module.exports) module.exports = api;
  if (root) root.SSCOProgressView = api;
})(typeof globalThis !== "undefined" ? globalThis : this, function () {
  "use strict";

  /* The sync banner owns any per-device warning. This stays empty so the
     progress table does not claim review rules are unpublished. */
  const SCOPE_NOTE = "";
  const SHOW_UNITS_DEFAULT = false;
  const DEFAULT_SORT = "status";
  const UNIT_PREF_VALUE = "1";

  const STATUS_RANK = { due: 0, new: 1, waiting: 2 };
  const RESULT_RANK = {
    "錯": 0,
    "跳過": 1,
    "睇過答案": 2,
    "用過提示": 3,
    "未有": 4,
    "獨立正確": 5
  };

  function statusLabel(status) {
    if (status === "due") return "到期";
    if (status === "waiting") return "未到期";
    return "新卡";
  }

  function unitsVisible(stored) {
    return stored === UNIT_PREF_VALUE;
  }

  function sortRows(rows, key, direction) {
    const dir = direction === "desc" ? -1 : 1;
    const list = (rows || []).slice();
    list.sort(function (a, b) {
      if (key === "due") {
        const aMissing = a.dueAt == null;
        const bMissing = b.dueAt == null;
        if (aMissing !== bMissing) return aMissing ? 1 : -1;
      }
      let cmp = 0;
      if (key === "due") cmp = (a.dueAt || 0) - (b.dueAt || 0);
      else if (key === "status") {
        const ar = STATUS_RANK[a.status] != null ? STATUS_RANK[a.status] : 9;
        const br = STATUS_RANK[b.status] != null ? STATUS_RANK[b.status] : 9;
        cmp = ar - br;
      } else if (key === "result") {
        const ar = RESULT_RANK[a.lastLabel] != null ? RESULT_RANK[a.lastLabel] : 9;
        const br = RESULT_RANK[b.lastLabel] != null ? RESULT_RANK[b.lastLabel] : 9;
        cmp = ar - br;
      } else if (key === "unit") {
        cmp = String(a.unit || "").localeCompare(String(b.unit || ""), "zh-Hant");
      } else {
        cmp = String(a.zh || "").localeCompare(String(b.zh || ""), "zh-Hant");
      }
      if (cmp !== 0) return cmp * dir;
      cmp = String(a.zh || "").localeCompare(String(b.zh || ""), "zh-Hant");
      if (cmp !== 0) return cmp;
      if (String(a.cardId || "") < String(b.cardId || "")) return -1;
      if (String(a.cardId || "") > String(b.cardId || "")) return 1;
      return 0;
    });
    return list;
  }

  function trialMetricLines(view) {
    if (!view || !view.todayIndependent) {
      return ["延遲獨立拼寫率 —（排程未載入）"];
    }
    const today = view.todayIndependent;
    return [
      "延遲獨立拼寫率 " + view.delayedCount + "/" + view.denominator + "（含未學）",
      "今日獨立首次 " + today.correct + "/" + today.total,
      "今日補救 " + view.remediationCount + "（唔算獨立）"
    ];
  }

  /* Fixed line under the large count. Not a pass mark and not the FSRS target. */
  const METRIC_DISCLAIMER = "呢個數不係掌握率，亦不係考試分；補救唔計獨立。";
  const RETIRED_UNIT_MARK = "已不在現役庫";

  /* Every miss on the caller's calendar day. A later correct attempt stays
     out of this list and does not erase earlier misses. No per-item unique
     step and no length cap — that is the separate 最近錯題 list. */
  function todayMisses(log, day) {
    const target = String(day == null ? "" : day);
    const list = [];
    const source = log || [];
    for (let i = 0; i < source.length; i++) {
      const entry = source[i];
      if (!entry || entry.ok) continue;
      if (String(entry.day == null ? "" : entry.day) !== target) continue;
      list.push(entry);
    }
    list.sort(function (a, b) {
      const dt = (Number(b.t) || 0) - (Number(a.t) || 0);
      if (dt !== 0) return dt;
      const ai = String(a.id || "");
      const bi = String(b.id || "");
      if (ai < bi) return 1;
      if (ai > bi) return -1;
      return 0;
    });
    return list;
  }

  function liveUnitSet(items) {
    const live = Object.create(null);
    const source = items || [];
    for (let i = 0; i < source.length; i++) {
      const item = source[i];
      if (item && typeof item.unit === "string" && item.unit) live[item.unit] = true;
    }
    return live;
  }

  /* retired is true when the attempt's unit is not in the current bank.
     Names are not hard-coded; pass the live SSCO_ITEMS / imported vocab. */
  function annotateUnits(rows, items) {
    const live = liveUnitSet(items);
    return (rows || []).map(function (row) {
      const unit = row && typeof row.unit === "string" ? row.unit : "";
      return Object.assign({}, row, { retired: !live[unit] });
    });
  }

  function splitUnits(rows) {
    const live = [];
    const retired = [];
    const source = rows || [];
    for (let i = 0; i < source.length; i++) {
      const row = source[i];
      if (row && row.retired) retired.push(row);
      else live.push(row);
    }
    return { live: live, retired: retired };
  }

  function groupUnitAccuracy(rows, items) {
    return splitUnits(annotateUnits(rows, items));
  }

  return {
    SCOPE_NOTE: SCOPE_NOTE,
    SHOW_UNITS_DEFAULT: SHOW_UNITS_DEFAULT,
    DEFAULT_SORT: DEFAULT_SORT,
    UNIT_PREF_VALUE: UNIT_PREF_VALUE,
    METRIC_DISCLAIMER: METRIC_DISCLAIMER,
    RETIRED_UNIT_MARK: RETIRED_UNIT_MARK,
    statusLabel: statusLabel,
    unitsVisible: unitsVisible,
    sortRows: sortRows,
    trialMetricLines: trialMetricLines,
    todayMisses: todayMisses,
    annotateUnits: annotateUnits,
    splitUnits: splitUnits,
    groupUnitAccuracy: groupUnitAccuracy
  };
});
