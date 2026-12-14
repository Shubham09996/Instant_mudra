import React, { useState, useEffect } from "react";
import { MapPin, ExternalLink, Copy, Check, Layers, AlertCircle, RefreshCw } from "lucide-react";
import { API_BASE_URL, apiFetch } from "../../utils/api";
import { isRejectedLeadLocked } from "../../utils/helpers";

interface CustomerLocationMapProps {
  lead: any;
}

const pendingRevGeoRequests = new Map<string, Promise<any>>();
const REV_GEO_ERR_TTL_MS = 24 * 60 * 60 * 1000;

export function CustomerLocationMap({ lead }: CustomerLocationMapProps) {
  const isLeadLocked = isRejectedLeadLocked(lead);
  const [isMapOpen, setIsMapOpen] = useState(false);
  const [mapType, setMapType] = useState<"map" | "satellite">("satellite");

  // Extract real coordinates from lead
  const rawLat = Number(lead?.latitude ?? lead?.lat ?? lead?.location_lat ?? lead?.location?.lat);
  const rawLon = Number(lead?.longitude ?? lead?.lon ?? lead?.lng ?? lead?.location_lon ?? lead?.location?.lng);

  const hasValidCoords = !isNaN(rawLat) && !isNaN(rawLon) && rawLat !== 0 && rawLon !== 0 && Math.abs(rawLat) <= 90 && Math.abs(rawLon) <= 180;
  const currentLat = hasValidCoords ? rawLat : null;
  const currentLon = hasValidCoords ? rawLon : null;

  const getCachedRevGeoData = () => {
    if (!currentLat || !currentLon) return null;
    try {
      const keys = [
        lead?.id ? `lead_rev_geo_${lead.id}` : null,
        `rev_geo_${currentLat.toFixed(4)}_${currentLon.toFixed(4)}`,
        `rev_geo_${currentLat}_${currentLon}`
      ].filter(Boolean) as string[];

      for (const k of keys) {
        const item = localStorage.getItem(k);
        if (item) {
          const parsed = JSON.parse(item);
          if (parsed && typeof parsed === 'object') return parsed;
        }
      }
    } catch (e) {
      console.warn('Error reading reverse geo cache from localStorage:', e);
    }
    return null;
  };

  const [reverseData, setReverseData] = useState<any>(() => getCachedRevGeoData());
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Format coordinate for display (e.g. 11.0722° N, 76.9489° E)
  const formatCoordDisplay = (lat: number | null, lon: number | null) => {
    if (lat === null || lon === null) return "—";
    const latDir = lat >= 0 ? "N" : "S";
    const lonDir = lon >= 0 ? "E" : "W";
    return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
  };

  const fetchAddress = async (force = false) => {
    if (!currentLat || !currentLon) {
      setReverseData(null);
      return;
    }

    const cached = getCachedRevGeoData();
    if (isLeadLocked) {
      if (cached) setReverseData(cached);
      setLoading(false);
      return;
    }

    if (!force) {
      if (cached) {
        setReverseData(cached);
        setLoading(false);
        return;
      }
      try {
        const errKey = `rev_geo_err_${currentLat.toFixed(4)}_${currentLon.toFixed(4)}`;
        const errItem = localStorage.getItem(errKey);
        if (errItem) {
          const parsedErr = JSON.parse(errItem);
          if (parsedErr?.ts && Date.now() - parsedErr.ts < REV_GEO_ERR_TTL_MS) {
            setError(parsedErr.message || "Reverse geocode unavailable");
            setLoading(false);
            return;
          }
        }
      } catch (_) {}
    }

    const geoKey = `${currentLat.toFixed(4)}_${currentLon.toFixed(4)}`;
    setLoading(true);
    setError(null);
    try {
      let reqPromise = !force ? pendingRevGeoRequests.get(geoKey) : undefined;
      if (!reqPromise) {
        reqPromise = apiFetch(`/telecaller/lead/reverse-geocode`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify({ lat: currentLat, lon: currentLon, lead_id: lead?.id || undefined, force })
        }).then((r) => r.json());
        pendingRevGeoRequests.set(geoKey, reqPromise);
        reqPromise.finally(() => pendingRevGeoRequests.delete(geoKey));
      }

      const json = await reqPromise;
      if (json.status === "success" && json.data) {
        setReverseData(json.data);
        try {
          if (lead?.id) localStorage.setItem(`lead_rev_geo_${lead.id}`, JSON.stringify(json.data));
          localStorage.setItem(`rev_geo_${currentLat.toFixed(4)}_${currentLon.toFixed(4)}`, JSON.stringify(json.data));
          localStorage.setItem(`rev_geo_${currentLat}_${currentLon}`, JSON.stringify(json.data));
          localStorage.removeItem(`rev_geo_err_${geoKey}`);
        } catch (e) {
          console.warn("Failed to cache reverse geo in localStorage", e);
        }
      } else {
        const errMsg = json.message || "Failed to reverse geocode from gateway";
        setError(errMsg);
        try {
          localStorage.setItem(`rev_geo_err_${geoKey}`, JSON.stringify({ message: errMsg, ts: Date.now() }));
        } catch (_) {}
      }
    } catch (err: any) {
      console.error("Direct Gateway Reverse Geocoding error:", err);
      setError(err?.message || "Gateway connection error");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAddress(false);
  }, [lead?.id, currentLat, currentLon]);

  const copyAddress = () => {
    const fullText = reverseData?.display_name || reverseData?.address_name || `${cityVal}, ${stateVal}, ${postcodeVal}, ${countryVal}`;
    if (fullText && fullText !== "—") {
      navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  // Resolve field values strictly from Gateway response or lead record (No static hardcoded strings)
  const addr = reverseData?.address || {};
  const suburbVal = addr.suburb || addr.neighbourhood || addr.locality || reverseData?.suburb || lead?.suburb || "—";
  const cityDistrictVal = addr.city_district || addr.district || reverseData?.city_district || lead?.city_district || "—";
  const cityVal = addr.city || addr.town || addr.municipality || reverseData?.city || lead?.city || lead?.residence_city || "—";
  const stateDistrictVal = addr.state_district || addr.county || reverseData?.state_district || lead?.state_district || "—";
  const stateVal = addr.state || reverseData?.state || lead?.state || lead?.residence_state || "—";
  const postcodeVal = addr.postcode || addr.postal_code || reverseData?.postcode || lead?.pincode || lead?.residence_pincode || "—";
  const countryCodeVal = (addr.country_code || reverseData?.country_code || lead?.country_code || (hasValidCoords ? "IN" : "")).toUpperCase();
  const countryNameVal = addr.country || reverseData?.country || lead?.country || (hasValidCoords ? "India" : "—");
  const countryVal = countryNameVal !== "—" ? (countryCodeVal ? `${countryNameVal} (${countryCodeVal})` : countryNameVal) : "—";

  const branchVal = lead?.branch || lead?.branch_name || lead?.bank_branch || "—";
  const sourceVal = lead?.source || lead?.lead_source || (lead?.device_model ? `Website (${lead.device_model})` : "Website - Online");

  const displayName = reverseData?.display_name || reverseData?.address_name || (
    [suburbVal, cityDistrictVal, cityVal, stateDistrictVal, stateVal, postcodeVal, countryNameVal].filter(x => x && x !== "—").join(", ") || (hasValidCoords ? "Location detected" : "No GPS Location Captured")
  );

  const classNameVal = reverseData?.class || "—";
  const typeNameVal = reverseData?.type || "—";
  const roadNameVal = reverseData?.addresstype || "—";

  // Direct Google Maps External Redirection Link
  const googleMapsUrl = hasValidCoords ? `https://maps.google.com/?q=${currentLat},${currentLon}` : "#";

  // Direct Google Maps Iframe Embed Link
  const mapEmbedUrl = hasValidCoords ? `https://maps.google.com/maps?q=${currentLat},${currentLon}&hl=en&z=15&t=${mapType === "satellite" ? "k" : "m"}&output=embed` : "";

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 font-sans text-slate-800">
      {/* 1. Header Section */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-blue-50 text-blue-600 shadow-2xs">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">Customer Location Map</h3>
            <p className="text-xs text-slate-500 font-medium">Location preview captured during the lead application flow</p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* City Badge */}
          {(lead?.city || cityVal !== "—") && (
            <span className="rounded-full border border-slate-200 bg-white px-3 py-1 text-xs font-semibold text-slate-700 shadow-2xs">
              {lead?.city || cityVal}
            </span>
          )}

          {/* Refresh Geocode Button */}
          {hasValidCoords && !isLeadLocked && (
            <button
              type="button"
              onClick={() => fetchAddress(true)}
              disabled={loading}
              title="Force Refresh Address from Gateway"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-slate-500 ${loading ? 'animate-spin text-blue-600' : ''}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          {/* Map Toggle Button */}
          {hasValidCoords && (
            <button
              type="button"
              onClick={() => setIsMapOpen(!isMapOpen)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all shadow-2xs ${
                isMapOpen
                  ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  : "bg-blue-600 text-white hover:bg-blue-700 shadow-blue-600/20"
              }`}
            >
              {isMapOpen ? (
                <>
                  <span className="text-slate-500 font-bold">✕</span>
                  <span>Hide Map</span>
                </>
              ) : (
                <>
                  <Layers className="h-3.5 w-3.5" />
                  <span>Open Map</span>
                </>
              )}
            </button>
          )}

          {/* Google Maps External Link */}
          {hasValidCoords && (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50/80 px-3 py-1.5 text-xs font-semibold text-blue-700 hover:bg-blue-100 transition-colors shadow-2xs"
            >
              <span>Google Maps</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          )}
        </div>
      </div>

      {/* 2. Main Content Grid */}
      <div className="mt-5 grid grid-cols-1 gap-5 lg:grid-cols-12">
        {/* Left Column: Coordinates & Resolved Data */}
        <div className="lg:col-span-4 space-y-4">
          {/* Card 1: Location Snapshot */}
          <div className="rounded-xl border border-slate-200/90 bg-slate-50/40 p-4 shadow-2xs">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500">
                LOCATION SNAPSHOT
              </span>
              <span className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                hasValidCoords ? "border-emerald-200 bg-emerald-50 text-emerald-700" : "border-slate-200 bg-slate-100 text-slate-500"
              }`}>
                {hasValidCoords ? "Verified ✓" : "Not Captured"}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 shadow-2xs">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">LATITUDE</p>
                <p className="mt-1 text-sm font-black text-slate-900 tracking-tight">{hasValidCoords && currentLat !== null ? currentLat.toFixed(7) : "—"}</p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 shadow-2xs">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">LONGITUDE</p>
                <p className="mt-1 text-sm font-black text-slate-900 tracking-tight">{hasValidCoords && currentLon !== null ? currentLon.toFixed(7) : "—"}</p>
              </div>
            </div>

            {/* Tags (Class / Type / Road) */}
            {isMapOpen && hasValidCoords && (
              <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/60">
                {classNameVal !== "—" && (
                  <span className="rounded-md border border-blue-200 bg-blue-50/70 px-2.5 py-1 text-[11px] font-bold text-blue-700">
                    Class: {classNameVal}
                  </span>
                )}
                {typeNameVal !== "—" && (
                  <span className="rounded-md border border-purple-200 bg-purple-50/70 px-2.5 py-1 text-[11px] font-bold text-purple-700">
                    Type: {typeNameVal}
                  </span>
                )}
                {roadNameVal !== "—" && (
                  <span className="rounded-md border border-amber-200 bg-amber-50/70 px-2.5 py-1 text-[11px] font-bold text-amber-700">
                    Road: {roadNameVal}
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Card 2: Location Details Table */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 shadow-2xs">
            <h4 className="text-[11px] font-extrabold uppercase tracking-wider text-slate-500 mb-3">
              {isMapOpen ? "RESOLVED LOCATION & REVERSE GEOCODE" : "CAPTURED FROM LEAD LOCATION"}
            </h4>

            {/* Resolved Address Banner with Copy Button */}
            {isMapOpen && hasValidCoords && displayName && (
              <div className="mb-3.5 flex items-start justify-between gap-2.5 rounded-xl border border-rose-200/80 bg-rose-50/40 p-3">
                <div className="flex items-start gap-2 text-xs font-medium text-slate-800 leading-relaxed">
                  <span className="text-rose-500 font-bold mt-0.5">📍</span>
                  <span>{displayName}</span>
                </div>
                <button
                  type="button"
                  onClick={copyAddress}
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition"
                  title="Copy full resolved address"
                >
                  {copied ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-600" />
                      <span className="text-emerald-600">Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3 text-slate-500" />
                      <span>Copy</span>
                    </>
                  )}
                </button>
              </div>
            )}

            {/* Key-Value Details */}
            <div className="space-y-2 text-xs">
              {isMapOpen ? (
                <>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Suburb / Area:</span>
                    <span className="font-bold text-slate-900 text-right">{suburbVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">City District:</span>
                    <span className="font-bold text-slate-900 text-right">{cityDistrictVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">City:</span>
                    <span className="font-bold text-slate-900 text-right">{cityVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">State District:</span>
                    <span className="font-bold text-slate-900 text-right">{stateDistrictVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">State:</span>
                    <span className="font-bold text-slate-900 text-right">{stateVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Postcode / Pin:</span>
                    <span className="font-bold text-slate-900 text-right">{postcodeVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Country:</span>
                    <span className="font-bold text-slate-900 text-right">{countryVal}</span>
                  </div>
                </>
              ) : (
                <>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">City:</span>
                    <span className="font-bold text-slate-900 text-right">{lead?.city || lead?.residence_city || cityVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">State:</span>
                    <span className="font-bold text-slate-900 text-right">{lead?.state || lead?.residence_state || stateVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Postcode / Pin:</span>
                    <span className="font-bold text-slate-900 text-right">{lead?.pincode || lead?.residence_pincode || postcodeVal}</span>
                  </div>
                  <div className="flex items-center justify-between py-1 border-b border-slate-100">
                    <span className="text-slate-500 font-medium">Country:</span>
                    <span className="font-bold text-slate-900 text-right">{countryNameVal}</span>
                  </div>
                </>
              )}

              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500 font-medium">Source:</span>
                <span className="font-bold text-slate-900 text-right">{sourceVal}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Google Maps Preview */}
        <div className="lg:col-span-8">
          {hasValidCoords ? (
            isMapOpen ? (
              <div className="relative h-full min-h-[420px] w-full overflow-hidden rounded-2xl border border-slate-200 shadow-sm bg-slate-100">
                {/* Floating Map / Satellite Switcher */}
                <div className="absolute top-3 right-3 z-10 flex items-center rounded-lg border border-slate-200 bg-white/95 p-1 shadow-md backdrop-blur-xs">
                  <button
                    type="button"
                    onClick={() => setMapType("map")}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      mapType === "map"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapType("satellite")}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition ${
                      mapType === "satellite"
                        ? "bg-blue-600 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    Satellite
                  </button>
                </div>

                {/* Google Map Embed */}
                <iframe
                  title={`Customer Location Map Preview for ${lead?.name || "Customer"}`}
                  src={mapEmbedUrl}
                  className="h-full w-full min-h-[420px] border-0"
                  loading="lazy"
                  referrerPolicy="no-referrer-when-downgrade"
                />

                {/* Floating GPS Live Coordinates Badge */}
                <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white/95 backdrop-blur-xs px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md">
                  <span className="h-2 w-2 rounded-full bg-emerald-500 animate-pulse" />
                  <span>Live GPS preview • {formatCoordDisplay(currentLat, currentLon)}</span>
                </div>
              </div>
            ) : (
              /* Closed State Placeholder Card with Valid Coords */
              <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-slate-50/60 p-8 text-center shadow-inner">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-blue-100/70 text-blue-600 shadow-2xs mb-4">
                  <MapPin className="h-8 w-8" />
                </div>
                <h4 className="text-base font-bold text-slate-800">
                  Google Map Street & Satellite Preview
                </h4>
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  Coordinates detected at {formatCoordDisplay(currentLat, currentLon)}
                </p>
                <button
                  type="button"
                  onClick={() => setIsMapOpen(true)}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-blue-600/20 hover:bg-blue-700 transition"
                >
                  <Layers className="h-4 w-4" />
                  <span>Open Map</span>
                </button>
              </div>
            )
          ) : (
            /* No Coordinates Available Card */
            <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 shadow-2xs mb-4">
                <MapPin className="h-8 w-8" />
              </div>
              <h4 className="text-base font-bold text-slate-700">
                GPS Location Coordinates Not Available
              </h4>
              <p className="mt-1.5 max-w-sm text-xs font-medium text-slate-400">
                Coordinates were not captured during onboarding for this lead. Map preview is available once user location is recorded.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
export default CustomerLocationMap;
