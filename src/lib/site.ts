/**
 * Shared site content for the Hamar katedralskole prototype.
 * Everything the visitor sees is Norwegian bokmål.
 */

export const SCHOOL_NAME = "Hamar katedralskole";

export const OFFICIAL_SCHOOL_URL = "https://www.hamar-katedral.vgs.no/";

export const PROTOTYPE_NOTICE =
  "Prototype laget som skoleoppgave. Dette er ikke den offisielle nettsiden til Hamar katedralskole.";

export const contact = {
  phone: "62 54 42 00",
  phoneHref: "tel:+4762544200",
  email: "post.hamar.katedralskole@innlandetfylke.no",
  address: "Ringgata 235, 2315 Hamar",
  addressHref:
    "https://www.google.com/maps/search/?api=1&query=Ringgata+235,+2315+Hamar",
  postalAddress: "Innlandet fylkeskommune, Postboks 4404 Bedriftssenteret, 2325 Hamar",
  postalAddressHref:
    "https://www.hamar-katedral.vgs.no/hovedmeny/kontakt-oss/kontaktinformasjon/",
  openingHours: "Mandag–fredag 08.00–15.30",
};

export type NavItem = {
  label: string;
  href: string;
  /** Marks the highlighted call-to-action item. */
  cta?: boolean;
};

export const mainNav: NavItem[] = [
  { label: "Forside", href: "/" },
  { label: "Ressurser", href: "/ressurser" },
  { label: "Bestill time", href: "/#bestill", cta: true },
];

/**
 * Utility row above the main navigation, modelled on the school's own site.
 */
export const utilityLinks = [
  { label: "Til skolens nettside", href: OFFICIAL_SCHOOL_URL },
  {
    label: "Ledige stillinger",
    href: "https://innlandetfylke.no/om-fylkeskommunen/ledige-stillinger/",
  },
  {
    label: "INNsia – elever i vgs",
    href: "https://innlandet.sharepoint.com/sites/INNsia-Eleverivideregendeskole",
  },
];

/** Legal and login links in the footer's bottom row. */
export const footerLinks = [
  { label: "Personvern", href: "/personvern" },
  { label: "Tilgjengelighet", href: "/tilgjengelighet" },
  {
    label: "Informasjonskapsler",
    href: "https://innlandetfylke.no/om-fylkeskommunen/informasjonskapsler/",
  },
  { label: "Rådgiver-innlogging", href: "/logg-inn" },
];

export const socialLinks = [
  {
    label: "Facebook",
    href: "https://www.facebook.com/hamarkatedralskole/",
    icon: "facebook" as const,
  },
  {
    label: "Instagram",
    href: "https://www.instagram.com/hamarkatedralskole1153/",
    icon: "instagram" as const,
  },
  {
    label: "Innlandet fylkeskommune",
    href: "https://innlandetfylke.no/",
    icon: "county" as const,
  },
];

/**
 * The upper secondary schools in Innlandet fylke. Kept in one data file so the
 * footer list can be updated without touching the component.
 */
export const innlandetSchools = [
  { name: "Elverum videregående skole", url: "https://elverum.vgs.no/" },
  { name: "Gausdal videregående skole", url: "https://gausdal.vgs.no/" },
  { name: "Gjøvik videregående skole", url: "https://gjovik.vgs.no/" },
  { name: "Hadeland videregående skole", url: "https://hadeland.vgs.no/" },
  { name: "Hamar katedralskole", url: "https://hamar-katedral.vgs.no/" },
  { name: "Jønsberg videregående skole", url: "https://jonsberg.vgs.no/" },
  { name: "Lena-Valle videregående skole", url: "https://lena-valle.vgs.no/" },
  { name: "Lillehammer videregående skole", url: "https://lillehammer.vgs.no/" },
  { name: "Nord-Gudbrandsdal videregående skole", url: "https://n-g.vgs.no/" },
  { name: "Nord-Østerdal videregående skole", url: "https://nord-osterdal.vgs.no/" },
  { name: "Raufoss videregående skole", url: "https://raufoss.vgs.no/" },
  { name: "Ringsaker videregående skole", url: "https://ringsaker.vgs.no/" },
  { name: "Sentrum videregående skole", url: "https://sentrum.vgs.no/" },
  { name: "Solør videregående skole", url: "https://soloer.vgs.no/" },
  { name: "Stange videregående skole", url: "https://stange.vgs.no/" },
  { name: "Storhamar videregående skole", url: "https://storhamar.vgs.no/" },
  { name: "Storsteigen videregående skole", url: "https://storsteigen.vgs.no/" },
  { name: "Trysil videregående skole", url: "https://trysil.vgs.no/" },
  { name: "Valdres videregående skole", url: "https://valdres.vgs.no/" },
  { name: "Vinstra videregående skole", url: "https://vinstra.vgs.no/" },
  { name: "Øvrebyen videregående skole", url: "https://ovrebyen.vgs.no/" },
];
