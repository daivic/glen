import test from "node:test";
import assert from "node:assert/strict";
import {
  SUGGEST_DEBOUNCE_MS,
  OSM_ATTRIBUTION_URL,
  isMeaningfulAddressQuery,
  normalizeSuggestion,
  buildLocalAddressSuggestions,
  mergeAddressSuggestions,
  hasOsmSuggestions,
  formatSuggestionSecondary,
  resolvePostSelectFocusField,
  buildWelcomeDraft,
  mapOnboardingError,
  applyAddressToForm,
  applyDocumentDraftToForm,
  fetchOnboarding,
} from "./addressAutocomplete.js";

test("debounce window is 400-500ms and meaningful query guards short or non-alphanumeric input", () => {
  assert.ok(SUGGEST_DEBOUNCE_MS >= 400 && SUGGEST_DEBOUNCE_MS <= 500);
  assert.equal(isMeaningfulAddressQuery(""), false);
  assert.equal(isMeaningfulAddressQuery("   "), false);
  assert.equal(isMeaningfulAddressQuery("12"), false);
  assert.equal(isMeaningfulAddressQuery("---"), false);
  assert.equal(isMeaningfulAddressQuery("123"), true);
  assert.equal(isMeaningfulAddressQuery(" 410 Congress Ave "), true);
  assert.equal(isMeaningfulAddressQuery("a".repeat(221)), false);
});

test("buildLocalAddressSuggestions returns instant scoped host matches and strips unit suffix for complexes", () => {
  const hostProps = [
    {
      address_line1: "21 Oak St, Unit 1A",
      city: "Austin",
      state: "tx",
      zip_code: "78702",
    },
    {
      address_line1: "21 Oak St, Unit 1B",
      city: "Austin",
      state: "TX",
      zip_code: "78702",
    },
    {
      address_line1: "500 Pine Ave",
      city: "San Jose",
      state: "CA",
      zip_code: "95112",
    },
  ];

  assert.deepEqual(buildLocalAddressSuggestions(hostProps, "2"), []);

  const complexMatches = buildLocalAddressSuggestions(hostProps, "21 oak", {
    stripUnit: true,
  });
  assert.equal(complexMatches.length, 1);
  assert.deepEqual(complexMatches[0], {
    address: "21 Oak St",
    city: "Austin",
    state: "TX",
    zip: "78702",
    source: "Saved property",
    local: true,
  });
  assert.equal(hasOsmSuggestions(complexMatches), false);

  const unitMatches = buildLocalAddressSuggestions(hostProps, "21 oak", {
    stripUnit: false,
  });
  assert.equal(unitMatches.length, 2);
});

test("mergeAddressSuggestions deduplicates and upgrades missing ZIP without duplicating", () => {
  const local = [
    {
      address: "410 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "",
      source: "Saved property",
      local: true,
    },
  ];
  const remote = [
    {
      address: "410 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
      source: "OpenStreetMap",
    },
    {
      address: "412 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "",
      source: "OpenStreetMap",
    },
  ];
  const merged = mergeAddressSuggestions(local, remote);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].zip, "78701");
  assert.equal(merged[1].address, "412 Congress Ave");
  assert.equal(hasOsmSuggestions(merged), true);
  assert.equal(
    hasOsmSuggestions([
      {
        address: "1600 Pennsylvania Ave NW",
        city: "Washington",
        state: "DC",
        zip: "20500",
        source: "U.S. Census address match",
      },
    ]),
    false,
  );
  assert.equal(OSM_ATTRIBUTION_URL, "https://www.openstreetmap.org/copyright");
});

test("formatSuggestionSecondary handles missing ZIP cleanly without decorative middots", () => {
  assert.equal(
    formatSuggestionSecondary({ city: "Austin", state: "tx", zip: "78702" }),
    "Austin, TX 78702",
  );
  assert.equal(
    formatSuggestionSecondary({ city: "Austin", state: "TX", zip: "" }),
    "Austin, TX",
  );
  assert.equal(
    formatSuggestionSecondary({ city: "", state: "CA", zip: "95112" }),
    "CA 95112",
  );
  assert.equal(formatSuggestionSecondary({ city: "", state: "", zip: "" }), "");
  assert.ok(
    !formatSuggestionSecondary({
      city: "Austin",
      state: "TX",
      zip: "78702",
    }).includes("·"),
  );
});

test("buildWelcomeDraft sets off-market default for parsed document drafts", () => {
  const welcomeDraft = buildWelcomeDraft({
    address: "123 Main St",
    city: "San Jose",
    state: "CA",
    zip: "95112",
    source: "OpenStreetMap",
  });
  assert.equal(welcomeDraft.address_line1, "123 Main St");
  assert.equal(welcomeDraft.city, "San Jose");
  assert.equal(welcomeDraft.state, "CA");
  assert.equal(welcomeDraft.zip_code, "95112");
  assert.equal(welcomeDraft.is_available, false);
});

