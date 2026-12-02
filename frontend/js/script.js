// Flask server se hi page khule to relative URL chalega; file:// se khola to direct Flask URL use hoga.
const API = location.protocol === "file:" ? "http://127.0.0.1:5000" : "";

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

async function init() {
  try {
    const res = await fetch(`${API}/api/options`);
    const opt = await res.json();
    fillSelect($("crop"), opt.crops);
    fillSelect($("soil"), opt.soils);
    for (const [boxId, names] of Object.entries(GROUPS)) {
      names.forEach((n) => $(boxId).appendChild(buildSlider(n, opt.ranges[n])));
    }
    $("modelNote").textContent = `Linear regression model · R² ${opt.metrics.r2} · average error ±${opt.metrics.mae} t/ha`;
  } catch {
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
    const res = await fetch(`${API}/api/predict`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.error || "Prediction failed.");
    showResult(data);
  } catch (err) {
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
