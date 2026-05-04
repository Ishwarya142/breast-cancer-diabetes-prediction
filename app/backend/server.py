"""
AI Clinical Copilot - Backend
FastAPI + MongoDB + scikit-learn + SHAP + Claude Sonnet 4.5
Models: Diabetes, Breast Cancer, Heart Disease, Hypertension
Plus: object storage scan uploads (mocked analysis), audit log
"""
import os
import uuid
import logging
import asyncio
from pathlib import Path
from datetime import datetime, timezone, timedelta
from typing import List, Optional, Dict, Any, Literal

import numpy as np
import pandas as pd
import jwt
import bcrypt
import requests
from fastapi import (
    FastAPI, APIRouter, HTTPException, Depends, status,
    UploadFile, File, Form, Header, Query, Response,
)
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from dotenv import load_dotenv
from starlette.middleware.cors import CORSMiddleware
from motor.motor_asyncio import AsyncIOMotorClient
from pydantic import BaseModel, Field, EmailStr, ConfigDict, ValidationError
from sklearn.datasets import load_breast_cancer
from sklearn.ensemble import RandomForestClassifier
from sklearn.model_selection import train_test_split
import shap
from emergentintegrations.llm.chat import LlmChat, UserMessage

# ----------------------------------------------------------------------------
# Setup
# ----------------------------------------------------------------------------
ROOT_DIR = Path(__file__).parent
load_dotenv(ROOT_DIR / ".env")

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s - %(name)s - %(levelname)s - %(message)s",
)
logger = logging.getLogger("clinical-copilot")

mongo_url = os.environ["MONGO_URL"]
mongo_client = AsyncIOMotorClient(mongo_url)
db = mongo_client[os.environ["DB_NAME"]]

JWT_SECRET = os.environ["JWT_SECRET"]
JWT_ALGORITHM = os.environ.get("JWT_ALGORITHM", "HS256")
JWT_EXP_HOURS = int(os.environ.get("JWT_EXP_HOURS", "72"))

EMERGENT_LLM_KEY = os.environ["EMERGENT_LLM_KEY"]

# Object storage
STORAGE_URL = "https://integrations.emergentagent.com/objstore/api/v1/storage"
APP_NAME = "clinical-copilot"
_storage_key: Optional[str] = None


def init_storage() -> Optional[str]:
    global _storage_key
    if _storage_key:
        return _storage_key
    try:
        resp = requests.post(
            f"{STORAGE_URL}/init",
            json={"emergent_key": EMERGENT_LLM_KEY},
            timeout=30,
        )
        resp.raise_for_status()
        _storage_key = resp.json()["storage_key"]
        logger.info("Object storage initialized")
        return _storage_key
    except Exception as e:
        logger.error("Object storage init failed: %s", e)
        return None


def storage_put(path: str, data: bytes, content_type: str) -> Dict[str, Any]:
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage unavailable")
    resp = requests.put(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key, "Content-Type": content_type},
        data=data,
        timeout=120,
    )
    resp.raise_for_status()
    return resp.json()


def storage_get(path: str):
    key = init_storage()
    if not key:
        raise HTTPException(status_code=503, detail="Storage unavailable")
    resp = requests.get(
        f"{STORAGE_URL}/objects/{path}",
        headers={"X-Storage-Key": key},
        timeout=60,
    )
    resp.raise_for_status()
    return resp.content, resp.headers.get("Content-Type", "application/octet-stream")


# ----------------------------------------------------------------------------
# ML datasets / models
# ----------------------------------------------------------------------------
DIABETES_FEATURES = [
    "Pregnancies", "Glucose", "BloodPressure", "SkinThickness",
    "Insulin", "BMI", "DiabetesPedigreeFunction", "Age",
]
CANCER_FEATURES = [
    "radius_mean", "texture_mean", "perimeter_mean", "area_mean",
    "smoothness_mean", "compactness_mean", "concavity_mean",
    "concave_points_mean", "symmetry_mean", "fractal_dimension_mean",
]
HEART_FEATURES = [
    "Age", "Sex", "ChestPainType", "RestingBP", "Cholesterol",
    "FastingBS", "MaxHR", "ExerciseAngina", "Oldpeak",
]
HTN_FEATURES = [
    "Age", "BMI", "SystolicBP", "DiastolicBP", "SaltIntake",
    "StressLevel", "Smoking", "FamilyHistory", "ExerciseMinutes",
]


def _build_pima_like_dataset(n: int = 1500, seed: int = 42) -> pd.DataFrame:
    rng = np.random.default_rng(seed)
    pregnancies = rng.integers(0, 13, size=n)
    glucose = rng.normal(120, 32, size=n).clip(60, 220)
    blood_pressure = rng.normal(72, 12, size=n).clip(40, 130)
    skin_thickness = rng.normal(20, 10, size=n).clip(0, 60)
    insulin = rng.normal(80, 60, size=n).clip(0, 600)
    bmi = rng.normal(31, 7, size=n).clip(15, 60)
    pedigree = rng.gamma(2.0, 0.25, size=n).clip(0.05, 2.5)
    age = rng.integers(21, 80, size=n)
    logit = (
        -2.4
        + 0.045 * (glucose - 117)
        + 0.110 * (bmi - 32)
        + 0.040 * (age - 33)
        + 1.10 * (pedigree - 0.47)
        + 0.018 * (blood_pressure - 72)
        + 0.13 * pregnancies
        + 0.0020 * (insulin - 80)
        + rng.normal(0, 0.55, size=n)
    )
    probs = 1.0 / (1.0 + np.exp(-logit))
    outcome = (rng.random(n) < probs).astype(int)
    return pd.DataFrame({
        "Pregnancies": pregnancies, "Glucose": glucose.round(1),
        "BloodPressure": blood_pressure.round(1), "SkinThickness": skin_thickness.round(1),
        "Insulin": insulin.round(1), "BMI": bmi.round(2),
        "DiabetesPedigreeFunction": pedigree.round(3), "Age": age, "Outcome": outcome,
    })


