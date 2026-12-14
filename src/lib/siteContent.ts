export type SiteContentKey = "heroIntro" | "socialCallout" | "contactNote";

export type SiteContentDefinition = {
  key: SiteContentKey;
  label: string;
  description: string;
  defaultValue: string;
  maxLength: number;
};

/**
 * The editable front page texts. An empty or missing row falls back to the
 * default, so the page always has content. Values are plain text and are
 * rendered as text by React, never as HTML.
 */
export const SITE_CONTENT_DEFINITIONS: SiteContentDefinition[] = [
  {
    key: "heroIntro",
    label: "Ingress i hero",
    description: "Linjen under «Utdannings- og yrkesrådgiver».",
    defaultValue: "Vi hjelper deg med å ta gode valg.",
    maxLength: 300,
  },
  {
    key: "socialCallout",
    label: "Tekst i «Trenger du noen å snakke med?»",
    description: "Avsnittet i det sosialpedagogiske feltet.",
    defaultValue:
      "Problemene kan være knyttet til venner, familie eller klassekamerater. En sosialpedagogisk rådgiver hjelper deg. Vi kan også ta kontakt med andre som kan hjelpe utenfor skolen.",
    maxLength: 600,
  },
  {
    key: "contactNote",
    label: "Kontaktnotat i hero",
    description: "Kort linje om hvordan eleven kan ta kontakt.",
    defaultValue: "Du kan også si fra i resepsjonen, telefon 62 51 66 00.",
    maxLength: 300,
  },
];

export type SiteContentValues = Record<SiteContentKey, string>;

export const siteContentDefinitionsByKey = new Map(
  SITE_CONTENT_DEFINITIONS.map((item) => [item.key, item] as const),
);

/** The built-in texts, used as fallbacks everywhere. */
export function defaultSiteContent(): SiteContentValues {
  return SITE_CONTENT_DEFINITIONS.reduce((values, item) => {
    values[item.key] = item.defaultValue;
    return values;
  }, {} as SiteContentValues);
}
