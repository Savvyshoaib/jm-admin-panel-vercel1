#!/usr/bin/env python3
"""
Client-friendly Property_Upload_Template.xlsx generator.

Run:
  python docs/build_property_upload_template.py

Output:
  docs/Property_Upload_Template.xlsx
"""

from __future__ import annotations

from pathlib import Path

from openpyxl import Workbook
from openpyxl.comments import Comment
from openpyxl.styles import Alignment, Border, Font, PatternFill, Side
from openpyxl.utils import get_column_letter
from openpyxl.worksheet.datavalidation import DataValidation

OUT = Path(__file__).resolve().parent / "Property_Upload_Template.xlsx"

PROPERTY_STATUSES = [
    "draft",
    "coming_soon",
    "available",
    "reserved",
    "sold",
    "completed",
    "archived",
    "tenanted",
    "in_build",
    "vacant",
]
DEVELOPMENT_STATUSES = [
    "draft",
    "coming_soon",
    "available",
    "sold_out",
    "completed",
    "archived",
]
YES_NO = ["Yes", "No"]
RENTAL_MODES = ["expected", "current"]
MORTGAGE_TYPES = ["repayment", "interest_only"]
# Plain-language plan choices for the client
PLAN_CHOICES = [
    "Mortgage only",
    "Staged payments only",
    "Mortgage and staged payments",
]

HEADER_FILL = PatternFill("solid", fgColor="1D1D1F")
HEADER_FONT = Font(color="FFFFFF", bold=True, size=11)
MUST_FILL = PatternFill("solid", fgColor="FCE8A8")
NICE_TO_HAVE = PatternFill("solid", fgColor="F5F5F5")
IF_NEEDED = PatternFill("solid", fgColor="E8F0FE")
SAMPLE_FILL = PatternFill("solid", fgColor="E8F5E9")
GOLD = PatternFill("solid", fgColor="FCC11D")
THIN = Border(
    left=Side(style="thin", color="CCCCCC"),
    right=Side(style="thin", color="CCCCCC"),
    top=Side(style="thin", color="CCCCCC"),
    bottom=Side(style="thin", color="CCCCCC"),
)
WRAP = Alignment(wrap_text=True, vertical="top")


def style_header_row(ws, row: int, cols: int) -> None:
    for c in range(1, cols + 1):
        cell = ws.cell(row=row, column=c)
        cell.fill = HEADER_FILL
        cell.font = HEADER_FONT
        cell.alignment = Alignment(wrap_text=True, vertical="center")
        cell.border = THIN


def add_dropdown(ws, col: str, formula: str, end_row: int = 50) -> None:
    dv = DataValidation(
        type="list",
        formula1=formula,
        allow_blank=True,
        showDropDown=False,
        showErrorMessage=True,
        errorTitle="Pick from the list",
        error="Please choose one of the options in the dropdown.",
    )
    ws.add_data_validation(dv)
    dv.add(f"{col}3:{col}{end_row}")


def fill_flag(cell, flag: str) -> None:
    cell.alignment = WRAP
    cell.border = THIN
    cell.font = Font(size=9, italic=True)
    if flag == "Yes — always":
        cell.fill = MUST_FILL
    elif flag.startswith("Only if"):
        cell.fill = IF_NEEDED
    else:
        cell.fill = NICE_TO_HAVE


