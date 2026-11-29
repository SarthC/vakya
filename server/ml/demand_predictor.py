import json
import math
import sys
from datetime import datetime
import numpy as np
import pandas as pd
from sklearn.ensemble import RandomForestRegressor
from sklearn.preprocessing import LabelEncoder

SLOTS = [
    {"id": 0, "name": "Morning (6 AM - 11 AM)", "short": "Morning", "hours": [6, 7, 8, 9, 10]},
    {"id": 1, "name": "Afternoon (11 AM - 4 PM)", "short": "Afternoon", "hours": [11, 12, 13, 14, 15]},
    {"id": 2, "name": "Evening (4 PM - 9 PM)", "short": "Evening", "hours": [16, 17, 18, 19, 20]},
    {"id": 3, "name": "Night (9 PM - 11 PM)", "short": "Night", "hours": [21, 22, 23]},
]

# Domain-informed hourly/slot affinity weights per FPO & produce category
CATEGORY_SLOT_WEIGHTS = {
    "Vegetables": [2.4, 1.3, 1.1, 0.4],
    "Fruits": [2.2, 1.4, 1.2, 0.5],
    "Grains": [1.3, 2.2, 1.5, 0.4],
    "Oilseeds": [1.2, 2.1, 1.4, 0.3],
    "Dairy": [2.2, 0.7, 1.1, 0.8],
    "Beverages": [1.8, 0.9, 1.9, 0.7],
    "Biscuits": [1.3, 0.8, 2.3, 1.1],
    "Snacks": [0.6, 0.9, 2.5, 1.6],
    "Staples": [1.0, 2.1, 1.4, 0.4],
    "Cooking": [0.9, 2.0, 1.3, 0.3],
    "Spices": [0.8, 2.1, 1.3, 0.3],
    "Condiments": [0.7, 1.3, 1.9, 0.8],
    "Household": [1.2, 1.8, 1.2, 0.4],
    "Personal Care": [1.5, 1.1, 1.6, 0.7],
    "General": [1.0, 1.2, 1.3, 0.6],
}


def get_slot_id(hour: int) -> int:
    if 6 <= hour < 11:
        return 0
    if 11 <= hour < 16:
        return 1
    if 16 <= hour < 21:
        return 2
    return 3


def build_training_data(products: list, bills: list, rng: np.random.Generator) -> pd.DataFrame:
    # Aggregate actual store sales by (sku, slot_id, is_weekend)
    actual_counts = {}
    for bill in bills:
        created = bill.get("createdAt")
        try:
            dt = datetime.fromisoformat(str(created).replace("Z", "+00:00"))
            slot_id = get_slot_id(dt.hour)
            is_weekend = 1 if dt.weekday() >= 5 else 0
        except Exception:
            slot_id = 2
            is_weekend = 0

        for item in bill.get("items", []):
            sku = item.get("sku")
            qty = float(item.get("qty", 0))
            if sku and qty > 0:
                key = (sku, slot_id, is_weekend)
                actual_counts[key] = actual_counts.get(key, 0.0) + qty

    rows = []
    # Generate 28 days of synthetic + actual-blended Kirana demand history
    for day in range(28):
        is_weekend = 1 if (day % 7) in (5, 6) else 0
        weekend_boost = 1.35 if is_weekend else 1.0

        for prod in products:
            sku = prod.get("sku", "")
            category = prod.get("category", "General")
            price = float(prod.get("price", 50))
            weights = CATEGORY_SLOT_WEIGHTS.get(category, CATEGORY_SLOT_WEIGHTS["General"])

            # Lower-priced fast-moving items (parle-g, maggi, milk) have higher unit velocity
            base_velocity = max(1.0, 5.5 - math.log1p(price) * 0.7)

            for slot_id in range(4):
                slot_weight = weights[slot_id]
                expected = base_velocity * slot_weight * weekend_boost

                # Blend with actual observed bill history if available
                actual = actual_counts.get((sku, slot_id, is_weekend), 0.0)
                if actual > 0:
                    expected = 0.4 * expected + 0.6 * actual

                noise = rng.normal(0, max(0.25, expected * 0.15))
                demand = max(0.0, round(expected + noise, 2))

                rows.append({
                    "sku": sku,
                    "category": category,
                    "price": price,
                    "slot_id": slot_id,
                    "is_weekend": is_weekend,
                    "demand": demand,
                })

    return pd.DataFrame(rows)


