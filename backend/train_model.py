"""
FILE 1: Model training
- Data load karta hai (data/crop_data.csv). Agar file nahi hai to synthetic data bana deta hai.
- Linear Regression model train karta hai (yield in tonnes/hectare predict karta hai)
- Model ko model/crop_model.pkl me pickle karke save karta hai

Run:  python train_model.py
"""
import os
import pickle
import numpy as np
import pandas as pd
from sklearn.compose import ColumnTransformer
from sklearn.linear_model import LinearRegression
from sklearn.metrics import mean_absolute_error, r2_score
from sklearn.model_selection import train_test_split
from sklearn.pipeline import Pipeline
from sklearn.preprocessing import OneHotEncoder, StandardScaler

BASE_DIR = os.path.dirname(os.path.abspath(__file__))
DATA_PATH = os.path.join(BASE_DIR, "data", "crop_data.csv")
MODEL_PATH = os.path.join(BASE_DIR, "model", "crop_model.pkl")

CAT_FEATURES = ["crop", "soil"]
NUM_FEATURES = ["rainfall", "temperature", "humidity", "nitrogen", "phosphorus", "potassium", "ph"]
TARGET = "yield_t_ha"

# Har feature ki valid range (API validation + frontend sliders me use hoti hai)
FEATURE_RANGES = {
    "rainfall":    {"min": 300, "max": 2000, "default": 900,  "unit": "mm"},
    "temperature": {"min": 12,  "max": 40,   "default": 26,   "unit": "°C"},
    "humidity":    {"min": 30,  "max": 95,   "default": 65,   "unit": "%"},
    "nitrogen":    {"min": 20,  "max": 160,  "default": 80,   "unit": "kg/ha"},
    "phosphorus":  {"min": 10,  "max": 80,   "default": 40,   "unit": "kg/ha"},
    "potassium":   {"min": 10,  "max": 80,   "default": 40,   "unit": "kg/ha"},
    "ph":          {"min": 4.5, "max": 8.5,  "default": 6.5,  "unit": "pH"},
}


def generate_synthetic_data(n=4000, seed=42):
    """Demo ke liye data. Real project me apna Kaggle/Govt dataset data/crop_data.csv me rakhein
    (columns: crop, soil, rainfall, temperature, humidity, nitrogen, phosphorus, potassium, ph, yield_t_ha)."""
    rng = np.random.default_rng(seed)
    base = {"Rice": 4.0, "Wheat": 3.4, "Maize": 5.2, "Cotton": 2.2, "Soybean": 2.6, "Chickpea": 1.6}
    soil_bonus = {"Loamy": 0.6, "Black": 0.4, "Clay": 0.1, "Red": -0.2, "Sandy": -0.5}

    df = pd.DataFrame({
        "crop": rng.choice(list(base), n),
        "soil": rng.choice(list(soil_bonus), n),
    })
    for col in NUM_FEATURES:
        r = FEATURE_RANGES[col]
        df[col] = rng.uniform(r["min"], r["max"], n).round(1)

    y = (
        df["crop"].map(base) + df["soil"].map(soil_bonus)
        + 0.0011 * df["rainfall"]
        - 0.004 * (df["temperature"] - 26) ** 2
        + 0.008 * df["humidity"]
        + 0.012 * df["nitrogen"]
        + 0.006 * df["phosphorus"]
        + 0.005 * df["potassium"]
        - 0.25 * (df["ph"] - 6.5).abs()
        + rng.normal(0, 0.35, n)
    )
    df[TARGET] = y.clip(lower=0.2).round(2)
    return df


def main():
    os.makedirs(os.path.dirname(DATA_PATH), exist_ok=True)
    os.makedirs(os.path.dirname(MODEL_PATH), exist_ok=True)

    if os.path.exists(DATA_PATH):
        df = pd.read_csv(DATA_PATH)
        print(f"Dataset loaded: {DATA_PATH}")
    else:
        df = generate_synthetic_data()
        df.to_csv(DATA_PATH, index=False)
        print(f"Synthetic dataset created: {DATA_PATH}")

    X, y = df[CAT_FEATURES + NUM_FEATURES], df[TARGET]
    X_train, X_test, y_train, y_test = train_test_split(X, y, test_size=0.2, random_state=42)

    pipeline = Pipeline([
        ("prep", ColumnTransformer([
            ("cat", OneHotEncoder(handle_unknown="ignore"), CAT_FEATURES),
            ("num", StandardScaler(), NUM_FEATURES),
        ])),
        ("model", LinearRegression()),
    ])
    pipeline.fit(X_train, y_train)

    pred = pipeline.predict(X_test)
    r2, mae = r2_score(y_test, pred), mean_absolute_error(y_test, pred)
    print(f"R2 score: {r2:.3f} | MAE: {mae:.3f} t/ha")

    artifact = {
        "pipeline": pipeline,
        "crops": sorted(df["crop"].unique().tolist()),
        "soils": sorted(df["soil"].unique().tolist()),
        "ranges": FEATURE_RANGES,
        "crop_avg_yield": df.groupby("crop")[TARGET].mean().round(2).to_dict(),
        "metrics": {"r2": round(r2, 3), "mae": round(mae, 3)},
    }
    with open(MODEL_PATH, "wb") as f:
        pickle.dump(artifact, f)
    print(f"Model saved: {MODEL_PATH}")


if __name__ == "__main__":
    main()