# Columns: header, must fill?, tip for client, sample
PROPERTY_COLS: list[tuple[str, str, str, str]] = [
    (
        "Property name",
        "Yes — always",
        "What buyers / investors will see as the property name.",
        "Harbour View 1B",
    ),
    (
        "Reference code",
        "No — optional",
        "Your internal code. If you leave this blank, we can use the property name.",
        "HV-1B-01",
    ),
    (
        "Linked development",
        "No — optional",
        "Name of the wider scheme (if any). Leave blank if this is a standalone property.",
        "Quay Point",
    ),
    (
        "Status",
        "Yes — always",
        "Pick from the list. Use “draft” if you’re not ready to publish yet.",
        "draft",
    ),
    (
        "Completion date",
        "No — optional",
        "Expected completion date as YYYY-MM-DD (e.g. 2027-06-30).",
        "2027-06-30",
    ),
    (
        "City",
        "Yes — always",
        "e.g. Manchester, London.",
        "Manchester",
    ),
    (
        "Address",
        "Yes — always",
        "Street / building address.",
        "12 Quay Street",
    ),
    (
        "Postcode",
        "No — optional",
        "",
        "M3 3AE",
    ),
    (
        "Region",
        "No — optional",
        "e.g. North West, London.",
        "North West",
    ),
    (
        "Highlights",
        "No — optional",
        "Short selling points, separated by commas.",
        "River views, Concierge",
    ),
    (
        "Amenities",
        "No — optional",
        "Facilities, separated by commas.",
        "Gym, Parking",
    ),
    (
        "About the location",
        "No — optional",
        "A short paragraph about the area / neighbourhood.",
        "5 min walk to Deansgate.",
    ),
    (
        "Show on Explore?",
        "No — optional",
        "Yes = visible to investors in Explore. No = hidden for now.",
        "No",
    ),
    # Unit
    (
        "Unit type",
        "Yes — always",
        "e.g. 1-bed, 2-bed, Studio, Penthouse.",
        "1-bed",
    ),
    ("Bedrooms", "Yes — always", "Number of bedrooms (0–20).", "1"),
    ("Bathrooms", "Yes — always", "Number of bathrooms (0–20).", "1"),
    ("Size (sqft)", "No — optional", "Internal size in square feet.", "525"),
    ("Floor", "Yes — always", "e.g. Ground, 1, 8.", "8"),
    (
        "How many of this unit?",
        "Yes — always",
        "How many identical units of this type you are listing (usually 1).",
        "1",
    ),
    (
        "Total units of this type in the scheme",
        "No — optional",
        "If known, total count for this type across the development.",
        "12",
    ),
    (
        "Purchase price (£)",
        "Yes — always",
        "Full purchase price in pounds. Must be more than 0.",
        "285000",
    ),
    (
        "Purchase date",
        "No — optional",
        "YYYY-MM-DD if known.",
        "2026-10-22",
    ),
    (
        "Expected monthly rent (£)",
        "No — optional",
        "Monthly rental figure.",
        "1450",
    ),
    (
        "Is that rent current or expected?",
        "No — optional",
        "expected = forecast. current = already renting.",
        "expected",
    ),
    ("Service charge (£)", "No — optional", "Usually annual.", "1800"),
    ("Ground rent (£)", "No — optional", "", "250"),
    ("Management fee (£)", "No — optional", "", "120"),
    ("Gross yield (%)", "No — optional", "If you already calculate this.", "6.1"),
    ("Capital growth (%)", "No — optional", "Expected annual growth, if known.", "4"),
    (
        "Annual rental growth (%)",
        "No — optional",
        "Expected yearly rent growth, if known.",
        "2.5",
    ),
    # How they pay
    (
        "How will the buyer pay?",
        "Yes — always",
        "Pick one: Mortgage only · Staged payments only · Mortgage and staged payments. "
        "See the “How payments work” sheet.",
        "Mortgage only",
    ),
    # Mortgage
    (
        "Mortgage plan name",
        "Only if using a mortgage",
        "e.g. Mortgage plan. Leave blank if you chose staged payments only.",
        "Mortgage plan",
    ),
    (
        "Mortgage type",
        "Only if using a mortgage",
        "repayment or interest_only.",
        "repayment",
    ),
    ("Deposit (£)", "Only if using a mortgage", "Buyer deposit amount.", "57000"),
    (
        "Reservation fee (£)",
        "Only if using a mortgage",
        "Any reservation / holding fee.",
        "1000",
    ),
    ("Loan amount (£)", "Only if using a mortgage", "Mortgage loan size.", "228000"),
    ("Interest rate (%)", "Only if using a mortgage", "e.g. 4.5", "4.5"),
    (
        "Monthly mortgage payment (£)",
        "Only if using a mortgage",
        "",
        "1280",
    ),
    (
        "Mortgage term (years)",
        "Only if using a mortgage",
        "Usually 25.",
        "25",
    ),
    ("LTV (%)", "Only if using a mortgage", "Loan-to-value percentage.", "80"),
    (
        "Mortgage start date",
        "Only if using a mortgage",
        "YYYY-MM-DD if known.",
        "2026-11-01",
    ),
    # Staged payments
    (
        "Staged payment plan name",
        "Only if using staged payments",
        "e.g. Developer payment schedule. Leave blank if mortgage only.",
        "",
    ),
    (
        "Staged payment summary",
        "Only if using staged payments",
        "Short plain summary, e.g. 10% now · 20% on exchange · 70% on completion.",
        "",
    ),
]

