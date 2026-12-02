# Crop Yield Prediction (Linear Regression + Flask)

## Structure
```
crop-prediction/
├── index.html
├── backend/
│   ├── train_model.py      # 1) model train + pickle save
│   ├── app.py              # 2) Flask API (frontend bhi serve karta hai)
│   ├── requirements.txt
│   ├── data/               # crop_data.csv (auto-create hota hai)
│   └── model/              # crop_model.pkl
└── frontend/
    ├── css/style.css
    ├── js/model_data.js    # GitHub Pages / static mode ke liye exported model weights
    └── js/script.js
```

## Run
```
cd backend
pip install -r requirements.txt
python train_model.py     # model.pkl banega
python app.py             # http://127.0.0.1:5000 kholein
```

## Note
Default dataset synthetic hai (demo ke liye). Real data use karne ke liye apni CSV
`backend/data/crop_data.csv` me rakhein (columns: crop, soil, rainfall, temperature,
humidity, nitrogen, phosphorus, potassium, ph, yield_t_ha) aur `train_model.py` dobara chalayein.
