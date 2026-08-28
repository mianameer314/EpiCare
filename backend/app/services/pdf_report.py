"""
EpiCare Comprehensive Clinical Dossier PDF Generator
Uses fpdf2 with Helvetica (Latin-1 / ASCII only).
Strict 2-page clinical dossier layout matching EpiCare web design tokens.

Brand colors from tokens.css:
  Primary       #2d5a3f  = rgb(45,  90,  63)
  Primary Dark  #1e402c  = rgb(30,  64,  44)
  Primary Light #447a59  = rgb(68, 122,  89)
  Primary 50    #e8f5ec  = rgb(232, 245, 236)
  Primary 100   #c6e7d0  = rgb(198, 231, 208)
  Primary 900   #0f2b19  = rgb(15,   43,  25)
"""
import os
import re
from datetime import datetime, timezone
from typing import Any

from fpdf import FPDF

_LOGO_PATH = os.path.join(os.path.dirname(__file__), "epicare_logo_pdf.png")

# Brand color definitions
_PRIMARY       = (45,  90,  63)   # #2d5a3f
_PRIMARY_DARK  = (30,  64,  44)   # #1e402c
_PRIMARY_LIGHT = (68, 122,  89)   # #447a59
_PRIMARY_50    = (232, 245, 236)  # #e8f5ec
_PRIMARY_100   = (198, 231, 208)  # #c6e7d0
_PRIMARY_900   = (15,   43,  25)  # #0f2b19

_TEXT_MAIN     = (15,   23,  42)   # #0f172a
_TEXT_MUTED    = (100, 116, 139)  # #64748b
_TEXT_SUBTLE   = (148, 163, 184)  # #94a3b8
_BORDER        = (203, 213, 225)  # #cbd5e1
_SURFACE       = (248, 250, 252)  # #f8fafc
_WHITE         = (255, 255, 255)
_AMBER         = (255, 220, 100)

_RED_FILL      = (254, 242, 242)  # #fef2f2
_RED_BORDER    = (239,  68,  68)  # #ef4444
_RED_TEXT      = (185,  28,  28)  # #b91c1c

_GREEN_FILL    = (240, 253, 244)  # #f0fdf4
_GREEN_BORDER  = ( 34, 197,  94)  # #22c55e
_GREEN_TEXT    = ( 21, 128,  61)  # #15803d


def _safe_latin1(text: Any) -> str:
    if text is None:
        return ""
    if not isinstance(text, str):
        text = str(text)
    # Map common non-Latin-1 typographical characters to ASCII equivalents
    replacements = {
        "\u2018": "'", "\u2019": "'", "\u201c": '"', "\u201d": '"',
        "\u2014": "-", "\u2013": "-", "\u2022": "*", "\u2026": "...",
        "\u00a0": " ", "\u2122": "TM", "\u00ae": "(R)", "\u00a9": "(C)",
        "\u2070": "0", "\u00b9": "1", "\u00b2": "2", "\u00b3": "3",
    }
    for orig, rep in replacements.items():
        text = text.replace(orig, rep)
    # Strip or replace any remaining unencodable characters (e.g. emojis)
    return text.encode("latin-1", errors="replace").decode("latin-1")


def _strip_html(text: str) -> str:
    if not text:
        return ""
    text = re.sub(r"<[^>]+>", "", text)
    text = (
        text.replace("&amp;", "&")
            .replace("&lt;", "<")
            .replace("&gt;", ">")
            .replace("&nbsp;", " ")
            .replace("&#39;", "'")
            .replace("&quot;", '"')
    )
    return _safe_latin1(" ".join(text.split()))


