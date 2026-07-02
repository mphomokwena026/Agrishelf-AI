import express from "express";
import path from "path";
import { createServer as createViteServer } from "vite";
import { GoogleGenAI, Type } from "@google/genai";
import dotenv from "dotenv";

// Load environment variables
dotenv.config();

// Constants
const PORT = 3000;
const Q10 = 2.0;

// Initialize Express
const app = express();
app.use(express.json({ limit: "25mb" }));

// -------------------------------------------------------------------------
// Shared Produce Catalog Database
// -------------------------------------------------------------------------
const PRODUCE_CATALOG: Record<string, any> = {
  tomato: {
    id: "tomato",
    name: "Tomatoes",
    category: "Solanum lycopersicum",
    base_shelf_life: 14.0,  // in days
    optimal_temp: 4.0,      // in °C
    optimal_humidity: 90.0, // in %
    description: "Rich in lycopene. Highly sensitive to ethylene-induced ripening.",
    stages: [
      "Stage 1: Green (Unripe, firm, completely green)",
      "Stage 2: Breakers (Pink tint at blossom end, firm)",
      "Stage 3: Turning (10% to 30% pink/red, semi-firm)",
      "Stage 4: Pink/Light Red (30% to 90% red, softening)",
      "Stage 5: Red / Fully Ripe (Over 90% red, soft, sweet)"
    ],
    tips: "Store away from Direct sunlight. Do not freeze."
  },
  avocado: {
    id: "avocado",
    name: "Avocados",
    category: "Persea americana",
    base_shelf_life: 10.0,
    optimal_temp: 4.0,
    optimal_humidity: 85.0,
    description: "Climacteric fruit. Softens rapidly after harvest as starch converts to oil.",
    stages: [
      "Stage 1: Hard Green (Firm, skin bright green)",
      "Stage 2: Pre-Ripe (Slightly yielding, skin darkening)",
      "Stage 3: Ripe / Turning (Yields to gentle pressure, dark purple-green)",
      "Stage 4: Fully Ripe (Soft, skin dark purple/black, ready to eat)",
      "Stage 5: Overripe (Very soft, skin wrinkled, internal browning likely)"
    ],
    tips: "Can be stored with bananas to speed ripening, or refrigerated to halt decay."
  },
  apple: {
    id: "apple",
    name: "Apples",
    category: "Malus domestica",
    base_shelf_life: 30.0,
    optimal_temp: 4.0,
    optimal_humidity: 92.0,
    description: "High density structure. Slow respiration rate enables extended cold-storage shelf-life.",
    stages: [
      "Stage 1: Immature (Very firm, sour, green ground color)",
      "Stage 2: Harvest Mature (Firm, crisp, developing skin color)",
      "Stage 3: Retail Ripe (Optimal crispness and sweetness, full color)",
      "Stage 4: Softening (Slightly mealy, skin greasy, losing acidity)",
      "Stage 5: Senescent (Mealy, soft, dry pulp, over-mature)"
    ],
    tips: "Keep away from odor-sensitive foods as apples absorb surrounding smells."
  },
  berry: {
    id: "berry",
    name: "Berries",
    category: "Fragaria / Rubus",
    base_shelf_life: 7.0,
    optimal_temp: 4.0,
    optimal_humidity: 95.0,
    description: "Non-climacteric. Extremely high respiration rate and susceptible to gray mold (Botrytis).",
    stages: [
      "Stage 1: Partial Color (Under-ripe, white/pink patches, firm)",
      "Stage 2: Harvest Ready (Bright red/purple, firm, sweet-tart)",
      "Stage 3: Fully Mature (Deep rich red/black, juicy, sweet, soft)",
      "Stage 4: Soft / Over-mature (Very soft, dark color, juice leakage)",
      "Stage 5: Senescent (Collapsing structure, high mold risk)"
    ],
    tips: "Do not wash until immediately prior to consumption to avoid mold growth."
  }
};

// Lazy initialization of Gemini SDK
let genAI: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!genAI) {
    const key = process.env.GEMINI_API_KEY;
    if (key && key !== "MY_GEMINI_API_KEY") {
      genAI = new GoogleGenAI({
        apiKey: key,
        httpOptions: {
          headers: {
            "User-Agent": "aistudio-build",
          },
        },
      });
    }
  }
  return genAI;
}

