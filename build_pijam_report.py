import json
import shutil
from datetime import date
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT, WD_CELL_VERTICAL_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor


ROOT = Path(__file__).resolve().parent
REFERENCE = Path("/Users/dharmarajrathod/.codex/plugins/cache/openai-curated-remote/openai-templates/0.1.0/skills/artifact-template-legal-memorandum/assets/reference.docx")
FIG_DIR = ROOT / "report_figures"
DATA_PATH = FIG_DIR / "report-data.json"
OUT = ROOT / "PiJam_Assessment_Analytics_Report.docx"


def fmt_int(value):
    return f"{int(value):,}"


def fmt(value):
    if value is None:
        return "NA"
    return f"{float(value):.2f}"


def set_run_font(run, size=None, bold=None, color=None, italic=None):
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


def add_para(doc, text="", size=12, align=None, before=0, after=8, line=1.08, bold=False, italic=False, color=None):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(before)
    p.paragraph_format.space_after = Pt(after)
    p.paragraph_format.line_spacing = line
    if align:
        p.alignment = align
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, italic=italic, color=color)
    return p


def add_heading(doc, text):
    p = add_para(doc, text, size=13, align=WD_ALIGN_PARAGRAPH.CENTER, before=14, after=8, bold=True)
    p.runs[0].underline = True
    return p


def add_small_heading(doc, text):
    return add_para(doc, text, size=12, before=10, after=4, bold=True)


def add_memo_row(doc, label, value):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(5)
    p.paragraph_format.line_spacing = 1.05
    r1 = p.add_run(label)
    set_run_font(r1, 13, bold=True)
    r2 = p.add_run("\t" + value)
    set_run_font(r2, 13)


def add_rule(doc):
    p = doc.add_paragraph()
    p.paragraph_format.space_before = Pt(12)
    p.paragraph_format.space_after = Pt(18)
    p_pr = p._p.get_or_add_pPr()
    border = OxmlElement("w:pBdr")
    bottom = OxmlElement("w:bottom")
    bottom.set(qn("w:val"), "single")
    bottom.set(qn("w:sz"), "8")
    bottom.set(qn("w:space"), "1")
    bottom.set(qn("w:color"), "000000")
    border.append(bottom)
    p_pr.append(border)


def add_table(doc, headers, rows, widths=None, font_size=9):
    table = doc.add_table(rows=1, cols=len(headers))
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    set_table_borders(table)
    hdr = table.rows[0].cells
    for i, header in enumerate(headers):
        hdr[i].text = str(header)
        shade_cell(hdr[i], "F1F1F1")
        for p in hdr[i].paragraphs:
            p.alignment = WD_ALIGN_PARAGRAPH.CENTER
            for run in p.runs:
                set_run_font(run, size=font_size, bold=True)
        hdr[i].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
    for row in rows:
        cells = table.add_row().cells
        for i, value in enumerate(row):
            cells[i].text = str(value)
            cells[i].vertical_alignment = WD_CELL_VERTICAL_ALIGNMENT.CENTER
            for p in cells[i].paragraphs:
                p.paragraph_format.space_after = Pt(0)
                p.alignment = WD_ALIGN_PARAGRAPH.CENTER if i > 0 else WD_ALIGN_PARAGRAPH.LEFT
                for run in p.runs:
                    set_run_font(run, size=font_size)
    if widths:
        for row in table.rows:
            for i, width in enumerate(widths):
                row.cells[i].width = Inches(width)
    doc.add_paragraph().paragraph_format.space_after = Pt(4)
    return table


def set_table_borders(table):
    tbl_pr = table._tbl.tblPr
    borders = tbl_pr.first_child_found_in("w:tblBorders")
    if borders is None:
        borders = OxmlElement("w:tblBorders")
        tbl_pr.append(borders)
    for edge in ("top", "left", "bottom", "right", "insideH", "insideV"):
        tag = "w:" + edge
        element = borders.find(qn(tag))
        if element is None:
            element = OxmlElement(tag)
            borders.append(element)
        element.set(qn("w:val"), "single")
        element.set(qn("w:sz"), "4")
        element.set(qn("w:space"), "0")
        element.set(qn("w:color"), "C9CED3")


def shade_cell(cell, fill):
    tc_pr = cell._tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), fill)
    tc_pr.append(shd)


def add_bullets(doc, items):
    for index, item in enumerate(items, 1):
        p = doc.add_paragraph()
        p.paragraph_format.space_after = Pt(5)
        marker = p.add_run(f"Recommendation {index}: ")
        set_run_font(marker, size=11, bold=True)
        run = p.add_run(item)
        set_run_font(run, size=11)