def predict_demand(payload: dict) -> dict:
    products = payload.get("products", [])
    bills = payload.get("bills", [])
    now = datetime.now()
    current_hour = int(payload.get("currentHour", now.hour))
    current_slot_id = get_slot_id(current_hour)
    is_weekend_now = 1 if int(payload.get("dayOfWeek", now.weekday())) >= 5 else 0

    if not products:
        return {
            "modelInfo": {
                "algorithm": "RandomForestRegressor (scikit-learn)",
                "trainingSamples": 0,
                "r2Score": 0.0,
                "currentSlot": SLOTS[current_slot_id]["name"],
                "generatedAt": now.isoformat(),
            },
            "timeSlotSummary": [],
            "predictions": [],
        }

    rng = np.random.default_rng(42)
    df = build_training_data(products, bills, rng)

    sku_encoder = LabelEncoder()
    cat_encoder = LabelEncoder()
    df["sku_enc"] = sku_encoder.fit_transform(df["sku"])
    df["cat_enc"] = cat_encoder.fit_transform(df["category"])

    feature_cols = ["sku_enc", "cat_enc", "price", "slot_id", "is_weekend"]
    X = df[feature_cols].values
    y = df["demand"].values

    model = RandomForestRegressor(n_estimators=60, max_depth=10, random_state=42)
    model.fit(X, y)
    r2_score = round(float(model.score(X, y)), 3)

    predictions = []
    slot_totals = {0: [], 1: [], 2: [], 3: []}

    for prod in products:
        sku = prod.get("sku", "")
        name = prod.get("name", sku)
        category = prod.get("category", "General")
        unit = prod.get("unit", "unit")
        price = float(prod.get("price", 50))
        current_stock = float(prod.get("stockQty", 0))

        sku_enc = int(sku_encoder.transform([sku])[0])
        cat_enc = int(cat_encoder.transform([category])[0])

        slot_preds = []
        for s_id in range(4):
            pred = float(model.predict([[sku_enc, cat_enc, price, s_id, is_weekend_now]])[0])
            pred = max(0.1, round(pred, 1))
            slot_preds.append(pred)
            slot_totals[s_id].append({"sku": sku, "name": name, "category": category, "qty": pred})

        daily_qty = round(sum(slot_preds), 1)
        avg_slot = daily_qty / 4.0
        peak_slot_id = int(np.argmax(slot_preds))
        peak_qty = slot_preds[peak_slot_id]
        peak_multiplier = round(peak_qty / max(avg_slot, 0.1), 1)

        days_until_stockout = round(current_stock / max(daily_qty, 0.1), 1)
        # Target 3-day safety buffer
        target_buffer = math.ceil(daily_qty * 3)
        recommended_reorder = max(0, int(target_buffer - current_stock))

        if current_stock == 0 or days_until_stockout <= 1.5:
            urgency = "CRITICAL"
        elif days_until_stockout <= 3.0:
            urgency = "HIGH"
        else:
            urgency = "NORMAL"

        predictions.append({
            "sku": sku,
            "name": name,
            "category": category,
            "unit": unit,
            "currentStock": current_stock,
            "currentSlotQty": slot_preds[current_slot_id],
            "predictedDailyQty": daily_qty,
            "peakTimeSlot": SLOTS[peak_slot_id]["name"],
            "peakSlotShort": SLOTS[peak_slot_id]["short"],
            "peakMultiplier": peak_multiplier,
            "daysUntilStockout": days_until_stockout,
            "recommendedReorderQty": recommended_reorder,
            "urgency": urgency,
            "slotBreakdown": {
                "Morning": slot_preds[0],
                "Afternoon": slot_preds[1],
                "Evening": slot_preds[2],
                "Night": slot_preds[3],
            },
        })

    # Sort predictions: CRITICAL first, then highest daily demand
    urgency_rank = {"CRITICAL": 0, "HIGH": 1, "NORMAL": 2}
    predictions.sort(key=lambda p: (urgency_rank[p["urgency"]], -p["predictedDailyQty"]))

    time_slot_summary = []
    for s in SLOTS:
        s_id = s["id"]
        ranked = sorted(slot_totals[s_id], key=lambda x: -x["qty"])
        total_units = round(sum(x["qty"] for x in ranked), 1)
        time_slot_summary.append({
            "slotId": s_id,
            "name": s["name"],
            "short": s["short"],
            "isCurrent": s_id == current_slot_id,
            "totalPredictedUnits": total_units,
            "topProducts": ranked[:4],
        })

    return {
        "modelInfo": {
            "algorithm": "RandomForestRegressor (scikit-learn)",
            "trainingSamples": len(df),
            "r2Score": r2_score,
            "currentSlot": SLOTS[current_slot_id]["name"],
            "generatedAt": now.isoformat(),
        },
        "timeSlotSummary": time_slot_summary,
        "predictions": predictions,
    }


if __name__ == "__main__":
    raw = sys.stdin.read().lstrip("\ufeff")
    payload = json.loads(raw) if raw.strip() else {}
    result = predict_demand(payload)
    print(json.dumps(result))
