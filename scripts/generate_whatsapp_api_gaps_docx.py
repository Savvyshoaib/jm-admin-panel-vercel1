"""Generate formatted DOCX: Agents/WhatsApp API gaps report (same content as PDF)."""

from __future__ import annotations

from pathlib import Path

from docx import Document
from docx.enum.table import WD_TABLE_ALIGNMENT
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Cm, Inches, Pt, RGBColor

ROOT = Path(r"d:\Projects\savvy\JM\joseph-mews-frontend")
ASSETS = ROOT / "docs" / "whatsapp-api-report"
OUT = ROOT / "WhatsApp-Agents-API-Gaps-Report.docx"

GOLD = RGBColor(0xC9, 0xA2, 0x27)
DARK = RGBColor(0x1A, 0x1A, 0x1A)
MUTED = RGBColor(0x66, 0x66, 0x66)
GREEN = RGBColor(0x2E, 0x7D, 0x32)
RED = RGBColor(0xC6, 0x28, 0x28)
BLUE = RGBColor(0x15, 0x65, 0xC0)


def set_run_font(run, size=11, bold=False, color=None, name="Calibri"):
    run.font.name = name
    run._element.rPr.rFonts.set(qn("w:eastAsia"), name)
    run.font.size = Pt(size)
    run.bold = bold
    if color is not None:
        run.font.color.rgb = color


def shade_cell(cell, hex_color: str) -> None:
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = OxmlElement("w:shd")
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")
    tcPr.append(shd)


def set_cell_borders(cell, color="C9A227", size="8") -> None:
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    borders = OxmlElement("w:tcBorders")
    for edge in ("top", "left", "bottom", "right"):
        el = OxmlElement(f"w:{edge}")
        el.set(qn("w:val"), "single")
        el.set(qn("w:sz"), size)
        el.set(qn("w:color"), color)
        borders.append(el)
    tcPr.append(borders)


def add_heading(doc: Document, text: str, level: int = 1) -> None:
    p = doc.add_heading(text, level=level)
    for run in p.runs:
        if level == 1:
            set_run_font(run, size=16, bold=True, color=DARK)
        else:
            set_run_font(run, size=13, bold=True, color=GOLD)


def add_para(doc: Document, text: str, *, bold=False, size=11, color=None, space_after=6):
    p = doc.add_paragraph()
    p.paragraph_format.space_after = Pt(space_after)
    p.paragraph_format.space_before = Pt(0)
    run = p.add_run(text)
    set_run_font(run, size=size, bold=bold, color=color or DARK)
    return p


def add_bullet(doc: Document, text: str) -> None:
    p = doc.add_paragraph(style="List Bullet")
    if p.runs:
        p.runs[0].text = text
        set_run_font(p.runs[0], size=11, color=DARK)
    else:
        run = p.add_run(text)
        set_run_font(run, size=11, color=DARK)
    p.paragraph_format.space_after = Pt(3)


def add_callout(doc: Document, title: str, body: str, tone: str = "warn") -> None:
    fills = {
        "warn": "FFF8E1",
        "ok": "E8F5E9",
        "bad": "FFEBEE",
        "info": "E3F2FD",
    }
    title_colors = {
        "warn": RGBColor(0xF5, 0x7F, 0x17),
        "ok": GREEN,
        "bad": RED,
        "info": BLUE,
    }
    table = doc.add_table(rows=1, cols=1)
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    cell = table.rows[0].cells[0]
    shade_cell(cell, fills[tone])
    set_cell_borders(cell, "CCCCCC", "6")
    p1 = cell.paragraphs[0]
    r1 = p1.add_run(title)
    set_run_font(r1, size=11, bold=True, color=title_colors[tone])
    p2 = cell.add_paragraph()
    r2 = p2.add_run(body)
    set_run_font(r2, size=10, color=DARK)
    doc.add_paragraph()


