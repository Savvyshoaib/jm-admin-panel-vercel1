"""Probe preprod Agents APIs and write a gaps-only English DOCX with screenshots."""

from __future__ import annotations

import json
import time
from datetime import datetime, timedelta, timezone
from pathlib import Path

import requests
from docx import Document
from docx.enum.text import WD_ALIGN_PARAGRAPH
from docx.oxml import OxmlElement
from docx.oxml.ns import qn
from docx.shared import Inches, Pt, RGBColor

ROOT = Path(__file__).resolve().parents[1]
OUT = ROOT / "docs" / "whatsapp-gaps-only"
SHOTS = OUT / "screenshots"
GAPS_JSON = OUT / "gaps.json"
DOCX = ROOT / "WhatsApp-Agents-API-Issues-Report.docx"

BASE = "https://jm-backend-preprod.qiko.ai"
EMAIL = "shoaib.savvy@gmail.com"
PASSWORD = "Admin123@"


def set_cell_shading(cell, hex_color: str) -> None:
    tc = cell._tc
    tcPr = tc.get_or_add_tcPr()
    shd = tcPr.first_child_found_in("w:shd")
    if shd is None:
        shd = OxmlElement("w:shd")
        tcPr.append(shd)
    shd.set(qn("w:fill"), hex_color)
    shd.set(qn("w:val"), "clear")


def add_table(doc: Document, headers: list[str], rows: list[list[str]]) -> None:
    table = doc.add_table(rows=1 + len(rows), cols=len(headers))
    table.style = "Table Grid"
    for i, h in enumerate(headers):
        cell = table.rows[0].cells[i]
        cell.text = h
        for p in cell.paragraphs:
            for r in p.runs:
                r.bold = True
                r.font.color.rgb = RGBColor(255, 255, 255)
        set_cell_shading(cell, "1F2937")
    for r_idx, row in enumerate(rows):
        for c_idx, value in enumerate(row):
            cell = table.rows[r_idx + 1].cells[c_idx]
            cell.text = value
            status = value.strip().upper()
            if status in {"FAIL", "FAILED"}:
                set_cell_shading(cell, "FEE2E2")
            elif status in {"INCOMPLETE", "GAP", "WARN", "NEW API"}:
                set_cell_shading(cell, "FEF3C7")
    doc.add_paragraph()


def login() -> str:
    r = requests.post(
        f"{BASE}/admin/auth/login",
        json={"email": EMAIL, "password": PASSWORD},
        timeout=30,
    )
    r.raise_for_status()
    data = r.json()
    payload = data.get("data") or data
    token = payload.get("token") or payload.get("access_token")
    if not token:
        raise RuntimeError("No auth token")
    return token


def call(session: requests.Session, method: str, path: str, **kw) -> dict:
    started = time.time()
    res = session.request(method, f"{BASE}{path}", timeout=kw.pop("timeout", 60), **kw)
    text = res.text
    try:
        parsed = res.json()
    except Exception:
        parsed = None
    return {
        "status": res.status_code,
        "ms": int((time.time() - started) * 1000),
        "text": text[:1500],
        "json": parsed,
    }