// -------------------------------------------------------------------------
// Core Mathematical Algorithm: Arrhenius Decay Formula
// -------------------------------------------------------------------------
function calculateShelfLife(
  baseLife: number,
  maturityPct: number,
  temp: number,
  optTemp: number,
  hasDefects: boolean
): { remainingDays: number; multiplier: number } {
  if (hasDefects) {
    return { remainingDays: 0, multiplier: 1.0 };
  }

  // Multiplier = Q10 ^ ((T - T_opt) / 10)
  const tempDiff = temp - optTemp;
  const multiplier = Math.pow(Q10, tempDiff / 10.0);

  // Remaining Shelf Life: L_remaining = max(0, (L_base * (1 - maturity)) / Multiplier)
  const remainingLife = (baseLife * (1.0 - maturityPct)) / multiplier;
  const clampedLife = Math.max(0.0, remainingLife);

  return {
    remainingDays: Math.round(clampedLife * 100) / 100,
    multiplier: Math.round(multiplier * 100) / 100,
  };
}

// -------------------------------------------------------------------------
// API Endpoints
// -------------------------------------------------------------------------

// Retrieve Produce Catalog
app.get("/api/produce-catalog", (req, res) => {
  res.json(PRODUCE_CATALOG);
});

// Direct Predict API (Numerical Inputs)
app.post("/api/predict", (req, res) => {
  try {
    const { produce_type, temperature, humidity, maturity_stage, has_defects } = req.body;

    const pType = (produce_type || "tomato").toLowerCase();
    const catalogItem = PRODUCE_CATALOG[pType] || {
      name: pType.toUpperCase(),
      base_shelf_life: 12.0,
      optimal_temp: 4.0,
      optimal_humidity: 90.0,
      stages: ["Stage 1: Unripe", "Stage 2: Turning", "Stage 3: Ripe", "Stage 4: Overripe", "Stage 5: Decaying"],
    };

    const tempVal = typeof temperature === "number" ? temperature : 20.0;
    const humidityVal = typeof humidity === "number" ? humidity : 75.0;
    const maturityVal = typeof maturity_stage === "number" ? maturity_stage : 0.5;
    const defectsVal = !!has_defects;

    // Run math
    const { remainingDays, multiplier } = calculateShelfLife(
      catalogItem.base_shelf_life,
      maturityVal,
      tempVal,
      catalogItem.optimal_temp,
      defectsVal
    );

    // Get stage label
    const stages = catalogItem.stages;
    const stageIndex = Math.min(Math.floor(maturityVal * stages.length), stages.length - 1);
    const stageLabel = stages[stageIndex];

    const qualityStatus = defectsVal ? "Rotten/Defective" : "Fertile/Healthy";

    // Build Tip
    let storageTip = "";
    if (defectsVal) {
      storageTip = "Isolate immediately! Defective or decaying produce releases excessive ethylene, accelerating decay in neighboring batches.";
    } else if (tempVal > catalogItem.optimal_temp + 3) {
      const potentialSaved = Math.round(remainingDays * multiplier * 10) / 10;
      storageTip = `Cooling from ${tempVal}°C to the optimal ${catalogItem.optimal_temp}°C reduces biological respiration rate, lowering your multiplier from ${multiplier}x to 1.0x, preserving up to ${potentialSaved} days of retail life.`;
    } else {
      storageTip = `Optimal cold-storage achieved! Keep humidity at ${catalogItem.optimal_humidity}% to prevent skin puckering and moisture loss.`;
    }

    res.json({
      produce_type: pType,
      name: catalogItem.name,
      quality_status: qualityStatus,
      maturity_stage_percentage: maturityVal,
      maturity_stage_label: stageLabel,
      input_temperature: tempVal,
      input_humidity: humidityVal,
      arrhenius_multiplier: multiplier,
      remaining_shelf_life_days: remainingDays,
      optimal_storage_tip: storageTip,
      visual_analysis: `Analysis completed using physiological parameters for ${catalogItem.name}.`,
    });
  } catch (error: any) {
    res.status(500).json({ error: error.message || "Prediction error" });
  }
});

