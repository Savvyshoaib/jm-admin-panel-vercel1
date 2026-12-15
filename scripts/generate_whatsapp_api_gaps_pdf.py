"""Generate formatted PDF: Agents/WhatsApp API gaps, data gaps, and needs."""

from __future__ import annotations

from pathlib import Path

from PIL import Image, ImageDraw, ImageFont
from fpdf import FPDF

ROOT = Path(r"d:\Projects\savvy\JM\joseph-mews-frontend")
OUT_DIR = ROOT / "docs" / "whatsapp-api-report"
OUT_PDF = ROOT / "WhatsApp-Agents-API-Gaps-Report.pdf"
FONT = r"C:\Windows\Fonts\arial.ttf"
FONT_BOLD = r"C:\Windows\Fonts\arialbd.ttf"

BRAND = (201, 162, 39)
BG = (18, 18, 18)
PANEL = (28, 28, 28)
BORDER = (80, 70, 40)
TEXT = (235, 235, 235)
MUTED = (160, 160, 160)
DANGER = (220, 120, 90)


def font(size: int, bold: bool = False) -> ImageFont.FreeTypeFont:
    return ImageFont.truetype(FONT_BOLD if bold else FONT, size)


def draw_panel(
    title: str,
    body: str,
    endpoints: list[str],
    after_api: list[str],
    filename: str,
    screen: str,
) -> Path:
    w, h = 1100, 620
    img = Image.new("RGB", (w, h), BG)
    d = ImageDraw.Draw(img)

    d.rounded_rectangle((24, 24, w - 24, 88), radius=14, fill=PANEL, outline=BORDER, width=2)
    d.text((48, 42), f"Agents · {screen}", fill=BRAND, font=font(22, True))
    d.text((48, 72), "Current UI when API is missing (placeholder — no mock data)", fill=MUTED, font=font(14))

    d.rounded_rectangle((24, 112, w - 24, 360), radius=16, fill=PANEL, outline=BRAND, width=2)
    d.ellipse((48, 140, 72, 164), outline=BRAND, width=2)
    d.line((54, 152, 66, 152), fill=BRAND, width=2)
    d.line((60, 146, 60, 158), fill=BRAND, width=2)
    d.text((88, 138), title, fill=TEXT, font=font(22, True))

    y = 180
    for line in wrap(body, 92):
        d.text((48, y), line, fill=MUTED, font=font(15))
        y += 22

    y += 10
    d.text((48, y), "Missing endpoint(s)", fill=BRAND, font=font(14, True))
    y += 26
    for ep in endpoints:
        d.rounded_rectangle((48, y - 4, w - 48, y + 26), radius=8, fill=(40, 36, 24), outline=BORDER)
        d.text((64, y), ep, fill=BRAND, font=font(14))
        y += 40

    d.rounded_rectangle((24, 380, w - 24, h - 24), radius=16, fill=(24, 28, 24), outline=(60, 90, 60), width=2)
    d.text((48, 400), "After API is available — what will show", fill=(140, 200, 140), font=font(16, True))
    y = 434
    for item in after_api:
        for line in wrap(f"• {item}", 95):
            d.text((48, y), line, fill=TEXT, font=font(14))
            y += 22

    path = OUT_DIR / filename
    img.save(path, "PNG")
    return path


def wrap(text: str, width: int) -> list[str]:
    words = text.split()
    lines: list[str] = []
    cur = ""
    for word in words:
        trial = f"{cur} {word}".strip()
        if len(trial) <= width:
            cur = trial
        else:
            if cur:
                lines.append(cur)
            cur = word
    if cur:
        lines.append(cur)
    return lines or [""]


