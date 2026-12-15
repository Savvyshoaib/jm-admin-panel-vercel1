"""Short DOCX: WhatsApp Agents E2E QA — open issues only (live preprod)."""

from __future__ import annotations

from datetime import datetime, timezone
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
DOCX = ROOT / "WhatsApp-Agents-E2E-Issues-Report.docx"

EXECUTED_AT = datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC")
API_BASE = "https://jm-backend-preprod.qiko.ai"
APP = "http://localhost:5173/whatsapp"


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
    n: int,
    module: str,
    api: str,
    http: str,
    problem: str,
    expected: str,
    evidence: str,
) -> None:
    doc.add_heading(f"{n}. {module}", level=2)
    p = doc.add_paragraph()
    p.add_run("API: ").bold = True
    p.add_run(api)
    p = doc.add_paragraph()
    p.add_run("HTTP: ").bold = True
    p.add_run(http)
    p = doc.add_paragraph()
    p.add_run("Issue: ").bold = True
    p.add_run(problem)
    p = doc.add_paragraph()
    p.add_run("Expected: ").bold = True
    p.add_run(expected)
    p = doc.add_paragraph()
    p.add_run("Evidence: ").bold = True
    p.add_run(evidence)


def main() -> None:
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(10)

    h = doc.add_heading("WhatsApp Agents — E2E Issues Report", level=0)
    h.alignment = WD_ALIGN_PARAGRAPH.LEFT
    doc.add_paragraph(
        f"Live QA · {EXECUTED_AT} · App: {APP} · API: {API_BASE}"
    )
    doc.add_paragraph(
        "Scope: Overview, Leads, Import, Create lead, Lead detail, Chat, "
        "Handoff/Resume, Data upload, Webinars (list/add/detail/send/schedule/launch), "
        "Knowledge (list/upload/sync)."
    )
    doc.add_paragraph(
        "This document lists only confirmed failures, gaps, and incorrect/missing "
        "API data. Passing flows and expected WhatsApp policy responses are omitted."
    )

    # Summary
    doc.add_heading("Summary", level=1)
    table = doc.add_table(rows=3, cols=2)
    table.style = "Table Grid"
    table.rows[0].cells[0].text = "Category"
    table.rows[0].cells[1].text = "Count"
    for c in table.rows[0].cells:
        for p in c.paragraphs:
            for r in p.runs:
                r.bold = True
                r.font.color.rgb = RGBColor(255, 255, 255)
        shade(c, "1F2937")
    table.rows[1].cells[0].text = "Blockers (outreach broken)"
    table.rows[1].cells[1].text = "3"
    shade(table.rows[1].cells[1], "FEE2E2")
    table.rows[2].cells[0].text = "API gaps / incomplete payloads"
    table.rows[2].cells[1].text = "3"
    shade(table.rows[2].cells[1], "FEF3C7")
    doc.add_paragraph()

    doc.add_heading("Blockers", level=1)

    issue(
        doc,
        n=1,
        module="Webinar matching — Launch / Schedule blocked",
        api="GET /admin/qiko/whatsapp/webinars/:id/matches "
        "and POST /admin/qiko/whatsapp/webinars/matches/preview",
        http="200",
        problem=(
            "Audience pool has leads (audience.total=22) but matching=0, "
            "matches=[], whatsappEligible=0, finalAudience=0. UI correctly disables "
            "Launch and Schedule when eligible=0. Same zero result on audience preview."
        ),
        expected=(
            "UK + consented leads returned in matches so Launch/Schedule can enable "
            "and outreach can run."
        ),
        evidence=(
            '{"audience":{"total":22,"matching":0,"whatsappEligible":0,'
            '"excludedNoConsent":0,"optedOut":0,"finalAudience":0},"matches":[],"total":0}'
        ),
    )

    issue(
        doc,
        n=2,
        module="Send template / Launch — all leads skipped",
        api="POST /admin/qiko/whatsapp/webinars/:id/send-template",
        http="200 (sent=0)",
        problem=(
            "On a Scheduled webinar with template webinar_invite_v1 and UK leadIds, "
            "API returns 200 but every lead is skipped with reason "
            '"not a match for this webinar". No invites are delivered. Root cause is '
            "the same matching rules as #1."
        ),
        expected="Eligible matched leads: sent > 0 (not all skipped).",
        evidence=(
            '{"requested":3,"sent":0,"skipped":3,"results":['
            '{"status":"skipped","reason":"not a match for this webinar"},...]}'
        ),
    )

    issue(
        doc,
        n=3,
        module="Data — lead upload sheet format must follow official template",
        api="POST /admin/qiko/whatsapp/leads/import",
        http="N/A (format requirement)",
        problem=(
            "Lead CSV/XLSX uploads for Data → Import must use the approved column "
            "format. Incorrect sheet layouts cause mapping failures, ignored columns, "
            "or invalid rows and block reliable outreach data."
        ),
        expected=(
            "Import sheets follow the official Google Sheets template (headers and "
            "column order as defined there)."
        ),
        evidence=(
            "Required format: "
            "https://docs.google.com/spreadsheets/d/1C4zplk71SCMsMvqLIbLfg4sNPCmbTaBZcijYjdo8sFY/edit?usp=sharing"
        ),
    )

    # Make the template URL a clickable hyperlink paragraph as well.
    p_link = doc.add_paragraph()
    p_link.add_run("Lead upload template link: ").bold = True
    run = p_link.add_run(
        "https://docs.google.com/spreadsheets/d/1C4zplk71SCMsMvqLIbLfg4sNPCmbTaBZcijYjdo8sFY/edit?usp=sharing"
    )
    run.font.color.rgb = RGBColor(0x05, 0x63, 0xC1)
    run.underline = True
    # python-docx hyperlink via relationship
    try:
        from docx.oxml.ns import qn as _qn
        from docx.oxml import OxmlElement as _OxmlElement

        def add_hyperlink(paragraph, url: str, text: str) -> None:
            part = paragraph.part
            r_id = part.relate_to(
                url,
                "http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink",
                is_external=True,
            )
            hyperlink = _OxmlElement("w:hyperlink")
            hyperlink.set(_qn("r:id"), r_id)
            new_run = _OxmlElement("w:r")
            rPr = _OxmlElement("w:rPr")
            color = _OxmlElement("w:color")
            color.set(_qn("w:val"), "0563C1")
            u = _OxmlElement("w:u")
            u.set(_qn("w:val"), "single")
            rPr.append(color)
            rPr.append(u)
            new_run.append(rPr)
            t = _OxmlElement("w:t")
            t.text = text
            new_run.append(t)
            hyperlink.append(new_run)
            paragraph._p.append(hyperlink)

        # Replace plain URL paragraph with real hyperlink
        p_link.clear()
        p_link.add_run("Lead upload template link: ").bold = True
        add_hyperlink(
            p_link,
            "https://docs.google.com/spreadsheets/d/1C4zplk71SCMsMvqLIbLfg4sNPCmbTaBZcijYjdo8sFY/edit?usp=sharing",
            "Open Google Sheets lead upload template",
        )
    except Exception:
        pass

    doc.add_heading("API gaps / incomplete data", level=1)

    issue(
        doc,
        n=4,
        module="Webinar status update missing",
        api="PATCH /admin/qiko/whatsapp/webinars/:id",
        http="405",
        problem=(
            "Cannot change status after create (Draft → Scheduled/Active). "
            "Create with status=Scheduled works, but existing Draft webinars cannot "
            "be transitioned. webinar_invite send on Draft returns 409 requiring "
            "Scheduled or Active."
        ),
        expected=(
            "PATCH (or schedule endpoint) to update status, or product path that "
            "always creates as Scheduled before invite send."
        ),
        evidence='{"detail":"Method Not Allowed"}',
    )

    issue(
        doc,
        n=5,
        module="Overview charts — no time-series",
        api="GET /admin/qiko/whatsapp/overview",
        http="200",
        problem=(
            "Response only includes leads (totals/byStatus) and sends7d. "
            "No daily/series fields. Frontend charts are derived client-side."
        ),
        expected="Daily/time-series fields if overview charts must be API-authoritative.",
        evidence="Keys observed: leads, sends7d",
    )

    issue(
        doc,
        n=6,
        module="Webinar metrics — no chart series",
        api="GET /admin/qiko/whatsapp/webinars/:id/metrics",
        http="200",
        problem=(
            "Metrics include audience/sends/outcomes/bookings/responses/delivery "
            "flags but no usable daily/trend series for funnel charts."
        ),
        expected="Chart-ready series for sends/opens/replies where data exists.",
        evidence=(
            "Keys: webinarId, audience, contactedLeads, sends, outcomes, bookings, "
            "responses, delivery, computedAt"
        ),
    )

    doc.add_heading("Not reported (verified OK or expected)", level=1)
    ok = [
        "Login, Overview load, WhatsApp status (Interakt connected).",
        "Leads list; manual create lead (201); import preview/apply (ignoredColumns=[]).",
        "Handoff leads (e.g. Edward, Test 4): canResumeAutomation=true, recommendedAction present, messages load.",
        "Cold free-text chat → 409 outside 24-hour window (WhatsApp policy, not a bug).",
        "Wrong webinar template purpose → 409 (guard OK).",
        "Knowledge documents list (status/size/updatedAt present); text upload POST works; sync-developments 200.",
    ]
    for item in ok:
        doc.add_paragraph(item, style="List Bullet")

    doc.add_heading("Backend priority", level=1)
    for item in [
        "Fix matching so GET .../matches and preview return UK+consent leads.",
        "Until matching works, Launch/Schedule and real webinar_invite sends stay blocked.",
        "Add status transition API (or document create-as-Scheduled only).",
        "Optional: overview + webinar metrics time-series for charts.",
    ]:
        doc.add_paragraph(item, style="List Number")

    doc.save(DOCX)
    print(f"Wrote {DOCX}")


if __name__ == "__main__":
    main()
