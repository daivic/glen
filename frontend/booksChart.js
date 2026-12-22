export const INCOME_KINDS = ["Rent", "Assistance", "Other income"];
export const EXPENSE_KINDS = ["Expense", "Bank fee"];
export const DEPOSIT_KINDS = ["Deposit", "Deposit refund"];
export const OTHER_GROUP_ID = "__other__";

export const cents = (n) => Math.round(Number(n) * 100);

export function truncateLabel(text, maxLen = 16) {
  const s = String(text || "");
  if (s.length <= maxLen) return s;
  return s.slice(0, Math.max(1, maxLen - 1)).trimEnd() + "…";
}

export function buildBooksGroupResolver({
  groups = [],
  complexes = [],
  properties = [],
} = {}) {
  const groupsByProp = new Map(groups.map((g) => [g.property_id, g]));
  const complexesById = new Map(complexes.map((c) => [c.id, c]));
  const propsById = new Map(properties.map((p) => [p.property_id, p]));

  return function resolveEntryGroup(entry, { byComplex = true, prop } = {}) {
    if (!byComplex) {
      const kind = entry.kind || "Other";
      return {
        id: "kind:" + kind,
        rawId: kind,
        baseLabel: kind,
        kind: "kind",
        detail: "",
      };
    }

    const g = groupsByProp.get(entry.property_id);
    if (g && g.complex_id != null && g.complex_id !== "") {
      const c = complexesById.get(g.complex_id);
      const rawId = String(g.complex_id);
      return {
        id: "complex:" + rawId,
        rawId,
        baseLabel: c?.building || g.building || "Other",
        kind: "complex",
        detail: c?.address || "",
      };
    }

    const p =
      propsById.get(entry.property_id) ||
      (typeof prop === "function" ? prop(entry) : null) ||
      {};
    const rawId =
      entry.property_id != null && entry.property_id !== ""
        ? String(entry.property_id)
        : "unknown";
    return {
      id: "unit:" + rawId,
      rawId,
      baseLabel: p.name || "Other",
      kind: "unit",
      detail: p.address_line1 || "",
    };
  };
}

function disambiguateGroups(groups) {
  const labelCounts = new Map();
  for (const g of groups) {
    labelCounts.set(g.baseLabel, (labelCounts.get(g.baseLabel) || 0) + 1);
  }

  const firstPass = groups.map((g) => {
    if (labelCounts.get(g.baseLabel) <= 1) {
      return { ...g, label: g.baseLabel };
    }
    if (g.detail && g.detail !== g.baseLabel) {
      return { ...g, label: `${g.baseLabel} · ${g.detail}` };
    }
    if (g.kind === "complex") {
      return { ...g, label: `${g.baseLabel} (Complex)` };
    }
    if (g.kind === "unit") {
      return { ...g, label: `${g.baseLabel} (Unit)` };
    }
    return { ...g, label: g.baseLabel };
  });

  const secondCounts = new Map();
  for (const g of firstPass) {
    secondCounts.set(g.label, (secondCounts.get(g.label) || 0) + 1);
  }

  return firstPass.map((g) => {
    if (secondCounts.get(g.label) <= 1) return g;
    return { ...g, label: `${g.baseLabel} (${g.rawId})` };
  });
}