def add_kv_table(doc: Document, rows: list[tuple[str, str]]) -> None:
    table = doc.add_table(rows=len(rows), cols=2)
    table.style = "Table Grid"
    table.autofit = True
    for i, (k, v) in enumerate(rows):
        c0, c1 = table.rows[i].cells
        c0.text = ""
        c1.text = ""
        shade_cell(c0, "F5F5F5")
        p0 = c0.paragraphs[0]
        r0 = p0.add_run(k)
        set_run_font(r0, size=10, bold=True, color=DARK)
        p1 = c1.paragraphs[0]
        r1 = p1.add_run(v)
        set_run_font(r1, size=10, color=DARK)
        c0.width = Cm(4.2)
        c1.width = Cm(12.5)
    doc.add_paragraph()


def add_grid_table(doc: Document, headers: list[str], rows: list[list[str]]) -> None:
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    table.alignment = WD_TABLE_ALIGNMENT.CENTER
    hdr = table.rows[0].cells
    for i, h in enumerate(headers):
        hdr[i].text = ""
        shade_cell(hdr[i], "1F1F1F")
        p = hdr[i].paragraphs[0]
        r = p.add_run(h)
        set_run_font(r, size=9, bold=True, color=RGBColor(0xFF, 0xFF, 0xFF))
        p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    for ri, row in enumerate(rows):
        cells = table.rows[ri + 1].cells
        if ri % 2 == 1:
            for c in cells:
                shade_cell(c, "FAFAFA")
        for ci, val in enumerate(row):
            cells[ci].text = ""
            p = cells[ci].paragraphs[0]
            r = p.add_run(val)
            set_run_font(r, size=9, color=DARK)
    doc.add_paragraph()


def add_image(doc: Document, path: Path, caption: str, width_inches: float = 6.2) -> None:
    if not path.exists():
        add_para(doc, f"[Image missing: {path.name}]", color=RED, size=10)
        return
    p = doc.add_paragraph()
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    run = p.add_run()
    run.add_picture(str(path), width=Inches(width_inches))
    cap = doc.add_paragraph()
    cap.alignment = WD_ALIGN_PARAGRAPH.CENTER
    cap.paragraph_format.space_after = Pt(10)
    cr = cap.add_run(caption)
    set_run_font(cr, size=9, color=MUTED)
    cr.italic = True


def add_missing_section(
    doc: Document,
    code: str,
    title: str,
    rows: list[tuple[str, str]],
    image: Path | None,
    caption: str,
) -> None:
    add_heading(doc, f"{code}. {title}", level=2)
    add_kv_table(doc, rows)
    if image is not None:
        add_image(doc, image, caption)


