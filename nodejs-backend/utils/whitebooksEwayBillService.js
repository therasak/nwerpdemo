// HTTP client for the Whitebooks E-Way Bill sandbox/production API.
// Docs: https://whitebooks.in/api/eway/e-way-bill-sandbox-api/
//
// Confirmed against the live sandbox (2026-08-29 onward): there is no
// client-visible bearer token -- /authenticate always returns the same
// generic `{"status_cd":"1","status_desc":"If authentication succeeds"}`
// with nothing usable in the body, headers, or Set-Cookie (checked
// extensively: GET/POST, real and placeholder credentials, raw vs
// percent-encoded query strings, even Whitebooks' own dashboard console).
//
// BUT it does appear to establish/refresh a short-lived server-side session
// for the calling client_id+gstin pair: genewaybill succeeds shortly after
// an authenticate() call and starts failing again with "Invalid
// authentication token" once enough time passes without one (observed
// directly -- the exact same request payload that succeeded twice started
// failing again after a gap with no authenticate() calls). The TTL isn't
// known, so callApi() pings authenticate() before every real operation
// rather than caching/guessing a window.
//
// Separately: the "gstin" header value must be the exact GSTIN the calling
// client_id/client_secret pair is provisioned for on Whitebooks' side -- a
// mismatched value ALSO surfaces as "Invalid GSTIN for this user" or,
// confusingly, sometimes the same "Invalid authentication token" text. Two
// different root causes can produce the same error message here.
//
// GSTIN IS environment config, not business data: each client_id/
// client_secret pair is provisioned by Whitebooks for exactly one GSTIN.
// The sandbox account here is provisioned for a specific demo GSTIN
// (assigned by Whitebooks for testing, not something we chose) -- confirmed
// directly: calling with the real CompanySettings.gstin instead fails with
// this same "Invalid authentication token" text (also matches NIC error 111,
// "GSTIN is not registered to this GSP"). Production credentials will be
// provisioned for the real company GSTIN, so getActiveFromParty() falls back
// to CompanySettings there. Every call still takes gstin as an explicit
// parameter (rather than only reading it from config) so the caller can be
// deliberate about which identity it's filing as.
//
// NIC/Whitebooks wrap failures as HTTP 200 with status_cd "0", so every call
// here checks status_cd explicitly rather than trusting response.ok alone.

const { resolveEwayBillErrorMessage } = require('./ewayBillErrorCodes');

// dotenv does not trim unquoted values -- a stray trailing space in .env
// previously caused a silent failure here, so every value is trimmed.
const env = (key, fallback = '') => (process.env[key] ?? fallback).trim();

// ---------------------------------------------------------------------------
// Environment selection: WHITEBOOKS_EWB_ENV=sandbox|production picks which
// credential set to use, so switching environments is a config change, not a
// code change. Production credentials are entirely separate from sandbox
// ones and must never be reused across environments.
// ---------------------------------------------------------------------------

