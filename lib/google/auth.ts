import "server-only";
// The small per-service packages, NOT the all-in-one "googleapis" package:
// that one bundles every Google API (~200MB) and took ~3.4s just to load,
// which every cold start on Vercel paid. These load in ~0.4s.
import { sheets as sheetsApi } from "@googleapis/sheets";
import { drive as driveApi } from "@googleapis/drive";
import { OAuth2Client } from "google-auth-library";

function getOAuth2Client() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Google OAuth env vars (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN)"
    );
  }

  const client = new OAuth2Client(clientId, clientSecret);
  client.setCredentials({ refresh_token: refreshToken });
  return client;
}

let oauthClient: ReturnType<typeof getOAuth2Client> | undefined;

/** One shared OAuth client, so Sheets, Drive and raw fetches reuse the same access token. */
function getSharedAuth() {
  if (!oauthClient) oauthClient = getOAuth2Client();
  return oauthClient;
}

/** A current access token, for calling Google URLs directly with fetch(). */
export async function getGoogleAccessToken(): Promise<string> {
  const { token } = await getSharedAuth().getAccessToken();
  if (!token) throw new Error("Could not get a Google access token");
  return token;
}

let sheets: ReturnType<typeof sheetsApi> | undefined;
let drive: ReturnType<typeof driveApi> | undefined;

export function getSheetsClient() {
  if (!sheets) {
    sheets = sheetsApi({ version: "v4", auth: getSharedAuth() });
  }
  return sheets;
}

export function getDriveClient() {
  if (!drive) {
    drive = driveApi({ version: "v3", auth: getSharedAuth() });
  }
  return drive;
}