test("applyAddressToForm fills fields, clears stale ZIP and focuses missing ZIP without toggling listed state", () => {
  let focused = null;
  const makeInput = (name, value = "", checked = undefined) => ({
    name,
    value,
    ...(checked !== undefined ? { checked } : {}),
    focus() {
      focused = name;
    },
  });
  const form = {
    elements: {
      address: makeInput("address", "410"),
      city: makeInput("city", "Old City"),
      state: makeInput("state", "CA"),
      zip: makeInput("zip", "99999"),
      available: makeInput("available", "", true),
    },
  };

  const focusField = applyAddressToForm(form, {
    address: "410 Congress Ave",
    city: "Austin",
    state: "tx",
    zip: "",
    source: "OpenStreetMap",
  });

  assert.equal(form.elements.address.value, "410 Congress Ave");
  assert.equal(form.elements.city.value, "Austin");
  assert.equal(form.elements.state.value, "TX");
  assert.equal(form.elements.zip.value, "");
  assert.equal(form.elements.available.checked, true);
  assert.equal(focusField, "zip");
  assert.equal(focused, "zip");
  assert.equal(
    resolvePostSelectFocusField({
      address: "410 Congress Ave",
      city: "Austin",
      state: "TX",
      zip: "78701",
    }),
    null,
  );
});

test("applyDocumentDraftToForm preserves off-market safety on single unit and complex unit count", () => {
  let focused = null;
  let counted = null;
  const makeInput = (name, value = "", checked = undefined) => ({
    name,
    value,
    ...(checked !== undefined ? { checked } : {}),
    focus() {
      focused = name;
    },
  });
  const singleForm = {
    elements: {
      title: makeInput("title"),
      address: makeInput("address"),
      city: makeInput("city"),
      state: makeInput("state"),
      zip: makeInput("zip"),
      rent: makeInput("rent"),
      available: makeInput("available", "", true),
    },
  };
  applyDocumentDraftToForm(singleForm, {
    title: "Elm Court",
    address: "123 Main St",
    city: "San Jose",
    state: "CA",
    zip: "95112",
    rent: "2100",
  });
  assert.equal(singleForm.elements.city.value, "San Jose");
  assert.equal(singleForm.elements.rent.value, "2100");
  assert.equal(singleForm.elements.available.checked, false);
  assert.equal(focused, "address");

  const complexForm = {
    elements: {
      building: makeInput("building"),
      count: makeInput("count"),
      address: makeInput("address"),
      city: makeInput("city"),
      state: makeInput("state"),
      zip: makeInput("zip"),
      rent: makeInput("rent"),
    },
  };
  applyDocumentDraftToForm(
    complexForm,
    {
      title: "Elm Court",
      units: "12",
      address: "123 Main St",
      city: "San Jose",
      state: "CA",
      zip: "95112",
      rent: "2100",
    },
    { complex: true, onCount: (n) => (counted = n) },
  );
  assert.equal(complexForm.elements.building.value, "Elm Court");
  assert.equal(complexForm.elements.count.value, "12");
  assert.equal(complexForm.elements.rent.value, "");
  assert.equal(counted, "12");
});

test("mapOnboardingError produces concise non-prose status messages and actions", () => {
  const noMatch = mapOnboardingError(
    Error("No match. Include street, city, state and ZIP separated by commas."),
    "address",
  );
  assert.equal(noMatch.message, "No exact match");
  assert.equal(noMatch.action, "manual");

  const tooBig = mapOnboardingError(
    Error("Choose a document under 8 MB."),
    "document",
  );
  assert.equal(tooBig.message, "File over 8 MB");
  assert.equal(tooBig.action, null);

  const suggestErr = mapOnboardingError(Error("503"), "suggest");
  assert.equal(suggestErr.message, "Suggestions unavailable");
  assert.equal(suggestErr.action, "manual");
});

test("fetchOnboarding sends strict suggest payload with X-Glen:1 header and AbortSignal", async () => {
  let seenUrl = null;
  let seenOpts = null;
  const controller = new AbortController();
  const mockFetch = async (url, opts) => {
    seenUrl = url;
    seenOpts = opts;
    return {
      ok: true,
      status: 200,
      async json() {
        return [
          {
            address: "123 Main St",
            city: "Austin",
            state: "tx",
            zip: "78702",
            source: "OpenStreetMap",
          },
        ];
      },
    };
  };

  const rows = await fetchOnboarding(
    {
      kind: "suggest",
      address: "  123 Main St  ",
      city: "MUST_NOT_BE_SENT",
      rent: "9999",
    },
    { signal: controller.signal, fetchImpl: mockFetch },
  );

  assert.equal(seenUrl, "/api/onboarding");
  assert.equal(seenOpts.method, "POST");
  assert.equal(seenOpts.headers["X-Glen"], "1");
  assert.equal(seenOpts.headers["Content-Type"], "application/json");
  assert.equal(seenOpts.signal, controller.signal);
  assert.deepEqual(JSON.parse(seenOpts.body), {
    kind: "suggest",
    address: "123 Main St",
  });
  assert.deepEqual(rows, [
    normalizeSuggestion({
      address: "123 Main St",
      city: "Austin",
      state: "TX",
      zip: "78702",
      source: "OpenStreetMap",
    }),
  ]);
});
