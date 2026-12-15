"""Generate English DOCX QA report from live preprod Agents testing (11 Dec 2026)."""

from datetime import datetime, timezone
from pathlib import Path

from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml.ns import qn
from docx.shared import Pt, RGBColor

OUT = Path(__file__).resolve().parents[1] / "WhatsApp-Agents-PRD-QA-Report.docx"


def set_cell_shading(cell, hex_color: str) -> None:
    from docx.oxml import OxmlElement

    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = tcPr.first_child_found_in("w:shd")
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")


def add_heading(doc: Document, text: str, level: int = 1) -> None:
    doc.add_heading(text, level=level)


def add_para(doc: Document, text: str, *, bold: bool = False) -> None:
    p = doc.add_paragraph()
    run = p.add_run(text)
    run.bold = bold
    run.font.size = Pt(11)


def add_table(doc: Document, headers: list[str], rows: list[list[str]]) -> None:
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        for p in cell.paragraphs:
            for r in p.runs:
                r.bold = True
        set_cell_shading(cell, "1F2937")
        for p in cell.paragraphs:
            for r in p.runs:
                r.font.color.rgb = RGBColor(255, 255, 255)
    for r_idx, row in enumerate(rows):
        for c_idx, value in enumerate(row):
            cell = table.rows[r_idx + 1].cells[c_idx]
            cell.text = value
            status = value.strip().upper()
            if status in {"PASS", "PASSED"}:
                set_cell_shading(cell, "DCFCE7")
            elif status in {"FAIL", "FAILED"}:
                set_cell_shading(cell, "FEE2E2")
            elif status in {"BLOCKED", "PARTIAL", "N/A"}:
                set_cell_shading(cell, "FEF3C7")
    doc.add_paragraph()


