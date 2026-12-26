# @epicscrum/address-input

Framework-agnostic Google Places API (New) address and business lookup:
adapter, South African / international normaliser and Zod contracts. No
host-app or Firebase coupling.

## Install

Pin the exact version — this package has no stability guarantees across
minor versions yet:

```sh
npm install --save-exact @epicscrum/address-input
```

Requires Node >= 20 and `zod >= 3.23` as a peer dependency.

## Cost model (Essentials only)

- `PLACES_DETAILS_FIELD_MASK` is locked to `id,formattedAddress,addressComponents`
  (Essentials SKU). Never add `displayName`, phone, website, hours or reviews
  (Pro / Enterprise SKUs).
- Autocomplete already returns the business name as `primary_text`
  (`structuredFormat.mainText`), so business lookup costs nothing extra.
- Details results are TTL-cached per `place_id`.

## `sessionToken` lifecycle

1. Generate one UUID (`newSessionToken()`) when the user starts typing.
2. Send it on every `autocomplete` call.
3. Send the same token on the closing `details` call, then discard it.
4. Rotate after a selection or when the field is cleared.

## Modes

`LookupMode = "address" | "business"`. In business mode a selection yields a
`BusinessPlaceSelection` (`{ primaryText, address }`). Plain typing must always
keep working when Places returns 503/429 or the business is unlisted.

## API summary

- **`GooglePlacesDirectAdapter`** (implements `AddressResolverProvider`) —
  constructed with `{ apiKey, fetchImpl?, cacheTtlMs?, cacheMaxEntries?, now?, onRequest? }`.
  - `autocomplete({ input, sessionToken, regionCode? })` → `AddressSuggestion[]`
  - `details({ placeId, sessionToken })` → `NormalisedAddress` (TTL-cached per `placeId`)
  - `reverseGeocode({ lat, lng })` → `ReverseGeocodeResult`
- **`normaliseGooglePlace(details: GooglePlaceDetails)`** — maps a raw Places
  Details payload to `NormalisedAddress`, or `undefined` if it can't be normalised.
- **Contracts** (`types.ts`) — `NormalisedAddressSchema` (Zod), `NormalisedAddress`,
  `AddressSuggestion`, `LookupMode`, `BusinessPlaceSelection`, `AutocompleteRequest`,
  `DetailsRequest`, `AddressResolverProvider`, `AddressProviderError` (codes:
  `UNCONFIGURED` | `UPSTREAM` | `NOT_FOUND` | `INVALID_RESPONSE`), `isUuid`,
  `newSessionToken`.

All exports are re-exported from the package root (`src/index.ts`); there are
no deep imports.

## Next.js proxy route example

```ts
// app/api/v1/address/autocomplete/route.ts
import { GooglePlacesDirectAdapter } from "@epicscrum/address-input";

const adapter = new GooglePlacesDirectAdapter({
  apiKey: process.env.GOOGLE_PLACES_API_KEY,
});

export async function POST(req: Request) {
  const { input, sessionToken, regionCode } = await req.json();
  const suggestions = await adapter.autocomplete({ input, sessionToken, regionCode });
  return Response.json({ suggestions });
}
```

Add your own auth and rate limiting in the route; the package has none.

## Verification

Run before publishing or opening a PR (also wired as `prepublishOnly`):

```sh
npm run typecheck
npm test
npm run build
npm run smoke
```

## Choosing this package

See the EpicScrum [package selection guide](https://github.com/epicscrum/EpicScrum/blob/main/docs/package-selection-guide.md)
for when to reach for this package versus building address lookup inline.
