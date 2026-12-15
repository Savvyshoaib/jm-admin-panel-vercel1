"""Simple 2-part WhatsApp Agents issues DOCX: open API issues + missing APIs.

Re-QA after Razwan backend fixes (2026-12-14). Fixed items are listed separately;
Part 1 / Part 2 only keep items that are still open.
"""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
SHOTS = ROOT / "docs" / "whatsapp-gaps-only" / "screenshots"
DOCX = ROOT / "WhatsApp-Agents-Simple-Issues-Report.docx"

# Live re-QA metadata (preprod)
EXECUTED_AT = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
API_BASE = "https://jm-backend-preprod.qiko.ai"
QA_NOTE = (
    "Re-tested after backend fixes (sync, import source/market, knowledge "
    "list fields, canResumeAutomation / recommendedAction on handoff leads, "
    "metrics available flags). Passing / fixed items are not in Part 1–2."
)


def shade(cell, color: str) -> None:
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = tcPr.first_child_found_in("w:shd")
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    shd.set(qn("w:fill"), color)
    shd.set(qn("w:val"), "clear")


def add_shot(doc: Document, name: str, caption: str) -> None:
    path = SHOTS / name
    doc.add_paragraph(caption)
    if path.exists() and path.stat().st_size > 10_000:
        doc.add_picture(str(path), width=Inches(6.0))
    else:
        doc.add_paragraph(f"[Screenshot missing: {name}]")


def issue_block(
    doc: Document,
    *,
    number: int,
    screen: str,
    api: str,
    http: int | str,
    problem: str,
    error: str,
    ask: str,
    shot: str | None = None,
    shot_caption: str | None = None,
) -> None:
    doc.add_heading(f"{number}. {screen}", level=2)
    p = doc.add_paragraph()
    p.add_run("API: ").bold = True
    p.add_run(api)
    p = doc.add_paragraph()
    p.add_run("HTTP: ").bold = True
    p.add_run(str(http))
    p = doc.add_paragraph()
    p.add_run("Problem: ").bold = True
    p.add_run(problem)
    p = doc.add_paragraph()
    p.add_run("API error / response: ").bold = True
    p.add_run(error)
    p = doc.add_paragraph()
    p.add_run("What backend should do: ").bold = True
    p.add_run(ask)
    if shot:
        add_shot(doc, shot, shot_caption or "Screenshot")


def fixed_row(table, idx: int, item: str, evidence: str) -> None:
    table.rows[idx].cells[0].text = item
    table.rows[idx].cells[1].text = evidence
    shade(table.rows[idx].cells[1], "DCFCE7")


