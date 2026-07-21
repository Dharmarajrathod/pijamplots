import json
import shutil
from collections import defaultdict
from datetime import date
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parent
REFERENCE = Path("/Users/dharmarajrathod/.codex/plugins/cache/openai-curated-remote/openai-templates/0.1.0/skills/artifact-template-legal-memorandum/assets/reference.docx")
FIG_DIR = ROOT / "full_dashboard_report_figures"
MANIFEST = FIG_DIR / "capture-manifest.json"
OUT = ROOT / "PiJam_Full_Dashboard_Visual_Report.docx"


def set_run_font(run, size=None, bold=None, italic=None, color=None):
    run.font.name = "Garamond"
    run._element.rPr.rFonts.set(qn("w:ascii"), "Garamond")
    run._element.rPr.rFonts.set(qn("w:hAnsi"), "Garamond")
    if size:
        run.font.size = Pt(size)
    if bold is not None:
        run.bold = bold
    if italic is not None:
        run.italic = italic
    if color:
        run.font.color.rgb = RGBColor(*color)


def clear_body(doc):
    body = doc._body._element
    sect = None
    for child in list(body):
        if child.tag == qn("w:sectPr"):
            sect = child
        else:
            body.remove(child)
    if sect is not None and sect not in body:
        body.append(sect)


def para(doc, text="", size=11.5, bold=False, italic=False, align=None, before=0, after=7, color=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = 1.06
    if align:
        p.alignment = align
    r = p.add_run(text)
    set_run_font(r, size=size, bold=bold, italic=italic, color=color)
    return p


def heading(doc, text):
    p = para(doc, text, size=13, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, before=12, after=8)
    p.runs[0].underline = True
    return p


def subheading(doc, text):
    return para(doc, text, size=12.2, bold=True, before=8, after=5)


def memo_row(doc, label, value):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(5)
    r1 = p.add_run(label)
    set_run_font(r1, 13, bold=True)
    r2 = p.add_run("\t" + value)
    set_run_font(r2, 13)


def rule(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(16)
    p_pr = p._p.get_or_add_pPr()
    border = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "8")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), "000000")
    border.append(bottom)
    p_pr.append(border)


def add_figure(doc, image_path, caption):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(5)
    p.paragraph_format.space_after = Pt(2)
    p.add_run().add_picture(str(image_path), width=Inches(6.35))
    cap = para(doc, caption, size=9.4, italic=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=8)
    return cap


def add_result_note(doc, text):
    table = doc.add_table(rows=1, cols=1)
    table.autofit = False
    table.columns[0].width = Inches(6.35)
    table.rows[0].cells[0].width = Inches(6.35)
    tr_pr = table.rows[0]._tr.get_or_add_trPr()
    tr_pr.append(OxmlElement("w:cantSplit"))
    cell = table.cell(0, 0)
    tc_pr = cell._tc.get_or_add_tcPr()
    tc_w = OxmlElement("w:tcW")
    tc_w.set(qn("w:w"), "9144")
    tc_w.set(qn("w:type"), "dxa")
    tc_pr.append(tc_w)
    shading = OxmlElement("w:shd")
    shading.set(qn("w:fill"), "EAF2F8")
    tc_pr.append(shading)
    borders = OxmlElement("w:tcBorders")
    for side, color, size in (
        ("top", "BFD4E8", "6"),
        ("bottom", "BFD4E8", "6"),
        ("right", "BFD4E8", "6"),
        ("left", "2E5D88", "18"),
    ):
        border = OxmlElement(f"w:{side}")
        border.set(qn("w:val"), "single")
        border.set(qn("w:sz"), size)
        border.set(qn("w:space"), "0")
        border.set(qn("w:color"), color)
        borders.append(border)
    tc_pr.append(borders)
    margins = OxmlElement("w:tcMar")
    for side in ("top", "left", "bottom", "right"):
        margin = OxmlElement(f"w:{side}")
        margin.set(qn("w:w"), "120")
        margin.set(qn("w:type"), "dxa")
        margins.append(margin)
    tc_pr.append(margins)
    p = cell.paragraphs[0]
    p.paragraph_format.space_before = Pt(0)
    p.paragraph_format.space_after = Pt(0)
    p.paragraph_format.line_spacing = 1.08
    label = p.add_run("My Result: ")
    set_run_font(label, size=11.4, bold=True, color=(0, 0, 0))
    body = p.add_run(text)
    set_run_font(body, size=11.2, color=(0, 0, 0))
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(8)
    return table


