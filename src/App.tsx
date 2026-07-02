import React, { useState, useEffect, useRef } from "react";
import {
  Leaf,
  Thermometer,
  Droplets,
  Camera,
  Upload,
  RefreshCw,
  CheckCircle,
  AlertTriangle,
  Clock,
  Sparkles,
  Info,
  TrendingDown,
  ShieldCheck,
  Scale,
  ChevronRight,
  Activity,
  Database,
  Cpu,
  Zap,
  Award,
  DollarSign,
  Calendar,
  Layers,
  ArrowRight,
  FileSpreadsheet,
  Folder,
  LogOut,
  Plus,
  ExternalLink
} from "lucide-react";
import { motion, AnimatePresence } from "motion/react";
import {
  initAuth,
  googleSignIn,
  logoutGoogle,
  createAgriShelfSpreadsheet,
  appendRowToSpreadsheet,
  listSheetsInDrive,
  saveReportToDrive
} from "./lib/googleAuth";

// Types for the Produce Catalog
interface ProduceItem {
  id: string;
  name: string;
  category: string;
  base_shelf_life: number;
  optimal_temp: number;
  optimal_humidity: number;
  description: string;
  stages: string[];
  tips?: string;
  imageUrl?: string;
}

interface PredictionResponse {
  produce_type: string;
  name: string;
  quality_status: string; // "Fertile/Healthy" or "Rotten/Defective"
  maturity_stage_percentage: number;
  maturity_stage_label: string;
  input_temperature: number;
  input_humidity: number;
  arrhenius_multiplier: number;
  remaining_shelf_life_days: number;
  optimal_storage_tip: string;
  visual_analysis: string;
  is_real_ai?: boolean;
}

// Default Catalog to ensure zero-loading lag
const DEFAULT_CATALOG: Record<string, ProduceItem> = {
  tomato: {
    id: "tomato",
    name: "Tomatoes",
    category: "Solanum lycopersicum",
    base_shelf_life: 14.0,
    optimal_temp: 4.0,
    optimal_humidity: 90.0,
    description: "Rich in lycopene. Highly sensitive to ethylene-induced ripening.",
    stages: [
      "Stage 1: Green (Unripe, firm, completely green)",
      "Stage 2: Breakers (Pink tint at blossom end, firm)",
      "Stage 3: Turning (10% to 30% pink/red, semi-firm)",
      "Stage 4: Pink/Light Red (30% to 90% red, softening)",
      "Stage 5: Red / Fully Ripe (Over 90% red, soft, sweet)"
    ],
    tips: "Store away from direct sunlight. Do not freeze.",
    imageUrl: "https://images.unsplash.com/photo-1595855759920-86582396756a?auto=format&fit=crop&w=600&q=80"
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
    tips: "Can be stored with bananas to speed ripening, or refrigerated to halt decay.",
    imageUrl: "https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=600&q=80"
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
    tips: "Keep away from odor-sensitive foods as apples absorb surrounding smells.",
    imageUrl: "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=600&q=80"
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
    tips: "Do not wash until immediately prior to consumption to avoid mold growth.",
    imageUrl: "https://images.unsplash.com/photo-1618897996318-5a901fa6ca71?auto=format&fit=crop&w=600&q=80"
  }
};

// Preset Scan Scenarios
interface PresetScenario {
  id: string;
  name: string;
  produceType: string;
  imageUrl: string;
  temp: number;
  humidity: number;
  maturity: number;
  defects: boolean;
  label: string;
  tag: string;
}

const PRESET_SCENARIOS: PresetScenario[] = [
  {
    id: "ripe_tomato",
    name: "Standard Vine Tomato",
    produceType: "tomato",
    imageUrl: "https://images.unsplash.com/photo-1595855759920-86582396756a?auto=format&fit=crop&w=600&q=80",
    temp: 18,
    humidity: 80,
    maturity: 0.5,
    defects: false,
    label: "Stage 3: Turning",
    tag: "Optimal"
  },
  {
    id: "rotten_tomato",
    name: "Defective Soft Tomato",
    produceType: "tomato",
    imageUrl: "data:image/jpeg;base64,/9j/4AAQSkZJRgABAQAAAQABAAD/2wCEAAkGBxISEhUSEhEVFRUVFxUWFRUQFRYVFRcWFxcYFxUYFxUYHSggGBolGxcXITEiJikrLi4uFx8zODMsNygtLisBCgoKDg0OGhAQGi0dHyAtLS4tLS0tLSstLS0tLS0tLS4tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLS0tLf/AABEIAOEA4QMBEQACEQEDEQH/xAAbAAEAAQUBAAAAAAAAAAAAAAAABgECAwQFB//EAD8QAAIBAgQCBwQIBQIHAAAAAAABAgMRBAUSIQYxIkFRYXGBkROhscEHIzJCUmJy8BRDgtHhFUQWM5KistLx/Q==",
    temp: 24,
    humidity: 92,
    maturity: 0.95,
    defects: true,
    label: "Stage 5: Decaying",
    tag: "Alert"
  },
  {
    id: "green_avocado",
    name: "Hard Unripe Avocado",
    produceType: "avocado",
    imageUrl: "https://images.unsplash.com/photo-1523049673857-eb18f1d7b578?auto=format&fit=crop&w=600&q=80",
    temp: 15,
    humidity: 70,
    maturity: 0.15,
    defects: false,
    label: "Stage 1: Hard Green",
    tag: "Underripe"
  },
  {
    id: "moldy_berry",
    name: "Spoiled Strawberries",
    produceType: "berry",
    imageUrl: "https://images.unsplash.com/photo-1618897996318-5a901fa6ca71?auto=format&fit=crop&w=600&q=80",
    temp: 22,
    humidity: 95,
    maturity: 0.9,
    defects: true,
    label: "Stage 5: Senescent (Mold)",
    tag: "Contaminated"
  },
  {
    id: "crisp_apple",
    name: "Fresh Granny Smith",
    produceType: "apple",
    imageUrl: "https://images.unsplash.com/photo-1560806887-1e4cd0b6cbd6?auto=format&fit=crop&w=600&q=80",
    temp: 12,
    humidity: 85,
    maturity: 0.3,
    defects: false,
    label: "Stage 2: Harvest Mature",
    tag: "Firm"
  }
];

