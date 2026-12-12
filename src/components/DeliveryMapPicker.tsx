import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  APILoadingStatus,
  APIProvider,
  AdvancedMarker,
  Map as GoogleMap,
  Pin,
  useApiLoadingStatus,
  useMap,
  useMapsLibrary,
} from '@vis.gl/react-google-maps';
import { LocateFixed, MapPin, Search, X } from 'lucide-react';
import { useAutocompleteSuggestions } from '../hooks/useAutocompleteSuggestions';
import { TRANSLATIONS, type Lang } from '../i18n/translations';

const GOOGLE_MAPS_API_KEY = (
  import.meta.env.VITE_GOOGLE_MAPS_API_KEY || ''
).trim();

export interface DeliveryMapPickerProps {
  lang: Lang;
  storeLat: number;
  storeLon: number;
  selectedLat?: number;
  selectedLng?: number;
  onSelectLocation: (coords: {
    lat: number;
    lng: number;
    resolvedAddress?: string;
  }) => void;
  onClearLocation: () => void;
}

function DeliveryMapInner({
  lang,
  storeLat,
  storeLon,
  selectedLat,
  selectedLng,
  onSelectLocation,
  onClearLocation,
}: DeliveryMapPickerProps) {
  const t = TRANSLATIONS[lang].cart.mapPicker;
  const map = useMap('francolli-delivery-map');
  const placesLib = useMapsLibrary('places');
  const apiStatus = useApiLoadingStatus();

  const [searchInput, setSearchInput] = useState('');
  const [locating, setLocating] = useState(false);
  const [resolvingAddress, setResolvingAddress] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const authDispatchedRef = useRef(false);
  const geocodeSeqRef = useRef(0);
  const onSelectLocationRef = useRef(onSelectLocation);
  onSelectLocationRef.current = onSelectLocation;

  useEffect(() => {
    if (
      apiStatus === APILoadingStatus.AUTH_FAILURE &&
      !authDispatchedRef.current
    ) {
      authDispatchedRef.current = true;
      window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
    }
  }, [apiStatus]);

  const autocompleteOptions = useMemo<
    Partial<google.maps.places.AutocompleteRequest>
  >(
    () => ({
      language: lang === 'ru' ? 'ru' : 'uz',
      region: 'UZ',
      includedRegionCodes: ['uz'],
      locationBias: {
        center: { lat: storeLat, lng: storeLon },
        radius: 40000,
      },
    }),
    [lang, storeLat, storeLon]
  );

  const { suggestions, error: searchError, retry, resetSession } =
    useAutocompleteSuggestions(searchInput, autocompleteOptions);

  const reverseGeocodeCoords = useCallback(
    async (lat: number, lng: number) => {
      const seq = ++geocodeSeqRef.current;
      setResolvingAddress(true);
      try {
        const res = await fetch(
          `/api/geocode/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}&lang=${lang}`
        );
        if (seq !== geocodeSeqRef.current) return;

        if (res.status === 429) {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return;
        }
        if (!res.ok) return;

        const data = (await res.json()) as {
          formattedAddress?: string;
          error?: { status?: string };
        };
        if (data.error?.status === 'RESOURCE_EXHAUSTED') {
          window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
          return;
        }
        if (data.formattedAddress) {
          onSelectLocationRef.current({
            lat,
            lng,
            resolvedAddress: data.formattedAddress,
          });
        }
      } catch {
        // Keep selected coordinates even if reverse lookup fails
      } finally {
        if (seq === geocodeSeqRef.current) {
          setResolvingAddress(false);
        }
      }
    },
    [lang]
  );

  const pickPoint = useCallback(
    (lat: number, lng: number, panAndZoom = false) => {
      setGeoError(null);
      onSelectLocationRef.current({ lat, lng });
      if (panAndZoom && map) {
        map.panTo({ lat, lng });
        map.setZoom(16);
      }
      void reverseGeocodeCoords(lat, lng);
    },
    [map, reverseGeocodeCoords]
  );

  const handleLocateMe = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(t.locationUnsupported);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        pickPoint(pos.coords.latitude, pos.coords.longitude, true);
      },
      () => {
        setLocating(false);
        setGeoError(t.locationDenied);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  const handleSelectPrediction = async (
    suggestion: google.maps.places.AutocompleteSuggestion
  ) => {
    if (!placesLib || !suggestion.placePrediction) return;
    const place = suggestion.placePrediction.toPlace();
    try {
      await place.fetchFields({
        fields: ['location', 'viewport', 'formattedAddress', 'displayName'],
      });
      const loc = place.location;
      if (loc) {
        const lat = loc.lat();
        const lng = loc.lng();
        const resolvedAddress =
          place.formattedAddress || place.displayName || '';
        onSelectLocationRef.current({
          lat,
          lng,
          resolvedAddress: resolvedAddress || undefined,
        });
        if (map) {
          map.panTo({ lat, lng });
          map.setZoom(16);
        }
      }
      setSearchInput('');
      resetSession();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      if (
        msg.includes('RESOURCE_EXHAUSTED') ||
        msg.includes('OVER_QUERY_LIMIT') ||
        msg.includes('429')
      ) {
        window.dispatchEvent(new CustomEvent('gmp-quota-exceeded'));
      }
      console.error('Place detail fetch halted:', err);
    }
  };

  const mapFailed =
    apiStatus === APILoadingStatus.FAILED ||
    apiStatus === APILoadingStatus.AUTH_FAILURE;

  return (
    <div className="space-y-2.5 border border-stone-200 bg-[#FAF9F7] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-900">
          <MapPin className="h-3.5 w-3.5 text-[#D9480F]" />
          <span>{t.title}</span>
        </span>

        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className="inline-flex h-8 items-center gap-1.5 bg-[#141413] px-3 text-[11px] font-medium text-white transition-colors hover:bg-[#D9480F] disabled:opacity-60 whitespace-nowrap shrink-0"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span>{locating ? t.locating : t.myLocationBtn}</span>
        </button>
      </div>

      {/* Places (New) Autocomplete Search */}
      {!mapFailed && (
        <div className="relative">
          <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-stone-400" />
          <input
            type="text"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder={t.searchPh}
            className="h-9 w-full border border-stone-300 bg-white pl-8 pr-8 text-xs text-stone-950 outline-none transition-colors focus:border-stone-950"
          />
          {searchInput.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setSearchInput('');
                resetSession();
              }}
              aria-label={t.clearPin}
              className="absolute right-2 top-1/2 -translate-y-1/2 text-stone-400 hover:text-stone-800"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}

          {searchError && (
            <div className="mt-1 flex items-center justify-between border border-orange-200 bg-orange-50 px-2.5 py-1.5 text-[11px] text-orange-900">
              <span>{t.searchError}</span>
              <button
                type="button"
                onClick={retry}
                className="font-semibold underline"
              >
                {t.retry}
              </button>
            </div>
          )}

          {suggestions.length > 0 && (
            <ul className="absolute left-0 right-0 top-10 z-30 max-h-44 overflow-y-auto border border-stone-300 bg-white shadow-lg divide-y divide-stone-100">
              {suggestions.map((s) => {
                const pred = s.placePrediction;
                if (!pred) return null;
                return (
                  <li key={pred.placeId || pred.text.text}>
                    <button
                      type="button"
                      onClick={() => void handleSelectPrediction(s)}
                      className="flex w-full items-start gap-2 px-3 py-2 text-left text-xs text-stone-800 hover:bg-stone-50"
                    >
                      <MapPin className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[#D9480F]" />
                      <span>{pred.text.text}</span>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      )}

      {/* Interactive Google Map */}
      {mapFailed ? (
        <div className="border border-dashed border-stone-300 bg-white px-4 py-6 text-center text-xs text-stone-600">
          {t.mapLoadError}
        </div>
      ) : (
        <div className="relative h-[240px] w-full overflow-hidden border border-stone-300 bg-[#F3F1ED]">
          <GoogleMap
            id="francolli-delivery-map"
            mapId="DEMO_MAP_ID"
            defaultCenter={{
              lat: selectedLat ?? storeLat,
              lng: selectedLng ?? storeLon,
            }}
            defaultZoom={selectedLat != null ? 16 : 12}
            gestureHandling="greedy"
            streetViewControl={false}
            mapTypeControl={false}
            fullscreenControl={false}
            internalUsageAttributionIds={['gmp_mcp_codeassist_v1_aistudio']}
            onClick={(ev) => {
              const pt = ev.detail.latLng;
              if (pt) {
                pickPoint(pt.lat, pt.lng, false);
              }
            }}
            style={{ width: '100%', height: '100%' }}
          >
            {/* Store reference pin */}
            <AdvancedMarker
              position={{ lat: storeLat, lng: storeLon }}
              title={t.storeLabel}
            >
              <Pin
                background="#141413"
                borderColor="#000000"
                glyphColor="#FF922B"
                scale={0.9}
              />
            </AdvancedMarker>

            {/* Draggable customer delivery pin */}
            {selectedLat != null && selectedLng != null && (
              <AdvancedMarker
                position={{ lat: selectedLat, lng: selectedLng }}
                draggable
                title={t.customerLabel}
                onDragEnd={(e) => {
                  const pt = e.latLng;
                  if (pt) {
                    pickPoint(pt.lat(), pt.lng(), false);
                  }
                }}
              >
                <Pin
                  background="#D9480F"
                  borderColor="#9A2E07"
                  glyphColor="#FFFFFF"
                  scale={1.15}
                />
              </AdvancedMarker>
            )}
          </GoogleMap>
        </div>
      )}

      {geoError && (
        <p className="text-[11px] font-medium text-[#D9480F]">{geoError}</p>
      )}

      <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-stone-600">
        {resolvingAddress ? (
          <span>{t.resolvingAddress}</span>
        ) : selectedLat != null && selectedLng != null ? (
          <>
            <span className="font-mono text-stone-800 tabular-nums">
              {t.selectedCoords} {selectedLat.toFixed(5)},{' '}
              {selectedLng.toFixed(5)}
            </span>
            <button
              type="button"
              onClick={onClearLocation}
              className="font-medium text-[#D9480F] hover:underline"
            >
              {t.clearPin}
            </button>
          </>
        ) : (
          <span>{t.hint}</span>
        )}
      </div>
    </div>
  );
}

function DeliveryMapFallbackOnly({
  lang,
  selectedLat,
  selectedLng,
  onSelectLocation,
  onClearLocation,
}: DeliveryMapPickerProps) {
  const t = TRANSLATIONS[lang].cart.mapPicker;
  const [locating, setLocating] = useState(false);
  const [geoError, setGeoError] = useState<string | null>(null);

  const handleLocateMe = () => {
    setGeoError(null);
    if (typeof navigator === 'undefined' || !navigator.geolocation) {
      setGeoError(t.locationUnsupported);
      return;
    }
    setLocating(true);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        setLocating(false);
        onSelectLocation({
          lat: pos.coords.latitude,
          lng: pos.coords.longitude,
        });
      },
      () => {
        setLocating(false);
        setGeoError(t.locationDenied);
      },
      { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
    );
  };

  return (
    <div className="space-y-2 border border-stone-200 bg-[#FAF9F7] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-1.5 text-xs font-semibold text-stone-900">
          <MapPin className="h-3.5 w-3.5 text-[#D9480F]" />
          <span>{t.title}</span>
        </span>
        <button
          type="button"
          onClick={handleLocateMe}
          disabled={locating}
          className="inline-flex h-8 items-center gap-1.5 bg-[#141413] px-3 text-[11px] font-medium text-white transition-colors hover:bg-[#D9480F]"
        >
          <LocateFixed className="h-3.5 w-3.5" />
          <span>{locating ? t.locating : t.myLocationBtn}</span>
        </button>
      </div>
      {geoError && (
        <p className="text-[11px] font-medium text-[#D9480F]">{geoError}</p>
      )}
      <div className="relative h-48 w-full overflow-hidden border border-stone-200 bg-stone-100 sm:h-52">
        <iframe
          title={t.title}
          className="h-full w-full border-0"
          loading="lazy"
          src={
            selectedLat != null && selectedLng != null
              ? `https://www.openstreetmap.org/export/embed.html?bbox=${selectedLng - 0.008}%2C${selectedLat - 0.006}%2C${selectedLng + 0.008}%2C${selectedLat + 0.006}&layer=mapnik&marker=${selectedLat}%2C${selectedLng}`
              : `https://www.openstreetmap.org/export/embed.html?bbox=69.20%2C41.27%2C69.28%2C41.33&layer=mapnik`
          }
        />
      </div>
      {selectedLat != null && selectedLng != null && (
        <div className="flex items-center justify-between text-[11px]">
          <span className="font-mono text-stone-800 tabular-nums">
            {t.selectedCoords} {selectedLat.toFixed(5)},{' '}
            {selectedLng.toFixed(5)}
          </span>
          <button
            type="button"
            onClick={onClearLocation}
            className="font-medium text-[#D9480F] hover:underline"
          >
            {t.clearPin}
          </button>
        </div>
      )}
    </div>
  );
}

export function DeliveryMapPicker(props: DeliveryMapPickerProps) {
  if (!GOOGLE_MAPS_API_KEY) {
    return <DeliveryMapFallbackOnly {...props} />;
  }

  return (
    <APIProvider
      apiKey={GOOGLE_MAPS_API_KEY}
      libraries={['places', 'marker']}
      language={props.lang === 'ru' ? 'ru' : 'uz'}
      region="UZ"
    >
      <DeliveryMapInner {...props} />
    </APIProvider>
  );
}