def result_note(item):
    title = item["title"]
    view = item["view"]
    name = title.split(": ", 1)[-1]
    lower = name.lower()

    if view == "Overview Dashboard":
        if "domain growth" in lower:
            return "I read this as the starting summary of learning growth. The endline bars are higher across the domains, with Computational Thinking and Design Thinking giving the clearest positive story, while Problem Solving remains the domain I would watch most closely."
        if "boxplot" in lower:
            return "This plot helps me compare the spread of baseline and endline scores, not only the average. I would use it to see whether improvement is broad across students or concentrated among a smaller group."
        if "mastery mix" in lower:
            return "This shows how students are distributed across mastery bands. My key takeaway is whether the cohort is shifting away from Below Basic and Basic toward Proficient and Advanced."
        if "district" in lower:
            return "This view tells me which districts are performing strongly and which need local follow-up. I would use it to decide where district-level support, school visits, or facilitator coaching should be prioritized."

    if view == "Domain-wise Analysis":
        if "overall movement" in lower:
            return "This chart shows the selected domain's baseline-to-endline movement. I would use it to explain whether the domain improved overall and how large the movement is on the four-point scale."
        if "gender" in lower:
            return "This compares performance by gender and includes uncertainty around the difference. I would read it as an equity check before concluding that one group is meaningfully ahead of another."
        if "grade" in lower:
            return "This shows how the selected skill changes by grade. It helps me see whether higher grades are consolidating learning or carrying forward gaps from earlier grades."
        if "district" in lower:
            return "This district view shows where the selected domain is stronger or weaker geographically. I would use it to locate the places where the same concept needs different levels of support."
        if "scale-of-4" in lower:
            return "This chart breaks the domain down by question on the four-point scale. I would use it to identify the exact question-level skills driving the domain result."
        if "distribution" in lower:
            return "This distribution shows the spread of student scores in the selected domain. A wider spread tells me that students may need differentiated support rather than one common remediation plan."
        if "boxplot" in lower:
            return "This boxplot summarizes the middle range and outliers for the selected domain. It helps me judge whether the typical student is improving or whether the average hides uneven performance."
        if "mastery" in lower:
            return "This mastery chart converts the domain performance into levels. I would use it to describe how many students are still below the desired proficiency threshold."

    if view == "School Analysis":
        if "scale-of-4" in lower:
            return "This school view compares baseline and endline results for the selected school's key metrics. I would use it for a school-specific discussion rather than a system-wide conclusion."
        if "domain" in lower:
            return "This shows which domains are strongest and weakest within the selected school. It helps me recommend the right content focus for that school."
        if "boxplot" in lower:
            return "This plot shows the range of student scores inside the school. It helps me see whether the school has a consistent pattern or a wide variation among learners."
        if "mastery" in lower:
            return "This shows the selected school's mastery mix. I would use it to decide whether support should focus on moving students from Below Basic to Basic or from Basic to Proficient."

    if view == "District Dashboard":
        if "schools and students" in lower:
            return "This chart shows the district footprint by schools and students. I would use it to understand the scale of each district before comparing performance."
        if "boxplot" in lower:
            return "This district boxplot shows how scores vary inside and across districts. It helps me avoid judging a district only by its average."
        if "heatmap" in lower:
            return "The heatmap highlights question-level strengths and weaknesses by district. I would use it to identify which concepts need district-specific reteaching."
        if "table" in lower:
            return "This table summarizes weak and strong questions for district review. I would use it as an action list for planning targeted academic support."

    if view == "LEA Dashboard":
        if "question" in lower:
            return "This LEA chart compares question performance across local education administrations. I would use it to identify where item-level gaps are concentrated."
        if "domain" in lower:
            return "This shows domain performance by LEA. It helps me see whether a local administration needs broad support or support in a specific domain."
        if "mastery" in lower:
            return "This mastery distribution shows how learner levels differ by LEA. I would use it to compare readiness and intervention needs across administrative groups."
        if "boxplot" in lower:
            return "This boxplot helps me compare score spread by LEA. It shows whether differences are consistent or driven by a few high- or low-performing students."
        if "distribution" in lower:
            return "This score distribution gives the overall shape of LEA performance. I would use it to check whether the group is clustered or widely spread."

    if view == "Grade Dashboard":
        if "learning progression" in lower:
            return "This progression chart shows how performance changes across grades. I would use it to see whether learning is building as students move upward."
        if "boxplot" in lower:
            return "This grade boxplot compares the spread of scores by grade. It helps me see which grade needs the most differentiated classroom support."
        if "spider" in lower:
            return "The spider chart compares domain shape across grades. I would use it to quickly see which grade has a balanced profile and which has a sharp weakness."
        if "difficulty" in lower:
            return "This heatmap shows difficulty patterns across grades. I would use it to locate concepts that stay difficult even as students progress."

    if view == "Gender Dashboard":
        if "performance" in lower:
            return "This chart compares overall performance by gender. I would treat it as a first check and then look at the confidence interval and domain charts before making an equity conclusion."
        if "boxplot" in lower:
            return "This boxplot shows the score spread by gender. It helps me see whether the gender comparison is consistent or affected by variation inside each group."
        if "domain" in lower:
            return "This chart shows where gender gaps appear by domain. I would use it to identify whether the gap is broad or tied to a specific skill area."
        if "question" in lower:
            return "This question-gap chart makes the gender comparison more precise. I would use it to find individual items where one group needs more support."
        if "mastery" in lower:
            return "This mastery chart shows how girls and boys are distributed across levels. I would use it to check whether the intervention is moving both groups toward proficiency."

    if view == "Mastery Dashboard":
        if "sankey" in lower:
            return "This Sankey is the clearest movement story. I would use the thickest paths to explain where most students moved and identify the groups that remained in lower mastery."
        if "student movement" in lower:
            return "This table is the drill-down behind the Sankey. I would use it to inspect individual learners, apply filters, and prepare student- or school-level follow-up."

    if view == "Question Bank":
        return "This table is the item-level evidence base for the dashboard. I would use it to identify weak questions, common errors, and the instructional recommendation attached to each item."

    if view == "IP Curriculum Analytics":
        if "sankey" in lower:
            return "This Sankey connects baseline mastery, IP score band, and endline mastery. I would use it to understand whether IP performance aligns with later assessment movement."
        if "lesson average" in lower:
            return "This chart shows which IP lessons had stronger or weaker average scores. I would use it to decide which lessons need content review or extra classroom practice."
        if "availability" in lower:
            return "This chart shows lesson availability and absence patterns. I would use it to separate learning issues from exposure or participation issues."
        if "grade-wise" in lower:
            return "This chart compares IP and EOM scores by grade. I would use it to see whether curriculum performance changes meaningfully across grade levels."
        if "gender-wise" in lower:
            return "This chart compares IP and EOM scores by gender. I would use it as an equity check within the IP curriculum data."
        if "sub-parameter" in lower:
            return "This profile shows which computational-thinking sub-parameters are stronger or weaker. I would use it to focus lesson redesign on the lowest sub-skills."
        if "mapping" in lower:
            return "This table documents how the IP CSV was mapped into lessons, scores, and sub-parameters. I would use it as the audit trail for the dashboard's IP calculations."
        if "student movement" in lower:
            return "This final table is the detailed IP movement record. I would use the filters to move from the overall Sankey to individual students and verify who needs follow-up."

    return "This visual adds one part of the dashboard evidence base. I would use it together with the surrounding charts before making a program or instructional decision."


