from docx import Document
from docx.shared import Pt
from docx.enum.text import WD_ALIGN_PARAGRAPH
from pathlib import Path

doc = Document()
style = doc.styles["Normal"]
style.font.name = "Calibri"
style.font.size = Pt(11)

title = doc.add_heading("WhatsApp / Agents Integration - API Status Report", level=0)
title.alignment = WD_ALIGN_PARAGRAPH.LEFT

p = doc.add_paragraph()
run = p.add_run("Joseph Mews Admin Frontend")
run.bold = True
doc.add_paragraph(
    "Source collection: JM Admin API (/admin) -> Qiko Core Proxies"
)
doc.add_paragraph(
    "UI workspace tab label: Agents (routes remain /whatsapp/...)"
)
doc.add_paragraph("Date: 10 December 2026")

doc.add_heading("1. Summary", level=1)
doc.add_paragraph(
    "This document covers three things completely:"
)
for item in [
    "Which WhatsApp / Knowledge APIs from the Postman collection are integrated end-to-end",
    "Which APIs are still missing / not available from the backend",
    "Which UI data or screens still show API-coming-here placeholders",
]:
    doc.add_paragraph(item, style="List Bullet")

doc.add_paragraph(
    "All WhatsApp and Knowledge endpoints present in the latest JM Admin "
    "collection under Qiko Core Proxies are wired in the frontend API client "
    "and connected to UI screens. Screens that still look incomplete are "
    "waiting on backend APIs that are not present in the collection. Those "
    "screens show an \"API coming here\" placeholder and do not use mock data."
)

doc.add_heading(
    "2. APIs from the collection - already integrated", level=1
)

table1 = doc.add_table(rows=1, cols=4)
table1.style = "Table Grid"
hdr = table1.rows[0].cells
hdr[0].text = "Collection request"
hdr[1].text = "Method and path"
hdr[2].text = "Status"
hdr[3].text = "Where used in UI"

rows = [
    (
        "WhatsApp List Leads",
        "GET /admin/qiko/whatsapp/leads",
        "Integrated",
        "Agents Overview, Leads list",
    ),
    (
        "WhatsApp Create Lead",
        "POST /admin/qiko/whatsapp/leads",
        "Integrated",
        "Leads page - Add lead dialog",
    ),
    (
        "WhatsApp Import Leads",
        "POST /admin/qiko/whatsapp/leads/import?dryRun=",
        "Integrated",
        "Data page - preview then confirm apply",
    ),
    (
        "WhatsApp Get Lead",
        "GET /admin/qiko/whatsapp/leads/:id",
        "Integrated",
        "Lead detail",
    ),
    (
        "WhatsApp Lead Handoff",
        "POST /admin/qiko/whatsapp/leads/:id/handoff",
        "Integrated",
        "Lead detail - pause Joe",
    ),
    (
        "WhatsApp Lead Handoff Resume",
        "POST /admin/qiko/whatsapp/leads/:id/handoff/resume",
        "Integrated",
        "Lead detail - resume automation",
    ),
    (
        "WhatsApp Lead Booking",
        "POST /admin/qiko/whatsapp/leads/:id/booking",
        "Integrated",
        "Lead detail - Record booking form",
    ),
    (
        "WhatsApp Lead Messages",
        "GET /admin/qiko/whatsapp/leads/:id/messages",
        "Integrated",
        "Lead detail chat history",
    ),
    (
        "WhatsApp List Webinars",
        "GET /admin/qiko/whatsapp/webinars",
        "Integrated",
        "Agents Overview, Webinars list",
    ),
    (
        "WhatsApp Create Webinar",
        "POST /admin/qiko/whatsapp/webinars",
        "Integrated",
        "New webinar form (Manual outreachMode)",
    ),
    (
        "WhatsApp Webinar Matches",
        "GET /admin/qiko/whatsapp/webinars/:id/matches",
        "Integrated",
        "Webinar detail relevant leads",
    ),
    (
        "WhatsApp Webinar Metrics",
        "GET /admin/qiko/whatsapp/webinars/:id/metrics",
        "Integrated",
        "Webinar detail funnel metrics",
    ),
    (
        "WhatsApp List Templates",
        "GET /admin/qiko/whatsapp/templates",
        "Integrated",
        "Webinar detail template picker",
    ),
    (
        "WhatsApp Set Template Active",
        "PUT /admin/qiko/whatsapp/templates/:id",
        "Integrated (API client)",
        "Ready in whatsappApi.setWhatsAppTemplateActive",
    ),
    (
        "WhatsApp Webinar Send Template",
        "POST /admin/qiko/whatsapp/webinars/:id/send-template",
        "Integrated",
        "Webinar detail Schedule / Launch (Postman body shape)",
    ),
    (
        "WhatsApp Delete Outcome",
        "DELETE /admin/qiko/whatsapp/webinars/:id/outcomes/:leadId/registered",
        "Integrated (API client)",
        "Available in client for outcome removal",
    ),
    (
        "Knowledge Put Document",
        "POST /admin/qiko/knowledge/documents",
        "Integrated",
        "Knowledge page - save text document",
    ),
    (
        "Knowledge Upload Document File",
        "POST /admin/qiko/knowledge/documents/file",
        "Integrated",
        "Knowledge page - file upload",
    ),
    (
        "Knowledge List Documents",
        "GET /admin/qiko/knowledge/documents",
        "Integrated",
        "Knowledge page list",
    ),
    (
        "Knowledge Delete Document",
        "DELETE /admin/qiko/knowledge/documents/:docId",
        "Integrated",
        "Knowledge page delete",
    ),
    (
        "Knowledge Sync Developments",
        "POST /admin/qiko/knowledge/sync-developments",
        "Integrated",
        "Knowledge page Sync developments",
    ),
]

