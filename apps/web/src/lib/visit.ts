// Where this visit began, for the enquiry funnel: the kind of page it opened
// on, the kind of place it came from and the campaign tag of our own links.
// Codes only: never a full address, a search phrase or a medicine name. Kept in
// memory for this visit (nothing is stored on the device), and sent only by
// track(), which asks for consent where the market needs it.
import { analyticsAllowed, track } from "./analytics";
import { campaignTag, pageKind, sourceKind } from "./visitCodes";

type Visit = { landing: string; source: string; campaign: string | null };
let visit: Visit | null = null;

/** Call once, before the first navigation. */
export function startVisit() {
  if (visit) return;
  visit = {
    landing: pageKind(window.location.pathname),
    source: sourceKind(document.referrer, window.location.hostname),
    campaign: campaignTag(window.location.search),
  };
}

let sent = false;
/** Once per visit, when the market (and so the consent rule) is known. */
export function trackVisit() {
  if (sent || !visit || !analyticsAllowed()) return;
  sent = true;
  track("visit_started", visit);
}

/** The visit's codes, added to the events that matter (forms and lists). */
export const visitProps = (): Visit => visit ?? { landing: "other", source: "direct", campaign: null };

/** A tap on a plain WhatsApp or email link (the forms have their own events).
 *  `audience` says which of the two contact choices it was. */
export const trackContactLink = (kind: "whatsapp" | "email", audience?: "business" | "individual") =>
  track("contact_link_opened", { kind, page: pageKind(window.location.pathname), ...(audience ? { audience } : {}), ...visitProps() });