def _build_heart_dataset(n: int = 1500, seed: int = 7) -> pd.DataFrame:
    """Synthetic Cleveland-style heart disease dataset."""
    rng = np.random.default_rng(seed)
    age = rng.integers(29, 78, size=n)
    sex = rng.integers(0, 2, size=n)  # 1 = male (higher risk)
    cp = rng.integers(0, 4, size=n)   # chest pain type 0-3 (3 = asymptomatic, highest)
    rest_bp = rng.normal(132, 18, size=n).clip(80, 220)
    chol = rng.normal(245, 50, size=n).clip(120, 600)
    fbs = (rng.random(n) < 0.15).astype(int)  # fasting blood sugar > 120
    max_hr = rng.normal(149, 23, size=n).clip(70, 210)
    ex_ang = (rng.random(n) < 0.32).astype(int)
    oldpeak = rng.gamma(1.2, 0.9, size=n).clip(0, 6.5)

    logit = (
        -1.6
        + 0.05 * (age - 54)
        + 0.65 * sex
        + 0.55 * cp
        + 0.018 * (rest_bp - 130)
        + 0.008 * (chol - 245)
        + 0.55 * fbs
        - 0.035 * (max_hr - 150)
        + 1.30 * ex_ang
        + 0.55 * oldpeak
        + rng.normal(0, 0.35, size=n)
    )
    probs = 1.0 / (1.0 + np.exp(-logit))
    outcome = (rng.random(n) < probs).astype(int)
    return pd.DataFrame({
        "Age": age, "Sex": sex, "ChestPainType": cp,
        "RestingBP": rest_bp.round(1), "Cholesterol": chol.round(1),
        "FastingBS": fbs, "MaxHR": max_hr.round(1),
        "ExerciseAngina": ex_ang, "Oldpeak": oldpeak.round(2),
        "Outcome": outcome,
    })


def _build_htn_dataset(n: int = 1500, seed: int = 11) -> pd.DataFrame:
    """Synthetic hypertension dataset with realistic clinical relationships."""
    rng = np.random.default_rng(seed)
    age = rng.integers(20, 85, size=n)
    bmi = rng.normal(27, 5.5, size=n).clip(15, 55)
    sbp = rng.normal(128, 18, size=n).clip(85, 210)
    dbp = rng.normal(82, 12, size=n).clip(50, 130)
    salt = rng.gamma(2.0, 1.6, size=n).clip(1.0, 16.0)  # g/day
    stress = rng.integers(1, 11, size=n)  # 1-10
    smoking = (rng.random(n) < 0.22).astype(int)
    family_hx = (rng.random(n) < 0.28).astype(int)
    exercise = rng.gamma(1.4, 60, size=n).clip(0, 600)  # min/week

    logit = (
        -2.2
        + 0.032 * (age - 45)
        + 0.085 * (bmi - 25)
        + 0.045 * (sbp - 130)
        + 0.038 * (dbp - 82)
        + 0.16 * (salt - 5)
        + 0.10 * (stress - 5)
        + 0.55 * smoking
        + 0.65 * family_hx
        - 0.0035 * (exercise - 150)
        + rng.normal(0, 0.5, size=n)
    )
    probs = 1.0 / (1.0 + np.exp(-logit))
    outcome = (rng.random(n) < probs).astype(int)
    return pd.DataFrame({
        "Age": age, "BMI": bmi.round(2),
        "SystolicBP": sbp.round(1), "DiastolicBP": dbp.round(1),
        "SaltIntake": salt.round(2), "StressLevel": stress,
        "Smoking": smoking, "FamilyHistory": family_hx,
        "ExerciseMinutes": exercise.round(1), "Outcome": outcome,
    })


class ModelBundle:
    def __init__(self, model, explainer, features, accuracy, feature_means):
        self.model = model
        self.explainer = explainer
        self.features = features
        self.accuracy = accuracy
        self.feature_means = feature_means


def _train_from_df(df: pd.DataFrame, features: List[str], label: str) -> ModelBundle:
    X = df[features].values
    y = df["Outcome"].values
    X_train, X_test, y_train, y_test = train_test_split(
        X, y, test_size=0.2, random_state=42, stratify=y
    )
    clf = RandomForestClassifier(
        n_estimators=200, max_depth=8, min_samples_split=5,
        random_state=42, n_jobs=1,
    )
    clf.fit(X_train, y_train)
    acc = float(clf.score(X_test, y_test))
    explainer = shap.TreeExplainer(clf)
    means = {f: float(np.mean(X[:, i])) for i, f in enumerate(features)}
    logger.info("%s model trained. Accuracy=%.3f", label, acc)
    return ModelBundle(clf, explainer, features, acc, means)


def _train_diabetes() -> ModelBundle:
    return _train_from_df(_build_pima_like_dataset(), DIABETES_FEATURES, "Diabetes")


