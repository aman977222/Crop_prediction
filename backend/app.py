"""
FILE 2: Flask API
- model/crop_model.pkl load karta hai
- GET  /api/options  -> dropdown values, ranges, model accuracy
- POST /api/predict  -> user inputs lekar yield prediction return karta hai
- Frontend (../frontend) bhi yahi se serve hota hai

Run:  python app.py   ->  http://127.0.0.1:5000
"""
import os
import pickle
import pandas as pd
from flask import Flask, jsonify, request, send_from_directory
from flask_cors import CORS

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT_DIR = os.path.dirname(BASE_DIR)
MODEL_PATH = os.path.join(BASE_DIR, "model", "crop_model.pkl")
FRONTEND_DIR = os.path.join(ROOT_DIR, "frontend")

app = Flask(__name__, static_folder=FRONTEND_DIR, static_url_path="/frontend")
CORS(app)

if not os.path.exists(MODEL_PATH):
    raise SystemExit("Model nahi mila. Pehle `python train_model.py` chalayein.")
with open(MODEL_PATH, "rb") as f:
    art = pickle.load(f)

pipeline = art["pipeline"]
NUM_FIELDS = list(art["ranges"].keys())


@app.route("/")
def home():
    return send_from_directory(ROOT_DIR, "index.html")


@app.route("/api/options")
def options():
    return jsonify({
        "crops": art["crops"],
        "soils": art["soils"],
        "ranges": art["ranges"],
        "metrics": art["metrics"],
    })


@app.route("/api/predict", methods=["POST"])
def predict():
    data = request.get_json(silent=True) or {}

    if data.get("crop") not in art["crops"]:
        return jsonify({"error": "Please select a valid crop."}), 400
    if data.get("soil") not in art["soils"]:
        return jsonify({"error": "Please select a valid soil type."}), 400

    row = {"crop": data["crop"], "soil": data["soil"]}
    for field in NUM_FIELDS:
        rng = art["ranges"][field]
        try:
            value = float(data.get(field))
        except (TypeError, ValueError):
            return jsonify({"error": f"{field.capitalize()} must be a number."}), 400
        if not rng["min"] <= value <= rng["max"]:
            return jsonify({"error": f"{field.capitalize()} must be between {rng['min']} and {rng['max']} {rng['unit']}."}), 400
        row[field] = value

    try:
        area = float(data.get("area") or 1)
        if area <= 0:
            raise ValueError
    except ValueError:
        return jsonify({"error": "Area must be greater than 0 hectares."}), 400

    predicted = max(0.0, float(pipeline.predict(pd.DataFrame([row]))[0]))
    average = art["crop_avg_yield"][data["crop"]]

    return jsonify({
        "crop": data["crop"],
        "yield_per_ha": round(predicted, 2),
        "total_production": round(predicted * area, 2),
        "area": area,
        "crop_average": average,
        "difference_pct": round((predicted - average) / average * 100, 1),
    })


if __name__ == "__main__":
    app.run(debug=True, port=5000)
