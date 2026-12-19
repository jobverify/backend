# Maveric Systems public recruitment adapter

The employer's [careers page](https://maveric-systems.com/careers/) now delegates to the Adrenalin `MAVERICCLD/defaultOU` portal. `script.js.run()` uses this current source. The older SuccessFactors helpers remain solely for historical parser compatibility.

The public client declares an unpaginated `GetVacancyInformationWithoutToken` read with `Flag: OP`. It supplies both full description fields. `POSITION_ID` joins the current public position catalog to obtain the publisher's readable position name; the coded `FUNCTION_NAME` heading is retained separately as `sourcePublishedHeading`. No remote JavaScript is executed. The reviewed program hashes cover the actual listing/detail bindings and the public identifier encoder. A single initial UTF-8 BOM is excluded from program comparison, matching the original `Response.text()` capture; other changes remain qualification failures.

Countries are explicitly labelled geographic inferences from each vacancy's `CITY`, corroborated by its own `LOCATION_NAME` and current location-catalog ID. The native country remains null. The reviewed geography references are in `adrenalinProfile20261206.json`. Unknown cities, conflicting fields, missing position joins, missing criteria and changed inventory prevent a complete result. Published local timestamps retain their raw values and expose a calendar date without inventing a UTC timestamp.

Each run rechecks the corporate handoff, portal declarations, programs, API base and catalogs. It verifies the encoded public job-selection link, then finishes with a second unfiltered inventory after the closing catalog/detail checks. Caller limits retain a coverage hold. This proves the configured public inventory only; company-wide totals and application eligibility are not asserted. The adapter performs no application, account, referral or saved-job operation.

The compressed fixture contains genuine retained public responses from December 5–6, 2026. Test repetitions and mutations are simulated. Live verification is retained separately under `output/scraper-repair-20261206/evidence/maveric-current-20261206/` in the workspace.
