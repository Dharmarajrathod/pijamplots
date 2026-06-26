const ATTACHED = {
  baseline: "/api/attached/baseline",
  endline: "/api/attached/endline",
};

const DOMAINS = {
  "Design Thinking": ["Q1", "Q2", "Q3", "Q4", "Q5"],
  "Computational Thinking": ["Q6", "Q7", "Q8", "Q9", "Q10"],
  "Problem Solving": ["Q11 A", "Q11 B", "Q12", "Q13", "Q14", "Q15"],
  "Artificial Intelligence": ["Q16", "Q17", "Q18", "Q19", "Q20"],
  "Digital Citizenship": ["Q21", "Q22", "Q23", "Q24", "Q25"],
};

const DOMAIN_SHORT = {
  "Design Thinking": "DT",
  "Computational Thinking": "CT",
  "Problem Solving": "PS",
  "Artificial Intelligence": "AI",
  "Digital Citizenship": "DC",
};

const MASTERY_ORDER = ["Below Basic", "Basic", "Proficient", "Advanced"];
const QUESTIONS = Object.values(DOMAINS).flat();
const FILTERS = [
  ["state", "State"],
  ["district", "District"],
  ["lea", "LEA"],
  ["donor", "Donor"],
  ["grade", "Grade"],
  ["gender", "Gender"],
  ["years", "Years of Intervention"],
  ["mode", "Mode of Assessment"],
  ["mastery", "Mastery Level"],
  ["domain", "Domain"],
  ["question", "Question"],
];

const TABS = [
  "Overview Dashboard",
  "Domain-wise Analysis",
  "School Analysis",
  "District Dashboard",
  "LEA Dashboard",
  "Grade Dashboard",
  "Gender Dashboard",
  "Mastery Dashboard",
  "Question Bank",
];

const state = {
  baseline: [],
  endline: [],
  filters: Object.fromEntries(FILTERS.map(([key]) => [key, ""])),
  activeTab: TABS[0],
  selectedQuestion: "Q1",
  selectedDomain: "Design Thinking",
  districtMode: "Heatmap",
  masteryFilters: {
    search: "",
    baseline: "",
    endline: "",
    district: "",
    grade: "",
    gender: "",
  },
};

installPlotLabels();

const el = {
  baselineInput: document.getElementById("baselineInput"),
  endlineInput: document.getElementById("endlineInput"),
  validationStatus: document.getElementById("validationStatus"),
  filterGrid: document.getElementById("filterGrid"),
  resetFilters: document.getElementById("resetFilters"),
  tabs: document.getElementById("tabs"),
  dashboard: document.getElementById("dashboard"),
  dataSubtitle: document.getElementById("dataSubtitle"),
  loadDemoData: document.getElementById("loadDemoData"),
  exportSnapshot: document.getElementById("exportSnapshot"),
};

init();

function init() {
  renderTabs();
  renderFilters();
  render();
  el.baselineInput.addEventListener("change", (event) => loadFile(event, "baseline"));
  el.endlineInput.addEventListener("change", (event) => loadFile(event, "endline"));
  el.resetFilters.addEventListener("click", () => {
    state.filters = Object.fromEntries(FILTERS.map(([key]) => [key, ""]));
    renderFilters();
    render();
  });
  el.loadDemoData.addEventListener("click", loadAttachedFiles);
  el.exportSnapshot.addEventListener("click", exportSummary);
}

function installPlotLabels() {
  if (!window.Plotly || window.Plotly.__pijamLabelsInstalled) return;
  const originalNewPlot = window.Plotly.newPlot.bind(window.Plotly);
  window.Plotly.newPlot = (id, traces, plotLayout = {}, plotConfig = {}) => {
    const labelled = addPlotLabels(Array.isArray(traces) ? traces : [traces], plotLayout);
    const visible = addZeroBarMarkers(labelled);
    const result = originalNewPlot(id, visible, polishLabelLayout(plotLayout), plotConfig);
    setChartInterpretation(id, buildChartInterpretation(labelled, plotLayout));
    return result;
  };
  window.Plotly.__pijamLabelsInstalled = true;
}

function addZeroBarMarkers(traces) {
  const maxY = Math.max(
    0,
    ...traces.flatMap((trace) => trace?.type === "bar" && Array.isArray(trace.y) ? trace.y.map(Number).filter(Number.isFinite) : [])
  );
  const markerY = maxY > 0 ? maxY * 0.025 : 0.02;
  const markerTraces = traces.flatMap((trace) => {
    if (!trace || trace.type !== "bar" || !["Baseline", "Endline"].includes(trace.name) || !Array.isArray(trace.y)) return [];
    const zeroPoints = trace.y.map((value, index) => ({ value: Number(value), x: trace.x?.[index] }))
      .filter((point) => point.x !== undefined && Number.isFinite(point.value) && point.value === 0);
    if (!zeroPoints.length) return [];
    return [{
      type: "scatter",
      mode: "markers+text",
      x: zeroPoints.map((point) => point.x),
      y: zeroPoints.map(() => markerY),
      text: zeroPoints.map(() => "0.00"),
      textposition: "top center",
      marker: {
        color: trace.marker?.color || (trace.name === "Baseline" ? "#1f77b4" : "#ff7f0e"),
        size: 8,
        symbol: "line-ew",
        line: { width: 3 },
      },
      hovertemplate: `${trace.name}: 0.00<extra></extra>`,
      name: `${trace.name} zero values`,
      showlegend: false,
      cliponaxis: false,
      skipInterpretation: true,
    }];
  });
  return [...traces, ...markerTraces];
}

function setChartInterpretation(id, text) {
  const target = document.querySelector(`[data-interpretation-for="${id}"]`);
  if (target) target.innerHTML = text || captionHtml("Use the visible values to compare patterns across the selected filters.", "This graph helps us see where students are doing well and where support is needed.");
}

function buildChartInterpretation(traces, plotLayout = {}) {
  const title = plotLayout?.title?.text || "This graph";
  const sankey = traces.find((trace) => trace.type === "sankey");
  if (sankey) {
    const total = (sankey.link?.value || []).reduce((sum, value) => sum + safe(Number(value)), 0);
    const largest = maxBy((sankey.link?.customdata || []).map((label, index) => ({ label, value: sankey.link.value[index] })), "value");
    return captionHtml(
      `${title} shows ${fmtInt(total)} matched movements. The largest movement is ${largest?.label || "not available"}.`,
      `Most students are moving along the path shown by the thickest line, so that group needs the closest attention.`
    );
  }

  const heatmap = traces.find((trace) => trace.type === "heatmap");
  if (heatmap) {
    const cells = flattenHeatmap(heatmap);
    const high = maxBy(cells, "value");
    const low = minBy(cells, "value");
    return captionHtml(
      `Highest value is ${high?.x || "NA"} ${high?.y ? `in ${high.y}` : ""} at ${formatPlotLabel(high?.value)}; lowest value is ${low?.x || "NA"} ${low?.y ? `in ${low.y}` : ""} at ${formatPlotLabel(low?.value)}.`,
      `${high?.x || "The strongest area"} is doing better, while ${low?.x || "the weakest area"} should be improved first.`
    );
  }

  const boxTraces = traces.filter((trace) => trace.type === "box");
  if (boxTraces.length) {
    return buildBoxplotCaption(boxTraces, title);
  }

  const points = traces.flatMap(pointsFromTrace);
  if (points.length) {
    const high = maxBy(points, "value");
    const low = minBy(points, "value");
    const direction = high && low && high.value !== low.value ? ` The spread is ${formatPlotLabel(high.value - low.value)} points.` : "";
    return captionHtml(
      `${high?.label || "NA"} is highest at ${formatPlotLabel(high?.value)}, while ${low?.label || "NA"} is lowest at ${formatPlotLabel(low?.value)}.${direction}`,
      simpleConclusion(high, low)
    );
  }

  return captionHtml(
    `${title} summarizes the selected cohort and updates with the filters.`,
    "Use this graph to decide what is strong and what needs support."
  );
}

function captionHtml(interpretation, conclusion) {
  return `<span><strong>Interpretation:</strong> ${escapeHtml(interpretation)}</span><span><strong>Conclusion:</strong> ${escapeHtml(conclusion)}</span>`;
}

function buildBoxplotCaption(traces, title) {
  const summaries = traces.map((trace) => {
    const values = (trace.y || []).map(Number).filter(Number.isFinite).sort((a, b) => a - b);
    return {
      label: trace.name || "Group",
      median: median(values),
      q1: quantile(values, 0.25),
      q3: quantile(values, 0.75),
      count: values.length,
    };
  }).filter((summary) => Number.isFinite(summary.median));
  const baseline = summaries.find((summary) => /^baseline$/i.test(summary.label));
  const endline = summaries.find((summary) => /^endline$/i.test(summary.label));
  if (baseline && endline) {
    const diff = endline.median - baseline.median;
    const trend = diff >= 0 ? "higher" : "lower";
    return captionHtml(
      `Baseline median is ${fmt(baseline.median)} and Endline median is ${fmt(endline.median)}. Most Endline students are between ${fmt(endline.q1)} and ${fmt(endline.q3)} on the scale of 4.`,
      `Endline is ${trend} than Baseline by ${fmt(Math.abs(diff))} points, so the typical student performance ${diff >= 0 ? "improved" : "dropped"} overall.`
    );
  }
  const highest = maxBy(summaries, "median");
  const lowest = minBy(summaries, "median");
  return captionHtml(
    `${highest?.label || "The top group"} has the highest median score at ${fmt(highest?.median)}. ${lowest?.label || "The lowest group"} has the lowest median score at ${fmt(lowest?.median)}.`,
    `${highest?.label || "The top group"} is performing better overall. ${lowest?.label || "The lowest group"} needs closer support.`
  );
}

function simpleConclusion(high, low) {
  const highLabel = cleanComparisonLabel(high?.label || "The highest area");
  const lowLabel = cleanComparisonLabel(low?.label || "the lowest area");
  const labels = `${highLabel} ${lowLabel}`.toLowerCase();
  if (labels.includes("below basic")) {
    return `Many students are still at a lower mastery level, so they need basic concept support first.`;
  }
  if (labels.includes("advanced") || labels.includes("proficient") || labels.includes("basic")) {
    return `Most students are concentrated in ${highLabel}; the goal is to move more students toward Proficient and Advanced.`;
  }
  return `${highLabel} is doing best. ${lowLabel} needs more teaching, practice, or follow-up.`;
}

