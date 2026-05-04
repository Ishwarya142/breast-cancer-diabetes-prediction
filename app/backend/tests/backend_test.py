"""
AI Clinical Copilot — Backend regression tests.
Covers: health, schema, auth (register/login/me), predictions (CRUD + auth),
validation, ownership isolation, LLM report (live + cache).
"""
import os
import time
import uuid
import pytest
import requests

BASE_URL = os.environ.get("REACT_APP_BACKEND_URL", "https://explainable-health-1.preview.emergentagent.com").rstrip("/")
API = f"{BASE_URL}/api"

DEMO_EMAIL = "demo@clinic.com"
DEMO_PASSWORD = "demo123"


# -------------------- Fixtures --------------------
@pytest.fixture(scope="session")
def session():
    s = requests.Session()
    s.headers.update({"Content-Type": "application/json"})
    return s


@pytest.fixture(scope="session")
def demo_token(session):
    r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
    if r.status_code != 200:
        # try register on the fly if missing
        session.post(f"{API}/auth/register", json={
            "email": DEMO_EMAIL, "password": DEMO_PASSWORD, "name": "Dr. Demo", "role": "doctor"
        })
        r = session.post(f"{API}/auth/login", json={"email": DEMO_EMAIL, "password": DEMO_PASSWORD})
    assert r.status_code == 200, r.text
    return r.json()["token"]


@pytest.fixture(scope="session")
def demo_headers(demo_token):
    return {"Authorization": f"Bearer {demo_token}", "Content-Type": "application/json"}


@pytest.fixture(scope="session")
def fresh_user(session):
    email = f"test_user_{uuid.uuid4().hex[:8]}@example.com"
    pwd = "Pass1234!"
    r = session.post(f"{API}/auth/register", json={
        "email": email, "password": pwd, "name": "Test User", "role": "doctor"
    })
    assert r.status_code == 200, r.text
    data = r.json()
    return {"email": email, "password": pwd, "token": data["token"], "user": data["user"]}


# -------------------- Health & Schema --------------------
class TestHealth:
    def test_health(self, session):
        r = session.get(f"{API}/health")
        assert r.status_code == 200
        data = r.json()
        assert data["status"] == "ok"
        assert "diabetes" in data["models"]
        assert "cancer" in data["models"]
        assert len(data["models"]["diabetes"]["features"]) == 8
        assert len(data["models"]["cancer"]["features"]) == 10
        assert data["models"]["diabetes"]["accuracy"] > 0.6
        assert data["models"]["cancer"]["accuracy"] > 0.85

    def test_schema_diabetes(self, session):
        r = session.get(f"{API}/schema/diabetes")
        assert r.status_code == 200
        data = r.json()
        assert data["disease"] == "diabetes"
        assert len(data["fields"]) == 8
        names = {f["name"] for f in data["fields"]}
        assert "Glucose" in names and "BMI" in names

    def test_schema_cancer(self, session):
        r = session.get(f"{API}/schema/cancer")
        assert r.status_code == 200
        assert len(r.json()["fields"]) == 10

    def test_schema_unknown(self, session):
        r = session.get(f"{API}/schema/foo")
        assert r.status_code == 404


# -------------------- Auth --------------------
class TestAuth:
    def test_register_login_me(self, session, fresh_user):
        # me with token
        r = session.get(f"{API}/auth/me",
                        headers={"Authorization": f"Bearer {fresh_user['token']}"})
        assert r.status_code == 200
        assert r.json()["email"] == fresh_user["email"]

    def test_register_duplicate(self, session, fresh_user):
        r = session.post(f"{API}/auth/register", json={
            "email": fresh_user["email"], "password": "Pass1234!",
            "name": "Dup", "role": "doctor"
        })
        assert r.status_code == 400

    def test_login_invalid_password(self, session, fresh_user):
        r = session.post(f"{API}/auth/login",
                         json={"email": fresh_user["email"], "password": "wrong"})
        assert r.status_code == 401

    def test_me_no_token(self, session):
        r = requests.get(f"{API}/auth/me")
        assert r.status_code in (401, 403)

    def test_me_invalid_token(self, session):
        r = requests.get(f"{API}/auth/me", headers={"Authorization": "Bearer junk.token.value"})
        assert r.status_code == 401