def make_wireframes() -> dict[str, Path]:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    paths: dict[str, Path] = {}

    paths["exceptions"] = draw_panel(
        title="API coming here — Lead exceptions",
        body="Owner / booking-link / handoff exception queue is not in the Postman collection, so the UI shows a placeholder instead of mock exceptions.",
        endpoints=[
            "GET /admin/qiko/whatsapp/leads/:id/exceptions",
            "GET /admin/qiko/whatsapp/exceptions (queue)",
        ],
        after_api=[
            "Exception cards: owner missing, ambiguous owner, invalid booking link, handoff failed",
            "Severity + evidence text from backend",
            "CTA to handoff / correct only when authorised",
        ],
        filename="wire-exceptions.png",
        screen="Lead detail",
    )

    paths["events"] = draw_panel(
        title="API coming here — Lead events",
        body="Recent activity timeline for a lead is not exposed. Without it, ops cannot see why Joe paused or when the booking link was sent.",
        endpoints=["GET /admin/qiko/whatsapp/leads/:id/events"],
        after_api=[
            "Timestamped event feed (message sent, opened, handoff, booking verified)",
            "Useful for audit and agent takeover context",
        ],
        filename="wire-events.png",
        screen="Lead detail",
    )

    paths["answers"] = draw_panel(
        title="API coming here — Qualification answers",
        body="Known vs missing qualification answers are not returned as a dedicated payload/route, so completeness cannot be shown field-by-field.",
        endpoints=["GET /admin/qiko/whatsapp/leads/:id/answers"],
        after_api=[
            "Checklist of answered questions (market, budget, funding, timeline, locations)",
            "Missing fields highlighted for the next outreach step",
        ],
        filename="wire-answers.png",
        screen="Lead detail",
    )

    paths["relevance"] = draw_panel(
        title="API coming here — Relevance approval",
        body="Webinar outreach currently uses matches + eligible leads. There is no PATCH to persist 'relevance approved' from the admin UI.",
        endpoints=["PATCH /admin/qiko/whatsapp/webinars/:id/relevance"],
        after_api=[
            "Approve / revoke relevance scope button",
            "Gate Schedule/Launch on persisted approval state",
        ],
        filename="wire-relevance.png",
        screen="Webinar detail",
    )

    paths["preview"] = draw_panel(
        title="API coming here — Audience preview",
        body="Before a webinar exists, there is no collection route to preview matches. Matches are only available after create.",
        endpoints=["POST /admin/qiko/whatsapp/webinars/matches/preview"],
        after_api=[
            "Live audience counts while drafting criteria",
            "Eligible vs opted-out before Save draft",
        ],
        filename="wire-preview.png",
        screen="New webinar",
    )

    paths["import_history"] = draw_panel(
        title="Partial gap — Import history / bulk send",
        body="Lead sheet import (dry-run + apply) exists. History list and separate 'confirm send' queue after import are not in the collection.",
        endpoints=[
            "GET /admin/qiko/whatsapp/imports",
            "POST /admin/qiko/whatsapp/imports/:id/send",
        ],
        after_api=[
            "Past uploads with row counts and outcomes",
            "Optional bulk WhatsApp send step after import review",
        ],
        filename="wire-import-history.png",
        screen="Data",
    )

    return paths


class Report(FPDF):
    def header(self) -> None:
        if self.page_no() == 1:
            return
        self.set_font("ArialBody", "B", 9)
        self.set_text_color(120, 120, 120)
        self.cell(0, 8, "Joseph Mews · Agents (WhatsApp) API Gaps Report", align="L")
        self.ln(4)
        self.set_draw_color(201, 162, 39)
        self.set_line_width(0.4)
        self.line(self.l_margin, self.get_y(), self.w - self.r_margin, self.get_y())
        self.ln(6)

    def footer(self) -> None:
        self.set_y(-14)
        self.set_font("ArialBody", "", 8)
        self.set_text_color(120, 120, 120)
        self.cell(0, 8, f"Page {self.page_no()}/{{nb}} · 10 Dec 2026 · Preprod collection: JM Admin API", align="C")


def add_h1(pdf: Report, text: str) -> None:
    pdf.set_font("ArialBody", "B", 16)
    pdf.set_text_color(30, 30, 30)
    pdf.ln(2)
    pdf.multi_cell(0, 8, text)
    pdf.ln(2)


def add_h2(pdf: Report, text: str) -> None:
    pdf.set_font("ArialBody", "B", 12)
    pdf.set_text_color(201, 140, 20)
    pdf.ln(2)
    pdf.multi_cell(0, 7, text)
    pdf.ln(1)