def main() -> None:
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    title = doc.add_heading(
        "Joe WhatsApp Worker & Agents Admin — Live QA Report",
        level=0,
    )
    title.alignment = WD_ALIGN_PARAGRAPH.LEFT

    add_para(doc, "Joseph Mews Admin Frontend · Agents workspace", bold=True)
    add_para(
        doc,
        f"Executed: {datetime.now(timezone.utc).strftime('%d %B %Y, %H:%M UTC')}",
    )
    add_para(doc, "Environment: http://localhost:5173 → jm-backend-preprod.qiko.ai")
    add_para(doc, "Tester account: shoaib.savvy@gmail.com (Super Admin)")
    add_para(
        doc,
        "PRD under test: Joe WhatsApp Worker | Conversational Intelligence & Workflow Corrections (P0)",
    )
    add_para(
        doc,
        "Data policy verified: VITE_USE_MOCK_DATA=false — no mock/dummy lead or chat data observed in UI.",
    )

    add_heading(doc, "1. Executive verdict", 1)
    add_para(
        doc,
        "Overall PRD release readiness: FAIL (P0 worker behaviour still broken against acceptance criteria).",
        bold=True,
    )
    add_para(
        doc,
        "Admin Agents FE live-data integration: PASS with defects fixed during this QA run "
        "(status / overview / audience-preview response mapping).",
        bold=True,
    )
    add_para(
        doc,
        "Summary: The admin UI loads real preprod data (8 leads, live messages, webinars, knowledge docs, "
        "status, overview). However, live inbound conversation transcripts show Joe still escalates too early, "
        "repeats handoff messages, fails to complete qualification, and does not finish the booking journey. "
        "Those are PRD release blockers.",
    )

    add_heading(doc, "2. Scope and method", 1)
    add_para(
        doc,
        "This was a real browser + live API QA session against preprod, not a mocked walkthrough.",
    )
    add_para(doc, "Covered:")
    for item in [
        "Login and Agents Overview / Leads / Lead detail / Chat / Webinars / Data / Knowledge",
        "Live API probes: status, overview, leads, messages, webinars, templates, knowledge, matches/preview",
        "PRD acceptance criteria and QA scenarios assessed from live lead states + conversation history",
        "Explicit mock/dummy-data check across screens",
    ]:
        doc.add_paragraph(item, style="List Bullet")
    add_para(
        doc,
        "Not covered live in this session: sending a new outbound customer WhatsApp as a brand-new inbound "
        "webinar lead from a personal handset (would require a controlled phone QA harness). Worker behaviour "
        "was judged from existing real Interakt threads already stored in preprod.",
    )

    add_heading(doc, "3. Environment evidence", 1)
    add_table(
        doc,
        ["Check", "Result", "Evidence"],
        [
            [
                "Mock mode disabled",
                "PASS",
                ".env.local VITE_USE_MOCK_DATA=false; Overview badge “8 leads · live API”",
            ],
            [
                "Auth",
                "PASS",
                "Login succeeded; session role Super Admin / Shoaib",
            ],
            [
                "Backend",
                "PASS",
                "jm-backend-preprod.qiko.ai via Vite proxy",
            ],
            [
                "Demo/mock copy in UI",
                "PASS",
                "No “Demo data” / mock inventory labels on Agents screens",
            ],
        ],
    )

    add_heading(doc, "4. Live API results (preprod)", 1)
    add_table(
        doc,
        ["API", "HTTP", "Result", "Observed payload notes"],
        [
            [
                "GET /admin/qiko/whatsapp/status",
                "200",
                "PASS",
                "configured=true, inboundEnabled=true, autoReplyEnabled=true, lastInbound/lastSent present",
            ],
            [
                "GET /admin/qiko/whatsapp/overview",
                "200",
                "PASS",
                "leads.total=8; byStatus: Human Handoff 1, Active Conversation 2, Not Contacted 5; sends7d.sent=19",
            ],
            [
                "GET /admin/qiko/whatsapp/leads",
                "200",
                "PASS",
                "8 real leads returned (Shoaib, Ali Raza, Test 2/3/4, James Okafor, Sarah Jones, Postman Lead)",
            ],
            [
                "GET .../leads/{id}/messages",
                "200",
                "PASS",
                "Shoaib 23 msgs; Ali Raza 23 msgs; Test 2 3 msgs — real inbound/outbound text",
            ],
            [
                "GET /admin/qiko/whatsapp/webinars",
                "200",
                "PASS",
                "5 webinars including “How to Invest in UK Property”, “test webinar2”",
            ],
            [
                "GET /admin/qiko/whatsapp/templates?active=true",
                "200",
                "PASS",
                "Templates present (e.g. new_lead_qualification_v1)",
            ],
            [
                "GET /admin/qiko/knowledge/documents",
                "200",
                "PASS",
                "jm-company-profile, jm-development-1 (Leeds), jm-objection-handling",
            ],
            [
                "POST .../webinars/matches/preview",
                "200",
                "PASS",
                "Body must include top-level market (criteria.market → 422). UK preview: matching=3, finalAudience=3",
            ],
        ],
    )

    add_heading(doc, "5. Admin Agents UI test cases", 1)
    add_table(
        doc,
        ["ID", "Case", "Result", "Notes"],
        [
            [
                "UI-01",
                "Overview loads live KPIs + channel status",
                "PASS",
                "After parser fix: Interakt connected; Total 8 / New 5 / Contacted 3 / Active 2 / Handoffs 1",
            ],
            [
                "UI-02",
                "Leads pool lists real API leads + filters",
                "PASS",
                "8 in pool; Active 2; Handoff 1; Not contacted 5",
            ],
            [
                "UI-03",
                "Lead detail shows owner/source/handoff/booking",
                "PASS",
                "Shoaib: Human takeover paused; owner Hannah Delaney; booking none",
            ],
            [
                "UI-04",
                "Chat sheet loads real message history",
                "PASS",
                "Left/right bubbles for customer vs Joe/Agent from GET messages",
            ],
            [
                "UI-05",
                "Manual reply composer available (POST messages)",
                "PASS",
                "Composer visible; send not executed in this run to avoid spam on live number",
            ],
            [
                "UI-06",
                "Resume automation control",
                "FAIL",
                "Resume disabled: “not supported until owner/link is corrected” despite assigned owner",
            ],
            [
                "UI-07",
                "Qualification panel reflects lead payload",
                "PARTIAL",
                "Shows missing Funding/Timeline/Budget; Locations=London known — progress 0%",
            ],
            [
                "UI-08",
                "Webinars list from API",
                "PASS",
                "Live titles/dates; no mock sparklines claimed as API metrics",
            ],
            [
                "UI-09",
                "Knowledge documents list",
                "PASS",
                "3 live docs visible in UI",
            ],
            [
                "UI-10",
                "Data import screen wired to import API",
                "PASS",
                "Dry-run/apply UI present; file required before preview",
            ],
            [
                "UI-11",
                "Audience preview request shape",
                "PASS",
                "Confirmed live: {market:'UK'} works; nested criteria.market rejected 422",
            ],
            [
                "UI-12",
                "No mock/dummy data on Agents screens",
                "PASS",
                "All observed names/phones/messages match preprod API payloads",
            ],
        ],
    )

    add_heading(doc, "6. PRD acceptance criteria", 1)
    add_para(
        doc,
        "Mapped from PRD §6. Judged primarily from live conversation transcripts + lead state on preprod.",
    )
    add_table(
        doc,
        ["Acceptance criterion", "Result", "Evidence / gap"],
        [
            [
                "Inbound webinar leads identified and welcomed",
                "PARTIAL",
                "Welcome/registration confirmation seen; several leads still Not Contacted",
            ],
            [
                "All four qualification fields capturable naturally",
                "FAIL",
                "Shoaib thread captured experience + location only; funding/timeline still missing on lead",
            ],
            [
                "Previously answered questions not repeated",
                "PARTIAL",
                "Some progression after experience/location; later conversation degraded into handoff loops",
            ],
            [
                "Multiple answers captured from one message",
                "BLOCKED",
                "No clean multi-answer example completed end-to-end without escalation",
            ],
            [
                "First-time investors handled appropriately",
                "BLOCKED",
                "Insufficient clean first-time-investor happy path in sampled threads",
            ],
            [
                "Off-script questions do not break qualification",
                "FAIL",
                "Mortgage/deposit question and property questions triggered handoff instead of resume",
            ],
            [
                "Responses grounded in verified knowledge/property data",
                "PARTIAL",
                "Leeds Elevate Property Group answer present; good. Also repeated generic handoff text",
            ],
            [
                "Valid answers do not trigger unnecessary handoffs",
                "FAIL",
                "Customer “Sure” immediately escalated to consultant",
            ],
            [
                "Joe continues assisting while handoff pending",
                "FAIL",
                "Repeated identical “passing your query to one of our consultants” replies",
            ],
            [
                "Duplicate handoffs / repetitive responses prevented",
                "FAIL",
                "Same escalation sentence appears many times in Shoaib and Ali Raza threads",
            ],
            [
                "Automation pauses on human takeover",
                "PARTIAL",
                "Lead detail shows takeover paused; but worker still emitted later outbound replies in history",
            ],
            [
                "Returning customers retain context",
                "FAIL",
                "Later “Hi/Hello” often re-hit handoff script rather than continuing qualification",
            ],
            [
                "Buying signals recognised and acted on",
                "FAIL",
                "Mortgage/deposit interest escalated instead of booking facilitation",
            ],
            [
                "Correct consultant booking link shared",
                "FAIL",
                "Shoaib has assignedRepBookingUrl in API, but no Calendly share observed in chat; booking=none",
            ],
            [
                "Booking completion verified",
                "FAIL",
                "overview.booked=0; no verified booked leads in pool",
            ],
            [
                "Inbound messages processed reliably",
                "PARTIAL",
                "Inbound messages are stored; responses inconsistent / often wrong action",
            ],
            [
                "STOP / opt-out remains operational",
                "BLOCKED",
                "No opt-out lead in current pool (Opt-out filter = 0)",
            ],
            [
                "Complete inbound journey passes E2E QA",
                "FAIL",
                "No lead completed qualification → consult link → verified booking",
            ],
        ],
    )

    add_heading(doc, "7. PRD QA scenarios (§7)", 1)
    add_table(
        doc,
        ["Scenario", "Expected", "Result", "Observed"],
        [
            [
                "Standard webinar lead",
                "Complete qualification + booking",
                "FAIL",
                "No completed booking journey in pool",
            ],
            [
                "Complex / multiple answers",
                "Extract and progress",
                "FAIL",
                "Escalation interrupts progression",
            ],
            [
                "Property questions during qualification",
                "Answer then resume",
                "PARTIAL",
                "Property answer given once; later mortgage question escalated",
            ],
            [
                "Return after inactivity",
                "Retain context",
                "FAIL",
                "Return greetings often get repeated handoff copy",
            ],
            [
                "Question after handoff",
                "Continue supported engagement",
                "FAIL",
                "Mostly repeated consultant-pass message",
            ],
            [
                "Consultant takeover",
                "Pause automation",
                "PARTIAL",
                "UI marks paused; transcript still shows later Joe/agent outs",
            ],
            [
                "First-time investor with intent",
                "Continue + offer consultation",
                "BLOCKED",
                "Not cleanly evidenced in sampled leads",
            ],
            [
                "Consecutive messages",
                "Combined context",
                "PARTIAL",
                "Messages stored; orchestration still fragile",
            ],
        ],
    )

    add_heading(doc, "8. Key live conversation evidence", 1)
    add_para(doc, "Lead: Shoaib (lead-f3e54f7149144cee) — Human Handoff", bold=True)
    for bullet in [
        "Joe welcomed and started qualification.",
        "Customer replied “Sure” → Joe immediately: “I'm passing your query to one of our consultants…”.",
        "Later Joe asked investment experience; customer said yes; Joe asked UK area; customer said London.",
        "Joe correctly said London stock unavailable and offered Elevate Property Group, Leeds (knowledge-grounded).",
        "Customer asked about mortgage/deposit → Joe repeated consultant handoff message.",
        "Subsequent Hi/Hello messages repeatedly received the same handoff sentence.",
        "Lead qualification panel still shows Funding/Timeline/Budget missing; booking=none.",
    ]:
        doc.add_paragraph(bullet, style="List Bullet")

    add_para(doc, "Lead: Ali Raza (lead-84fa808d55cb4f5e) — Active Conversation", bold=True)
    for bullet in [
        "Customer asked about Sunderland/London; Joe answered from listings (good knowledge behaviour).",
        "Customer said “I'm looking to buy on mortgage” → handoff message again.",
        "Later property question (“lombe house in derby”) exists in history after prior escalations.",
    ]:
        doc.add_paragraph(bullet, style="List Bullet")

    add_heading(doc, "9. Defects found this run", 1)
    add_table(
        doc,
        ["ID", "Severity", "Area", "Defect"],
        [
            [
                "DEF-01",
                "P0",
                "Worker / PRD 4.4",
                "Unnecessary handoff on valid short answers (e.g. “Sure”).",
            ],
            [
                "DEF-02",
                "P0",
                "Worker / PRD 4.4",
                "Duplicate/repetitive handoff responses after escalation.",
            ],
            [
                "DEF-03",
                "P0",
                "Worker / PRD 4.1–4.5",
                "Qualification incomplete; funding/timeline not persisted; booking link not shared.",
            ],
            [
                "DEF-04",
                "P0",
                "Worker / PRD 4.3",
                "Commercial questions (mortgage/deposit) escalate instead of KB answer + continue.",
            ],
            [
                "DEF-05",
                "P1",
                "Admin FE",
                "Resume automation disabled on handoff lead despite assigned owner (“owner/link” exception).",
            ],
            [
                "DEF-06",
                "P1",
                "Admin FE (fixed in QA)",
                "Status API flat payload was misread as offline; now maps configured/inbound/autoReply.",
            ],
            [
                "DEF-07",
                "P1",
                "Admin FE (fixed in QA)",
                "Overview API byStatus shape was ignored / zeroed; now overlays correctly.",
            ],
            [
                "DEF-08",
                "P1",
                "Admin FE (fixed in QA)",
                "Audience preview required top-level market; criteria.market caused 422.",
            ],
        ],
    )

    add_heading(doc, "10. Mock / dummy data attestation", 1)
    add_para(
        doc,
        "PASS — No mock or dummy dataset was used for Agents screens in this run.",
        bold=True,
    )
    for bullet in [
        "Frontend flag VITE_USE_MOCK_DATA=false.",
        "Overview explicitly shows “live API”.",
        "Lead names, phones, sources, webinars, knowledge doc IDs and chat text match live preprod API responses.",
        "Charts/KPIs are derived from live leads/webinars/overview payloads (not hardcoded demo metrics).",
    ]:
        doc.add_paragraph(bullet, style="List Bullet")

    add_heading(doc, "11. Recommendation", 1)
    add_para(
        doc,
        "Do not treat the PRD as done. Worker conversational intelligence and handoff orchestration remain P0 blockers.",
        bold=True,
    )
    add_para(
        doc,
        "Admin Agents FE can continue against preprod with the status/overview/preview mapping fixes from this QA. "
        "Next worker QA should use a controlled inbound phone script covering PRD §7 scenarios, then re-check lead "
        "qualification fields, Calendly share, handoff states, and verified booking evidence in this same admin UI.",
    )

    add_heading(doc, "12. Sign-off", 1)
    add_table(
        doc,
        ["Item", "Status"],
        [
            ["PRD P0 release blocker cleared?", "NO"],
            ["Admin FE live data integration usable for monitoring?", "YES"],
            ["Mock data present in Agents UI?", "NO"],
            ["Recommended next action", "Fix worker handoff/qualification; re-run PRD §6–§7 E2E"],
        ],
    )

    doc.save(OUT)
    print(f"Wrote {OUT}")


if __name__ == "__main__":
    main()