def add_figure(doc, image_path, caption, width=6.1):
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    p.paragraph_format.space_before = Pt(8)
    p.paragraph_format.space_after = Pt(4)
    p.add_run().add_picture(str(image_path), width=Inches(width))
    cap = add_para(doc, caption, size=9.5, align=WD_ALIGN_PARAGRAPH.CENTER, after=8, italic=True)
    return cap


def font(size, bold=False):
    candidates = [
        "/System/Library/Fonts/Supplemental/Arial Bold.ttf" if bold else "/System/Library/Fonts/Supplemental/Arial.ttf",
        "/Library/Fonts/Arial Bold.ttf" if bold else "/Library/Fonts/Arial.ttf",
        "/System/Library/Fonts/Helvetica.ttc",
    ]
    for candidate in candidates:
        try:
            return ImageFont.truetype(candidate, size)
        except OSError:
            continue
    return ImageFont.load_default()


def draw_title(draw, title, width):
    title_font = font(26, True)
    box = draw.textbbox((0, 0), title, font=title_font)
    draw.text(((width - (box[2] - box[0])) / 2, 28), title, fill="#1D252C", font=title_font)


def make_bar(path, labels, series, title, ylabel, colors):
    width, height = 1400, 720
    img = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(img)
    draw_title(draw, title, width)
    left, top, right, bottom = 105, 130, width - 55, height - 150
    values = [v for _, vals in series for v in vals]
    max_value = max(values) * 1.18 if values else 1
    for i in range(5):
        y = bottom - i * (bottom - top) / 4
        draw.line((left, y, right, y), fill="#E4E8EB", width=2)
        draw.text((28, y - 10), f"{max_value * i / 4:.1f}", fill="#5F6B75", font=font(18))
    group_w = (right - left) / max(1, len(labels))
    bar_w = min(70, group_w / (len(series) + 1.2))
    for group_idx, label in enumerate(labels):
        center = left + group_w * group_idx + group_w / 2
        for idx, ((name, vals), color) in enumerate(zip(series, colors)):
            value = vals[group_idx]
            x0 = center - (len(series) * bar_w) / 2 + idx * bar_w + 4
            x1 = x0 + bar_w - 8
            y0 = bottom - (value / max_value) * (bottom - top)
            draw.rectangle((x0, y0, x1, bottom), fill=color)
            draw.text((x0 - 2, y0 - 24), f"{value:.2f}", fill="#1D252C", font=font(16))
        short = label.replace("Computational Thinking", "Comp. Thinking").replace("Artificial Intelligence", "AI")
        tx = center - min(76, len(short) * 4)
        draw.text((tx, bottom + 20), short, fill="#38454F", font=font(17))
    draw.text((left, height - 54), ylabel, fill="#5F6B75", font=font(18))
    if len(series) > 1:
        lx = left
        for (name, _), color in zip(series, colors):
            draw.rectangle((lx, 88, lx + 20, 108), fill=color)
            draw.text((lx + 28, 84), name, fill="#38454F", font=font(18))
            lx += 150
    img.save(path)


def make_horizontal(path, labels, values, title, xlabel, color="#327b84"):
    width, height = 1400, 720
    img = Image.new("RGB", (width, height), "white")
    draw = ImageDraw.Draw(img)
    draw_title(draw, title, width)
    left, top, right, bottom = 470, 115, width - 80, height - 70
    min_value = min(values) if values else 0
    max_value = max(values) if values else 1
    span_min = min(0, min_value)
    span_max = max(0.01, max_value)
    span = (span_max - span_min) * 1.12
    zero_x = left + ((0 - span_min) / span) * (right - left)
    row_h = (bottom - top) / max(1, len(labels))
    for i, (label, value) in enumerate(zip(labels, values)):
        y = top + i * row_h + row_h * 0.18
        bar_h = row_h * 0.48
        short = str(label)
        if len(short) > 52:
            short = short[:49] + "..."
        draw.text((36, y - 2), short, fill="#38454F", font=font(17))
        x1 = left + ((value - span_min) / span) * (right - left)
        draw.rectangle((min(zero_x, x1), y, max(zero_x, x1), y + bar_h), fill=color if value >= 0 else "#B94A55")
        label_value = f"{value:.2f}" if isinstance(value, float) else f"{value:,}"
        draw.text((x1 + 8, y - 1), label_value, fill="#1D252C", font=font(17))
    draw.line((zero_x, top - 8, zero_x, bottom), fill="#AEB7BF", width=2)
    draw.text((left, height - 38), xlabel, fill="#5F6B75", font=font(18))
    img.save(path)