def add_body(pdf: Report, text: str) -> None:
    pdf.set_font("ArialBody", "", 10)
    pdf.set_text_color(40, 40, 40)
    pdf.multi_cell(0, 5.5, text)
    pdf.ln(1)


def add_bullet(pdf: Report, text: str) -> None:
    pdf.set_font("ArialBody", "", 10)
    pdf.set_text_color(40, 40, 40)
    pdf.set_x(pdf.l_margin + 2)
    pdf.multi_cell(0, 5.5, f"•  {text}")


def add_callout(pdf: Report, title: str, body: str, tone: str = "warn") -> None:
    colors = {
        "warn": ((255, 248, 230), (201, 162, 39), (90, 60, 10)),
        "ok": ((232, 245, 233), (56, 142, 60), (20, 70, 30)),
        "bad": ((255, 235, 230), (198, 40, 40), (90, 20, 20)),
        "info": ((232, 240, 254), (25, 118, 210), (20, 50, 90)),
    }
    bg, border, fg = colors[tone]
    pdf.set_fill_color(*bg)
    pdf.set_draw_color(*border)
    pdf.set_text_color(*fg)
    x = pdf.l_margin
    w = pdf.epw
    pdf.set_font("ArialBody", "B", 10)
    start = pdf.get_y()
    pdf.multi_cell(w, 6, title, fill=True)
    pdf.set_font("ArialBody", "", 9)
    pdf.multi_cell(w, 5, body, fill=True)
    end = pdf.get_y()
    pdf.rect(x, start, w, end - start)
    pdf.ln(3)