# -------------------- Predict --------------------
class TestPredict:
    def test_predict_requires_auth(self, session):
        r = requests.post(f"{API}/predict", json={"disease": "diabetes", "data": {}})
        assert r.status_code in (401, 403)

    def test_diabetes_positive(self, session, demo_headers):
        payload = {
            "disease": "diabetes",
            "data": {
                "Pregnancies": 6, "Glucose": 160, "BloodPressure": 85,
                "SkinThickness": 30, "Insulin": 150, "BMI": 34.0,
                "DiabetesPedigreeFunction": 0.9, "Age": 52,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=demo_headers)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["prediction"] == "Positive"
        assert data["probability"] > 0.5
        # Glucose should be among top 3 SHAP drivers (top driver per spec)
        top3 = [s["feature"] for s in data["shap"][:3]]
        assert "Glucose" in top3

    def test_diabetes_negative(self, session, demo_headers):
        payload = {
            "disease": "diabetes",
            "data": {
                "Pregnancies": 0, "Glucose": 85, "BloodPressure": 65,
                "SkinThickness": 15, "Insulin": 60, "BMI": 22.0,
                "DiabetesPedigreeFunction": 0.2, "Age": 24,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=demo_headers)
        assert r.status_code == 200
        data = r.json()
        assert data["prediction"] == "Negative"
        assert data["probability"] < 0.5

    def test_cancer_positive(self, session, demo_headers):
        payload = {
            "disease": "cancer",
            "data": {
                "radius_mean": 22.0, "texture_mean": 25.0, "perimeter_mean": 145.0,
                "area_mean": 1500.0, "smoothness_mean": 0.12, "compactness_mean": 0.30,
                "concavity_mean": 0.35, "concave_points_mean": 0.18,
                "symmetry_mean": 0.25, "fractal_dimension_mean": 0.075,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=demo_headers)
        assert r.status_code == 200
        data = r.json()
        assert data["prediction"] == "Positive"
        assert data["probability"] > 0.5

    def test_cancer_negative(self, session, demo_headers):
        payload = {
            "disease": "cancer",
            "data": {
                "radius_mean": 11.0, "texture_mean": 14.0, "perimeter_mean": 70.0,
                "area_mean": 380.0, "smoothness_mean": 0.085, "compactness_mean": 0.06,
                "concavity_mean": 0.03, "concave_points_mean": 0.02,
                "symmetry_mean": 0.16, "fractal_dimension_mean": 0.06,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=demo_headers)
        assert r.status_code == 200
        data = r.json()
        assert data["prediction"] == "Negative"
        assert data["probability"] < 0.5

    def test_predict_invalid_missing(self, session, demo_headers):
        r = session.post(f"{API}/predict",
                         json={"disease": "diabetes", "data": {"Glucose": 100}},
                         headers=demo_headers)
        assert r.status_code == 422

    def test_predict_out_of_range(self, session, demo_headers):
        payload = {
            "disease": "diabetes",
            "data": {
                "Pregnancies": 0, "Glucose": 9999, "BloodPressure": 65,
                "SkinThickness": 15, "Insulin": 60, "BMI": 22.0,
                "DiabetesPedigreeFunction": 0.2, "Age": 24,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=demo_headers)
        assert r.status_code == 422


# -------------------- Predictions list/get/delete + ownership --------------------
class TestPredictionsCRUD:
    def test_list_and_get(self, session, demo_headers):
        # ensure at least one prediction exists for this user
        payload = {
            "disease": "diabetes",
            "patient_name": "TEST_Patient",
            "data": {
                "Pregnancies": 2, "Glucose": 130, "BloodPressure": 75,
                "SkinThickness": 22, "Insulin": 90, "BMI": 30.0,
                "DiabetesPedigreeFunction": 0.5, "Age": 40,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=demo_headers)
        assert r.status_code == 200
        pid = r.json()["id"]

        r = session.get(f"{API}/predictions", headers=demo_headers)
        assert r.status_code == 200
        items = r.json()["items"]
        assert any(it["id"] == pid for it in items)

        r = session.get(f"{API}/predictions/{pid}", headers=demo_headers)
        assert r.status_code == 200
        full = r.json()
        assert "shap" in full and "inputs" in full
        assert full["disease"] == "diabetes"

    def test_get_other_user_404(self, session, demo_headers, fresh_user):
        # Create a prediction as fresh_user
        h = {"Authorization": f"Bearer {fresh_user['token']}", "Content-Type": "application/json"}
        payload = {
            "disease": "diabetes",
            "data": {
                "Pregnancies": 1, "Glucose": 110, "BloodPressure": 70,
                "SkinThickness": 18, "Insulin": 70, "BMI": 25.0,
                "DiabetesPedigreeFunction": 0.3, "Age": 30,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=h)
        assert r.status_code == 200
        pid = r.json()["id"]
        # Demo user must NOT be able to see it
        r2 = session.get(f"{API}/predictions/{pid}", headers=demo_headers)
        assert r2.status_code == 404

    def test_delete_owner_and_non_owner(self, session, demo_headers, fresh_user):
        h = {"Authorization": f"Bearer {fresh_user['token']}", "Content-Type": "application/json"}
        payload = {
            "disease": "cancer",
            "data": {
                "radius_mean": 12.0, "texture_mean": 15.0, "perimeter_mean": 75.0,
                "area_mean": 420.0, "smoothness_mean": 0.09, "compactness_mean": 0.07,
                "concavity_mean": 0.04, "concave_points_mean": 0.03,
                "symmetry_mean": 0.17, "fractal_dimension_mean": 0.06,
            },
        }
        r = session.post(f"{API}/predict", json=payload, headers=h)
        pid = r.json()["id"]

        # Non-owner delete -> 404
        r = session.delete(f"{API}/predictions/{pid}", headers=demo_headers)
        assert r.status_code == 404

        # Owner delete -> 200
        r = session.delete(f"{API}/predictions/{pid}", headers=h)
        assert r.status_code == 200
        # Confirm gone
        r = session.get(f"{API}/predictions/{pid}", headers=h)
        assert r.status_code == 404


# -------------------- LLM report (live + cache) --------------------
class TestReports:
    @pytest.fixture(scope="class")
    def prediction_id(self, demo_headers):
        s = requests.Session()
        payload = {
            "disease": "diabetes",
            "data": {
                "Pregnancies": 4, "Glucose": 155, "BloodPressure": 80,
                "SkinThickness": 28, "Insulin": 130, "BMI": 33.0,
                "DiabetesPedigreeFunction": 0.7, "Age": 50,
            },
        }
        r = s.post(f"{API}/predict", json=payload, headers=demo_headers)
        assert r.status_code == 200
        return r.json()["id"]

    def test_doctor_report(self, demo_headers, prediction_id):
        s = requests.Session()
        r = s.post(f"{API}/generate-report",
                   json={"prediction_id": prediction_id, "mode": "doctor"},
                   headers=demo_headers, timeout=60)
        assert r.status_code == 200, r.text
        data = r.json()
        assert data["mode"] == "doctor"
        assert isinstance(data["report"], str) and len(data["report"]) > 100

    def test_doctor_report_cached(self, demo_headers, prediction_id):
        s = requests.Session()
        t0 = time.time()
        r1 = s.post(f"{API}/generate-report",
                    json={"prediction_id": prediction_id, "mode": "doctor"},
                    headers=demo_headers, timeout=60)
        d1 = time.time() - t0
        t0 = time.time()
        r2 = s.post(f"{API}/generate-report",
                    json={"prediction_id": prediction_id, "mode": "doctor"},
                    headers=demo_headers, timeout=60)
        d2 = time.time() - t0
        assert r1.status_code == 200 and r2.status_code == 200
        # same content
        assert r1.json()["report"] == r2.json()["report"]
        # cached should be much faster (allow generous slack)
        assert d2 < max(2.0, d1)

    def test_patient_report(self, demo_headers, prediction_id):
        s = requests.Session()
        r = s.post(f"{API}/generate-report",
                   json={"prediction_id": prediction_id, "mode": "patient"},
                   headers=demo_headers, timeout=60)
        assert r.status_code == 200
        assert r.json()["mode"] == "patient"
        assert len(r.json()["report"]) > 50