def _train_cancer() -> ModelBundle:
    data = load_breast_cancer(as_frame=True)
    df = data.frame.copy()
    sklearn_cols = [
        "mean radius", "mean texture", "mean perimeter", "mean area",
        "mean smoothness", "mean compactness", "mean concavity",
        "mean concave points", "mean symmetry", "mean fractal dimension",
    ]
    df = df.rename(columns=dict(zip(sklearn_cols, CANCER_FEATURES)))
    df["Outcome"] = (df["target"].values == 0).astype(int)  # 1 = malignant
    return _train_from_df(df, CANCER_FEATURES, "Breast Cancer")


def _train_heart() -> ModelBundle:
    return _train_from_df(_build_heart_dataset(), HEART_FEATURES, "Heart Disease")


def _train_htn() -> ModelBundle:
    return _train_from_df(_build_htn_dataset(), HTN_FEATURES, "Hypertension")


MODELS: Dict[str, ModelBundle] = {}


def _ensure_models():
    if "diabetes" not in MODELS:
        MODELS["diabetes"] = _train_diabetes()
    if "cancer" not in MODELS:
        MODELS["cancer"] = _train_cancer()
    if "heart" not in MODELS:
        MODELS["heart"] = _train_heart()
    if "hypertension" not in MODELS:
        MODELS["hypertension"] = _train_htn()


# ----------------------------------------------------------------------------
# Auth
# ----------------------------------------------------------------------------
security = HTTPBearer()


def hash_password(pw: str) -> str:
    return bcrypt.hashpw(pw.encode("utf-8"), bcrypt.gensalt()).decode("utf-8")


def verify_password(pw: str, hashed: str) -> bool:
    return bcrypt.checkpw(pw.encode("utf-8"), hashed.encode("utf-8"))


def create_token(user_id: str, email: str) -> str:
    payload = {
        "sub": user_id,
        "email": email,
        "iat": datetime.now(timezone.utc),
        "exp": datetime.now(timezone.utc) + timedelta(hours=JWT_EXP_HOURS),
    }
    return jwt.encode(payload, JWT_SECRET, algorithm=JWT_ALGORITHM)


def _decode_token(token: str) -> Dict[str, Any]:
    try:
        return jwt.decode(token, JWT_SECRET, algorithms=[JWT_ALGORITHM])
    except jwt.ExpiredSignatureError:
        raise HTTPException(status_code=401, detail="Token expired")
    except jwt.InvalidTokenError:
        raise HTTPException(status_code=401, detail="Invalid token")


async def get_current_user(
    creds: HTTPAuthorizationCredentials = Depends(security),
) -> Dict[str, Any]:
    payload = _decode_token(creds.credentials)
    user = await db.users.find_one(
        {"id": payload["sub"]}, {"_id": 0, "password_hash": 0}
    )
    if not user:
        raise HTTPException(status_code=401, detail="User not found")
    return user


# ----------------------------------------------------------------------------
# Audit log helper
# ----------------------------------------------------------------------------
async def log_audit(
    user_id: str,
    action: str,
    target_type: Optional[str] = None,
    target_id: Optional[str] = None,
    metadata: Optional[Dict[str, Any]] = None,
):
    doc = {
        "id": str(uuid.uuid4()),
        "user_id": user_id,
        "action": action,
        "target_type": target_type,
        "target_id": target_id,
        "metadata": metadata or {},
        "timestamp": datetime.now(timezone.utc).isoformat(),
    }
    try:
        await db.audit_logs.insert_one(doc)
    except Exception as e:
        logger.warning("audit log insert failed: %s", e)


# ----------------------------------------------------------------------------
# Pydantic schemas
# ----------------------------------------------------------------------------
class RegisterIn(BaseModel):
    email: EmailStr
    password: str = Field(min_length=6, max_length=128)
    name: str = Field(min_length=1, max_length=120)
    role: Literal["doctor", "patient"] = "doctor"


class LoginIn(BaseModel):
    email: EmailStr
    password: str


class UserOut(BaseModel):
    id: str
    email: EmailStr
    name: str
    role: str
    created_at: str


class AuthOut(BaseModel):
    token: str
    user: UserOut


class DiabetesInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    Pregnancies: float = Field(ge=0, le=20)
    Glucose: float = Field(ge=0, le=400)
    BloodPressure: float = Field(ge=0, le=250)
    SkinThickness: float = Field(ge=0, le=120)
    Insulin: float = Field(ge=0, le=900)
    BMI: float = Field(ge=10, le=80)
    DiabetesPedigreeFunction: float = Field(ge=0, le=3)
    Age: float = Field(ge=1, le=120)


class CancerInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    radius_mean: float = Field(ge=0, le=50)
    texture_mean: float = Field(ge=0, le=50)
    perimeter_mean: float = Field(ge=0, le=300)
    area_mean: float = Field(ge=0, le=3000)
    smoothness_mean: float = Field(ge=0, le=1)
    compactness_mean: float = Field(ge=0, le=1)
    concavity_mean: float = Field(ge=0, le=1)
    concave_points_mean: float = Field(ge=0, le=1)
    symmetry_mean: float = Field(ge=0, le=1)
    fractal_dimension_mean: float = Field(ge=0, le=1)


class HeartInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    Age: float = Field(ge=1, le=120)
    Sex: float = Field(ge=0, le=1)
    ChestPainType: float = Field(ge=0, le=3)
    RestingBP: float = Field(ge=50, le=260)
    Cholesterol: float = Field(ge=80, le=700)
    FastingBS: float = Field(ge=0, le=1)
    MaxHR: float = Field(ge=40, le=240)
    ExerciseAngina: float = Field(ge=0, le=1)
    Oldpeak: float = Field(ge=0, le=10)


class HTNInput(BaseModel):
    model_config = ConfigDict(extra="forbid")
    Age: float = Field(ge=1, le=120)
    BMI: float = Field(ge=10, le=80)
    SystolicBP: float = Field(ge=60, le=260)
    DiastolicBP: float = Field(ge=40, le=160)
    SaltIntake: float = Field(ge=0, le=30)
    StressLevel: float = Field(ge=1, le=10)
    Smoking: float = Field(ge=0, le=1)
    FamilyHistory: float = Field(ge=0, le=1)
    ExerciseMinutes: float = Field(ge=0, le=2000)


SCHEMA_VALIDATORS = {
    "diabetes": DiabetesInput,
    "cancer": CancerInput,
    "heart": HeartInput,
    "hypertension": HTNInput,
}


class PredictIn(BaseModel):
    disease: Literal["diabetes", "cancer", "heart", "hypertension"]
    patient_name: Optional[str] = Field(default=None, max_length=120)
    patient_age: Optional[int] = Field(default=None, ge=0, le=120)
    patient_sex: Optional[Literal["male", "female", "other"]] = None
    notes: Optional[str] = Field(default=None, max_length=2000)
    data: Dict[str, float]


class ShapItem(BaseModel):
    feature: str
    value: float
    impact: float
    direction: Literal["increases_risk", "decreases_risk"]


class PredictOut(BaseModel):
    id: str
    disease: str
    prediction: str
    label: int
    probability: float
    risk_level: Literal["low", "moderate", "high"]
    base_value: float
    shap: List[ShapItem]
    feature_means: Dict[str, float]
    inputs: Dict[str, float]
    model_accuracy: float
    created_at: str


class ReportIn(BaseModel):
    prediction_id: str
    mode: Literal["doctor", "patient"]


class ReportOut(BaseModel):
    prediction_id: str
    mode: str
    report: str
    generated_at: str


# ----------------------------------------------------------------------------
# Helpers
# ----------------------------------------------------------------------------
def _risk_level(prob: float) -> str:
    if prob >= 0.66:
        return "high"
    if prob >= 0.33:
        return "moderate"
    return "low"


def _run_prediction(disease: str, inputs: Dict[str, float]) -> Dict[str, Any]:
    bundle = MODELS[disease]
    feats = bundle.features
    missing = [f for f in feats if f not in inputs]
    if missing:
        raise HTTPException(status_code=422, detail=f"Missing fields: {missing}")
    x = np.array([[float(inputs[f]) for f in feats]])

    proba = bundle.model.predict_proba(x)[0]
    pos_prob = float(proba[1])
    label = int(pos_prob >= 0.5)

    shap_out = bundle.explainer.shap_values(x)
    if isinstance(shap_out, list):
        sv = shap_out[1][0]
        base = float(bundle.explainer.expected_value[1])
    else:
        arr = np.asarray(shap_out)
        if arr.ndim == 3:
            sv = arr[0, :, 1]
            base = float(np.asarray(bundle.explainer.expected_value)[1])
        elif arr.ndim == 2:
            sv = arr[0]
            ev = bundle.explainer.expected_value
            base = float(ev[1] if hasattr(ev, "__len__") else ev)
        else:
            sv = arr
            base = float(bundle.explainer.expected_value)

    shap_items = []
    for i, f in enumerate(feats):
        impact = float(sv[i])
        shap_items.append({
            "feature": f, "value": float(inputs[f]), "impact": impact,
            "direction": "increases_risk" if impact >= 0 else "decreases_risk",
        })
    shap_items.sort(key=lambda r: abs(r["impact"]), reverse=True)

    return {
        "prediction": "Positive" if label == 1 else "Negative",
        "label": label, "probability": pos_prob,
        "risk_level": _risk_level(pos_prob), "base_value": base,
        "shap": shap_items, "feature_means": bundle.feature_means,
        "model_accuracy": bundle.accuracy,
    }


DISEASE_LABEL = {
    "diabetes": "diabetes",
    "cancer": "breast cancer",
    "heart": "heart disease",
    "hypertension": "hypertension",
}


def _doctor_prompt(disease: str, result: Dict[str, Any], inputs: Dict[str, float]) -> str:
    top = result["shap"][:5]
    bullets = "\n".join([
        f"- {x['feature']}: value={x['value']}, SHAP impact={x['impact']:+.4f} "
        f"({'increases risk' if x['impact'] >= 0 else 'decreases risk'})"
        for x in top
    ])
    return f"""Disease: {DISEASE_LABEL.get(disease, disease).upper()}
Model probability of positive: {result['probability']:.3f}
Predicted label: {result['prediction']}
Risk level: {result['risk_level']}
Model baseline (E[f(x)]): {result['base_value']:.3f}
Model holdout accuracy: {result['model_accuracy']:.3f}

Patient inputs:
{chr(10).join(f"- {k}: {v}" for k, v in inputs.items())}

Top SHAP feature contributions (toward Positive):
{bullets}

TASK:
Write a concise clinical decision support note (max ~220 words) for a physician.
Structure with clear sections:
1) Summary: prediction, probability, risk level.
2) Feature impact analysis: interpret the top SHAP contributors clinically.
3) Differential considerations & recommended next investigations.
4) Caveats: emphasize this is a decision SUPPORT tool, not a diagnosis.
Use precise medical terminology. Return plain text, no markdown headers like ##."""


