const plots = [
  ["Overview", "Overview Domain Growth", "full_dashboard_report_figures/01-overview-domain-growth.png"],
  ["Overview", "Overview Score Boxplot", "full_dashboard_report_figures/02-overview-score-boxplot.png"],
  ["Overview", "Overview Mastery Mix", "full_dashboard_report_figures/03-overview-mastery-mix.png"],
  ["Overview", "Overview District Comparison", "full_dashboard_report_figures/04-overview-district-comparison.png"],
  ["Domain", "Domain Question Overall", "full_dashboard_report_figures/05-domain-question-overall.png"],
  ["Domain", "Domain Gender CI", "full_dashboard_report_figures/06-domain-gender-ci.png"],
  ["Domain", "Domain Grade Line", "full_dashboard_report_figures/07-domain-grade-line.png"],
  ["Domain", "Domain District View", "full_dashboard_report_figures/08-domain-district-view.png"],
  ["Domain", "Domain Scale 4 Comparison", "full_dashboard_report_figures/09-domain-scale4-comparison.png"],
  ["Domain", "Domain Distribution", "full_dashboard_report_figures/10-domain-distribution.png"],
  ["Domain", "Domain Boxplot", "full_dashboard_report_figures/11-domain-boxplot.png"],
  ["Domain", "Domain Mastery", "full_dashboard_report_figures/12-domain-mastery.png"],
  ["School", "School Scale 4 Comparison", "full_dashboard_report_figures/13-school-scale4-comparison.png"],
  ["School", "School Domain Performance", "full_dashboard_report_figures/14-school-domain-performance.png"],
  ["School", "School Score Boxplot", "full_dashboard_report_figures/15-school-score-boxplot.png"],
  ["School", "School Mastery Mix", "full_dashboard_report_figures/16-school-mastery-mix.png"],
  ["District", "District Schools Students", "full_dashboard_report_figures/17-district-schools-students.png"],
  ["District", "District Score Boxplot", "full_dashboard_report_figures/18-district-score-boxplot.png"],
  ["District", "District Question Heatmap", "full_dashboard_report_figures/19-district-question-heatmap.png"],
  ["District", "District Weak Strong Table", "full_dashboard_report_figures/20-district-weak-strong-table.png"],
  ["LEA", "LEA Question Performance", "full_dashboard_report_figures/21-lea-question-performance.png"],
  ["LEA", "LEA Domain Performance", "full_dashboard_report_figures/22-lea-domain-performance.png"],
  ["LEA", "LEA Mastery Distribution", "full_dashboard_report_figures/23-lea-mastery-distribution.png"],
  ["LEA", "LEA Score Boxplot", "full_dashboard_report_figures/24-lea-score-boxplot.png"],
  ["LEA", "LEA Score Distribution", "full_dashboard_report_figures/25-lea-score-distribution.png"],
  ["Grade", "Grade Learning Progression", "full_dashboard_report_figures/26-grade-learning-progression.png"],
  ["Grade", "Grade Score Boxplot", "full_dashboard_report_figures/27-grade-score-boxplot.png"],
  ["Grade", "Grade Spider Chart", "full_dashboard_report_figures/28-grade-spider-chart.png"],
  ["Grade", "Grade Difficulty Progression", "full_dashboard_report_figures/29-grade-difficulty-progression.png"],
  ["Gender", "Gender Performance", "full_dashboard_report_figures/30-gender-performance.png"],
  ["Gender", "Gender Score Boxplot", "full_dashboard_report_figures/31-gender-score-boxplot.png"],
  ["Gender", "Gender Domain Gap", "full_dashboard_report_figures/32-gender-domain-gap.png"],
  ["Gender", "Gender Question Gap", "full_dashboard_report_figures/33-gender-question-gap.png"],
  ["Gender", "Gender Mastery Distribution", "full_dashboard_report_figures/34-gender-mastery-distribution.png"],
  ["Mastery", "Mastery Sankey", "full_dashboard_report_figures/35-mastery-sankey.png"],
  ["Mastery", "Mastery Student Movement Table", "full_dashboard_report_figures/36-mastery-student-movement-table.png"],
  ["Question Bank", "Question Bank Table", "full_dashboard_report_figures/37-question-bank-table.png"],
  ["IP Curriculum", "IP Sankey", "full_dashboard_report_figures/38-ip-sankey.png"],
  ["IP Curriculum", "IP Lesson Average Score", "full_dashboard_report_figures/39-ip-lesson-average-score.png"],
  ["IP Curriculum", "IP Lesson Availability", "full_dashboard_report_figures/40-ip-lesson-availability.png"],
  ["IP Curriculum", "IP Grade Score", "full_dashboard_report_figures/41-ip-grade-score.png"],
  ["IP Curriculum", "IP Gender Score", "full_dashboard_report_figures/42-ip-gender-score.png"],
  ["IP Curriculum", "IP Sub Parameter Profile", "full_dashboard_report_figures/43-ip-sub-parameter-profile.png"],
  ["IP Curriculum", "IP Detected CSV Mapping", "full_dashboard_report_figures/44-ip-detected-csv-mapping.png"],
  ["IP Curriculum", "IP Student Movement Table", "full_dashboard_report_figures/45-ip-student-movement-table.png"],
  ["Report Highlights", "Domain Growth", "report_figures/figure-01-domain-growth.png"],
  ["Report Highlights", "Mastery Mix", "report_figures/figure-02-mastery-mix.png"],
  ["Report Highlights", "District Comparison", "report_figures/figure-03-district-comparison.png"],
  ["Report Highlights", "Mastery Sankey", "report_figures/figure-04-mastery-sankey.png"],
  ["Report Highlights", "Question Bank", "report_figures/figure-05-question-bank.png"],
  ["Report Highlights", "IP Sankey", "report_figures/figure-06-ip-sankey.png"],
  ["Report Highlights", "IP Lesson Scores", "report_figures/figure-07-ip-lesson-scores.png"],
  ["Report Highlights", "IP Sub Parameters", "report_figures/figure-08-ip-sub-parameters.png"],
  ["Report Highlights", "IP Student Movement", "report_figures/figure-09-ip-student-movement.png"],
  ["Report Highlights", "Clean District Gain", "report_figures/clean-district-gain.png"],
  ["Report Highlights", "Clean Domain Growth", "report_figures/clean-domain-growth.png"],
  ["Report Highlights", "Clean IP Lessons", "report_figures/clean-ip-lessons.png"],
  ["Report Highlights", "Clean IP Movements", "report_figures/clean-ip-movements.png"],
  ["Report Highlights", "Clean IP Sub Parameters", "report_figures/clean-ip-sub-parameters.png"],
  ["Report Highlights", "Clean Mastery Movement", "report_figures/clean-mastery-movement.png"],
].map(([category, title, src]) => ({ category, title, src }));

