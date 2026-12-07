/**
 * Address module contract for `@epicscrum/address-input`.
 * FILEPATH: packages/epicscrum-address-input/src/types.ts
 *
 * Zero host-app imports. Swap `AddressResolverProvider` implementations to
 * change vendor.
 */

import { z } from "zod";

export const NormalisedAddressSchema = z.object({
  place_id: z.string().min(1),
  formatted_address: z.string().min(1),
  street_address: z.string(),
  suburb: z.string().optional(),
  city: z.string(),
  province: z.string().optional(),
  postal_code: z.string(),
  /** ISO 3166-1 alpha-2, upper case. */
  country_code: z.string().length(2),
  country_name: z.string().optional(),
});

export type NormalisedAddress = z.infer<typeof NormalisedAddressSchema>;

export interface AddressSuggestion {
  readonly place_id: string;
  readonly description: string;
  readonly primary_text: string;
  readonly secondary_text: string;
}

/** `address` fills an address field; `business` also yields the business name. */
export type LookupMode = "address" | "business";

/** One-step business lookup result: Autocomplete `primary_text` + Essentials details. */
export interface BusinessPlaceSelection {
  readonly primaryText: string;
  readonly address: NormalisedAddress;
}

export interface AutocompleteRequest {
  readonly input: string;
  /** UUID session token shared with the closing `details` call. */
  readonly sessionToken: string;
  /** ISO-2 region bias (e.g. `"ZA"`); `null`/omitted means unbiased. */
  readonly regionCode?: string | null;
}

export interface DetailsRequest {
  readonly placeId: string;
  readonly sessionToken: string;
}

export interface AddressResolverProvider {
  autocomplete(request: AutocompleteRequest): Promise<AddressSuggestion[]>;
  details(request: DetailsRequest): Promise<NormalisedAddress>;
}

export type AddressProviderErrorCode =
  | "UNCONFIGURED"
  | "UPSTREAM"
  | "NOT_FOUND"
  | "INVALID_RESPONSE";

export class AddressProviderError extends Error {
  readonly code: AddressProviderErrorCode;
  constructor(code: AddressProviderErrorCode, message: string) {
    super(message);
    this.name = "AddressProviderError";
    this.code = code;
  }
}

/** Google Places (New) `addressComponents[]` entry. */
export interface GoogleAddressComponent {
  readonly longText?: string;
  readonly shortText?: string;
  readonly types?: readonly string[];
}

export interface GooglePlaceDetails {
  readonly id?: string;
  readonly formattedAddress?: string;
  readonly addressComponents?: readonly GoogleAddressComponent[];
}

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const isUuid = (value: unknown): value is string =>
  typeof value === "string" && UUID_RE.test(value);

/** Fresh UUID v4 session token (browser and Node 19+). */
export const newSessionToken = (): string => globalThis.crypto.randomUUID();