def _patient_prompt(disease: str, result: Dict[str, Any], inputs: Dict[str, float]) -> str:
    top = result["shap"][:3]
    friendly = "\n".join([f"- {x['feature']} = {x['value']}" for x in top])
    return f"""Disease being screened: {DISEASE_LABEL.get(disease, disease)}
Estimated risk score: {result['probability']:.0%}
Risk level: {result['risk_level']}
Predicted result: {result['prediction']}

Most influential numbers from your inputs:
{friendly}

TASK:
Write a calm, supportive explanation for the PATIENT (max ~180 words).
- Use simple, plain language. Avoid medical jargon.
- Do NOT diagnose. Frame the result as a screening signal, not a verdict.
- Briefly explain what the risk level means.
- Suggest 3 practical next steps (e.g., consult a doctor, lifestyle adjustments).
- End with a reassuring sentence.
Return plain text, no markdown headers."""


async def _llm_report(mode: str, disease: str, result: Dict[str, Any], inputs: Dict[str, float]) -> str:
    system = (
        "You are a careful clinical AI assistant. You never produce a definitive diagnosis. "
        "You always remind users this is decision support, not medical advice."
    )
    prompt = _doctor_prompt(disease, result, inputs) if mode == "doctor" else _patient_prompt(disease, result, inputs)
    chat = LlmChat(
        api_key=EMERGENT_LLM_KEY,
        session_id=f"report-{uuid.uuid4()}",
        system_message=system,
    ).with_model("anthropic", "claude-sonnet-4-5-20250929")
    response = await chat.send_message(UserMessage(text=prompt))
    return str(response).strip()


# ----------------------------------------------------------------------------
# FastAPI
# ----------------------------------------------------------------------------
app = FastAPI(title="AI Clinical Copilot")
api = APIRouter(prefix="/api")


@app.on_event("startup")
async def _startup():
    await asyncio.to_thread(_ensure_models)
    logger.info("Models ready: %s", list(MODELS.keys()))
    init_storage()


@app.on_event("shutdown")
async def _shutdown():
    mongo_client.close()


@api.get("/")
async def root():
    return {"service": "AI Clinical Copilot", "status": "ok"}


@api.get("/health")
async def health():
    return {
        "status": "ok",
        "models": {
            k: {"features": v.features, "accuracy": v.accuracy}
            for k, v in MODELS.items()
        },
        "storage": "ok" if _storage_key else "uninit",
    }


# -------------------- Auth --------------------
@api.post("/auth/register", response_model=AuthOut)
async def register(payload: RegisterIn):
    existing = await db.users.find_one({"email": payload.email.lower()})
    if existing:
        raise HTTPException(status_code=400, detail="Email already registered")
    user_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "id": user_id, "email": payload.email.lower(),
        "name": payload.name, "role": payload.role,
        "password_hash": hash_password(payload.password), "created_at": now,
    }
    await db.users.insert_one(doc)
    token = create_token(user_id, payload.email.lower())
    await log_audit(user_id, "user_registered")
    return AuthOut(
        token=token,
        user=UserOut(
            id=user_id, email=payload.email.lower(),
            name=payload.name, role=payload.role, created_at=now,
        ),
    )


@api.post("/auth/login", response_model=AuthOut)
async def login(payload: LoginIn):
    user = await db.users.find_one({"email": payload.email.lower()})
    if not user or not verify_password(payload.password, user["password_hash"]):
        raise HTTPException(status_code=401, detail="Invalid email or password")
    token = create_token(user["id"], user["email"])
    await log_audit(user["id"], "user_login")
    return AuthOut(
        token=token,
        user=UserOut(
            id=user["id"], email=user["email"], name=user["name"],
            role=user["role"], created_at=user["created_at"],
        ),
    )


@api.get("/auth/me", response_model=UserOut)
async def me(user: Dict[str, Any] = Depends(get_current_user)):
    return UserOut(**user)


# -------------------- Predictions --------------------
@api.post("/predict", response_model=PredictOut)
async def predict(
    body: PredictIn,
    user: Dict[str, Any] = Depends(get_current_user),
):
    if body.disease not in MODELS:
        raise HTTPException(status_code=400, detail="Unsupported disease")
    validator = SCHEMA_VALIDATORS.get(body.disease)
    try:
        validator(**body.data)
    except ValidationError as e:
        raise HTTPException(status_code=422, detail=e.errors())

    result = await asyncio.to_thread(_run_prediction, body.disease, body.data)

    pid = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    doc = {
        "id": pid, "user_id": user["id"], "disease": body.disease,
        "patient_name": body.patient_name, "patient_age": body.patient_age,
        "patient_sex": body.patient_sex, "notes": body.notes,
        "inputs": body.data, "prediction": result["prediction"],
        "label": result["label"], "probability": result["probability"],
        "risk_level": result["risk_level"], "base_value": result["base_value"],
        "shap": result["shap"], "feature_means": result["feature_means"],
        "model_accuracy": result["model_accuracy"], "created_at": now,
        "reports": {}, "scans": [],
    }
    await db.predictions.insert_one(doc)
    await log_audit(
        user["id"], "prediction_created", "prediction", pid,
        {"disease": body.disease, "probability": result["probability"],
         "risk_level": result["risk_level"]},
    )

    return PredictOut(
        id=pid, disease=body.disease, prediction=result["prediction"],
        label=result["label"], probability=result["probability"],
        risk_level=result["risk_level"], base_value=result["base_value"],
        shap=[ShapItem(**s) for s in result["shap"]],
        feature_means=result["feature_means"], inputs=body.data,
        model_accuracy=result["model_accuracy"], created_at=now,
    )


