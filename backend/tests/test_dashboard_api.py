import pytest

def test_get_patient_dashboard(client, auth_headers):
    headers = auth_headers("patient_dash@example.com")
    
    response = client.get("/api/v1/dashboard", headers=headers)
    assert response.status_code == 200, response.text
    
    data = response.json()
    assert "total_seizures_past_30_days" in data
    assert "medication_streak" in data
    assert "avg_sleep_hours" in data
    assert "medication_adherence_percent" in data
    assert "recommendations" in data


def test_export_dashboard_pdf(client, auth_headers):
    headers = auth_headers("patient_pdf_export@example.com")
    
    response = client.get("/api/v1/dashboard/export-pdf", headers=headers)
    assert response.status_code == 200, response.text
    assert response.headers["content-type"] == "application/pdf"
    assert "attachment; filename=EpiCare_Clinical_Report_" in response.headers["content-disposition"]
    assert response.content.startswith(b"%PDF-")
    assert len(response.content) > 1000