function cleanComparisonLabel(label) {
  return String(label).replace(/^(Baseline|Endline)\s+/i, "").trim();
}

function flattenHeatmap(trace) {
  const z = Array.isArray(trace.z) ? trace.z : [];
  const x = Array.isArray(trace.x) ? trace.x : [];
  const y = Array.isArray(trace.y) ? trace.y : [];
  return z.flatMap((row, rowIndex) => Array.isArray(row) ? row.map((value, colIndex) => ({
    x: x[colIndex],
    y: y[rowIndex],
    value: Number(value),
  })).filter((cell) => Number.isFinite(cell.value)) : []);
}

function pointsFromTrace(trace) {
  if (!trace || typeof trace !== "object") return [];
  if (trace.skipInterpretation) return [];
  if (trace.type === "bar") {
    return (trace.y || []).map((value, index) => ({
      label: `${trace.name ? `${trace.name} ` : ""}${trace.x?.[index] ?? ""}`.trim(),
      value: Number(value),
    })).filter((point) => Number.isFinite(point.value));
  }
  if (trace.type === "scatter" || trace.type === "scattergeo") {
    const valueSource = numericArray(trace.y) ? "y" : numericArray(trace.marker?.color) ? "color" : numericArray(trace.x) ? "x" : "";
    const values = valueSource === "y" ? trace.y : valueSource === "color" ? trace.marker.color : valueSource === "x" ? trace.x : [];
    return values.map((value, index) => ({
      label: scatterPointLabel(trace, index, valueSource),
      value: Number(value),
    })).filter((point) => Number.isFinite(point.value));
  }
  if (trace.type === "scatterpolar") {
    return (trace.r || []).map((value, index) => ({
      label: `${trace.name ? `${trace.name} ` : ""}${trace.theta?.[index] ?? ""}`.trim(),
      value: Number(value),
    })).filter((point) => Number.isFinite(point.value));
  }
  if (trace.type === "box" || trace.type === "violin" || trace.type === "histogram") {
    const values = (trace.y || trace.x || []).map(Number).filter(Number.isFinite);
    return values.length ? [
      { label: trace.name || "Average", value: avg(values) },
      { label: "Maximum", value: Math.max(...values) },
      { label: "Minimum", value: Math.min(...values) },
    ] : [];
  }
  return [];
}

function scatterPointLabel(trace, index, valueSource) {
  if (valueSource === "y" && Array.isArray(trace.x)) return trace.x[index];
  if (valueSource === "x" && Array.isArray(trace.y)) return trace.y[index];
  if (Array.isArray(trace.text)) return String(trace.text[index]).replace(/<br>.*/, "");
  return `${trace.name || "Point"} ${index + 1}`;
}

function addPlotLabels(traces, plotLayout = {}) {
  return traces.map((trace) => {
    if (!trace || typeof trace !== "object") return trace;
    const next = { ...trace };
    if (next.type === "bar") {
      const values = Array.isArray(next.y) ? next.y : [];
      next.text = next.text || values.map(formatPlotLabel);
      next.texttemplate = next.texttemplate || "%{text}";
      next.textposition = next.textposition || (plotLayout?.barmode === "stack" ? "inside" : "outside");
      next.cliponaxis = false;
      next.textfont = { size: 11, color: "#38454f", ...(next.textfont || {}) };
    } else if (next.type === "heatmap") {
      next.text = next.text || matrixLabels(next.z);
      next.texttemplate = next.texttemplate || "%{text}";
      next.textfont = { size: 10, color: "#1d252c", ...(next.textfont || {}) };
      next.hoverongaps = false;
    } else if (next.type === "scatter") {
      const values = numericArray(next.y) ? next.y : numericArray(next.x) ? next.x : [];
      const labelText = values.map(formatPlotLabel);
      const existingText = Array.isArray(next.text) ? next.text : null;
      next.text = existingText
        ? existingText.map((text, index) => isNumericText(text) ? text : `${text}<br>${labelText[index] || ""}`)
        : labelText;
      if (!String(next.mode || "").includes("text")) next.mode = `${next.mode || "markers"}+text`;
      next.textposition = next.textposition || "top center";
      next.textfont = { size: 11, color: "#38454f", ...(next.textfont || {}) };
    } else if (next.type === "scatterpolar") {
      const values = Array.isArray(next.r) ? next.r : [];
      next.text = next.text || values.map(formatPlotLabel);
      if (!String(next.mode || "").includes("text")) next.mode = `${next.mode || "lines+markers"}+text`;
      next.textposition = next.textposition || "top center";
      next.textfont = { size: 11, color: "#38454f", ...(next.textfont || {}) };
    } else if (next.type === "scattergeo") {
      const values = Array.isArray(next.marker?.color) ? next.marker.color : [];
      if (Array.isArray(next.text)) {
        next.text = next.text.map((text, index) => `${text}<br>${formatPlotLabel(values[index])}`);
      }
      next.textposition = next.textposition || "top center";
      next.textfont = { size: 11, color: "#1d252c", ...(next.textfont || {}) };
    }
    return next;
  });
}

function polishLabelLayout(plotLayout) {
  return {
    ...plotLayout,
    uniformtext: { mode: "hide", minsize: 9, ...(plotLayout.uniformtext || {}) },
    margin: {
      ...(plotLayout.margin || {}),
      t: Math.max(plotLayout.margin?.t || 0, 52),
    },
  };
}

function matrixLabels(matrix) {
  return Array.isArray(matrix) ? matrix.map((row) => Array.isArray(row) ? row.map(formatPlotLabel) : []) : [];
}

function numericArray(values) {
  return Array.isArray(values) && values.some((value) => Number.isFinite(Number(value)));
}

function isNumericText(value) {
  return String(value ?? "").trim() !== "" && Number.isFinite(Number(String(value).replace(/,/g, "")));
}

function formatPlotLabel(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return "";
  if (Math.abs(number) >= 1000) return Math.round(number).toLocaleString("en-IN");
  if (Math.abs(number) >= 10) return number.toFixed(0);
  return number.toFixed(2);
}

async function loadFile(event, type) {
  const file = event.target.files?.[0];
  if (!file) return;
  const text = await file.text();
  state[type] = parseAssessment(text, type, file.name);
  validate();
  renderFilters();
  render();
}

async function loadAttachedFiles() {
  try {
    const [baseline, endline] = await Promise.all([
      fetch(ATTACHED.baseline).then((r) => {
        if (!r.ok) throw new Error("Baseline file is not available from the local server.");
        return r.text();
      }),
      fetch(ATTACHED.endline).then((r) => {
        if (!r.ok) throw new Error("Endline file is not available from the local server.");
        return r.text();
      }),
    ]);
    state.baseline = parseAssessment(baseline, "baseline", "Attached baseline");
    state.endline = parseAssessment(endline, "endline", "Attached endline");
    validate();
    renderFilters();
    render();
  } catch (error) {
    setStatus(error.message, "error");
  }
}

function validate() {
  if (!state.baseline.length || !state.endline.length) {
    setStatus("Upload both files", "");
    return;
  }
  const required = ["studentName", "district", "grade", "gender", "score", "mastery"];
  const hasValue = (row, key) => key === "score" ? Number.isFinite(row.score) : Boolean(row[key]);
  const missing = required.filter((key) => !state.baseline.some((row) => hasValue(row, key)) && !state.endline.some((row) => hasValue(row, key)));
  if (missing.length) setStatus(`Missing fields: ${missing.join(", ")}`, "error");
  else setStatus("✓ Files Validated", "valid");
}

function setStatus(message, klass) {
  el.validationStatus.textContent = message;
  el.validationStatus.className = `status ${klass}`;
}

function parseAssessment(text, type, sourceName) {
  const rows = parseDelimited(text);
  if (rows.length < 3) return [];
  const header = rows[1].map(clean);
  const headerMap = new Map();
  header.forEach((label, index) => {
    const normalized = normalizeHeader(label);
    if (normalized && !headerMap.has(normalized)) headerMap.set(normalized, index);
  });
  const parsed = rows.slice(2).filter((row) => row.some(clean)).map((row, index) => {
    const get = (...labels) => {
      for (const label of labels) {
        const indexForLabel = headerMap.get(normalizeHeader(label));
        if (indexForLabel !== undefined) return clean(row[indexForLabel] ?? "");
      }
      return "";
    };
    const questionResponses = Object.fromEntries(QUESTIONS.map((q) => [q, get(q)]));
    const questionScores = Object.fromEntries(QUESTIONS.map((q) => [q, scoreQuestion(questionResponses[q])]));
    const domainScores = Object.fromEntries(Object.entries(DOMAIN_SHORT).map(([domain, short]) => [domain, num(get(`${short}\n(Scale of 4)`, `${short} (Scale of 4)`, domain))]));
    return {
      id: `${type}-${index}`,
      sourceName,
      assessment: type,
      pm: get("PM Name"),
      instructor: get("Instructor Name"),
      state: get("State"),
      district: normalizeDistrict(get("District")),
      lea: get("Local education administration"),
      mode: get("Mode Of Assessment"),
      school: get("School Name"),
      udise: get("UDISE"),
      studentName: get("Student Name"),
      grade: get("Grade"),
      section: get("Section"),
      gender: normalizeGender(get("Gender")),
      years: get("Years Of Invervention with students"),
      donor: get("Donor"),
      score: num(get("Score\n(Scale of 4)", "Score (Scale of 4)", "Score")),
      capsScore: num(get("CAPS Overall Score\n(Scale of 4)")),
      mastery: get("Level Of Mastery"),
      completion: get("Completion Status"),
      questionResponses,
      questionScores,
      domainScores,
      key: studentKey(get("UDISE"), get("Student Name"), get("Grade"), get("Gender")),
    };
  });
  if (type === "baseline") scoreBaselineAnswerChoices(parsed);
  return parsed;
}

function parseDelimited(text) {
  const delimiter = sniffDelimiter(text);
  const rows = [];
  let row = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const char = text[i];
    const next = text[i + 1];
    if (char === '"' && quoted && next === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"') {
      quoted = !quoted;
    } else if (char === delimiter && !quoted) {
      row.push(cell);
      cell = "";
    } else if ((char === "\n" || char === "\r") && !quoted) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell);
  if (row.some((value) => value !== "")) rows.push(row);
  return rows;
}