@api.get("/predictions")
async def list_predictions(user: Dict[str, Any] = Depends(get_current_user)):
    items = await db.predictions.find(
        {"user_id": user["id"]},
        {"_id": 0, "shap": 0, "feature_means": 0, "reports": 0, "scans": 0},
    ).sort("created_at", -1).to_list(500)
    return {"items": items}


@api.get("/predictions/{prediction_id}")
async def get_prediction(
    prediction_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
):
    doc = await db.predictions.find_one(
        {"id": prediction_id, "user_id": user["id"]},
        {"_id": 0},
    )
    if not doc:
        raise HTTPException(status_code=404, detail="Prediction not found")
    await log_audit(user["id"], "prediction_viewed", "prediction", prediction_id)
    return doc


@api.delete("/predictions/{prediction_id}")
async def delete_prediction(
    prediction_id: str,
    user: Dict[str, Any] = Depends(get_current_user),
):
    res = await db.predictions.delete_one({"id": prediction_id, "user_id": user["id"]})
    if res.deleted_count == 0:
        raise HTTPException(status_code=404, detail="Prediction not found")
    await log_audit(user["id"], "prediction_deleted", "prediction", prediction_id)
    return {"deleted": True}


# -------------------- Compare --------------------
@api.get("/compare")
async def compare(
    a: str = Query(...),
    b: str = Query(...),
    user: Dict[str, Any] = Depends(get_current_user),
):
    docs = await db.predictions.find(
        {"id": {"$in": [a, b]}, "user_id": user["id"]},
        {"_id": 0},
    ).to_list(2)
    if len(docs) != 2:
        raise HTTPException(status_code=404, detail="One or both predictions not found")
    by_id = {d["id"]: d for d in docs}
    if a not in by_id or b not in by_id:
        raise HTTPException(status_code=404, detail="One or both predictions not found")
    await log_audit(user["id"], "predictions_compared", "prediction", f"{a}+{b}")
    return {"a": by_id[a], "b": by_id[b]}


# -------------------- LLM report --------------------
@api.post("/generate-report", response_model=ReportOut)
async def generate_report(
    body: ReportIn,
    user: Dict[str, Any] = Depends(get_current_user),
):
    pred = await db.predictions.find_one(
        {"id": body.prediction_id, "user_id": user["id"]},
        {"_id": 0},
    )
    if not pred:
        raise HTTPException(status_code=404, detail="Prediction not found")

    cached = (pred.get("reports") or {}).get(body.mode)
    if cached:
        return ReportOut(
            prediction_id=body.prediction_id, mode=body.mode,
            report=cached["text"], generated_at=cached["generated_at"],
        )

    result = {
        "prediction": pred["prediction"], "probability": pred["probability"],
        "risk_level": pred["risk_level"], "base_value": pred["base_value"],
        "shap": pred["shap"], "model_accuracy": pred["model_accuracy"],
    }
    try:
        text = await _llm_report(body.mode, pred["disease"], result, pred["inputs"])
    except Exception as e:
        logger.exception("LLM call failed")
        raise HTTPException(status_code=502, detail=f"LLM error: {e}")

    now = datetime.now(timezone.utc).isoformat()
    await db.predictions.update_one(
        {"id": body.prediction_id, "user_id": user["id"]},
        {"$set": {f"reports.{body.mode}": {"text": text, "generated_at": now}}},
    )
    await log_audit(
        user["id"], "report_generated", "prediction", body.prediction_id,
        {"mode": body.mode},
    )
    return ReportOut(
        prediction_id=body.prediction_id, mode=body.mode,
        report=text, generated_at=now,
    )


# -------------------- Scan upload (object storage + MOCKED analysis) --------------------
ALLOWED_IMAGE_TYPES = {"image/jpeg", "image/png", "image/webp"}
MAX_SCAN_BYTES = 10 * 1024 * 1024  # 10 MB


def _mock_scan_analysis(disease: str, filename: str, size_bytes: int) -> Dict[str, Any]:
    """Deterministic mocked analysis output based on filename hash so demos look real."""
    h = abs(hash(filename + str(size_bytes))) % 10_000
    confidence = 0.55 + (h % 4000) / 10_000.0  # 0.55 - 0.95
    findings_pool = {
        "cancer": [
            "Irregular margin detected in upper-outer quadrant",
            "Density estimated as ACR-C (heterogeneously dense)",
            "No clustered microcalcifications observed",
            "Architectural distortion: low likelihood",
        ],
        "diabetes": [
            "Retinal microaneurysms: borderline",
            "Optic disc cup-to-disc ratio nominal",
            "Dot hemorrhages: not detected",
            "Hard exudates: minimal scattering",
        ],
        "heart": [
            "Cardiac silhouette within normal limits",
            "No acute pulmonary congestion",
            "Aortic knob unremarkable",
        ],
        "hypertension": [
            "Vascular contour grossly normal",
            "Cardiomegaly: not evident",
        ],
    }
    findings = findings_pool.get(disease, ["No notable findings on automated screen"])
    # take 2-3 deterministic items
    take = 2 + (h % 2)
    findings = findings[:take]
    return {
        "model": "mock-vision-v0",
        "confidence": round(confidence, 3),
        "findings": findings,
        "note": "MOCK analysis — image stored, but no real CNN model is run yet.",
    }