def add_table(pdf: Report, headers: list[str], rows: list[list[str]], col_widths: list[float]) -> None:
    pdf.set_font("ArialBody", "B", 8)
    pdf.set_fill_color(35, 35, 35)
    pdf.set_text_color(255, 255, 255)
    for i, h in enumerate(headers):
        pdf.cell(col_widths[i], 7, h, border=1, fill=True)
    pdf.ln()
    pdf.set_font("ArialBody", "", 8)
    pdf.set_text_color(30, 30, 30)
    fill = False
    for row in rows:
        if pdf.get_y() > pdf.h - 30:
            pdf.add_page()
            pdf.set_font("ArialBody", "B", 8)
            pdf.set_fill_color(35, 35, 35)
            pdf.set_text_color(255, 255, 255)
            for i, h in enumerate(headers):
                pdf.cell(col_widths[i], 7, h, border=1, fill=True)
            pdf.ln()
            pdf.set_font("ArialBody", "", 8)
            pdf.set_text_color(30, 30, 30)
        # row height estimate
        lines = max(pdf.multi_cell(col_widths[i], 4.5, row[i], dry_run=True, output="LINES") for i in range(len(row)))
        # fpdf2 dry_run returns differently - simpler approach: use multi_cell with manual height
        max_h = 0
        cells_text = []
        for i, cell in enumerate(row):
            # approximate wrapped lines
            approx = max(1, (len(cell) // max(1, int(col_widths[i] / 1.7))) + 1)
            max_h = max(max_h, approx * 4.8)
            cells_text.append(cell)
        y0 = pdf.get_y()
        x0 = pdf.l_margin
        if fill:
            pdf.set_fill_color(245, 245, 245)
        else:
            pdf.set_fill_color(255, 255, 255)
        for i, cell in enumerate(cells_text):
            pdf.set_xy(x0 + sum(col_widths[:i]), y0)
            pdf.multi_cell(col_widths[i], 4.8, cell, border=1, fill=True)
            # reset y for next cell in same row - multi_cell moves down; use fixed box via cell for short text
        # Better simpler table: truncate long text
        # Rebuild with cell + truncate for reliability
        pdf.set_xy(x0, y0)
        for i, cell in enumerate(cells_text):
            text = cell if len(cell) < 70 else cell[:67] + "..."
            pdf.cell(col_widths[i], max(8, max_h), text, border=1, fill=True)
        pdf.ln(max(8, max_h))
        fill = not fill


def add_simple_table(pdf: Report, headers: list[str], rows: list[list[str]], col_widths: list[float]) -> None:
    pdf.set_font("ArialBody", "B", 8)
    pdf.set_fill_color(40, 40, 40)
    pdf.set_text_color(255, 255, 255)
    for i, h in enumerate(headers):
        pdf.cell(col_widths[i], 8, h, border=1, fill=True, align="C")
    pdf.ln()
    pdf.set_text_color(25, 25, 25)
    fill = False
    for row in rows:
        if pdf.get_y() > pdf.h - 25:
            pdf.add_page()
            pdf.set_font("ArialBody", "B", 8)
            pdf.set_fill_color(40, 40, 40)
            pdf.set_text_color(255, 255, 255)
            for i, h in enumerate(headers):
                pdf.cell(col_widths[i], 8, h, border=1, fill=True, align="C")
            pdf.ln()
            pdf.set_text_color(25, 25, 25)
        # compute height
        line_h = 4.6
        heights = []
        for i, cell in enumerate(row):
            n = pdf.multi_cell(col_widths[i], line_h, cell, dry_run=True, output="LINES")
            heights.append(len(n) * line_h)
        row_h = max(heights + [line_h * 2])
        x_start = pdf.l_margin
        y_start = pdf.get_y()
        if y_start + row_h > pdf.h - 20:
            pdf.add_page()
            y_start = pdf.get_y()
        pdf.set_fill_color(248, 248, 248) if fill else pdf.set_fill_color(255, 255, 255)
        for i, cell in enumerate(row):
            x = x_start + sum(col_widths[:i])
            pdf.rect(x, y_start, col_widths[i], row_h, style="DF")
            pdf.set_xy(x + 1.2, y_start + 1.2)
            pdf.set_font("ArialBody", "", 8)
            pdf.multi_cell(col_widths[i] - 2.4, line_h, cell)
        pdf.set_y(y_start + row_h)
        fill = not fill
    pdf.ln(2)


def add_image(pdf: Report, path: Path, caption: str, max_h: float = 95) -> None:
    if not path.exists():
        add_body(pdf, f"[Screenshot missing: {path.name}]")
        return
    # fit width
    with Image.open(path) as im:
        iw, ih = im.size
    usable_w = pdf.epw
    display_h = usable_w * ih / iw
    if display_h > max_h:
        display_h = max_h
        usable_w = display_h * iw / ih
    if pdf.get_y() + display_h + 14 > pdf.h - 18:
        pdf.add_page()
    x = pdf.l_margin + (pdf.epw - usable_w) / 2
    pdf.image(str(path), x=x, w=usable_w, h=display_h)
    pdf.ln(2)
    pdf.set_font("ArialBody", "I", 8)
    pdf.set_text_color(90, 90, 90)
    pdf.multi_cell(0, 4.5, caption, align="C")
    pdf.ln(2)


def build_pdf(wires: dict[str, Path]) -> Path:
    ss_overview = OUT_DIR / "ss-overview-status.png"
    ss_chat = OUT_DIR / "ss-chat-send.png"

    pdf = Report(orientation="P", unit="mm", format="A4")
    pdf.alias_nb_pages()
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.add_font("ArialBody", "", FONT)
    pdf.add_font("ArialBody", "B", FONT_BOLD)
    pdf.add_font("ArialBody", "I", FONT)
    pdf.add_page()

    # Cover
    pdf.set_fill_color(18, 18, 18)
    pdf.rect(0, 0, pdf.w, 70, style="F")
    pdf.set_xy(pdf.l_margin, 22)
    pdf.set_font("ArialBody", "B", 22)
    pdf.set_text_color(201, 162, 39)
    pdf.cell(pdf.epw, 10, "Agents (WhatsApp) API Gaps Report", align="C", new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("ArialBody", "", 12)
    pdf.set_text_color(220, 220, 220)
    pdf.cell(
        pdf.epw,
        7,
        "Joseph Mews Admin Frontend - Missing APIs, Data Gaps & Needs",
        align="C",
        new_x="LMARGIN",
        new_y="NEXT",
    )
    pdf.set_font("ArialBody", "", 10)
    pdf.set_text_color(170, 170, 170)
    pdf.cell(
        pdf.epw,
        6,
        "Source: JM Admin Postman collection - Qiko Core Proxies - 10 December 2026",
        align="C",
        new_x="LMARGIN",
        new_y="NEXT",
    )

    pdf.set_y(80)
    pdf.set_x(pdf.l_margin)
    add_callout(
        pdf,
        "How to read this document",
        "Section A = APIs missing from the collection (UI shows API coming here). "
        "Section B = APIs that exist but may return empty/incomplete data. "
        "Section C = Behaviour notes / partial support. "
        "Screenshots show current UI; wireframes show what the API will unlock.",
        "info",
    )

    add_h1(pdf, "1. Executive summary")
    add_body(
        pdf,
        "All WhatsApp/Knowledge endpoints that exist in the current JM Admin collection under "
        "Qiko Core Proxies are wired in the frontend. Live screens do not fall back to mock business data. "
        "Where an API is not in the collection, the UI shows an explicit placeholder.",
    )
    add_bullet(pdf, "Integrated: leads CRUD/import, handoff/resume/booking, messages GET, webinars, templates, send-template, knowledge docs.")
    add_bullet(pdf, "Missing: connection status, outbound reply, exceptions/events/answers, relevance PATCH, audience preview, import history/send.")
    add_bullet(pdf, "Data gaps: empty arrays from live APIs show empty UI (not dummy fills).")

    # Section A
    pdf.add_page()
    add_h1(pdf, "2. Section A — Missing APIs (not in collection)")
    add_body(
        pdf,
        "These capabilities are needed by Agents ops UI but are NOT present in the Postman collection. "
        "Frontend intentionally does not invent mock records for them.",
    )

    add_h2(pdf, "A1. Connection / Interakt status")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "Agents Overview (/whatsapp)"],
            ["Missing APIs", "GET /admin/qiko/whatsapp/status\nGET /admin/qiko/whatsapp/overview"],
            ["Why needed", "Ops must know if Interakt/worker is healthy before trusting outreach KPIs."],
            ["What will show", "Connected/Offline pill, last healthy ping, queue/delivery health summary."],
            ["Current UI", "API coming here panel + Interakt offline (no fake Connected state)."],
        ],
        [38, 152],
    )
    add_image(
        pdf,
        ss_overview,
        "Screenshot: Overview — Connection status API coming here (real UI).",
        max_h=88,
    )

    add_h2(pdf, "A2. Outbound WhatsApp reply (chat send)")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "Lead detail · WhatsApp conversation sheet"],
            ["Exists today", "GET /admin/qiko/whatsapp/leads/:id/messages (history only)"],
            ["Missing API", "POST /admin/qiko/whatsapp/leads/:id/messages (suggested)"],
            ["Why needed", "After handoff, assigned rep must reply on WhatsApp from admin."],
            ["What will show", "Sent bubbles in thread, delivery ticks if API returns status."],
            ["Current UI", "Composer visible but send blocked with API coming here note."],
        ],
        [38, 152],
    )
    add_image(
        pdf,
        ss_chat,
        "Screenshot: Chat — outbound reply endpoint not in collection yet.",
        max_h=88,
    )

    pdf.add_page()
    add_h2(pdf, "A3. Lead exceptions queue")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "Lead detail (Exceptions nav currently redirected/hidden)"],
            ["Missing APIs", "GET .../leads/:id/exceptions  and/or GET .../whatsapp/exceptions"],
            ["Why needed", "Owner missing, invalid booking link, failed handoff need a triage queue."],
            ["What will show", "Exception cards with evidence + authorised correction CTAs."],
        ],
        [38, 152],
    )
    add_image(pdf, wires["exceptions"], "Wireframe: what exceptions API will unlock on Lead detail.", 78)

    add_h2(pdf, "A4. Lead recent events")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "Lead detail"],
            ["Missing API", "GET /admin/qiko/whatsapp/leads/:id/events"],
            ["Why needed", "Audit trail for outreach, booking, and handoff decisions."],
            ["What will show", "Timestamped activity feed under the lead profile."],
        ],
        [38, 152],
    )
    add_image(pdf, wires["events"], "Wireframe: lead events timeline after API exists.", 72)

    pdf.add_page()
    add_h2(pdf, "A5. Qualification answers (known vs missing)")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "Lead detail"],
            ["Missing API", "GET /admin/qiko/whatsapp/leads/:id/answers"],
            ["Why needed", "Agents need field-level completeness, not only a % score."],
            ["What will show", "Answered vs missing checklist (budget, funding, locations...)."],
        ],
        [38, 152],
    )
    add_image(pdf, wires["answers"], "Wireframe: qualification answers panel.", 72)

    add_h2(pdf, "A6. Webinar relevance approval")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "Webinar detail"],
            ["Missing API", "PATCH /admin/qiko/whatsapp/webinars/:id/relevance"],
            ["Why needed", "Persist approved relevance scope before Schedule/Launch."],
            ["Current workaround", "UI uses matches + eligible leads; no persisted approve action."],
        ],
        [38, 152],
    )
    add_image(pdf, wires["relevance"], "Wireframe: relevance approval control.", 70)

    pdf.add_page()
    add_h2(pdf, "A7. Audience preview before webinar create")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "New webinar"],
            ["Missing API", "POST .../webinars/matches/preview (or equivalent)"],
            ["Why needed", "Estimate eligible audience while drafting criteria."],
            ["Current behaviour", "Matches load only after webinar is created."],
        ],
        [38, 152],
    )
    add_image(pdf, wires["preview"], "Wireframe: pre-create audience preview.", 70)

    add_h2(pdf, "A8. Import history & post-import bulk send")
    add_simple_table(
        pdf,
        ["Item", "Detail"],
        [
            ["Screen", "Data (/whatsapp/data)"],
            ["Already integrated", "POST /admin/qiko/whatsapp/leads/import?dryRun=true|false"],
            ["Still missing", "GET imports history · POST imports/:id/send"],
            ["Why needed", "Ops need past upload audit and optional send-after-review step."],
        ],
        [38, 152],
    )
    add_image(pdf, wires["import_history"], "Wireframe: import history / bulk send gap.", 70)

    # Section B
    pdf.add_page()
    add_h1(pdf, "3. Section B — APIs present, but data may be empty / incomplete")
    add_callout(
        pdf,
        "Important",
        "These APIs are integrated and called. If UI looks empty, that usually means the backend returned empty arrays or sparse fields — not that the frontend is using mock data.",
        "warn",
    )
    add_simple_table(
        pdf,
        ["API", "Screen", "What empty/incomplete looks like", "Notes"],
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
        [48, 28, 62, 52],
    )

    # Section C
    pdf.add_page()
    add_h1(pdf, "4. Section C — Partial / behaviour notes (not fully broken)")
    add_simple_table(
        pdf,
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
        [40, 60, 28, 62],
    )

    add_h1(pdf, "5. Integrated APIs checklist (working wiring)")
    add_body(pdf, "These collection endpoints are implemented end-to-end in the frontend:")
    integrated = [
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
    ]
    for item in integrated:
        add_bullet(pdf, item)

    add_h1(pdf, "6. Priority ask for backend")
    add_callout(
        pdf,
        "Recommended delivery order",
        "1) POST lead messages (outbound reply)  2) GET whatsapp/status  "
        "3) GET lead events + exceptions  4) GET lead answers  "
        "5) Relevance PATCH + matches preview  6) Import history/send",
        "ok",
    )

    add_h1(pdf, "7. Bottom line")
    add_bullet(pdf, "Missing APIs = listed in Section A with screenshots/wireframes and why they are needed.")
    add_bullet(pdf, "Data missing on screen usually means empty live API responses (Section B), not frontend mocks.")
    add_bullet(pdf, "No silent dummy business data on Agents screens; placeholders are explicit.")

    pdf.output(str(OUT_PDF))
    return OUT_PDF


def main() -> None:
    wires = make_wireframes()
    out = build_pdf(wires)
    print(out)


if __name__ == "__main__":
    main()