export default function App() {
  // State variables
  const [catalog, setCatalog] = useState<Record<string, ProduceItem>>(DEFAULT_CATALOG);
  const [activeType, setActiveType] = useState<string>("tomato");
  
  // Scanner configuration
  const [temperature, setTemperature] = useState<number>(20);
  const [humidity, setHumidity] = useState<number>(75);
  const [maturityStage, setMaturityStage] = useState<number>(0.5);
  const [hasDefects, setHasDefects] = useState<boolean>(false);
  const [analysisEngine, setAnalysisEngine] = useState<"local" | "gemini">("local");
  
  // UI state
  const [isScanning, setIsScanning] = useState<boolean>(false);
  const [scanProgress, setScanProgress] = useState<number>(0);
  const [scannedImage, setScannedImage] = useState<string | null>(PRESET_SCENARIOS[0].imageUrl);
  const [isWebcamActive, setIsWebcamActive] = useState<boolean>(false);
  const [cameraError, setCameraError] = useState<string | null>(null);
  const [activePresetId, setActivePresetId] = useState<string>("ripe_tomato");

  // Output prediction result
  const [prediction, setPrediction] = useState<PredictionResponse | null>(null);

  // Google Workspace state
  const [googleUser, setGoogleUser] = useState<any | null>(null);
  const [googleToken, setGoogleToken] = useState<string | null>(null);
  const [spreadsheets, setSpreadsheets] = useState<any[]>([]);
  const [selectedSpreadsheetId, setSelectedSpreadsheetId] = useState<string>("");
  const [isWorkspaceActionLoading, setIsWorkspaceActionLoading] = useState<boolean>(false);
  const [workspaceSuccessMessage, setWorkspaceSuccessMessage] = useState<string | null>(null);
  const [workspaceErrorMessage, setWorkspaceErrorMessage] = useState<string | null>(null);

  // Initialize auth state
  useEffect(() => {
    const unsubscribe = initAuth(
      (user, token) => {
        setGoogleUser(user);
        setGoogleToken(token);
        fetchSheetsList(token);
      },
      () => {
        setGoogleUser(null);
        setGoogleToken(null);
      }
    );
    return () => unsubscribe();
  }, []);

  const fetchSheetsList = async (token: string) => {
    try {
      const files = await listSheetsInDrive(token);
      setSpreadsheets(files);
      if (files.length > 0) {
        setSelectedSpreadsheetId(files[0].id);
      }
    } catch (err: any) {
      console.error("Failed to load spreadsheets:", err);
    }
  };

  const handleGoogleLogin = async () => {
    setWorkspaceErrorMessage(null);
    try {
      const result = await googleSignIn();
      if (result) {
        setGoogleUser(result.user);
        setGoogleToken(result.accessToken);
        setWorkspaceSuccessMessage("Connected to Google Workspace successfully!");
        fetchSheetsList(result.accessToken);
        setTimeout(() => setWorkspaceSuccessMessage(null), 5000);
      }
    } catch (err: any) {
      setWorkspaceErrorMessage(err.message || "Failed to log in with Google");
    }
  };

  const handleGoogleLogout = async () => {
    setWorkspaceErrorMessage(null);
    try {
      await logoutGoogle();
      setGoogleUser(null);
      setGoogleToken(null);
      setSpreadsheets([]);
      setSelectedSpreadsheetId("");
      setWorkspaceSuccessMessage("Disconnected from Google Workspace.");
      setTimeout(() => setWorkspaceSuccessMessage(null), 5000);
    } catch (err: any) {
      setWorkspaceErrorMessage(err.message || "Failed to disconnect");
    }
  };

  const handleCreateNewSheet = async () => {
    if (!googleToken) return;
    setIsWorkspaceActionLoading(true);
    setWorkspaceErrorMessage(null);
    setWorkspaceSuccessMessage(null);
    try {
      const result = await createAgriShelfSpreadsheet(googleToken, "AgriShelf Post-Harvest Quality Logs");
      setWorkspaceSuccessMessage(`Created spreadsheet "AgriShelf Post-Harvest Quality Logs" successfully!`);
      await fetchSheetsList(googleToken);
      setSelectedSpreadsheetId(result.spreadsheetId);
    } catch (err: any) {
      setWorkspaceErrorMessage(err.message || "Failed to create Google Sheet");
    } finally {
      setIsWorkspaceActionLoading(false);
    }
  };

  const handleExportToSheet = async () => {
    if (!googleToken || !prediction) return;
    if (!selectedSpreadsheetId) {
      setWorkspaceErrorMessage("Please create or select a Google Sheet first.");
      return;
    }
    
    setIsWorkspaceActionLoading(true);
    setWorkspaceErrorMessage(null);
    setWorkspaceSuccessMessage(null);

    const basePricePerKg = 2.45;
    const currentPricePreservation = 100 - Math.round(prediction.maturity_stage_percentage * 100);
    const decayCostMetric = basePricePerKg * (prediction.maturity_stage_percentage);
    const netMarginProtection = basePricePerKg * (1 - (currentPricePreservation / 100)) * 0.85;

    const rowData = [
      new Date().toLocaleString(),
      prediction.name,
      Math.round(prediction.maturity_stage_percentage * 100),
      prediction.maturity_stage_label,
      prediction.input_temperature,
      prediction.input_humidity,
      prediction.quality_status,
      prediction.arrhenius_multiplier,
      prediction.remaining_shelf_life_days,
      currentPricePreservation,
      decayCostMetric.toFixed(2),
      netMarginProtection.toFixed(2)
    ];

    try {
      await appendRowToSpreadsheet(googleToken, selectedSpreadsheetId, rowData);
      setWorkspaceSuccessMessage(`Exported diagnostic data to the selected Google Sheet successfully!`);
      setTimeout(() => setWorkspaceSuccessMessage(null), 5000);
    } catch (err: any) {
      setWorkspaceErrorMessage(err.message || "Failed to export diagnostic data to Google Sheet.");
    } finally {
      setIsWorkspaceActionLoading(false);
    }
  };

  const handleExportReportToDrive = async () => {
    if (!googleToken || !prediction) return;
    
    setIsWorkspaceActionLoading(true);
    setWorkspaceErrorMessage(null);
    setWorkspaceSuccessMessage(null);

    const basePricePerKg = 2.45;
    const currentPricePreservation = 100 - Math.round(prediction.maturity_stage_percentage * 100);
    const decayCostMetric = basePricePerKg * (prediction.maturity_stage_percentage);
    const netMarginProtection = basePricePerKg * (1 - (currentPricePreservation / 100)) * 0.85;

    const reportContent = `# AgriShelf AI - Post-Harvest Diagnostic Quality Report
Date of Analysis: ${new Date().toLocaleString()}
Produce Specimen: ${prediction.name}

## 1. Physical & Environmental Scan
- Temperature: ${prediction.input_temperature}°C
- Relative Humidity: ${prediction.input_humidity}%
- Visual Quality Status: ${prediction.quality_status}
- Maturity Stage: ${prediction.maturity_stage_label} (${Math.round(prediction.maturity_stage_percentage * 100)}%)

## 2. Arrhenius Physiology Calculations
- Optimal Temperature for ${prediction.name}: 4°C
- Respiration Decay Multiplier: ${prediction.arrhenius_multiplier}x
- Remaining Retail Shelf Life: ${prediction.remaining_shelf_life_days} Days

## 3. Storage Economics Analysis (Per 1kg unit)
- Value Preserved: ${currentPricePreservation}% (Est: $${(basePricePerKg * (currentPricePreservation/100)).toFixed(2)}/kg)
- Ripeness Loss Penalty: -$${decayCostMetric.toFixed(2)}/kg
- Net Margin Protection: +$${netMarginProtection.toFixed(2)}/kg if cooled immediately

## 4. Cold Chain Preservation Guidance
${prediction.optimal_storage_tip}

---
Report generated by AgriShelf AI Post-Harvest Logistics Engine.
`;

    const filename = `AgriShelf_Report_${prediction.name.replace(/\s+/g, "_")}_${Date.now()}.md`;

    try {
      await saveReportToDrive(googleToken, filename, reportContent);
      setWorkspaceSuccessMessage(`Saved detailed markdown report "${filename}" to Google Drive successfully!`);
      setTimeout(() => setWorkspaceSuccessMessage(null), 6000);
    } catch (err: any) {
      setWorkspaceErrorMessage(err.message || "Failed to upload report to Google Drive.");
    } finally {
      setIsWorkspaceActionLoading(false);
    }
  };
  
  // Refs
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);

  // Load initial prediction & catalog
  useEffect(() => {
    // Fetch real catalog from backend if available
    fetch("/api/produce-catalog")
      .then((res) => {
        if (res.ok) return res.json();
        throw new Error("Local catalog fallback");
      })
      .then((data) => setCatalog(data))
      .catch((err) => console.log("Using compiled-in produce catalog details"));

    // Set initial local prediction based on default vine tomato
    triggerLocalCalculation();
  }, []);

  // Recalculate dynamically when sliders change in Local Mode
  useEffect(() => {
    if (analysisEngine === "local") {
      triggerLocalCalculation();
    }
  }, [temperature, humidity, maturityStage, hasDefects, activeType, analysisEngine]);

  // Reset preset selection if active produce type is manually toggled
  const handleTypeSelect = (typeId: string) => {
    setActiveType(typeId);
    setHasDefects(false);
    setMaturityStage(0.5);
    // Find corresponding first preset of this type if possible
    const match = PRESET_SCENARIOS.find((p) => p.produceType === typeId);
    if (match) {
      setScannedImage(match.imageUrl);
      setTemperature(match.temp);
      setHumidity(match.humidity);
      setMaturityStage(match.maturity);
      setHasDefects(match.defects);
      setActivePresetId(match.id);
    } else {
      setScannedImage(DEFAULT_CATALOG[typeId]?.imageUrl || null);
      setActivePresetId("");
    }
    // Turn off webcam if active
    stopWebcam();
  };

  // Preset quick trigger
  const handleApplyPreset = (preset: PresetScenario) => {
    setActivePresetId(preset.id);
    setActiveType(preset.produceType);
    setTemperature(preset.temp);
    setHumidity(preset.humidity);
    setMaturityStage(preset.maturity);
    setHasDefects(preset.defects);
    setScannedImage(preset.imageUrl);
    stopWebcam();
  };

  // Core Math implementation inside client to avoid lag and support offline mock mode
  const triggerLocalCalculation = () => {
    const item = catalog[activeType] || DEFAULT_CATALOG[activeType] || DEFAULT_CATALOG["tomato"];
    const baseLife = item.base_shelf_life;
    const optTemp = item.optimal_temp;
    const optHumidity = item.optimal_humidity;

    // Arrhenius Decay Math
    const Q10 = 2.0;
    const isDefectiveEffective = hasDefects || maturityStage >= 0.95;

    let remainingDays = 0;
    let multiplier = 1.0;

    if (!isDefectiveEffective) {
      const tempDiff = temperature - optTemp;
      multiplier = Math.pow(Q10, tempDiff / 10.0);
      remainingDays = (baseLife * (1.0 - maturityStage)) / multiplier;
      remainingDays = Math.max(0, remainingDays);
    }

    const roundedRemainingDays = Math.round(remainingDays * 100) / 100;
    const roundedMultiplier = Math.round(multiplier * 100) / 100;

    // Set descriptive stage label
    const stages = item.stages;
    const stageIdx = Math.min(Math.floor(maturityStage * stages.length), stages.length - 1);
    const stageLabel = stages[stageIdx];

    const qualityStatus = isDefectiveEffective ? "Rotten/Defective" : "Fertile/Healthy";

    // Dynamic advice
    let storageTip = "";
    if (isDefectiveEffective) {
      storageTip = "Isolate immediately! Defective produce releases high ethylene and harbor fungal pathogens, rapidly infecting neighboring crates.";
    } else if (temperature > optTemp + 3) {
      const saved = Math.round(roundedRemainingDays * roundedMultiplier * 10) / 10;
      storageTip = `Cooling to ${optTemp}°C halves bio-decay velocity by lowering the Arrhenius multiplier from ${roundedMultiplier}x to 1.0x, safeguarding up to ${saved} days of product shelf-life.`;
    } else {
      storageTip = `Optimal storage condition achieved! Retaining recommended humidity around ${optHumidity}% will limit cell turgor collapse and weight loss.`;
    }

    setPrediction({
      produce_type: activeType,
      name: item.name,
      quality_status: qualityStatus,
      maturity_stage_percentage: maturityStage,
      maturity_stage_label: stageLabel,
      input_temperature: temperature,
      input_humidity: humidity,
      arrhenius_multiplier: roundedMultiplier,
      remaining_shelf_life_days: roundedRemainingDays,
      optimal_storage_tip: storageTip,
      visual_analysis: `Simulation diagnostic based on physiological coefficients. Adjusted for current metadata: ${temperature}°C, ${humidity}% Relative Humidity.`,
      is_real_ai: false
    });
  };

  // Convert external Image URL to base64 via temporary canvas for API uploads
  const getBase64FromImageUrl = async (url: string): Promise<string> => {
    // If it's already base64, return it
    if (url.startsWith("data:")) return url;

    return new Promise((resolve, reject) => {
      const img = new Image();
      img.setAttribute("crossOrigin", "anonymous");
      img.onload = () => {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        if (ctx) {
          ctx.drawImage(img, 0, 0);
          try {
            const dataURL = canvas.toDataURL("image/jpeg", 0.85);
            resolve(dataURL);
          } catch (e) {
            reject(new Error("CORS protection prevented canvas reading."));
          }
        } else {
          reject(new Error("Could not construct 2D context"));
        }
      };
      img.onerror = () => {
        reject(new Error("Could not load image resource"));
      };
      img.src = url;
    });
  };

  // Execute full-scan analysis (supports both real Gemini and advanced local simulation)
  const handleTriggerAnalysis = async () => {
    setIsScanning(true);
    setScanProgress(10);
    
    // Simulate laser scanning visual phases
    const interval = setInterval(() => {
      setScanProgress((prev) => {
        if (prev >= 90) {
          clearInterval(interval);
          return 90;
        }
        return prev + 15;
      });
    }, 150);

    try {
      if (analysisEngine === "gemini" && scannedImage) {
        // Prepare base64 representation
        let uploadBase64 = scannedImage;
        try {
          if (scannedImage.startsWith("http")) {
            uploadBase64 = await getBase64FromImageUrl(scannedImage);
          }
        } catch (corsErr) {
          console.warn("Could not fetch remote image base64 directly due to CORS. Using local fallback math stream.");
        }

        // Call the server
        const response = await fetch("/api/predict-image", {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({
            imageBase64: uploadBase64,
            produce_type: activeType,
            temperature: temperature,
            humidity: humidity
          })
        });

        if (!response.ok) {
          throw new Error("Server prediction route failed. Falling back to biological formulas.");
        }

        const data: PredictionResponse = await response.json();
        setPrediction(data);
        
        // Synchronize state with backend response (e.g. if Gemini found defects or different ripeness)
        setMaturityStage(data.maturity_stage_percentage);
        setHasDefects(data.quality_status === "Rotten/Defective");

      } else {
        // Direct local math solver
        triggerLocalCalculation();
      }
    } catch (err) {
      console.error(err);
      // Fallback securely to local mathematical computation
      triggerLocalCalculation();
    } finally {
      setScanProgress(100);
      setTimeout(() => {
        setIsScanning(false);
        setScanProgress(0);
      }, 500);
    }
  };

  // Live Webcam controls
  const startWebcam = async () => {
    setCameraError(null);
    setIsWebcamActive(true);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: "environment" }
      });
      streamRef.current = stream;
      if (videoRef.current) {
        videoRef.current.srcObject = stream;
        videoRef.current.play();
      }
    } catch (err: any) {
      console.error("Camera access blocked or unavailable:", err);
      setCameraError("Unable to access camera. Check permissions or upload a file.");
      setIsWebcamActive(false);
    }
  };

  const stopWebcam = () => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    setIsWebcamActive(false);
  };

  const captureWebcamFrame = () => {
    if (videoRef.current && canvasRef.current) {
      const video = videoRef.current;
      const canvas = canvasRef.current;
      canvas.width = video.videoWidth;
      canvas.height = video.videoHeight;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
        const dataUrl = canvas.toDataURL("image/jpeg", 0.9);
        setScannedImage(dataUrl);
        setActivePresetId("");
        stopWebcam();
        
        // Proactively run analysis
        setTimeout(() => {
          handleTriggerAnalysis();
        }, 100);
      }
    }
  };

  // Drag and Drop files
  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
          setScannedImage(event.target.result as string);
          setActivePresetId("");
          stopWebcam();
          
          // Proactively run analysis
          setTimeout(() => {
            handleTriggerAnalysis();
          }, 100);
        }
      };
      reader.readAsDataURL(file);
    }
  };

  const triggerFileSelect = () => {
    fileInputRef.current?.click();
  };

  // Helper calculations for visual economics section
  const basePricePerKg = activeType === "berry" ? 8.5 : activeType === "avocado" ? 5.5 : activeType === "apple" ? 3.0 : 2.5;
  const currentPricePreservation = prediction && !hasDefects
    ? Math.max(15, Math.round((1 - maturityStage) * 100))
    : 0;
  const monetaryLossFactor = (100 - currentPricePreservation) / 100;
  const decayCostMetric = Math.round(basePricePerKg * monetaryLossFactor * 100) / 100;

  return (
    <div className="min-h-screen bg-stone text-ink font-sans flex flex-col selection:bg-leaf/20 selection:text-forest rustic-grid">
      {/* HEADER BAR */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-stone/60 px-4 py-3 shadow-sm">
        <div className="max-w-7xl mx-auto flex items-center justify-between">
          <div className="flex items-center space-x-3">
            <div className="bg-forest text-white p-2.5 rounded-xl shadow-sm flex items-center justify-center">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="w-5 h-5 animate-pulse">
                <path d="m12 10 2 2m-2 2 2-2m2-2 2 2m-2 2 2-2M3 14s.5-5.3 2-7c1.5-1.7 4.3-2 6-2 1.7 0 4.5.3 6 2 1.5 1.7 2 7 2 7"/>
                <path d="M12 22c5.5 0 10-4.5 10-10S17.5 2 12 2 2 6.5 2 12s4.5 10 10 10Z"/>
              </svg>
            </div>
            <div>
              <div className="flex items-center space-x-1.5">
                <h1 className="font-display font-bold text-xl text-forest tracking-tight leading-none">
                  AgriShelf <span className="text-leaf font-medium">AI</span>
                </h1>
                <span className="bg-forest/10 text-forest text-[10px] font-bold px-1.5 py-0.5 rounded-full uppercase tracking-wider font-mono">
                  Post-Harvest
                </span>
              </div>
              <p className="text-[11px] text-slate-500 font-medium mt-0.5">
                Post-Harvest Quality staging &amp; Arrhenius Shelf-Life Predictor
              </p>
            </div>
          </div>

          {/* Navigation Tabs (Sleek Theme style) */}
          <nav className="hidden lg:flex items-center space-x-6 text-sm font-semibold text-slate-600">
            <div className="text-forest border-b-2 border-forest pb-3 pt-3 -mb-3 cursor-pointer">
              Field Scanner
            </div>
            <div className="hover:text-forest transition-colors cursor-not-allowed opacity-60 flex items-center">
              Inventory Map <span className="text-[9px] bg-stone px-1 rounded ml-1">Pro</span>
            </div>
            <div className="hover:text-forest transition-colors cursor-not-allowed opacity-60 flex items-center">
              Retail Analytics <span className="text-[9px] bg-stone px-1 rounded ml-1">Pro</span>
            </div>
            <div className="hover:text-forest transition-colors cursor-not-allowed opacity-60 flex items-center">
              Logs <span className="text-[9px] bg-stone px-1 rounded ml-1">Pro</span>
            </div>
          </nav>

          {/* Engine Indicator & System Status */}
          <div className="flex items-center space-x-3">
            <div className="hidden md:flex items-center space-x-1.5 bg-stone/40 p-1 rounded-xl border border-stone-300/50">
              <button
                onClick={() => {
                  setAnalysisEngine("local");
                  setMaturityStage(0.5);
                  setHasDefects(false);
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                  analysisEngine === "local"
                    ? "bg-white text-forest shadow-sm border border-stone-200"
                    : "text-slate-500 hover:text-forest"
                }`}
              >
                <Cpu className="w-3.5 h-3.5 inline mr-1.5" /> Physics Simulator
              </button>
              <button
                onClick={() => {
                  setAnalysisEngine("gemini");
                }}
                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all flex items-center ${
                  analysisEngine === "gemini"
                    ? "bg-forest text-white shadow-sm"
                    : "text-slate-500 hover:text-forest"
                }`}
              >
                <Sparkles className="w-3.5 h-3.5 inline mr-1.5 animate-bounce" /> Gemini AI Diagnostics
              </button>
            </div>

            <span className="bg-[#E8F5E9] text-forest border border-[#C8E6C9] px-2.5 py-1 rounded-full text-[10px] font-bold tracking-wider uppercase hidden sm:inline-block">
              System Ready
            </span>

            <div className="w-8 h-8 rounded-full bg-stone-300/40 border border-stone-400/20 flex items-center justify-center font-bold text-xs text-forest">
              AG
            </div>
          </div>
        </div>
      </header>

      {/* CORE WORKSPACE CONTAINER */}
      <main className="max-w-7xl mx-auto px-4 py-6 flex-grow w-full grid grid-cols-1 lg:grid-cols-12 gap-6">
        
        {/* LEFT COLUMN: CONTROLS, PRESETS & IMAGES (lg:span-7) */}
        <section className="lg:col-span-7 space-y-6 flex flex-col justify-start">
          
          {/* PRODUCE SHOWCASE GALLERY */}
          <div className="bg-cream rounded-2xl p-5 border border-stone-300/70 shadow-sm">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display font-bold text-lg text-forest flex items-center">
                  <Layers className="w-5 h-5 text-forest mr-2" /> Produce Showcase Gallery
                </h2>
                <p className="text-xs text-slate-500">Select active produce category to target biological calibration parameters</p>
              </div>
              <span className="text-[10px] font-mono text-forest bg-forest/10 px-2.5 py-1 rounded-full font-bold">
                Q10 = 2.0
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              {(Object.values(catalog) as ProduceItem[]).map((item) => {
                const isActive = item.id === activeType;
                return (
                  <button
                    key={item.id}
                    onClick={() => handleTypeSelect(item.id)}
                    className={`relative p-3 rounded-xl text-left border transition-all duration-300 overflow-hidden ${
                      isActive
                        ? "border-forest bg-white ring-2 ring-forest/20 shadow-sm"
                        : "border-stone-300 bg-white hover:border-stone-400"
                    }`}
                  >
                    {/* Tiny visual thumbnail */}
                    <div className="h-10 w-full rounded-lg overflow-hidden bg-stone-100 mb-2 relative">
                      <img
                        src={item.imageUrl}
                        alt={item.name}
                        referrerPolicy="no-referrer"
                        className="w-full h-full object-cover"
                      />
                      {isActive && (
                        <div className="absolute inset-0 bg-forest/10 flex items-center justify-center">
                          <CheckCircle className="w-4 h-4 text-forest bg-white rounded-full" />
                        </div>
                      )}
                    </div>
                    <h3 className="font-display font-bold text-xs text-ink leading-none">
                      {item.name}
                    </h3>
                    <p className="font-mono text-[9px] text-slate-500 mt-1">
                      {item.category}
                    </p>
                    <div className="mt-2 flex items-center justify-between text-[10px] font-semibold text-slate-600">
                      <span>Base: <strong>{item.base_shelf_life}d</strong></span>
                      <span className="text-forest bg-forest/10 px-1 rounded">T<sub>opt</sub> {item.optimal_temp}°C</span>
                    </div>
                  </button>
                );
              })}
            </div>
          </div>

          {/* SCANNER CONSOLE */}
          <div className="bg-cream rounded-2xl p-5 border border-stone-300/70 shadow-sm flex-grow flex flex-col">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h2 className="font-display font-bold text-lg text-forest flex items-center">
                  <Camera className="w-5 h-5 text-forest mr-2" /> Post-Harvest Scan Console
                </h2>
                <p className="text-xs text-slate-500">Provide an image or stream real-time camera views</p>
              </div>
              <div className="flex space-x-1.5">
                <span className="bg-stone-200/60 text-slate-600 text-[10px] font-mono px-2 py-0.5 rounded-lg border border-stone-300/30">
                  Res: 1080px
                </span>
              </div>
            </div>

            {/* SCANNING FIELDVIEW AREA */}
            <div className="relative aspect-video rounded-2xl bg-black overflow-hidden border-8 border-white shadow-xl flex flex-col items-center justify-center text-white">
              
              {/* WEBCAM ACTIVE STREAM */}
              {isWebcamActive ? (
                <video
                  ref={videoRef}
                  className="absolute inset-0 w-full h-full object-cover"
                  playsInline
                  muted
                />
              ) : scannedImage ? (
                /* SCANNED IMAGE PRESENT */
                <img
                  src={scannedImage}
                  alt="Scanned specimen"
                  className="absolute inset-0 w-full h-full object-cover opacity-90 transition-all duration-300"
                  referrerPolicy="no-referrer"
                />
              ) : (
                /* NO SPECIMEN PLACEHOLDER */
                <div className="text-center p-6 text-slate-400">
                  <Upload className="w-12 h-12 mx-auto mb-3 text-slate-600 stroke-1" />
                  <p className="font-semibold text-sm text-stone-200">No Produce Specimen Loaded</p>
                  <p className="text-xs mt-1 text-stone-400">Upload a photo, capture from cam, or tap a preset below</p>
                </div>
              )}

              {/* TECHNICAL VIEWFINDER OVERLAY HUD */}
              <div className="absolute inset-0 pointer-events-none flex flex-col justify-between p-4 bg-gradient-to-t from-black/40 via-transparent to-black/40">
                <div className="flex justify-between items-start text-[10px] font-mono text-white/90 drop-shadow-sm leading-relaxed">
                  <div>
                    LAT: 34.0522 N / LONG: 118.2437 W<br />
                    TEMP: {temperature}°C / HUMID: {humidity}%<br />
                    SYS_OK // CORE_ACTIVE
                  </div>
                  <span className="bg-forest text-white px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider font-mono">
                    TARGET: {activeType.toUpperCase()}
                  </span>
                </div>

                {/* Target brackets */}
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-48 h-48 border-2 border-dashed border-leaf/40 rounded-2xl pointer-events-none flex items-center justify-center">
                  <div className="w-4 h-4 border-t-2 border-l-2 border-leaf absolute top-0 left-0"></div>
                  <div className="w-4 h-4 border-t-2 border-r-2 border-leaf absolute top-0 right-0"></div>
                  <div className="w-4 h-4 border-b-2 border-l-2 border-leaf absolute bottom-0 left-0"></div>
                  <div className="w-4 h-4 border-b-2 border-r-2 border-leaf absolute bottom-0 right-0"></div>
                  <span className="font-mono text-[9px] text-leaf tracking-widest uppercase opacity-75">alignment grid</span>
                </div>

                <div className="flex justify-between items-end">
                  <span className="text-[11px] font-mono text-leaf font-bold uppercase tracking-wider">
                    OBJECT: {activeType === "tomato" ? "SOLANUM LYCOPERSICUM" : activeType === "avocado" ? "PERSEA AMERICANA" : activeType === "apple" ? "MALUS DOMESTICA" : "FRAGARIA / RUBUS"} [98.2% CONF]
                  </span>
                  <span className="text-[9px] font-mono text-white/70">
                    {new Date().toLocaleTimeString()}
                  </span>
                </div>
              </div>

              {/* ANIMATED SCANNING LASER EFFECT */}
              {isScanning && (
                <div className="absolute inset-x-0 h-1.5 bg-gradient-to-r from-transparent via-leaf to-transparent shadow-[0_0_12px_#4caf50] animate-laser pointer-events-none" />
              )}

              {/* ACTION OVERLAYS IN VIEWFINDER */}
              <div className="absolute bottom-4 left-1/2 -translate-x-1/2 flex items-center space-x-3 pointer-events-auto bg-black/75 px-4 py-2 rounded-full backdrop-blur-md border border-white/10">
                {isWebcamActive ? (
                  <>
                    <button
                      onClick={captureWebcamFrame}
                      className="bg-forest hover:bg-forest/90 text-white font-bold text-xs px-4 py-2 rounded-full flex items-center transition"
                    >
                      <Camera className="w-3.5 h-3.5 mr-1.5" /> Capture Photo
                    </button>
                    <button
                      onClick={stopWebcam}
                      className="bg-red-600 hover:bg-red-700 text-white text-xs p-2 rounded-full flex items-center justify-center transition"
                      title="Cancel Camera"
                    >
                      <RefreshCw className="w-3.5 h-3.5" />
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      onClick={startWebcam}
                      className="text-white hover:text-leaf font-semibold text-xs px-2.5 py-1.5 rounded transition flex items-center"
                    >
                      <Camera className="w-3.5 h-3.5 mr-1.5 text-leaf" /> Use Webcam
                    </button>
                    <div className="h-4 w-px bg-white/20"></div>
                    <button
                      onClick={triggerFileSelect}
                      className="text-white hover:text-leaf font-semibold text-xs px-2.5 py-1.5 rounded transition flex items-center"
                    >
                      <Upload className="w-3.5 h-3.5 mr-1.5 text-leaf" /> Upload File
                    </button>
                  </>
                )}
              </div>
              <input
                type="file"
                ref={fileInputRef}
                onChange={handleFileChange}
                accept="image/*"
                className="hidden"
              />
            </div>

            {cameraError && (
              <p className="text-xs text-red-500 mt-2 text-center bg-red-50 py-1.5 rounded-lg font-medium">{cameraError}</p>
            )}

            {/* PRESET SAMPLER CLUSTERS */}
            <div className="mt-4">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider block mb-2">
                Simulated Farmer Scan Scenarios (Instant Testing)
              </span>
              <div className="flex flex-wrap gap-2">
                {PRESET_SCENARIOS.map((p) => {
                  const isSelected = p.id === activePresetId && !isWebcamActive;
                  return (
                    <button
                      key={p.id}
                      onClick={() => handleApplyPreset(p)}
                      className={`text-xs px-3 py-1.5 rounded-xl border flex items-center transition-all ${
                        isSelected
                          ? "bg-forest text-white border-forest shadow-sm"
                          : "bg-white text-slate-700 border-stone-300 hover:bg-stone-50"
                      }`}
                    >
                      <span className={`w-1.5 h-1.5 rounded-full mr-2 ${
                        p.defects ? "bg-red-500" : "bg-leaf"
                      }`} />
                      <span className="font-medium">{p.name}</span>
                      <span className="text-[9px] opacity-70 ml-1.5">({p.label.split(":")[0]})</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* SUBMIT ANALYSIS TRIGGER */}
            <div className="mt-5 pt-4 border-t border-stone-200/60 flex items-center justify-between">
              <div className="flex items-center space-x-2">
                <span className="text-xs font-semibold text-slate-500">Analysis Engine:</span>
                <select
                  value={analysisEngine}
                  onChange={(e) => setAnalysisEngine(e.target.value as "local" | "gemini")}
                  className="text-xs font-semibold text-forest bg-forest/10 rounded-lg px-2.5 py-1 border border-forest/20 outline-none"
                >
                  <option value="local">Physics Simulator (Instant)</option>
                  <option value="gemini">Gemini AI post-harvest diagnostics</option>
                </select>
              </div>

              <button
                onClick={handleTriggerAnalysis}
                disabled={isScanning || (!scannedImage && !isWebcamActive)}
                className={`px-6 py-3 rounded-2xl font-bold text-sm shadow-md transition-all flex items-center ${
                  isScanning
                    ? "bg-stone-300 text-slate-500 cursor-not-allowed shadow-none"
                    : "bg-forest hover:bg-forest/90 text-white shadow-forest/20 cursor-pointer"
                }`}
              >
                {isScanning ? (
                  <>
                    <RefreshCw className="w-4 h-4 mr-2 animate-spin" />
                    Scanning... {scanProgress}%
                  </>
                ) : (
                  <>
                    <Zap className="w-4 h-4 mr-2 text-amber-300 animate-pulse" />
                    Trigger Specimen Diagnosis
                  </>
                )}
              </button>
            </div>
          </div>

          {/* SIMULATED SENSORS PANEL (ONLY SHOWS FOR LOCAL / ADJUSTABLE PHYSICAL PARAMETERS) */}
          <div className="bg-cream rounded-2xl p-5 border border-stone-300/70 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div>
                <h3 className="font-display font-bold text-sm text-forest flex items-center">
                  <Database className="w-4 h-4 text-forest mr-2" /> Storage Microclimate Sliders
                </h3>
                <p className="text-[11px] text-slate-500">
                  Manipulate ambient environmental sensors to test biological Arrhenius degradation rates in real-time
                </p>
              </div>
              {analysisEngine === "gemini" && (
                <span className="text-[10px] bg-amber-50 text-amber-800 px-2 py-0.5 rounded font-bold font-mono">
                  Gemini Overrides Ripeness
                </span>
              )}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-2">
              
              {/* TEMPERATURE SLIDER */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span className="flex items-center"><Thermometer className="w-3.5 h-3.5 text-orange-500 mr-1" /> Temperature</span>
                  <span className="text-orange-600 font-mono bg-orange-50 px-1.5 py-0.5 rounded">{temperature}°C</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="40"
                  value={temperature}
                  onChange={(e) => setTemperature(parseInt(e.target.value))}
                  className="w-full h-1.5 bg-orange-100 rounded-lg appearance-none cursor-pointer accent-orange-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>0°C (Chilled)</span>
                  <span>Optimal: 4°C</span>
                  <span>40°C (Ambient Heat)</span>
                </div>
              </div>

              {/* HUMIDITY SLIDER */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span className="flex items-center"><Droplets className="w-3.5 h-3.5 text-blue-500 mr-1" /> Relative Humidity</span>
                  <span className="text-blue-600 font-mono bg-blue-50 px-1.5 py-0.5 rounded">{humidity}%</span>
                </div>
                <input
                  type="range"
                  min="40"
                  max="100"
                  value={humidity}
                  onChange={(e) => setHumidity(parseInt(e.target.value))}
                  className="w-full h-1.5 bg-blue-100 rounded-lg appearance-none cursor-pointer accent-blue-600"
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>40% (Dry)</span>
                  <span>Optimal: 90%</span>
                  <span>100% (Saturated)</span>
                </div>
              </div>

              {/* RIPENESS STAGE SLIDER (ONLY RELEVANT FOR LOCAL PREDICTOR MODE) */}
              <div className="space-y-2">
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span className="flex items-center"><Activity className="w-3.5 h-3.5 text-forest mr-1" /> Maturity Stage</span>
                  <span className="text-forest font-mono bg-forest/10 px-1.5 py-0.5 rounded">{Math.round(maturityStage * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0"
                  max="98"
                  step="1"
                  disabled={analysisEngine === "gemini"}
                  value={Math.round(maturityStage * 100)}
                  onChange={(e) => setMaturityStage(parseInt(e.target.value) / 100)}
                  className={`w-full h-1.5 bg-forest/20 rounded-lg appearance-none cursor-pointer accent-forest ${
                    analysisEngine === "gemini" ? "opacity-50 cursor-not-allowed" : ""
                  }`}
                />
                <div className="flex justify-between text-[10px] text-slate-400 font-mono">
                  <span>0% (Green/Hard)</span>
                  <span>50% (Ripe Peak)</span>
                  <span>100% (Decaying)</span>
                </div>
              </div>
            </div>

            <div className="mt-4 flex items-center justify-between pt-3 border-t border-stone-200/60">
              <label className="flex items-center cursor-pointer space-x-2 text-xs font-bold text-slate-600">
                <input
                  type="checkbox"
                  disabled={analysisEngine === "gemini"}
                  checked={hasDefects}
                  onChange={(e) => setHasDefects(e.target.checked)}
                  className="rounded text-red-600 focus:ring-red-500 h-4 w-4 border-slate-300 accent-red-600"
                />
                <span>Simulate Active Fungal rot, Mould or Punctures</span>
              </label>
              <p className="text-[10px] text-red-500 font-semibold font-mono">
                {hasDefects && "⚠ DEFECTIVE METRIC ACTIVATED: Remaining shelf life immediately forced to 0."}
              </p>
            </div>
          </div>
        </section>

        {/* RIGHT COLUMN: DIAGNOSTICS & METRICS DASHBOARD (lg:span-5) */}
        <section className="lg:col-span-5 space-y-6">
          <AnimatePresence mode="wait">
            {prediction && (
              <motion.div
                key={`${prediction.produce_type}-${prediction.remaining_shelf_life_days}-${prediction.arrhenius_multiplier}`}
                initial={{ opacity: 0, y: 15 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -15 }}
                transition={{ duration: 0.3 }}
                className="bg-cream rounded-2xl p-6 border border-stone-300/70 shadow-sm space-y-6"
              >
                {/* DIAGNOSTIC TITLE CARD */}
                <div className="flex justify-between items-start pb-4 border-b border-stone-200/60">
                  <div>
                    <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest block">
                      Active diagnostic output
                    </span>
                    <h2 className="font-display font-bold text-xl text-forest mt-1">
                      {prediction.name} Diagnostic Suite
                    </h2>
                  </div>
                  <div className="flex items-center space-x-1">
                    {prediction.is_real_ai ? (
                      <span className="bg-forest text-white font-mono text-[9px] font-bold px-2 py-1 rounded-full uppercase flex items-center">
                        <Sparkles className="w-2.5 h-2.5 mr-1" /> Gemini Core
                      </span>
                    ) : (
                      <span className="bg-white text-slate-600 font-mono text-[9px] font-bold px-2 py-1 rounded-full uppercase border border-stone-300">
                        Math Engine
                      </span>
                    )}
                  </div>
                </div>

                {/* COUNTDOWN TRACKER & METRIC CIRCLE (Sleek widget-style) */}
                <div className="flex flex-col items-center justify-center py-5 bg-forest text-white rounded-xl border border-forest shadow-md">
                  <div className="relative w-44 h-44 flex items-center justify-center">
                    
                    {/* Svg Circle indicator */}
                    <svg className="w-full h-full transform -rotate-90" viewBox="0 0 100 100">
                      {/* Grey Track */}
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        className="stroke-forest/20"
                        strokeWidth="7"
                        fill="transparent"
                      />
                      {/* White Accent */}
                      <circle
                        cx="50"
                        cy="50"
                        r="42"
                        className={`transition-all duration-500 ease-out ${
                          prediction.remaining_shelf_life_days === 0
                            ? "stroke-red-400"
                            : "stroke-white"
                        }`}
                        strokeWidth="8"
                        strokeDasharray="263.89"
                        strokeDashoffset={
                          263.89 -
                          (263.89 *
                            (prediction.remaining_shelf_life_days === 0
                              ? 0
                              : Math.min(
                                  100,
                                  (prediction.remaining_shelf_life_days /
                                    (catalog[activeType]?.base_shelf_life || 14)) *
                                    100
                                ))) /
                            100
                        }
                        strokeLinecap="round"
                        fill="transparent"
                      />
                    </svg>

                    {/* Numeric breakdown */}
                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                      <Clock className="w-5 h-5 text-stone-200/60 mb-1" />
                      <span className="font-display font-extrabold text-5xl text-white tracking-tight leading-none">
                        {prediction.remaining_shelf_life_days}
                      </span>
                      <span className="font-sans font-bold text-[10px] text-stone-200/80 uppercase tracking-wider mt-1">
                        Days Remaining
                      </span>
                    </div>
                  </div>

                  <p className="text-[11px] text-stone-100/90 font-medium px-4 mt-3 text-center">
                    Retail Shelf Life decay curve based on biological respiration index
                  </p>
                </div>

                {/* QUALITY & MATURITY DIAGNOSTIC PILLS */}
                <div className="grid grid-cols-2 gap-4">
                  {/* Status Badges */}
                  <div className="p-3 bg-white rounded-xl border border-stone-300/60 flex flex-col justify-between">
                    <span className="text-[9px] font-mono text-slate-400 uppercase font-bold">Visual Classification</span>
                    <div className="mt-2 flex items-center">
                      {prediction.quality_status === "Fertile/Healthy" ? (
                        <span className="w-3.5 h-3.5 rounded-full bg-leaf inline-block animate-ping mr-2 shrink-0"></span>
                      ) : (
                        <span className="w-3.5 h-3.5 rounded-full bg-red-600 inline-block mr-2 shrink-0"></span>
                      )}
                      <span className={`font-display font-bold text-sm ${
                        prediction.quality_status === "Fertile/Healthy" ? "text-forest" : "text-red-700"
                      }`}>
                        {prediction.quality_status === "Fertile/Healthy" ? "Fertile / Healthy" : "Rotten / Defective"}
                      </span>
                    </div>
                  </div>

                  <div className="p-3 bg-white rounded-xl border border-stone-300/60 flex flex-col justify-between">
                    <span className="text-[9px] font-mono text-slate-400 uppercase font-bold">Current Maturity Stage</span>
                    <span className="font-display font-bold text-sm text-slate-800 mt-2 truncate block" title={prediction.maturity_stage_label}>
                      {prediction.maturity_stage_label.split(":")[1] || prediction.maturity_stage_label}
                    </span>
                  </div>
                </div>

                {/* MATURITY STEPPER TIMELINE */}
                <div className="space-y-2">
                  <span className="text-[10px] font-mono text-slate-400 uppercase font-bold block">
                    Metabolic Maturity Stepper
                  </span>
                  <div className="relative pt-1">
                    <div className="flex mb-1.5 items-center justify-between text-[11px] font-bold text-slate-500">
                      <span>Unripe (Green)</span>
                      <span>Peak Ripe</span>
                      <span>Overripe / Senescent</span>
                    </div>
                    {/* Ripeness background line */}
                    <div className="overflow-hidden h-2.5 text-xs flex rounded-full bg-stone-200/50 relative">
                      <div
                        style={{ width: `${prediction.maturity_stage_percentage * 100}%` }}
                        className={`shadow-none flex flex-col text-center whitespace-nowrap text-white justify-center transition-all duration-300 ${
                          prediction.quality_status === "Rotten/Defective"
                            ? "bg-red-500"
                            : prediction.maturity_stage_percentage > 0.75
                            ? "bg-harvest"
                            : "bg-forest"
                        }`}
                      />
                    </div>
                    <div className="flex justify-between font-mono text-[9px] text-slate-400 mt-1">
                      <span>0.0 (Firm)</span>
                      <span>0.5 (Shelf Ripe)</span>
                      <span>1.0 (Rotting)</span>
                    </div>
                  </div>
                </div>

                {/* ARRHENIUS RATE MULTIPLIER AND ENVIRONMENTAL METRICS */}
                <div className="p-4 rounded-xl bg-orange-50 border border-orange-200/60 flex items-start space-x-3">
                  <div className="p-2.5 rounded-xl bg-orange-100 text-orange-800 flex items-center justify-center shrink-0">
                    <Activity className="w-5 h-5 text-orange-700" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-xs text-orange-950 flex items-center">
                      Respiration Decay Multiplier:{" "}
                      <span className="font-mono ml-1.5 px-2 py-0.5 bg-orange-200 text-orange-950 rounded text-sm font-bold">
                        {prediction.arrhenius_multiplier}x
                      </span>
                    </h3>
                    <p className="text-[11px] text-orange-900/90 mt-1 leading-relaxed">
                      At <strong>{prediction.input_temperature}°C</strong>, enzyme reaction kinetics run{" "}
                      <strong>{prediction.arrhenius_multiplier} times faster</strong> than optimal cold chain storage (4°C).
                    </p>
                  </div>
                </div>

                {/* VISUAL DIAGNOSTIC FINDINGS PANEL */}
                <div className="p-4 bg-white rounded-xl border border-stone-300/60 space-y-1.5">
                  <span className="text-[9px] font-mono text-slate-400 uppercase font-bold block">
                    AI Visual Diagnostic Findings
                  </span>
                  <p className="text-xs text-slate-600 leading-relaxed italic">
                    "{prediction.visual_analysis}"
                  </p>
                </div>

                {/* ACTIONABLE STORAGE ADVICE TIP */}
                <div className="p-4 rounded-xl bg-[#E8F5E9] border border-[#C8E6C9] flex items-start space-x-3">
                  <div className="p-2.5 rounded-xl bg-forest/10 text-forest flex items-center justify-center shrink-0">
                    <Info className="w-5 h-5 text-forest" />
                  </div>
                  <div>
                    <h3 className="font-display font-bold text-xs text-forest">
                      Cold Chain Preservation Guidance
                    </h3>
                    <p className="text-[11px] text-forest/90 mt-1 leading-relaxed">
                      {prediction.optimal_storage_tip}
                    </p>
                  </div>
                </div>

                {/* STORAGE ECONOMICS MODULE (THE INVESTOR PITCH HOOK) */}
                <div className="pt-4 border-t border-stone-200/60 space-y-3">
                  <div className="flex justify-between items-center">
                    <h3 className="font-display font-bold text-xs text-ink flex items-center">
                      <DollarSign className="w-4 h-4 text-forest mr-1" /> Estimated Storage Economics
                    </h3>
                    <span className="text-[9px] text-slate-400 font-mono">Per Unit metrics (1kg)</span>
                  </div>

                  <div className="grid grid-cols-2 gap-3 pt-1">
                    <div className="p-3 rounded-xl bg-white border border-stone-300/60">
                      <span className="text-[9px] text-slate-400 block font-mono">Value Preserved</span>
                      <span className="font-display font-extrabold text-forest text-lg block mt-1">
                        {currentPricePreservation}%
                      </span>
                      <span className="text-[9px] text-slate-500 font-medium">Est: ${(basePricePerKg * (currentPricePreservation/100)).toFixed(2)}/kg</span>
                    </div>

                    <div className="p-3 rounded-xl bg-white border border-stone-300/60">
                      <span className="text-[9px] text-slate-400 block font-mono">Ripeness Loss Penalty</span>
                      <span className="font-display font-extrabold text-red-600 text-lg block mt-1">
                        -${decayCostMetric.toFixed(2)}
                      </span>
                      <span className="text-[9px] text-slate-500 font-medium">Waste degradation cost</span>
                    </div>
                  </div>

                  <div className="bg-forest text-white p-3 rounded-xl text-[11px] flex items-center justify-between shadow-sm">
                    <span>Optimized Net Margin Protection:</span>
                    <strong className="font-mono text-stone-100 font-extrabold">
                      +${(basePricePerKg * (1 - (currentPricePreservation / 100)) * 0.85).toFixed(2)}/kg if cooled
                    </strong>
                  </div>
                </div>

              </motion.div>
            )}
          </AnimatePresence>

          {/* GOOGLE CLOUD & WORKSPACE INTEGRATION PANEL */}
          <div className="bg-cream rounded-2xl p-6 border border-stone-300/70 shadow-sm space-y-5">
            <div className="flex justify-between items-start pb-4 border-b border-stone-200/60">
              <div>
                <span className="text-[10px] font-mono font-bold text-slate-400 uppercase tracking-widest block">
                  Workspace Sync Engine
                </span>
                <h2 className="font-display font-bold text-lg text-forest mt-1 flex items-center">
                  <Database className="w-5 h-5 text-forest mr-2" /> Google Workspace Cloud
                </h2>
              </div>
              <div>
                {googleUser ? (
                  <span className="bg-emerald-100 text-emerald-800 border border-emerald-300 font-mono text-[9px] font-bold px-2 py-1 rounded-full uppercase flex items-center">
                    <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 mr-1.5 animate-pulse inline-block"></span>
                    Active
                  </span>
                ) : (
                  <span className="bg-stone-200 text-slate-600 border border-stone-300 font-mono text-[9px] font-bold px-2 py-1 rounded-full uppercase">
                    Offline
                  </span>
                )}
              </div>
            </div>

            <AnimatePresence mode="wait">
              {workspaceSuccessMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs rounded-xl font-medium"
                >
                  ✓ {workspaceSuccessMessage}
                </motion.div>
              )}
              {workspaceErrorMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -10 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -10 }}
                  className="p-3 bg-red-50 border border-red-200 text-red-800 text-xs rounded-xl font-medium"
                >
                  ⚠ {workspaceErrorMessage}
                </motion.div>
              )}
            </AnimatePresence>

            {!googleUser ? (
              <div className="space-y-4">
                <p className="text-xs text-slate-500 leading-relaxed">
                  Connect your Google account to log post-harvest quality reports and Arrhenius diagnostics securely to Google Sheets and Google Drive.
                </p>
                
                {/* Official Material Google Sign-In Button */}
                <button
                  onClick={handleGoogleLogin}
                  className="w-full flex justify-center py-2.5 px-4 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 transition-colors shadow-sm cursor-pointer items-center space-x-3 text-sm font-semibold text-slate-700"
                >
                  <div className="shrink-0">
                    <svg version="1.1" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" className="w-5 h-5 block">
                      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
                      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
                      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
                      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
                    </svg>
                  </div>
                  <span>Sign in with Google</span>
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {/* Logged in Profile metadata */}
                <div className="flex items-center justify-between bg-white/70 rounded-xl p-3 border border-stone-300/40">
                  <div className="flex items-center space-x-3 overflow-hidden">
                    {googleUser.photoURL ? (
                      <img
                        src={googleUser.photoURL}
                        alt="Profile"
                        referrerPolicy="no-referrer"
                        className="w-8 h-8 rounded-full border border-stone-300 shrink-0"
                      />
                    ) : (
                      <div className="w-8 h-8 rounded-full bg-forest text-white font-bold flex items-center justify-center text-xs shrink-0">
                        {googleUser.displayName?.charAt(0) || "U"}
                      </div>
                    )}
                    <div className="text-left overflow-hidden">
                      <span className="font-display font-bold text-xs text-slate-800 block truncate">
                        {googleUser.displayName || "Google Operator"}
                      </span>
                      <span className="font-mono text-[9px] text-slate-400 block truncate">
                        {googleUser.email}
                      </span>
                    </div>
                  </div>
                  
                  <button
                    onClick={handleGoogleLogout}
                    title="Sign Out"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-red-600 hover:bg-red-50 transition-colors cursor-pointer shrink-0 animate-fade-in"
                  >
                    <LogOut className="w-4 h-4" />
                  </button>
                </div>

                {/* Google Sheets Integration Section */}
                <div className="space-y-2.5">
                  <div className="flex justify-between items-center">
                    <span className="text-[10px] font-mono text-slate-400 uppercase font-bold flex items-center">
                      <FileSpreadsheet className="w-3.5 h-3.5 text-forest mr-1" /> Google Sheets Logging
                    </span>
                    <button
                      onClick={handleCreateNewSheet}
                      disabled={isWorkspaceActionLoading}
                      className="text-[10px] font-semibold text-forest hover:underline flex items-center cursor-pointer disabled:opacity-50"
                    >
                      <Plus className="w-3 h-3 mr-0.5" /> Create New Log
                    </button>
                  </div>

                  {spreadsheets.length > 0 ? (
                    <div className="space-y-2">
                      <select
                        value={selectedSpreadsheetId}
                        onChange={(e) => setSelectedSpreadsheetId(e.target.value)}
                        className="w-full text-xs p-2.5 rounded-xl border border-stone-300 bg-white focus:outline-none focus:ring-1 focus:ring-forest focus:border-forest text-slate-700 font-medium"
                      >
                        {spreadsheets.map((sheet) => (
                          <option key={sheet.id} value={sheet.id}>
                            📊 {sheet.name}
                          </option>
                        ))}
                      </select>

                      <div className="flex space-x-2">
                        <button
                          onClick={handleExportToSheet}
                          disabled={isWorkspaceActionLoading || !prediction}
                          className="flex-1 bg-forest text-white hover:bg-forest/95 disabled:opacity-50 transition-colors py-2 px-3 rounded-xl text-xs font-bold shadow-sm cursor-pointer flex items-center justify-center space-x-1.5"
                        >
                          {isWorkspaceActionLoading ? (
                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          ) : (
                            <Upload className="w-3.5 h-3.5" />
                          )}
                          <span>Export Active Scan</span>
                        </button>

                        <a
                          href={`https://docs.google.com/spreadsheets/d/${selectedSpreadsheetId}/edit`}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="p-2 border border-stone-300 rounded-xl bg-white text-slate-600 hover:bg-stone-50 transition-colors flex items-center justify-center"
                          title="Open spreadsheet in Google Sheets"
                        >
                          <ExternalLink className="w-4 h-4" />
                        </a>
                      </div>
                    </div>
                  ) : (
                    <div className="text-center p-4 rounded-xl bg-white/50 border border-stone-300/40">
                      <p className="text-[11px] text-slate-400">No AgriShelf Spreadsheet log found in your Google Drive.</p>
                      <button
                        onClick={handleCreateNewSheet}
                        disabled={isWorkspaceActionLoading}
                        className="mt-2 text-xs font-bold text-forest hover:underline inline-flex items-center"
                      >
                        {isWorkspaceActionLoading ? (
                          <RefreshCw className="w-3.5 h-3.5 animate-spin mr-1" />
                        ) : (
                          <Plus className="w-3.5 h-3.5 mr-1" />
                        )}
                        Create "AgriShelf Post-Harvest Quality Logs"
                      </button>
                    </div>
                  )}
                </div>

                {/* Google Drive Integration Section */}
                <div className="pt-2 border-t border-stone-200/60 space-y-2.5">
                  <span className="text-[10px] font-mono text-slate-400 uppercase font-bold flex items-center">
                    <Folder className="w-3.5 h-3.5 text-forest mr-1" /> Google Drive Archival
                  </span>
                  
                  <button
                    onClick={handleExportReportToDrive}
                    disabled={isWorkspaceActionLoading || !prediction}
                    className="w-full bg-white hover:bg-stone-50 border border-stone-300 text-slate-700 disabled:opacity-50 transition-colors py-2 px-3 rounded-xl text-xs font-bold shadow-sm cursor-pointer flex items-center justify-center space-x-1.5"
                  >
                    {isWorkspaceActionLoading ? (
                      <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Folder className="w-3.5 h-3.5 text-forest" />
                    )}
                    <span>Save Detailed MD Report to Drive</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </section>

      </main>

      {/* FOOTER & DEVELOPER ARCHITECTURE SCHEMATIC */}
      <footer className="bg-ink text-cream mt-12 py-10 px-4 border-t-4 border-forest">
        <div className="max-w-7xl mx-auto space-y-8">
          
          {/* Top Info section */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pb-6 border-b border-forest/30">
            <div className="space-y-2">
              <h3 className="font-display font-bold text-lg text-leaf">Physiology Equations</h3>
              <p className="text-xs text-cream/80 leading-relaxed">
                AgriShelf AI embeds the simplified Arrhenius rate constant (Q10) logic representing metabolic kinetics in perishable food plants. Respiration velocity is defined as:
              </p>
              <code className="block bg-white/10 p-2.5 rounded font-mono text-[10px] text-leaf">
                Multiplier = Q10 ^ ((T - T_opt) / 10)
              </code>
            </div>

            <div className="space-y-2">
              <h3 className="font-display font-bold text-lg text-leaf">Post-Harvest Calculation</h3>
              <p className="text-xs text-cream/80 leading-relaxed">
                The remaining shelf life decreases proportionally with current maturity stage index and accelerates exponentially with high temperature:
              </p>
              <code className="block bg-white/10 p-2.5 rounded font-mono text-[10px] text-leaf">
                L_remaining = Max(0, (L_base * (1 - Maturity_Stage)) / Multiplier)
              </code>
            </div>

            <div className="space-y-2">
              <h3 className="font-display font-bold text-lg text-leaf">Post-Harvest Quality Rule</h3>
              <p className="text-xs text-cream/80 leading-relaxed">
                Active mold, bruising, or fungal rot indicators force remaining shelf life directly to 0 days, warning packing sheds of ethylene hazards.
              </p>
              <code className="block bg-white/10 p-2.5 rounded font-mono text-[10px] text-leaf">
                if (has_defects) L_remaining = 0.0
              </code>
            </div>
          </div>

          {/* Bottom attribution */}
          <div className="flex flex-col md:flex-row items-center justify-between text-xs text-cream/70">
            <div className="flex items-center space-x-2">
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="text-leaf">
                <path d="M12 22c5.5 0 10-4.5 10-10S17.5 2 12 2 2 6.5 2 12s4.5 10 10 10Z"/>
                <path d="m12 10 2 2m-2 2 2-2"/>
              </svg>
              <span>&copy; {new Date().getFullYear()} AgriShelf AI. Designed for Post-Harvest Agro-Tech Logistics.</span>
            </div>
            <div className="mt-4 md:mt-0 flex space-x-6">
              <span className="flex items-center"><Database className="w-3.5 h-3.5 mr-1 text-leaf" /> AgriShelf Engine Ready</span>
               <span className="flex items-center"><Cpu className="w-3.5 h-3.5 mr-1 text-leaf" /> Gemini Diagnostics Ready</span>
            </div>
          </div>

        </div>
      </footer>
    </div>
  );
}
