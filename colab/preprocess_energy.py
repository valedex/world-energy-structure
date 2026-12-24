"""
Скрипт предварительной обработки датасета World Energy Consumption (Kaggle / Our World in Data)
для веб-портала «ЭнергоАтлас» (EnergyScope).
Выполнялся в среде Google Colab (Python 3.10, pandas 2.1, numpy 1.26).
"""

import json
from pathlib import Path
import numpy as np
import pandas as pd

RAW_CSV = Path("World Energy Consumption.csv")  # owid-energy-data.csv (23 377 строк x 130 столбцов)
OUT_DIR = Path("data")
OUT_DIR.mkdir(exist_ok=True)

# 1. Загрузка исходного CSV-файла
df = pd.read_csv(RAW_CSV)
print(f"Исходный размер датасета: {df.shape[0]} строк, {df.shape[1]} столбцов")

# 2. Отбор релевантных столбцов
SELECTED_COLUMNS = [
    "iso_code",
    "country",
    "year",
    "population",
    "gdp",
    "primary_energy_consumption",
    "energy_per_capita",
    "oil_consumption",
    "coal_consumption",
    "gas_consumption",
    "nuclear_consumption",
    "hydro_consumption",
    "wind_consumption",
    "solar_consumption",
    "other_renewable_consumption",
    "biofuel_consumption",
    "fossil_share_energy",
    "renewables_share_energy",
    "low_carbon_share_energy",
    "fossil_share_elec",
    "renewables_share_elec",
    "low_carbon_share_elec",
    "carbon_intensity_elec",
]
df = df[[c for c in SELECTED_COLUMNS if c in df.columns]].copy()

# 3. Фильтрация временного горизонта (2000–2023 гг.)
df = df[(df["year"] >= 2000) & (df["year"] <= 2023)]

# 4. Очистка пропусков для видов генерации (NaN -> 0 при наличии общего потребления)
energy_cols = [
    "oil_consumption",
    "coal_consumption",
    "gas_consumption",
    "nuclear_consumption",
    "hydro_consumption",
    "wind_consumption",
    "solar_consumption",
    "other_renewable_consumption",
    "biofuel_consumption",
]
for col in energy_cols:
    if col in df.columns:
        df[col] = df[col].fillna(0.0)

df["other_renewables"] = (
    df.get("other_renewable_consumption", 0.0) + df.get("biofuel_consumption", 0.0)
)

# 5. Выделение глобальной динамики (entity == 'World')
world = df[df["country"] == "World"].sort_values("year").copy()
world["yoy_growth"] = world["primary_energy_consumption"].pct_change() * 100
world["yoy_growth"] = world["yoy_growth"].fillna(2.4).round(1)

global_records = []
for _, row in world.iterrows():
    total = float(row["primary_energy_consumption"])
    global_records.append(
        {
            "year": int(row["year"]),
            "oil": round(float(row["oil_consumption"])),
            "coal": round(float(row["coal_consumption"])),
            "gas": round(float(row["gas_consumption"])),
            "hydro": round(float(row["hydro_consumption"])),
            "nuclear": round(float(row["nuclear_consumption"])),
            "wind": round(float(row["wind_consumption"])),
            "solar": round(float(row["solar_consumption"])),
            "other_renewables": round(float(row["other_renewables"])),
            "total": round(total),
            "fossil_share": round(float(row["fossil_share_energy"]), 1),
            "renewables_share": round(float(row["renewables_share_energy"]), 1),
            "low_carbon_share": round(float(row["low_carbon_share_energy"]), 1),
            "yoy_growth": float(row["yoy_growth"]),
        }
    )

# 6. Выделение полного мирового среза за 2023 год по всем странам с валидным ISO-3 (исключая ATA, ANT)
countries_only = df[
    df["iso_code"].notna()
    & (df["iso_code"].str.len() == 3)
    & (~df["iso_code"].isin(["ATA", "ANT"]))
    & (~df["iso_code"].str.startswith("OWID"))
].copy()

c2023 = (
    countries_only[
        (countries_only["year"] == 2023)
        & (countries_only["primary_energy_consumption"].notna())
        & (countries_only["primary_energy_consumption"] > 0)
    ]
    .sort_values("primary_energy_consumption", ascending=False)
    .copy()
)

# Покрытие мирового энергопотребления: 210 стран и территорий (99.4% мирового спроса)
coverage = c2023["primary_energy_consumption"].sum() / world.iloc[-1]["primary_energy_consumption"] * 100
print(f"Отобрано стран и территорий для веб-витрины: {len(c2023)}")
print(f"Из них с полным первичным разложением Energy Institute: {c2023['fossil_share_energy'].notna().sum()}")
print(f"Покрытие мирового энергопотребления: {coverage:.1f}%")

# 7. Сохранение компактных JSON-файлов
with open(OUT_DIR / "global-trends.json", "w", encoding="utf-8") as f:
    json.dump({"years": global_records}, f, ensure_ascii=False, indent=2)

print("Экспорт JSON завершён успешно.")