const getConfig = () => {
  const targetEnv = env('WHITEBOOKS_EWB_ENV', 'sandbox').toLowerCase();
  const prefix = targetEnv === 'production' ? 'WHITEBOOKS_EWB_PRODUCTION_' : 'WHITEBOOKS_EWB_SANDBOX_';

  const baseUrl = env(`${prefix}BASE_URL`);
  const clientId = env(`${prefix}CLIENT_ID`);
  const clientSecret = env(`${prefix}CLIENT_SECRET`);
  const email = env(`${prefix}EMAIL`);
  const gstin = env(`${prefix}GSTIN`);
  const ipAddress = env(`${prefix}IP`, '0.0.0.000');
  const irp = env(`${prefix}IRP`);
  const username = env(`${prefix}USERNAME`);
  const password = env(`${prefix}PASSWORD`);

  // Optional -- only needed when this environment's GSTIN doesn't belong to
  // CompanySettings' real address (i.e. sandbox's demo GSTIN). Left blank in
  // production, where CompanySettings' real address is already correct.
  const fromTrdName = env(`${prefix}FROM_TRDNAME`);
  const fromAddr1 = env(`${prefix}FROM_ADDR1`);
  const fromAddr2 = env(`${prefix}FROM_ADDR2`);
  const fromPlace = env(`${prefix}FROM_PLACE`);
  const fromPincode = env(`${prefix}FROM_PINCODE`);

  if (!baseUrl || !clientId || !clientSecret || !email || !gstin) {
    throw new Error(
      `Whitebooks E-Way Bill credentials are not fully configured for env "${targetEnv}". ` +
      `Set ${prefix}BASE_URL, ${prefix}CLIENT_ID, ${prefix}CLIENT_SECRET, ${prefix}EMAIL and ${prefix}GSTIN in .env`
    );
  }

  return {
    env: targetEnv, baseUrl, clientId, clientSecret, email, gstin, ipAddress, irp, username, password,
    fromTrdName, fromAddr1, fromAddr2, fromPlace, fromPincode
  };
};

// Sibling of "ewayapi" under v1.03, e.g.
// https://apisandbox.whitebooks.in/ewaybillapi/v1.03/ewayapi -> .../v1.03/authenticate
const authBaseUrl = (baseUrl) => baseUrl.replace(/\/ewayapi\/?$/, '') + '/authenticate';

// client_id/client_secret/gstin/ip_address are headers on every call. gstin
// is passed in per call (see module header) rather than read from config.
const credentialHeaders = (config, gstin) => ({
  client_id: config.clientId,
  client_secret: config.clientSecret,
  gstin,
  ip_address: config.ipAddress
});

// NIC/Whitebooks often stuff the actual error inside status_desc/message/error
// as either a JSON-encoded string or an already-parsed array of
// {errorCode/errorMessage}-style objects, e.g. the real response body
// `{ error: [{ errorCode: '728', errorMessage: '728' }], irp: 'NIC1',
// status_cd: '0' }` -- note errorMessage there is just the code repeated,
// not an actual description. Left as-is, this either surfaces as garbled
// JSON or a meaningless numeric "message" in a user-facing toast. This
// normalizes both shapes and resolves bare/unhelpful codes against NIC's
// official error code list (see ewayBillErrorCodes.js).

// A candidate value (data.status_desc, data.error, etc) may already be a
// parsed object/array (typical -- the HTTP client parses the JSON body for
// us) or a JSON-encoded string nested inside a string field. Normalize both
// to a real JS value, or null if there's nothing usable here.
const toParsedValue = (raw) => {
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'string') return raw;
  const trimmed = raw.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('[') || trimmed.startsWith('{')) {
    try {
      return JSON.parse(trimmed);
    } catch {
      return trimmed; // Looked like JSON but wasn't -- treat as plain text.
    }
  }
  return trimmed;
};

const messagesFromErrorList = (list) => list
  .map((item) => {
    if (typeof item === 'string') return item;
    if (!item || typeof item !== 'object') return null;
    const code = item.errorCode ?? item.ErrorCode ?? item.errorCodes ?? item.ErrorCodes ?? item.error_code;
    const rawMessage = item.errorMessage ?? item.ErrorMessage ?? item.errorDesc ?? item.ErrorDesc
      ?? item.error_message ?? item.message ?? item.Message;
    return resolveEwayBillErrorMessage(code, rawMessage);
  })
  .filter(Boolean);

const extractProviderErrorMessage = (data, response, context) => {
  const candidates = [data?.status_desc, data?.message, data?.error, data?.Error];

  for (const raw of candidates) {
    const value = toParsedValue(raw);
    if (value === null) continue;

    if (typeof value === 'string') return value;

    const list = Array.isArray(value)
      ? value
      : Array.isArray(value?.error)
        ? value.error
        : Array.isArray(value?.errors)
          ? value.errors
          : [value];

    const messages = messagesFromErrorList(list);
    if (messages.length) return messages.join('; ');

    return JSON.stringify(value);
  }

  return `Whitebooks ${context} failed with status ${response.status}`;
};