function sniffDelimiter(text) {
  const firstLine = text.split(/\r?\n/, 1)[0] || "";
  return (firstLine.match(/\t/g) || []).length > (firstLine.match(/,/g) || []).length ? "\t" : ",";
}

function renderTabs() {
  el.tabs.innerHTML = `
    <label class="view-picker">
      <span>Dashboard view</span>
      <select id="tabSelect">
        ${TABS.map((tab) => `<option value="${escapeHtml(tab)}" ${tab === state.activeTab ? "selected" : ""}>${escapeHtml(tab)}</option>`).join("")}
      </select>
    </label>`;
  document.getElementById("tabSelect").addEventListener("change", (event) => {
    state.activeTab = event.target.value;
    renderTabs();
    render();
  });
}

function renderFilters() {
  const options = filterOptions();
  el.filterGrid.innerHTML = FILTERS.map(([key, label]) => {
    const values = options[key] || [];
    return `<div class="filter-field">
      <label for="filter-${key}">${label}</label>
      <select id="filter-${key}" data-filter="${key}">
        <option value="">All</option>
        ${values.map((value) => `<option value="${escapeHtml(value)}" ${state.filters[key] === value ? "selected" : ""}>${escapeHtml(value)}</option>`).join("")}
      </select>
    </div>`;
  }).join("");
  [...el.filterGrid.querySelectorAll("select")].forEach((select) => {
    select.addEventListener("change", () => {
      state.filters[select.dataset.filter] = select.value;
      render();
    });
  });
}

function filterOptions() {
  const records = [...state.baseline, ...state.endline];
  const optionMap = {};
  for (const [key] of FILTERS) optionMap[key] = new Set();
  records.forEach((row) => {
    ["state", "district", "lea", "donor", "grade", "gender", "years", "mode", "mastery"].forEach((key) => row[key] && optionMap[key].add(row[key]));
  });
  Object.keys(DOMAINS).forEach((domain) => optionMap.domain.add(domain));
  QUESTIONS.forEach((question) => optionMap.question.add(question));
  return Object.fromEntries(Object.entries(optionMap).map(([key, set]) => [key, [...set].sort(naturalSort)]));
}

function render() {
  if (!state.baseline.length && !state.endline.length) {
    el.dashboard.innerHTML = document.getElementById("emptyStateTemplate").innerHTML;
    return;
  }
  const data = filteredData();
  el.dataSubtitle.textContent = `${fmtInt(data.baseline.length)} baseline students, ${fmtInt(data.endline.length)} endline students, ${fmtInt(data.pairs.length)} matched learners after filters.`;
  const route = {
    "Overview Dashboard": renderOverview,
    "Domain-wise Analysis": renderDomainWiseAnalysis,
    "School Analysis": renderSchoolAnalysis,
    "District Dashboard": renderDistrictDashboard,
    "LEA Dashboard": () => renderGroupDashboard("lea", "LEA Dashboard", "Local education administration"),
    "Grade Dashboard": renderGradeDashboard,
    "Gender Dashboard": renderGenderDashboard,
    "Mastery Dashboard": renderMasteryDashboard,
    "Question Bank": renderQuestionBank,
  }[state.activeTab];
  route(data);
}

function filteredData() {
  const predicate = (row) => {
    const f = state.filters;
    if (f.state && row.state !== f.state) return false;
    if (f.district && row.district !== f.district) return false;
    if (f.lea && row.lea !== f.lea) return false;
    if (f.donor && row.donor !== f.donor) return false;
    if (f.grade && row.grade !== f.grade) return false;
    if (f.gender && row.gender !== f.gender) return false;
    if (f.years && row.years !== f.years) return false;
    if (f.mode && row.mode !== f.mode) return false;
    if (f.mastery && row.mastery !== f.mastery) return false;
    return true;
  };
  const baseline = state.baseline.filter(predicate);
  const endline = state.endline.filter(predicate);
  const pairs = makePairs(baseline, endline);
  return { baseline, endline, pairs };
}

function makePairs(baseline, endline) {
  const byKey = new Map();
  baseline.forEach((row) => {
    if (!byKey.has(row.key)) byKey.set(row.key, []);
    byKey.get(row.key).push(row);
  });
  return endline.flatMap((end) => {
    const base = byKey.get(end.key)?.shift();
    return base ? [{ key: end.key, baseline: base, endline: end, gain: safe(end.score) - safe(base.score) }] : [];
  });
}

function renderOverview(data) {
  const domainStats = domainComparison(data);
  const questionStats = questionComparison(data);
  const best = maxBy(domainStats, "gain");
  const weakest = minBy(domainStats, "endline");
  const overallGain = avg(data.pairs.map((pair) => pair.gain));
  const averageScore = avg(data.endline.map((d) => d.score));
  const positiveQuestions = questionStats.filter((q) => q.gain > 0).length;
  const negativeQuestions = questionStats.filter((q) => q.gain < 0).length;
  el.dashboard.innerHTML = `
    <div class="overview-hero">
      <div>
        <p class="eyebrow">Live assessment view</p>
        <h2>Learning gain, mastery, and weak areas at a glance.</h2>
      </div>
      <div class="summary-panel">
        <span>${fmtInt(data.baseline.length)} baseline</span>
        <span>${fmtInt(data.endline.length)} endline</span>
      </div>
    </div>
    <div class="card-grid key-metrics">
      ${metric("Students Baseline", fmtInt(data.baseline.length), "Filtered baseline records")}
      ${metric("Students Endline", fmtInt(data.endline.length), "Filtered endline records")}
      ${metric("Average Gain", fmt(overallGain), "Matched student score change")}
      ${metric("Overall Mastery", topMastery(data.endline), "Most common endline level")}
    </div>
    <div class="overview-notes">
      <div><span>Average Score</span><strong>${fmt(averageScore)}</strong></div>
      <div><span>Strongest Gain</span><strong>${best?.domain || "NA"}</strong></div>
      <div><span>Needs Attention</span><strong>${weakest?.domain || "NA"}</strong></div>
      <div><span>Question Gains</span><strong>${positiveQuestions}+ / ${negativeQuestions}-</strong></div>
    </div>
    <div class="chart-grid calm-grid">
      ${chartCard("domainComparison", "Domain growth", "wide")}
      ${chartCard("overviewBoxplot", "Overall score boxplot")}
      ${chartCard("masteryDistribution", "Mastery mix")}
      ${chartCard("districtComparison", "District comparison")}
    </div>`;
  plotMasteryDistribution("masteryDistribution", data);
  plotDomainComparison("domainComparison", domainStats);
  plotAssessmentBoxplot("overviewBoxplot", data, "Overall score boxplot");
  plotGroupComparison("districtComparison", data, "district");
}

function renderQuestionAnalysis(data) {
  const question = state.filters.question || state.selectedQuestion;
  state.selectedQuestion = question;
  const meta = questionMeta(question, data);
  el.dashboard.innerHTML = `
    <div class="control-row">
      <label>Question <select id="questionSelect">${QUESTIONS.map((q) => `<option ${q === question ? "selected" : ""}>${q}</option>`).join("")}</select></label>
    </div>
    <div class="card-grid">
      ${metric("Question", question, meta.question)}
      ${metric("Domain", meta.domain, "Assessment construct")}
      ${metric("Difficulty", meta.difficulty, "Based on endline correctness")}
      ${metric("Concept", meta.concept, "Mapped from domain")}
      ${metric("Bloom Level", meta.bloom, "Estimated cognitive level")}
      ${metric("Expected Skill", meta.skill, "Expected student behavior")}
    </div>
    <div class="chart-grid">
      ${chartCard("qOverall", "Overall animated lollipop")}
      ${chartCard("qGender", "Gender difference and confidence interval")}
      ${chartCard("qGrade", "Grade line")}
      <div class="chart-card wide">
        <div class="chart-title"><h2>District view</h2>${modeSwitch(["Radar", "Heatmap", "Bubble", "Slope", "Map"], state.districtMode, "districtMode")}</div>
        <div id="qDistrict" class="chart tall"></div>
        <p class="chart-interpretation" data-interpretation-for="qDistrict">Interpretation will appear after the graph loads.</p>
      </div>
    </div>`;
  document.getElementById("questionSelect").addEventListener("change", (e) => {
    state.selectedQuestion = e.target.value;
    state.filters.question = e.target.value;
    renderFilters();
    render();
  });
  wireModeSwitch("districtMode", (value) => {
    state.districtMode = value;
    render();
  });
  plotQuestionOverall("qOverall", data, question);
  plotQuestionGender("qGender", data, question);
  plotQuestionGrade("qGrade", data, question);
  plotQuestionDistrict("qDistrict", data, question, state.districtMode);
}

function renderDomainWiseAnalysis(data) {
  const selectedDomain = state.filters.domain || state.selectedDomain || questionDomain(state.selectedQuestion);
  const question = DOMAINS[selectedDomain]?.[0] || state.selectedQuestion;
  state.selectedQuestion = question;
  state.selectedDomain = selectedDomain;
  const stats = domainComparison(data);
  el.dashboard.innerHTML = `
    <div class="analysis-section">
      <div class="analysis-heading">
        <p class="eyebrow">Domain-wise view</p>
        <h2>Domain cards and scale-of-4 performance</h2>
      </div>
      <div class="domain-grid">
        ${stats.map((row) => `<button class="domain-card ${row.domain === selectedDomain ? "active" : ""}" data-domain="${row.domain}">
          <h3>${row.domain}</h3>
          <p>Average ${fmt(row.endline)} with ${fmt(row.gain)} gain. ${row.questions.length} questions included.</p>
          <div class="pill-row"><span class="pill">${topDomainMastery(data.endline, row.domain)}</span><span class="pill">${difficultyLabel(row.endline / 4)}</span></div>
        </button>`).join("")}
      </div>
      <div class="chart-grid">
        ${chartCard("qOverall", "Overall movement")}
        ${chartCard("qGender", "Gender difference and confidence interval")}
        ${chartCard("qGrade", "Grade line")}
        <div class="chart-card wide">
          <div class="chart-title"><h2>District view</h2>${modeSwitch(["Radar", "Heatmap", "Bubble", "Slope", "Map"], state.districtMode, "districtMode")}</div>
          <div id="qDistrict" class="chart tall"></div>
          <p class="chart-interpretation" data-interpretation-for="qDistrict">Interpretation will appear after the graph loads.</p>
        </div>
        ${chartCard("domainQuestions", `${selectedDomain} scale-of-4 comparison`, "wide")}
        ${chartCard("domainDistribution", "Distribution")}
        ${chartCard("domainBoxplot", "Score boxplot")}
        ${chartCard("domainMastery", "Mastery")}
      </div>
    </div>`;

  wireModeSwitch("districtMode", (value) => {
    state.districtMode = value;
    render();
  });
  [...document.querySelectorAll("[data-domain]")].forEach((button) => button.addEventListener("click", () => {
    state.selectedDomain = button.dataset.domain;
    state.filters.domain = button.dataset.domain;
    renderFilters();
    render();
  }));

  plotQuestionOverall("qOverall", data, question);
  plotQuestionGender("qGender", data, question);
  plotQuestionGrade("qGrade", data, question);
  plotQuestionDistrict("qDistrict", data, question, state.districtMode);
  plotDomainQuestions("domainQuestions", data, selectedDomain);
  plotDomainDistribution("domainDistribution", data, selectedDomain);
  plotDomainBoxplot("domainBoxplot", data, selectedDomain);
  plotDomainMastery("domainMastery", data, selectedDomain);
}