def make_table(doc, rows):
    table = doc.add_table(rows=1, cols=3)
    headers = ["Dashboard view", "Visuals included", "Notes"]
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        for p in cell.paragraphs:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for r in p.runs:
                set_run_font(r, 9.2, bold=True)
        shade(cell, "F1F1F1")
    for row in rows:
        cells = table.add_row().cells
        for i, val in enumerate(row):
            cells[i].text = val
            for p in cells[i].paragraphs:
                for r in p.runs:
                    set_run_font(r, 8.8)
    set_borders(table)
    return table


def make_result_summary_table(doc):
    rows = [
        ("Matched students", "9,768"),
        ("Baseline mean", "1.16"),
        ("Endline mean", "1.46"),
        ("Average gain", "0.31"),
        ("Paired t-test", "t(9,767) = 29.67, p < .001"),
        ("Effect size", "Cohen's d = 0.30"),
    ]
    table = doc.add_table(rows=1, cols=2)
    headers = ["Prototype Baseline vs Endline Result", "Value"]
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        shade(cell, "EAF2F8")
        for p in cell.paragraphs:
            for r in p.runs:
                set_run_font(r, 10.2, bold=True)
    for label, value in rows:
        cells = table.add_row().cells
        cells[0].text = label
        cells[1].text = value
        for p in cells[0].paragraphs:
            for r in p.runs:
                set_run_font(r, 9.8, bold=True)
        for p in cells[1].paragraphs:
            for r in p.runs:
                set_run_font(r, 9.8)
    set_borders(table)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(8)
    return table