const assertSuccess = (data, response, context) => {
  if (!response.ok || !data || data.status_cd === '0' || data.status_cd === 0) {
    const message = extractProviderErrorMessage(data, response, context);
    const error = new Error(message);
    error.status = response.status;
    error.data = data;
    throw error;
  }
};

// ---------------------------------------------------------------------------
// Resilient fetch: retries transient failures (network errors, 5xx) with
// backoff. Never retries a deterministic business-logic rejection (HTTP 200
// with status_cd "0" for a bad GSTIN, out-of-range distance, etc.) -- a retry
// would just fail the same way again and waste the provider's rate limit.
// ---------------------------------------------------------------------------

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const fetchWithRetry = async (url, options, { retries = 2, backoffMs = 500 } = {}) => {
  let lastErr;
  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const response = await fetch(url, options);
      if (response.status >= 500 && attempt < retries) {
        await sleep(backoffMs * 2 ** attempt);
        continue;
      }
      return response;
    } catch (err) {
      lastErr = err;
      if (attempt < retries) {
        await sleep(backoffMs * 2 ** attempt);
        continue;
      }
    }
  }
  throw lastErr || new Error(`Request to ${url} failed after ${retries + 1} attempts`);
};

// ---------------------------------------------------------------------------
// Audit hook: every provider call reports itself here so the caller (the
// controller layer, which owns the DB connection) can persist a queryable
// request/response log without this module needing to know about Mongoose.
// Defaults to a no-op; wire it once via setAuditLogger().
// ---------------------------------------------------------------------------

let auditLogger = async () => {};
const setAuditLogger = (fn) => {
  auditLogger = fn || (async () => {});
};

const recordAudit = (entry) => {
  Promise.resolve(auditLogger(entry)).catch((err) => {
    console.error('E-Way Bill audit logging failed (non-fatal):', err.message);
  });
};

// ---------------------------------------------------------------------------
// /authenticate never returns a client-visible token, but empirically it
// looks like it establishes/refreshes a short-lived server-side session for
// this client_id+gstin pair: genewaybill succeeds shortly after an
// authenticate() call and starts failing with "Invalid authentication
// token" again once enough time has passed without one. The exact TTL isn't
// known, so rather than guess a safe caching window, ping it before every
// real operation -- it's cheap, and reliability matters more than saving one
// extra request per call.
// ---------------------------------------------------------------------------

const authenticate = async (gstin) => {
  const config = getConfig();

  const url = `${authBaseUrl(config.baseUrl)}?${new URLSearchParams({
    email: config.email,
    username: config.username,
    password: config.password,
    irp: config.irp
  })}`;

  const startedAt = Date.now();
  const response = await fetchWithRetry(url, {
    method: 'GET',
    headers: credentialHeaders(config, gstin)
  });

  const data = await response.json().catch(() => null);

  recordAudit({
    operation: 'authenticate',
    env: config.env,
    requestUrl: url.replace(/password=[^&]+/, 'password=***'),
    responseStatus: response.status,
    responseBody: data,
    success: response.ok && data?.status_cd !== '0',
    durationMs: Date.now() - startedAt
  });

  assertSuccess(data, response, 'authenticate');
  return data;
};

// ---------------------------------------------------------------------------
// Generic call: pings /authenticate to (re-)establish the session, then
// headers + query params + JSON body -- no client-visible token involved.
// ---------------------------------------------------------------------------

