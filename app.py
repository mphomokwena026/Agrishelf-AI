# -*- coding: utf-8 -*-
"""
AgriShelf AI - FastAPI Backend Script
This script provides the complete mathematical and logical framework for the AgriShelf AI application,
including the Arrhenius-inspired shelf-life decay algorithm, a simulated produce catalog, and 
an API endpoint to predict remaining retail shelf-life based on maturity and environmental inputs.
"""

import math
from typing import Dict, Any, Optional
from pydantic import BaseModel, Field
from fastapi import FastAPI, HTTPException, UploadFile, File, Form
from fastapi.middleware.cors import CORSMiddleware

app = FastAPI(
    title="AgriShelf AI Backend",
    description="FastAPI service for produce classification, maturity staging, and shelf-life prediction.",
    version="1.0.0"
)

# Enable CORS for frontend integration
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# -------------------------------------------------------------------------
# Produce Database / Catalog
# -------------------------------------------------------------------------
PRODUCE_CATALOG = {
    "tomato": {
        "id": "tomato",
        "name": "Tomatoes",
        "category": "Solanum lycopersicum",
        "base_shelf_life": 14.0,  # in days
        "optimal_temp": 4.0,      # in °C
        "optimal_humidity": 90.0, # in %
        "description": "Rich in lycopene. Highly sensitive to ethylene-induced ripening.",
        "stages": [
            "Stage 1: Green (Unripe, firm, completely green)",
            "Stage 2: Breakers (Pink tint at blossom end, firm)",
            "Stage 3: Turning (10% to 30% pink/red, semi-firm)",
            "Stage 4: Pink/Light Red (30% to 90% red, softening)",
            "Stage 5: Red / Fully Ripe (Over 90% red, soft, sweet)"
        ]
    },
    "avocado": {
        "id": "avocado",
        "name": "Avocados",
        "category": "Persea americana",
        "base_shelf_life": 10.0,
        "optimal_temp": 4.0,
        "optimal_humidity": 85.0,
        "description": "Climacteric fruit. Softens rapidly after harvest as starch converts to oil.",
        "stages": [
            "Stage 1: Hard Green (Firm, skin bright green)",
            "Stage 2: Pre-Ripe (Slightly yielding, skin darkening)",
            "Stage 3: Ripe / Turning (Yields to gentle pressure, dark purple-green)",
            "Stage 4: Fully Ripe (Soft, skin dark purple/black, ready to eat)",
            "Stage 5: Overripe (Very soft, skin wrinkled, internal browning likely)"
        ]
    },
    "apple": {
        "id": "apple",
        "name": "Apples",
        "category": "Malus domestica",
        "base_shelf_life": 30.0,
        "optimal_temp": 4.0,
        "optimal_humidity": 92.0,
        "description": "High density structure. Slow respiration rate enables extended cold-storage shelf-life.",
        "stages": [
            "Stage 1: Immature (Very firm, sour, green ground color)",
            "Stage 2: Harvest Mature (Firm, crisp, developing skin color)",
            "Stage 3: Retail Ripe (Optimal crispness and sweetness, full color)",
            "Stage 4: Softening (Slightly mealy, skin greasy, losing acidity)",
            "Stage 5: Senescent (Mealy, soft, dry pulp, over-mature)"
        ]
    },
    "berry": {
        "id": "berry",
        "name": "Berries",
        "category": "Fragaria / Rubus",
        "base_shelf_life": 7.0,
        "optimal_temp": 4.0,
        "optimal_humidity": 95.0,
        "description": "Non-climacteric. Extremely high respiration rate and susceptible to gray mold (Botrytis).",
        "stages": [
            "Stage 1: Partial Color (Under-ripe, white/pink patches, firm)",
            "Stage 2: Harvest Ready (Bright red/purple, firm, sweet-tart)",
            "Stage 3: Fully Mature (Deep rich red/black, juicy, sweet, soft)",
            "Stage 4: Soft / Over-mature (Very soft, dark color, juice leakage)",
            "Stage 5: Senescent (Collapsing structure, high mold risk)"
        ]
    }
}

# -------------------------------------------------------------------------
# Request & Response Models
# -------------------------------------------------------------------------
class PredictionRequest(BaseModel):
    produce_type: str = Field(..., description="Type of produce: tomato, avocado, apple, berry")
    temperature: float = Field(20.0, description="Current ambient temperature in °C", ge=-10.0, le=50.0)
    humidity: float = Field(75.0, description="Ambient relative humidity in %", ge=0.0, le=100.0)
    maturity_stage: float = Field(0.5, description=" ripness percentage from 0.0 (unripe) to 1.0 (overripe)", ge=0.0, le=1.0)
    has_defects: bool = Field(False, description="Whether defects/rot are detected in classification")

class PredictionResponse(BaseModel):
    produce_type: str
    name: str
    quality_status: str  # "Fertile/Healthy" or "Rotten/Defective"
    maturity_stage_percentage: float
    maturity_stage_label: str
    input_temperature: float
    input_humidity: float
    arrhenius_multiplier: float
    remaining_shelf_life_days: float
    optimal_storage_tip: str

