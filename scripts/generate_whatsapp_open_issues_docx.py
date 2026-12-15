"""Simple open-issues DOCX for Razwan: still-open Agents API issues with endpoints."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
DOCX = ROOT / "WhatsApp-Agents-Open-Issues.docx"

EXECUTED_AT = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
API_BASE = "https://jm-backend-preprod.qiko.ai"


def shade(cell, color: str) -> None:
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = tcPr.first_child_found_in("w:shd")
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    shd.set(qn("w:fill"), color)
    shd.set(qn("w:val"), "clear")


def issue(
    doc: Document,
    *,
    number: int,
    title: str,
    severity: str,
    api: str,
    http: str,
    problem: str,
    evidence: str,
    ask: str,
) -> None:
    doc.add_heading(f"{number}. {title}", level=2)
    p = doc.add_paragraph()
    p.add_run("Severity: ").bold = True
    p.add_run(severity)
    p = doc.add_paragraph()
    p.add_run("API: ").bold = True
    p.add_run(api)
    p = doc.add_paragraph()
    p.add_run("HTTP: ").bold = True
    p.add_run(http)
    p = doc.add_paragraph()
    p.add_run("Problem: ").bold = True
    p.add_run(problem)
    p = doc.add_paragraph()
    p.add_run("Evidence: ").bold = True
    p.add_run(evidence)
    p = doc.add_paragraph()
    p.add_run("What backend should do: ").bold = True
    p.add_run(ask)


def main() -> None:
    doc = Document()
    doc.styles["Normal"].font.name = "Calibri"
    doc.styles["Normal"].font.size = Pt(11)

    h = doc.add_heading("WhatsApp Agents — Open Issues (APIs)", level=0)
    h.alignment = WD_ALIGN_PARAGRAPH.LEFT
    doc.add_paragraph("Joseph Mews Admin · Live preprod re-QA · English")
    doc.add_paragraph(f"Date: {EXECUTED_AT}")
    doc.add_paragraph(f"API base: {API_BASE}")
    doc.add_paragraph(
        "Only open / blocking items. Fixed items are listed at the end. "
        "Cold free-text 409 (24-hour window) is WhatsApp policy — not filed as a bug."
    )

    # Summary
    doc.add_heading("Quick summary", level=1)
    table = doc.add_table(rows=4, cols=2)
    table.style = "Table Grid"
    rows = [
        ("Part", "Count"),
        ("Part 1 — Blocking / broken existing APIs", "4"),
        ("Part 2 — Incomplete / product gaps", "3"),
        ("Expected (not a bug)", "1"),
    ]
    for i, (a, b) in enumerate(rows):
        table.rows[i].cells[0].text = a
        table.rows[i].cells[1].text = b
        if i == 0:
            for c in table.rows[0].cells:
                for p in c.paragraphs:
                    for r in p.runs:
                        r.bold = True
                        r.font.color.rgb = RGBColor(255, 255, 255)
                shade(c, "1F2937")
        elif i == 1:
            shade(table.rows[i].cells[1], "FEE2E2")
        elif i == 2:
            shade(table.rows[i].cells[1], "FEF3C7")
        else:
            shade(table.rows[i].cells[1], "E5E7EB")
    doc.add_paragraph()

    # -------- PART 1 --------
    doc.add_heading("Part 1 — Blocking / broken existing APIs", level=1)

    issue(
        doc,
        number=1,
        title="Webinar matches return 0 (Launch / Schedule blocked)",
        severity="Blocker",
        api="GET /admin/qiko/whatsapp/webinars/:id/matches",
        http="200",
        problem=(
            "UI shows 0 relevant / 0 eligible on every webinar. Launch and Schedule "
            "stay disabled. audience.total shows leads in the pool (e.g. 20), but "
            "matching=0 and matches=[]. UK leads with consent exist and are still "
            "not returned as matches."
        ),
        evidence=(
            "Example webinar web-2fd561870b624ef4 (market UK, criteria.locations=[UK]): "
            '{"audience":{"total":20,"matching":0,"whatsappEligible":0,"finalAudience":0},'
            '"matches":[],"total":0}. '
            "Same on Scheduled webinar web-dcf2784dcc0b4d69."
        ),
        ask=(
            "Fix matching so UK + consented leads appear in matches "
            "(matching > 0, non-empty matches). Confirm match rules "
            "(market / locations / consent / readiness)."
        ),
    )

    issue(
        doc,
        number=2,
        title="Webinar invite send skips leads as not a match",
        severity="Blocker",
        api="POST /admin/qiko/whatsapp/webinars/:id/send-template",
        http="200 (but sent=0)",
        problem=(
            "Even when send is forced with UK leadIds on a Scheduled webinar using "
            "webinar_invite_v1, every lead is skipped with reason "
            '"not a match for this webinar". No invites are delivered.'
        ),
        evidence=(
            "POST .../web-dcf2784dcc0b4d69/send-template "
            'templateName=webinar_invite_v1, leadIds=[3 UK consented leads] → '
            '{"requested":3,"sent":0,"skipped":3,"failed":0,"results":['
            '{"status":"skipped","reason":"not a match for this webinar"}, ...]}'
        ),
        ask=(
            "Same root cause as #1 — matching rules must accept eligible UK leads "
            "so sent > 0 for matched audience."
        ),
    )

    issue(
        doc,
        number=3,
        title="Draft webinar cannot send webinar_invite template",
        severity="High",
        api="POST /admin/qiko/whatsapp/webinars/:id/send-template",
        http="409",
        problem=(
            "Draft webinars reject webinar_invite_v1. API requires status Scheduled "
            "or Active. UI Launch/Schedule on Draft does not first move status; "
            "PATCH status is not allowed (see #4)."
        ),
        evidence=(
            'POST on Draft web-2fd561870b624ef4 with webinar_invite_v1 → '
            '{"detail":"a webinar_invite send needs the webinar Scheduled or Active, '
            'this one is Draft"}'
        ),
        ask=(
            "Document the intended lifecycle, or allow Draft→Scheduled via API, "
            "or have schedule/launch endpoint transition status before send."
        ),
    )

    issue(
        doc,
        number=4,
        title="Cannot PATCH webinar status Draft → Scheduled",
        severity="High",
        api="PATCH /admin/qiko/whatsapp/webinars/:id",
        http="405",
        problem=(
            "Method Not Allowed. Create with status=Scheduled works (201), but an "
            "existing Draft cannot be moved to Scheduled via PATCH."
        ),
        evidence='PATCH {"status":"Scheduled"} → {"detail":"Method Not Allowed"}',
        ask=(
            "Add PATCH (or dedicated schedule endpoint) to update status, "
            "or clarify that only create-time Scheduled is supported."
        ),
    )

    # -------- PART 2 --------
    doc.add_heading("Part 2 — Incomplete / product gaps", level=1)

    issue(
        doc,
        number=5,
        title="Wrong template purpose on webinar send",
        severity="Medium (guard OK, UX gap)",
        api="POST /admin/qiko/whatsapp/webinars/:id/send-template",
        http="409",
        problem=(
            "Sending new_lead_qualification_v1 for a webinar correctly fails. "
            "UI still lists that template in the webinar dropdown, so ops can pick "
            "the wrong purpose."
        ),
        evidence=(
            '{"detail":"that template is for new_lead_qualification, not a webinar send"}'
        ),
        ask=(
            "Keep the 409. Optionally filter templates by purpose=webinar_invite "
            "for webinar send UI/API."
        ),
    )

    issue(
        doc,
        number=6,
        title="Overview has no chart time-series",
        severity="Low / incomplete",
        api="GET /admin/qiko/whatsapp/overview",
        http="200",
        problem=(
            "Overview returns totals only (leads.byStatus, sends7d). "
            "7-day charts are derived on the frontend."
        ),
        evidence="No daily/series fields in overview payload.",
        ask=(
            "Add daily/time-series fields if overview charts must be "
            "backend-authoritative."
        ),
    )

    issue(
        doc,
        number=7,
        title="Webinar metrics — limited chart series",
        severity="Low / incomplete",
        api="GET /admin/qiko/whatsapp/webinars/:id/metrics",
        http="200",
        problem=(
            "Metrics now expose responses.available=true and delivery.available=true "
            "(improvement), but still no usable daily/trend series for charts. "
            "Counts are often 0 while matching is broken."
        ),
        evidence=(
            "Example: responses.available=true, delivery.available=true, "
            "but no series/daily/trend arrays; funnel stays 0."
        ),
        ask="Add chart-ready series where data exists; funnel will populate after matching works.",
    )

    # -------- EXPECTED --------
    doc.add_heading("Expected behaviour (not a bug)", level=1)
    doc.add_paragraph(
        "Cold lead free-text chat: "
        "POST /admin/qiko/whatsapp/leads/:id/messages → HTTP 409 "
        '{"detail":"outside WhatsApp\'s 24-hour reply window"} '
        "when no open customer-care session exists. "
        "Fix path: send approved template first, wait for lead reply, then free-text."
    )

    # -------- FIXED --------
    doc.add_heading("Fixed since last report (do not re-open)", level=1)
    fixed = [
        "POST /admin/qiko/knowledge/sync-developments — was 502, now 200.",
        "GET /admin/qiko/knowledge/documents — status, size, updatedAt present (null updatedAt → UI '-').",
        "POST /admin/qiko/whatsapp/leads/import — source/market mapped (ignoredColumns=[]).",
        "Lead handoff (Test 5/6) — canResumeAutomation, recommendedAction, Resume enabled, Calendly/link in chat.",
        "GET .../webinars/:id/metrics — responses.available / delivery.available flags now true.",
    ]
    for item in fixed:
        doc.add_paragraph(item, style="List Number")

    doc.add_heading("Backend checklist (open only)", level=1)
    checklist = [
        "Fix GET .../webinars/:id/matches — return UK+consent leads (matching > 0).",
        "Fix send-template skip reason 'not a match for this webinar' for eligible leads.",
        "Clarify Draft vs Scheduled lifecycle; enable status transition or create-as-Scheduled path in product.",
        "Add PATCH (or schedule endpoint) if Draft→Scheduled is required after create.",
        "Optional: filter webinar templates to webinar_invite purpose only.",
        "Optional: overview + metrics time-series for charts.",
    ]
    for item in checklist:
        doc.add_paragraph(item, style="List Number")

    doc.save(DOCX)
    print(f"Wrote {DOCX}")


if __name__ == "__main__":
    main()
