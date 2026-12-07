/** `@epicscrum/address-input` barrel (framework-agnostic, client-safe). */
export * from "./types.js";
export { normaliseGooglePlace } from "./normaliser.js";
export {
  AUTOCOMPLETE_FIELD_MASK,
  GEOCODE_BASE_URL,
  GooglePlacesDirectAdapter,
  PLACES_BASE_URL,
  PLACES_DETAILS_FIELD_MASK,
  type GooglePlacesAdapterOptions,
  type PlacesRequestKind,
  type ReverseGeocodeResult,
} from "./google-places.adapter.js";
