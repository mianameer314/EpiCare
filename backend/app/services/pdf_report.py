"""
EpiCare Comprehensive Clinical Dossier PDF Generator
Uses fpdf2 with modern medical layout, visual badges, data tables, and clean typography.
"""
from datetime import datetime, timezone
import html
import io
from typing import Any

from fpdf import FPDF


class ClinicalDossierPDF(FPDF):
    def __init__(self):
        super().__init__(orientation="P", unit="mm", format="A4")
        self.set_auto_page_break(auto=True, margin=18)
        self.alias_nb_pages()

    def header(self):
        # Top brand banner
        self.set_fill_color(19, 78, 74) # Deep Teal #134E4A
        self.rect(0, 0, 210, 16, "F")
        
        self.set_font("Helvetica", "B", 10)
        self.set_text_color(255, 255, 255)
        self.set_xy(14, 4)
        self.cell(0, 8, "EPICARE CLINICAL AI  |  NEUROLOGICAL PATIENT DOSSIER", new_x="RIGHT", new_y="TOP")
        
        self.set_font("Helvetica", "", 8)
        self.set_xy(120, 4)
        self.cell(76, 8, "CONFIDENTIAL MEDICAL RECORD", align="R", new_x="LMARGIN", new_y="NEXT")
        
        self.set_text_color(15, 23, 42) # Reset text color to slate dark
        self.set_y(22)

    def footer(self):
        self.set_y(-14)
        self.set_draw_color(226, 232, 240)
        self.line(14, self.get_y(), 196, self.get_y())
        self.set_y(-11)
        self.set_font("Helvetica", "", 7.5)
        self.set_text_color(100, 116, 139)
        self.cell(120, 6, "EpiCare AI Platform  *  For Clinical Decision Support Only  *  In Emergency Call 1122", new_x="RIGHT", new_y="TOP")
        self.cell(62, 6, f"Page {self.page_no()} of {{nb}}", align="R", new_x="LMARGIN", new_y="NEXT")

    def section_heading(self, title: str, icon_tag: str = ""):
        self.ln(3)
        self.set_fill_color(241, 245, 249) # #F1F5F9
        self.set_draw_color(13, 148, 136) # Teal accent border #0D9488
        self.set_line_width(0.6)
        
        curr_y = self.get_y()
        self.rect(14, curr_y, 182, 8, "F")
        self.line(14, curr_y, 14, curr_y + 8) # Left accent border
        
        self.set_xy(17, curr_y)
        self.set_font("Helvetica", "B", 10.5)
        self.set_text_color(15, 118, 110) # Teal
        self.cell(0, 8, f"{icon_tag} {title}".strip(), new_x="LMARGIN", new_y="NEXT")
        self.set_text_color(15, 23, 42)
        self.ln(2)

    def draw_stat_card(self, x: float, y: float, w: float, h: float, title: str, value: str, subtitle: str = ""):
        self.set_fill_color(248, 250, 252) # #F8FAFC
        self.set_draw_color(226, 232, 240) # #E2E8F0
        self.set_line_width(0.3)
        self.rect(x, y, w, h, "DF")
        
        self.set_xy(x + 2, y + 2)
        self.set_font("Helvetica", "", 7.5)
        self.set_text_color(100, 116, 139) # Slate muted
        self.cell(w - 4, 4, title.upper(), align="C", new_x="LMARGIN", new_y="NEXT")
        
        self.set_xy(x + 2, y + 6)
        self.set_font("Helvetica", "B", 12)
        self.set_text_color(19, 78, 74) # Deep Teal
        self.cell(w - 4, 6, value, align="C", new_x="LMARGIN", new_y="NEXT")
        
        if subtitle:
            self.set_xy(x + 2, y + 12)
            self.set_font("Helvetica", "", 7)
            self.set_text_color(100, 116, 139)
            self.cell(w - 4, 3, subtitle, align="C", new_x="LMARGIN", new_y="NEXT")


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
    pdf.add_page()

    # Document Header Title & Generation Date
    pdf.set_xy(14, 20)
    pdf.set_font("Helvetica", "B", 16)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(110, 8, "Patient Clinical Care Summary", new_x="RIGHT", new_y="TOP")
    
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(100, 116, 139)
    now_str = datetime.now(timezone.utc).strftime("%B %d, %Y - %H:%M UTC")
    pdf.cell(72, 8, f"Exported: {now_str}", align="R", new_x="LMARGIN", new_y="NEXT")
    pdf.ln(1)

    # ── SECTION 1: Patient Demographics & Profile ──
    pdf.section_heading("1. Patient Profile & Identification", "[P]")
    
    full_name = getattr(patient_user, "full_name", "Unknown Patient") or "Unknown Patient"
    email = getattr(patient_user, "email", "N/A")
    phone = getattr(patient_user, "phone_number", "N/A") or "N/A"
    
    # Calculate age from date_of_birth if present
    age_str = "N/A"
    gender_str = "N/A"
    blood_str = "N/A"
    diagnosis_str = "Epilepsy Monitoring"
    contact_str = "None registered"
    
    if patient_profile:
        dob = getattr(patient_profile, "date_of_birth", None)
        if dob:
            today = datetime.now(timezone.utc).date()
            age_years = today.year - dob.year - ((today.month, today.day) < (dob.month, dob.day))
            age_str = f"{age_years} yrs ({dob.strftime('%Y-%m-%d')})"
        gender_str = getattr(patient_profile, "gender", "N/A") or "N/A"
        blood_str = getattr(patient_profile, "blood_type", "N/A") or "N/A"
        diagnosis_str = getattr(patient_profile, "primary_diagnosis", "Epilepsy Monitoring") or "Epilepsy Monitoring"
        
        c_name = getattr(patient_profile, "emergency_contact_name", None)
        c_rel = getattr(patient_profile, "emergency_contact_relation", None)
        c_phone = getattr(patient_profile, "emergency_contact_phone", None)
        if c_name:
            contact_str = f"{c_name} ({c_rel or 'Contact'}): {c_phone or 'N/A'}"

    # Demographic key-value table
    pdf.set_font("Helvetica", "B", 8.5)
    pdf.set_fill_color(248, 250, 252)
    
    demo_data = [
        ("Patient Name:", full_name, "Age / DOB:", age_str),
        ("Email Address:", email, "Gender / Blood:", f"{gender_str} / {blood_str}"),
        ("Primary Diagnosis:", diagnosis_str, "Contact Phone:", phone),
        ("Emergency Contact:", contact_str, "Care Plan Status:", "Active Monitoring"),
    ]

    for label1, val1, label2, val2 in demo_data:
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(71, 85, 105) # Slate 600
        pdf.cell(32, 5.5, label1, new_x="RIGHT", new_y="TOP")
        
        pdf.set_font("Helvetica", "", 8.5)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(58, 5.5, str(val1)[:32], new_x="RIGHT", new_y="TOP")
        
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(71, 85, 105)
        pdf.cell(32, 5.5, label2, new_x="RIGHT", new_y="TOP")
        
        pdf.set_font("Helvetica", "", 8.5)
        pdf.set_text_color(15, 23, 42)
        pdf.cell(60, 5.5, str(val2)[:34], new_x="LMARGIN", new_y="NEXT")

    pdf.ln(2)

    # ── SECTION 2: 30-Day Clinical & Seizure Overview (Stat Cards) ──
    pdf.section_heading("2. 30-Day Clinical Snapshot & Key Metrics", "[M]")
    
    card_y = pdf.get_y()
    card_w = 43.5
    gap = 2.5
    
    sz_30d = str(getattr(stats, "total_seizures_past_30_days", 0))
    sz_days = str(getattr(stats, "days_since_last_seizure", "N/A")) if getattr(stats, "days_since_last_seizure", None) is not None else "None"
    med_adh = f"{getattr(stats, 'medication_adherence_percent', 0.0)}%"
    streak_val = f"{getattr(stats, 'medication_streak', 0)} Days"

    pdf.draw_stat_card(14, card_y, card_w, 16, "30-Day Seizures", sz_30d, "Total Recorded")
    pdf.draw_stat_card(14 + (card_w + gap) * 1, card_y, card_w, 16, "Seizure-Free", sz_days, "Consecutive Days")
    pdf.draw_stat_card(14 + (card_w + gap) * 2, card_y, card_w, 16, "Med Adherence", med_adh, "Past 30 Days")
    pdf.draw_stat_card(14 + (card_w + gap) * 3, card_y, card_w, 16, "Med Streak", streak_val, "No Missed Doses")
    
    pdf.set_y(card_y + 19)

    # ── SECTION 3: Recent Seizure Events Log ──
    pdf.section_heading("3. Recent Seizure Episode History", "[S]")
    
    if recent_seizures:
        # Table Header
        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(51, 65, 85)
        pdf.cell(38, 6, "Date / Time (UTC)", border=1, fill=True, new_x="RIGHT", new_y="TOP")
        pdf.cell(24, 6, "Duration", border=1, fill=True, new_x="RIGHT", new_y="TOP")
        pdf.cell(36, 6, "Seizure Type", border=1, fill=True, new_x="RIGHT", new_y="TOP")
        pdf.cell(42, 6, "Pre-Ictal Auras", border=1, fill=True, new_x="RIGHT", new_y="TOP")
        pdf.cell(42, 6, "Triggers / Notes", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")

        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_text_color(15, 23, 42)
        for sz in recent_seizures[:5]:
            occ = getattr(sz, "occurred_at", None)
            occ_str = occ.strftime("%Y-%m-%d %H:%M") if occ else "N/A"
            dur_str = f"{getattr(sz, 'duration_seconds', 0)} sec"
            type_str = getattr(sz, "seizure_type", "General") or "General"
            aura_str = getattr(sz, "auras_felt", "None reported") or "None"
            notes_str = getattr(sz, "notes", "None") or "None"

            pdf.cell(38, 5.5, occ_str, border=1, new_x="RIGHT", new_y="TOP")
            pdf.cell(24, 5.5, dur_str, border=1, new_x="RIGHT", new_y="TOP")
            pdf.cell(36, 5.5, type_str[:22], border=1, new_x="RIGHT", new_y="TOP")
            pdf.cell(42, 5.5, aura_str[:26], border=1, new_x="RIGHT", new_y="TOP")
            pdf.cell(42, 5.5, notes_str[:26], border=1, new_x="LMARGIN", new_y="NEXT")
    else:
        pdf.set_font("Helvetica", "I", 8.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(0, 6, "No manual seizure episodes recorded in the selected period.", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(2)

    # ── SECTION 4: Active Medical Prescriptions ──
    pdf.section_heading("4. Active Medication Prescriptions & Schedule", "[Rx]")
    
    if active_medications:
        pdf.set_fill_color(241, 245, 249)
        pdf.set_font("Helvetica", "B", 8)
        pdf.set_text_color(51, 65, 85)
        pdf.cell(56, 6, "Medication Name", border=1, fill=True, new_x="RIGHT", new_y="TOP")
        pdf.cell(32, 6, "Dosage", border=1, fill=True, new_x="RIGHT", new_y="TOP")
        pdf.cell(44, 6, "Frequency / Timing", border=1, fill=True, new_x="RIGHT", new_y="TOP")
        pdf.cell(50, 6, "Clinical Instructions / Notes", border=1, fill=True, new_x="LMARGIN", new_y="NEXT")

        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(15, 23, 42)
        for med in active_medications:
            m_name = getattr(med, "name", "Unknown")
            m_dosage = getattr(med, "dosage", "N/A")
            m_freq = f"{getattr(med, 'frequency', 'Daily')} ({getattr(med, 'intake_timing', 'Standard') or 'Standard'})"
            m_notes = getattr(med, "notes", "Take as directed") or "Take as directed"

            pdf.cell(56, 5.5, m_name[:32], border=1, new_x="RIGHT", new_y="TOP")
            pdf.cell(32, 5.5, m_dosage[:18], border=1, new_x="RIGHT", new_y="TOP")
            pdf.cell(44, 5.5, m_freq[:26], border=1, new_x="RIGHT", new_y="TOP")
            pdf.cell(50, 5.5, m_notes[:30], border=1, new_x="LMARGIN", new_y="NEXT")
    else:
        pdf.set_font("Helvetica", "I", 8.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(0, 6, "No active medication prescriptions logged.", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(2)

    # ── SECTION 5: AI EEG Diagnostics & Neural Detections (If available) ──
    if latest_eeg_session or latest_prediction:
        pdf.section_heading("5. Neural EEG AI Diagnostic Evaluation", "[EEG]")
        
        eeg_fname = getattr(latest_eeg_session, "original_filename", "Uploaded EEG") if latest_eeg_session else "Latest Recording"
        eeg_date = getattr(latest_eeg_session, "created_at", datetime.now(timezone.utc)).strftime("%Y-%m-%d %H:%M UTC") if latest_eeg_session else "N/A"
        pred_class = getattr(latest_prediction, "predicted_class", "normal") if latest_prediction else "normal"
        conf = getattr(latest_prediction, "confidence_score", 0.95) if latest_prediction else 0.95
        
        is_ictal = pred_class.lower() == "seizure"
        status_text = "EPILEPTIFORM / SEIZURE PATTERN DETECTED" if is_ictal else "NON-ICTAL / NORMAL EEG BACKGROUND"
        
        fill_rgb = (254, 242, 242) if is_ictal else (240, 253, 244)
        draw_rgb = (239, 68, 68) if is_ictal else (34, 197, 94)
        text_rgb = (185, 28, 28) if is_ictal else (21, 128, 61)
        
        pdf.set_fill_color(*fill_rgb)
        pdf.set_draw_color(*draw_rgb)
        pdf.rect(14, pdf.get_y(), 182, 14, "DF")
        
        pdf.set_xy(17, pdf.get_y() + 2)
        pdf.set_font("Helvetica", "B", 8.5)
        pdf.set_text_color(*text_rgb)
        pdf.cell(100, 4, f"NEURAL AI CLASSIFICATION: {status_text}", new_x="RIGHT", new_y="TOP")
        
        pdf.set_font("Helvetica", "", 7.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(78, 4, f"Session File: {eeg_fname} ({eeg_date})", align="R", new_x="LMARGIN", new_y="NEXT")
        
        pdf.set_xy(17, pdf.get_y() + 1)
        pdf.set_font("Helvetica", "", 8)
        pdf.set_text_color(51, 65, 85)
        conf_str = f"Model Confidence: {conf * 100:.1f}%  |  Architecture: Phase22 Universal Router + Frozen CNN"
        pdf.cell(0, 4, conf_str, new_x="LMARGIN", new_y="NEXT")
        
        pdf.ln(5)

    # ── SECTION 6: Lifestyle, Sleep & Trigger Analytics ──
    pdf.section_heading("6. Lifestyle Trends, Sleep Architecture & Triggers", "[L]")
    
    sleep_hrs = f"{getattr(stats, 'avg_sleep_hours', 0.0)} hrs/night"
    stress_lvl = f"{getattr(stats, 'avg_stress_level', 'N/A')}/5" if getattr(stats, "avg_stress_level", None) is not None else "N/A"
    top_triggers = ", ".join(getattr(stats, "most_frequent_triggers", [])) if getattr(stats, "most_frequent_triggers", None) else "None logged"
    recent_auras = ", ".join(getattr(stats, "recent_auras", [])) if getattr(stats, "recent_auras", None) else "None reported"

    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(45, 5, "- Average Sleep Duration:", new_x="RIGHT", new_y="TOP")
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(45, 5, sleep_hrs, new_x="RIGHT", new_y="TOP")

    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(45, 5, "- Average Stress Level:", new_x="RIGHT", new_y="TOP")
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(47, 5, stress_lvl, new_x="LMARGIN", new_y="NEXT")

    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(45, 5, "- Top Recorded Triggers:", new_x="RIGHT", new_y="TOP")
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(45, 5, top_triggers[:28], new_x="RIGHT", new_y="TOP")

    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(45, 5, "- Recent Pre-Ictal Auras:", new_x="RIGHT", new_y="TOP")
    pdf.set_font("Helvetica", "", 8.5)
    pdf.set_text_color(15, 23, 42)
    pdf.cell(47, 5, recent_auras[:28], new_x="LMARGIN", new_y="NEXT")

    pdf.ln(2)

    # ── SECTION 7: Active AI Clinical Recommendations ──
    pdf.section_heading("7. Active Clinical Recommendations & Guidance", "[AI]")
    
    if recommendations:
        for rec in recommendations[:3]:
            title = getattr(rec, "title", "Guidance") or "Guidance"
            body = getattr(rec, "body", "") or ""
            
            pdf.set_font("Helvetica", "B", 8.5)
            pdf.set_text_color(15, 118, 110) # Teal
            pdf.cell(0, 5, f"* {title}", new_x="LMARGIN", new_y="NEXT")
            
            pdf.set_font("Helvetica", "", 8)
            pdf.set_text_color(51, 65, 85)
            # Safe multi-line print
            clean_body = body.replace("\n", " ")[:240]
            pdf.multi_cell(182, 4.5, f"  {clean_body}", new_x="LMARGIN", new_y="NEXT")
            pdf.ln(1)
    else:
        pdf.set_font("Helvetica", "I", 8.5)
        pdf.set_text_color(100, 116, 139)
        pdf.cell(0, 6, "No active recommendations generated.", new_x="LMARGIN", new_y="NEXT")

    pdf.ln(3)

    # ── SECTION 8: Clinician Review & Sign-Off Block ──
    pdf.set_draw_color(203, 213, 225)
    pdf.set_fill_color(248, 250, 252)
    sign_y = pdf.get_y()
    
    # If near bottom of page, add page break
    if sign_y > 240:
        pdf.add_page()
        sign_y = pdf.get_y()
        
    pdf.rect(14, sign_y, 182, 22, "DF")
    pdf.set_xy(17, sign_y + 2)
    pdf.set_font("Helvetica", "B", 8)
    pdf.set_text_color(71, 85, 105)
    pdf.cell(90, 4, "TREATING NEUROLOGIST / PHYSICIAN REVIEW:", new_x="RIGHT", new_y="TOP")
    pdf.cell(89, 4, "SIGNATURE & CLINICAL STAMP:", new_x="LMARGIN", new_y="NEXT")
    
    pdf.set_xy(17, sign_y + 8)
    pdf.set_font("Helvetica", "", 7.5)
    pdf.set_text_color(148, 163, 184)
    pdf.cell(90, 10, "Doctor Name: __________________________   Date: _________", new_x="RIGHT", new_y="TOP")
    pdf.cell(89, 10, "Signature: ____________________________", new_x="LMARGIN", new_y="NEXT")

    return bytes(pdf.output())
