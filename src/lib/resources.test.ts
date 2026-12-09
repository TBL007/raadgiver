import assert from "node:assert/strict";
import { describe, it } from "node:test";
import {
  filterResources,
  normalizeSearchText,
  type ResourceRecord,
} from "./resources";

const resources: ResourceRecord[] = [
  {
    id: 1,
    title: "Stipend og lån",
    description: "Hva du kan få i støtte.",
    url: "https://lanekassen.no/",
    provider: "Lånekassen",
    type: "service",
    topicSlug: "okonomi",
    topicName: "Økonomi og stipend",
    sortOrder: 10,
  },
  {
    id: 2,
    title: "Lag CV",
    description: "Maler og råd for jobbsøking.",
    url: "https://arbeidsplassen.nav.no/cv",
    provider: "NAV",
    type: "tool",
    topicSlug: "jobb",
    topicName: "Jobbsøking",
    sortOrder: 20,
  },
];

describe("normalizeSearchText", () => {
  it("folds Norwegian characters so users can type without them", () => {
    assert.equal(normalizeSearchText("Økonomi og lån"), "okonomi og lan");
  });
});

describe("filterResources", () => {
  it("returns everything when the query is empty", () => {
    assert.equal(filterResources(resources, {}).length, 2);
  });

  it("filters on topic slug", () => {
    const matches = filterResources(resources, { topic: "jobb" });

    assert.deepEqual(
      matches.map((resource) => resource.title),
      ["Lag CV"],
    );
  });

  it("searches title, description and provider", () => {
    assert.equal(filterResources(resources, { q: "cv" }).length, 1);
    assert.equal(filterResources(resources, { q: "stotte" }).length, 1);
    assert.equal(filterResources(resources, { q: "nav" }).length, 1);
  });

  it("combines search and topic", () => {
    assert.equal(
      filterResources(resources, { q: "cv", topic: "okonomi" }).length,
      0,
    );
    assert.equal(
      filterResources(resources, { q: "cv", topic: "jobb" }).length,
      1,
    );
  });

  it("returns an empty list when nothing matches", () => {
    assert.deepEqual(filterResources(resources, { q: "romfart" }), []);
  });
});