@api.post("/scans/upload")
async def upload_scan(
    prediction_id: str = Form(...),
    file: UploadFile = File(...),
    user: Dict[str, Any] = Depends(get_current_user),
):
    pred = await db.predictions.find_one(
        {"id": prediction_id, "user_id": user["id"]}, {"_id": 0, "disease": 1, "id": 1},
    )
    if not pred:
        raise HTTPException(status_code=404, detail="Prediction not found")

    content_type = (file.content_type or "").lower()
    if content_type not in ALLOWED_IMAGE_TYPES:
        raise HTTPException(status_code=415, detail="Only JPG/PNG/WebP scans are accepted")

    data = await file.read()
    if len(data) > MAX_SCAN_BYTES:
        raise HTTPException(status_code=413, detail="Scan exceeds 10 MB limit")
    if not data:
        raise HTTPException(status_code=400, detail="Empty file")

    ext = (file.filename or "scan").rsplit(".", 1)[-1].lower() or "bin"
    ext = ext if ext.isalnum() and len(ext) <= 5 else "bin"
    storage_path = f"{APP_NAME}/scans/{user['id']}/{uuid.uuid4()}.{ext}"

    try:
        result = storage_put(storage_path, data, content_type)
    except HTTPException:
        raise
    except Exception as e:
        logger.exception("storage_put failed")
        raise HTTPException(status_code=502, detail=f"Storage error: {e}")

    analysis = _mock_scan_analysis(pred["disease"], file.filename or "scan", len(data))

    scan_id = str(uuid.uuid4())
    now = datetime.now(timezone.utc).isoformat()
    scan_doc = {
        "id": scan_id,
        "storage_path": result["path"],
        "filename": file.filename,
        "content_type": content_type,
        "size": len(data),
        "uploaded_at": now,
        "analysis": analysis,
    }
    await db.predictions.update_one(
        {"id": prediction_id, "user_id": user["id"]},
        {"$push": {"scans": scan_doc}},
    )
    await log_audit(
        user["id"], "scan_uploaded", "prediction", prediction_id,
        {"scan_id": scan_id, "size": len(data)},
    )
    return scan_doc


@api.get("/scans/{scan_id}")
async def download_scan(
    scan_id: str,
    authorization: Optional[str] = Header(None),
    auth: Optional[str] = Query(None),
):
    """Image src cannot send Authorization header — accept token via ?auth=<jwt>."""
    token: Optional[str] = None
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1]
    elif auth:
        token = auth
    if not token:
        raise HTTPException(status_code=401, detail="Missing token")
    payload = _decode_token(token)
    user_id = payload["sub"]

    pred = await db.predictions.find_one(
        {"user_id": user_id, "scans.id": scan_id},
        {"_id": 0, "scans": 1},
    )
    if not pred:
        raise HTTPException(status_code=404, detail="Scan not found")
    scan = next((s for s in (pred.get("scans") or []) if s["id"] == scan_id), None)
    if not scan:
        raise HTTPException(status_code=404, detail="Scan not found")

    try:
        data, ct = storage_get(scan["storage_path"])
    except Exception as e:
        logger.exception("storage_get failed")
        raise HTTPException(status_code=502, detail=f"Storage error: {e}")
    return Response(content=data, media_type=scan.get("content_type") or ct)


# -------------------- Audit log --------------------
@api.get("/audit-logs")
async def list_audit_logs(
    user: Dict[str, Any] = Depends(get_current_user),
    limit: int = Query(100, ge=1, le=500),
):
    items = await db.audit_logs.find(
        {"user_id": user["id"]}, {"_id": 0},
    ).sort("timestamp", -1).to_list(limit)
    return {"items": items}


