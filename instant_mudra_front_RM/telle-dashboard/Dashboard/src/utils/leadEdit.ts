import { toast } from "sonner";
import { apiFetch } from "./api";

export function resolveEditableLeadId(loan: any, fallbackLoan?: any): string | number | null {
  const candidate =
    loan?.id ||
    loan?.lead_id ||
    loan?.leadId ||
    loan?.lead_number ||
    fallbackLoan?.id ||
    fallbackLoan?.lead_id ||
    fallbackLoan?.leadId ||
    fallbackLoan?.lead_number ||
    null;
  if (!candidate) return null;
  if (typeof candidate === "string") {
    const cleaned = candidate.replace(/^GP-LEAD-/i, "").replace(/^USR-/i, "").trim();
    return cleaned || candidate;
  }
  return candidate;
}

export async function parseJsonSafely(res: Response): Promise<any> {
  const text = await res.text();
  if (!text) return {};
  try {
    return JSON.parse(text);
  } catch {
    return { status: "error", message: text.slice(0, 200) };
  }
}

export async function submitLeadEdit(leadId: string | number, payload: Record<string, any>): Promise<Response> {
  let res = await apiFetch(`/telecaller/lead/${leadId}/edit`, {
    method: "POST",
    body: JSON.stringify(payload),
  });
  if (res.status === 404 || res.status === 405) {
    const putRes = await apiFetch(`/telecaller/lead/${leadId}/edit`, {
      method: "PUT",
      body: JSON.stringify(payload),
    }).catch(() => null);
    if (putRes) res = putRes;
  }
  return res;
}

export interface SaveLeadFieldsOptions {
  changedFields?: string[];
  successMessage?: string;
  errorMessage?: string;
  onSuccessData?: (updatedLead: any) => void;
  onReload?: () => void;
}

/**
 * Persists a partial dictionary of lead/customer fields to `/telecaller/lead/:id/edit`
 * and dispatches dashboard refresh events on success.
 */
export async function saveLeadFields(
  leadId: string | number | null | undefined,
  fields: Record<string, any>,
  options: SaveLeadFieldsOptions = {}
): Promise<{ ok: boolean; data?: any; json?: any }> {
  if (!leadId) {
    toast.error("Lead ID missing");
    return { ok: false };
  }

  const changedKeys =
    options.changedFields && options.changedFields.length > 0
      ? options.changedFields
      : Object.keys(fields);

  if (changedKeys.length === 0) {
    toast.info("No changes to save");
    return { ok: false };
  }

  const payload: Record<string, any> = {
    _changedFields: changedKeys,
    ...fields,
  };

  try {
    const res = await submitLeadEdit(leadId, payload);
    const json = await parseJsonSafely(res);
    if (res.ok && json?.status === "success") {
      toast.success(options.successMessage || json?.message || "Details updated successfully!");
      if (options.onSuccessData) {
        options.onSuccessData(json.data);
      }
      options.onReload?.();
      window.dispatchEvent(new CustomEvent("refresh-leads"));
      window.dispatchEvent(new CustomEvent("refresh-logs"));
      return { ok: true, data: json.data, json };
    }
    toast.error(json?.message || options.errorMessage || "Failed to save changes");
    return { ok: false, json };
  } catch (err: any) {
    toast.error(err?.message || options.errorMessage || "Network error while saving changes");
    return { ok: false };
  }
}

export function normalizeDateForInput(raw: any): string {
  if (!raw) return "";
  if (raw instanceof Date && !isNaN(raw.getTime())) {
    return raw.toISOString().split("T")[0];
  }
  const s = String(raw).trim();
  if (!s || s === "—" || s === "N/A") return "";
  if (/^\d{4}-\d{2}-\d{2}/.test(s)) return s.split("T")[0];
  if (/^\d{2}-\d{2}-\d{4}$/.test(s)) {
    const [d, m, y] = s.split("-");
    return `${y}-${m}-${d}`;
  }
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(s)) {
    const [d, m, y] = s.split("/");
    return `${y}-${m}-${d}`;
  }
  return s;
}

export function cleanDisplayValue(val: any): string {
  if (val === undefined || val === null) return "";
  const s = String(val).trim();
  if (!s || ["—", "-", "n/a", "na", "null", "undefined", "— (not assigned)"].includes(s.toLowerCase())) {
    return "";
  }
  return s;
}

export function extractChangedFields(
  current: Record<string, any>,
  initial: Record<string, any>,
  keys: string[]
): { changedKeys: string[]; payload: Record<string, any> } {
  const payload: Record<string, any> = {};
  const changedKeys: string[] = [];
  for (const key of keys) {
    const curRaw = current[key] ?? "";
    const initRaw = initial[key] ?? "";
    const curNorm = typeof curRaw === "string" ? curRaw.trim() : String(curRaw);
    const initNorm = typeof initRaw === "string" ? initRaw.trim() : String(initRaw);
    if (curNorm !== initNorm) {
      payload[key] = typeof curRaw === "string" ? curRaw.trim() : curRaw;
      changedKeys.push(key);
    }
  }
  return { changedKeys, payload };
}