function renderDomainAnalysis(data) {
  const domain = state.filters.domain || state.selectedDomain;
  state.selectedDomain = domain;
  const stats = domainComparison(data);
  el.dashboard.innerHTML = `
    <div class="domain-grid">
      ${stats.map((row) => `<button class="domain-card ${row.domain === domain ? "active" : ""}" data-domain="${row.domain}">
        <h3>${row.domain}</h3>
        <p>Average ${fmt(row.endline)} with ${fmt(row.gain)} gain. ${row.questions.length} questions included.</p>
        <div class="pill-row"><span class="pill">${topDomainMastery(data.endline, row.domain)}</span><span class="pill">${difficultyLabel(row.endline / 4)}</span></div>
      </button>`).join("")}
    </div>
    <div class="chart-grid">
      ${chartCard("domainQuestions", `${domain} scale-of-4 comparison`, "wide")}
      ${chartCard("domainDistribution", "Distribution")}
      ${chartCard("domainMastery", "Mastery")}
    </div>`;
  [...document.querySelectorAll("[data-domain]")].forEach((button) => button.addEventListener("click", () => {
    state.selectedDomain = button.dataset.domain;
    state.filters.domain = button.dataset.domain;
    renderFilters();
    render();
  }));
  plotDomainQuestions("domainQuestions", data, domain);
  plotDomainDistribution("domainDistribution", data, domain);
  plotDomainMastery("domainMastery", data, domain);
}

function renderSchoolAnalysis(data) {
  el.dashboard.innerHTML = `
    <div class="control-row"><input id="schoolSearch" placeholder="Search school name or UDISE" /></div>
    <div id="schoolResult"></div>`;
  document.getElementById("schoolSearch").addEventListener("input", (event) => renderSchoolResult(data, event.target.value));
  renderSchoolResult(data, "");
}

function renderSchoolResult(data, query) {
  const target = document.getElementById("schoolResult");
  const q = query.toLowerCase().trim();
  const schools = [...new Set(data.endline.map((row) => `${row.school}|${row.udise}`).filter(Boolean))].sort(naturalSort);
  const selected = schools.find((school) => school.toLowerCase().includes(q)) || schools[0];
  if (!selected) {
    target.innerHTML = `<div class="empty-state"><h2>No school found</h2><p>Try a wider filter set or load the assessment files again.</p></div>`;
    return;
  }
  const [schoolName, udise] = selected.split("|");
  const scoped = {
    baseline: data.baseline.filter((row) => row.school === schoolName && row.udise === udise),
    endline: data.endline.filter((row) => row.school === schoolName && row.udise === udise),
    pairs: data.pairs.filter((pair) => pair.endline.school === schoolName && pair.endline.udise === udise),
  };
  const domains = domainComparison(scoped);
  const questions = questionComparison(scoped);
  const baselineScore = avg(scoped.baseline.map((row) => row.score));
  const endlineScore = avg(scoped.endline.map((row) => row.score));
  const baselineQuestionCoverage = questionNumericCoverage(scoped.baseline);
  const weakDomain = minBy(domains, "endline")?.domain || "NA";
  const strongDomain = maxBy(domains, "endline")?.domain || "NA";
  const weakQuestion = minBy(questions, "endline")?.question || "NA";
  const strongQuestion = maxBy(questions, "endline")?.question || "NA";
  target.innerHTML = `
    <div class="card-grid">
      ${metric("School", schoolName, `UDISE ${udise || "NA"}`)}
      ${metric("Baseline Students", fmtInt(scoped.baseline.length), "Filtered school records")}
      ${metric("Endline Students", fmtInt(scoped.endline.length), "Filtered school records")}
      ${metric("Baseline Score", fmt(baselineScore), "Baseline scale of 4")}
      ${metric("Endline Score", fmt(endlineScore), "Endline scale of 4")}
      ${metric("Average Gain", fmt(avg(scoped.pairs.map((pair) => pair.gain))), "Matched learners")}
      ${metric("Overall Mastery", topMastery(scoped.endline), "Most common endline level")}
    </div>
    <div class="chart-grid">
      ${chartCard("schoolQuestions", "Scale-of-4 comparison", "wide")}
      ${chartCard("schoolDomains", "Domain performance")}
      ${chartCard("schoolBoxplot", "Score boxplot")}
      ${chartCard("schoolMastery", "Mastery mix")}
      <div class="insight-card"><h3>Strong areas</h3><p>${strongDomain} is currently the strongest scale-of-4 domain for this school.</p></div>
      <div class="insight-card"><h3>Focus areas</h3><p>${weakDomain} needs the most support based on scale-of-4 domain scores.</p></div>
    </div>`;
  plotScale4Comparison("schoolQuestions", scale4ComparisonRows(scoped), "School scale-of-4 comparison");
  plotAssessmentBoxplot("schoolBoxplot", scoped, "School score boxplot");
  Plotly.newPlot("schoolDomains", [
    { type: "bar", name: "Baseline", x: domains.map((row) => row.domain), y: domains.map((row) => row.baseline) },
    { type: "bar", name: "Endline", x: domains.map((row) => row.domain), y: domains.map((row) => row.endline) },
  ], layout("School domain performance", "Domain", "Average score", { barmode: "group" }), config());
  Plotly.newPlot("schoolMastery", [{ type: "bar", x: MASTERY_ORDER, y: MASTERY_ORDER.map((mastery) => scoped.endline.filter((row) => row.mastery === mastery).length) }], layout("School mastery mix", "Mastery", "Students"), config());
}

function renderDistrictDashboard(data) {
  el.dashboard.innerHTML = `
    <div class="chart-grid">
      ${chartCard("districtSchools", "Schools and students")}
      ${chartCard("districtBoxplot", "District score boxplot")}
      ${chartCard("districtHeatmap", "Question heatmap")}
      ${tableCard("districtTable", "Weak and strong questions", "wide")}
    </div>`;
  plotGroupComparison("districtSchools", data, "district");
  plotGroupedBoxplot("districtBoxplot", data.endline, "district", "District score boxplot");
  plotDistrictHeatmap("districtHeatmap", data);
  document.getElementById("districtTable").innerHTML = districtTable(data);
}

function renderGroupDashboard(groupKey, title, label) {
  const data = filteredData();
  el.dashboard.innerHTML = `
    <div class="chart-grid">
      ${chartCard("groupQuestion", `${title}: question performance`, "wide")}
      ${chartCard("groupDomain", "Domain performance")}
      ${chartCard("groupMastery", "Mastery distribution")}
      ${chartCard("groupBoxplot", `${label} score boxplot`)}
      ${chartCard("groupDistribution", "Score distribution")}
    </div>`;
  plotGroupQuestion("groupQuestion", data, groupKey, label);
  plotGroupDomain("groupDomain", data, groupKey);
  plotGroupMastery("groupMastery", data, groupKey);
  plotGroupedBoxplot("groupBoxplot", data.endline, groupKey, `${label} score boxplot`);
  plotScoreDistribution("groupDistribution", data);
}

function renderGradeDashboard(data) {
  el.dashboard.innerHTML = `
    <div class="chart-grid">
      ${chartCard("gradeProgression", "Learning progression", "wide")}
      ${chartCard("gradeBoxplot", "Grade score boxplot")}
      ${chartCard("gradeSpider", "Spider chart")}
      ${chartCard("gradeHeatmap", "Difficulty progression")}
    </div>`;
  plotGradeProgression("gradeProgression", data);
  plotGroupedBoxplot("gradeBoxplot", data.endline, "grade", "Grade score boxplot");
  plotGradeSpider("gradeSpider", data);
  plotQuestionDistrict("gradeHeatmap", data, state.selectedQuestion, "Heatmap", "grade");
}

function renderGenderDashboard(data) {
  el.dashboard.innerHTML = `
    <div class="chart-grid">
      ${chartCard("genderPerformance", "Performance")}
      ${chartCard("genderBoxplot", "Gender score boxplot")}
      ${chartCard("genderDomain", "Domain gap")}
      ${chartCard("genderQuestion", "Question gap", "wide")}
      ${chartCard("genderMastery", "Mastery distribution")}
    </div>`;
  plotGroupComparison("genderPerformance", data, "gender");
  plotGroupedBoxplot("genderBoxplot", data.endline, "gender", "Gender score boxplot");
  plotGroupDomain("genderDomain", data, "gender");
  plotGroupQuestion("genderQuestion", data, "gender", "Gender");
  plotGroupMastery("genderMastery", data, "gender");
}

function renderMasteryDashboard(data) {
  el.dashboard.innerHTML = `<div class="chart-grid">${chartCard("masteryFull", "Interactive Sankey", "wide")}${tableCard("masteryTable", "Student movement", "wide")}</div>`;
  plotMasterySankey("masteryFull", data);
  renderMasteryMovementTable(data);
}

