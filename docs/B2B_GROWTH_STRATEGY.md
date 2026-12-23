# B2B growth strategy

## Position (owner decision, 23 December 2026)
OneTrueDose is a catalogue and enquiry platform for licensed pharmaceutical businesses: wholesalers, distributors, importers, pharmacies, hospitals and procurement agencies. The catalogue stays public. Outside India we deal only with licensed businesses. Buyers in India are welcome and are the secondary market.

What we offer honestly today:
- A searchable catalogue of medicines marketed in India, with composition, strength, form, pack and manufacturer where known.
- One structured business enquiry, checked by our team before any quotation.

What we don't offer, and must not imply:
- Approval or legality of a product in the buyer's country.
- Shipping or delivery promises.
- Regulatory or import advice.
- Verified suppliers (no supplier check has been completed yet).

## The funnel (live since `f5ad621`)
1. **Discover.** Search, product, manufacturer and category pages; country pages `/us`, `/uk`, `/au`; guides `/guides/*`.
2. **Trust.** `/trust` and seven topic pages: how it works, supplier and buyer verification, documentation, regulatory transparency, data protection, international enquiries.
3. **Enquire.** `/business-enquiry`, preselected from `?country=`. All business fields are required, so individuals are filtered out at the form.
4. **Verify.** Staff, in Admin → Business enquiries: new → checking company → verified or rejected. The check uses the public company and licence registers of the buyer's country.
5. **Quote.** Only after verification; the API and the database enforce this. The supplier then decides what it can lawfully supply to the destination market.
6. **Measure.** The staff summary: country page views → forms started → forms sent → enquiries stored → qualified (verified), by destination market (`docs/GLOBAL_MARKETING_ANALYTICS.md`).

No separate `/for-business` page was built. `/business-enquiry` together with `/trust/international-enquiries` covers it, and a third page would duplicate them (brief rule: no duplicate pages).

## Staff playbook for checking a buyer
- **Company:** match the legal name and registration number on the official register (UK: Companies House; Australia: ABN Lookup/ASIC; US: the state's Secretary of State business search). Record the register and the date in the staff notes.
- **Licence:** check it with the issuer.
  - UK: MHRA register of licensed wholesale dealers, or the GPhC register for pharmacies.
  - Australia: the state or territory health department for wholesalers; the Pharmacy Board/AHPRA for pharmacists.
  - US: state board of pharmacy licence verification.
- **Contact:** the email domain should match the company; call the published switchboard if in doubt.
- **Reject** when the details don't match a register or the buyer is an individual. Say why in the notes.
- **Never** mark an enquiry verified on the strength of a copy document alone.

## Growth levers, in order
1. **Supplier verification,** so badges can be shown truthfully. This needs the owner to define which supplier documents count and who checks them.
2. **Company credentials** on `/trust/regulatory-transparency` (legal name, registration number, address, licences). B2B buyers check these first.
3. **Manufacturer data:** 2,192 products have no known manufacturer. Filling this in improves both trust and the manufacturer pages.
4. **Guides calendar** (`docs/INTERNATIONAL_KEYWORD_STRATEGY.md`).
5. **Organic B2B social posts** (`docs/SOCIAL_MEDIA_STRATEGY.md`). Paid B2B ads only after legal review.

## Risks to keep in view
- **UK/AU:** a public catalogue of prescription medicines with enquiry actions may be treated as advertising prescription-only medicines to the public. The owner chose to keep it public; legal review recommended.
- **US:** commercial import of prescription medicines needs FDA approval and US labelling. Buyer verification doesn't change that.
- **Indian export rules:** export licensing, and which products may be exported, are the supplier's obligations. They are not yet documented here.