class ClinicalDossierPDF(FPDF):
    def __init__(self):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.set_margins(14, 18, 14)
        self.set_auto_page_break(auto=False)
        self.alias_nb_pages()

    def header(self):
        # Top banner background
        self.set_fill_color(*_PRIMARY_DARK)
        self.rect(0, 0, 210, 17, "F")

        # Official Logo
        if os.path.exists(_LOGO_PATH):
            self.image(_LOGO_PATH, x=6, y=2.5, w=11, h=11)
            brand_x = 20
        else:
            brand_x = 14

        # Brand title & header text
        self.set_xy(brand_x, 4.5)
        self.set_font("Helvetica", "B", 10.5)
        self.set_text_color(*_WHITE)
        self.cell(115, 6, "EpiCare Clinical AI  |  Neurological Patient Dossier",
                  new_x="RIGHT", new_y="TOP")

        # Confidential badge
        self.set_xy(134, 5)
        self.set_font("Helvetica", "B", 7)
        self.set_text_color(*_AMBER)
        self.cell(62, 5, "CONFIDENTIAL MEDICAL RECORD", align="R",
                  new_x="LMARGIN", new_y="NEXT")

        # Bottom accent border
        self.set_draw_color(*_PRIMARY_LIGHT)
        self.set_line_width(0.5)
        self.line(0, 17, 210, 17)

        self.set_text_color(*_TEXT_MAIN)
        self.set_xy(14, 22)

    def footer(self):
        self.set_y(-12)
        self.set_draw_color(*_BORDER)
        self.set_line_width(0.3)
        self.line(14, self.get_y(), 196, self.get_y())
        self.ln(1)
        self.set_font("Helvetica", "", 7)
        self.set_text_color(*_TEXT_SUBTLE)
        self.cell(120, 5,
                  "EpiCare AI Platform  *  For Clinical Decision Support Only"
                  "  *  In Emergency Call 1122",
                  new_x="RIGHT", new_y="TOP")
        self.cell(62, 5, f"Page {self.page_no()} of {{nb}}",
                  align="R", new_x="LMARGIN", new_y="NEXT")

    def section_heading(self, number: str, title: str):
        self.ln(2.5)
        y = self.get_y()
        self.set_fill_color(*_PRIMARY_50)
        self.set_draw_color(*_PRIMARY_100)
        self.set_line_width(0.3)
        self.rect(14, y, 182, 8, "DF")

        # Left accent stripe
        self.set_fill_color(*_PRIMARY)
        self.rect(14, y, 2.5, 8, "F")

        self.set_xy(18.5, y + 1)
        self.set_font("Helvetica", "B", 9)
        self.set_text_color(*_PRIMARY_DARK)
        self.cell(177.5, 6, f"{number}. {title}", new_x="LMARGIN", new_y="NEXT")

        self.set_text_color(*_TEXT_MAIN)
        self.set_line_width(0.2)
        self.set_x(14)
        self.ln(1.5)

    def draw_stat_card(self, x: float, y: float, w: float, h: float,
                       title: str, value: str, subtitle: str = ""):
        self.set_fill_color(*_SURFACE)
        self.set_draw_color(*_BORDER)
        self.set_line_width(0.25)
        self.rect(x, y, w, h, "DF")

        # Top accent stripe
        self.set_fill_color(*_PRIMARY)
        self.rect(x, y, w, 1.5, "F")

        self.set_xy(x + 1, y + 2.5)
        self.set_font("Helvetica", "", 6.5)
        self.set_text_color(*_TEXT_MUTED)
        self.cell(w - 2, 3.5, title.upper(), align="C",
                  new_x="LMARGIN", new_y="NEXT")

        self.set_xy(x + 1, y + 6)
        self.set_font("Helvetica", "B", 13)
        self.set_text_color(*_PRIMARY_DARK)
        self.cell(w - 2, 6.5, value, align="C", new_x="LMARGIN", new_y="NEXT")

        if subtitle:
            self.set_xy(x + 1, y + 12.5)
            self.set_font("Helvetica", "", 6.5)
            self.set_text_color(*_TEXT_SUBTLE)
            self.cell(w - 2, 3, subtitle, align="C",
                      new_x="LMARGIN", new_y="NEXT")

    def table_header_row(self, col_widths: list[float], labels: list[str]):
        self.set_fill_color(*_PRIMARY_50)
        self.set_draw_color(*_PRIMARY_100)
        self.set_font("Helvetica", "B", 7.5)
        self.set_text_color(*_PRIMARY_DARK)
        for i, (w, lbl) in enumerate(zip(col_widths, labels)):
            last = i == len(labels) - 1
            self.cell(w, 5.5, lbl, border=1, fill=True,
                      new_x="LMARGIN" if last else "RIGHT",
                      new_y="NEXT"    if last else "TOP")

    def table_data_row(self, col_widths: list[float], values: list[Any], idx: int = 0):
        bg = _SURFACE if idx % 2 == 0 else (252, 252, 253)
        self.set_fill_color(*bg)
        self.set_draw_color(*_BORDER)
        self.set_font("Helvetica", "", 7.5)
        self.set_text_color(*_TEXT_MAIN)
        for i, (w, v) in enumerate(zip(col_widths, values)):
            last = i == len(values) - 1
            self.cell(w, 5, _safe_latin1(v), border=1, fill=True,
                      new_x="LMARGIN" if last else "RIGHT",
                      new_y="NEXT"    if last else "TOP")