def main() -> None:
    doc = Document()
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(11)

    h = doc.add_heading("WhatsApp Agents — Simple Issues Report", level=0)
    h.alignment = WD_ALIGN_PARAGRAPH.LEFT
    doc.add_paragraph("Joseph Mews Admin · Live preprod re-QA · English")
    doc.add_paragraph(f"Date: {EXECUTED_AT}")
    doc.add_paragraph(f"API: {API_BASE}")
    doc.add_paragraph(
        "Flow checked: Overview → Leads → Add lead → Lead detail → Chat → "
        "Data (lead upload) → Webinars → Add webinar → Webinar detail → Knowledge."
    )
    doc.add_paragraph(QA_NOTE)
    doc.add_paragraph(
        "This report has 2 open-issue parts only. Fixed items are listed first. "
        "Expected WhatsApp policy (cold free-text 409) is noted, not filed as a bug."
    )

    # -------- FIXED SINCE LAST REPORT --------
    doc.add_heading("Fixed since last report (do not re-open)", level=1)
    fixed = [
        (
            "Knowledge → Sync developments",
            "POST /knowledge/sync-developments was 502; now returns 200 and refreshes docs.",
        ),
        (
            "Knowledge list fields",
            "GET /knowledge/documents now returns status, size, updatedAt (null → UI shows '-').",
        ),
        (
            "Data → Lead import source/market",
            "POST /leads/import previously ignoredColumns=['source','market']; now maps them (ignoredColumns=[]).",
        ),
        (
            "Lead handoff → Resume + recommendedAction",
            "Test 5 / Test 6: Human Handoff, canResumeAutomation enabled, recommended next move, owner Hannah, Calendly/link in chat.",
        ),
        (
            "Webinar metrics availability flags",
            "Metrics payload now exposes responses.available / delivery.available (capability still missing — see Part 2).",
        ),
    ]
    ft = doc.add_table(rows=1 + len(fixed), cols=2)
    ft.style = "Table Grid"
    ft.rows[0].cells[0].text = "Item"
    ft.rows[0].cells[1].text = "Evidence / result"
    for c in ft.rows[0].cells:
        for p in c.paragraphs:
            for r in p.runs:
                r.bold = True
                r.font.color.rgb = RGBColor(255, 255, 255)
        shade(c, "166534")
    for i, (item, evidence) in enumerate(fixed, start=1):
        fixed_row(ft, i, item, evidence)
    doc.add_paragraph()

    # -------- EXPECTED (NOT A BUG) --------
    doc.add_heading("Expected behaviour (not a bug)", level=1)
    doc.add_paragraph(
        "Cold lead free-text chat: POST /leads/:id/messages returns HTTP 409 "
        '{"detail":"outside WhatsApp\'s 24-hour reply window"} when no open '
        "customer-care session exists. This is WhatsApp policy. Fix path: send "
        "an approved template first (e.g. new_lead_qualification_v1 / webinar_invite_v1), "
        "wait for lead reply, then free-text works inside the 24h window."
    )
    add_shot(doc, "05-lead-chat.png", "Screenshot: chat panel (cold send → 409 expected)")

    # Quick summary table
    open_part1 = 4
    open_part2 = 2
    doc.add_heading("Quick summary (open only)", level=1)
    table = doc.add_table(rows=3, cols=2)
    table.style = "Table Grid"
    table.rows[0].cells[0].text = "Part"
    table.rows[0].cells[1].text = "Count"
    for c in table.rows[0].cells:
        for p in c.paragraphs:
            for r in p.runs:
                r.bold = True
                r.font.color.rgb = RGBColor(255, 255, 255)
        shade(c, "1F2937")
    table.rows[1].cells[0].text = "Part 1 — Issues in existing APIs"
    table.rows[1].cells[1].text = str(open_part1)
    shade(table.rows[1].cells[1], "FEE2E2")
    table.rows[2].cells[0].text = "Part 2 — Missing APIs / capabilities"
    table.rows[2].cells[1].text = str(open_part2)
    shade(table.rows[2].cells[1], "FEF3C7")
    doc.add_paragraph()

    # -------- PART 1 --------
    doc.add_heading("Part 1 — Issues in existing APIs (still open)", level=1)
    doc.add_paragraph(
        "These APIs already exist, but they still fail, return incomplete data, "
        "or block the admin flow after re-QA."
    )

    n = 1
    issue_block(
        doc,
        number=n,
        screen="Webinars / Webinar detail → Matches",
        api="GET /admin/qiko/whatsapp/webinars/:id/matches",
        http=200,
        problem="UI still shows 0 relevant / 0 eligible even when UK leads exist.",
        error="matches=[], audience.matching=0, whatsappEligible=0 (re-checked after fixes)",
        ask="Fix matching/eligibility so webinar audience rows are returned.",
        shot="07-webinars.png",
        shot_caption="Screenshot: webinars list showing 0 relevant / 0 eligible",
    )
    n += 1

    issue_block(
        doc,
        number=n,
        screen="Webinar detail → Send template (wrong purpose)",
        api="POST /admin/qiko/whatsapp/webinars/:id/send-template",
        http=409,
        problem=(
            "Send fails when webinar is linked to / selects a non-webinar template "
            "(e.g. new_lead_qualification). Correct template webinar_invite_v1 should be used; "
            "UI/API should prevent wrong-purpose selection clearly."
        ),
        error='{"detail":"that template is for new_lead_qualification, not a webinar send"}',
        ask="Only allow webinar_invite templates for webinar send, or map purpose correctly and block wrong purpose in UI.",
        shot="09-webinar-detail.png",
        shot_caption="Screenshot: webinar detail (0 eligible + template purpose issue)",
    )
    n += 1

    issue_block(
        doc,
        number=n,
        screen="Overview charts",
        api="GET /admin/qiko/whatsapp/overview",
        http=200,
        problem="Overview still returns only totals. Chart series are computed in frontend.",
        error="Response has leads.byStatus + sends7d only (no daily series)",
        ask="Add daily/time-series fields if overview charts must be backend-authoritative.",
        shot="01-overview.png",
        shot_caption="Screenshot: Overview",
    )
    n += 1

    issue_block(
        doc,
        number=n,
        screen="Webinar detail → Metrics charts",
        api="GET /admin/qiko/whatsapp/webinars/:id/metrics",
        http=200,
        problem=(
            "Metrics now expose available flags, but still no usable chart time-series "
            "for sends/opens/replies. Charts remain limited."
        ),
        error="No series/daily/trend fields; responses/delivery gated by capability flags",
        ask="Add chart-ready series for sends/opens/replies where data exists.",
        shot="09-webinar-detail.png",
        shot_caption="Screenshot: webinar detail metrics surface",
    )

    # Extra flow screenshots for context
    doc.add_heading("Flow screenshots (supporting)", level=2)
    add_shot(doc, "02-leads.png", "Leads list")
    add_shot(doc, "03-add-lead.png", "Add lead dialog")
    add_shot(doc, "04-lead-detail.png", "Lead detail (handoff / next move — fixed for Test 5/6)")
    add_shot(doc, "06-data-import.png", "Data lead upload (source/market mapping — fixed)")
    add_shot(doc, "08-add-webinar.png", "Add webinar page")
    add_shot(doc, "10-knowledge.png", "Knowledge (sync + list fields — fixed)")

    # -------- PART 2 --------
    doc.add_heading("Part 2 — Missing APIs / capabilities (still open)", level=1)
    doc.add_paragraph(
        "These are not small field fixes. Backend itself says the capability is not built yet."
    )

    issue_block(
        doc,
        number=1,
        screen="Webinar metrics → Reply rates",
        api="GET /admin/qiko/whatsapp/webinars/:id/metrics (responses)",
        http=200,
        problem="Reply metrics cannot be shown (flagged unavailable).",
        error='responses.available=false, reason="inbound WhatsApp is not built, so no replies exist to count"',
        ask="Build inbound WhatsApp reply pipeline + reply counting API/data.",
        shot="09-webinar-detail.png",
        shot_caption="Screenshot: webinar detail (metrics/reply area depends on this)",
    )

    issue_block(
        doc,
        number=2,
        screen="Webinar metrics → Delivery / read receipts",
        api="GET /admin/qiko/whatsapp/webinars/:id/metrics (delivery)",
        http=200,
        problem="Delivery and read receipt metrics cannot be shown (flagged unavailable).",
        error='delivery.available=false, reason="delivery and read receipts need a provider status webhook that does not exist yet"',
        ask="Add provider delivery/read status webhook, then expose delivery metrics.",
        shot="09-webinar-detail.png",
        shot_caption="Screenshot: webinar detail (delivery metrics missing capability)",
    )

    doc.add_heading("Backend checklist (open only)", level=1)
    checklist = [
        "Return webinar matches (stop 0 relevant / 0 eligible).",
        "Guard webinar send: only webinar_invite purpose templates (clear 4xx / UI filter).",
        "Add overview daily/time-series if charts must come from API.",
        "Add webinar metrics chart series where data exists.",
        "NEW: inbound WhatsApp replies pipeline (responses.available=true).",
        "NEW: delivery/read status webhook (delivery.available=true).",
    ]
    for item in checklist:
        doc.add_paragraph(item, style="List Number")

    doc.add_heading("Closed checklist (already fixed)", level=1)
    closed = [
        "Knowledge sync-developments 502 → fixed (200).",
        "Knowledge documents status / size / updatedAt → fixed.",
        "Import map source + market → fixed.",
        "Handoff canResumeAutomation + recommendedAction (Test 5/6) → fixed.",
        "Metrics available flags present → fixed (capability build still open in Part 2).",
    ]
    for item in closed:
        doc.add_paragraph(item, style="List Number")

    doc.save(DOCX)
    print(f"Wrote {DOCX}")
    print(f"Open Part 1: {open_part1} | Open Part 2: {open_part2} | Fixed listed: {len(fixed)}")


if __name__ == "__main__":
    main()