function renderQuestionBank(data) {
  const rows = questionComparison(data).map((q) => {
    const meta = questionMeta(q.question, data);
    return `<tr><td>${q.question}</td><td>${meta.domain}</td><td>${meta.difficulty}</td><td>${fmt(q.endlinePct * 100)}%</td><td>${fmt((1 - q.endlinePct) * 100)}%</td><td>${mostCommonError(data.endline, q.question)}</td><td>${recommendQuestion(q)}</td></tr>`;
  }).join("");
  el.dashboard.innerHTML = `${tableCard("questionBank", "Every question", "wide")}`;
  document.getElementById("questionBank").innerHTML = `<table><thead><tr><th>Question</th><th>Domain</th><th>Difficulty</th><th>Correct %</th><th>Incorrect %</th><th>Most common error</th><th>Recommendation</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderStats(data) {
  const values = data.endline.map((d) => d.score).filter(Number.isFinite);
  el.dashboard.innerHTML = `
    <div class="card-grid">
      ${metric("Mean", fmt(avg(values)), "Endline score")}
      ${metric("Median", fmt(median(values)), "Endline score")}
      ${metric("Mode", fmt(mode(values)), "Endline score")}
      ${metric("Variance", fmt(variance(values)), "Endline score")}
      ${metric("Standard Deviation", fmt(std(values)), "Endline score")}
      ${metric("IQR", fmt(iqr(values)), "Q3 minus Q1")}
      ${metric("Cronbach Alpha", fmt(cronbach(data.endline)), "Approximate item reliability")}
      ${metric("KR20", fmt(cronbach(data.endline)), "Binary-style reliability proxy")}
    </div>
    <div class="chart-grid">
      ${chartCard("statsBox", "Boxplots")}
      ${chartCard("statsHist", "Histograms")}
      ${chartCard("statsDensity", "Density plots")}
      ${chartCard("statsCorrelation", "Correlation matrix", "wide")}
      ${tableCard("itemStats", "Item difficulty, discrimination, point biserial", "wide")}
    </div>`;
  Plotly.newPlot("statsBox", [{ type: "box", y: values, name: "Endline" }], layout("Boxplot", "", "Score"), config());
  plotScoreDistribution("statsHist", data);
  plotDensity("statsDensity", values);
  plotCorrelation("statsCorrelation", data.endline);
  document.getElementById("itemStats").innerHTML = itemStatsTable(data);
}

function renderLearningProgression(data) {
  el.dashboard.innerHTML = `
    <div class="chart-grid">
      ${chartCard("learningSunburst", "Domain → Question → Student → Mastery", "wide")}
      ${chartCard("learningTimeline", "Timeline progression graph", "wide")}
    </div>`;
  plotLearningSunburst("learningSunburst", data);
  plotGradeProgression("learningTimeline", data);
}

function renderAIInsights(data) {
  const insights = buildInsights(data);
  el.dashboard.innerHTML = `<div class="insight-list">${insights.map(([title, body]) => `<div class="insight-card"><h3>${title}</h3><p>${body}</p></div>`).join("")}</div>`;
}

function renderReportBuilder(data) {
  const reports = ["Domain-wise", "District-wise", "School-wise", "Complete IEEE Report", "Executive Summary", "Donor Report", "PowerPoint", "PDF", "Excel", "Word"];
  el.dashboard.innerHTML = `
    <div class="table-card wide">
      <div class="chart-title"><h2>Report Builder</h2><button class="primary-button" id="downloadReport" type="button">Download selected report</button></div>
      <div class="control-row">${reports.map((r, i) => `<label><input type="checkbox" ${i < 4 ? "checked" : ""} value="${r}"> ${r}</label>`).join("")}</div>
      <div id="reportPreview"></div>
    </div>`;
  document.getElementById("reportPreview").innerHTML = reportPreview(data);
  document.getElementById("downloadReport").addEventListener("click", exportSummary);
}

function metric(label, value, note = "") {
  return `<div class="metric-card"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value ?? "NA")}</strong><small>${escapeHtml(note)}</small></div>`;
}

function chartCard(id, title, klass = "") {
  return `<div class="chart-card ${klass}"><div class="chart-title"><h2>${escapeHtml(title)}</h2></div><div id="${id}" class="chart"></div><p class="chart-interpretation" data-interpretation-for="${id}">Interpretation will appear after the graph loads.</p></div>`;
}

function tableCard(id, title, klass = "") {
  return `<div class="table-card ${klass}"><div class="chart-title"><h2>${escapeHtml(title)}</h2></div><div id="${id}"></div></div>`;
}

function modeSwitch(options, selected, key) {
  return `<div class="segmented" data-switch="${key}">${options.map((option) => `<button class="${option === selected ? "active" : ""}" type="button">${option}</button>`).join("")}</div>`;
}

function wireModeSwitch(key, cb) {
  document.querySelectorAll(`[data-switch="${key}"] button`).forEach((button) => button.addEventListener("click", () => cb(button.textContent)));
}

function plotScoreDistribution(id, data) {
  Plotly.newPlot(id, [
    { type: "histogram", name: "Baseline", x: data.baseline.map((d) => d.score), opacity: 0.72, marker: { color: "#8aa0b5" } },
    { type: "histogram", name: "Endline", x: data.endline.map((d) => d.score), opacity: 0.72, marker: { color: "#1f6feb" } },
  ], layout("Overall score distribution", "Score", "Students", { barmode: "overlay" }), config());
}

function plotMasteryDistribution(id, data) {
  const series = ["baseline", "endline"].map((type) => ({ type: "bar", name: cap(type), x: MASTERY_ORDER, y: MASTERY_ORDER.map((m) => data[type].filter((d) => d.mastery === m).length) }));
  Plotly.newPlot(id, series, layout("Mastery distribution", "Mastery", "Students", { barmode: "group" }), config());
}

function plotDomainComparison(id, rows) {
  Plotly.newPlot(id, [
    { type: "bar", name: "Baseline", x: rows.map((r) => r.domain), y: rows.map((r) => r.baseline), marker: { color: "#8aa0b5" } },
    { type: "bar", name: "Endline", x: rows.map((r) => r.domain), y: rows.map((r) => r.endline), marker: { color: "#138a5e" } },
  ], layout("Domain comparison", "Domain", "Average score", { barmode: "group" }), config());
}

function plotQuestionHeatmap(id, rows) {
  Plotly.newPlot(id, [{ type: "heatmap", x: rows.map((r) => r.question), y: ["Baseline", "Endline", "Gain"], z: [rows.map((r) => r.baseline), rows.map((r) => r.endline), rows.map((r) => r.gain)], colorscale: "RdYlGn" }], layout("Question heatmap", "Question", ""), config());
}

function plotMasterySankey(id, data) {
  const labels = [...MASTERY_ORDER.map((m) => `Baseline ${m}`), ...MASTERY_ORDER.map((m) => `Endline ${m}`)];
  const palette = {
    "Below Basic": "68, 119, 170",
    Basic: "238, 136, 51",
    Proficient: "34, 136, 51",
    Advanced: "153, 85, 85",
  };
  const nodeColor = [...MASTERY_ORDER, ...MASTERY_ORDER].map((mastery) => `rgba(${palette[mastery]}, 0.85)`);
  const counts = new Map();
  data.pairs.forEach((p) => counts.set(`${p.baseline.mastery}|${p.endline.mastery}`, (counts.get(`${p.baseline.mastery}|${p.endline.mastery}`) || 0) + 1));
  const source = [], target = [], value = [], color = [], customdata = [];
  counts.forEach((count, key) => {
    const [from, to] = key.split("|");
    source.push(MASTERY_ORDER.indexOf(from));
    target.push(MASTERY_ORDER.length + MASTERY_ORDER.indexOf(to));
    value.push(count);
    color.push(`rgba(${palette[to] || "49, 95, 159"}, 0.42)`);
    customdata.push(`${from} → ${to}: ${fmtInt(count)} students`);
  });
  Plotly.newPlot(id, [{
    type: "sankey",
    arrangement: "snap",
    node: {
      label: labels,
      pad: 22,
      thickness: 20,
      color: nodeColor,
      line: { color: "rgba(29, 37, 44, 0.45)", width: 1 },
    },
    link: {
      source,
      target,
      value,
      color,
      customdata,
      hovertemplate: "%{customdata}<extra></extra>",
    },
  }], layout("Mastery movement", "", ""), config());
}

function plotRadar(id, rows) {
  const theta = rows.map((r) => r.domain).concat(rows[0]?.domain || "");
  Plotly.newPlot(id, [
    { type: "scatterpolar", name: "Baseline", theta, r: rows.map((r) => r.baseline).concat(rows[0]?.baseline || 0), fill: "toself" },
    { type: "scatterpolar", name: "Endline", theta, r: rows.map((r) => r.endline).concat(rows[0]?.endline || 0), fill: "toself" },
  ], { ...layout("Radar chart", "", ""), polar: { radialaxis: { range: [0, 4] } } }, config());
}

function plotGroupComparison(id, data, key) {
  const groups = groupValues(data.endline, key);
  Plotly.newPlot(id, [{ type: "bar", x: groups, y: groups.map((g) => avg(data.endline.filter((d) => d[key] === g).map((d) => d.score))), marker: { color: "#0f7b83" } }], layout(`${cap(key)} comparison`, cap(key), "Average score"), config());
}

function plotQuestionOverall(id, data, question) {
  const domain = questionDomain(question);
  const base = avg(data.baseline.map((d) => d.domainScores[domain]));
  const end = avg(data.endline.map((d) => d.domainScores[domain]));
  Plotly.newPlot(id, [{ type: "scatter", mode: "markers+lines+text", x: [base, end], y: ["Baseline", "Endline"], text: [fmt(base), fmt(end)], textposition: "top center", marker: { size: [18, 18], color: ["#8aa0b5", "#138a5e"] }, line: { width: 4 } }], layout(`${domain} scale-of-4 movement`, "Average score on scale of 4", ""), config());
}

function plotQuestionGender(id, data, question) {
  const groups = groupValues(data.endline, "gender");
  const domain = questionDomain(question);
  const y = groups.map((g) => avg(data.endline.filter((d) => d.gender === g).map((d) => d.domainScores[domain])));
  const errors = groups.map((g) => ci95(data.endline.filter((d) => d.gender === g).map((d) => d.domainScores[domain])));
  Plotly.newPlot(id, [{ type: "bar", x: groups, y, error_y: { type: "data", array: errors, visible: true }, marker: { color: ["#1f6feb", "#c43d4b", "#b87616"] } }], layout(`${domain} gender difference on scale of 4`, "Gender", "Average score on scale of 4"), config());
}

function plotQuestionGrade(id, data, question) {
  const grades = groupValues(data.endline, "grade");
  const domain = questionDomain(question);
  Plotly.newPlot(id, [
    { type: "scatter", mode: "lines+markers", name: "Baseline", x: grades, y: grades.map((g) => avg(data.baseline.filter((d) => d.grade === g).map((d) => d.domainScores[domain]))) },
    { type: "scatter", mode: "lines+markers", name: "Endline", x: grades, y: grades.map((g) => avg(data.endline.filter((d) => d.grade === g).map((d) => d.domainScores[domain]))) },
  ], layout("Grade scale-of-4 view", "Grade", "Average score"), config());
}

function plotQuestionDistrict(id, data, question, mode, groupKey = "district") {
  const groups = groupValues(data.endline, groupKey);
  const domain = questionDomain(question);
  const base = groups.map((g) => avg(data.baseline.filter((d) => d[groupKey] === g).map((d) => d.domainScores[domain])));
  const end = groups.map((g) => avg(data.endline.filter((d) => d[groupKey] === g).map((d) => d.domainScores[domain])));
  if (mode === "Radar") {
    Plotly.newPlot(id, [{ type: "scatterpolar", theta: groups, r: end, fill: "toself" }], { ...layout("District radar", "", ""), polar: { radialaxis: { range: [0, 1] } } }, config());
  } else if (mode === "Bubble") {
    Plotly.newPlot(id, [{ type: "scatter", mode: "markers+text", x: base, y: end, text: groups, marker: { size: groups.map((g) => Math.max(12, data.endline.filter((d) => d[groupKey] === g).length / 12)), color: end, colorscale: "Viridis" } }], layout("District bubble", "Baseline", "Endline"), config());
  } else if (mode === "Slope") {
    Plotly.newPlot(id, groups.map((g, i) => ({ type: "scatter", mode: "lines+markers", name: g, x: ["Baseline", "Endline"], y: [base[i], end[i]] })), layout("District slope", "", "Average score"), config());
  } else if (mode === "Map") {
    plotDistrictMap(id, data);
  } else {
    Plotly.newPlot(id, [{ type: "heatmap", x: groups, y: ["Baseline", "Endline", "Gain"], z: [base, end, end.map((v, i) => v - base[i])], colorscale: "RdYlGn" }], layout("District heatmap", groupKey, ""), config());
  }
}

function plotDomainQuestions(id, data, domain) {
  const rows = domainComparison(data).filter((row) => row.domain === domain);
  plotScale4Comparison(id, rows, `${domain} scale-of-4 comparison`);
}

function plotDomainDistribution(id, data, domain) {
  Plotly.newPlot(id, [{ type: "violin", y: data.endline.map((d) => d.domainScores[domain]), box: { visible: true }, meanline: { visible: true } }], layout("Distribution", "", "Score"), config());
}

function plotDomainBoxplot(id, data, domain) {
  Plotly.newPlot(id, [
    { type: "box", name: "Baseline", y: data.baseline.map((d) => d.domainScores[domain]).filter(Number.isFinite), boxpoints: "outliers", marker: { color: "#8aa0b5" } },
    { type: "box", name: "Endline", y: data.endline.map((d) => d.domainScores[domain]).filter(Number.isFinite), boxpoints: "outliers", marker: { color: "#138a5e" } },
  ], layout(`${domain} boxplot`, "Assessment", "Score on scale of 4"), config());
}

function plotAssessmentBoxplot(id, data, title) {
  Plotly.newPlot(id, [
    { type: "box", name: "Baseline", y: data.baseline.map((d) => d.score).filter(Number.isFinite), boxpoints: "outliers", marker: { color: "#8aa0b5" } },
    { type: "box", name: "Endline", y: data.endline.map((d) => d.score).filter(Number.isFinite), boxpoints: "outliers", marker: { color: "#138a5e" } },
  ], layout(title, "Assessment", "Score on scale of 4"), config());
}

function plotGroupedBoxplot(id, rows, groupKey, title) {
  const groups = groupValues(rows, groupKey);
  const traces = groups.map((group) => ({
    type: "box",
    name: group,
    y: rows.filter((row) => row[groupKey] === group).map((row) => row.score).filter(Number.isFinite),
    boxpoints: "outliers",
  }));
  Plotly.newPlot(id, traces, layout(title, cap(groupKey), "Score on scale of 4"), config());
}

function plotDomainMastery(id, data, domain) {
  const key = `${DOMAIN_SHORT[domain]}-Level Of Mastery`;
  const counts = countBy(data.endline.map((d) => domainMastery(d, domain, key)));
  Plotly.newPlot(id, [{ type: "bar", x: MASTERY_ORDER, y: MASTERY_ORDER.map((m) => counts[m] || 0) }], layout("Mastery", "Level", "Students"), config());
}

function plotDistrictMap(id, data) {
  const coords = {
    Pune: [18.5204, 73.8567],
    Mumbai: [19.076, 72.8777],
    "Mumbai (Suburban)": [19.153, 72.855],
    Thane: [19.2183, 72.9781],
    Bengaluru: [12.9716, 77.5946],
    Bangalore: [12.9716, 77.5946],
  };
  const groups = groupValues(data.endline, "district");
  Plotly.newPlot(id, [{
    type: "scattergeo",
    mode: "markers+text",
    lat: groups.map((g) => coords[g]?.[0] || 22.5),
    lon: groups.map((g) => coords[g]?.[1] || 79),
    text: groups,
    marker: { size: groups.map((g) => Math.max(12, Math.sqrt(data.endline.filter((d) => d.district === g).length) * 2)), color: groups.map((g) => avg(data.endline.filter((d) => d.district === g).map((d) => d.score))), colorscale: "Viridis", colorbar: { title: "Avg" } },
  }], { ...layout("District map", "", ""), geo: { scope: "asia", projection: { type: "mercator" }, lataxis: { range: [6, 36] }, lonaxis: { range: [67, 90] }, showland: true, landcolor: "#eef2f5", showcountries: true } }, config());
}

function plotDistrictHeatmap(id, data) {
  const districts = groupValues(data.endline, "district");
  Plotly.newPlot(id, [{ type: "heatmap", x: QUESTIONS, y: districts, z: districts.map((district) => QUESTIONS.map((q) => avg(data.endline.filter((d) => d.district === district).map((d) => d.questionScores[q])))), colorscale: "RdYlGn" }], layout("Question heatmap by district", "Question", "District"), config());
}

function plotGroupQuestion(id, data, groupKey, label) {
  const groups = groupValues(data.endline, groupKey);
  Plotly.newPlot(id, [{ type: "heatmap", x: QUESTIONS, y: groups, z: groups.map((g) => QUESTIONS.map((q) => avg(data.endline.filter((d) => d[groupKey] === g).map((d) => d.questionScores[q])))), colorscale: "RdYlGn" }], layout(`${label} question performance`, "Question", label), config());
}

function plotGroupDomain(id, data, groupKey) {
  const groups = groupValues(data.endline, groupKey);
  const domains = Object.keys(DOMAINS);
  Plotly.newPlot(id, [{ type: "heatmap", x: domains, y: groups, z: groups.map((g) => domains.map((domain) => avg(data.endline.filter((d) => d[groupKey] === g).map((d) => d.domainScores[domain])))), colorscale: "Viridis" }], layout("Domain performance", "Domain", cap(groupKey)), config());
}

function plotGroupMastery(id, data, groupKey) {
  const groups = groupValues(data.endline, groupKey);
  Plotly.newPlot(id, MASTERY_ORDER.map((mastery) => ({ type: "bar", name: mastery, x: groups, y: groups.map((g) => data.endline.filter((d) => d[groupKey] === g && d.mastery === mastery).length) })), layout("Mastery distribution", cap(groupKey), "Students", { barmode: "stack" }), config());
}

function plotGradeProgression(id, data) {
  const grades = groupValues(data.endline, "grade");
  Plotly.newPlot(id, [
    { type: "scatter", mode: "lines+markers", name: "Baseline", x: grades, y: grades.map((g) => avg(data.baseline.filter((d) => d.grade === g).map((d) => d.score))) },
    { type: "scatter", mode: "lines+markers", name: "Endline", x: grades, y: grades.map((g) => avg(data.endline.filter((d) => d.grade === g).map((d) => d.score))) },
  ], layout("Learning progression", "Grade", "Average score"), config());
}

function plotGradeSpider(id, data) {
  const rows = domainComparison(data);
  plotRadar(id, rows);
}

function plotDensity(id, values) {
  const sorted = values.filter(Number.isFinite).sort((a, b) => a - b);
  Plotly.newPlot(id, [{ type: "scatter", mode: "lines", x: sorted, y: sorted.map((v) => sorted.filter((x) => Math.abs(x - v) < 0.18).length / Math.max(1, sorted.length)), fill: "tozeroy" }], layout("Density plot", "Score", "Density"), config());
}

function plotCorrelation(id, rows) {
  const qs = QUESTIONS;
  const z = qs.map((a) => qs.map((b) => corr(rows.map((r) => r.questionScores[a]), rows.map((r) => r.questionScores[b]))));
  Plotly.newPlot(id, [{ type: "heatmap", x: qs, y: qs, z, colorscale: "RdBu", zmin: -1, zmax: 1 }], layout("Correlation matrix", "", ""), config());
}

function plotLearningSunburst(id, data) {
  const labels = ["Assessment"].concat(Object.keys(DOMAINS), QUESTIONS.slice(0, 30));
  const parents = [""].concat(Object.keys(DOMAINS).map(() => "Assessment"), QUESTIONS.map((q) => questionDomain(q)).slice(0, 30));
  const values = [data.endline.length].concat(Object.keys(DOMAINS).map((domain) => avg(data.endline.map((d) => d.domainScores[domain])) * 100), QUESTIONS.map((q) => avg(data.endline.map((d) => d.questionScores[q])) * 100).slice(0, 30));
  Plotly.newPlot(id, [{ type: "sunburst", labels, parents, values, branchvalues: "total" }], layout("Learning progression hierarchy", "", ""), config());
}

function domainComparison(data) {
  return Object.entries(DOMAINS).map(([domain, questions]) => {
    const baseline = avg(data.baseline.map((d) => d.domainScores[domain]));
    const endline = avg(data.endline.map((d) => d.domainScores[domain]));
    return { domain, questions, baseline, endline, gain: endline - baseline };
  });
}

function scale4ComparisonRows(data) {
  return [
    {
      domain: "Overall Score",
      baseline: avg(data.baseline.map((row) => row.score)),
      endline: avg(data.endline.map((row) => row.score)),
    },
    ...domainComparison(data),
    {
      domain: "CAPS Overall",
      baseline: avg(data.baseline.map((row) => row.capsScore)),
      endline: avg(data.endline.map((row) => row.capsScore)),
    },
  ].map((row) => ({ ...row, gain: row.endline - row.baseline }));
}

function plotScale4Comparison(id, rows, title) {
  Plotly.newPlot(id, [
    { type: "bar", name: "Baseline", x: rows.map((row) => row.domain), y: rows.map((row) => row.baseline), marker: { color: "#8aa0b5" } },
    { type: "bar", name: "Endline", x: rows.map((row) => row.domain), y: rows.map((row) => row.endline), marker: { color: "#138a5e" } },
  ], layout(title, "Scale-of-4 metric", "Average score", { barmode: "group" }), config());
}

function questionComparison(data) {
  return QUESTIONS.map((question) => {
    const baseline = avg(data.baseline.map((d) => d.questionScores[question]));
    const endline = avg(data.endline.map((d) => d.questionScores[question]));
    return { question, baseline, endline, gain: endline - baseline, endlinePct: endline };
  });
}

function questionNumericCoverage(rows) {
  const total = rows.length * QUESTIONS.length;
  if (!total) return 0;
  const available = rows.reduce((sum, row) => sum + QUESTIONS.filter((question) => Number.isFinite(row.questionScores[question])).length, 0);
  return available / total;
}

function questionMeta(question, data) {
  const domain = questionDomain(question);
  const pct = avg(data.endline.map((d) => d.questionScores[question]));
  const hard = difficultyLabel(pct);
  const bloom = pct < 0.45 ? "Analyze / Apply" : pct < 0.7 ? "Apply" : "Remember / Understand";
  return {
    question,
    domain,
    difficulty: hard,
    concept: `${domain} construct`,
    bloom,
    skill: `Demonstrates ${domain.toLowerCase()} skill through ${question}`,
  };
}

function questionInterpretations(question, data) {
  const q = questionComparison(data).find((row) => row.question === question);
  const genderRows = groupValues(data.endline, "gender").map((g) => [g, avg(data.endline.filter((d) => d.gender === g).map((d) => d.questionScores[question]))]);
  const topGender = maxBy(genderRows.map(([name, value]) => ({ name, value })), "value");
  const lowDistrict = minBy(groupValues(data.endline, "district").map((g) => ({ name: g, value: avg(data.endline.filter((d) => d.district === g).map((d) => d.questionScores[question])) })), "value");
  return [
    `Overall interpretation: ${question} changed by ${fmt(q.gain)} points from baseline to endline.`,
    `Gender interpretation: ${topGender?.name || "NA"} currently has the strongest endline performance on this item.`,
    `Grade interpretation: inspect the grade line for progression breaks and unusually flat gains.`,
    `District interpretation: ${lowDistrict?.name || "NA"} is the current priority district for this item.`,
    `Difficulty interpretation: the item is classified as ${questionMeta(question, data).difficulty}.`,
    `Recommendation: reteach the concept with short formative checks if the gain is below zero or endline average is under 0.6.`,
    `Known anomalies: baseline question responses may contain answer letters, while endline often contains numeric scoring; numeric charts use normalized scores only.`,
    `Curriculum implication: align practice tasks for ${questionDomain(question)} with the observed misconceptions and weak districts.`,
  ];
}

function buildInsights(data) {
  const domains = domainComparison(data);
  const questions = questionComparison(data);
  const gain = avg(data.pairs.map((p) => p.gain));
  const bestDomain = maxBy(domains, "endline");
  const weakDomain = minBy(domains, "endline");
  const weakQ = minBy(questions, "endline");
  const strongQ = maxBy(questions, "endline");
  const weakDistrict = minBy(groupValues(data.endline, "district").map((g) => ({ name: g, score: avg(data.endline.filter((d) => d.district === g).map((d) => d.score)) })), "score");
  return [
    ["Executive Summary", `The filtered cohort has ${fmtInt(data.baseline.length)} baseline and ${fmtInt(data.endline.length)} endline records. Matched average gain is ${fmt(gain)} on a four-point scale.`],
    ["Key Findings", `${bestDomain?.domain || "NA"} is the strongest domain, while ${weakDomain?.domain || "NA"} needs the most instructional attention.`],
    ["District Insights", `${weakDistrict?.name || "NA"} has the lowest filtered endline average and should be reviewed for school-level support patterns.`],
    ["Gender Insights", `Gender gaps are visible in the Gender Dashboard; prioritize questions where the gap is larger than 0.15 points.`],
    ["Grade Insights", `The progression chart shows whether higher grades are consolidating skills or carrying forward gaps.`],
    ["Question Insights", `${strongQ?.question || "NA"} is strongest and ${weakQ?.question || "NA"} is weakest by endline score.`],
    ["Recommendations", `Use domain cards for remediation planning, then drill into weak questions by district, grade, and gender.`],
    ["Risk Areas", `Negative gain questions and below-basic mastery movements are the clearest intervention risks.`],
    ["Positive Trends", `Positive gains and movement into proficient or advanced levels indicate where teaching strategies can be replicated.`],
    ["Negative Trends", `Low endline averages with flat gains signal possible curriculum mismatch, item ambiguity, or delivery inconsistency.`],
  ];
}

function exportSummary() {
  const data = filteredData();
  const lines = [
    "PiJam Assessment Analytics Platform",
    `Generated: ${new Date().toLocaleString()}`,
    `Baseline students: ${data.baseline.length}`,
    `Endline students: ${data.endline.length}`,
    `Matched students: ${data.pairs.length}`,
    `Average gain: ${fmt(avg(data.pairs.map((p) => p.gain)))}`,
    "",
    "Domain comparison",
    ...domainComparison(data).map((d) => `${d.domain}: baseline ${fmt(d.baseline)}, endline ${fmt(d.endline)}, gain ${fmt(d.gain)}`),
    "",
    "Question comparison",
    ...questionComparison(data).map((q) => `${q.question}: baseline ${fmt(q.baseline)}, endline ${fmt(q.endline)}, gain ${fmt(q.gain)}`),
  ];
  const blob = new Blob([lines.join("\n")], { type: "text/plain" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = "pijam-assessment-summary.txt";
  link.click();
  URL.revokeObjectURL(url);
}

function reportPreview(data) {
  return `<table><tbody>
    <tr><th>Advanced filters</th><td>${FILTERS.map(([key, label]) => `${label}: ${state.filters[key] || "All"}`).join(" | ")}</td></tr>
    <tr><th>Live cohort</th><td>${fmtInt(data.baseline.length)} baseline, ${fmtInt(data.endline.length)} endline, ${fmtInt(data.pairs.length)} matched</td></tr>
    <tr><th>Suggested report narrative</th><td>${buildInsights(data).slice(0, 4).map(([title, body]) => `${title}: ${body}`).join(" ")}</td></tr>
  </tbody></table>`;
}

function districtTable(data) {
  const rows = groupValues(data.endline, "district").map((district) => {
    const scoped = { baseline: data.baseline.filter((d) => d.district === district), endline: data.endline.filter((d) => d.district === district), pairs: data.pairs.filter((p) => p.endline.district === district) };
    const qs = questionComparison(scoped);
    return `<tr><td>${district}</td><td>${new Set(scoped.endline.map((d) => d.school)).size}</td><td>${scoped.endline.length}</td><td>${fmt(avg(scoped.pairs.map((p) => p.gain)))}</td><td>${minBy(qs, "endline")?.question}</td><td>${maxBy(qs, "endline")?.question}</td></tr>`;
  }).join("");
  return `<table><thead><tr><th>District</th><th>Schools</th><th>Students</th><th>Average Gain</th><th>Weak Questions</th><th>Strong Questions</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function renderMasteryMovementTable(data) {
  const target = document.getElementById("masteryTable");
  if (!target) return;
  target.innerHTML = masteryMovementFilters(data) + masteryMovementTable(data);
  bindMasteryMovementFilters(data);
}