def create_clean_figures(data):
    paths = {}
    domains = data["domains"]
    paths["domain"] = FIG_DIR / "clean-domain-growth.png"
    make_bar(
        paths["domain"],
        [d["domain"] for d in domains],
        [("Baseline", [d["baseline"] for d in domains]), ("Endline", [d["endline"] for d in domains])],
        "Domain Growth: Baseline vs Endline",
        "Average score on scale of 4",
        ["#91A6BC", "#3F8D65"],
    )
    paths["district"] = FIG_DIR / "clean-district-gain.png"
    make_horizontal(paths["district"], [d["district"] for d in data["districts"]], [d["avgGain"] for d in data["districts"]], "Average Gain by District", "Gain")
    paths["mastery"] = FIG_DIR / "clean-mastery-movement.png"
    make_horizontal(paths["mastery"], [m["movement"] for m in data["masteryMoves"]], [m["count"] for m in data["masteryMoves"]], "Top Baseline to Endline Mastery Movements", "Students", "#805F9F")
    paths["ip_lessons"] = FIG_DIR / "clean-ip-lessons.png"
    make_bar(paths["ip_lessons"], [l["lesson"] for l in data["ipLessons"]], [("Average", [l["average"] for l in data["ipLessons"]])], "IP Lesson Average Scores", "Average score", ["#327B84"])
    paths["ip_sub"] = FIG_DIR / "clean-ip-sub-parameters.png"
    make_horizontal(paths["ip_sub"], [p["parameter"] for p in data["ipSubParameters"][:10]], [p["average"] for p in data["ipSubParameters"][:10]], "Lowest IP Sub-Parameter Averages", "Average score", "#AA7A2B")
    paths["ip_moves"] = FIG_DIR / "clean-ip-movements.png"
    make_horizontal(paths["ip_moves"], [m["movement"] for m in data["ipMoves"]], [m["count"] for m in data["ipMoves"]], "Top Baseline to IP to Endline Movements", "Students", "#4F79A8")
    return paths