// Image Predict API (supports both base64 real Gemini AI and simulated local fallback)
app.post("/api/predict-image", async (req, res) => {
  try {
    const { imageBase64, produce_type, temperature, humidity } = req.body;

    if (!imageBase64) {
      return res.status(400).json({ error: "Missing imageBase64 data" });
    }

    const pType = (produce_type || "tomato").toLowerCase();
    const catalogItem = PRODUCE_CATALOG[pType] || PRODUCE_CATALOG["tomato"];
    const tempVal = typeof temperature === "number" ? temperature : 20.0;
    const humidityVal = typeof humidity === "number" ? humidity : 75.0;

    const client = getGeminiClient();

    if (client) {
      try {
        // Strip data prefix if present
        const base64Clean = imageBase64.replace(/^data:image\/\w+;base64,/, "");

        const promptText = `
          You are the computer vision sensor for "AgriShelf AI", an advanced agricultural shelf-life and post-harvest diagnostic tool.
          Analyze this fruit or vegetable image carefully.
          
          We are analyzing the following produce category: "${catalogItem.name}" (${catalogItem.category}).
          
          You must determine:
          1. Whether it is "Fertile/Healthy" (free of rot, excessive mold, major dark black decay spots) or "Rotten/Defective" (has active fungal infection, mold, deep mechanical lesions, or rotting). Note that minor normal skin scars are healthy, but deep decay or mushy rot counts as "Rotten/Defective".
          2. The ripeness / maturity stage on a continuous scale from 0.0 to 1.0:
             - 0.0 to 0.2: Underripe/Green (unripe firm ground color)
             - 0.3 to 0.4: Semi-ripe (breakers, turning, slight colors emerging)
             - 0.5 to 0.7: Ripe / Retail Optimal (bright peak colors, firm yet ready for consumer shelf)
             - 0.8 to 0.9: Overripe (extremely soft, deep colors, turning brown or leaking slightly)
             - 0.95 to 1.0: Senescent / Decaying (completely rotten, moldy, or collapsed structural state)
          3. A visual description of what you see on the skin, color pattern, and texture markers to justify your classification.
          
          Provide your diagnostic result strictly in JSON format with the following keys:
          {
            "detected_produce_type": "string (either tomato, avocado, apple, berry)",
            "is_defective": boolean,
            "maturity_stage_score": number (between 0.0 and 1.0),
            "maturity_stage_description": "string (brief label e.g. Stage 3: Turning)",
            "visual_diagnostic_findings": "string (1-2 sentences of professional AgTech visual observations)"
          }
          Return ONLY this JSON block. Do not wrap in markdown or backticks.
        `;

        const response = await client.models.generateContent({
          model: "gemini-3.5-flash",
          contents: [
            {
              inlineData: {
                data: base64Clean,
                mimeType: "image/jpeg",
              },
            },
            {
              text: promptText,
            },
          ],
          config: {
            responseMimeType: "application/json",
          },
        });

        const rawText = response.text || "{}";
        const parsed = JSON.parse(rawText.trim());

        const isDefective = !!parsed.is_defective;
        const maturityScore = typeof parsed.maturity_stage_score === "number" ? parsed.maturity_stage_score : 0.5;
        const maturityLabel = parsed.maturity_stage_description || "Stage 3: Turning";
        const visualDescription = parsed.visual_diagnostic_findings || "No anomalies observed on skin surface.";

        // Run Arrhenius math with Gemini outputs
        const { remainingDays, multiplier } = calculateShelfLife(
          catalogItem.base_shelf_life,
          maturityScore,
          tempVal,
          catalogItem.optimal_temp,
          isDefective
        );

        const qualityStatus = isDefective ? "Rotten/Defective" : "Fertile/Healthy";

        let storageTip = "";
        if (isDefective) {
          storageTip = "Isolate immediately! Defective produce releases excessive ripening hormones (ethylene) and harbors fungal pathogens.";
        } else if (tempVal > catalogItem.optimal_temp + 3) {
          const potentialSaved = Math.round(remainingDays * multiplier * 10) / 10;
          storageTip = `Cooling to ${catalogItem.optimal_temp}°C reduces the biological multiplier from ${multiplier}x to 1.0x, prolonging shelf life up to ${potentialSaved} additional days.`;
        } else {
          storageTip = `Optimal cold-storage temperature achieved! Maintain recommended humidity at ${catalogItem.optimal_humidity}% to limit transpiration loss.`;
        }

        return res.json({
          produce_type: pType,
          name: catalogItem.name,
          quality_status: qualityStatus,
          maturity_stage_percentage: maturityScore,
          maturity_stage_label: maturityLabel,
          input_temperature: tempVal,
          input_humidity: humidityVal,
          arrhenius_multiplier: multiplier,
          remaining_shelf_life_days: remainingDays,
          optimal_storage_tip: storageTip,
          visual_analysis: visualDescription,
          is_real_ai: true,
        });

      } catch (geminiError: any) {
        console.error("Gemini API Error, falling back to local math:", geminiError);
        // Fallback below to simulator logic on error
      }
    }

    // High Fidelity Local Simulation (when API Key is default or fails)
    // We add some deterministic randomness based on the length of the base64 string to simulate AI diversity
    const noise = (imageBase64.length % 30) / 100; // -0.15 to +0.15 variance
    
    // Check if image is one of our simulation presets (we can pass a tag in the base64 or state, 
    // but we can also just compute based on pType)
    let isDefective = false;
    let maturityScore = Math.min(Math.max(0.3 + noise, 0.1), 0.9);
    
    // If user uploaded custom, let's provide a highly realistic simulation:
    if (pType === "tomato") {
      isDefective = imageBase64.length % 7 === 0; // 14% chance of rot simulation
      maturityScore = isDefective ? 0.95 : Math.max(0.2, Math.min(0.8, 0.4 + noise));
    } else if (pType === "avocado") {
      isDefective = imageBase64.length % 9 === 0;
      maturityScore = isDefective ? 0.98 : Math.max(0.1, Math.min(0.9, 0.6 + noise));
    } else if (pType === "apple") {
      isDefective = imageBase64.length % 11 === 0;
      maturityScore = isDefective ? 0.92 : Math.max(0.2, Math.min(0.7, 0.3 + noise));
    } else {
      isDefective = imageBase64.length % 5 === 0;
      maturityScore = isDefective ? 0.96 : Math.max(0.3, Math.min(0.8, 0.5 + noise));
    }

    const { remainingDays, multiplier } = calculateShelfLife(
      catalogItem.base_shelf_life,
      maturityScore,
      tempVal,
      catalogItem.optimal_temp,
      isDefective
    );

    const stages = catalogItem.stages;
    const stageIndex = Math.min(Math.floor(maturityScore * stages.length), stages.length - 1);
    const stageLabel = stages[stageIndex];
    const qualityStatus = isDefective ? "Rotten/Defective" : "Fertile/Healthy";

    const visualDescriptions = [
      `Surface analysis indicates typical epidermal color transition. No surface fungal structures identified.`,
      `Optimal skin tension observed with minor superficial scarring, consistent with healthy physiological growth.`,
      `Moderate pigmentation changes indicating active chlorophyll degradation and carotenoid synthesis.`,
      `Slight turgor loss detected at lateral boundaries. Environmental monitoring is advised.`,
    ];
    
    const defectDescriptions = [
      `Severe localized necrosis with surrounding soft-rot lesions. Structural collapsing present.`,
      `Active mycelial growth detected on the stem scar, typical of post-harvest gray mold contamination.`,
      `Mechanical puncture wound with surrounding oxidative browning and cellular leakage.`,
    ];

    const visualDescription = isDefective 
      ? defectDescriptions[imageBase64.length % defectDescriptions.length]
      : visualDescriptions[imageBase64.length % visualDescriptions.length];

    let storageTip = "";
    if (isDefective) {
      storageTip = "Isolate immediately! Defective produce releases excessive ripening hormones (ethylene) and harbors fungal pathogens.";
    } else if (tempVal > catalogItem.optimal_temp + 3) {
      const potentialSaved = Math.round(remainingDays * multiplier * 10) / 10;
      storageTip = `Cooling to ${catalogItem.optimal_temp}°C reduces the biological multiplier from ${multiplier}x to 1.0x, prolonging shelf life up to ${potentialSaved} additional days.`;
    } else {
      storageTip = `Optimal cold-storage temperature achieved! Maintain recommended humidity at ${catalogItem.optimal_humidity}% to limit transpiration loss.`;
    }

    res.json({
      produce_type: pType,
      name: catalogItem.name,
      quality_status: qualityStatus,
      maturity_stage_percentage: maturityScore,
      maturity_stage_label: stageLabel,
      input_temperature: tempVal,
      input_humidity: humidityVal,
      arrhenius_multiplier: multiplier,
      remaining_shelf_life_days: remainingDays,
      optimal_storage_tip: storageTip,
      visual_analysis: `${visualDescription} (Simulated Diagnostic Network Inference)`,
      is_real_ai: false,
    });

  } catch (error: any) {
    res.status(500).json({ error: error.message || "Image classification simulation error" });
  }
});

// -------------------------------------------------------------------------
// Server Startup and Vite Integration
// -------------------------------------------------------------------------
async function startServer() {
  // Vite integration for development
  if (process.env.NODE_ENV !== "production") {
    console.log("Starting server in DEVELOPMENT mode with Vite middleware...");
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa",
    });
    app.use(vite.middlewares);
  } else {
    console.log("Starting server in PRODUCTION mode with static file server...");
    const distPath = path.join(process.cwd(), "dist");
    app.use(express.static(distPath));
    app.get("*", (req, res) => {
      res.sendFile(path.join(distPath, "index.html"));
    });
  }

  app.listen(PORT, "0.0.0.0", () => {
    console.log(`AgriShelf AI server listening on http://localhost:${PORT}`);
  });
}

startServer();