# -------------------- Schema metadata --------------------
SCHEMA_META = {
    "diabetes": {
        "disease": "diabetes",
        "title": "Diabetes risk",
        "fields": [
            {"name": "Pregnancies", "label": "Pregnancies", "min": 0, "max": 20, "step": 1, "default": 1, "unit": "count"},
            {"name": "Glucose", "label": "Glucose", "min": 0, "max": 300, "step": 1, "default": 120, "unit": "mg/dL"},
            {"name": "BloodPressure", "label": "Blood Pressure (Diastolic)", "min": 0, "max": 200, "step": 1, "default": 72, "unit": "mm Hg"},
            {"name": "SkinThickness", "label": "Skin Thickness", "min": 0, "max": 99, "step": 1, "default": 20, "unit": "mm"},
            {"name": "Insulin", "label": "Insulin (2-hr serum)", "min": 0, "max": 900, "step": 1, "default": 79, "unit": "µU/mL"},
            {"name": "BMI", "label": "BMI", "min": 10, "max": 70, "step": 0.1, "default": 28.5, "unit": "kg/m²"},
            {"name": "DiabetesPedigreeFunction", "label": "Pedigree Function", "min": 0.05, "max": 2.5, "step": 0.01, "default": 0.45, "unit": "score"},
            {"name": "Age", "label": "Age", "min": 1, "max": 120, "step": 1, "default": 35, "unit": "years"},
        ],
    },
    "cancer": {
        "disease": "cancer",
        "title": "Breast cancer risk",
        "fields": [
            {"name": "radius_mean", "label": "Radius (mean)", "min": 5, "max": 30, "step": 0.1, "default": 14.0, "unit": "mm"},
            {"name": "texture_mean", "label": "Texture (mean)", "min": 5, "max": 40, "step": 0.1, "default": 19.0, "unit": "—"},
            {"name": "perimeter_mean", "label": "Perimeter (mean)", "min": 40, "max": 200, "step": 0.1, "default": 92.0, "unit": "mm"},
            {"name": "area_mean", "label": "Area (mean)", "min": 100, "max": 2500, "step": 1, "default": 655, "unit": "mm²"},
            {"name": "smoothness_mean", "label": "Smoothness (mean)", "min": 0.05, "max": 0.20, "step": 0.001, "default": 0.096, "unit": "—"},
            {"name": "compactness_mean", "label": "Compactness (mean)", "min": 0.01, "max": 0.40, "step": 0.001, "default": 0.104, "unit": "—"},
            {"name": "concavity_mean", "label": "Concavity (mean)", "min": 0.0, "max": 0.50, "step": 0.001, "default": 0.089, "unit": "—"},
            {"name": "concave_points_mean", "label": "Concave Points (mean)", "min": 0.0, "max": 0.25, "step": 0.001, "default": 0.048, "unit": "—"},
            {"name": "symmetry_mean", "label": "Symmetry (mean)", "min": 0.10, "max": 0.35, "step": 0.001, "default": 0.181, "unit": "—"},
            {"name": "fractal_dimension_mean", "label": "Fractal Dimension (mean)", "min": 0.04, "max": 0.10, "step": 0.001, "default": 0.063, "unit": "—"},
        ],
    },
    "heart": {
        "disease": "heart",
        "title": "Heart disease risk",
        "fields": [
            {"name": "Age", "label": "Age", "min": 1, "max": 120, "step": 1, "default": 54, "unit": "years"},
            {"name": "Sex", "label": "Sex (1=male, 0=female)", "min": 0, "max": 1, "step": 1, "default": 1, "unit": "—"},
            {"name": "ChestPainType", "label": "Chest Pain Type (0–3)", "min": 0, "max": 3, "step": 1, "default": 1, "unit": "—"},
            {"name": "RestingBP", "label": "Resting Blood Pressure", "min": 50, "max": 250, "step": 1, "default": 132, "unit": "mm Hg"},
            {"name": "Cholesterol", "label": "Cholesterol", "min": 80, "max": 600, "step": 1, "default": 246, "unit": "mg/dL"},
            {"name": "FastingBS", "label": "Fasting BS > 120 (1=yes)", "min": 0, "max": 1, "step": 1, "default": 0, "unit": "—"},
            {"name": "MaxHR", "label": "Max Heart Rate", "min": 40, "max": 230, "step": 1, "default": 149, "unit": "bpm"},
            {"name": "ExerciseAngina", "label": "Exercise-Induced Angina (1=yes)", "min": 0, "max": 1, "step": 1, "default": 0, "unit": "—"},
            {"name": "Oldpeak", "label": "ST Depression (Oldpeak)", "min": 0, "max": 7, "step": 0.1, "default": 1.0, "unit": "mm"},
        ],
    },
    "hypertension": {
        "disease": "hypertension",
        "title": "Hypertension risk",
        "fields": [
            {"name": "Age", "label": "Age", "min": 1, "max": 120, "step": 1, "default": 45, "unit": "years"},
            {"name": "BMI", "label": "BMI", "min": 10, "max": 70, "step": 0.1, "default": 27.0, "unit": "kg/m²"},
            {"name": "SystolicBP", "label": "Systolic BP", "min": 60, "max": 250, "step": 1, "default": 128, "unit": "mm Hg"},
            {"name": "DiastolicBP", "label": "Diastolic BP", "min": 40, "max": 150, "step": 1, "default": 82, "unit": "mm Hg"},
            {"name": "SaltIntake", "label": "Salt Intake", "min": 0, "max": 25, "step": 0.1, "default": 5.0, "unit": "g/day"},
            {"name": "StressLevel", "label": "Stress Level (1–10)", "min": 1, "max": 10, "step": 1, "default": 5, "unit": "scale"},
            {"name": "Smoking", "label": "Smoker (1=yes)", "min": 0, "max": 1, "step": 1, "default": 0, "unit": "—"},
            {"name": "FamilyHistory", "label": "Family History (1=yes)", "min": 0, "max": 1, "step": 1, "default": 0, "unit": "—"},
            {"name": "ExerciseMinutes", "label": "Exercise per week", "min": 0, "max": 1500, "step": 10, "default": 120, "unit": "minutes"},
        ],
    },
}


@api.get("/schema/{disease}")
async def get_schema(disease: str):
    if disease not in SCHEMA_META:
        raise HTTPException(status_code=404, detail="Unknown disease")
    return SCHEMA_META[disease]


@api.get("/diseases")
async def list_diseases():
    return {
        "items": [
            {"id": k, "title": v["title"], "fields_count": len(v["fields"])}
            for k, v in SCHEMA_META.items()
        ]
    }


# Mount router
app.include_router(api)

app.add_middleware(
    CORSMiddleware,
    allow_credentials=True,
    allow_origins=os.environ.get("CORS_ORIGINS", "*").split(","),
    allow_methods=["*"],
    allow_headers=["*"],
)