# Three example stages — enough for most clients; tips explain they can add more in admin later
for i, (label, amount, due, date) in enumerate(
    [
        ("Reservation Fee", "5000", "Now", "2026-10-22"),
        ("Exchange", "52000", "On exchange", "2026-12-01"),
        ("Completion", "228000", "On completion", "2027-06-30"),
    ],
    start=1,
):
    PROPERTY_COLS.extend(
        [
            (
                f"Payment stage {i} — name",
                "Only if using staged payments",
                "What this payment is for. Stage 1 is enough minimum; add 2–3 if needed.",
                label if i <= 3 else "",
            ),
            (
                f"Payment stage {i} — amount (£)",
                "Only if using staged payments",
                "Cash amount for this stage.",
                amount,
            ),
            (
                f"Payment stage {i} — when due",
                "Only if using staged payments",
                "Plain words are fine: Now, On exchange, On completion, After handover…",
                due,
            ),
            (
                f"Payment stage {i} — date",
                "Only if using staged payments",
                "Optional calendar date YYYY-MM-DD.",
                date,
            ),
        ]
    )

# Clear mortgage sample when plan is mortgage only — stages empty in sample row
# Adjust samples for stages to blank for the default "Mortgage only" sample
for idx, (header, must, tip, sample) in enumerate(PROPERTY_COLS):
    if header.startswith("Payment stage") or header.startswith("Staged payment"):
        PROPERTY_COLS[idx] = (header, must, tip, "")

DEVELOPMENT_COLS: list[tuple[str, str, str, str]] = [
    (
        "Development name",
        "Yes — always",
        "Name of the scheme / development.",
        "Quay Point",
    ),
    (
        "Reference code",
        "No — optional",
        "Your internal code.",
        "QP-2026",
    ),
    ("Developer name", "No — optional", "Who is building / selling it.", "Savvy Homes Ltd"),
    ("Address", "No — optional", "", "1 Canal Basin"),
    ("City", "No — optional", "", "Manchester"),
    ("Region", "No — optional", "", "North West"),
    ("Postcode", "No — optional", "", "M1 2AB"),
    (
        "Description",
        "No — optional",
        "Short overview of the development.",
        "Waterfront apartments with shared amenities.",
    ),
    ("Starting price (£)", "No — optional", "From price for marketing.", "250000"),
    ("Expected rental yield (%)", "No — optional", "", "5.5"),
    ("Expected capital growth (%)", "No — optional", "", "3.2"),
    (
        "Completion date",
        "No — optional",
        "YYYY-MM-DD.",
        "2027-09-01",
    ),
    ("Status", "No — optional", "Pick from the list. Default is draft.", "coming_soon"),
    (
        "Highlights",
        "No — optional",
        "Comma-separated.",
        "Waterfront, New build",
    ),
    (
        "Amenities",
        "No — optional",
        "Comma-separated.",
        "Gym, Concierge",
    ),
    (
        "About the location",
        "No — optional",
        "Short paragraph about the area.",
        "Next to the tram stop.",
    ),
    (
        "Featured?",
        "No — optional",
        "Yes = highlight this development.",
        "Yes",
    ),
    (
        "Show on Explore?",
        "No — optional",
        "Yes = visible to investors.",
        "Yes",
    ),
]


