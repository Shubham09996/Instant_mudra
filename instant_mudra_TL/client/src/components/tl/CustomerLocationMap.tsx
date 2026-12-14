import React, { useState, useEffect } from "react";
import { MapPin, ExternalLink, Copy, Check, Layers, RefreshCw } from "lucide-react";
import { tlApi } from "../../services/tlApi";

interface CustomerLocationMapProps {
  lead: any;
}

export function CustomerLocationMap({ lead }: CustomerLocationMapProps) {
  const [isMapOpen, setIsMapOpen] = useState(true);
  const [mapType, setMapType] = useState<"map" | "satellite">("satellite");

  // Extract real coordinates from lead record (0 fallback, strictly dynamic)
  const rawLat = Number(
    lead?.latitude ?? 
    lead?.lat ?? 
    lead?.user_latitude ??
    lead?.location_lat ?? 
    lead?.location?.lat ?? 
    lead?.ekyc?.device?.latitude ?? 
    lead?.personal?.latitude
  );
  const rawLon = Number(
    lead?.longitude ?? 
    lead?.lon ?? 
    lead?.lng ?? 
    lead?.user_longitude ??
    lead?.location_lon ?? 
    lead?.location?.lng ?? 
    lead?.ekyc?.device?.longitude ?? 
    lead?.personal?.longitude
  );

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
          if (parsed && typeof parsed === "object") return parsed;
        }
      }
    } catch (e) {
      console.warn("Error reading reverse geo cache from localStorage:", e);
    }
    return null;
  };

  const [reverseData, setReverseData] = useState<any>(() => getCachedRevGeoData());
  const [loading, setLoading] = useState(false);
  const [copied, setCopied] = useState(false);

  // Format coordinate for display (e.g. 19.0760° N, 72.8777° E)
  const formatCoordDisplay = (lat: number | null, lon: number | null) => {
    if (lat === null || lon === null) return "GPS Off";
    const latDir = lat >= 0 ? "N" : "S";
    const lonDir = lon >= 0 ? "E" : "W";
    return `${Math.abs(lat).toFixed(4)}° ${latDir}, ${Math.abs(lon).toFixed(4)}° ${lonDir}`;
  };

  const fetchAddress = async (force = false) => {
    if (!currentLat || !currentLon) {
      setReverseData(null);
      return;
    }

    if (!force) {
      const cached = getCachedRevGeoData();
      if (cached) {
        setReverseData(cached);
        setLoading(false);
        return;
      }
    }

    setLoading(true);
    try {
      let resolvedData = null;

      // 1. Try TL backend reverse-geocode endpoint
      try {
        const res = await tlApi.reverseGeocode(currentLat, currentLon, lead?.id);
        if (res && res.status === "success" && res.data) {
          resolvedData = res.data;
        }
      } catch (_) {}

      // 2. Direct Nominatim fallback if server returned error or unavailable
      if (!resolvedData) {
        const nomRes = await fetch(
          `https://nominatim.openstreetmap.org/reverse?format=json&lat=${currentLat}&lon=${currentLon}&addressdetails=1`
        );
        if (nomRes.ok) {
          const nomJson = await nomRes.json();
          resolvedData = {
            display_name: nomJson.display_name,
            address: nomJson.address || {},
            class: nomJson.class,
            type: nomJson.type,
            addresstype: nomJson.addresstype
          };
        }
      }

      if (resolvedData) {
        setReverseData(resolvedData);
        try {
          if (lead?.id) localStorage.setItem(`lead_rev_geo_${lead.id}`, JSON.stringify(resolvedData));
          localStorage.setItem(`rev_geo_${currentLat.toFixed(4)}_${currentLon.toFixed(4)}`, JSON.stringify(resolvedData));
          localStorage.setItem(`rev_geo_${currentLat}_${currentLon}`, JSON.stringify(resolvedData));
        } catch (e) {
          console.warn("Failed to cache reverse geo in localStorage", e);
        }
      }
    } catch (err: any) {
      console.error("Reverse Geocoding error:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAddress(false);
  }, [lead?.id, currentLat, currentLon]);

  // Resolve field values strictly from Reverse Geocode response or lead record
  const addr = reverseData?.address || {};
  const suburbVal = addr.suburb || addr.neighbourhood || addr.locality || reverseData?.suburb || lead?.suburb || lead?.personal?.suburb || "—";
  const cityDistrictVal = addr.city_district || addr.district || reverseData?.city_district || lead?.city_district || "—";
  const cityVal = addr.city || addr.town || addr.municipality || reverseData?.city || lead?.city || lead?.residence_city || lead?.user_city || lead?.personal?.city || lead?.work_city || "—";
  const stateDistrictVal = addr.state_district || addr.county || reverseData?.state_district || lead?.state_district || "—";
  const stateVal = addr.state || reverseData?.state || lead?.state || lead?.residence_state || lead?.user_state || lead?.personal?.state || lead?.work_state || "—";
  const postcodeVal = addr.postcode || addr.postal_code || reverseData?.postcode || lead?.pincode || lead?.residence_pincode || lead?.user_pincode || lead?.personal?.pincode || "—";
  const countryCodeVal = (addr.country_code || reverseData?.country_code || lead?.country_code || "IN").toUpperCase();
  const countryNameVal = addr.country || reverseData?.country || lead?.country || "India";
  const countryVal = countryNameVal !== "—" ? (countryCodeVal ? `${countryNameVal} (${countryCodeVal})` : countryNameVal) : "—";

  const sourceVal = lead?.source || lead?.lead_source || (lead?.deviceModel ? `Website (${lead.deviceModel})` : "Website (Direct Application)");

  // Query formulation for declared location map embed when device GPS permission was not captured
  const locationQueryParts = [
    postcodeVal !== "—" ? postcodeVal : "",
    cityVal !== "—" ? cityVal : "",
    stateVal !== "—" ? stateVal : "",
    "India"
  ].filter(Boolean).map(s => String(s).trim()).filter(s => s && s !== "—" && s !== "null" && s !== "undefined");

  const locationQueryString = locationQueryParts.join(", ");
  const hasLocationQuery = Boolean(cityVal !== "—" || stateVal !== "—" || postcodeVal !== "—");

  const displayName = reverseData?.display_name || reverseData?.address_name || (
    [suburbVal, cityDistrictVal, cityVal, stateDistrictVal, stateVal, postcodeVal, countryNameVal].filter(x => x && x !== "—").join(", ") || (hasLocationQuery ? locationQueryString : "Location declared by customer")
  );

  const classNameVal = reverseData?.class || "—";
  const typeNameVal = reverseData?.type || "—";
  const roadNameVal = reverseData?.addresstype || "—";

  // Google Maps External Redirection Link
  const googleMapsUrl = hasValidCoords 
    ? `https://maps.google.com/?q=${currentLat},${currentLon}` 
    : (hasLocationQuery ? `https://maps.google.com/?q=${encodeURIComponent(locationQueryString)}` : "#");

  // Google Maps Iframe Embed Link (Interactive Satellite & Roadmap)
  const mapEmbedUrl = hasValidCoords 
    ? `https://maps.google.com/maps?q=${currentLat},${currentLon}&hl=en&z=15&t=${mapType === "satellite" ? "k" : "m"}&output=embed` 
    : (hasLocationQuery 
        ? `https://maps.google.com/maps?q=${encodeURIComponent(locationQueryString)}&hl=en&z=13&t=${mapType === "satellite" ? "k" : "m"}&output=embed` 
        : "");

  const canShowMap = hasValidCoords || (hasLocationQuery && Boolean(mapEmbedUrl));

  const copyAddress = () => {
    const fullText = reverseData?.display_name || reverseData?.address_name || displayName || `${cityVal}, ${stateVal}, ${postcodeVal}, ${countryVal}`;
    if (fullText && fullText !== "—") {
      navigator.clipboard.writeText(fullText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    }
  };

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-xs sm:p-6 font-sans text-slate-800">
      {/* 1. Header Section */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between border-b border-slate-100 pb-4">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-teal-50 text-teal-600 shadow-2xs">
            <MapPin className="h-5 w-5" />
          </div>
          <div>
            <h3 className="text-base font-bold text-slate-900 tracking-tight">Customer Location Map</h3>
            <p className="text-xs text-slate-500 font-medium">
              {hasValidCoords 
                ? "Live GPS coordinates captured during lead onboarding" 
                : "Declared regional location pin preview from customer registration profile"}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {/* City Badge */}
          {(cityVal !== "—" || lead?.city) && (
            <span className="rounded-full border border-teal-200 bg-teal-50 px-3 py-1 text-xs font-bold text-teal-800 shadow-2xs">
              📍 {cityVal !== "—" ? cityVal : lead?.city}
            </span>
          )}

          {/* Refresh Geocode Button */}
          {hasValidCoords && (
            <button
              type="button"
              onClick={() => fetchAddress(true)}
              disabled={loading}
              title="Force Refresh Address from Gateway"
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors shadow-2xs disabled:opacity-50 cursor-pointer"
            >
              <RefreshCw className={`h-3.5 w-3.5 text-slate-500 ${loading ? "animate-spin text-teal-600" : ""}`} />
              <span className="hidden sm:inline">Refresh</span>
            </button>
          )}

          {/* Map Toggle Button */}
          {canShowMap && (
            <button
              type="button"
              onClick={() => setIsMapOpen(!isMapOpen)}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all shadow-2xs cursor-pointer ${
                isMapOpen
                  ? "border border-slate-300 bg-white text-slate-700 hover:bg-slate-50"
                  : "bg-teal-600 text-white hover:bg-teal-700 shadow-teal-600/20"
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
          {canShowMap && (
            <a
              href={googleMapsUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg border border-teal-200 bg-teal-50/80 px-3 py-1.5 text-xs font-semibold text-teal-700 hover:bg-teal-100 transition-colors shadow-2xs"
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
                hasValidCoords 
                  ? "border-emerald-200 bg-emerald-50 text-emerald-700" 
                  : (hasLocationQuery 
                      ? "border-sky-200 bg-sky-50 text-sky-700" 
                      : "border-slate-200 bg-slate-100 text-slate-500")
              }`}>
                {hasValidCoords 
                  ? "GPS Verified ✓" 
                  : (hasLocationQuery ? "Declared City Pin 📍" : "Not Captured")}
              </span>
            </div>

            <div className="mt-3 grid grid-cols-2 gap-3">
              <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 shadow-2xs">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">LATITUDE</p>
                <p className="mt-1 text-sm font-black text-slate-900 tracking-tight">
                  {hasValidCoords && currentLat !== null ? currentLat.toFixed(7) : (hasLocationQuery ? "City Mode" : "—")}
                </p>
              </div>
              <div className="rounded-lg border border-slate-200/80 bg-white p-2.5 shadow-2xs">
                <p className="text-[10px] font-extrabold uppercase tracking-wider text-slate-400">LONGITUDE</p>
                <p className="mt-1 text-sm font-black text-slate-900 tracking-tight">
                  {hasValidCoords && currentLon !== null ? currentLon.toFixed(7) : (hasLocationQuery ? "City Mode" : "—")}
                </p>
              </div>
            </div>

            {/* Tags (Class / Type / Road) */}
            {isMapOpen && hasValidCoords && (
              <div className="mt-3 flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/60">
                {classNameVal !== "—" && (
                  <span className="rounded-md border border-teal-200 bg-teal-50/70 px-2.5 py-1 text-[11px] font-bold text-teal-700">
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
            {isMapOpen && displayName && displayName !== "—" && (
              <div className="mb-3.5 flex items-start justify-between gap-2.5 rounded-xl border border-teal-200/80 bg-teal-50/40 p-3">
                <div className="flex items-start gap-2 text-xs font-medium text-slate-800 leading-relaxed">
                  <span className="text-teal-600 font-bold mt-0.5">📍</span>
                  <span>{displayName}</span>
                </div>
                <button
                  type="button"
                  onClick={copyAddress}
                  className="shrink-0 inline-flex items-center gap-1 rounded-md border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-bold text-slate-700 shadow-2xs hover:bg-slate-50 transition cursor-pointer"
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
              <div className="flex items-center justify-between py-1">
                <span className="text-slate-500 font-medium">Source:</span>
                <span className="font-bold text-slate-900 text-right">{sourceVal}</span>
              </div>
            </div>
          </div>
        </div>

        {/* Right Column: Google Maps Preview */}
        <div className="lg:col-span-8">
          {canShowMap ? (
            isMapOpen ? (
              <div className="relative h-full min-h-[420px] w-full overflow-hidden rounded-2xl border border-slate-200 shadow-sm bg-slate-100">
                {/* Floating Map / Satellite Switcher */}
                <div className="absolute top-3 right-3 z-10 flex items-center rounded-lg border border-slate-200 bg-white/95 p-1 shadow-md backdrop-blur-xs">
                  <button
                    type="button"
                    onClick={() => setMapType("map")}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition cursor-pointer ${
                      mapType === "map"
                        ? "bg-teal-600 text-white shadow-xs"
                        : "text-slate-700 hover:bg-slate-100"
                    }`}
                  >
                    Map
                  </button>
                  <button
                    type="button"
                    onClick={() => setMapType("satellite")}
                    className={`px-3 py-1 text-xs font-bold rounded-md transition cursor-pointer ${
                      mapType === "satellite"
                        ? "bg-teal-600 text-white shadow-xs"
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

                {/* Floating Location Badge */}
                <div className="absolute bottom-3 left-3 z-10 flex items-center gap-2 rounded-lg border border-slate-200/90 bg-white/95 backdrop-blur-xs px-3 py-1.5 text-xs font-bold text-slate-800 shadow-md">
                  <span className={`h-2 w-2 rounded-full ${hasValidCoords ? "bg-emerald-500 animate-pulse" : "bg-sky-500"}`} />
                  <span>
                    {hasValidCoords 
                      ? `Live GPS preview • ${formatCoordDisplay(currentLat, currentLon)}`
                      : `Regional Area Location • ${locationQueryString} (Device GPS permission not enabled)`}
                  </span>
                </div>
              </div>
            ) : (
              /* Closed State Placeholder Card with Valid Coords / Location */
              <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-2xl border border-slate-200/90 bg-slate-50/60 p-8 text-center shadow-inner">
                <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-teal-100/70 text-teal-600 shadow-2xs mb-4">
                  <MapPin className="h-8 w-8" />
                </div>
                <h4 className="text-base font-bold text-slate-800">
                  Google Map Street & Satellite Preview
                </h4>
                <p className="mt-1.5 text-xs font-medium text-slate-500">
                  {hasValidCoords 
                    ? `Coordinates detected at ${formatCoordDisplay(currentLat, currentLon)}`
                    : `Declared location: ${locationQueryString}`}
                </p>
                <button
                  type="button"
                  onClick={() => setIsMapOpen(true)}
                  className="mt-5 inline-flex items-center gap-2 rounded-xl bg-teal-600 px-5 py-2.5 text-xs font-bold text-white shadow-sm shadow-teal-600/20 hover:bg-teal-700 transition cursor-pointer"
                >
                  <Layers className="h-4 w-4" />
                  <span>Open Map</span>
                </button>
              </div>
            )
          ) : (
            /* No Coordinates or Location Available Card */
            <div className="flex h-full min-h-[380px] flex-col items-center justify-center rounded-2xl border border-dashed border-slate-200 bg-slate-50/40 p-8 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-slate-100 text-slate-400 shadow-2xs mb-4">
                <MapPin className="h-8 w-8" />
              </div>
              <h4 className="text-base font-bold text-slate-700">
                Location Details Not Available
              </h4>
              <p className="mt-1.5 max-w-sm text-xs font-medium text-slate-400">
                Neither GPS coordinates nor city address information was captured for this lead profile.
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default CustomerLocationMap;