function bindMasteryMovementFilters(data) {
  document.querySelectorAll("[data-mastery-filter]").forEach((control) => {
    const eventName = control.tagName === "INPUT" ? "input" : "change";
    control.addEventListener(eventName, () => {
      state.masteryFilters[control.dataset.masteryFilter] = control.value;
      renderMasteryMovementTable(data);
    });
  });
}

function masteryMovementFilters(data) {
  const f = state.masteryFilters;
  return `<div class="movement-filters">
    <input data-mastery-filter="search" value="${escapeHtml(f.search)}" placeholder="Search student or school" />
    ${movementSelect("baseline", "Baseline mastery", MASTERY_ORDER)}
    ${movementSelect("endline", "Endline mastery", MASTERY_ORDER)}
    ${movementSelect("district", "District", groupValues(data.pairs.map((pair) => pair.endline), "district"))}
    ${movementSelect("grade", "Grade", groupValues(data.pairs.map((pair) => pair.endline), "grade"))}
    ${movementSelect("gender", "Gender", groupValues(data.pairs.map((pair) => pair.endline), "gender"))}
  </div>`;
}

function movementSelect(key, label, values) {
  const selected = state.masteryFilters[key];
  return `<select data-mastery-filter="${key}" aria-label="${escapeHtml(label)}">
    <option value="">${escapeHtml(label)}: All</option>
    ${values.map((value) => `<option value="${escapeHtml(value)}" ${selected === value ? "selected" : ""}>${escapeHtml(shortFilterLabel(label))}: ${escapeHtml(value)}</option>`).join("")}
  </select>`;
}