def build() -> Path:
    ASSETS.mkdir(parents=True, exist_ok=True)
    required = [
        "ss-overview-status.png",
        "ss-chat-send.png",
        "wire-exceptions.png",
        "wire-events.png",
        "wire-answers.png",
        "wire-relevance.png",
        "wire-preview.png",
        "wire-import-history.png",
    ]
    if any(not (ASSETS / name).exists() for name in required if name.startswith("wire-")):
        import sys

        sys.path.insert(0, str(Path(__file__).resolve().parent))
        from generate_whatsapp_api_gaps_pdf import make_wireframes

        make_wireframes()

    doc = Document()

    section = doc.sections[0]
    section.top_margin = Cm(1.8)
    section.bottom_margin = Cm(1.8)
    section.left_margin = Cm(1.8)
    section.right_margin = Cm(1.8)

    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    # Cover banner table
    cover = doc.add_table(rows=1, cols=1)
    cell = cover.rows[0].cells[0]
    shade_cell(cell, "121212")
    set_cell_borders(cell, "C9A227", "12")
    p = cell.paragraphs[0]
    p.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r = p.add_run("Agents (WhatsApp) API Gaps Report")
    set_run_font(r, size=22, bold=True, color=GOLD)
    p2 = cell.add_paragraph()
    p2.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r2 = p2.add_run("Joseph Mews Admin Frontend — Missing APIs, Data Gaps & Needs")
    set_run_font(r2, size=12, color=RGBColor(0xDD, 0xDD, 0xDD))
    p3 = cell.add_paragraph()
    p3.alignment = WD_ALIGN_PARAGRAPH.CENTER
    r3 = p3.add_run("Source: JM Admin Postman collection · Qiko Core Proxies · 10 December 2026")
    set_run_font(r3, size=10, color=RGBColor(0xAA, 0xAA, 0xAA))
    doc.add_paragraph()

    add_callout(
        doc,
        "How to read this document",
        "Section A = APIs missing from the collection (UI shows “API coming here”). "
        "Section B = APIs that exist but may return empty/incomplete data. "
        "Section C = Behaviour notes / partial support. "
        "Screenshots show current UI; wireframes show what the API will unlock.",
        "info",
    )

    # 1
    add_heading(doc, "1. Executive summary", level=1)
    add_para(
        doc,
        "All WhatsApp/Knowledge endpoints that exist in the current JM Admin collection under "
        "Qiko Core Proxies are wired in the frontend. Live screens do not fall back to mock "
        "business data. Where an API is not in the collection, the UI shows an explicit placeholder.",
    )
    add_bullet(
        doc,
        "Integrated: leads CRUD/import, handoff/resume/booking, messages GET, webinars, templates, send-template, knowledge docs.",
    )
    add_bullet(
        doc,
        "Missing: connection status, outbound reply, exceptions/events/answers, relevance PATCH, audience preview, import history/send.",
    )
    add_bullet(
        doc,
        "Data gaps: empty arrays from live APIs show empty UI (not dummy fills).",
    )

    # 2 Section A
    add_heading(doc, "2. Section A — Missing APIs (not in collection)", level=1)
    add_para(
        doc,
        "These capabilities are needed by Agents ops UI but are NOT present in the Postman "
        "collection. Frontend intentionally does not invent mock records for them.",
    )

    add_missing_section(
        doc,
        "A1",
        "Connection / Interakt status",
        [
            ("Screen", "Agents Overview (/whatsapp)"),
            (
                "Missing APIs",
                "GET /admin/qiko/whatsapp/status\nGET /admin/qiko/whatsapp/overview",
            ),
            (
                "Why needed",
                "Ops must know if Interakt/worker is healthy before trusting outreach KPIs.",
            ),
            (
                "What will show after API",
                "Connected/Offline pill, last healthy ping, queue/delivery health summary.",
            ),
            (
                "Current UI",
                "API coming here panel + Interakt offline (no fake Connected state).",
            ),
        ],
        ASSETS / "ss-overview-status.png",
        "Screenshot: Overview — Connection status API coming here (real UI).",
    )

    add_missing_section(
        doc,
        "A2",
        "Outbound WhatsApp reply (chat send)",
        [
            ("Screen", "Lead detail · WhatsApp conversation sheet"),
            ("Exists today", "GET /admin/qiko/whatsapp/leads/:id/messages (history only)"),
            ("Missing API", "POST /admin/qiko/whatsapp/leads/:id/messages (suggested)"),
            (
                "Why needed",
                "After handoff, assigned rep must reply on WhatsApp from admin.",
            ),
            (
                "What will show after API",
                "Sent bubbles in thread, delivery ticks if API returns status.",
            ),
            (
                "Current UI",
                "Composer visible but send blocked with API coming here note.",
            ),
        ],
        ASSETS / "ss-chat-send.png",
        "Screenshot: Chat — outbound reply endpoint not in collection yet.",
    )

    add_missing_section(
        doc,
        "A3",
        "Lead exceptions queue",
        [
            ("Screen", "Lead detail (Exceptions nav currently redirected/hidden)"),
            (
                "Missing APIs",
                "GET .../leads/:id/exceptions and/or GET .../whatsapp/exceptions",
            ),
            (
                "Why needed",
                "Owner missing, invalid booking link, failed handoff need a triage queue.",
            ),
            (
                "What will show after API",
                "Exception cards with evidence + authorised correction CTAs.",
            ),
        ],
        ASSETS / "wire-exceptions.png",
        "Wireframe: what exceptions API will unlock on Lead detail.",
    )

    add_missing_section(
        doc,
        "A4",
        "Lead recent events",
        [
            ("Screen", "Lead detail"),
            ("Missing API", "GET /admin/qiko/whatsapp/leads/:id/events"),
            (
                "Why needed",
                "Audit trail for outreach, booking, and handoff decisions.",
            ),
            (
                "What will show after API",
                "Timestamped activity feed under the lead profile.",
            ),
        ],
        ASSETS / "wire-events.png",
        "Wireframe: lead events timeline after API exists.",
    )

    add_missing_section(
        doc,
        "A5",
        "Qualification answers (known vs missing)",
        [
            ("Screen", "Lead detail"),
            ("Missing API", "GET /admin/qiko/whatsapp/leads/:id/answers"),
            (
                "Why needed",
                "Agents need field-level completeness, not only a % score.",
            ),
            (
                "What will show after API",
                "Answered vs missing checklist (budget, funding, locations...).",
            ),
        ],
        ASSETS / "wire-answers.png",
        "Wireframe: qualification answers panel.",
    )

    add_missing_section(
        doc,
        "A6",
        "Webinar relevance approval",
        [
            ("Screen", "Webinar detail"),
            ("Missing API", "PATCH /admin/qiko/whatsapp/webinars/:id/relevance"),
            (
                "Why needed",
                "Persist approved relevance scope before Schedule/Launch.",
            ),
            (
                "Current workaround",
                "UI uses matches + eligible leads; no persisted approve action.",
            ),
        ],
        ASSETS / "wire-relevance.png",
        "Wireframe: relevance approval control.",
    )

    add_missing_section(
        doc,
        "A7",
        "Audience preview before webinar create",
        [
            ("Screen", "New webinar"),
            ("Missing API", "POST .../webinars/matches/preview (or equivalent)"),
            (
                "Why needed",
                "Estimate eligible audience while drafting criteria.",
            ),
            (
                "Current behaviour",
                "Matches load only after webinar is created.",
            ),
        ],
        ASSETS / "wire-preview.png",
        "Wireframe: pre-create audience preview.",
    )

    add_missing_section(
        doc,
        "A8",
        "Import history & post-import bulk send",
        [
            ("Screen", "Data (/whatsapp/data)"),
            (
                "Already integrated",
                "POST /admin/qiko/whatsapp/leads/import?dryRun=true|false",
            ),
            ("Still missing", "GET imports history · POST imports/:id/send"),
            (
                "Why needed",
                "Ops need past upload audit and optional send-after-review step.",
            ),
        ],
        ASSETS / "wire-import-history.png",
        "Wireframe: import history / bulk send gap.",
    )

    # Section B
    add_heading(doc, "3. Section B — APIs present, but data may be empty / incomplete", level=1)
    add_callout(
        doc,
        "Important",
        "These APIs are integrated and called. If UI looks empty, that usually means the backend "
        "returned empty arrays or sparse fields — not that the frontend is using mock data.",
        "warn",
    )
    add_grid_table(
        doc,
        ["API", "Screen", "What empty / incomplete looks like", "Notes"],
        [
            [
                "GET .../whatsapp/leads",
                "Overview / Leads",
                "Total leads 0, empty pool, attention list empty",
                "KPIs computed client-side from returned leads",
            ],
            [
                "GET .../leads/:id/messages",
                "Lead chat",
                "No messages yet empty state",
                "History API works; send API missing separately",
            ],
            [
                "GET .../whatsapp/webinars",
                "Overview / Webinars",
                "No webinars listed",
                "Create webinar still available",
            ],
            [
                "GET .../webinars/:id/matches",
                "Webinar detail",
                "Zero matches / all ineligible empty states",
                "Send stays blocked until eligible leads exist",
            ],
            [
                "GET .../webinars/:id/metrics",
                "Webinar detail",
                "Invited/opened/etc show 0",
                "Uses metrics payload with engagement fallbacks",
            ],
            [
                "GET .../whatsapp/templates",
                "Webinar detail",
                "Template picker empty / send blocked",
                "Needs active templates from backend",
            ],
            [
                "GET .../knowledge/documents",
                "Knowledge",
                "No knowledge documents empty state",
                "Upload/put/delete still available",
            ],
            [
                "POST .../leads/import",
                "Data",
                "Preview may show counts without row table",
                "Depends on backend preview payload shape",
            ],
        ],
    )

    # Section C
    add_heading(doc, "4. Section C — Partial / behaviour notes (not fully broken)", level=1)
    add_grid_table(
        doc,
        ["Area", "Observed behaviour", "Status", "Action needed"],
        [
            [
                "Webinar outreachMode Automatic",
                "Backend may return 422 if Automatic is sent",
                "Partial",
                "Keep Manual in UI until backend allows Automatic",
            ],
            [
                "GET webinar by id",
                "Collection emphasises list + nested routes; FE falls back to list lookup",
                "Works with fallback",
                "Optional dedicated GET webinar for efficiency",
            ],
            [
                "Interakt pill",
                "Always Offline until status API exists",
                "By design",
                "Wire to GET .../status when available",
            ],
            [
                "Exceptions route",
                "/whatsapp/exceptions redirects to overview",
                "Hidden",
                "Re-enable when exceptions API ships",
            ],
            [
                "Send-template body",
                "FE sends Postman shape: templateName, language, params, leadIds + Idempotency-Key",
                "Aligned",
                "Verify against live Core responses",
            ],
        ],
    )

    add_heading(doc, "5. Integrated APIs checklist (working wiring)", level=1)
    add_para(
        doc,
        "These collection endpoints are implemented end-to-end in the frontend:",
    )
    for item in [
        "GET/POST /admin/qiko/whatsapp/leads",
        "POST /admin/qiko/whatsapp/leads/import",
        "GET /admin/qiko/whatsapp/leads/:id",
        "POST .../handoff · POST .../handoff/resume · POST .../booking",
        "GET .../leads/:id/messages",
        "GET/POST /admin/qiko/whatsapp/webinars",
        "GET .../webinars/:id/matches · /metrics · POST /send-template",
        "GET/PUT /admin/qiko/whatsapp/templates",
        "DELETE .../outcomes/:leadId/registered (client ready)",
        "Knowledge: GET/POST/DELETE documents · POST documents/file · POST sync-developments",
    ]:
        add_bullet(doc, item)

    add_heading(doc, "6. Priority ask for backend", level=1)
    add_callout(
        doc,
        "Recommended delivery order",
        "1) POST lead messages (outbound reply)   "
        "2) GET whatsapp/status   "
        "3) GET lead events + exceptions   "
        "4) GET lead answers   "
        "5) Relevance PATCH + matches preview   "
        "6) Import history/send",
        "ok",
    )

    add_heading(doc, "7. Bottom line", level=1)
    add_bullet(
        doc,
        "Missing APIs = listed in Section A with screenshots/wireframes and why they are needed.",
    )
    add_bullet(
        doc,
        "Data missing on screen usually means empty live API responses (Section B), not frontend mocks.",
    )
    add_bullet(
        doc,
        "No silent dummy business data on Agents screens; placeholders are explicit.",
    )

    doc.save(OUT)
    return OUT


if __name__ == "__main__":
    path = build()
    print(path)
