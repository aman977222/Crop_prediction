// Flask server chal raha ho to API use hoga; GitHub Pages / static hosting / file:// par built-in model_data.js use hoga.
const API = location.protocol === "file:" ? "http://127.0.0.1:5000" : "";
let useApi = false;

const LABELS = {
  rainfall: "Rainfall", temperature: "Average temperature", humidity: "Humidity",
  nitrogen: "Nitrogen (N)", phosphorus: "Phosphorus (P)", potassium: "Potassium (K)", ph: "Soil pH",
};
const GROUPS = { weatherSliders: ["rainfall", "temperature", "humidity"], soilSliders: ["nitrogen", "phosphorus", "potassium", "ph"] };

const $ = (id) => document.getElementById(id);
const form = $("predictForm");

function fillSelect(el, items) {
  el.innerHTML = items.map((i) => `<option value="${i}">${i}</option>`).join("");
}

function buildSlider(name, r) {
  const step = name === "ph" ? 0.1 : 1;
  const wrap = document.createElement("div");
  wrap.className = "slider";
  wrap.innerHTML = `
    <div class="head"><label for="${name}">${LABELS[name]}</label><output id="${name}Out"></output></div>
    <input type="range" id="${name}" name="${name}" min="${r.min}" max="${r.max}" step="${step}" value="${r.default}">`;
  const input = wrap.querySelector("input"), out = wrap.querySelector("output");
  const update = () => (out.textContent = `${input.value} ${r.unit}`);
  input.addEventListener("input", update);
  update();
  return wrap;
}

function applyOptions(opt) {
  fillSelect($("crop"), opt.crops);
  fillSelect($("soil"), opt.soils);
  for (const [boxId, names] of Object.entries(GROUPS)) {
    const box = $(boxId);
    box.innerHTML = "";
    names.forEach((n) => box.appendChild(buildSlider(n, opt.ranges[n])));
  }
  $("modelNote").textContent = `Linear regression model · R² ${opt.metrics.r2} · average error ±${opt.metrics.mae} t/ha`;
}

function predictLocally(payload) {
  const cfg = window.CROP_MODEL_DATA;
  if (!cfg) throw new Error("Model data nahi mila.");

  const crop = payload.crop;
  const soil = payload.soil;
  if (!cfg.crops.includes(crop)) throw new Error("Please select a valid crop.");
  if (!cfg.soils.includes(soil)) throw new Error("Please select a valid soil type.");

  const m = cfg.model;
  let raw = m.intercept + (m.crop_weights[crop] || 0) + (m.soil_weights[soil] || 0);
  for (const [field, w] of Object.entries(m.num_weights)) {
    const rng = cfg.ranges[field];
    const value = Number(payload[field]);
    if (!Number.isFinite(value)) {
      throw new Error(`${field[0].toUpperCase() + field.slice(1)} must be a number.`);
    }
    if (value < rng.min || value > rng.max) {
      throw new Error(`${field[0].toUpperCase() + field.slice(1)} must be between ${rng.min} and ${rng.max} ${rng.unit}.`);
    }
    raw += ((value - w.mean) / w.scale) * w.coef;
  }

  const area = payload.area === "" || payload.area == null ? 1 : Number(payload.area);
  if (!Number.isFinite(area) || area <= 0) {
    throw new Error("Area must be greater than 0 hectares.");
  }

  const predicted = Math.max(0, raw);
  const average = cfg.crop_avg_yield[crop];
  return {
    crop,
    yield_per_ha: Number(predicted.toFixed(2)),
    total_production: Number((predicted * area).toFixed(2)),
    area,
    crop_average: average,
    difference_pct: Number((((predicted - average) / average) * 100).toFixed(1)),
  };
}

async function init() {
  if (!location.hostname.endsWith("github.io")) {
    try {
      const res = await fetch(`${API}/api/options`);
      if (res.ok) {
        const opt = await res.json();
        useApi = true;
        applyOptions(opt);
        return;
      }
    } catch {
      // Static mode fallback below
    }
  }

  if (window.CROP_MODEL_DATA) {
    applyOptions(window.CROP_MODEL_DATA);
  } else {
    showError("Could not reach the server. Start it with: python app.py");
  }
}

function showError(msg) {
  const el = $("formError");
  el.textContent = msg;
  el.hidden = !msg;
}

form.addEventListener("submit", async (e) => {
  e.preventDefault();
  showError("");
  const btn = $("submitBtn");
  btn.disabled = true;
  btn.textContent = "Predicting…";

  const payload = Object.fromEntries(new FormData(form).entries());
  try {
    if (useApi) {
      const res = await fetch(`${API}/api/predict`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || "Prediction failed.");
      showResult(data);
    } else {
      showResult(predictLocally(payload));
    }
  } catch (err) {
    if (useApi && window.CROP_MODEL_DATA && err.message === "Failed to fetch") {
      try {
        useApi = false;
        showResult(predictLocally(payload));
        return;
      } catch (localErr) {
        showError(localErr.message);
        return;
      }
    }
    showError(err.message === "Failed to fetch" ? "Could not reach the server. Start it with: python app.py" : err.message);
  } finally {
    btn.disabled = false;
    btn.textContent = "Predict yield";
  }
});

function showResult(d) {
  $("resultEmpty").hidden = true;
  $("resultBody").hidden = false;
  $("rCrop").textContent = `Expected yield for ${d.crop}`;
  $("rYield").textContent = d.yield_per_ha.toFixed(2);
  $("rArea").textContent = `${d.area} ha`;
  $("rTotal").textContent = `${d.total_production.toLocaleString()} tonnes`;

  // Bar: scale 0 .. 2x crop average; white marker = crop average
  const max = d.crop_average * 2;
  $("avgMark").style.left = "50%";
  $("fillBar").style.width = "0";
  requestAnimationFrame(() => ($("fillBar").style.width = Math.min(100, (d.yield_per_ha / max) * 100) + "%"));

  const diff = d.difference_pct;
  $("rCompare").textContent =
    Math.abs(diff) < 1
      ? `About the same as the typical ${d.crop_average} t/ha for ${d.crop}.`
      : `${Math.abs(diff)}% ${diff > 0 ? "above" : "below"} the typical ${d.crop_average} t/ha for ${d.crop} (white mark).`;
}

init();