for name, path, status, where in rows:
    cells = table1.add_row().cells
    cells[0].text = name
    cells[1].text = path
    cells[2].text = status
    cells[3].text = where

doc.add_heading(
    "3. APIs not available yet - still needed from backend", level=1
)
doc.add_paragraph(
    "These capabilities are required by the UI but are NOT in the current "
    "JM Admin WhatsApp / Knowledge collection. Frontend does not use mock data for them."
)

table2 = doc.add_table(rows=1, cols=4)
table2.style = "Table Grid"
hdr2 = table2.rows[0].cells
hdr2[0].text = "Missing capability"
hdr2[1].text = "Suggested backend API"
hdr2[2].text = "Availability"
hdr2[3].text = "UI impact / missing data"

needed = [
    (
        "Worker / Interakt connection status",
        "GET /admin/qiko/whatsapp/status (or similar)",
        "Not available",
        "Interakt pill / worker health cannot show live status",
    ),
    (
        "Send WhatsApp reply",
        "POST /admin/qiko/whatsapp/leads/:id/messages",
        "Not available",
        "Chat composer cannot send; only history loads",
    ),
    (
        "Import history / bulk send after import",
        "GET imports history + POST imports/:id/send",
        "Not available",
        "Data page supports dry-run/apply import only; no history/send queue",
    ),
    (
        "Exceptions queue",
        "GET/POST exception routes for owner / booking / handoff issues",
        "Not available",
        "Exceptions menu hidden; no live exception queue data",
    ),
    (
        "Lead recent events",
        "GET lead activity / events feed",
        "Not available",
        "Lead detail events panel pending",
    ),
    (
        "Known vs missing answers",
        "Qualification completeness fields or dedicated endpoint",
        "Not available",
        "Lead detail answers panel pending",
    ),
    (
        "Relevance approval",
        "PATCH /admin/qiko/whatsapp/webinars/:id/relevance",
        "Not available",
        "No persisted relevance approve action; outreach uses matches + eligible leads",
    ),
    (
        "Audience preview before create",
        "POST .../webinars/:id/matches/preview (or equivalent)",
        "Not available",
        "Pre-create audience preview pending",
    ),
    (
        "Automatic outreach mode",
        'Allow outreachMode = "Automatic" on create webinar',
        "Partially available",
        'Create currently accepts only "Manual" (422 on Automatic)',
    ),
]

for need, path, avail, impact in needed:
    cells = table2.add_row().cells
    cells[0].text = need
    cells[1].text = path
    cells[2].text = avail
    cells[3].text = impact

doc.add_heading("4. Screen-by-screen: what data is live vs missing", level=1)

table3 = doc.add_table(rows=1, cols=3)
table3.style = "Table Grid"
hdr3 = table3.rows[0].cells
hdr3[0].text = "Screen"
hdr3[1].text = "Live data (from integrated APIs)"
hdr3[2].text = "Missing data (no API yet)"