const callApi = async (operation, path, gstin, { queryParams = {}, payload, context = {} } = {}) => {
  const config = getConfig();

  await authenticate(gstin);

  const url = `${config.baseUrl}/${path}?${new URLSearchParams({ email: config.email, irp: config.irp, ...queryParams })}`;
  const startedAt = Date.now();

  const response = await fetchWithRetry(url, {
    method: 'POST',
    headers: {
      ...credentialHeaders(config, gstin),
      'Content-Type': 'application/json'
    },
    body: payload ? JSON.stringify(payload) : undefined
  });

  const data = await response.json().catch(() => null);

  recordAudit({
    ...context,
    operation,
    env: config.env,
    requestUrl: url,
    requestPayload: payload || null,
    responseStatus: response.status,
    responseBody: data,
    success: response.ok && data?.status_cd !== '0',
    durationMs: Date.now() - startedAt
  });

  assertSuccess(data, response, operation);
  return data;
};

// ---------------------------------------------------------------------------
// Real-time operations. `gstin` is the fromGstin this call is filing as --
// it must match what this client_id/client_secret pair is provisioned for.
// generateEwayBill and cancelEwayBill's endpoint slugs are confirmed against
// the live sandbox (note cancel is "canewb", not the more obvious
// "canewaybill" -- Whitebooks' naming isn't fully consistent with
// genewaybill's pattern). extend/updateVehicle/getDetails are still
// unconfirmed guesses and will need the same debug-against-the-real-
// response treatment before they can be trusted.
// ---------------------------------------------------------------------------

// CONFIRMED endpoint slug ("genewaybill") and auth shape. Payload shape: see
// ewayBillPayloadBuilder.js.
const generateEwayBill = (gstin, payload, context = {}) =>
  callApi('generate', 'genewaybill', gstin, { payload, context });

// CONFIRMED endpoint slug ("canewb", NOT "canewaybill" -- verified directly
// against the sandbox: {"data":{"ewayBillNo":"...","cancelDate":"..."},
// "status_cd":"1","status_desc":"EWAYBILL request succeeds"}). Cancellation
// requires the reason code NIC defines: 1=Duplicate, 2=Order Cancelled,
// 3=Data Entry Mistake, 4=Others.
const cancelEwayBill = (gstin, ewayBillNumber, cancelReasonCode, cancelRemarks = '', context = {}) =>
  callApi('cancel', 'canewb', gstin, {
    payload: { ewbNo: ewayBillNumber, cancelRsnCode: cancelReasonCode, cancelRmrk: cancelRemarks },
    context
  });

// UNCONFIRMED endpoint slug -- NIC's action name is "EXTENDVALIDITY".
const extendEwayBillValidity = (gstin, payload, context = {}) =>
  callApi('extend', 'extendvalidity', gstin, { payload, context });

// UNCONFIRMED endpoint slug -- NIC's action name is "VEHEWB" (Part-B / vehicle update).
const updateVehicle = (gstin, payload, context = {}) =>
  callApi('updateVehicle', 'vehewb', gstin, { payload, context });

// UNCONFIRMED endpoint slug -- NIC's action name is "GetEwayBill".
const getEwayBillDetails = (gstin, ewayBillNumber, context = {}) =>
  callApi('getDetails', 'getewaybill', gstin, { queryParams: { ewbNo: ewayBillNumber }, context });

// The full "from" party this environment is provisioned for -- GSTIN plus
// address, as ONE consistent unit (see ewayBillPayloadBuilder.js for why
// GSTIN and address can't be sourced independently). trdName/addr1/etc are
// empty strings when not configured, signaling "use CompanySettings" for
// address (production default) while still using this GSTIN.
const getActiveFromParty = () => {
  const config = getConfig();
  return {
    gstin: config.gstin,
    trdName: config.fromTrdName,
    addr1: config.fromAddr1,
    addr2: config.fromAddr2,
    place: config.fromPlace,
    pincode: config.fromPincode
  };
};

module.exports = {
  setAuditLogger,
  getActiveFromParty,
  authenticate,
  generateEwayBill,
  cancelEwayBill,
  extendEwayBillValidity,
  updateVehicle,
  getEwayBillDetails
};