function shortFilterLabel(label) {
  return label.replace(" mastery", "");
}

function masteryMovementTable(data) {
  const f = state.masteryFilters;
  const search = f.search.toLowerCase().trim();
  const filtered = data.pairs.filter((p) => {
    if (f.baseline && p.baseline.mastery !== f.baseline) return false;
    if (f.endline && p.endline.mastery !== f.endline) return false;
    if (f.district && p.endline.district !== f.district) return false;
    if (f.grade && p.endline.grade !== f.grade) return false;
    if (f.gender && p.endline.gender !== f.gender) return false;
    if (search && ![p.endline.studentName, p.endline.school, p.endline.udise, p.endline.district].join(" ").toLowerCase().includes(search)) return false;
    return true;
  });
  const rows = filtered.slice(0, 500).map((p) => `<tr><td>${escapeHtml(p.endline.studentName)}</td><td>${escapeHtml(p.endline.school)}</td><td>${escapeHtml(p.endline.district)}</td><td>${escapeHtml(p.endline.grade)}</td><td>${escapeHtml(p.endline.gender)}</td><td>${escapeHtml(p.baseline.mastery)}</td><td>${escapeHtml(p.endline.mastery)}</td><td>${fmt(p.gain)}</td></tr>`).join("");
  return `<table><thead><tr><th>Student</th><th>School</th><th>District</th><th>Grade</th><th>Gender</th><th>Baseline</th><th>Endline</th><th>Gain</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function itemStatsTable(data) {
  const total = data.endline.map((d) => d.score);
  const rows = questionComparison(data).map((q) => {
    const item = data.endline.map((d) => d.questionScores[q.question]);
    const top = percentileCut(data.endline, 0.73);
    const bottom = percentileCut(data.endline, 0.27, true);
    const discrimination = avg(top.map((d) => d.questionScores[q.question])) - avg(bottom.map((d) => d.questionScores[q.question]));
    return `<tr><td>${q.question}</td><td>${fmt(q.endlinePct)}</td><td>${fmt(discrimination)}</td><td>${fmt(corr(item, total))}</td></tr>`;
  }).join("");
  return `<table><thead><tr><th>Question</th><th>Item Difficulty</th><th>Item Discrimination</th><th>Point Biserial</th></tr></thead><tbody>${rows}</tbody></table>`;
}

function domainRecommendation(domain, data) {
  const rows = questionComparison(data).filter((q) => DOMAINS[domain].includes(q.question));
  const weak = minBy(rows, "endline");
  return `${domain} should prioritize ${weak?.question || "the weakest item"} with small-group practice, district comparison, and misconception review.`;
}

function recommendQuestion(q) {
  if (q.gain < 0) return "Review item wording and reteach prerequisite skill.";
  if (q.endlinePct < 0.55) return "Add targeted remediation and practice checks.";
  return "Maintain strategy and reuse as a model item.";
}

function mostCommonError(rows, question) {
  const values = rows.map((d) => d.questionScores[question]).filter((v) => Number.isFinite(v) && v < 0.5);
  return values.length ? `Low/incorrect score (${values.length} students)` : "No dominant numeric error";
}

function topMastery(rows) {
  const counts = countBy(rows.map((d) => d.mastery));
  return Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] || "NA";
}

function topDomainMastery(rows, domain) {
  const avgScore = avg(rows.map((r) => r.domainScores[domain]));
  if (avgScore >= 3.2) return "Advanced";
  if (avgScore >= 2.4) return "Proficient";
  if (avgScore >= 1.2) return "Basic";
  return "Below Basic";
}

function domainMastery(row, domain) {
  const score = row.domainScores[domain];
  if (score >= 3.2) return "Advanced";
  if (score >= 2.4) return "Proficient";
  if (score >= 1.2) return "Basic";
  return "Below Basic";
}

function scoreQuestion(value) {
  const n = num(value);
  if (Number.isFinite(n)) return n > 1 ? n / 4 : n;
  return Number.NaN;
}

function scoreBaselineAnswerChoices(rows) {
  const answerKey = inferBaselineAnswerKey(rows);
  rows.forEach((row) => {
    QUESTIONS.forEach((question) => {
      if (Number.isFinite(row.questionScores[question])) return;
      const expected = answerKey[question];
      const actual = normalizeAnswer(row.questionResponses[question]);
      if (expected && actual) row.questionScores[question] = actual === expected ? 1 : 0;
    });
  });
}

function inferBaselineAnswerKey(rows) {
  const key = {};
  Object.entries(DOMAINS).forEach(([domain, questions]) => {
    const highScorers = rows.filter((row) => Number.isFinite(row.domainScores[domain]) && row.domainScores[domain] >= 3.8);
    questions.forEach((question) => {
      const counts = countBy(highScorers.map((row) => normalizeAnswer(row.questionResponses[question])).filter(Boolean));
      const [answer] = Object.entries(counts).sort((a, b) => b[1] - a[1])[0] || [];
      if (answer) key[question] = answer;
    });
  });
  return key;
}

function normalizeAnswer(value) {
  const answer = clean(value).toUpperCase().replace(/\s+/g, "");
  return /^[A-D]$/.test(answer) ? answer : "";
}

function num(value) {
  const parsed = Number(String(value).trim());
  return Number.isFinite(parsed) ? parsed : Number.NaN;
}

function safe(value) {
  return Number.isFinite(value) ? value : 0;
}

function clean(value) {
  return String(value ?? "").replace(/\uFEFF/g, "").trim();
}

function normalizeHeader(value) {
  return clean(value).toLowerCase().replace(/\s+/g, " ").replace(/\s*\(\s*/g, " (").replace(/\s*\)\s*/g, ")");
}

function normalizeDistrict(value) {
  if (/mumbai/i.test(value) && /suburban/i.test(value)) return "Mumbai (Suburban)";
  if (/bangaluru|bengaluru|bangalore/i.test(value)) return "Bengaluru";
  return value;
}

function normalizeGender(value) {
  if (/^m(ale)?$/i.test(value)) return "Male";
  if (/^f(emale)?$/i.test(value)) return "Female";
  return value;
}

function studentKey(udise, name, grade, gender) {
  return [udise, name, grade, gender].map((v) => clean(v).toLowerCase().replace(/\s+/g, " ")).join("|");
}

function questionDomain(question) {
  return Object.entries(DOMAINS).find(([, qs]) => qs.includes(question))?.[0] || "Unknown";
}

function difficultyLabel(pct) {
  if (!Number.isFinite(pct)) return "Unknown";
  if (pct < 0.4) return "Hard";
  if (pct < 0.7) return "Moderate";
  return "Easy";
}

function groupValues(rows, key) {
  return [...new Set(rows.map((r) => r[key]).filter(Boolean))].sort(naturalSort);
}

function countBy(values) {
  return values.reduce((acc, value) => {
    if (value) acc[value] = (acc[value] || 0) + 1;
    return acc;
  }, {});
}

function avg(values) {
  const nums = values.filter(Number.isFinite);
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : Number.NaN;
}

function median(values) {
  const nums = values.filter(Number.isFinite).sort((a, b) => a - b);
  if (!nums.length) return Number.NaN;
  const mid = Math.floor(nums.length / 2);
  return nums.length % 2 ? nums[mid] : (nums[mid - 1] + nums[mid]) / 2;
}

function mode(values) {
  const counts = countBy(values.filter(Number.isFinite).map((v) => v.toFixed(2)));
  return Number(Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0]);
}

function variance(values) {
  const nums = values.filter(Number.isFinite);
  const m = avg(nums);
  return avg(nums.map((v) => (v - m) ** 2));
}

function std(values) {
  return Math.sqrt(variance(values));
}

function iqr(values) {
  const nums = values.filter(Number.isFinite).sort((a, b) => a - b);
  return quantile(nums, 0.75) - quantile(nums, 0.25);
}

function quantile(sorted, q) {
  if (!sorted.length) return Number.NaN;
  const pos = (sorted.length - 1) * q;
  const base = Math.floor(pos);
  const rest = pos - base;
  return sorted[base + 1] === undefined ? sorted[base] : sorted[base] + rest * (sorted[base + 1] - sorted[base]);
}

function percentile(value, values) {
  const nums = values.filter(Number.isFinite);
  return Math.round((nums.filter((v) => v <= value).length / Math.max(1, nums.length)) * 100);
}

function percentileCut(rows, q, bottom = false) {
  const sorted = [...rows].filter((d) => Number.isFinite(d.score)).sort((a, b) => a.score - b.score);
  const n = Math.max(1, Math.floor(sorted.length * (bottom ? q : 1 - q)));
  return bottom ? sorted.slice(0, n) : sorted.slice(-n);
}

function corr(a, b) {
  const pairs = a.map((v, i) => [v, b[i]]).filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (pairs.length < 2) return 0;
  const ax = avg(pairs.map(([x]) => x));
  const by = avg(pairs.map(([, y]) => y));
  const nume = pairs.reduce((sum, [x, y]) => sum + (x - ax) * (y - by), 0);
  const den = Math.sqrt(pairs.reduce((sum, [x]) => sum + (x - ax) ** 2, 0) * pairs.reduce((sum, [, y]) => sum + (y - by) ** 2, 0));
  return den ? nume / den : 0;
}

function cronbach(rows) {
  const itemVars = QUESTIONS.map((q) => variance(rows.map((r) => r.questionScores[q]))).filter(Number.isFinite);
  const totalVar = variance(rows.map((r) => QUESTIONS.reduce((sum, q) => sum + safe(r.questionScores[q]), 0)));
  const k = itemVars.length;
  return k > 1 && totalVar ? (k / (k - 1)) * (1 - itemVars.reduce((a, b) => a + b, 0) / totalVar) : Number.NaN;
}

function ci95(values) {
  const nums = values.filter(Number.isFinite);
  return nums.length > 1 ? 1.96 * std(nums) / Math.sqrt(nums.length) : 0;
}

function maxBy(rows, key) {
  return rows.filter((r) => Number.isFinite(r[key])).sort((a, b) => b[key] - a[key])[0];
}

function minBy(rows, key) {
  return rows.filter((r) => Number.isFinite(r[key])).sort((a, b) => a[key] - b[key])[0];
}

function fmt(value) {
  return Number.isFinite(Number(value)) ? Number(value).toFixed(2) : "NA";
}

function fmtInt(value) {
  return Number(value || 0).toLocaleString("en-IN");
}

function cap(value) {
  return String(value).charAt(0).toUpperCase() + String(value).slice(1);
}

function naturalSort(a, b) {
  return String(a).localeCompare(String(b), undefined, { numeric: true, sensitivity: "base" });
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[c]);
}

function layout(title, xTitle, yTitle, extras = {}) {
  return {
    title: { text: title, font: { size: 14 } },
    margin: { t: 44, r: 24, b: 70, l: 58 },
    paper_bgcolor: "rgba(0,0,0,0)",
    plot_bgcolor: "rgba(0,0,0,0)",
    xaxis: { title: xTitle, automargin: true },
    yaxis: { title: yTitle, automargin: true },
    legend: { orientation: "h", y: -0.2 },
    ...extras,
  };
}

function config() {
  return { responsive: true, displaylogo: false };
}