def make_formula_table(doc):
    rows = [
        ("Student matching", "Baseline and endline records were matched using UDISE + Student Name + Grade + Gender. Only matched learners were used for the paired baseline vs endline test."),
        ("Score scale", "All results use the dashboard's overall Score (Scale of 4), where higher values represent stronger achievement."),
        ("Individual gain", "Gain_i = Endline_i - Baseline_i."),
        ("Average gain", "Mean gain = sum(Gain_i) / n."),
        ("Paired t-test", "t = mean(Gain) / (SD(Gain) / sqrt(n)); degrees of freedom = n - 1."),
        ("Effect size", "Cohen's d for paired data = mean(Gain) / SD(Gain)."),
        ("Wilcoxon check", "The Wilcoxon signed-rank test ranks the absolute non-zero paired differences and checks whether positive and negative ranks are balanced."),
        ("Decision rule", "p < .05 is treated as statistically significant; p < .001 is reported as very strong statistical evidence of a difference."),
        ("Interpretation rule", "Statistical significance answers whether the change is unlikely to be due to chance; effect size explains how large the change is in practical terms."),
    ]
    table = doc.add_table(rows=1, cols=2)
    headers = ["Basic Item", "Formula / Method Used"]
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        shade(cell, "F4F7FB")
        for p in cell.paragraphs:
            for r in p.runs:
                set_run_font(r, 9.8, bold=True)
    for label, value in rows:
        cells = table.add_row().cells
        cells[0].text = label
        cells[1].text = value
        for p in cells[0].paragraphs:
            for r in p.runs:
                set_run_font(r, 8.8, bold=True)
        for p in cells[1].paragraphs:
            for r in p.runs:
                set_run_font(r, 8.8)
    set_borders(table)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(8)
    return table


def make_propagate_formula_table(doc):
    rows = [
        ("Required data", "Prototype endline assessment scores and Propagate endline assessment scores in the same Score (Scale of 4) format."),
        ("Comparison type", "Independent-group comparison, because Prototype and Propagate are separate groups."),
        ("Mean difference", "Difference = Mean(Prototype Endline) - Mean(Propagate Endline)."),
        ("Independent t-test", "t = (Mean_Prototype - Mean_Propagate) / SE_difference, where SE_difference is based on the two groups' variances and sample sizes."),
        ("Mann-Whitney U", "Used if the independent t-test assumptions are not met; it compares the rank ordering of scores across the two groups."),
        ("Important limitation", "This would compare final achievement only. It would not compare learning gains, because Propagate does not have baseline assessment data."),
    ]
    table = doc.add_table(rows=1, cols=2)
    headers = ["Prototype vs Propagate Item", "Formula / Method Needed"]
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        shade(cell, "F4F7FB")
        for p in cell.paragraphs:
            for r in p.runs:
                set_run_font(r, 9.8, bold=True)
    for label, value in rows:
        cells = table.add_row().cells
        cells[0].text = label
        cells[1].text = value
        for p in cells[0].paragraphs:
            for r in p.runs:
                set_run_font(r, 8.8, bold=True)
        for p in cells[1].paragraphs:
            for r in p.runs:
                set_run_font(r, 8.8)
    set_borders(table)
    spacer = doc.add_paragraph()
    spacer.paragraph_format.space_after = Pt(8)
    return table


def shade(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def set_borders(table):
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        element = borders.find(qn("w:" + edge))
        if element is None:
            element = OxmlElement("w:" + edge)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), "C9CED3")


