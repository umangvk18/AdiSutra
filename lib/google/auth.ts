import "server-only";
import { google } from "googleapis";

function getOAuth2Client() {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;
  const refreshToken = process.env.GOOGLE_REFRESH_TOKEN;

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error(
      "Missing Google OAuth env vars (GOOGLE_CLIENT_ID / GOOGLE_CLIENT_SECRET / GOOGLE_REFRESH_TOKEN)"
    );
  }

  const client = new google.auth.OAuth2(clientId, clientSecret);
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

let sheets: ReturnType<typeof google.sheets> | undefined;
let drive: ReturnType<typeof google.drive> | undefined;

export function getSheetsClient() {
  if (!sheets) {
    sheets = google.sheets({ version: "v4", auth: getSharedAuth() });
  }
  return sheets;
}

export function getDriveClient() {
  if (!drive) {
    drive = google.drive({ version: "v3", auth: getSharedAuth() });
  }
  return drive;
}