def generate_clinical_dossier_pdf(
    patient_user: Any,
    patient_profile: Any | None,
    stats: Any,
    active_medications: list[Any],
    recent_seizures: list[Any],
    latest_eeg_session: Any | None,
    latest_prediction: Any | None,
    latest_ai_report: Any | None,
    recommendations: list[Any],
) -> bytes:
    pdf = ClinicalDossierPDF()

    # =========================================================================
    # PAGE 1: PATIENT PROFILE, 30-DAY STATS, SEIZURES, MEDICATIONS
    # =========================================================================
    pdf.add_page()

    # Document Header Title
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(*_TEXT_MAIN)
    pdf.cell(110, 8, "Patient Clinical Care Summary",
             new_x="RIGHT", new_y="TOP")
    pdf.set_font("Helvetica", "", 7.5)
    pdf.set_text_color(*_TEXT_MUTED)
    now_str = datetime.now(timezone.utc).strftime("Exported: %B %d, %Y  %H:%M UTC")
    pdf.cell(72, 8, now_str, align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(0.5)

    # -------------------------------------------------------------------------
    # 1. Patient Profile & Identification
    # -------------------------------------------------------------------------
    pdf.section_heading("1", "Patient Profile & Identification")

    full_name     = (getattr(patient_user, "full_name",    None) or "Unknown Patient").upper()
    email         =  getattr(patient_user, "email",        None) or "N/A"
    phone         = (getattr(patient_user, "phone_number", None) or "N/A")
    age_str       = "N/A"
    gender_str    = "N/A"
    blood_str     = "N/A"
    diagnosis_str = "Epilepsy Monitoring"
    contact_str   = "None registered"

    if patient_profile:
        dob = getattr(patient_profile, "date_of_birth", None)
        if dob:
            today = datetime.now(timezone.utc).date()
            yrs = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
            age_str = f"{yrs} yrs  (DOB: {dob.strftime('%Y-%m-%d')})"
        gender_str    = getattr(patient_profile, "gender",            None) or "N/A"
        blood_str     = getattr(patient_profile, "blood_type",        None) or "N/A"
        diagnosis_str = getattr(patient_profile, "primary_diagnosis", None) or "Epilepsy Monitoring"
        c_name  = getattr(patient_profile, "emergency_contact_name",     None)
        c_rel   = getattr(patient_profile, "emergency_contact_relation", None)
        c_phone = getattr(patient_profile, "emergency_contact_phone",    None)
        if c_name:
            contact_str = f"{c_name}  ({c_rel or 'Contact'})  {c_phone or ''}"

    kv_items = [
        ("Patient Name:",      full_name[:30],        "Age / DOB:",         age_str[:34]),
        ("Email Address:",     email[:30],             "Gender / Blood:",    f"{gender_str} / {blood_str}"),
        ("Primary Diagnosis:", diagnosis_str[:30],     "Contact Phone:",     phone[:20]),
        ("Emergency Contact:", contact_str[:30],       "Care Plan Status:",  "Active Monitoring"),
    ]
    for l1, v1, l2, v2 in kv_items:
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.set_text_color(*_TEXT_MUTED)
        pdf.cell(42, 5, l1, new_x="RIGHT", new_y="TOP")
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(*_TEXT_MAIN)
        pdf.cell(49, 5, v1, new_x="RIGHT", new_y="TOP")
        pdf.set_font("Helvetica", "B", 7.5)
        pdf.set_text_color(*_TEXT_MUTED)
        pdf.cell(42, 5, l2, new_x="RIGHT", new_y="TOP")
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(*_TEXT_MAIN)
        pdf.cell(49, 5, v2, new_x="LMARGIN", new_y="NEXT")

    pdf.ln(1)

    # -------------------------------------------------------------------------
    # 2. 30-Day Clinical Snapshot
    # -------------------------------------------------------------------------
    pdf.section_heading("2", "30-Day Clinical Snapshot & Key Metrics")

    card_y = pdf.get_y()
    cw, gap = 43.5, 2.0
    days_free = getattr(stats, "days_since_last_seizure", None)
    sz_count  = getattr(stats, "total_seizures_past_30_days", 0)
    adherence = getattr(stats, "medication_adherence_percent", 0.0)
    streak    = getattr(stats, "medication_streak", 0)

    pdf.draw_stat_card(14,                card_y, cw, 17, "30-Day Seizures", str(sz_count), "Total Recorded")
    pdf.draw_stat_card(14 + (cw + gap),   card_y, cw, 17, "Seizure-Free",    str(days_free) if days_free is not None else "N/A", "Consecutive Days")
    pdf.draw_stat_card(14 + (cw + gap)*2, card_y, cw, 17, "Med Adherence",   f"{adherence:.0f}%", "Past 30 Days")
    pdf.draw_stat_card(14 + (cw + gap)*3, card_y, cw, 17, "Med Streak",      f"{streak} days", "No Missed Doses")

    pdf.set_y(card_y + 19.5)

    # -------------------------------------------------------------------------
    # 3. Seizure Episode History
    # -------------------------------------------------------------------------
    pdf.section_heading("3", "Recent Seizure Episode History")

    sz_cols = [36, 20, 36, 46, 44]
    sz_hdrs = ["Date / Time (UTC)", "Duration", "Seizure Type", "Pre-Ictal Auras", "Triggers / Notes"]

    if recent_seizures:
        pdf.table_header_row(sz_cols, sz_hdrs)
        for idx, sz in enumerate(recent_seizures[:7]):
            occ = getattr(sz, "occurred_at", None)
            pdf.table_data_row(sz_cols, [
                occ.strftime("%Y-%m-%d  %H:%M") if occ else "N/A",
                f"{getattr(sz, 'duration_seconds', 0)} sec",
                (getattr(sz, "seizure_type", None) or "General")[:22],
                (getattr(sz, "auras_felt",   None) or "None")[:28],
                (getattr(sz, "notes",         None) or "None")[:28],
            ], idx)
    else:
        pdf.set_font("Helvetica", "I", 8)
        pdf.set_text_color(*_TEXT_SUBTLE)
        pdf.cell(0, 5.5, "No seizure episodes recorded in the selected period.", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(1)

    # -------------------------------------------------------------------------
    # 4. Active Medication Prescriptions
    # -------------------------------------------------------------------------
    pdf.section_heading("4", "Active Medication Prescriptions & Schedule")

    rx_cols = [54, 28, 48, 52]
    rx_hdrs = ["Medication Name", "Dosage", "Frequency / Timing", "Instructions / Notes"]

    if active_medications:
        pdf.table_header_row(rx_cols, rx_hdrs)
        for idx, med in enumerate(active_medications[:5]):
            timing = getattr(med, "intake_timing", None) or "Standard"
            freq   = f"{getattr(med, 'frequency', 'Daily')} ({timing})"
            pdf.table_data_row(rx_cols, [
                (getattr(med, "name",   None) or "Unknown")[:30],
                (getattr(med, "dosage", None) or "N/A")[:14],
                freq[:28],
                (getattr(med, "notes",  None) or "Take as directed")[:30],
            ], idx)
    else:
        pdf.set_font("Helvetica", "I", 8)
        pdf.set_text_color(*_TEXT_SUBTLE)
        pdf.cell(0, 5.5, "No active prescriptions on file.", new_x="LMARGIN", new_y="NEXT")

    # =========================================================================
    # PAGE 2: EEG AI DIAGNOSTICS, LIFESTYLE, RECOMMENDATIONS, SIGN-OFF
    # =========================================================================
    pdf.add_page()

    # -------------------------------------------------------------------------
    # 5. Neural EEG AI Diagnostic Evaluation
    # -------------------------------------------------------------------------
    pdf.section_heading("5", "Neural EEG AI Diagnostic Evaluation")

    if latest_eeg_session or latest_prediction:
        eeg_fname  = getattr(latest_eeg_session, "original_filename", "Uploaded EEG") if latest_eeg_session else "Latest Recording"
        _eeg_dt    = getattr(latest_eeg_session, "created_at", None) if latest_eeg_session else None
        eeg_date   = _eeg_dt.strftime("%Y-%m-%d  %H:%M UTC") if _eeg_dt else "N/A"
        conf_raw = (
            getattr(latest_prediction, "confidence", None)
            or getattr(latest_prediction, "confidence_score", None)
            or getattr(latest_prediction, "max_probability", None)
            or 0.0
        )
        conf_pct = conf_raw * 100.0 if conf_raw <= 1.0 and conf_raw > 0.0 else conf_raw

        pred_class = getattr(latest_prediction, "predicted_class", "normal") if latest_prediction else "normal"
        is_ictal   = str(pred_class).lower() == "seizure"
        fill_rgb   = _RED_FILL   if is_ictal else _GREEN_FILL
        border_rgb = _RED_BORDER if is_ictal else _GREEN_BORDER
        label_rgb  = _RED_TEXT   if is_ictal else _GREEN_TEXT
        status_txt = ("EPILEPTIFORM / SEIZURE PATTERN DETECTED"
                      if is_ictal else "NON-ICTAL / NORMAL EEG BACKGROUND")

        box_y = pdf.get_y()
        pdf.set_fill_color(*fill_rgb)
        pdf.set_draw_color(*border_rgb)
        pdf.set_line_width(0.5)
        pdf.rect(14, box_y, 182, 16, "DF")

        pdf.set_xy(18, box_y + 3)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_text_color(*label_rgb)
        pdf.cell(0, 5, f"AI CLASSIFICATION:  {status_txt}", new_x="LMARGIN", new_y="NEXT")

        pdf.set_xy(18, box_y + 9.5)
        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_text_color(*_TEXT_MUTED)
        pdf.cell(0, 4,
                 f"Confidence: {conf_pct:.1f}%   |   "
                 f"Session File: {str(eeg_fname)[:38]}   |   Analysis Date: {eeg_date}",
                 new_x="LMARGIN", new_y="NEXT")

        pdf.set_y(box_y + 19)
        pdf.set_line_width(0.2)
    else:
        pdf.set_font("Helvetica", "I", 8)
        pdf.set_text_color(*_TEXT_SUBTLE)
        pdf.cell(0, 5.5, "No EEG diagnostic recordings or AI inference runs available.", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

    # -------------------------------------------------------------------------
    # 6. Lifestyle Trends & Triggers
    # -------------------------------------------------------------------------
    pdf.section_heading("6", "Lifestyle Trends, Sleep Architecture & Triggers")

    sleep_hrs  = f"{getattr(stats, 'avg_sleep_hours', 0.0)} hrs / night"
    stress_raw = getattr(stats, "avg_stress_level", None)
    stress_lvl = f"{stress_raw} / 5" if stress_raw is not None else "N/A"
    triggers   = getattr(stats, "most_frequent_triggers", None) or []
    auras      = getattr(stats, "recent_auras",            None) or []
    trigger_str = ", ".join(str(t) for t in triggers[:4]) if triggers else "None logged"
    aura_str    = ", ".join(str(a) for a in auras[:3])    if auras    else "None reported"

    for l1, v1, l2, v2 in [
        ("Average Sleep Duration:", sleep_hrs,         "Average Stress Level:", stress_lvl),
        ("Top Recorded Triggers:",  trigger_str[:32],  "Recent Pre-Ictal Auras:", aura_str[:32]),
    ]:
        pdf.set_font("Helvetica", "B", 7.5); pdf.set_text_color(*_TEXT_MUTED)
        pdf.cell(48, 5.5, l1, new_x="RIGHT", new_y="TOP")
        pdf.set_font("Helvetica", "", 8);   pdf.set_text_color(*_TEXT_MAIN)
        pdf.cell(43, 5.5, v1, new_x="RIGHT", new_y="TOP")
        pdf.set_font("Helvetica", "B", 7.5); pdf.set_text_color(*_TEXT_MUTED)
        pdf.cell(48, 5.5, l2, new_x="RIGHT", new_y="TOP")
        pdf.set_font("Helvetica", "", 8);   pdf.set_text_color(*_TEXT_MAIN)
        pdf.cell(43, 5.5, v2, new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)

    # -------------------------------------------------------------------------
    # 7. AI Clinical Recommendations
    # -------------------------------------------------------------------------
    pdf.section_heading("7", "Active Clinical Recommendations & Guidance")

    if recommendations:
        for idx, rec in enumerate(recommendations[:3]):
            title = _strip_html(getattr(rec, "title", None) or "Guidance")[:90]
            body  = _strip_html(getattr(rec, "body",  None) or "")[:260]

            item_y = pdf.get_y()
            # Badge
            pdf.set_fill_color(*_PRIMARY)
            pdf.rect(14, item_y + 0.5, 4.5, 4.5, "F")
            pdf.set_xy(14, item_y + 0.5)
            pdf.set_font("Helvetica", "B", 6.5)
            pdf.set_text_color(*_WHITE)
            pdf.cell(4.5, 4.5, str(idx + 1), align="C", new_x="RIGHT", new_y="TOP")

            # Title
            pdf.set_xy(20.5, item_y)
            pdf.set_font("Helvetica", "B", 8)
            pdf.set_text_color(*_PRIMARY_DARK)
            pdf.cell(175, 5, title, new_x="LMARGIN", new_y="NEXT")

            # Body
            if body:
                pdf.set_x(20.5)
                pdf.set_font("Helvetica", "", 7.5)
                pdf.set_text_color(51, 65, 85)
                pdf.multi_cell(174, 4, body, new_x="LMARGIN", new_y="NEXT")

            pdf.ln(1.5)
    else:
        pdf.set_font("Helvetica", "I", 8)
        pdf.set_text_color(*_TEXT_SUBTLE)
        pdf.cell(0, 5.5, "No active clinical recommendations generated.", new_x="LMARGIN", new_y="NEXT")
        pdf.ln(1)

    # -------------------------------------------------------------------------
    # 8. Treating Neurologist / Physician Review & Signature Block
    # -------------------------------------------------------------------------
    pdf.ln(2)
    sign_y = pdf.get_y()
    if sign_y > 248:
        sign_y = 248

    pdf.set_fill_color(*_SURFACE)
    pdf.set_draw_color(*_BORDER)
    pdf.set_line_width(0.3)
    pdf.rect(14, sign_y, 182, 23, "DF")

    # Green top stripe on sign-off box
    pdf.set_fill_color(*_PRIMARY)
    pdf.rect(14, sign_y, 182, 1.5, "F")

    pdf.set_xy(18, sign_y + 3.5)
    pdf.set_font("Helvetica", "B", 7.5)
    pdf.set_text_color(*_TEXT_MUTED)
    pdf.cell(88, 4.5, "TREATING NEUROLOGIST / PHYSICIAN REVIEW", new_x="RIGHT", new_y="TOP")
    pdf.cell(90, 4.5, "SIGNATURE & CLINICAL STAMP", new_x="LMARGIN", new_y="NEXT")

    pdf.set_draw_color(*_TEXT_SUBTLE)
    pdf.set_line_width(0.25)
    pdf.set_font("Helvetica", "", 7)
    pdf.set_text_color(*_TEXT_SUBTLE)

    pdf.set_xy(18, sign_y + 12)
    pdf.cell(32, 4, "Doctor Name:", new_x="RIGHT", new_y="TOP")
    pdf.line(50, sign_y + 16, 96, sign_y + 16)

    pdf.set_xy(98, sign_y + 12)
    pdf.cell(12, 4, "Date:", new_x="RIGHT", new_y="TOP")
    pdf.line(110, sign_y + 16, 140, sign_y + 16)

    pdf.set_xy(148, sign_y + 12)
    pdf.cell(22, 4, "Signature:", new_x="RIGHT", new_y="TOP")
    pdf.line(170, sign_y + 16, 194, sign_y + 16)

    return bytes(pdf.output())