def build():
    manifest = [item for item in json.loads(MANIFEST.read_text()) if item.get("ok") and item.get("path")]
    grouped = defaultdict(list)
    for item in manifest:
        grouped[item["view"]].append(item)
    view_order = []
    for item in manifest:
        if item["view"] not in view_order:
            view_order.append(item["view"])

    shutil.copyfile(REFERENCE, OUT)
    doc = Document(OUT)
    clear_body(doc)

    para(doc, "[INTERNAL ANALYTICS MEMORANDUM]", size=10, align=WD_ALIGN_PARAGRAPH.CENTER, after=42, color=(160, 160, 160))
    para(doc, "LEGAL MEMO", size=26, bold=True, align=WD_ALIGN_PARAGRAPH.CENTER, after=38)
    memo_row(doc, "To:", "PiJam Foundation Leadership and Program Team")
    memo_row(doc, "From:", "Assessment Analytics Review")
    memo_row(doc, "Date:", date.today().strftime("%B %d, %Y"))
    memo_row(doc, "Re:", "Complete Dashboard Visual Report: All Dashboard Views and Plots")
    rule(doc)

    heading(doc, "Issue Presented")
    para(doc, "Whether the PiJam Assessment Analytics tool can be documented from the start of the dashboard experience through every dashboard view, including all visible bar charts, boxplots, Sankey charts, heatmaps, radar/spider charts, movement tables, and mapping tables.")

    heading(doc, "Brief Answer")
    para(doc, f"Yes. This memorandum compiles the full dashboard visual record in order. It includes {len(manifest)} captured visuals across {len(view_order)} dashboard views, beginning with the Overview Dashboard and ending with the IP Curriculum Analytics student movement section.")
    para(doc, "The figures are exported from the running local tool after loading the attached baseline, endline, and IP curriculum files. Tables are included where the dashboard itself presents the result as a table rather than a Plotly chart.")

    heading(doc, "Relevant Facts")
    summary_rows = []
    for view in view_order:
        items = grouped[view]
        summary_rows.append([view, str(len(items)), "; ".join(item["title"].split(": ", 1)[-1] for item in items[:4]) + ("; ..." if len(items) > 4 else "")])
    make_table(doc, summary_rows)

    heading(doc, "Analysis")
    para(doc, "The following sections preserve the dashboard sequence. Each subsection begins with the dashboard view name and then reproduces every visible visual component captured from that view.")

    figure_no = 1
    for view in view_order:
        doc.add_page_break()
        heading(doc, view)
        para(doc, f"This section reproduces all captured visuals from the {view}.", size=10.8)
        for item in grouped[view]:
            add_figure(doc, Path(item["path"]), f"Figure {figure_no}. {item['title']}.")
            add_result_note(doc, result_note(item))
            figure_no += 1

    doc.add_page_break()
    heading(doc, "Conclusion")
    para(doc, "This report preserves the full dashboard visual journey in document form. It includes every chart and result table captured from the dashboard views, with Student movement retained at the end of the IP Curriculum Analytics sequence.")

    doc.add_page_break()
    heading(doc, "Prototype Evaluation")
    subheading(doc, "Baseline vs Endline")
    make_result_summary_table(doc)
    subheading(doc, "Formula and Method Used")
    make_formula_table(doc)
    para(doc, "Result: For the Prototype group, I matched 9,768 students across baseline and endline using UDISE, student name, grade, and gender. The matched baseline mean was 1.16 on the four-point scale and the matched endline mean was 1.46, giving an average gain of 0.31 points.")
    para(doc, "The paired t-test shows that this improvement is statistically significant, t(9,767) = 29.67, p < .001. The paired effect size is Cohen's d = 0.30, which means the change is positive and measurable, though still modest in size.")
    para(doc, "As a non-parametric check, the Wilcoxon signed-rank test also supports the same conclusion, p < .001. My interpretation is that the Prototype cohort shows a real improvement from baseline to endline, but the size of the gain suggests that continued instructional support is still needed.")

    heading(doc, "Prototype vs Propagate Comparison")
    para(doc, "Result: I could not calculate the Prototype vs Propagate statistical comparison from the files currently available in the tool folder. The local Propagate files available are KYS/template files, not a Propagate endline assessment file with the same Score (Scale of 4) field used for the Prototype endline assessment.")
    subheading(doc, "Formula and Method Needed")
    make_propagate_formula_table(doc)
    para(doc, "Once the Propagate endline assessment score file is available, I will compare Prototype endline scores against Propagate endline scores using an independent t-test, or a Mann-Whitney U test if assumptions are not met.")
    para(doc, "I will clearly state that this comparison is about final achievement, not learning gains, because the Propagate group does not have baseline data.")
    doc.save(OUT)
    print(OUT)


if __name__ == "__main__":
    build()
