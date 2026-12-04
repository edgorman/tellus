# 9. The Mapbox globe

## Context

The globe is the product. The first version has to run with no backend ([8](0008-frontend-only.md)), over a fixed set of events, and look like a globe rather than a map: a sphere you can spin, with satellite imagery, and events that group together as you zoom out.

## Decision

- **Mapbox GL JS draws the globe** (`projection: 'globe'`, `mapbox://styles/mapbox/satellite-v9`). Events are a clustered GeoJSON source, so grouping, splitting and hit testing run in Mapbox rather than in app code. City and town labels are our own layers, because the satellite style has none.
- **Events at one spot are one marker with a count.** Events whose coordinates agree to four decimal places (about 10 m) are one feature carrying how many events it stands for, drawn like a cluster that never splits. Tapping it opens those events in the sheet. Markers are never moved apart to separate them, because a marker away from its coordinates misplaces the event. Clusters add up that count, so they show events and not markers.
- **The atmosphere fades with zoom.** The globe's fog, the glow round its edge and the haze over its limb, is full strength fully zoomed out and gone 60% of the way from there to the closest zoom, counted in zoom levels. The fade is front-loaded, so it is already thinning while the globe's edge is on screen. Mapbox follows the zoom through expressions (`lib/atmosphere.ts`), so it follows every frame of a flight. The stars and space colour stay.
- **The app keeps its own zoom** (1 shows the whole globe). `lib/geo.ts` converts to and from Mapbox's zoom from the viewport size, so the place logic (which region, country or city a view is about) doesn't depend on how the map is drawn.
- **Towns label the map beside the ranked cities.** `public/data/towns.json` holds the places of about 5,000 people or more from GeoNames (CC BY 4.0, credited in the About sheet), made by `services/frontend/scripts/build-towns.mjs`. It is large, so it is fetched once the events are in, and the map keeps its ranked cities if it fails. Smaller towns appear as you zoom in (`TOWN_TIERS`), under the cities so that a city wins a clash. The ranked cities stay the list for search, and a town does not open a sheet when tapped yet.
- **The sheet names a view after the town it is about.** The biggest town whose streets reach the centre, else the biggest in the middle of the view, else the nearest within a few views. It reads "Southampton" once that town fills the view, "Around Southampton" with it in view, and "Near Southampton" when it is just out of view. A town's size is a radius worked out from its population, since the file has no outlines. It is rough, and generous where GeoNames counts a whole district. Until the towns have loaded the sheet uses the ranked cities, as it did before.
- **The access token is a public token** from Terraform, restricted by URL in Mapbox, and reaches the app through `config.json` ([4](0004-frontend.md), [7](0007-infrastructure.md)). With no token the app says so instead of drawing a globe.
- **The CSP gains what Mapbox needs, and nothing broader.** `worker-src blob:` and `child-src blob:` for its web worker, `blob:` and `https://*.mapbox.com` for images, `https://*.mapbox.com` and `https://events.mapbox.com` for tiles and telemetry. `img-src` no longer allows any `https:` origin. `geolocation` is allowed for the page itself, for "zoom to my location".
- **Mapbox's logo and attribution button sit at the bottom, level with the side controls** (to their right, at their height), because its terms require both to stay visible and the sheet hides the corners they default to. When the sheet leaves the side controls no room, they keep riding the sheet instead of hiding.
- **The events are `public/data/events.json`**, fetched at start. The dates for each event are in `dates.json`, fetched once the globe is up and only needed for an event's detail and the date scrubber. Both are a fixed sample from Data Thistle ([8](0008-frontend-only.md)), and the About sheet says so.
- **What works without a server is in:** the globe, clusters, search, topic and date filters, event details, calendar files and sharing. Watching a place, a profile and email alerts are not, and wait for a backend.
- **An event's link is `/?event=<id>`, and both Share buttons share it.** (On a date's row, the booking page is the Open button.) The id is a hash of the event's title, venue and place, not its row and not its date (a series shows its next date, which moves), so it survives a refresh of the data. The page opens that event and flies to it, then drops the parameter from the address; an event that is gone gets a message instead. The link is built from the page's own origin, not `siteUrl`, so a share from staging opens staging.
- **Deliberate differences from the prototype.** A calendar file for an event with no start time is an all-day event, not an invented time. The topic keyword `zoo` matches the whole word only, so "zoom in" is a zoom command and not a zoo search.

## Consequences

- `mapbox-gl` is under Mapbox's terms, not an open-source licence, and its imagery is credited in the About sheet and by the map's own attribution. Replacing it means replacing the map layer and its CSP entries; the place logic, search and sheet don't depend on it.
- The map's style is the `MAP_STYLE` constant in `components/Globe.tsx`.
- The bundle is large because of Mapbox GL (about 530 kB gzipped), and loads in its own chunk.
- Links made now carry the hash. When a backend gives events real ids it has to keep resolving these, or they land on the "gone" message.
- Unit tests fake the map. The real thing needs WebGL and a token, so the smoke test that runs against staging is where it is exercised.
