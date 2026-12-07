/**
 * Google `addressComponents` -> `NormalisedAddress`.
 * FILEPATH: packages/epicscrum-address-input/src/normaliser.ts
 *
 * Handles South African addresses (suburb in `sublocality_level_1`, city in
 * `locality`, province in `administrative_area_level_1`) and international
 * ones (UK `postal_town`, US `administrative_area_level_2` fallbacks).
 */

import {
  NormalisedAddressSchema,
  type GoogleAddressComponent,
  type GooglePlaceDetails,
  type NormalisedAddress,
} from "./types.js";

const find = (
  components: readonly GoogleAddressComponent[],
  ...types: string[]
): GoogleAddressComponent | undefined => {
  for (const type of types) {
    const hit = components.find((c) => c.types?.includes(type));
    if (hit) return hit;
  }
  return undefined;
};

const long = (c?: GoogleAddressComponent): string =>
  (c?.longText ?? c?.shortText ?? "").trim();

/**
 * Returns `null` when the payload lacks an id, a formatted address or a
 * country, so callers can fall back to manual entry instead of half-filling.
 */
export function normaliseGooglePlace(
  place: GooglePlaceDetails
): NormalisedAddress | null {
  const components = place.addressComponents ?? [];
  const formatted = (place.formattedAddress ?? "").trim();
  const country = find(components, "country");
  const countryCode = (country?.shortText ?? "").trim().toUpperCase();
  if (!place.id || !formatted || countryCode.length !== 2) return null;

  const streetNumber = long(find(components, "street_number"));
  const route = long(find(components, "route"));
  const premise = long(find(components, "subpremise", "premise"));
  const suburb =
    long(find(components, "sublocality_level_1", "sublocality", "neighborhood")) ||
    undefined;
  const city =
    long(
      find(
        components,
        "locality",
        "postal_town",
        "administrative_area_level_3",
        "administrative_area_level_2"
      )
    ) ||
    suburb ||
    "";

  const street =
    [premise, [streetNumber, route].filter(Boolean).join(" ")]
      .filter(Boolean)
      .join(", ") ||
    formatted.split(",")[0]?.trim() ||
    "";

  const parsed = NormalisedAddressSchema.safeParse({
    place_id: place.id,
    formatted_address: formatted,
    street_address: street,
    suburb,
    city,
    province: long(find(components, "administrative_area_level_1")) || undefined,
    postal_code: long(find(components, "postal_code")),
    country_code: countryCode,
    country_name: long(country) || undefined,
  });
  return parsed.success ? parsed.data : null;
}
