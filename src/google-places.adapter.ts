/**
 * GooglePlacesDirectAdapter.
 * FILEPATH: packages/epicscrum-address-input/src/google-places.adapter.ts
 *
 * Google Places API (New). Cost controls:
 *  - the caller's UUID `sessionToken` rides on every Autocomplete request and
 *    on the closing Details call;
 *  - Details asks for Essentials-tier fields ONLY (`PLACES_DETAILS_FIELD_MASK`);
 *  - resolved details are TTL-cached per `place_id` so repeats never re-bill.
 */

import { normaliseGooglePlace } from "./normaliser.js";
import {
  AddressProviderError,
  type AddressResolverProvider,
  type AddressSuggestion,
  type AutocompleteRequest,
  type DetailsRequest,
  type GooglePlaceDetails,
  type NormalisedAddress,
} from "./types.js";

export const PLACES_BASE_URL = "https://places.googleapis.com/v1";
/** Essentials SKU fields only. Never add Pro/Enterprise fields here. */
export const PLACES_DETAILS_FIELD_MASK = "id,formattedAddress,addressComponents";
export const AUTOCOMPLETE_FIELD_MASK =
  "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text," +
  "suggestions.placePrediction.structuredFormat.mainText.text," +
  "suggestions.placePrediction.structuredFormat.secondaryText.text";

export const GEOCODE_BASE_URL = "https://maps.googleapis.com/maps/api/geocode/json";

export type PlacesRequestKind = "autocomplete" | "details" | "reverse";

/** Result of turning a GPS pin into a street / suburb label. */
export interface ReverseGeocodeResult {
  readonly formatted_address: string;
  readonly place_id: string | null;
}

export interface GooglePlacesAdapterOptions {
  readonly apiKey: string | undefined;
  readonly fetchImpl?: typeof fetch;
  readonly cacheTtlMs?: number;
  readonly cacheMaxEntries?: number;
  readonly now?: () => number;
  /** Fired once per billable upstream call (metering hook). */
  readonly onRequest?: (kind: PlacesRequestKind) => void;
}

interface PredictionWire {
  readonly placePrediction?: {
    readonly placeId?: string;
    readonly text?: { readonly text?: string };
    readonly structuredFormat?: {
      readonly mainText?: { readonly text?: string };
      readonly secondaryText?: { readonly text?: string };
    };
  };
}

export class GooglePlacesDirectAdapter implements AddressResolverProvider {
  private readonly cache = new Map<
    string,
    { at: number; value: NormalisedAddress }
  >();
  private readonly ttl: number;
  private readonly maxEntries: number;
  private readonly doFetch: typeof fetch;
  private readonly now: () => number;

  constructor(private readonly options: GooglePlacesAdapterOptions) {
    this.ttl = options.cacheTtlMs ?? 60 * 60 * 1000;
    this.maxEntries = options.cacheMaxEntries ?? 500;
    this.doFetch = options.fetchImpl ?? fetch;
    this.now = options.now ?? Date.now;
  }

  private key(): string {
    if (!this.options.apiKey) {
      throw new AddressProviderError(
        "UNCONFIGURED",
        "GOOGLE_PLACES_API_KEY is not set."
      );
    }
    return this.options.apiKey;
  }

  async autocomplete(req: AutocompleteRequest): Promise<AddressSuggestion[]> {
    const apiKey = this.key();
    const body: Record<string, unknown> = {
      input: req.input,
      sessionToken: req.sessionToken,
      languageCode: "en",
    };
    if (req.regionCode) {
      body.includedRegionCodes = [req.regionCode.toLowerCase()];
    }

    this.options.onRequest?.("autocomplete");
    const res = await this.send(`${PLACES_BASE_URL}/places:autocomplete`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": AUTOCOMPLETE_FIELD_MASK,
      },
      body: JSON.stringify(body),
    });
    const data = (await res.json()) as { suggestions?: PredictionWire[] };
    const out: AddressSuggestion[] = [];
    for (const s of data.suggestions ?? []) {
      const p = s.placePrediction;
      const description = p?.text?.text;
      if (!p?.placeId || !description) continue;
      out.push({
        place_id: p.placeId,
        description,
        primary_text: p.structuredFormat?.mainText?.text ?? description,
        secondary_text: p.structuredFormat?.secondaryText?.text ?? "",
      });
    }
    return out;
  }

  async details(req: DetailsRequest): Promise<NormalisedAddress> {
    const apiKey = this.key();
    const cached = this.cache.get(req.placeId);
    if (cached && this.now() - cached.at < this.ttl) return cached.value;

    this.options.onRequest?.("details");
    const url =
      `${PLACES_BASE_URL}/places/${encodeURIComponent(req.placeId)}` +
      `?sessionToken=${encodeURIComponent(req.sessionToken)}`;
    const res = await this.send(url, {
      method: "GET",
      headers: {
        "X-Goog-Api-Key": apiKey,
        "X-Goog-FieldMask": PLACES_DETAILS_FIELD_MASK,
      },
    });
    const value = normaliseGooglePlace((await res.json()) as GooglePlaceDetails);
    if (!value) {
      throw new AddressProviderError(
        "INVALID_RESPONSE",
        "Place details could not be normalised."
      );
    }
    if (this.cache.size >= this.maxEntries) {
      const oldest = this.cache.keys().next().value;
      if (oldest !== undefined) this.cache.delete(oldest);
    }
    this.cache.set(req.placeId, { at: this.now(), value });
    return value;
  }

  /** Resolves a GPS pin to a human-readable label (Google Geocoding API). */
  async reverseGeocode(req: {
    lat: number;
    lng: number;
  }): Promise<ReverseGeocodeResult> {
    const apiKey = this.key();
    this.options.onRequest?.("reverse");
    const url =
      `${GEOCODE_BASE_URL}?latlng=${encodeURIComponent(`${req.lat},${req.lng}`)}` +
      `&language=en&result_type=street_address|route|sublocality|locality`;
    const res = await this.send(url, {
      method: "GET",
      headers: { "X-Goog-Api-Key": apiKey },
    });
    const data = (await res.json()) as {
      status?: string;
      results?: Array<{ formatted_address?: string; place_id?: string }>;
    };
    const first = data.results?.find((r) => r.formatted_address);
    if (!first?.formatted_address) {
      throw new AddressProviderError("NOT_FOUND", "No address for this pin.");
    }
    return {
      formatted_address: first.formatted_address,
      place_id: first.place_id ?? null,
    };
  }

  private async send(url: string, init: RequestInit): Promise<Response> {
    let res: Response;
    try {
      res = await this.doFetch(url, init);
    } catch {
      throw new AddressProviderError("UPSTREAM", "Places request failed.");
    }
    if (res.status === 404) {
      throw new AddressProviderError("NOT_FOUND", "Place not found.");
    }
    if (!res.ok) {
      throw new AddressProviderError(
        "UPSTREAM",
        `Places responded ${res.status}.`
      );
    }
    return res;
  }
}
