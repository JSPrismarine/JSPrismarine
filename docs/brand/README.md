# Brand

How JSPrismarine looks and sounds. The docs site implements this guide, and the
[brand kit](https://jsprismarine.dev/brand-kit) renders every color, the mark and
each component live from the same source.

| What                     | Where                                         |
| ------------------------ | --------------------------------------------- |
| Palette hex values       | `packages/console/src/theme/brand.ts`         |
| Palette uses             | `tools/docs/site/.vitepress/theme/tokens.ts`  |
| Mark geometry            | `tools/docs/site/.vitepress/theme/prism.ts`   |
| Logo and icon files      | [`docs/brand/assets/`](assets/)               |
| Derived shades and sizes | `tools/docs/site/.vitepress/theme/brand.css`  |
| Code colors              | `tools/docs/site/.vitepress/theme/codeTheme.ts` |
| Components               | `tools/docs/site/.vitepress/theme/components/` |
| Project facts            | `tools/docs/project.mts`                      |
| Docs facts               | `tools/docs/facts.mts`                        |
| Release notes            | `tools/docs/site/releases.data.mts`           |
| Link preview cards       | `tools/docs/site/.vitepress/og/`              |

## Position

JSPrismarine is the Bedrock server you run, own and build on. It is a product people choose, not a
library index. The brand is flat, bold and direct: big type, solid color blocks, hard edges, and real
commands and numbers instead of decoration.

Four audiences use the site. Each page should make clear which one it serves:

| Audience     | Wants                             | Landing tab     |
| ------------ | --------------------------------- | --------------- |
| Players      | Join a server and know what works | I play          |
| Hosts        | Install, configure and operate it | I host          |
| Add-on devs  | Packs, Molang and the package API | I build add-ons |
| Contributors | Clone, change, test and ship      | I contribute    |

## Color

The accent is <!-- fact:palette.accent -->`#5ca48a`<!-- /fact -->, shared with the JSPrismarine website. Every other color supports it.

| Token          | Hex       | Use                                                      |
| -------------- | --------- | -------------------------------------------------------- |
| `--jsp-accent` | <!-- fact:palette.accent -->`#5ca48a`<!-- /fact --> | Primary accent: buttons, highlights, active states.      |
| `--jsp-forest` | <!-- fact:palette.forest -->`#003829`<!-- /fact --> | Dark brand surface and light-mode link color.            |
| `--jsp-deep`   | <!-- fact:palette.deep -->`#00281d`<!-- /fact --> | Darkest surface: tile backgrounds and shadows.           |
| `--jsp-mint`   | <!-- fact:palette.mint -->`#a9d9c6`<!-- /fact --> | Body text on forest and the light facet of the mark.     |
| `--jsp-cream`  | <!-- fact:palette.cream -->`#efe9da`<!-- /fact --> | Light surface and text on dark.                          |
| `--jsp-ink`    | <!-- fact:palette.ink -->`#0b1713`<!-- /fact --> | Text on light and the terminal surface.                  |
| `--jsp-signal` | <!-- fact:palette.signal -->`#ff6b3d`<!-- /fact --> | Spot color for prompts, cursors and the core of the mark. |
| `--jsp-warning` | <!-- fact:palette.warning -->`#f2c14e`<!-- /fact --> | Spot color for warnings and for states still in progress. |

`BRAND_PALETTE` in `packages/console/src/theme/brand.ts` is the authority for these values, so the
console and the site share them. `tokens.ts` pairs each with its use. The site config writes them
into the page head as the `--jsp-*` custom properties. The mark's [files](#files) and the favicon
take their colors from them, and `brand.css` mixes the supporting shades (terminal chrome, progress
tracks, page backgrounds, muted text) from them with `color-mix`. The console and the code theme take the terminal shades from
`TERMINAL_SHADES` beside the palette, which mixes the same way. If this table and `brand.ts`
disagree, `brand.ts` wins and this table is out of date.

Rules:

- Surfaces are flat. No gradients, glows, blurs or translucent glass. Two flat exceptions keep
  surfaces apart: a 1px hairline edge where two surfaces are close in value (code blocks and tables in
  dark mode, soft cards on the light page), and the flat ink scrim behind the open menu.
- Blocks that touch differ in surface. The ticker is ink on the light page and `--jsp-deep` on the
  dark one, so it never merges with the accent tile above it. In dark mode a panel that holds cards is
  `--jsp-deep` and its cards are forest, so page, panel and card are three distinct levels.
- Signal orange marks small things: a prompt, a cursor, the core of the mark, a focus ring, the rule
  beside a change that breaks or removes something, and the square beside a parity group under half
  passing. A section may also use it for one solid block, such as a figure tile
  or the stub of a pass. It is never a link color and never a body text
  color.
- Warning yellow marks what needs a look but has not failed: a warning in a log, a state that is
  still starting or waiting, a deferred item. Like signal it marks small things and is never body
  text or a link color. It reads on ink, deep and forest; on the light page it is a fill only, with
  `--jsp-ink` text, since yellow text on cream misses AA. Signal stays the color of errors and
  breaking changes, so the two never stand for the same thing.
- Text on `--jsp-accent` is `--jsp-deep`, through `--jsp-on-accent`. Forest on accent misses AA for
  body text, so forest stays on accent only in display type such as the hero's highlighted word. Text
  on `--jsp-signal` is `--jsp-ink`.
- Small text on forest is `--jsp-mint`. Accent on forest is for figures and display type only.
- Keep all text, muted text included, at WCAG AA contrast or better against its surface. The site's
  `--vp-c-text-2` and `--vp-c-text-3` are ink (or cream in dark mode) mixed down only as far as AA
  allows; reach for them instead of an opacity.

## Type

| Role    | Family              | Weights  | Notes                                 |
| ------- | ------------------- | -------- | ------------------------------------- |
| Display | Bricolage Grotesque | 500, 800 | Tight tracking (`-0.04em` and below). |
| Mono    | JetBrains Mono      | 400, 700 | Commands, labels, logs and code.      |

Headlines are set heavy and tight, in sentence case, and are allowed to be very large. Small labels
are mono, uppercase and letter-spaced, and never smaller than `--jsp-label-size`: that holds
for key hints, counts, dates, version tags and code-language labels too. Identifiers, such as
package names (on the package cards, the API index and its sidebar) and parity family and group
ids, are mono, never display type, whose tight tracking hides their
dots. A display figure with dots in it, such as a version, opens its tracking to `-0.03em` for the
same reason. System fonts are the fallback when the web fonts do not load.

## Mark

The mark is a prism: a triangle split down the middle into an `--jsp-accent` face and a
`--jsp-mint` face, with a small `--jsp-signal` triangle at its core whose right half is shaded with
ink.

- Use `PrismMark` rather than redrawing it. The nav logo, the SVG files below, the site's favicon and
  touch icons, and the link preview cards come from the same geometry in `prism.ts`.
- Keep clear space of half the mark's width on every side.
- Do not rotate, outline, add shadows or recolor the faces. The mark works unchanged on cream,
  forest and ink, so it has no inverted version.
- The wordmark is `JSPrismarine`: one word, camel case, set in Bricolage Grotesque 800.

### Files

Use these files wherever the mark appears outside the site, such as a README, a package page or an
avatar.

| File                                      | What                                                                                        |
| ----------------------------------------- | ------------------------------------------------------------------------------------------- |
| [`prism.svg`](assets/prism.svg)           | The mark on a transparent background.                                                       |
| [`prism-tile.svg`](assets/prism-tile.svg) | The mark centered on a square forest tile with its clear space, for app icons and avatars. |

`pnpm --filter @jsprismarine/docs run brand:assets` writes them from `prism.ts` and the palette, and
`pnpm run lint:brand-assets` fails when the checked-in files differ. Every docs build rasterizes them
into the favicon, the touch icons and the web app manifest, which are not checked in.

## Shape and motion

- Corners are `14px` on panels (`--jsp-radius-panel`) and `10px` on controls
  (`--jsp-radius-control`). Pills are fully round.
- Primary actions carry a hard offset shadow (`4px 4px 0`, no blur). On hover the face lightens and
  stays in line with the buttons beside it; on press the shadow disappears and the face drops into
  its place, so the button reads as pushed in. The shadow is ink on light surfaces and mint
  on forest and in dark mode (`--jsp-primary-shadow`), where an ink shadow would vanish. Secondary
  and outline buttons have no shadow: an edge alone, filled on hover, so only the primary action
  looks like a key to press.
- A 2px edge marks a control (a tab, a button, a filter). A link card is a soft fill with a hairline
  and an arrow. Links inside a card are text links; only the card or its title may look clickable. A package
  card is one link to its API reference, marked by the arrow after its name; its README and npm
  links underline when pointed at or focused, and at rest on touch screens, which cannot point, and at phone width.
- A state bar, such as the current section under the header or the current page in the sidebar,
  needs 3:1 against the page (`--jsp-state`). Accent on the light page falls short, so the bar is
  forest there and accent in dark mode.
- A selected tab or filter pill is ink in light mode and accent in dark mode, so it stands apart
  from the accent figure tiles on the light page and from the ink surfaces on the dark one. A
  selectable tile, such as a parity group, is a figure tile and stays accent when selected.
- Grids are tight: `10px` gaps (`--jsp-gap`) between solid blocks.
- A page's blocks sit in one centered column, `--jsp-page-width` wide with a `--jsp-page-gutter` on
  each side, which is 16px on phones. A page may break out of it once, with a full-width band:
  a deep surface from one edge of the window to the other, square-cornered, with its content centered.
  Keep it for the one thing the page most wants tried. On the landing page that is the demo server.
- Every control shows a signal-orange focus ring when reached by keyboard, with an ink band between
  the control and the ring. Signal alone is too faint on the light page; with the band the ring reads
  on cream, forest, ink and signal surfaces alike. `brand.css` sets it once for every element.
- On phones, controls are at least `--jsp-target` tall, the WCAG touch target size.
- Text in a field is `--jsp-input-size` (16px), so Safari on iOS does not zoom in when the field
  takes focus. The page sets `touch-action: manipulation`, so two quick taps on a control do not
  zoom either; pinching still does. A placeholder fits its field at that size on a 390px screen.
- Every command a page shows can be copied, each with its own copy button.
- An action whose result the reader cannot see, such as a copy, confirms with the site's toast
  (`SiteToast`): one slip that rises from the foot of the window on the spring, ink on the light
  page and forest with a hairline on the dark one, with an accent square when the action worked and a signal square
  when it did not. It says what happened in a few words, with what was copied or what to do
  instead under it, and leaves after a few seconds unless the reader is pointing at it or has
  focused it. The layout holds the only one. Show it with `showToast` from `toast.ts`, and build no
  other popup for the job.
- Every copy goes through `copyText` in `clipboard.ts`, which writes the text and shows the toast.
  A control that confirms in place, such as a Copy label that turns to Copied or the boarding
  pass's stamp, passes `toast: false`, and a copy that fails still shows the toast with what to do
  instead. `clipboard.test.ts` in `tools/docs` fails on any other use of `navigator.clipboard`.
- The `#` beside a heading moves the address to that heading and copies its link, confirmed by
  the toast. With a mouse it shows when the heading is pointed at; on a touch screen it stays in
  view after the heading's text, in the muted color, with a target the size of a control. A
  component that draws its own section headings gives each an id and a `HeadingAnchor` last inside
  it, so its headings behave the same. A heading that is a label rather than a section, such as a
  tile's or a menu group's, says why on the line before it with `<!-- no-anchor: … -->`.
  `headingAnchors.test.ts` in `tools/docs` fails on a component heading that does neither.
- A code block's Copy button copies through `copyText` too, and confirms in place by turning to
  Copied, as VitePress draws it.
- Motion is short and mechanical. Honor `prefers-reduced-motion` by stopping tickers and cursors.
  Anything that moves on its own also stops on hover and has a Pause button, for readers who have not
  set reduced motion. With a mouse, the button shows on hover, on keyboard focus and while paused;
  touch screens always show it.
- An object the reader handles may spring (`--jsp-spring`): it overshoots a little and settles, the
  way a blind or a slip of paper does. Keep the spring for motion that answers the reader, such as a
  drag, a press or the pointer, and for one arrival when a section scrolls into view. Prefer motion
  the reader starts over motion that runs on its own: the land in `WindowBlind` passes only while the
  blind is up, so the tab that raised it is also what stops it.
- Keep playful objects flat. A pass, a window or a blind is drawn in the palette's solid colors with
  hard shadows; none of them imitates a material with texture, gloss or blur.

## Code

Code blocks sit on the terminal's ink surface in light and dark mode alike, so a command in the docs
looks like the console it runs in. `codeTheme.ts` builds the syntax theme from `tokens.ts`: comments
in the terminal's muted mint, keywords in accent, strings in mint, numbers and constants in signal,
names in cream. Every token color keeps AA against ink. The copy button shows at rest, beside the
language label, and at full strength where there is no hover. On phones, code wraps instead of
scrolling off the screen edge, under a strip that holds the label and the copy button, and a two-column table stacks each row as its name over its value.

## Doc pages

- Every doc page shares one column and one nav position, the parity tracker included. Root pages
  with no docs folder (packages, parity, releases, the brand kit) take their menu section's link
  groups as a sidebar. A section whose overview is a card page takes its sidebar from that page's
  groups, so the sidebar lists every page the overview offers, and the build fails on a page in the
  folder that the overview leaves out.
- Every page ends on the site footer, doc pages beside a sidebar included. The footer carries the
  mark, the wordmark, the server version and the license, beside one link column per audience from
  the guide overview and a Project column (`footer.mts`), so it routes the way the menu does.
- Each second-level section opens on a short solid bar over a display heading; a component's own
  headings (`vp-raw`) draw the same pair themselves, as the parity tracker's do.
  Overview pages whose sections are lists of links set those sections as cards (`sectionCards.ts`),
  on a grid that reads left to right in the page's order, at full width with no outline, since the
  cards are the outline. A card overview has no Next link at its foot: its cards are the way on.
- Release notes lead each change with its first sentence in bold. Inline code in them is mono in the
  body color, without a chip, so accent still means a link. A breaking note folds behind one label,
  "Breaking: what to update", on its signal rule, so the changes read as a list and upgraders open
  the details they need. A long note keeps its bold lead sentence in view and folds the rest behind
  "Details", in the same control in the muted color. A note's folds share one row.
- Inline code is never a green on the dark page; it is cream on its forest chip, so green still means
  a link.
- The parity tracker's rows and group tiles mark anything under
  half passing with a signal square. Its status chips differ by shape as well as color, and only
  defects and failures are filled signal. Group tiles count the behavior checks when a group has
  them and its data-table rows otherwise, and say which with a unit word, so each tile agrees with
  the behavior score the home page shows. A case row sets its score, counts and bar on one line
  beside the family name, so the two share a baseline. On phones the group tiles become one-line rows, so the cases
  follow within a screen.
- The package directory, the API reference index and its sidebar group packages by the areas in
  `packageAreas.ts`; the docs build fails when a published package has no area. The directory is
  where packages are described; the API index lists their names only, as a grid of links whose names
  never wrap or clip (cells at least 200 px wide, two to a row on phones), so the two pages do different jobs. When every package shares one npm scope, the directory names it once above
  the cards instead of on each.
- Menu and search previews end on a whole sentence where one fits.
- The header's controls (Search, and on phones the Menu button) are controls, not primary actions:
  an edge and no offset shadow. While the phone menu is open, its own search field replaces the header's
  search button, which keeps its space so Close stays where Menu was.

## Link preview cards

Every page has its own image for link previews, which the docs build renders from the palette, the
mark and the two typefaces. A card is set at twice the site's sizes from `brand.css`, since a preview
shows it at about half. Labels are set at two and a half times, since X and chat apps show a card
about 400 pixels wide.

- The landing page and every page one level below it, which are the root pages (the parity tracker,
  the releases) and the section overviews, take the hero: the landing hero's forest slab, with a mono
  label and the title in display type at the top and the mark beside them. The label names the menu
  group that links the page, such as Status for the parity tracker. A figure the repository records,
  such as the parity score, the latest version, JSPrismarine's memory on the benchmark page (counted, so it moves only when the code does) or a section's page count, is set large in accent in
  the lower left, with a mint label under it. A page with no figure sets its title and description
  there instead. The wordmark is in the lower right, clear of the domain label X lays over the lower
  left. The landing page's card repeats its headline.
- Every other page takes the bento: the title on a forest tile with its description at the foot,
  beside a tile in the color of the menu the page belongs to (`menuTones` in `og/cardContent.ts`).
  The error reference is signal. The tile names the section and shows a figure the repository
  records, such as a decision's number and status, the date a research note or plan gives, a
  package's error or class count, or an API symbol's kind.
- A page with no figure shows the mark in its tile, with clear space of half its width on every side.
  The mark keeps its faces only on cream, forest and ink, so on an accent, mint or signal tile it sits
  on a cream plate, and on ink it stands alone.
- A title takes the largest size that fits its box and breaks at spaces. A class name too long for a
  line breaks between the words in its name, and an identifier stays on one line when that costs it
  less than a third of its size. A word that fits no line breaks between letters with a hyphen. Text
  that fits at no size ends in an ellipsis on its last line. Titles that are identifiers, such as class
  and package names, are mono. A figure that does not fit fails the build, since a figure cut short
  would misstate it.
- The fonts have no emoji, no CJK and few symbols. The build leaves out a character none of them has,
  rather than draw an empty box, and warns with the page's path.

A page picks its card with `image` in its front matter:

| `image`                                             | Preview                                                         |
| --------------------------------------------------- | --------------------------------------------------------------- |
| absent                                              | A card in the page's style.                                     |
| a site path such as `/card.png`, or an `https:` URL | That image, as it is.                                           |
| `false`                                             | The landing page's card.                                        |
| `{ style, title, description }`                     | A card in that style, with its own words. Each key is optional. |

The styles are <!-- fact:og.cardStyles -->`hero` or `bento`<!-- /fact -->. The build fails on any
other value, on a site path the built site does not have, and on `image` set on the landing page,
whose card stands in for `image: false`.

## The landing page

- The hero says what JSPrismarine is in plain words beside the headline, shows facts the repository
  records (builds, protocol versions, default port, license), and offers one link per audience into
  the tabs below it (`#start-play`, `#start-host` and so on); phones get one line to the tabs.
- The demo server sits straight under the hero, before the tabs, as the page's one full-width band.
  It is a seat on the way there. On the left, a cabin window whose blind carries the pitch; raising
  the blind shows the land and starts it passing. On the right, a boarding pass that prints when the
  band scrolls into view: the address, the port, the Minecraft releases that can join, a "Join in
  Minecraft" link and a Copy button. Its tear-off stub is the host's coupon and thanks, so the credit
  is part of the object and not a footnote. On a phone the two stack: the whole window, its blind
  and the Raise tab in view, and under it the slot the pass prints from. Nothing of the pass covers
  the window.
- Each audience tab is a card that names the audience with its tagline, so all four read before any
  click; one panel shows at a time, headed by what that audience gets.
- The solid accent and signal figure tiles stay: they carry the page's character. Each shows a figure
  the hero does not.
- The grid ends on the releases as a line to ride (`ReleaseLine`): the newest feature releases as
  stops, oldest first, each ring sized by how much the release changed, with a diamond on any that
  break something and a dashed stop for the changes waiting for the next one. Pointing at a stop
  sends the rider there and shows that release under the line.
- The page ends on a call to action with a command to copy, plus a line for players and contributors,
  not on decoration. The footer under it routes by audience.

## The menu

The site has one menu, in `tools/docs/site/.vitepress/theme/site-menu/`, drawn from `megaMenus` in
`menus.mts`. It follows these rules at every width:

- **It reads as a menu.** Sections are labeled buttons with a chevron, Search is its own labeled
  button, and phones get a button that says Menu.
- **It grows out of the header.** The header's bottom edge is the panel's top edge. The open section's
  button becomes an ink tab that runs into the panel, and search opens in the header itself.
- **Ink means open.** The tab, the panel, the search field and, on phones, the header turn ink while
  the menu is open, and the panel ends on an accent rule. The dark header is nearly ink already, so in
  dark mode the open menu takes the deep surface instead.
- **You leave where you entered.** Close sits exactly where Menu was, and Esc returns focus to the
  button or field that opened the menu.
- **It shows no key hints.** The menu keeps the keyboard behavior of a disclosure menu, but only
  search, where the keys earn their place, shows a hint row. Shortcut labels follow the platform: ⌘
  on Apple, Ctrl elsewhere, and `/` works on layouts that need Shift for it.
- **It knows where you are.** The current section carries the accent bar, the current page is a
  raised row with a 1px accent edge that follows its corners (the selected search result looks the
  same), and a breadcrumb above the page names both. No stripe runs down one side of a rounded row. A section's index page counts as current
  in the first menu that lists pages in its folder, even when no menu links the index itself. When
  the menus link only to sections of the page being read, the first of those links marks it. A page
  two menus list belongs to the first, unless the other claims its pages: Addons claims the
  marketplace, every addon page and the addon guides, and its breadcrumb links to the marketplace.
- The Guides menu takes its groups and links from the guide overview (`overviewGroups.mts`), as the
  sidebar does, so the menu, the sidebar and the page always name the same audiences.

## Voice

- State what the thing does. "One binary to host it." beats "A powerful solution for hosting."
- Prefer real commands, file names and numbers to adjectives. Never show a number the repository
  cannot back.
- Address the reader directly and keep sentences short.
- American English, sentence case headings, no exclamation marks, no emoji.

## Components

The docs theme registers these Vue components globally, so any site page can use them without an
import. Pages staged from `docs/` render as plain Markdown, so use the components from site-owned
pages such as `tools/docs/site/index.md` and `tools/docs/site/brand-kit.md`.

The table below is generated from `tools/docs/site/.vitepress/theme/brandCatalog.ts`. To add a
component, give it a line there and register it in `theme/index.ts`. Master's Regenerate workflow
writes the table.

<!-- fact:brand.components -->
| Component          | Purpose                                                                                                                                                                                               |
| ------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PrismMark`        | The mark as inline SVG, at any size.                                                                                                                                                                  |
| `BrandButton`      | Primary, outline (on dark) and secondary (on the page) buttons.                                                                                                                                       |
| `TerminalWindow`   | A server console frame. Each `t-line` span in the slot is a line.                                                                                                                                     |
| `AudienceTabs`     | Keyboard-navigable tab cards with a pitch, a snippet and links each. `anchor` gives each panel a linkable id.                                                                                         |
| `BentoGrid`        | A grid of solid color tiles, six columns wide.                                                                                                                                                        |
| `BentoTile`        | One solid color tile, for a short claim or a figure.                                                                                                                                                  |
| `ParityBars`       | The gameplay systems count and the behavior bars, counted as the tracker counts.                                                                                                                      |
| `HistoryLineChart` | A line chart for time series: one or more lines on a shared time axis, with rules, hover and focus tooltips, and a log or linear scale.                                                               |
| `CopyButton`       | Copies a command to the clipboard.                                                                                                                                                                    |
| `HeadingAnchor`    | The `#` last inside a heading a component draws, so it copies the heading's link as a Markdown heading's does.                                                                                        |
| `SiteToast`        | The one popup: a slip at the foot of the window that confirms an action the reader cannot see, such as a copy. The layout holds it; show it with `showToast` or `copyText`, never by placing another. |
| `DemoServer`       | The demo server's full-width band: a `WindowBlind` with the pitch and a `BoardingPass` to join with.                                                                                                  |
| `WindowBlind`      | A cabin window with a blind to pull. The blind carries a heading; the land passes while it is up.                                                                                                     |
| `BoardingPass`     | An upright pass that prints from a slot, leans toward the pointer, and has a stub that tears off.                                                                                                     |
| `PassingLand`      | Land made of the mark's triangle, in two ranges, for a window or a backdrop.                                                                                                                          |
| `RouteLine`        | Stops on a transit line with a rider, for steps in order: a guide, a release history, a roadmap. With `selectable`, the rider goes to the stop the reader points at.                                  |
| `ReleaseLine`      | The release history on a `RouteLine`, with the selected release's first changes under it.                                                                                                             |
| `LatestRelease`    | The newest release's version, date and first changes.                                                                                                                                                 |
| `ReleaseNotes`     | Release notes from the changelog, with long groups collapsed.                                                                                                                                         |
| `PackageDirectory` | A filterable grid of the published packages.                                                                                                                                                          |
| `AddonMarket`      | The addon marketplace: a console line that filters the cards as you type, publisher and tag filters, and a card per addon.                                                                            |
| `AddonPage`        | One addon's page: its install command with Copy, deprecation and review notices, screenshots, README and versions.                                                                                    |
| `Ticker`           | A looping banner of short phrases, with a Pause button.                                                                                                                                               |
<!-- /fact -->

On doc pages, a hex color written as code, such as `#5ca48a`, renders with a chip of that color in
front of it, in inline code and in highlighted code blocks alike. `.vitepress/colorSwatches.ts`
adds the chip; a three- or four-digit value needs a letter, so issue numbers like `#123` stay plain.

## Content comes from the repository

The landing page states no fact that the repository already records. `project.data.mts` reads these
at build time:

- the server version;
- the published packages;
- the Node and pnpm requirements;
- the supported protocols and Minecraft releases;
- the default port and online mode;
- the release notes, from the server package's changelog.

The build fails when a command, package or source pattern the page relies on disappears. The terminal
preview uses the server's real startup log lines. `ParityBars` reads the tracker snapshot and shows
the gameplay behavior score that the parity tracker page leads with, not the data-table pass rate.
To add a claim to the page, add it to the loader rather than typing the value into a component.

Markdown pages follow the same rule through docs facts. A value the code owns is wrapped in a
marker, such as `<!-- fact:protocol.newest -->2225<!-- /fact -->`, which GitHub hides. The docs build
fills in the current value from `tools/docs/facts.mts`, so the site stays right when the code
changes, and master's Regenerate workflow writes the values into the Markdown.

## Structured data

Every page carries schema.org structured data, a JSON-LD script that search engines read to learn
what the page is. `tools/docs/structuredData.mts` builds it from what the site already knows: the
page's title, description, URL, "Updated" date and `og:image`, the sidebar, and the project facts
above. A new page gets it without any work.

Each page's graph holds the site's `WebSite` and `Organization`, and one main node for the page
itself, whose `@id` is the page's URL. The main node's type follows from where the page comes from;
the comment at the top of `structuredData.mts` lists the cases. A page from `docs/` is a
`TechArticle`, for example, and the landing page describes the server as a `SoftwareApplication`.
A page below a section's root also gets a `BreadcrumbList` that follows the sidebar. The benchmark
page also gets a `Dataset` node for its figures, which names every measure with its unit and points
dataset search at `/benchmarks.csv` and `/benchmarks.json`. The build writes that node from the
results files (`benchmarkDataset` in `tools/docs/benchmarkFiles.mts`), since its dates change with
every run.

Most pages need nothing more. When a page needs to say more, or something else, it sets `jsonLd` in
its frontmatter:

- `jsonLd: false` leaves the page without structured data.
- `main` amends the main node.
- `graph` adds nodes. A node whose `@id` matches a generated node amends that node instead.
- `override` replaces the whole graph with the page's own nodes. It cannot be combined with `main`
  or `graph`.

An amendment merges into the generated node one key at a time. A key set to `null` removes the
property. A nested object with neither `@id` nor `@type` merges into the generated object under the
same key, so `isPartOf: { name: Docs }` keeps the link to the site. Any other value replaces what was
there, including a list and an object with its own `@type`. Setting `@type` changes the node's type
and keeps its other properties. `main` cannot set `@id`, so other nodes' references to the page stay
valid.

An `@id` in the frontmatter can be relative. `#faq` names a node on this page, and a value starting
with `/` resolves against the site root, so `/#organization` is the site's `Organization`. The
`WebSite` is `/#website`.

A guide that answers a common question could amend its article and add a FAQ:

```yaml
---
title: Joining a server
jsonLd:
    main:
        about: { '@type': VideoGame, name: Minecraft }
        keywords: [Bedrock, server address, port]
    graph:
        - '@type': FAQPage
          '@id': '#faq'
          mainEntity:
              - '@type': Question
                name: Do players need an Xbox account?
                acceptedAnswer: { '@type': Answer, text: Only when the server has online mode on. }
---
```

An override suits a page that is not an article at all, such as a dataset:

```yaml
---
jsonLd:
    override:
        - '@type': Dataset
          '@id': '#snapshot'
          name: Parity snapshot
          description: Behavior checks against the vanilla server, by family.
---
```

Nothing generated survives an override, so a reference such as `/#organization` would point at no
node on the page. List every node the page refers to.

The build fails, naming the page, when `jsonLd` has an unknown key or a value that is not plain
JSON. To see what a page emits, build the site and read the `application/ld+json` script in its
HTML. Once the page is published, Google's Rich Results Test and the Schema Markup Validator check
it.

## Changing the brand

Change a color in `packages/console/src/theme/brand.ts`, a color's use in `tokens.ts`, a shape in
`prism.ts`, and a derived value in `brand.css`, never a hex value in a component. After a color or
shape change, run `pnpm --filter @jsprismarine/docs run brand:assets` to rewrite the
[mark's files](#files). The terminal shades (`--jsp-term-text`, `--jsp-term-bar` and
`--jsp-term-muted`) are mixed twice: by `color-mix` in `brand.css` for the page, and by `TERMINAL_SHADES` in `brand.ts` for the console and the code
theme. Change both mixes together, or the page and the terminal drift apart. Update this guide in the same commit when a token, font or rule changes.
