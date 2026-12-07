import { describe, expect, it } from "vitest";
import {
  AUTOCOMPLETE_FIELD_MASK,
  PLACES_DETAILS_FIELD_MASK,
  isUuid,
  newSessionToken,
  normaliseGooglePlace,
} from "../src/index";

describe("@epicscrum/address-input", () => {
  it("locks PLACES_DETAILS_FIELD_MASK to the Essentials SKU", () => {
    expect(PLACES_DETAILS_FIELD_MASK).toBe("id,formattedAddress,addressComponents");
    const fields = PLACES_DETAILS_FIELD_MASK.split(",");
    for (const banned of [
      "displayName",
      "nationalPhoneNumber",
      "internationalPhoneNumber",
      "websiteUri",
      "regularOpeningHours",
      "reviews",
      "*",
    ]) {
      expect(fields).not.toContain(banned);
    }
  });

  it("includes mainText in AUTOCOMPLETE_FIELD_MASK for business lookup", () => {
    expect(AUTOCOMPLETE_FIELD_MASK).toContain(
      "suggestions.placePrediction.structuredFormat.mainText.text"
    );
  });

  it("generates valid UUID session tokens", () => {
    const token = newSessionToken();
    expect(isUuid(token)).toBe(true);
    expect(isUuid("not-a-uuid")).toBe(false);
  });

  it("normalises a South African Google Place payload", () => {
    const result = normaliseGooglePlace({
      id: "ChIJ123",
      formattedAddress: "140 West St, Sandown, Sandton, 2196, South Africa",
      addressComponents: [
        { longText: "140", shortText: "140", types: ["street_number"] },
        { longText: "West Street", shortText: "West St", types: ["route"] },
        { longText: "Sandown", shortText: "Sandown", types: ["sublocality_level_1"] },
        { longText: "Sandton", shortText: "Sandton", types: ["locality"] },
        { longText: "Gauteng", shortText: "GP", types: ["administrative_area_level_1"] },
        { longText: "2196", shortText: "2196", types: ["postal_code"] },
        { longText: "South Africa", shortText: "ZA", types: ["country"] },
      ],
    });

    expect(result).not.toBeNull();
    expect(result?.country_code).toBe("ZA");
    expect(result?.suburb).toBe("Sandown");
    expect(result?.city).toBe("Sandton");
    expect(result?.postal_code).toBe("2196");
  });

  it("returns null when country or id is missing", () => {
    expect(normaliseGooglePlace({ id: "", formattedAddress: "x", addressComponents: [] })).toBeNull();
  });
});
