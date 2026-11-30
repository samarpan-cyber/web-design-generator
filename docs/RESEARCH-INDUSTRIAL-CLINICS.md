# Industrial and clinic design research (version 8)

Research was done with web searches and by reading two real prospect sites end to end. The search results are agency and vendor blogs, so treat their claims as informed opinion, not measured results. Below: what was found, and what we did with it.

## Two real sites used as test subjects
- **panchal-plastic.com** (plastic recycling machinery, Gujarat). About 41 products with images, categories such as extruders, shredders, agglomerators, grinders, washing lines, mixers, an ISO 9001 mention, a phone and address. Before this version it was detected as electronics and the name came out as the URL. Now it is detected as **plastic recycling, machinery maker**, the name falls back to the host, and the products and certification are shown.
- **eliteaquachem.com** (pickling, passivation, degreasing and polishing chemicals for stainless steel). About 20 products, an "Industries we serve" card grid with photos, quality cards (batch traceability, ISO 9001:2015 and others), a client logo wall. Now detected as **chemicals, metal and surface treatment**, with the industries cards shown as photo tiles and the quality cards as a standards section.

## What the industrial and manufacturing guides agree on
- **The quote request is the conversion point.** Quantity fields, several products in one request, a short form. Every industrial design has an RFQ basket (add products, send one enquiry) and a form with product and quantity.
- **Certifications are a filter, not decoration.** Buyers in regulated industries use them to rule suppliers out, so they sit close to the top. When the site names a certification it appears in the hero strip and a standards section; when it does not, nothing is claimed.
- **Catalogue usability.** Search and filters beat long lists. Catalogue Pro and the WordPress catalogue design lead with search and category filters, and Lab Notes uses a live search over a spec table.
- **Technical documents next to products.** We do not host spec sheets, so product cards link to the site's own product page when it has one.
- **Application led navigation.** Many visitors arrive with a problem rather than a part number. "Industries we serve" and "Materials and uses" tiles come from the site's own cards when it has them.
- **Buyer guidance.** Each industry has a short checklist (ask for the safety data sheet, check the melt flow range, confirm the lead time) and a FAQ. These are general guidance and say so.

## What the clinic and hospital guides agree on
- **Dental:** a visitor decides in seconds whether the practice looks trustworthy, what it treats and how easy it is to book. Reviews, real photos and clear contact details matter; pricing transparency is called out as a gap on many sites. We show the Google rating and review count only when found, and never invent prices.
- **Hospitals:** a doctor or service finder close to the top, big shortcut tiles for booking, directions and calling, address, hours and phone prominent, and clear emergency information. Navigation by patient need, not by organisation chart. Care Compass has an emergency bar, a live treatment search with quick chips, and Book, Call and Doctors tiles. Emergency text appears only when the site gives it.
- **Kids and family, cosmetic, wellness, tech led dentistry** each want a different mood, so they got their own designs (Little Smiles, Luxe Aesthetic, Calm Breath, Glass Tech) rather than a recoloured one.

## Designs added in this version
Industrial (electronics, plastic recycling, chemicals): Forge, Lab Notes, Closed Loop, Pellet Pop, Flow, Catalogue Pro, Plant Tour, Brand Lab (creative), Corporate WordPress, Catalogue WordPress, Elementor Style (plain). Clinics: Little Smiles, Luxe Aesthetic, Care Compass, Mono Clinic, Calm Breath, Glass Tech (creative) and Health Pro WordPress (plain). Every design has its own fonts, header, hero, product or treatment layout and signature effect; effects use transforms only, run for elements on screen, and switch off for reduced motion and on touch devices.

## Honesty rules (same recipe as before)
- Capacities, certifications, grades, client counts, prices, doctor names, hours, ratings and reviews appear only if the website or the supplied details contain them. Tests check that a thin profile claims no certification and no number.
- The prospect's own photos come first. Stock photos fill gaps and are captioned "Illustrative image". Stock for recycling avoids refinery and welding pictures.
- Copy has no dashes and no repeated lines; tests enforce both across every design.