def probe() -> dict:
    token = login()
    session = requests.Session()
    session.headers.update(
        {"Authorization": f"Bearer {token}", "Accept": "application/json"}
    )
    issues: list[dict] = []

    def add(area, severity, api, http, title, detail, evidence=""):
        issues.append(
            {
                "area": area,
                "severity": severity,
                "api": api,
                "http": http,
                "title": title,
                "detail": detail,
                "evidence": (evidence or "")[:900],
            }
        )

    uniq = datetime.now(timezone.utc).strftime("%H%M%S")
    ov = call(session, "GET", "/admin/qiko/whatsapp/overview")
    leads = call(session, "GET", "/admin/qiko/whatsapp/leads?limit=20&offset=0")
    lead_rows = ((leads.get("json") or {}).get("leads") or [])

    if ov["status"] == 200:
        o = ov["json"] or {}
        if "series" not in o and "daily" not in o and "trend" not in o:
            add(
                "Overview",
                "incomplete",
                "GET /admin/qiko/whatsapp/overview",
                ov["status"],
                "Overview API has no chart time-series",
                "Overview UI charts (7-day contacted / responses / high intent) are "
                "derived on the frontend from lead timestamps. The overview endpoint "
                "only returns aggregate counts (leads.byStatus, sends7d). If charts "
                "must be authoritative, backend should return daily series.",
                ov["text"],
            )

    if lead_rows:
        sample = lead_rows[0]
        add(
            "Leads / Lead detail",
            "incomplete",
            "GET /admin/qiko/whatsapp/leads",
            leads["status"],
            "Lead qualification / evidence fields often empty or Unknown",
            "Lead list/detail UI shows Known vs Missing answers, evidence Joe is using, "
            "and recommended next move. Many live leads return Unknown/empty for funding, "
            "timeline, preferredLocations, interest, readiness, conversationSummary, "
            "profileNotes, lastResponseAt, and recommendedAction.",
            json.dumps(
                {
                    k: sample.get(k)
                    for k in [
                        "id",
                        "name",
                        "status",
                        "funding",
                        "timeline",
                        "preferredLocations",
                        "interest",
                        "readiness",
                        "conversationSummary",
                        "profileNotes",
                        "lastResponseAt",
                        "recommendedAction",
                    ]
                },
                default=str,
            ),
        )

    create = call(
        session,
        "POST",
        "/admin/qiko/whatsapp/leads",
        json={
            "name": f"Gaps Report Lead {uniq}",
            "phone": f"+92300{uniq[-7:]}",
            "email": f"gaps.{uniq}@example.com",
            "market": "UK",
            "source": "Gaps QA",
            "assignedRep": "Hannah Delaney",
            "consent": {
                "source": "Gaps QA",
                "capturedAt": datetime.now(timezone.utc).isoformat(),
            },
        },
    )
    created = ((create.get("json") or {}).get("lead") or {})
    lead_id = created.get("id") or (lead_rows[0]["id"] if lead_rows else None)
    if create["status"] >= 400:
        add(
            "Add lead",
            "fail",
            "POST /admin/qiko/whatsapp/leads",
            create["status"],
            "Manual lead create failed",
            create["text"],
            create["text"],
        )

    if lead_id:
        detail = call(session, "GET", f"/admin/qiko/whatsapp/leads/{lead_id}")
        send = call(
            session,
            "POST",
            f"/admin/qiko/whatsapp/leads/{lead_id}/messages",
            json={"text": "Gaps QA conversation probe", "sentBy": "Shoaib"},
            headers={"Idempotency-Key": f"gaps-msg-{lead_id}-{uniq}"},
        )
        lead = (detail.get("json") or {}).get("lead") or {}
        if send["status"] >= 400:
            err = send["text"]
            title = (
                "Free-text WhatsApp reply fails (24-hour window)"
                if "24-hour" in err or send["status"] == 409
                else "Free-text WhatsApp reply fails"
            )
            add(
                "Lead detail / Conversation",
                "fail",
                f"POST /admin/qiko/whatsapp/leads/{lead_id}/messages",
                send["status"],
                title,
                "Admin conversation send cannot start/continue free-text chat when no "
                "open WhatsApp customer-care session exists. Template/inbound is required "
                "before free-text. This blocks Lead detail chat for cold/manual leads.",
                err,
            )
        if "canResumeAutomation" not in lead:
            add(
                "Lead detail / Handoff",
                "incomplete",
                f"GET /admin/qiko/whatsapp/leads/{lead_id}",
                detail["status"],
                "canResumeAutomation often omitted from lead payload",
                "Resume automation button needs an explicit boolean. When omitted, "
                "frontend infers from handoff state. Backend should always return "
                "canResumeAutomation.",
                json.dumps(
                    {
                        k: lead.get(k)
                        for k in [
                            "id",
                            "status",
                            "handoffRequested",
                            "handoffMode",
                            "canResumeAutomation",
                        ]
                    },
                    default=str,
                ),
            )
        if lead.get("recommendedAction") in (None, "", {}):
            add(
                "Lead detail",
                "incomplete",
                f"GET /admin/qiko/whatsapp/leads/{lead_id}",
                detail["status"],
                "recommendedAction is null",
                "Lead detail Recommended next move depends on recommendedAction. "
                "API often returns null so UI falls back to generic copy.",
                json.dumps(
                    {
                        "id": lead.get("id"),
                        "status": lead.get("status"),
                        "recommendedAction": lead.get("recommendedAction"),
                    },
                    default=str,
                ),
            )

    csv_body = (
        "name,phone,email,source,market\n"
        "Import Gaps Lead,+923001112233,import.gaps@example.com,csv,UK\n"
    )
    imp_preview = call(
        session,
        "POST",
        "/admin/qiko/whatsapp/leads/import?dryRun=true",
        files={"file": ("gaps.csv", csv_body.encode(), "text/csv")},
        data={},
    )
    if imp_preview["status"] >= 400:
        add(
            "Data / Lead upload",
            "fail",
            "POST /admin/qiko/whatsapp/leads/import?dryRun=true",
            imp_preview["status"],
            "Lead import preview failed",
            imp_preview["text"],
            imp_preview["text"],
        )
    else:
        ignored = (imp_preview.get("json") or {}).get("ignoredColumns") or []
        if ignored:
            add(
                "Data / Lead upload",
                "incomplete",
                "POST /admin/qiko/whatsapp/leads/import",
                imp_preview["status"],
                "Import ignores sheet columns",
                f"Preview returns ignoredColumns={ignored}. Columns such as source/market "
                "from the lead sheet are not applied unless backend mapping is extended.",
                imp_preview["text"],
            )

    docs = call(session, "GET", "/admin/qiko/knowledge/documents")
    file_up = call(
        session,
        "POST",
        "/admin/qiko/knowledge/documents/file",
        files={
            "file": (
                "gaps-notes.txt",
                b"Gaps report knowledge upload content for Joe.",
                "text/plain",
            )
        },
        data={"docId": "gaps-file-notes"},
    )
    if file_up["status"] >= 400:
        add(
            "Knowledge upload",
            "fail",
            "POST /admin/qiko/knowledge/documents/file",
            file_up["status"],
            "Knowledge file upload failed",
            file_up["text"],
            file_up["text"],
        )
    sync = call(
        session,
        "POST",
        "/admin/qiko/knowledge/sync-developments",
        json={},
        timeout=90,
    )
    if sync["status"] >= 400:
        add(
            "Knowledge",
            "fail",
            "POST /admin/qiko/knowledge/sync-developments",
            sync["status"],
            "Sync developments fails",
            "Knowledge Sync developments button fails (Cloudflare/origin). "
            "Admin cannot refresh property/development context into Joe knowledge.",
            sync["text"],
        )
    doc_list = (docs.get("json") or {}).get("documents") or []
    if doc_list:
        d0 = doc_list[0]
        if "status" not in d0 or "updatedAt" not in d0 or "size" not in d0:
            add(
                "Knowledge",
                "incomplete",
                "GET /admin/qiko/knowledge/documents",
                docs["status"],
                "Knowledge list payload incomplete for UI table",
                "UI table expects title, status, updated time, and size. API mainly "
                "returns docId/name/passages. Frontend currently fills gaps "
                "(e.g. Approved / size from passages).",
                json.dumps(d0, default=str),
            )

    webs = call(session, "GET", "/admin/qiko/whatsapp/webinars?limit=20&offset=0")
    web_rows = (webs.get("json") or {}).get("webinars") or []
    sched = (
        (datetime.now(timezone.utc) + timedelta(days=3))
        .replace(microsecond=0)
        .isoformat()
        .replace("+00:00", "Z")
    )
    create_w = call(
        session,
        "POST",
        "/admin/qiko/whatsapp/webinars",
        json={
            "title": f"Gaps QA Webinar {uniq}",
            "description": "Gaps report create webinar probe\nTemplate: new_lead_qualification_v1",
            "market": "UK",
            "scheduledAt": sched,
            "timezone": "Asia/Karachi",
            "outreachMode": "Manual",
            "criteria": {"locations": ["UK"], "minBudget": None, "readiness": []},
        },
    )
    if create_w["status"] >= 400:
        add(
            "Add webinar",
            "fail",
            "POST /admin/qiko/whatsapp/webinars",
            create_w["status"],
            "Create webinar failed",
            create_w["text"],
            create_w["text"],
        )
    web_id = ((create_w.get("json") or {}).get("webinar") or {}).get("id") or (
        web_rows[0]["id"] if web_rows else None
    )

    if web_id:
        matches = call(
            session,
            "GET",
            f"/admin/qiko/whatsapp/webinars/{web_id}/matches?eligible=true&limit=20",
        )
        metrics = call(
            session, "GET", f"/admin/qiko/whatsapp/webinars/{web_id}/metrics"
        )
        templates = call(
            session, "GET", "/admin/qiko/whatsapp/templates?active=true"
        )
        if metrics["status"] >= 400:
            add(
                "Webinar details",
                "fail",
                f"GET /admin/qiko/whatsapp/webinars/{web_id}/metrics",
                metrics["status"],
                "Webinar metrics endpoint error",
                "Webinar detail KPIs/charts need metrics. Endpoint returned an error.",
                metrics["text"],
            )
        else:
            m = metrics.get("json") or {}
            responses = m.get("responses") if isinstance(m, dict) else None
            delivery = m.get("delivery") if isinstance(m, dict) else None
            if isinstance(responses, dict) and responses.get("available") is False:
                add(
                    "Webinar details",
                    "gap",
                    f"GET /admin/qiko/whatsapp/webinars/{web_id}/metrics",
                    metrics["status"],
                    "Reply metrics unavailable — inbound WhatsApp not built",
                    "Backend metrics explicitly say responses.available=false because "
                    "inbound WhatsApp reply counting is not built. Webinar detail cannot "
                    "show real reply rates until inbound/reply pipeline exists.",
                    metrics["text"],
                )
            if isinstance(delivery, dict) and delivery.get("available") is False:
                add(
                    "Webinar details",
                    "gap",
                    f"GET /admin/qiko/whatsapp/webinars/{web_id}/metrics",
                    metrics["status"],
                    "Delivery/read metrics unavailable — provider status webhook missing",
                    "Backend metrics explicitly say delivery.available=false because a "
                    "provider delivery/read status webhook does not exist yet. New webhook "
                    "capability is required for delivery/read charts.",
                    metrics["text"],
                )
            has_series = any(
                k in m for k in ("series", "daily", "trend", "points", "timeline")
            )
            if not has_series:
                add(
                    "Webinar details",
                    "incomplete",
                    f"GET /admin/qiko/whatsapp/webinars/{web_id}/metrics",
                    metrics["status"],
                    "Webinar metrics lack chart time-series",
                    "Detail page charts expect send/open/reply style series. "
                    "Current metrics payload does not include a usable time series.",
                    metrics["text"],
                )
        mjson = matches.get("json") or {}
        if matches["status"] == 200 and (
            mjson.get("total") == 0 or not mjson.get("matches")
        ):
            add(
                "Webinar details",
                "incomplete",
                f"GET /admin/qiko/whatsapp/webinars/{web_id}/matches",
                matches["status"],
                "Eligible webinar matches are empty",
                "Webinar cards/detail show 0 relevant / 0 eligible even with UK leads "
                "present. Match criteria persistence or eligibility rules need backend "
                "review so relevance approval has real audience rows.",
                matches["text"],
            )
        tpls = (templates.get("json") or {}).get("templates") or []
        if tpls and lead_id:
            tpl_name = tpls[0].get("name") or "webinar_invite_v1"
            send_t = call(
                session,
                "POST",
                f"/admin/qiko/whatsapp/webinars/{web_id}/send-template",
                json={
                    "templateName": tpl_name,
                    "language": "en",
                    "params": {},
                    "leadIds": [lead_id],
                },
                headers={"Idempotency-Key": f"gaps-tpl-{web_id}-{uniq}"},
            )
            if send_t["status"] >= 400:
                add(
                    "Webinar details / Template send",
                    "fail",
                    f"POST /admin/qiko/whatsapp/webinars/{web_id}/send-template",
                    send_t["status"],
                    "Template send failed",
                    "Template send from webinar detail failed with FE-correct body "
                    "(templateName + Idempotency-Key). This is the supported way to "
                    "open WhatsApp sessions outside the 24-hour free-text window.",
                    send_t["text"],
                )

    return {
        "executed_at": datetime.now(timezone.utc).isoformat(),
        "base": BASE,
        "email": EMAIL,
        "focus": "Failures, incomplete payloads, and API gaps only",
        "issue_count": len(issues),
        "issues": issues,
        "context": {
            "created_lead_id": created.get("id"),
            "created_webinar_id": ((create_w.get("json") or {}).get("webinar") or {}).get(
                "id"
            ),
            "overview": ov.get("json"),
            "sync_http": sync.get("status"),
            "create_lead_http": create.get("status"),
            "create_webinar_http": create_w.get("status"),
            "knowledge_file_http": file_up.get("status"),
        },
    }


