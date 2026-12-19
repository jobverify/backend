# Contrast Security country parsing

The current native feed lists the Regional Sales Manager role in Belfast,
Northern Ireland, with a typed United Kingdom address. The place-name parser
recognizes the complete region before matching the shorter country name
"Ireland". Typed country fields remain strict; contradictory country values,
additional India locations and unknown countries still stop qualification.

The registered collector reads the corporate declaration, native board and
public feed twice. December 6 evidence has two foreign roles and no configured
India roles. Existing broader source-coverage and cleanup restrictions remain.

`currentCountryLabel20261206.test.js` uses genuine response bytes to reproduce
the country failure and tests the registered path and contradictory addresses.
The historical regression harness evaluates freshness at its recorded clock.
No publisher JavaScript, local model or persistence entry point is executed.