## Sources consulted
Shopify Enterprise (industrial website design), DesignRush (manufacturing web design trends), Nopio (manufacturing website design guide), Chatterbuzz Media and American Eagle (B2B manufacturing and distribution web design), Outerbox Design and weCreate (manufacturing sites that convert), Spear Education, Dental Economics, UENI, Delmain and Azuro Digital (dental website guidance), Kanopi, Becker's Hospital Review, TBH Creative and InsideA (hospital website structure), plus direct reading of panchal-plastic.com and eliteaquachem.com.

## Version 9: reference sites studied
Fifteen sites you named were opened in a real browser (desktop screenshots and page structure). What was taken from each, in our own layout and wording:
- **Electronics.** Dixon and PG Electroplast: a full bleed plant photo, a quiet left aligned headline, a numbers band under it (Factory Floor). Havells: a search first header, brand cards of different sizes, a shelf of products (Brand Store). Onida: a hero with product group tabs along the bottom and a picks shelf (Showroom Elementor). IKIO: a centred statement with key words on white labels (Label Hero).
- **Real estate.** HN Safal: a dusk skyline hero, serif numbers with a coloured plus, four tall photo columns, a vertical Enquire tab (Night Skyline). Shivalik: a light weight headline with one italic word and tracked captions (Masterpiece). Sun Builders: projects as clean rows with a Show more (Project Ledger). Parmeshwar and Shilp: a dark cinematic hero with one outlined button and wide tracked caps (Curtain).
- **Dentists and doctors.** 805 Dentist: address and phone boxes in the header, a photo hero with a colour card, the booking form right under it (Appointment First). Tarneit Dental Care: a full width photo, an elegant serif, a treatment list, a Book Now tab (Elementor Dental). Dr Manan Patel (Ananta): a split page with the doctor in an arch, a soft panel and floating fact cards (Doctor Portrait). Divine Hospital: a coloured top bar, a big rounded card over a photo, arches, call and WhatsApp buttons (Round Care). One of the listed dental addresses (tarneitrddental.com.au) did not load.
- Nothing was copied: no text, images, logos or code. Only layout ideas, and every claim on a generated design still comes from the prospect's own data. Offers, "open 24x7" and similar lines are never invented.

## Version 10: more electrical and doctor references
Opened in a real browser: Crompton, Legrand India, V-Guard, Medanta and Narayana Health. Polycab and Orient Electric did not load; Mayo Clinic, Max Healthcare, Fortis and Apollo refused automated visitors. Layout ideas taken, nothing copied:
- **Crompton:** a deep blue stage, a small gold eyebrow, one outlined button, a scroll cue (Deep Blue).
- **Legrand:** a plain white page, a big left headline, a quick action rail on the right edge (Pro and Home).
- **V-Guard:** a black and amber banner with every product family as an icon under it, dotted dividers (Category Strip).
- **Trade supplier pattern:** search first, then three doors: enquire, where to buy, the catalogue (Trade Counter).
- **Medanta:** emergency and call back pills, a doctor portrait with a quote, a search bar that overlaps the photo, pale service tiles with an arrow (Find a Doctor).
- **Narayana Health:** a red 24 7 line in the header, one big doctor search, a booking panel on the edge (Care Directory).
- Quotes, awards ("World's best hospitals") and numbers seen on those sites are never reused.

## Lead research and AI (version 10)
- Search: DuckDuckGo HTML, then Bing, no key needed. Hits are sorted into the business's own site, directory listings and social pages.
- AI organising happens after the facts are gathered. The checker (`lib/research.js`, `checkAi`) rejects any number not present in the facts, certifications or doctor names not present, boasts such as "best" or "leading", dashes, and over long text. Industry must be one of the known ones.
- Free tiers are rate limited and models come and go; failures never block a build.
