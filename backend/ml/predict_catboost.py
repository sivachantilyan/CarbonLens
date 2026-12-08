"""CarbonLens 2.0 — Real CatBoost Inference Worker & CLI.

Loads backend/ml_models/catboost_carbon_v1.cbm using CatBoostRegressor.load_model()
and evaluates real tree predictions plus exact per-prediction Shapley feature
contributions (Pool + type='ShapValues').

Supports:
  - Persistent stdin/stdout JSON-lines worker mode (`--worker`) for sub-20ms calls
  - Single-shot stdin JSON mode (default)
"""

from __future__ import annotations

import json
import sys
from pathlib import Path

from catboost import CatBoostRegressor, Pool

BACKEND_DIR = Path(__file__).resolve().parent.parent
MODELS_DIR = BACKEND_DIR / "ml_models"
CBM_MODEL_PATH = MODELS_DIR / "catboost_carbon_v1.cbm"

FEATURE_NAMES = [
    "total_bytes",
    "page_weight_mb",
    "image_bytes",
    "image_share_ratio",
    "script_bytes",
    "script_share_ratio",
    "style_bytes",
    "style_share_ratio",
    "font_bytes",
    "other_bytes",
    "total_requests",
    "third_party_requests",
    "third_party_ratio",
    "image_count",
    "script_count",
    "style_count",
    "font_count",
    "ttfb_ms",
    "dom_content_loaded_ms",
    "page_load_time_ms",
    "is_green_host",
]


def load_model() -> CatBoostRegressor:
    if not CBM_MODEL_PATH.exists():
        raise FileNotFoundError(f"Missing CatBoost binary artifact: {CBM_MODEL_PATH}")
    model = CatBoostRegressor()
    model.load_model(str(CBM_MODEL_PATH))
    return model


def infer_one(model: CatBoostRegressor, features: dict) -> dict:
    vector = [float(features.get(name) or 0.0) for name in FEATURE_NAMES]
    pool = Pool([vector])

    raw_pred = float(model.predict(pool)[0])
    predicted_co2 = round(max(0.0001, raw_pred), 4)

    shap_row = model.get_feature_importance(data=pool, type="ShapValues")[0]
    shap_values = [round(float(shap_row[i]), 6) for i in range(len(FEATURE_NAMES))]
    expected_base = round(float(shap_row[-1]), 6)

    return {
        "predictedCo2Grams": predicted_co2,
        "rawPredictedCo2Grams": round(raw_pred, 6),
        "shapValues": shap_values,
        "shapBaseValue": expected_base,
    }


def main() -> None:
    model = load_model()

    if "--worker" in sys.argv:
        # Flush line-by-line responses cleanly for persistent Node.js IPC
        for raw_line in sys.stdin:
            line = raw_line.strip()
            if not line:
                continue
            try:
                payload = json.loads(line)
                req_id = payload.get("reqId")
                result = infer_one(model, payload.get("features") or {})
                sys.stdout.write(json.dumps({"reqId": req_id, "ok": True, "result": result}) + "\n")
            except Exception as exc:
                req_id = None
                try:
                    req_id = json.loads(line).get("reqId")
                except Exception:
                    pass
                sys.stdout.write(json.dumps({"reqId": req_id, "ok": False, "error": str(exc)}) + "\n")
            sys.stdout.flush()
    else:
        payload = json.loads(sys.stdin.read() or "{}")
        result = infer_one(model, payload.get("features") or payload)
        sys.stdout.write(json.dumps(result) + "\n")
        sys.stdout.flush()


if __name__ == "__main__":
    main()