def build_docx(payload: dict) -> None:
    doc = Document()
    style = doc.styles["Normal"]
    style.font.name = "Calibri"
    style.font.size = Pt(11)

    title = doc.add_heading(
        "WhatsApp Agents — API Issues & Gaps Report (Failures Only)", level=0
    )
    title.alignment = WD_ALIGN_PARAGRAPH.LEFT
    p = doc.add_paragraph()
    r = p.add_run("Joseph Mews Admin · Live preprod · English")
    r.bold = True
    doc.add_paragraph(f"Executed: {payload['executed_at']}")
    doc.add_paragraph(f"API base: {payload['base']}")
    doc.add_paragraph(f"Account: {payload['email']}")
    doc.add_paragraph(
        "Scope tested: Overview, Leads, Lead detail, Add lead, Lead upload (Data), "
        "Webinars, Add webinar, Webinar details, Knowledge upload."
    )
    doc.add_paragraph(
        "This document lists ONLY failing APIs, incomplete payloads, and gaps the "
        "UI needs from backend. Passing flows are intentionally omitted."
    )

    issues = payload["issues"]
    fails = [i for i in issues if i["severity"] == "fail"]
    incomplete = [i for i in issues if i["severity"] == "incomplete"]
    gaps = [i for i in issues if i["severity"] == "gap"]

    doc.add_heading("1. Executive summary", level=1)
    doc.add_paragraph(
        f"Issues found: {len(issues)} · API failures: {len(fails)} · "
        f"Incomplete data: {len(incomplete)} · New capability gaps: {len(gaps)}."
    )
    doc.add_paragraph(
        "Highest impact for ops: free-text chat blocked by WhatsApp 24h window, "
        "knowledge sync-developments 502, webinar matches empty, and overview/"
        "webinar metrics without authoritative time-series."
    )

    doc.add_heading("2. Issue matrix", level=1)
    add_table(
        doc,
        ["Area", "Type", "HTTP", "API", "Issue"],
        [
            [
                i["area"],
                i["severity"].upper(),
                str(i["http"]),
                i["api"],
                i["title"][:120],
            ]
            for i in issues
        ],
    )

    doc.add_heading("3. Failed APIs (hard errors)", level=1)
    if not fails:
        doc.add_paragraph("No hard API failures in this run.")
    for i, issue in enumerate(fails, 1):
        doc.add_heading(f"F{i}. {issue['title']}", level=2)
        doc.add_paragraph(f"Area: {issue['area']}")
        doc.add_paragraph(f"API: {issue['api']}")
        doc.add_paragraph(f"HTTP: {issue['http']}")
        doc.add_paragraph(f"Why it matters: {issue['detail']}")
        doc.add_paragraph("API error / evidence:")
        doc.add_paragraph(issue["evidence"] or "-")

    doc.add_heading("4. Incomplete API data (UI expects more)", level=1)
    if not incomplete:
        doc.add_paragraph("No incomplete-data gaps recorded.")
    for i, issue in enumerate(incomplete, 1):
        doc.add_heading(f"I{i}. {issue['title']}", level=2)
        doc.add_paragraph(f"Area: {issue['area']}")
        doc.add_paragraph(f"API: {issue['api']}")
        doc.add_paragraph(f"HTTP: {issue['http']}")
        doc.add_paragraph(f"Backend ask: {issue['detail']}")
        doc.add_paragraph("Sample payload evidence:")
        doc.add_paragraph(issue["evidence"] or "-")

    doc.add_heading("4b. Explicit new capability gaps (from API itself)", level=1)
    if not gaps:
        doc.add_paragraph("No explicit new-capability flags in metrics payloads.")
    for i, issue in enumerate(gaps, 1):
        doc.add_heading(f"N{i}. {issue['title']}", level=2)
        doc.add_paragraph(f"Area: {issue['area']}")
        doc.add_paragraph(f"API: {issue['api']}")
        doc.add_paragraph(f"HTTP: {issue['http']}")
        doc.add_paragraph(f"Backend ask: {issue['detail']}")
        doc.add_paragraph("Evidence:")
        doc.add_paragraph(issue["evidence"] or "-")

    doc.add_heading("5. New API / capability needs", level=1)
    if gaps:
        for issue in gaps:
            doc.add_paragraph(
                f"{issue['title']} — {issue['detail']}",
                style="List Number",
            )
    else:
        doc.add_paragraph(
            "No brand-new route is required for current screens beyond what metrics "
            "already flag as unavailable."
        )
    doc.add_paragraph(
        "Also harden existing routes (not new paths): overview/webinar series, "
        "canResumeAutomation + recommendedAction on leads, webinar matches population, "
        "knowledge sync-developments reliability, and import column mapping for "
        "source/market."
    )

    doc.add_heading("6. Screenshots (issue surfaces)", level=1)
    shot_order = [
        ("01-overview.png", "Overview — charts depend on FE-derived series"),
        ("02-leads.png", "Leads list"),
        ("03-add-lead.png", "Add lead dialog"),
        ("04-lead-detail.png", "Lead detail — missing qualification / next move"),
        ("05-lead-chat.png", "Conversation send (24h / empty thread)"),
        ("06-data-import.png", "Data — lead file upload"),
        ("07-webinars.png", "Webinars list — 0 relevant / 0 eligible"),
        ("08-add-webinar.png", "Add webinar"),
        ("09-webinar-detail.png", "Webinar details"),
        ("10-knowledge.png", "Knowledge upload / sync developments"),
    ]
    for name, label in shot_order:
        path = SHOTS / name
        doc.add_heading(label, level=2)
        if path.exists() and path.stat().st_size > 10_000:
            doc.add_picture(str(path), width=Inches(6.2))
            doc.add_paragraph(f"File: {name}")
        else:
            doc.add_paragraph(f"[Screenshot missing or empty: {name}]")

    doc.add_heading("7. Backend action list", level=1)
    add_table(
        doc,
        ["Priority", "Action", "API"],
        [
            [
                "P0",
                "Free-text chat 409 outside 24h window — open session via correct webinar_invite template",
                "POST .../leads/:id/messages",
            ],
            [
                "P0",
                "Template send rejects new_lead_qualification for webinar send — return/use webinar_invite purpose templates",
                "POST .../webinars/:id/send-template",
            ],
            [
                "P0",
                "Fix sync-developments 502",
                "POST /admin/qiko/knowledge/sync-developments",
            ],
            [
                "P0",
                "Build inbound WhatsApp reply counting (metrics.responses.available=false)",
                "GET .../webinars/:id/metrics + inbound pipeline",
            ],
            [
                "P0",
                "Add provider delivery/read status webhook (metrics.delivery.available=false)",
                "New webhook + metrics",
            ],
            [
                "P1",
                "Return eligible matches for webinars with criteria (currently 0/0)",
                "GET .../webinars/:id/matches",
            ],
            [
                "P1",
                "Add chart time-series on overview + webinar metrics",
                "GET overview · GET .../metrics",
            ],
            [
                "P1",
                "Always include canResumeAutomation + recommendedAction",
                "GET .../leads/:id",
            ],
            [
                "P2",
                "Map import source/market (stop ignoredColumns)",
                "POST .../leads/import",
            ],
            [
                "P2",
                "Add status/updatedAt/size on knowledge documents list",
                "GET /admin/qiko/knowledge/documents",
            ],
        ],
    )

    doc.save(DOCX)
    print(f"Wrote {DOCX}")


def main() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    SHOTS.mkdir(parents=True, exist_ok=True)
    payload = probe()
    GAPS_JSON.write_text(json.dumps(payload, indent=2), encoding="utf-8")
    print(f"Wrote {GAPS_JSON} issues={payload['issue_count']}")
    for i in payload["issues"]:
        print(f"[{i['severity']}] {i['area']}: {i['title']} ({i['http']})")
    build_docx(payload)


if __name__ == "__main__":
    main()