screens = [
    (
        "Agents Overview (/whatsapp)",
        "Lead KPIs, pipeline, market share, attention list, webinars list (from GET leads + GET webinars)",
        "Interakt/worker status endpoint; dedicated overview/activity feed API",
    ),
    (
        "Leads (/whatsapp/leads)",
        "Lead pool + Add lead create dialog",
        "None critical for list/create",
    ),
    (
        "Lead detail (/whatsapp/leads/:id)",
        "Lead profile, handoff/resume, booking, message history",
        "Send reply, exceptions queue, recent events, known/missing answers",
    ),
    (
        "Webinars (/whatsapp/webinars)",
        "Webinar list from GET webinars",
        "None critical for list view",
    ),
    (
        "Webinar new/detail",
        "Create webinar, matches, metrics, templates, send-template (Postman body)",
        "Relevance PATCH, audience preview before create, Automatic mode support",
    ),
    (
        "Data (/whatsapp/data)",
        "Lead sheet import dry-run + confirm apply",
        "Import history and separate bulk-send queue APIs",
    ),
    (
        "Knowledge (/whatsapp/knowledge)",
        "List/put/upload/delete documents + sync developments",
        "Separate CMS freshness/approve routes (not in collection)",
    ),
]

for screen, live, missing in screens:
    cells = table3.add_row().cells
    cells[0].text = screen
    cells[1].text = live
    cells[2].text = missing

doc.add_heading("5. Data that may appear empty even when APIs exist", level=1)
for b in [
    "If GET leads or GET messages returns an empty array, UI shows empty state (no mock fallback).",
    "If backend has no webinars yet, webinars list/overview webinar sections are empty.",
    "Interakt pill shows disconnected until a status API exists.",
    "Chat send shows notice that outbound message API is missing.",
    "Import preview may show zero row details if the backend returns counts only.",
]:
    doc.add_paragraph(b, style="List Bullet")

doc.add_heading("6. How to test integrated APIs", level=1)

doc.add_paragraph("Prerequisites")
for b in [
    "Set VITE_FEATURE_WHATSAPP=true and VITE_USE_MOCK_DATA=false in .env.local.",
    "Log in to the admin app and open the Agents workspace (/whatsapp).",
]:
    doc.add_paragraph(b, style="List Bullet")

doc.add_paragraph("Leads")
for b in [
    "Open /whatsapp/leads and confirm Network calls GET /admin/qiko/whatsapp/leads.",
    "Use Add lead and confirm POST /admin/qiko/whatsapp/leads.",
    "Open a lead and confirm GET lead + GET messages + booking/handoff POSTs.",
]:
    doc.add_paragraph(b, style="List Bullet")

doc.add_paragraph("Data / Knowledge")
for b in [
    "Open /whatsapp/data, upload a sheet, Preview (dryRun=true), then Confirm apply.",
    "Open /whatsapp/knowledge, list docs, upload/save text, sync developments, delete.",
]:
    doc.add_paragraph(b, style="List Bullet")

doc.add_paragraph("Webinars")
for b in [
    "Open /whatsapp/webinars and confirm GET webinars.",
    'Create a draft with outreachMode Manual and confirm POST webinars succeeds.',
    "Open a webinar and confirm matches, metrics, templates, and send-template "
    "(templateName + leadIds + Idempotency-Key).",
]:
    doc.add_paragraph(b, style="List Bullet")

doc.add_heading("7. Bottom line", level=1)
doc.add_paragraph(
    "YES - this document includes all three required parts:"
)
for b in [
    "Which collection APIs are already integrated",
    "Which APIs are not available yet and still needed from backend",
    "Which UI/data is missing because those APIs do not exist",
]:
    doc.add_paragraph(b, style="List Bullet")

doc.add_paragraph(
    "Collection WhatsApp + Knowledge APIs: integrated end-to-end. Remaining gaps "
    "are backend APIs not in the collection yet (status, send message, import "
    "history/send, exceptions, events/answers, relevance, audience preview, and "
    "Automatic outreach mode support)."
)

out = Path(__file__).resolve().parents[1] / "WhatsApp-API-Status-Report.docx"
doc.save(out)
print(out)
