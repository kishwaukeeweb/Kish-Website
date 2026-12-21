# Kishwaukee Brewing Co. website

A one-page website for Kishwaukee Brewing Co. (Woodstock, Illinois) plus a separate **beer finder** page.
Everything that changes lives in **one Google Sheet**: the same sheet as the first website, with a few new tabs.
The page reads the sheet straight from Google every time someone visits, so there is **no build step and nothing to install**.
Edits in the sheet show up on the site within about 5 minutes.

| Page | What's on it |
|---|---|
| `index.html` | Hero, On tap, photo strip, Visit & hours, Food trucks, Events, beer finder teaser, Our story, Gear, newsletter |
| `finder.html` | Beer finder: map and list, search, pick a beer, On draft / Bottles, Near me |

The hamburger menu (top right) jumps to each section or opens the beer finder.
Each beer on the tap list that is sold somewhere else gets a "Find it near you" link that opens the finder already filtered to that beer.

## Try it on your Mac

Double-click `index.html`. That's it: it opens in your browser. Nothing to install.
A yellow badge in the bottom-left corner means the page is NOT showing the live Google Sheet (sample data, or the last saved copy if the sheet couldn't be reached). Add `?source` to the address (e.g. `index.html?source`) to see a green "Live from the Google Sheet" badge when it is.
Until the Google Sheet is connected it shows the sample content from `js/sample-data.js`.
(If your browser blocks anything when opened this way, run `python3 -m http.server 8000` in this folder in Terminal and open http://localhost:8000.)

## Connect the Google Sheet

1. In the sheet: **File > Share > Publish to web**. Choose **Entire document** and **Comma-separated values (.csv)**, click **Publish**, and copy the link.
2. Open `config.js` and paste that link between the quotes on the `published:` line.
3. For each tab, click the tab in Google Sheets and look at the end of the address bar, e.g. `#gid=123456789`. Paste that number next to the tab's name in `config.js`.
   (If you already published each tab separately for the first website, you can paste each tab's own CSV link instead of the number.)
4. Commit and push. Done.

Anyone with the published link can read the sheet, so keep private notes in a tab that isn't listed in `config.js`
(the `notes` column on Places is never shown on the site).

## The tabs

The tabs the first website already uses stay exactly the same: **Beers, Hours, Info, Places, Gear**. The sample files in `sheet/` can be imported as new tabs
(File > Import > Upload > "Insert new sheet"). Keep the header rows as they are. Row order is the order on the site.

**Pictures:** wherever a tab asks for a picture, type a file name from the `images/` folder (e.g. `about-2.jpg`) or paste an `https://` link to a photo.
The current photos and logo came from kishwaukeebrewing.com.

### Existing tabs
- **Beers** (`beers.csv`): name, style, family (`ale`, `lager`, `sour`, `stout`), abv, ibu, on_tap (`yes`/`no`), description, type, quantity, manufacturer, show. Beers marked `no` go under "Gone for now". `type` says how it's served: `Draft` (or blank) shows it as an On tap card; `Bottle`, `Can` or `Other` lists it under "Bottle pours & other"; `To Go` lists it under "Bottles to go". Use more than one with commas, e.g. `Draft, To Go`. `quantity` (optional, e.g. `6-pack`, `4-pack`, `Single bottle`) shows under the name in the "Bottles to go" list. `manufacturer` (optional, for pours made by someone else, like a cider or seltzer) shows under the name in teal in the "Bottle pours & other" list. `show`: `no` hides the beer everywhere on the site (even "Gone for now"); blank or `yes` shows it.
- **Hours** (`hours.csv`): one row per weekday, plus dated rows (`2026-12-24` or `12/24/2026`) for holidays and events, which disappear once the date passes. Leave open/close blank for closed. `show` (dated rows only): `no` turns that special date off, so the regular weekday hours apply again; blank or `yes` keeps it on.
- **Info** (`info.csv`): key / value. Change only the value column. `announcement` puts a banner at the top of every page. `instagram`, `facebook` and `untappd` are the social links (blank hides one).
  **New rows to add:** `hero_heading`, `hero_text`, `hero_image`, `visit_note`, `visit_image`, `finder_text`, `newsletter_text` (see the sample file for what each does).
- **Places** (`places.csv`): the beer finder. The taproom (type `taproom`) gets its beers from the Beers tab automatically: available Draft beers are listed as On draft and available To Go beers as Bottles, so its own draft/bottles cells are ignored. The taproom is always listed first; if the Places tab has no taproom row, the site adds it using the Info tab's address and phone (and optional `website` and `location` rows). `type` can be anything (taproom, bar, restaurant, store, bottle shop…); each type used gets its own filter button. `draft` and `bottles` are comma-separated beer names; `active` = `no` hides a place; `verified` shows "Confirmed 3 days ago". Put the whole address in `address` (e.g. `1900 Dillard Ct, Woodstock, IL 60098`). `location` holds the map pin as `latitude, longitude` (e.g. `42.300088, -88.416226`, the format Google Maps copies when you right-click a spot); You can also paste the whole Google Maps link for the place (the address bar after you look the place up): the site takes the place's exact pin from it. separate `lat` and `lon` columns still work too. The same place can be on several rows, e.g. one row per beer straight from the distributor's weekly report: the site merges rows with the same name (and the same street address, when both rows have one) into one place and combines their beers. Distributor lines like `KISHWAUKEE IPA 4/6PK BTL` or `KISHWAUKEE MARZEN 1/2 BBL` are tidied automatically: the brand prefix and package are dropped and ALL CAPS becomes normal capitals (`IPA`, `Marzen`), but the beer name is otherwise kept exactly as on the Places tab (so a bar's own name for a beer shows); `BBL`/keg goes under On draft and `PK`/`BTL`/case under Bottles, whichever column it was typed in. Only one of a place's rows needs the address, `location` pin, type, phone and website; `active` = `no` on any row hides the place.
  `lat` and `lon` place the map pin: see "Map pins" below. A place without them still shows in the list.
- **Gear** (`gear.csv`): item, detail, price, kind, color, show (`no` hides it), photo_url.

### New tabs
- **About** (`about.csv`): heading, text, image. Each row is one block of the "Our story" section, alternating sides.
- **Events** (`events.csv`): date, start, end, title, description, link, image, repeat, until, show, show_from, canceled. The next 6 show; past ones hide by themselves. Special dates on the Hours tab win over an event's times: if the taproom is closed that day or the event is entirely outside that day's hours, the event is skipped that day ("No Trivia on Thu, Dec 24 (Christmas Eve)"); if it only partly fits, its times are trimmed to the taproom hours.
- **Food Trucks** (`food-trucks.csv`): date, start, end, truck, food, link, repeat, until, show, show_from, canceled. Today's truck shows at the top of the page.

**Repeating, hidden and canceled (Events and Food Trucks)**
| column | what to put |
|---|---|
| date | One date, or several separated by commas for something that repeats with no pattern: `1/8/2027, 2/12/2027, 3/26/2027` |
| repeat | Blank, `weekly`, `every 2 weeks` or `monthly` (same weekday each month, e.g. the 1st Tuesday). Starts from the date. |
| until | Last date a repeat runs. Blank = keeps going. |
| show | `no` hides the row without deleting it |
| show_from | Keeps the row hidden until this date (for things booked far ahead) |
| canceled | `yes` cancels it, or list the canceled dates (`12/23/2026`) for one week of a repeat. Canceled trucks stay listed and marked "Canceled"; a canceled week of a repeating event shows "No trivia on Dec 23". |

A repeating event shows once, as "Every Wednesday · Next: Today". Columns are matched by their header name, so new columns can go anywhere in the tab.
- **Sections** (`sections.csv`, optional): turns parts of the home page on and off. One row per section: `section` (today, on-tap, gallery, visit, food-trucks, events, finder, story, gear, newsletter), `show` (`no` hides it and its menu link), `order` (1, 2, 3… puts the home page sections and the menu in that order; `today` always stays under the big photo, so it needs no number), `heading` (optional new title, e.g. "What's Pouring"). Sections not listed stay on.
- **Photos** (`photos.csv`): image, caption. The scrolling photo strip under the tap list. Leave the tab empty to hide the strip.

Delete the rows that start with `SAMPLE` before going live.

## Map pins

The site doesn't look up addresses itself. In the Google Sheet, go to **Extensions > Apps Script**, paste the contents of
`sheet-tools/fill-map-pins.gs`, save, and reload the sheet. Then **Kishwaukee > Fill in map pins** fills in lat/lon for any new places.
(The first website's build fills these in too, so either works.)

## Putting it online

The site is plain files, so any static host works:
- **GitHub Pages**: Settings > Pages > Source: "Deploy from a branch", pick the branch and `/ (root)`. Free for public repos; private repos need a paid GitHub plan.
- **Netlify** or **Cloudflare Pages**: connect this repo (no build command, publish directory = root) or drag the folder onto their site.

## Files
- `config.js`: the Google Sheet links (the only file you need to edit)
- `js/kish.js`: reads the sheet; menu, open-now status, hours, footer, banner
- `js/home.js`, `js/finder.js`: the two pages
- `js/sample-data.js`: sample content, made from `sheet/*.csv` by `python3 tools/make-sample-data.py`
- `css/style.css`: all styling (colors at the top)
- `vendor/maplibre/`: the map library (MapLibre GL), kept in the repo
- Map: free OpenFreeMap tiles (no key, OK for businesses, works when `index.html` is opened as a file). © OpenMapTiles, © OpenStreetMap contributors
