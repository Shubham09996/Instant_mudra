import crypto from "crypto";
import fs from "fs";
import path from "path";

function resolveCloudinaryConfig() {
  let cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
  let apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
  let apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();

  if (!cloudName && !apiKey && !apiSecret && !process.env.CLOUDINARY_URL) {
    try {
      const envFile = path.resolve(process.cwd(), ".env");
      if (fs.existsSync(envFile)) {
        for (const line of fs.readFileSync(envFile, "utf8").split(/\r?\n/)) {
          const m = line.match(/^\s*(CLOUDINARY_[A-Z_]+)\s*=\s*(.*)\s*$/);
          if (m && !process.env[m[1]]) {
            process.env[m[1]] = m[2].replace(/^['"]|['"]$/g, "");
          }
        }
        cloudName = (process.env.CLOUDINARY_CLOUD_NAME || "").trim();
        apiKey = (process.env.CLOUDINARY_API_KEY || "").trim();
        apiSecret = (process.env.CLOUDINARY_API_SECRET || "").trim();
      }
    } catch {}
  }

  if ((!cloudName || !apiKey || !apiSecret) && process.env.CLOUDINARY_URL) {
    const m = String(process.env.CLOUDINARY_URL)
      .trim()
      .match(/^cloudinary:\/\/([^:]+):([^@]+)@([^/\s]+)$/i);
    if (m) {
      apiKey = apiKey || decodeURIComponent(m[1]);
      apiSecret = apiSecret || decodeURIComponent(m[2]);
      cloudName = cloudName || decodeURIComponent(m[3]);
    }
  }
  return { cloudName, apiKey, apiSecret };
}

export function isCloudinaryConfigured() {
  const cfg = resolveCloudinaryConfig();
  return Boolean(cfg.cloudName && cfg.apiKey && cfg.apiSecret);
}

function signParams(params, apiSecret) {
  const clean = {};
  for (const [k, v] of Object.entries(params || {})) {
    if (v !== undefined && v !== null && v !== "") {
      clean[k] = String(v);
    }
  }
  const str =
    Object.keys(clean)
      .sort()
      .map((k) => `${k}=${clean[k]}`)
      .join("&") + apiSecret;
  return crypto.createHash("sha1").update(str).digest("hex");
}

function detectResourceType(fileNameOrMime, explicitType) {
  if (explicitType && explicitType !== "auto") return explicitType;
  const s = String(fileNameOrMime || "").toLowerCase();
  if (/(\.mp4|\.webm|\.mov|\.avi|\.mkv|\.mp3|\.wav|\.ogg|\.aac|\.m4a)$|^(video|audio)\//.test(s)) {
    return "video";
  }
  return "auto";
}

export async function uploadBufferToCloudinary(buffer, options = {}) {
  if (!buffer || buffer.length === 0) return null;
  const cfg = resolveCloudinaryConfig();
  if (!cfg.cloudName || !cfg.apiKey || !cfg.apiSecret) {
    return null;
  }

  const folder = String(options.folder || "instant_mudra_documents").replace(/^\/+|\/+$/g, "");
  const rawPublicId = options.publicId
    ? String(options.publicId).replace(/\.[^/.]+$/, "")
    : `${options.userId || "doc"}_${Date.now()}`;
  const resourceType = detectResourceType(options.mimeType || options.fileName, options.resourceType);
  const mimeType = options.mimeType || "application/octet-stream";
  const uploadFileName = options.fileName || rawPublicId;
  const timestamp = Math.floor(Date.now() / 1000);

  const paramsToSign = {
    folder,
    invalidate: "true",
    overwrite: "true",
    public_id: rawPublicId,
    timestamp: String(timestamp),
  };
  const signature = signParams(paramsToSign, cfg.apiSecret);

  const formData = new FormData();
  formData.append("file", new Blob([buffer], { type: mimeType }), uploadFileName);
  formData.append("api_key", cfg.apiKey);
  formData.append("timestamp", String(timestamp));
  formData.append("folder", folder);
  formData.append("public_id", rawPublicId);
  formData.append("overwrite", "true");
  formData.append("invalidate", "true");
  formData.append("signature", signature);

  const endpoint = `https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/upload`;
  const resp = await fetch(endpoint, { method: "POST", body: formData });
  const data = await resp.json().catch(() => ({}));

  if (!resp.ok || !data || !data.secure_url) {
    throw new Error(`[Cloudinary Upload Failed]: ${data?.error?.message || `HTTP ${resp.status}`}`);
  }

  console.log(`[Cloudinary] Uploaded (${data.resource_type}): ${data.secure_url}`);
  return {
    secureUrl: data.secure_url,
    secure_url: data.secure_url,
    url: data.secure_url,
    publicId: data.public_id,
    public_id: data.public_id,
    resourceType: data.resource_type,
    format: data.format,
    bytes: data.bytes || buffer.length,
  };
}

export async function uploadBase64ToCloudinary(base64String, options = {}) {
  if (!base64String || typeof base64String !== "string") return null;
  let mimeType = options.mimeType;
  const match = base64String.match(/^data:([A-Za-z-+\/]+);base64,/);
  if (match && match[1]) mimeType = mimeType || match[1];
  const cleanB64 = base64String.replace(/^data:.*?;base64,/, "");
  const buffer = Buffer.from(cleanB64, "base64");
  return uploadBufferToCloudinary(buffer, { ...options, mimeType });
}

export async function fetchCloudinaryBuffer(fileUrl) {
  if (!fileUrl) return null;
  try {
    const resp = await fetch(fileUrl);
    if (resp.ok) {
      return Buffer.from(await resp.arrayBuffer());
    }
    const cfg = resolveCloudinaryConfig();
    if ((resp.status === 401 || resp.status === 403) && cfg.cloudName && cfg.apiKey && cfg.apiSecret && fileUrl.includes("res.cloudinary.com")) {
      const parsed = fileUrl.match(/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/(?:upload|authenticated)\/(?:v\d+\/)?(.+)$/i);
      if (parsed) {
        const rt = parsed[1].toLowerCase();
        let fullId = decodeURIComponent(parsed[2].split("?")[0]);
        let format = "";
        if (rt !== "raw") {
          const extM = fullId.match(/\.([a-z0-9]+)$/i);
          if (extM) {
            format = extM[1];
            fullId = fullId.slice(0, -extM[0].length);
          }
        }
        const ts = Math.floor(Date.now() / 1000);
        const params = { public_id: fullId, timestamp: String(ts), type: "upload" };
        if (format) params.format = format;
        const signature = signParams(params, cfg.apiSecret);
        const qs = new URLSearchParams({ ...params, api_key: cfg.apiKey, signature }).toString();
        const apiResp = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/${rt}/download?${qs}`);
        if (apiResp.ok) {
          return Buffer.from(await apiResp.arrayBuffer());
        }
      }
    }
  } catch (err) {
    console.warn("[Cloudinary] fetchCloudinaryBuffer warning:", err.message);
  }
  return null;
}

export async function deleteFromCloudinary(publicIdOrUrl, options = {}) {
  const cfg = resolveCloudinaryConfig();
  if (!cfg.cloudName || !cfg.apiKey || !cfg.apiSecret || !publicIdOrUrl) return null;
  try {
    let publicId = String(publicIdOrUrl);
    let resourceType = options.resourceType || "image";
    if (publicId.startsWith("http://") || publicId.startsWith("https://")) {
      const m = publicId.match(/res\.cloudinary\.com\/[^/]+\/(image|video|raw)\/(?:upload|authenticated)\/(?:v\d+\/)?(.+?)(?:\.[a-zA-Z0-9]+)?$/i);
      if (m) {
        resourceType = m[1].toLowerCase();
        publicId = decodeURIComponent(m[2]);
      } else {
        publicId = path.parse(publicId).name;
      }
    }
    const ts = Math.floor(Date.now() / 1000);
    const signature = signParams({ public_id: publicId, timestamp: String(ts) }, cfg.apiSecret);
    const fd = new FormData();
    fd.append("public_id", publicId);
    fd.append("api_key", cfg.apiKey);
    fd.append("timestamp", String(ts));
    fd.append("signature", signature);
    const resp = await fetch(`https://api.cloudinary.com/v1_1/${cfg.cloudName}/${resourceType}/destroy`, { method: "POST", body: fd });
    return await resp.json().catch(() => null);
  } catch (err) {
    console.warn("[Cloudinary] deleteFromCloudinary warning:", err.message);
    return null;
  }
}