const categoryOrder = [
  "Overview",
  "IP Curriculum",
  "Domain",
  "School",
  "District",
  "LEA",
  "Grade",
  "Gender",
  "Mastery",
  "Question Bank",
  "Report Highlights",
];
const categories = ["All", ...categoryOrder];
const state = {
  category: "All",
  query: "",
};

const gallery = document.getElementById("gallery");
const categoryTabs = document.getElementById("categoryTabs");
const searchInput = document.getElementById("searchInput");
const plotCount = document.getElementById("plotCount");

plotCount.textContent = plots.length.toString();
renderTabs();
renderGallery();

searchInput.addEventListener("input", (event) => {
  state.query = event.target.value.trim().toLowerCase();
  renderGallery();
});

function renderTabs() {
  categoryTabs.innerHTML = categories.map((category) => {
    const active = category === state.category ? "active" : "";
    return `<button class="${active}" type="button" data-category="${category}">${category}</button>`;
  }).join("");

  categoryTabs.addEventListener("click", (event) => {
    const button = event.target.closest("button[data-category]");
    if (!button) return;
    state.category = button.dataset.category;
    renderTabs();
    renderGallery();
  }, { once: true });
}

function renderGallery() {
  const filtered = plots.filter((plot) => {
    const inCategory = state.category === "All" || plot.category === state.category;
    const searchable = `${plot.category} ${plot.title} ${plot.src}`.toLowerCase();
    return inCategory && (!state.query || searchable.includes(state.query));
  });

  if (!filtered.length) {
    gallery.innerHTML = `<div class="empty">No plots match this search.</div>`;
    return;
  }

  if (state.category !== "All") {
    gallery.innerHTML = `
      <section class="plot-section">
        <div class="section-heading">
          <h2>${state.category}</h2>
          <span>${filtered.length} plots</span>
        </div>
        <div class="plot-grid">${filtered.map(renderPlot).join("")}</div>
      </section>
    `;
    return;
  }

  gallery.innerHTML = categoryOrder.map((category) => {
    const categoryPlots = filtered.filter((plot) => plot.category === category);
    if (!categoryPlots.length) return "";
    return `
      <section class="plot-section" id="${category.toLowerCase().replaceAll(" ", "-")}">
        <div class="section-heading">
          <h2>${category}</h2>
          <span>${categoryPlots.length} plots</span>
        </div>
        <div class="plot-grid">${categoryPlots.map(renderPlot).join("")}</div>
      </section>
    `;
  }).join("");
}

function renderPlot(plot) {
  return `
    <article class="plot-card">
      <a href="${plot.src}" target="_blank" rel="noopener">
        <img src="${plot.src}" alt="${plot.title}" loading="lazy" />
      </a>
      <div class="plot-meta">
        <span>${plot.category}</span>
        <h2>${plot.title}</h2>
      </div>
    </article>
  `;
}