def build() -> Path:
    wb = Workbook()

    # Lookups
    ws_lu = wb.active
    ws_lu.title = "Lists"
    for col, (title, values) in {
        "A": ("Status (property)", PROPERTY_STATUSES),
        "B": ("Status (development)", DEVELOPMENT_STATUSES),
        "C": ("Yes / No", YES_NO),
        "D": ("Rent type", RENTAL_MODES),
        "E": ("Mortgage type", MORTGAGE_TYPES),
        "F": ("How will the buyer pay?", PLAN_CHOICES),
    }.items():
        ws_lu[f"{col}1"] = title
        ws_lu[f"{col}1"].font = Font(bold=True)
        for i, v in enumerate(values, start=2):
            ws_lu[f"{col}{i}"] = v
    for col in "ABCDEF":
        ws_lu.column_dimensions[col].width = 28

    # ----- Start here -----
    ws = wb.create_sheet("Start here", 0)
    ws["A1"] = "Property & Development details — for Joseph Mews"
    ws["A1"].font = Font(bold=True, size=16)
    ws.merge_cells("A1:A1")

    start_lines = [
        "",
        "What is this?",
        "A simple spreadsheet for you to tell us about your development and properties. "
        "We use it to set them up in the Joseph Mews admin panel.",
        "",
        "What do I need to do?",
        "1. Open the “Add a property” sheet.",
        "2. Look at the green example row — that’s how a completed row looks.",
        "3. Fill in a new row for each property / unit type.",
        "4. Yellow columns = please fill these in. Blue = only fill if they apply. Grey = optional.",
        "5. If the property is part of a larger scheme, you can also fill “Add a development”.",
        "6. Read “How payments work” if you’re unsure about mortgage vs staged payments.",
        "",
        "Tips",
        "• Use the dropdown arrows where you see them — don’t type free text into those cells.",
        "• Dates should look like 2027-06-30 (year-month-day).",
        "• For highlights and amenities, separate items with commas: Gym, Parking, Concierge.",
        "• One row = one unit type. Same property with a 1-bed and a 2-bed? Use two rows and repeat the property name.",
        "",
        "Need help?",
        "If something isn’t clear, leave a note in an email with this file — don’t guess technical terms.",
    ]
    for r, text in enumerate(start_lines, start=2):
        cell = ws.cell(row=r, column=1, value=text)
        cell.alignment = WRAP
        if text in {"What is this?", "What do I need to do?", "Tips", "Need help?"}:
            cell.font = Font(bold=True, size=12)
    ws.column_dimensions["A"].width = 100

    # ----- How payments work -----
    ws_p = wb.create_sheet("How payments work", 1)
    ws_p["A1"] = "How will the buyer pay?"
    ws_p["A1"].font = Font(bold=True, size=14)
    ws_p["A2"] = (
        "In the “Add a property” sheet, column “How will the buyer pay?” has three choices. "
        "Pick the one that matches your deal, then fill only the columns that apply."
    )
    ws_p["A2"].alignment = WRAP
    ws_p.merge_cells("A2:C2")
    ws_p.row_dimensions[2].height = 40

    ws_p.append([])
    ws_p.append(["Your choice", "What it means", "What to fill in"])
    style_header_row(ws_p, 4, 3)

    rows = [
        (
            "Mortgage only",
            "The buyer uses a mortgage (loan) to buy. There is no developer instalment schedule.",
            "Fill the Mortgage columns (deposit, loan, rate, monthly payment, etc.). "
            "Leave all “Staged payment…” and “Payment stage…” columns blank.",
        ),
        (
            "Staged payments only",
            "The buyer pays in stages (reservation → exchange → completion, or similar). No mortgage on this listing.",
            "Fill the Staged payment plan name (and summary if you have one), "
            "plus at least one payment stage (name, amount £, when due). "
            "Leave Mortgage columns blank.",
        ),
        (
            "Mortgage and staged payments",
            "Both apply — e.g. stages for the developer plan and a mortgage offer for the buyer.",
            "Fill BOTH the Mortgage columns AND the staged payment stages.",
        ),
    ]
    for choice, meaning, fill in rows:
        ws_p.append([choice, meaning, fill])
        r = ws_p.max_row
        for c in range(1, 4):
            cell = ws_p.cell(row=r, column=c)
            cell.alignment = WRAP
            cell.border = THIN
        ws_p.cell(row=r, column=1).fill = GOLD
        ws_p.cell(row=r, column=1).font = Font(bold=True)
        ws_p.row_dimensions[r].height = 70

    ws_p.append([])
    ws_p.append(["Common questions", "", ""])
    ws_p.cell(row=ws_p.max_row, column=1).font = Font(bold=True, size=12)

    faqs = [
        (
            "What if it’s 100% cash?",
            "Choose “Staged payments only” and list the payments (even one stage for the full price on completion). "
            "Or tell us in an email — cash is handled when we assign the property to an investor.",
        ),
        (
            "What about post-handover payments?",
            "Choose “Staged payments only” (or both if there’s also a mortgage). "
            "In “when due”, write something like “After handover” or “6 months after completion”, and add a date if you have one.",
        ),
        (
            "How many stages do I need?",
            "At least one. Most deals use 2–3 (e.g. reservation, exchange, completion). "
            "This sheet has room for 3 stages — if you need more, add them in a note or email.",
        ),
        (
            "Yellow vs blue vs grey?",
            "Yellow = please fill. Blue = only if that payment type applies. Grey = nice to have, skip if you don’t know.",
        ),
    ]
    for q, a in faqs:
        ws_p.append([q, a, ""])
        r = ws_p.max_row
        ws_p.merge_cells(start_row=r, start_column=2, end_row=r, end_column=3)
        ws_p.cell(row=r, column=1).font = Font(bold=True)
        ws_p.cell(row=r, column=1).alignment = WRAP
        ws_p.cell(row=r, column=2).alignment = WRAP
        ws_p.row_dimensions[r].height = 55

    ws_p.column_dimensions["A"].width = 36
    ws_p.column_dimensions["B"].width = 48
    ws_p.column_dimensions["C"].width = 48

    # ----- Add a property -----
    ws_prop = wb.create_sheet("Add a property", 2)
    headers = [c[0] for c in PROPERTY_COLS]
    flags = [c[1] for c in PROPERTY_COLS]
    tips = [c[2] for c in PROPERTY_COLS]
    samples = [c[3] for c in PROPERTY_COLS]

    # Row 1 headers, row 2 must-fill flags, row 3 sample (labelled)
    ws_prop.append(headers)
    style_header_row(ws_prop, 1, len(headers))
    ws_prop.append(flags)
    for c, flag in enumerate(flags, start=1):
        fill_flag(ws_prop.cell(row=2, column=c), flag)
    ws_prop.append(samples)
    for c in range(1, len(headers) + 1):
        cell = ws_prop.cell(row=3, column=c)
        cell.fill = SAMPLE_FILL
        cell.border = THIN
        cell.alignment = WRAP

    # Tip row as comments-like second header? Keep tips in a hidden-friendly row 0 comment —
    # instead add a thin "guide" sheet note; put tips in row freeze area via comments is complex.
    # Add tips as row inserted: actually put tips ABOVE as row2 and shift — better: comments on header.

    for i, tip in enumerate(tips, start=1):
        if tip:
            ws_prop.cell(row=1, column=i).comment = Comment(tip, "Joseph Mews", width=280, height=80)

    for _ in range(25):
        ws_prop.append([""] * len(headers))

    col_map = {h: get_column_letter(i + 1) for i, h in enumerate(headers)}
    add_dropdown(ws_prop, col_map["Status"], f"=Lists!$A$2:$A${1 + len(PROPERTY_STATUSES)}")
    add_dropdown(ws_prop, col_map["Show on Explore?"], f"=Lists!$C$2:$C${1 + len(YES_NO)}")
    add_dropdown(
        ws_prop,
        col_map["Is that rent current or expected?"],
        f"=Lists!$D$2:$D${1 + len(RENTAL_MODES)}",
    )
    add_dropdown(
        ws_prop,
        col_map["How will the buyer pay?"],
        f"=Lists!$F$2:$F${1 + len(PLAN_CHOICES)}",
    )
    add_dropdown(ws_prop, col_map["Mortgage type"], f"=Lists!$E$2:$E${1 + len(MORTGAGE_TYPES)}")

    ws_prop.freeze_panes = "A3"
    ws_prop.row_dimensions[1].height = 40
    ws_prop.row_dimensions[2].height = 30
    for i, h in enumerate(headers, start=1):
        width = 16
        if h in {
            "Property name",
            "Address",
            "About the location",
            "How will the buyer pay?",
            "Staged payment summary",
        }:
            width = 26
        ws_prop.column_dimensions[get_column_letter(i)].width = width

    # Legend row note at top via sheet view — add small legend in A1 area of a note cell
    # Put legend on Start here already.

    # ----- Second sample: staged payments -----
    # Add a second example row explaining staged-only for clients who need it
    staged_sample = list(samples)
    # Find indices
    plan_i = headers.index("How will the buyer pay?")
    staged_sample[plan_i] = "Staged payments only"
    # Clear mortgage fields
    for h in headers:
        if h.startswith("Mortgage") or h in {
            "Deposit (£)",
            "Reservation fee (£)",
            "Loan amount (£)",
            "Interest rate (%)",
            "Monthly mortgage payment (£)",
            "Mortgage term (years)",
            "LTV (%)",
            "Mortgage start date",
            "Mortgage plan name",
            "Mortgage type",
        }:
            staged_sample[headers.index(h)] = ""
    # Fill staged
    staged_sample[headers.index("Staged payment plan name")] = "Developer payment schedule"
    staged_sample[headers.index("Staged payment summary")] = (
        "10% reservation · 20% exchange · 70% completion"
    )
    staged_vals = [
        ("Payment stage 1 — name", "Reservation Fee"),
        ("Payment stage 1 — amount (£)", "5000"),
        ("Payment stage 1 — when due", "Now"),
        ("Payment stage 1 — date", "2026-10-22"),
        ("Payment stage 2 — name", "Exchange"),
        ("Payment stage 2 — amount (£)", "52000"),
        ("Payment stage 2 — when due", "On exchange"),
        ("Payment stage 2 — date", "2026-12-01"),
        ("Payment stage 3 — name", "Completion"),
        ("Payment stage 3 — amount (£)", "228000"),
        ("Payment stage 3 — when due", "On completion"),
        ("Payment stage 3 — date", "2027-06-30"),
    ]
    for h, v in staged_vals:
        staged_sample[headers.index(h)] = v

    # Insert as row 4 (after mortgage sample), shift blank rows — write into first blank row 4
    for c, val in enumerate(staged_sample, start=1):
        cell = ws_prop.cell(row=4, column=c, value=val)
        cell.fill = PatternFill("solid", fgColor="E3F2FD")
        cell.border = THIN
        cell.alignment = WRAP

    # Label samples in column tip via Start here; add note row at very top of property?
    # Put a banner above headers by inserting — simpler: note in Start here that
    # green = mortgage example, blue = staged example.

    # Update Start here with sample colour note
    ws["A20"] = (
        "On “Add a property”: row 3 (green) = example with a mortgage. "
        "Row 4 (blue) = example with staged payments. Add your real data from row 5 downward."
    )
    ws["A20"].font = Font(italic=True)
    ws["A20"].alignment = WRAP

    # ----- Add a development -----
    ws_dev = wb.create_sheet("Add a development", 3)
    d_headers = [c[0] for c in DEVELOPMENT_COLS]
    d_flags = [c[1] for c in DEVELOPMENT_COLS]
    d_tips = [c[2] for c in DEVELOPMENT_COLS]
    d_samples = [c[3] for c in DEVELOPMENT_COLS]
    ws_dev.append(d_headers)
    style_header_row(ws_dev, 1, len(d_headers))
    ws_dev.append(d_flags)
    for c, flag in enumerate(d_flags, start=1):
        fill_flag(ws_dev.cell(row=2, column=c), flag)
    ws_dev.append(d_samples)
    for c in range(1, len(d_headers) + 1):
        cell = ws_dev.cell(row=3, column=c)
        cell.fill = SAMPLE_FILL
        cell.border = THIN
        cell.alignment = WRAP
    for i, tip in enumerate(d_tips, start=1):
        if tip:
            ws_dev.cell(row=1, column=i).comment = Comment(tip, "Joseph Mews", width=260, height=70)
    for _ in range(15):
        ws_dev.append([""] * len(d_headers))

    d_map = {h: get_column_letter(i + 1) for i, h in enumerate(d_headers)}
    add_dropdown(ws_dev, d_map["Status"], f"=Lists!$B$2:$B${1 + len(DEVELOPMENT_STATUSES)}")
    add_dropdown(ws_dev, d_map["Featured?"], f"=Lists!$C$2:$C${1 + len(YES_NO)}")
    add_dropdown(ws_dev, d_map["Show on Explore?"], f"=Lists!$C$2:$C${1 + len(YES_NO)}")
    ws_dev.freeze_panes = "A3"
    for i in range(1, len(d_headers) + 1):
        ws_dev.column_dimensions[get_column_letter(i)].width = 18
    ws_dev.column_dimensions["A"].width = 22
    ws_dev.column_dimensions["H"].width = 28

    # Move Lists to end
    wb.move_sheet(ws_lu, offset=len(wb.sheetnames) - 1)

    wb.save(OUT)
    return OUT


if __name__ == "__main__":
    print(f"Wrote {build()}")