# -------------------------------------------------------------------------
# Core Algorithm: Shelf-Life Decay Logic
# -------------------------------------------------------------------------
def calculate_remaining_shelf_life(
    base_life: float,
    maturity_pct: float,
    temp: float,
    opt_temp: float,
    has_defects: bool
) -> tuple[float, float]:
    """
    Calculates the remaining shelf life based on maturity and temperature decay.
    
    Formula parameters:
    - Q10 = 2.0 (standard biological temperature coefficient)
    - T_opt = 4.0 °C (optimal storage temperature for these fresh produce lines)
    - Multiplier = Q10 ** ((T - T_opt) / 10)
    - L_remaining = max(0, (L_base * (1 - maturity_pct)) / Multiplier)
    - If defects/rot are present, shelf life immediately falls to 0.
    """
    if has_defects:
        return 0.0, 1.0  # Remaining life is 0, multiplier isn't key but computed below
        
    # Arrhenius-inspired biological rate multiplier (Q10 rule)
    Q10 = 2.0
    temp_difference = temp - opt_temp
    multiplier = math.pow(Q10, temp_difference / 10.0)
    
    # Calculate remaining life
    remaining_life = (base_life * (1.0 - maturity_pct)) / multiplier
    
    # Ensure remaining life is never negative
    remaining_life = max(0.0, remaining_life)
    
    return round(remaining_life, 2), round(multiplier, 2)

# -------------------------------------------------------------------------
# Endpoints
# -------------------------------------------------------------------------
@app.get("/api/produce-catalog")
def get_produce_catalog():
    """
    Returns the catalog of supported fruits and vegetables with their physiological details.
    """
    return PRODUCE_CATALOG

@app.post("/api/predict", response_model=PredictionResponse)
def predict_shelf_life(payload: PredictionRequest):
    """
    Calculates shelf life prediction based on simulated or input parameters.
    """
    p_type = payload.produce_type.lower()
    if p_type not in PRODUCE_CATALOG:
        # Fallback to general default if type is unrecognized
        p_info = {
            "name": p_type.capitalize(),
            "base_shelf_life": 12.0,
            "optimal_temp": 4.0,
            "optimal_humidity": 90.0,
            "stages": ["Stage 1: Unripe", "Stage 2: Turning", "Stage 3: Ripe", "Stage 4: Overripe", "Stage 5: Decaying"]
        }
    else:
        p_info = PRODUCE_CATALOG[p_type]

    base_life = p_info["base_shelf_life"]
    opt_temp = p_info["optimal_temp"]
    
    # Assign quality status
    quality_status = "Rotten/Defective" if (payload.has_defects or payload.maturity_stage >= 0.95) else "Fertile/Healthy"
    has_defects_effective = payload.has_defects or (payload.maturity_stage >= 0.95)

    # Calculate remaining life & multiplier
    remaining_days, multiplier = calculate_remaining_shelf_life(
        base_life=base_life,
        maturity_pct=payload.maturity_stage,
        temp=payload.temperature,
        opt_temp=opt_temp,
        has_defects=has_defects_effective
    )

    # Get descriptive maturity stage label
    stages = p_info["stages"]
    stage_idx = min(int(payload.maturity_stage * len(stages)), len(stages) - 1)
    maturity_label = stages[stage_idx]

    # Generate custom storage tip
    if has_defects_effective:
        storage_tip = "Isolate immediately! Defective or decaying produce releases excessive ethylene, accelerating decay in neighboring batches."
    elif payload.temperature > opt_temp + 3:
        potential_saving = round(remaining_days * multiplier, 1)
        storage_tip = f"Cooling to {opt_temp}°C reduces the rate of respiration, lowering the Arrhenius multiplier from {multiplier}x to 1.0x, extending retail life up to {potential_saving} days."
    else:
        storage_tip = f"Optimal storage temperature achieved! Maintain humidity around {p_info['optimal_humidity']}% to prevent moisture loss."

    return PredictionResponse(
        produce_type=p_type,
        name=p_info["name"],
        quality_status=quality_status,
        maturity_stage_percentage=payload.maturity_stage,
        maturity_stage_label=maturity_label,
        input_temperature=payload.temperature,
        input_humidity=payload.humidity,
        arrhenius_multiplier=multiplier,
        remaining_shelf_life_days=remaining_days,
        optimal_storage_tip=storage_tip
    )

@app.post("/api/predict-image")
async def predict_with_image_file(
    produce_type: str = Form(...),
    temperature: float = Form(20.0),
    humidity: float = Form(75.0),
    file: UploadFile = File(...)
):
    """
    Receives an image file upload and runs simulated neural-network image classification.
    Calculates shelf life based on environmental metadata.
    """
    p_type = produce_type.lower()
    # Mock inference based on file name or simple heuristics for demo simulation
    filename = file.filename.lower() if file.filename else ""
    
    # Simple simulated heuristic: filename containing keywords alters prediction
    has_defects = "rotten" in filename or "mold" in filename or "bruise" in filename or "bad" in filename
    
    # Determine mock maturity stage
    if "green" in filename or "unripe" in filename:
        maturity_stage = 0.15
    elif "ripe" in filename or "good" in filename:
        maturity_stage = 0.55
    elif "overripe" in filename or "soft" in filename:
        maturity_stage = 0.85
    else:
        maturity_stage = 0.50 # default turning

    # Create request object
    request_data = PredictionRequest(
        produce_type=p_type,
        temperature=temperature,
        humidity=humidity,
        maturity_stage=maturity_stage,
        has_defects=has_defects
    )
    
    return predict_shelf_life(request_data)

if __name__ == "__main__":
    import uvicorn
    # In external runtimes, FastAPI would listen on port 8000. In our reverse proxy container setup,
    # the frontend communicates with the Vite/Express framework on port 3000.
    uvicorn.run("app:app", host="0.0.0.0", port=8000, reload=True)