def build_doc(data, figures):
    shutil.copyfile(REFERENCE, OUT)
    doc = Document(OUT)
    clear_body(doc)

    add_para(doc, "[INTERNAL ANALYTICS MEMORANDUM]", size=10, align=WD_ALIGN_PARAGRAPH.CENTER, after=42, color=(160, 160, 160))
    title = add_para(doc, "LEGAL MEMO", size=26, align=WD_ALIGN_PARAGRAPH.CENTER, after=38, bold=True)
    add_memo_row(doc, "To:", "PiJam Foundation Leadership and Program Team")
    add_memo_row(doc, "From:", "Assessment Analytics Review")
    add_memo_row(doc, "Date:", date.today().strftime("%B %d, %Y"))
    add_memo_row(doc, "Re:", "Assessment Analytics, IP Curriculum Results, and Student Movement Review")
    add_rule(doc)

    s = data["summary"]
    add_heading(doc, "Issue Presented")
    add_para(doc, "Whether the AY2025-26 baseline, endline, and IP curriculum data show meaningful learning movement and where PiJam should prioritize program support, curriculum reinforcement, and school-level follow-up.", size=11.5)

    add_heading(doc, "Brief Answer")
    add_para(doc, f"Yes. The matched assessment data show a positive average gain of {fmt(s['avgGain'])} points on a four-point scale across {fmt_int(s['matchedLearners'])} matched learners. Endline performance remains concentrated at Basic, so the result is encouraging but not sufficient: the strongest program signal is movement out of lower mastery, while the clearest operational need is continued support for students who remain Below Basic or Basic.", size=11.5)
    add_para(doc, f"The IP curriculum file adds {fmt_int(s['ipRows'])} records and {fmt_int(s['ipMatches'])} three-file matches. Average IP score is {fmt(s['ipAvg'])}, which indicates that curriculum participation and assessment movement should be reviewed together rather than treated as separate reporting streams.", size=11.5)

    add_heading(doc, "Relevant Facts")
    add_table(doc, ["Metric", "Result", "Interpretation"], [
        ["Baseline records", fmt_int(s["baselineStudents"]), "Initial assessment coverage"],
        ["Endline records", fmt_int(s["endlineStudents"]), "Summative assessment coverage"],
        ["Matched learners", fmt_int(s["matchedLearners"]), "Students matched across baseline and endline"],
        ["Baseline average", fmt(s["baselineAvg"]), "Starting score on scale of 4"],
        ["Endline average", fmt(s["endlineAvg"]), "Ending score on scale of 4"],
        ["Average gain", fmt(s["avgGain"]), "Matched student improvement"],
        ["Overall endline mastery", s["overallMastery"], "Most common endline level"],
        ["Schools / districts", f"{fmt_int(s['schools'])} / {fmt_int(s['districts'])}", "Reported footprint"],
        ["IP rows / matches", f"{fmt_int(s['ipRows'])} / {fmt_int(s['ipMatches'])}", "Curriculum rows and three-file matches"],
    ], widths=[1.65, 1.45, 3.25], font_size=8.8)

    add_heading(doc, "Analysis")
    add_small_heading(doc, "1. Overall assessment movement is positive, but the endline level remains modest.")
    add_para(doc, f"The baseline average is {fmt(s['baselineAvg'])}; the endline average is {fmt(s['endlineAvg'])}. The average matched gain is {fmt(s['avgGain'])}. This is a real upward shift, but the most common endline mastery level is still {s['overallMastery']}, so the results support continued foundational reinforcement rather than a conclusion that mastery is broadly secured.", size=11.2)
    add_figure(doc, figures["domain"], "Figure 1. Domain growth across the five assessment domains.")
    add_table(doc, ["Domain", "Baseline", "Endline", "Gain"], [[d["domain"], fmt(d["baseline"]), fmt(d["endline"]), fmt(d["gain"])] for d in data["domains"]], widths=[2.55, 1.1, 1.1, 1.1], font_size=8.8)

    add_small_heading(doc, "2. Computational Thinking is the strongest gain signal; Problem Solving is the most visible support need.")
    best = max(data["domains"], key=lambda d: d["gain"])
    weakest = min(data["domains"], key=lambda d: d["endline"])
    add_para(doc, f"Computational Thinking has the strongest gain at {fmt(best['gain'])}. Problem Solving has the lowest endline average at {fmt(weakest['endline'])}. The instructional implication is to preserve what is working in Computational Thinking while using targeted remediation and practice routines for Problem Solving.", size=11.2)
    add_table(doc, ["Weakest endline questions", "Endline score", "Gain"], [[q["question"], fmt(q["endline"]), fmt(q["gain"])] for q in data["weakestQuestions"]], widths=[2.1, 1.5, 1.2], font_size=8.8)

    add_small_heading(doc, "3. District patterns should guide local follow-up.")
    add_para(doc, "District-level averages vary enough that support should not be deployed as a single uniform intervention. Districts with lower gains should receive school-level review, facilitator support, and closer question-level diagnosis.", size=11.2)
    add_figure(doc, figures["district"], "Figure 2. Average gain by district.")

    add_small_heading(doc, "4. Student movement shows where attention should be concentrated.")
    add_para(doc, "The movement tables are useful because they identify not only aggregate gain but also the direction of learner movement. The thickest movement paths should anchor program review, while students remaining in Below Basic or moving down require closer case-level follow-up.", size=11.2)
    add_figure(doc, figures["mastery"], "Figure 3. Top baseline-to-endline mastery movements.")
    add_table(doc, ["Movement", "Students"], [[m["movement"], fmt_int(m["count"])] for m in data["masteryMoves"]], widths=[4.2, 1.2], font_size=8.8)

    add_small_heading(doc, "5. IP curriculum results add a second lens on progression.")
    add_para(doc, f"The IP curriculum dataset contains {fmt_int(s['ipRows'])} rows and {fmt_int(s['ipMatches'])} matched Baseline to IP to Endline movements. The average IP score is {fmt(s['ipAvg'])}. The IP movement view should stay at the end of the dashboard page, as requested, because it functions as the detailed drill-down after charts and mapping.", size=11.2)
    add_figure(doc, figures["ip_lessons"], "Figure 4. Average scores by IP lesson.")
    add_figure(doc, figures["ip_sub"], "Figure 5. Lowest IP sub-parameter averages.")
    add_figure(doc, figures["ip_moves"], "Figure 6. Top Baseline to IP to Endline student movements.")

    add_heading(doc, "Conclusion")
    add_para(doc, "The data support a positive program story with clear caveats. PiJam can report measurable learning gain, especially in Computational Thinking, but should avoid presenting the cohort as fully secure because Basic remains the dominant endline level and Problem Solving remains comparatively weak.", size=11.5)
    add_bullets(doc, [
        "Prioritize Problem Solving remediation through short-cycle practice, teacher exemplars, and question-level misconception review.",
        "Use district and school filters to identify locations where gains are flat or negative before setting uniform targets.",
        "Keep Student movement as the final IP section so leadership can first scan charts, then inspect learner-level cases.",
        "Review the largest Baseline to IP to Endline paths monthly and flag students who remain Below Basic or Basic after IP exposure.",
        "Treat IP score, lesson availability, and endline mastery as one combined evidence chain for curriculum decisions.",
    ])

    add_heading(doc, "Exhibits Reviewed")
    add_table(doc, ["Exhibit", "Dashboard source"], [
        ["A", "Overview Dashboard: domain growth and district comparison"],
        ["B", "Mastery Dashboard: baseline-to-endline student movement"],
        ["C", "Question Bank: question-level weak and strong items"],
        ["D", "IP Curriculum Analytics: Sankey, lesson score, sub-parameter, and student movement views"],
    ], widths=[1.0, 5.0], font_size=8.8)

    doc.save(OUT)


def main():
    data = json.loads(DATA_PATH.read_text())
    figures = create_clean_figures(data)
    build_doc(data, figures)
    print(OUT)


if __name__ == "__main__":
    main()
