"use strict";
/* Counts visits to the landing page with Google Analytics. Shared stories and the demo never load this file, and _headers
   keeps their pages from reaching Google at all. In Europe it runs without cookies. No ads anywhere. */
window.dataLayer = window.dataLayer || [];
function gtag(..._: unknown[]) { dataLayer.push(arguments); }
const no = { ad_storage: "denied", ad_user_data: "denied", ad_personalization: "denied" };
gtag("consent", "default", { ...no, analytics_storage: "granted" });
gtag("consent", "default", { ...no, analytics_storage: "denied", region: ["AT", "BE", "BG", "HR", "CY", "CZ", "DK", "EE", "FI", "FR", "DE", "GR", "HU", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PL", "PT", "RO", "SK", "SI", "ES", "SE", "IS", "LI", "NO", "GB", "CH"] });
gtag("js", new Date());
// The address is sent without anything after "#".
gtag("config", "G-XFCDSGCEZ6", { page_location: location.origin + location.pathname + location.search, allow_google_signals: false });