export function summarizeBooksCashFlow({
  rows = [],
  data = {},
  prop,
  byComplex = true,
  maxBars = 8,
  maxLabelLen = 16,
} = {}) {
  const resolveEntryGroup = buildBooksGroupResolver({
    groups: data.groups || [],
    complexes: data.complexes || [],
    properties: data.properties || [],
  });
  const resolveGroup = (entry) => resolveEntryGroup(entry, { byComplex, prop });

  const groupMap = new Map();
  for (const e of rows) {
    const info = resolveGroup(e);
    const cur = groupMap.get(info.id) || {
      ...info,
      inflowCents: 0,
      outflowCents: 0,
      count: 0,
    };
    const amt = cents(e.amount);
    if (amt > 0) cur.inflowCents += amt;
    else if (amt < 0) cur.outflowCents += -amt;
    cur.count += 1;
    groupMap.set(info.id, cur);
  }

  const disambiguated = disambiguateGroups([...groupMap.values()]);
  const summaryGroups = disambiguated
    .map((g) => ({
      id: g.id,
      label: g.label,
      inflow: g.inflowCents / 100,
      outflow: g.outflowCents / 100,
      inflowCents: g.inflowCents,
      outflowCents: g.outflowCents,
      count: g.count,
    }))
    .sort(
      (a, b) =>
        b.inflowCents +
          b.outflowCents -
          (a.inflowCents + a.outflowCents) ||
        a.label.localeCompare(b.label) ||
        a.id.localeCompare(b.id),
    );

  const hasInflow = summaryGroups.some((g) => g.inflowCents > 0);
  const hasOutflow = summaryGroups.some((g) => g.outflowCents > 0);
  const hasChartData = hasInflow || hasOutflow;

  const cap = Math.max(2, maxBars);
  let chartGroups;
  let otherGroup = null;
  if (summaryGroups.length <= cap) {
    chartGroups = summaryGroups.map((g) => ({
      ...g,
      shortLabel: truncateLabel(g.label, maxLabelLen),
      isOther: false,
      memberIds: [g.id],
    }));
  } else {
    const head = summaryGroups.slice(0, cap - 1);
    const tail = summaryGroups.slice(cap - 1);
    const otherInflowCents = tail.reduce((s, g) => s + g.inflowCents, 0);
    const otherOutflowCents = tail.reduce((s, g) => s + g.outflowCents, 0);
    const otherCount = tail.reduce((s, g) => s + g.count, 0);
    const otherLabel = `Other (${tail.length})`;
    otherGroup = {
      id: OTHER_GROUP_ID,
      label: otherLabel,
      shortLabel: otherLabel,
      inflow: otherInflowCents / 100,
      outflow: otherOutflowCents / 100,
      inflowCents: otherInflowCents,
      outflowCents: otherOutflowCents,
      count: otherCount,
      isOther: true,
      memberIds: tail.map((g) => g.id),
    };
    chartGroups = [
      ...head.map((g) => ({
        ...g,
        shortLabel: truncateLabel(g.label, maxLabelLen),
        isOther: false,
        memberIds: [g.id],
      })),
      otherGroup,
    ];
  }

  return {
    summaryGroups,
    chartGroups,
    otherGroup,
    hasInflow,
    hasOutflow,
    hasChartData,
    resolveGroup,
  };
}

export function filterBooksRows({
  rows = [],
  activeGroup = "",
  kindFilter = "all",
  otherGroup = null,
  resolveGroup,
} = {}) {
  return rows.filter((e) => {
    if (activeGroup) {
      const gid = resolveGroup(e).id;
      if (activeGroup === OTHER_GROUP_ID && otherGroup) {
        if (!otherGroup.memberIds.includes(gid)) return false;
      } else if (gid !== activeGroup) {
        return false;
      }
    }
    if (kindFilter === "income") return INCOME_KINDS.includes(e.kind);
    if (kindFilter === "expense") return EXPENSE_KINDS.includes(e.kind);
    if (kindFilter === "deposit") return DEPOSIT_KINDS.includes(e.kind);
    return true;
  });
}

export function isChartBarSelected(bar, activeGroup) {
  if (!activeGroup || !bar) return false;
  if (bar.id === activeGroup) return true;
  return Boolean(bar.isOther && bar.memberIds?.includes(activeGroup));
}

export function getBooksBarOpacity(bar, activeGroup) {
  if (!activeGroup) return 1;
  return isChartBarSelected(bar, activeGroup) ? 1 : 0.28;
}

export function booksExportScope({ period, unit, props = [] } = {}) {
  const selectedUnit = unit
    ? props.find((p) => p.property_id === unit)
    : null;
  if (unit) {
    const unitName = selectedUnit?.name || "selected unit";
    return {
      buttonText: "Export unit CSV",
      ariaLabel: `Export CSV for ${unitName} (${period})`,
      filename: `cash-book-${period}-${unit}`,
    };
  }
  return {
    buttonText: "Export month CSV",
    ariaLabel: `Export CSV for all units (${period})`,
    filename: `cash-book-${period}`,
  };
}
