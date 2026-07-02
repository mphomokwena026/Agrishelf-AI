import { initializeApp } from "firebase/app";
import {
  getAuth,
  signInWithPopup,
  GoogleAuthProvider,
  onAuthStateChanged,
  User,
} from "firebase/auth";
import firebaseConfig from "../../firebase-applet-config.json";

// Initialize Firebase App & Auth
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);

const provider = new GoogleAuthProvider();
// Request Workspace scopes
provider.addScope("https://www.googleapis.com/auth/drive.file");
provider.addScope("https://www.googleapis.com/auth/spreadsheets");

let isSigningIn = false;
let cachedAccessToken: string | null = null;

// Initialize auth state listener.
export const initAuth = (
  onAuthSuccess?: (user: User, token: string) => void,
  onAuthFailure?: () => void
) => {
  return onAuthStateChanged(auth, async (user: User | null) => {
    if (user) {
      if (cachedAccessToken) {
        if (onAuthSuccess) onAuthSuccess(user, cachedAccessToken);
      } else if (!isSigningIn) {
        // Look for the token in sessionStorage just in case they refreshed the page,
        // but prefer in-memory caching for live sessions as requested.
        const storedToken = sessionStorage.getItem("agrishelf_google_token");
        if (storedToken) {
          cachedAccessToken = storedToken;
          if (onAuthSuccess) onAuthSuccess(user, storedToken);
        } else {
          cachedAccessToken = null;
          if (onAuthFailure) onAuthFailure();
        }
      }
    } else {
      cachedAccessToken = null;
      sessionStorage.removeItem("agrishelf_google_token");
      if (onAuthFailure) onAuthFailure();
    }
  });
};

// Google Sign-In trigger
export const googleSignIn = async (): Promise<{ user: User; accessToken: string } | null> => {
  try {
    isSigningIn = true;
    const result = await signInWithPopup(auth, provider);
    const credential = GoogleAuthProvider.credentialFromResult(result);
    if (!credential?.accessToken) {
      throw new Error("Failed to get access token from Google Auth");
    }

    cachedAccessToken = credential.accessToken;
    sessionStorage.setItem("agrishelf_google_token", cachedAccessToken);
    return { user: result.user, accessToken: cachedAccessToken };
  } catch (error: any) {
    console.error("Google Sign-In Error:", error);
    throw error;
  } finally {
    isSigningIn = false;
  }
};

// Logout helper
export const logoutGoogle = async () => {
  await auth.signOut();
  cachedAccessToken = null;
  sessionStorage.removeItem("agrishelf_google_token");
};

// Google Sheets API: Create a new spreadsheet
export const createAgriShelfSpreadsheet = async (
  token: string,
  title: string
): Promise<{ spreadsheetId: string; url: string }> => {
  const response = await fetch("https://sheets.googleapis.com/v4/spreadsheets", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      properties: {
        title: title,
      },
      sheets: [
        {
          properties: {
            title: "Post-Harvest Quality Logs",
          },
        },
      ],
    }),
  });

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || "Failed to create spreadsheet");
  }

  const data = await response.json();
  const spreadsheetId = data.spreadsheetId;

  // Initialize the sheet with headers
  const headers = [
    "Timestamp",
    "Produce Specimen",
    "Maturity Stage (%)",
    "Maturity Label",
    "Temperature (°C)",
    "Humidity (%)",
    "Quality Status",
    "Arrhenius Multiplier",
    "Remaining Shelf Life (Days)",
    "Value Preserved (%)",
    "Ripeness Penalty ($/kg)",
    "Net Margin Protection ($/kg)",
  ];

  await appendRowToSpreadsheet(token, spreadsheetId, headers);

  return {
    spreadsheetId,
    url: `https://docs.google.com/spreadsheets/d/${spreadsheetId}/edit`,
  };
};

// Google Sheets API: Append row to spreadsheet
export const appendRowToSpreadsheet = async (
  token: string,
  spreadsheetId: string,
  rowValues: any[]
): Promise<void> => {
  const range = "'Post-Harvest Quality Logs'!A:L";
  const response = await fetch(
    `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
      range
    )}:append?valueInputOption=USER_ENTERED`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        values: [rowValues],
      }),
    }
  );

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || "Failed to append row to spreadsheet");
  }
};

// Google Drive API: List existing spreadsheets
export const listSheetsInDrive = async (
  token: string
): Promise<Array<{ id: string; name: string; mimeType: string }>> => {
  const response = await fetch(
    "https://www.googleapis.com/drive/v3/files?q=mimeType%3D'application%2Fvnd.google-apps.spreadsheet'+and+trashed%3Dfalse&orderBy=modifiedTime+desc&pageSize=20",
    {
      headers: {
        Authorization: `Bearer ${token}`,
      },
    }
  );

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || "Failed to search Drive files");
  }

  const data = await response.json();
  return data.files || [];
};

// Google Drive API: Multipart file upload (Markdown report)
export const saveReportToDrive = async (
  token: string,
  filename: string,
  content: string
): Promise<{ fileId: string; url: string }> => {
  const metadata = {
    name: filename,
    mimeType: "text/markdown",
  };

  const boundary = "agrishelf_upload_boundary_xyz";
  const delimiter = `\r\n--${boundary}\r\n`;
  const closeDelimiter = `\r\n--${boundary}--`;

  const body =
    delimiter +
    "Content-Type: application/json; charset=UTF-8\r\n\r\n" +
    JSON.stringify(metadata) +
    delimiter +
    "Content-Type: text/markdown; charset=UTF-8\r\n\r\n" +
    content +
    closeDelimiter;

  const response = await fetch(
    "https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart",
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
      },
      body: body,
    }
  );

  if (!response.ok) {
    const err = await response.json();
    throw new Error(err.error?.message || "Failed to upload file to Google Drive");
  }

  const data = await response.json();
  return {
    fileId: data.id,
    url: `https://drive.google.com/file/d/${data.id}/view`,
  };
};
