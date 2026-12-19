# Web platform cheat sheet

Generated 2026-12-16 from web-features latest (Baseline data: Chrome, Edge, Firefox, Safari).
Lists features that became Baseline since 2019-01-01. "Widely available" = in all engines for 30+ months; "newly available" = in all engines, some users may still be on older versions, so add a fallback when the feature is essential.

## Use by default (curated)

Project: Trip Assistant (Vue 3 + Tailwind v4 PWA). Browser policy: Baseline (current Chrome, Safari incl. iOS, Firefox). W = widely available, N = newly available (fallback needed when essential), X = not Baseline (enhancement only).

**Layout & CSS architecture**
- **Cascade layers** (W) — `@layer reset, base, tokens, components, utilities;` declared once in index.css; Tailwind v4 already emits layers, keep ours compatible. source: MDN
- **Nesting** (W) — nest states/media inside component rules (`&:hover`, `@media`) in scoped `<style>`. source: modern-web-guidance animate-to-from-top-layer
- **Container queries (size)** (W) — `container-type: inline-size` on card lists; cards switch layout with `@container (width >= 30rem)`. source: modern-web-guidance size-aware-styling
- **:has()** (W) — parent styling (card with photo, field with error); also maps `<meta name=color-scheme>` override to CSS. source: modern-web-guidance dark-mode-toggle
- **Subgrid** (W) — align entry cards (title/meta/photo rows) on the timeline. source: MDN
- **aspect-ratio** (W) — photo thumbnails and map containers reserve space (no CLS). source: MDN
- **Dynamic viewport units** (W) — `100dvh` for map screen and sheets on mobile. source: MDN
- **Safe area insets** (W) — `padding-bottom: calc(var(--space-2) + env(safe-area-inset-bottom))` on bottom bar and sheets; needs `viewport-fit=cover`. source: MDN
- **Media query range syntax** (W) — `@media (width >= 64rem)` for sidebar vs bottom bar. source: MDN

**Color & theme**
- **light-dark()** + `color-scheme` (W) — `<meta name="color-scheme" content="light dark">` + `:root{color-scheme:light dark}`; tokens `--color-x: light-dark(var(--x-light), var(--x-dark))`. Override toggle lives in Settings (3 states: System/Light/Dark), stored in localStorage, applied by tiny inline script right after the meta, mapped back via `:root:has(> head > meta[content=dark])`. Never default `color-scheme` to one value. source: modern-web-guidance dark-mode, dark-mode-toggle
- **oklch() / color-mix()** (W) — derived tints (hover, borders, paper shades): `color-mix(in oklch, var(--forest-600) 12%, transparent)`. source: MDN
- **accent-color** — checkboxes/radios/range in forest-600; test Safari contrast in both schemes. source: modern-web-guidance dark-mode
- **Masks** (W) — subtle paper texture via `mask-image`/background on large surfaces only; content must stay readable without it. source: modern-web-guidance visually-texture-content

**Typography**
- **font-display: swap** + **font-size-adjust: from-font** (N) — self-hosted Fraunces/Source Sans 3; stable fallback, no CLS. Without support: plain swap (acceptable). source: modern-web-guidance visually-stable-font-fallbacks
- **text-wrap: balance** (W) — headings and card titles. `text-wrap: pretty` is X (no Firefox) — enhancement only. source: MDN

**Overlays & components**
- **<dialog>** (W) — modals via `showModal()` (or `command="show-modal"`), `aria-labelledby` → heading, `autofocus` on primary/safe action, no role/aria-modal/focus-trap. Scroll lock: `dialog:modal{overscroll-behavior:contain}` + `dialog::backdrop{overflow:hidden;overscroll-behavior:contain}` — never `overflow:hidden` on body. source: modern-web-guidance dialog, prevent-page-scroll-under-modal-dialog
- **<dialog closedby="any">** (X, missing Safari) — light dismiss with pointer-position fallback script when `!("closedBy" in HTMLDialogElement.prototype)`; always a visible Close button. source: modern-web-guidance light-dismiss-a-dialog
- **Bottom sheets / drawers** — `<dialog>` with a scroll-snap scroller (open/closed snap stops) so swipe-to-close is native; backdrop opacity via scroll-driven animation (N) with plain fade fallback; IntersectionObserver closes when fully out. Close button always present. source: modern-web-guidance navigation-drawer
- **Popover** (N) — menus, toasts, tag pickers: `popover` + `popovertarget`; style with `:popover-open`. source: modern-web-guidance dialog (Rule 3)
- **Invoker commands** (N) — `command`/`commandfor` for open/close; Vue handlers as fallback (we already have JS). source: modern-web-guidance dialog
- **@starting-style + transition-behavior: allow-discrete + overlay** (N) — entry/exit for dialogs/popovers; transforms only in `prefers-reduced-motion: no-preference`, short fade otherwise; `transition-behavior` as separate declaration. source: modern-web-guidance animate-to-from-top-layer
- **Scroll snap** (W) — photo gallery (swipe) + prev/next buttons. source: modern-web-guidance carousel
- **inert** (W) — non-active panels/offscreen sheet content. source: MDN

**Forms**
- **:user-invalid / :user-valid** (W) — error styling only after interaction; visible error text with icon + text, linked through `aria-describedby` only while invalid; hints above inputs. source: modern-web-guidance validate-input-after-interaction, accessible-error-announcement
- **field-sizing: content** (N) — auto-growing note textarea; fallback: fixed rows + resize. source: MDN
- **inputmode / enterkeyhint / autocomplete** (W) — correct keyboards on mobile (email, current-password, new-password). source: MDN

**Motion**
- **linear() easing** (W) — spring tokens generated with `scripts/spring-easing.mjs`, applied to transform only (never bounce opacity); always with explicit duration; reduced motion → none/short. source: modern-web-guidance physics-based-easing
- **View transitions (same-document)** (N) — route changes via `document.startViewTransition` in router hook, guarded by feature check; shared names only for trip cover/title; move focus to new `<h1 tabindex=-1>` after `finished`; disable under reduced motion. source: modern-web-guidance same-document-transitions

**Platform APIs**
- **Geolocation** — `getCurrentPosition` with `enableHighAccuracy`, show accuracy; ask permission only on user action. source: MDN
- **IndexedDB** (via a thin wrapper, decided in Phase 4) — offline-first store + sync queue. source: MDN
- **Service worker / Web App Manifest** — via vite-plugin-pwa; install prompt via standard manifest only (MWG `install-web-app` guide is gated as volatile; not used). source: MDN
- **Screen wake lock** (N) — optional "keep screen on" while adding entries/navigating map; feature-detected. source: MDN
- **Fetch priority / loading=lazy** (W) — LCP trip cover `fetchpriority="high"`, everything else lazy. source: MDN
- **Permissions API** (W) — `navigator.permissions.query` for geolocation, camera and persistent storage on Diagnostics (14.2); a name a browser does not know reads as "unsupported". source: MDN
- **Storage API** (W) — `navigator.storage.estimate()` for used/quota and `persist()` on request only (Diagnostics), never at start. source: MDN
- **ResizeObserver** (W) — charts draw at their real width (`useElementWidth`). source: MDN
- **Web Locks + BroadcastChannel** (W) — one session refresh across tabs, sign-out told to every tab (`api/client`). source: MDN
- **Web Share** (X, no Firefox desktop) — "Share trip link" enhancement; fallback: Async Clipboard copy. source: MDN

## HTML (37)

### Custom elements

- **Scoped custom element registries** `scoped-custom-element-registries`: The CustomElementRegistry() constructor creates a new custom element registry that's separate from the global window.customElements registry. Creating more than one registry is useful for multiple custom elements that have the same tag name to coexist. _newly available (2026-10)_

### Forms

- **<input type="file" webkitdirectory>** `input-file-webkitdirectory`: The <input type="file" webkitdirectory> HTML element shows a file picker from which users can choose a folder to upload with the form. _newly available (2025-08)_
- **Date and time <input> types** `input-date-time`: The <input type="date"> and <input type="time"> HTML elements show date and time pickers. _widely available (since 2024-04)_

### HTML

- **blocking="render"** `blocking-render`: The blocking="render" attribute for <link>, <script>, and <style> elements blocks rendering until the external script or stylesheet has been loaded. For <link rel="expect">, rendering is blocked until a specific element is in the DOM. _newly available (2026-12)_
- **Declarative shadow DOM** `declarative-shadow-dom`: The shadowrootmode attribute on <template> creates a shadow root without the use of JavaScript. It is a declarative alternative to the attachShadow() method. _widely available (since 2026-08)_
- **inert** `inert`: The inert HTML attribute marks an element and its descendants as non-interactive. Inert elements don't get focus or fire click events. _widely available (since 2025-10)_

### HTML elements

- **Mutually exclusive <details> elements** `details-name`: Multiple <details> elements which use the same name attribute are mutually exclusive. When one member of the group is opened, all other members are closed. _newly available (2024-09)_
- **<search>** `search`: The <search> HTML element is a container that represents the parts of the web page with search functionality. _widely available (since 2026-04)_
- **<dialog>** `dialog`: The <dialog> HTML element represents a modal or non-modal dialog box, such as a confirmation prompt or a subwindow used to enter data. _widely available (since 2024-09)_
- **<bdi>** `bdi`: The <bdi> element isolates text that may have a different text direction from its surrounding text. This prevents the browser's bidirectional text algorithm from affecting or being affected by the direction of the surrounding text. _widely available (since 2022-07)_
- **<details>** `details`: The <details> element is a disclosure widget which can be expanded to reveal additional content. When closed, only the nested <summary> element is visible. _widely available (since 2022-07)_
- **<embed>** `embed`: The <embed> element represents an external resource such as a PDF or SVG document. It was historically used for plugins such as Shockwave Flash. _widely available (since 2022-07)_

### Misc

- **Multiple import maps** `import-maps-multiple`: Multiple <script type="importmap"> HTML elements merge to produce the overall import map. _newly available (2026-12)_
- **<link rel="expect">** `link-rel-expect`: The rel="expect" attribute for the <link> HTML element is a hint to the browser to block rendering until the element that the href value references is connected to the document and fully parsed. _newly available (2026-12)_
- **autocorrect** `autocorrect`: The autocorrect global HTML attribute controls whether to automatically correct spelling or punctuation errors for user input. _newly available (2026-09)_
- **Invoker commands** `invoker-commands`: The command and commandfor attributes for the <button> HTML element dispatch an action to an element when the button is invoked (by click or keystroke), as a declarative alternative to addEventListener() calls or onclick attribute handlers. _newly available (2025-12)_
- **Screen wake lock** `screen-wake-lock`: The navigator.wakeLock.request("screen") API prevents the device's screen from dimming or being turned off. _newly available (2025-03)_
- **contenteditable="plaintext-only"** `contenteditable-plaintextonly`: The contenteditable="plaintext-only" global HTML attribute allows the user to edit the content of an element, but prevents rich-text formatting. _newly available (2025-03)_
- **Lazy-loading images and iframes** `loading-lazy`: The loading="lazy" attribute for <img> and <iframe> elements blocks loading the external resource until the user scrolls to that element's part of the page. _widely available (since 2026-06)_
- **Preloading responsive images** `preloading-responsive-images`: The imagesrcset and imagesizes attributes with the rel="preload" attribute for the <link> HTML element starts fetching responsive images before they're found in the body of the document. _widely available (since 2026-06)_
- **<link rel="modulepreload">** `modulepreload`: The rel="modulepreload" attribute for the <link> HTML element indicates that a module script should be fetched, parsed, and compiled preemptively, and stored for later execution. _widely available (since 2026-03)_
- **dirname** `dirname`: The dirname attribute of <textarea> and <input> HTML elements includes the field's writing direction as form data on submission. _widely available (since 2026-02)_
- **Import maps** `import-maps`: A <script type="importmap"> HTML element provides an import map as a JSON string. An import map controls how the browser should resolve module specifiers when importing JavaScript modules. _widely available (since 2025-09)_
- **translate** `translate`: The translate HTML attribute marks whether an element's text should be translated. _widely available (since 2025-09)_
- **inputmode** `inputmode`: The inputmode global HTML attribute gives a hint about what type of data is to be entered into an <input> element, such as text, numeric, or email, so the browser may help the user enter data using an adapted input mechanism, such as an on-screen virtual keyboard. _widely available (since 2024-06)_
- **enterkeyhint** `enterkeyhint`: The enterkeyhint global HTML attribute sets the label for a virtual keyboard's Enter key. For example, enterkeyhint="search" may label the key with a magnifying glass icon. _widely available (since 2024-05)_
- **Referrer policy** `referrer-policy`: The Referrer-Policy HTTP response header and referrerpolicy HTML attributes control whether requests have the Referer header and what information the header contains. _widely available (since 2024-03)_
- **srcdoc** `iframe-srcdoc`: The srcdoc attribute for the <iframe> HTML element sets a string of HTML to embed in the document. The value of srcdoc overrides loading a document from the src attribute. _widely available (since 2022-07)_
- **download** `download`: The download attribute for <a> elements loads the target URL as a file to be saved, instead of navigating to it. An optional attribute value sets a default file name. _widely available (since 2022-03)_
- **Encrypted media extensions** `encrypted-media-extensions`: The mediaKeys property of HTMLMediaElement and the navigator.requestMediaKeySystemAccess() method control the playback of content subject to digital rights management. Also known as EME. _widely available (since 2021-09)_

### Resource hints

- **<link rel="dns-prefetch">** `link-rel-dns-prefetch`: The rel="dns-prefetch" attribute for the <link> HTML element is a hint to the browser that the page or user is likely to request resources from another domain, so the browser should preemptively resolve DNS for the href value's domain. _newly available (2025-09)_
- **Fetch priority** `fetch-priority`: The fetch() priority option and the fetchpriority HTML attribute give hints to the browser about which requests to do before other requests of the same type. _newly available (2024-10)_
- **<link rel="preload">** `link-rel-preload`: The rel="preload" attribute for the <link> HTML element requests resources, such as images or style sheets, that the page needs soon, so the browser may prioritize them for loading before rendering begins. _widely available (since 2023-07)_
- **<link rel="preconnect">** `link-rel-preconnect`: The rel="preconnect" attribute for the <link> HTML element is a hint to the browser that the page or user is likely to request resources from another origin, so the browser should preemptively start a connection to the href value's origin. _widely available (since 2022-07)_

### Storage

- **Storage access** `storage-access`: The document.requestStorageAccess() method allows content in iframes to request storing and reading cookies and other site data, while the document.hasStorageAccess() method checks if such access is granted. _widely available (since 2026-06)_

### Text fragments

- **Scroll to text fragment** `scroll-to-text-fragment`: Text fragments are URL fragments on the form #:~:text=snippet and link to a snippet of text within a page. The browser may scroll, highlight, or otherwise bring that text to the reader's attention. _newly available (2024-10)_

### WebAuthn

- **Web authentication** `webauthn`: The web authentication API allows you to create public key-based credentials and use them for authentication, such as when signing in. Also known as WebAuthn. _widely available (since 2024-03)_

## CSS (210)

### Anchor positioning

- **Anchor positioning** `anchor-positioning`: Anchor positioning places an element based on the position of another element. For example, you can place a tooltip next to the content it references. _newly available (2026-12)_

### Animation

- **animation-composition** `animation-composition`: The animation-composition CSS property chooses how to combine animations that affect the same property. _widely available (since 2026-01)_
- **steps() easing** `steps-easing`: The steps() CSS easing function divides an animation or transition into equidistant intervals, jumping from value to value. The step-start and step-end keyword values are presets with a single interval. _widely available (since 2023-03)_

### Background

- **background-clip: border-area** `background-clip-border-area`: The background-clip: border-area CSS declaration draws the background underneath only the border of an element. _newly available (2026-12)_

### Blend mode

- **background-blend-mode** `background-blend-mode`: The background-blend-mode CSS property blends an element's background image and background color using blend modes like multiply, difference, or color. _widely available (since 2022-07)_
- **isolation** `isolation`: The isolation CSS property creates a new stacking context, which impacts z-index ordering and blend modes. _widely available (since 2022-07)_
- **mix-blend-mode** `mix-blend-mode`: The mix-blend-mode CSS property blends an element's content with its background or parent elements using blend modes like multiply, difference, or color. _widely available (since 2022-07)_

### CSS

- **progress()** `progress-function`: The progress() CSS function returns a ratio for the relative position of one value between two other values, clamped between 0 and 1. You can use it to interpolate a value for other calculations. _newly available (2026-09)_
- **sibling-count() and sibling-index()** `sibling-count`: The sibling-count() and sibling-index() CSS functions return integers that are useful to style elements based on their positions among siblings or on the number of siblings, for example as part of a calc() expression. _newly available (2026-08)_
- **field-sizing** `field-sizing`: The field-sizing CSS property allows form controls such as <textarea> to be sized based on their content. _newly available (2026-06)_
- **@scope** `scope`: The @scope CSS at-rule sets the scope for a group of rules. _newly available (2026-03)_
- **content-visibility** `content-visibility`: The content-visibility CSS property delays rendering an element, including layout and painting, until it is needed. _newly available (2025-09)_
- **abs() and sign()** `abs-sign`: The abs() and sign() CSS functions compute the absolute value or the sign of the input. _newly available (2025-06)_
- **backdrop-filter** `backdrop-filter`: The backdrop-filter CSS property applies graphical effects such as blurring or color shifting to the area behind an element. _newly available (2024-09)_
- **Relative colors** `relative-color`: The from keyword for color functions (color(), hsl(), oklch(), etc.) creates a new color based on a given color by modifying the values of the input color. Also known as relative color syntax (RCS). _newly available (2024-09)_
- **@starting-style** `starting-style`: The @starting-style CSS at-rule sets the starting values for properties that are transitioning when the target element's style is first updated. _newly available (2024-08)_
- **Alt text for generated content** `alt-text-generated-content`: The / notation in content CSS property values adds alternative text to generated content. For example, the content: url('upvote-icon.svg') / 'Upvote' declaration adds accessible 'Upvote' text to the SVG icon. Also known as alternate text. _newly available (2024-07)_
- **round(), mod(), and rem()** `round-mod-rem`: The round(), mod(), and rem() CSS functions compute rounded values and the remainder after division. _widely available (since 2026-11)_
- **light-dark()** `light-dark`: The light-dark() CSS function accepts two colors and uses one depending on the current color scheme. _widely available (since 2026-11)_
- **Vertical form controls** `vertical-form-controls`: The writing-mode CSS property orients form elements (such as radio buttons, progress bars, or select menus) vertically when the writing mode is vertical-lr or vertical-rl. The direction CSS property sets whether inputs flow from top to bottom or bottom to top. _newly available (2024-04)_
- **paint-order** `paint-order`: The paint-order CSS property sets the z-order of strokes, fills, and (in SVG content) markers. For example, paint-order: markers stroke fill; draws the markers, then stroke on top of markers, then fill on top of both markers and stroke. _widely available (since 2026-09)_
- **linear() easing** `linear-easing`: The linear() easing function for animations and transitions interpolates linearly between the control points, and can be used to approximate complex easing functions, such as a bounce effect. _widely available (since 2026-06)_
- **Nesting** `nesting`: CSS nesting allows for shorter selectors, easier reading, and more modularity by nesting rules inside others. _widely available (since 2026-06)_
- **Exponential functions (CSS)** `exp-functions`: The pow(), sqrt(), hypot(), log(), and exp() CSS functions compute various exponential functions. _widely available (since 2026-06)_
- **Hyphenation** `hyphens`: The hyphens CSS property controls when long words are broken by line wrapping. Although called hyphens, the property applies to word-splitting behavior across languages, such as customary spelling changes or the use of other characters. Support for non-English languages varies significantly. _widely available (since 2026-03)_
- **image-set()** `image-set`: The image-set() CSS function provides a set of images at different resolutions or pixel densities, which the browser can pick from, depending on the device capabilities. _widely available (since 2026-03)_
- **Two-value display property** `two-value-display`: The display CSS property accepts multiple keyword values, such as inline flex or block flow, to explicitly set an element's inner and outer layout mode. Also known as 2-value, multi-keyword, or multiple value syntax. _widely available (since 2026-01)_
- **calc() keywords** `calc-constants`: The e, pi, infinity, and NaN keywords represent well-defined constants accepted in CSS math functions such as calc(). _widely available (since 2025-12)_
- **color-mix()** `color-mix`: The color-mix() function mixes two colors in a given color space and by a given amount. Commonly, lighter or darker variations of a color are created by mixing with white or black. _widely available (since 2025-11)_
- **Trigonometric functions (CSS)** `trig-functions`: The sin(), cos(), tan(), asin(), acos(), atan(), and atan2() CSS functions compute various trigonometric functions. _widely available (since 2025-09)_
- **Forced colors** `forced-colors`: The forced-colors CSS @media rule detects when a user has chosen to use a forced colors mode, also known as high-contrast mode, and the forced-color-adjust CSS property sets whether forced colors apply to an element. _widely available (since 2025-03)_
- **Motion path** `motion-path`: The offset CSS property animates an element along a defined motion path. _widely available (since 2025-03)_
- **overflow: clip** `overflow-clip`: The overflow: clip CSS declaration clips an element's overflowing content to the box that's defined by the overflow-clip-margin property. Unlike overflow: hidden, it allows you to hide overflow on one axis while keeping overflow on the other axis visible. _widely available (since 2025-03)_
- **appearance** `appearance`: The appearance CSS property controls the appearance of form controls. Using appearance: none disables any default native appearance and allows the elements to be styled with CSS. _widely available (since 2024-09)_
- **Cascade layers** `cascade-layers`: The @layer CSS at-rule avoids specificity conflicts by providing priority levels for different groups of CSS rules, such as low-priority styles like resets, and high-priority styles like UI components. _widely available (since 2024-09)_
- **color-scheme** `color-scheme`: The color-scheme CSS property sets which color schemes (light or dark) an element uses and may prevent automatic dark mode adjustments by the browser. _widely available (since 2024-08)_
- **aspect-ratio** `aspect-ratio`: The aspect-ratio CSS property controls the width-to-height ratio of elements. For <img> and <video> elements, the width and height attributes used together with height: auto control the aspect ratio while the image/video is loading. _widely available (since 2024-03)_
- **Logical properties** `logical-properties`: CSS logical properties control borders, size, margin, and padding with directions and dimensions relative to the writing mode. For example, in a left to right, top to bottom writing mode, block-end refers to the bottom. Also known as flow relative. _widely available (since 2024-03)_
- **Quotes** `quotes`: The quotes CSS property sets the quotation marks inserted via the content CSS property or <q> element. _widely available (since 2023-10)_
- **min(), max(), and clamp()** `min-max-clamp`: The min() and max() CSS functions return the minimum or maximum of the arguments, while clamp() clamps a value to a given range. _widely available (since 2023-01)_
- **overflow** `overflow-shorthand`: The overflow CSS property sets the behavior for when content doesn't fit in an element. _widely available (since 2022-09)_
- **caret-color** `caret-color`: The caret-color CSS property sets the color of the text insertion pointer in a text input. _widely available (since 2022-07)_
- **display: flow-root** `display-flow-root`: The display: flow-root CSS declaration sets an element as the root element of a new flow layout for its children, preventing margin collapse with sibling elements. _widely available (since 2022-07)_
- **Layout direction override** `layout-direction-override`: The unicode-bidi and direction CSS properties override the Unicode layout algorithm. They are intended for Document Type Definition (DTD) designers. For HTML documents, you should use the dir global HTML attribute and <bdo> HTML element instead. _widely available (since 2022-07)_
- **will-change** `will-change`: The will-change CSS property gives hints to the browser about expected changes to an element's scroll position, contents, or style. These hints allow browsers to optimize for upcoming style changes. _widely available (since 2022-07)_

### CSS environment variables

- **Safe area inset environment variables** `safe-area-inset`: The safe-area-inset- CSS environment variables represent a rectangle that cannot cut off content within a non-rectangular screen. For example, top:\ env(safe-area-inset-top); positions the top of an element below the notch on an iPhone. _widely available (since 2022-07)_

### Clipping, shapes, and masking

- **shape()** `shape-function`: The shape() CSS function creates shapes with a series of commands like line, move, and curve. It can be used with clip-path and shape-outside. _newly available (2026-02)_
- **rect() and xywh()** `rect-xywh`: The rect() CSS function creates a rectangle shape with insets from the edges of an element. The xywh() CSS function creates a rectangle shifted by an x and y distance. They can be used with clip-path and shape-outside. _widely available (since 2026-07)_
- **Masks** `masks`: The mask CSS property (and several longhand properties) partially or completely hides an element according to the shape and depth of an image. _widely available (since 2026-06)_
- **Clip path boxes** `clip-path-boxes`: The fill-box, stroke-box, and view-box values for clip-path set an edge of the element's box to use as the clipping shape. _widely available (since 2026-05)_
- **clip-path** `clip-path`: The clip-path CSS property and SVG attribute set the visible area of an element. Everything outside the area will be hidden. _widely available (since 2023-07)_
- **Animatable clipping paths** `clip-path-animatable`: The clip-path property can be animated using CSS transitions and animations. _widely available (since 2022-07)_
- **mask-type** `mask-type`: The mask-type CSS property on an SVG <mask> element sets whether the mask is a luminance or alpha mask. _widely available (since 2022-07)_
- **shape-outside** `shape-outside`: The shape-outside CSS property, along with shape-margin and shape-image-threshold, sets the shape around which adjacent content will wrap. _widely available (since 2022-07)_
- **shapes** `shapes`: The circle(), ellipse(), inset(), and polygon() CSS shape functions create shapes for use with clip-path and shape-outside. _widely available (since 2022-07)_

### Color types

- **alpha()** `alpha`: The alpha() CSS function computes a relative color value by adjusting the opacity of an origin color. _newly available (2026-09)_
- **contrast-color()** `contrast-color`: The contrast-color() CSS function picks a color that has guaranteed contrast against a specified foreground or background color. _newly available (2026-04)_
- **color()** `color-function`: The color() function picks a color from a given color space. Wide gamut color spaces like display-p3 allow showing more vibrant and saturated colors than the standard srgb color space. _widely available (since 2025-11)_
- **Lab and LCH** `lab`: The CIE Lab color space expresses colors in terms of lightness and how red/green and blue/yellow a color is. LCH is a variant of Lab with polar coordinates. These color spaces can be used with the CSS color(), lab(), and lch() functions. Also known as CIELAB and CIELCH. _widely available (since 2025-11)_
- **Oklab and OkLCh** `oklab`: The Oklab color space expresses colors in terms of lightness and how red/green and blue/yellow a color is, aiming to match how humans perceive colors. OkLCh is a variant of Oklab with polar coordinates. These color spaces can be used with the CSS oklab() and oklch() functions. _widely available (since 2025-11)_
- **HWB** `hwb`: The hwb() CSS function picks colors using hue, whiteness, and blackness channels. _widely available (since 2024-10)_
- **HSL** `hsl`: The hsl() and hsla() CSS functions pick colors using hue, saturation, lightness, and alpha (transparency) channels. _widely available (since 2022-07)_
- **RGB** `rgb`: The rgb(), rgba(), and hexadecimal (as in #004488ff) notations pick colors using red, green, blue, and alpha (transparency) channels. _widely available (since 2022-07)_

### Container queries

- **Container style queries** `container-style-queries`: Container style queries with the @container at-rule apply styles to an element based on the values of custom properties of its container. _newly available (2026-05)_
- **Name-only container queries** `container-name-queries`: Name-only container queries with the @container … at-rule apply styles to an element based on the name of the element's container alone. _newly available (2026-05)_
- **Container queries (size)** `container-queries`: Container size queries with the @container (…) at-rule apply styles to an element based on a dimension of its container, such as width or height. _widely available (since 2025-08)_

### Containment

- **contain-intrinsic-size** `contain-intrinsic-size`: The contain-intrinsic-size CSS property sets the intrinsic size of an element. When using size containment, the browser will lay out the element as if it had a single child of this size. _widely available (since 2026-03)_
- **Inline-size containment** `contain-inline-size`: The contain: inline-size CSS declaration prevents the element's inline dimension from being set by the element's contents. This permits the browser to avoid slower layout calculations. _widely available (since 2025-03)_
- **Style containment** `contain-style`: The contain: style CSS declaration permits the browser to avoid slower layout calculations by preventing modification to counter (counter-increment and counter-set) and quotation styles (content property quote values) beyond the element's descendants. _widely available (since 2025-01)_
- **contain** `contain`: The contain CSS property sets limits to the scope of styles, layout, and paint rendering for speed and efficiency. The none keyword value disables containment, strict is equivalent to contain: size layout style paint, and content is equivalent to contain: layout style paint. _widely available (since 2024-09)_
- **Layout containment** `contain-layout`: The contain: layout CSS declaration isolates the inside of an element such that it cannot affect the layout of the rest of the page or be affected by the rest of the page. This permits the browser to avoid slower layout calculations. _widely available (since 2024-09)_
- **Paint containment** `contain-paint`: The contain: paint CSS declaration prevents an element's descendants from being drawn outside the boundaries of the containing element, with any overflow clipped. This permits the browser to avoid slower painting calculations. _widely available (since 2024-09)_
- **Size containment** `contain-size`: The contain: size CSS declaration sets an element's dimensions exclusively by its height and width properties, ignoring its contents and descendants. This permits the browser to avoid slower layout calculations. _widely available (since 2024-09)_

### Counters

- **counter-set** `counter-set`: The counter-set CSS property creates (and optionally sets a value for) a counter, the numbers for a series of headings or ordered list items. _widely available (since 2026-06)_
- **@counter-style** `counter-style`: The @counter-style CSS at-rule sets custom counter styles for list items. For example, you can use a sequence of specific symbols instead of numbers for an ordered list. _widely available (since 2026-03)_

### Custom elements

- **:state()** `state`: The :state() CSS pseudo-class matches custom elements based on their custom state, set through the ElementInternals.states API. _widely available (since 2026-11)_
- **Autonomous custom elements** `autonomous-custom-elements`: Autonomous custom elements are HTML elements with a hyphenated tag name (like <example-element>) that have behaviors you define. _widely available (since 2022-07)_

### Explicit defaults

- **revert-rule** `revert-rule`: The revert-rule CSS keyword resets a property to its previous value in the cascade, as if the current style rule had not been present. It's especially useful with conditionals, to cancel a declaration when the condition is not met. _newly available (2026-09)_
- **revert** `revert-value`: The revert CSS keyword resets any property to its previous default, provided by either the user or browser stylesheets. For example, setting display: revert on a <div> will likely result in display: block, the browser default style. This is often confused with initial. _widely available (since 2023-01)_
- **all** `all`: The all CSS property is a shorthand for all CSS properties, except for direction and unicode-bidi. It accepts only the keywords for explicit defaulting (such as initial and inherit), since they are the only values supported on all CSS properties. _widely available (since 2022-07)_

### Flexbox

- **Flexbox gap** `flexbox-gap`: The gap CSS property in a flexbox layout sets the size of the space between items. _widely available (since 2023-10)_

### Font synthesis

- **font-synthesis-small-caps** `font-synthesis-small-caps`: The font-synthesis-small-caps CSS property sets whether or not the browser should synthesize small caps typefaces when they're missing from the font. _widely available (since 2025-09)_
- **font-synthesis-style** `font-synthesis-style`: The font-synthesis-style CSS property sets whether or not the browser should synthesize italic and oblique typefaces when they're missing from the font. _widely available (since 2025-09)_
- **font-synthesis-weight** `font-synthesis-weight`: The font-synthesis-weight CSS property sets whether or not the browser should synthesize bold typefaces when they're missing from the font. _widely available (since 2025-09)_
- **font-synthesis** `font-synthesis`: The font-synthesis CSS shorthand property disables all font synthesis except the given kinds. To disable a specific kind of font synthesis, instead use the longhand properties such as font-synthesis-style and font-synthesis-weight. _widely available (since 2024-07)_

### Fonts

- **font-size-adjust** `font-size-adjust`: The font-size-adjust CSS property preserves apparent text size, regardless of the font used, by scaling fonts to the same size with respect to a specific metric, such as x-height. This can help make fallback fonts look the same size. _newly available (2024-07)_
- **font-variant-alternates** `font-variant-alternates`: The font-variant-alternates CSS property, along with the @font-feature-values at-rule, chooses when to use a font's alternate glyphs. _widely available (since 2025-09)_
- **font-palette** `font-palette`: The font-palette CSS property selects a color palette from the font, optionally overriding individual colors in the @font-palette-values at-rule. _widely available (since 2025-05)_
- **font-optical-sizing** `font-optical-sizing`: The font-optical-sizing CSS property sets whether text rendering is optimized for viewing at different sizes. _widely available (since 2022-09)_
- **COLRv0** `colrv0`: COLRv0 is a font format that supports multi-color glyphs. COLRv0 supports only solid colors. _widely available (since 2022-07)_
- **font-display** `font-display`: The font-display CSS descriptor sets whether to show a substitute font or nothing while a font face loads. The property manages what's known as a flash of unstyled text or flash of invisible text. _widely available (since 2022-07)_
- **font-stretch** `font-stretch`: The font-stretch CSS property selects a font face from a font family based on width, either by a keyword such as condensed or a percentage. _widely available (since 2022-07)_

### Forms

- **:read-only and :read-write** `read-write-pseudos`: The :read-only and :read-write CSS pseudo-classes match elements that are read-only or read-write, respectively. For example, :read-only matches <input> and <textarea> elements with the readonly attribute. _widely available (since 2023-01)_
- **:indeterminate** `indeterminate`: The :indeterminate CSS pseudo-class selects any form element whose state is indeterminate, such as checkboxes that have been set to an indeterminate state with JavaScript, or radio buttons which are members of a group in which all radio buttons are unchecked. _widely available (since 2022-07)_

### Gradients

- **Gradient interpolation** `gradient-interpolation`: Gradient interpolation controls how the colors between gradient stops are calculated in CSS. For example, linear-gradient(to right in oklch longer hue, red, red); calculates in the oklch color space, with the hue going all the way around the hue circle from red back to red. _newly available (2024-06)_
- **Conic gradients** `conic-gradients`: The conic-gradient() and repeating-conic-gradient() CSS functions create backgrounds that progress between two or more colors around a center point. _widely available (since 2023-05)_

### Grid

- **Subgrid** `subgrid`: The subgrid value for the grid-template-columns and grid-template-rows properties allows a grid item to inherit the grid definition of its parent grid container. _widely available (since 2026-03)_
- **Grid animation** `grid-animation`: Grid animation allows you to animate the grid-template-columns and grid-template-rows CSS properties. _widely available (since 2025-04)_

### HTML

- **Popover** `popover`: The popover HTML attribute creates an overlay to display content on top of other page content. Popovers can be shown declaratively using HTML, or using the showPopover() method. _newly available (2025-01)_

### HTML elements

- **<slot>** `slot`: The <slot> HTML element is a placeholder inside a web component where consumers of the component can insert their own markup. _widely available (since 2022-07)_

### Image scaling

- **crisp-edges** `crisp-edges`: The image-rendering: crisp-edges CSS declaration scales images to preserve lines without blurring. _newly available (2026-05)_
- **image-rendering** `image-rendering`: The image-rendering CSS property sets how images are scaled, retaining smoothness for photos, or hard edges for pixel art and QR codes. _widely available (since 2024-04)_

### Images

- **image-orientation** `image-orientation`: The image-orientation CSS property corrects the rotation of an image using the image's metadata, such as EXIF. _widely available (since 2022-10)_

### Layout

- **Page setup** `page-setup`: The @page CSS at-rule sets the page-specific dimensions and margins for content such as printed documents, ebooks, or slides. _newly available (2024-12)_
- **align-content in block layouts** `align-content-block`: The align-content property vertically aligns content in block layouts, like it does in flex or grid layouts. _widely available (since 2026-10)_
- **fit-content** `fit-content`: The fit-content CSS keyword expands a box as needed to fit its contents until the maximum size is reached, preserving the content's preferred aspect ratio. _widely available (since 2024-05)_
- **min-content and max-content** `min-max-content`: The min-content and max-content CSS keywords represent the smallest and largest intrinsic sizes of an element. _widely available (since 2022-07)_
- **Page breaks** `page-breaks`: In printed page layouts, the break-after, break-before, break-inside CSS properties control where printed pages start and end. Also known as pagination or page breaking. _widely available (since 2021-07)_

### MathML

- **Math font family** `font-family-math`: The font-family: math CSS declaration uses the browser default font face for displaying mathematical expressions. _newly available (2026-03)_
- **MathML** `mathml`: MathML, or the Mathematical Markup Language, describes mathematical notation, such as expressions and formulas. Also known as MathML Core. _widely available (since 2025-07)_

### Media elements

- **Media element pseudo-classes** `media-pseudos`: The :playing, :paused, :seeking, :buffering, :stalled, :muted, and :volume-locked CSS pseudo-classes match <audio> and <video> elements based on their state. _newly available (2026-11)_

### Media queries

- **scripting media query** `scripting`: The scripting CSS media query sets styles based on whether scripting such as JavaScript is available. Values are enabled if scripting is available, initial-only if scripting is only available on page load (for example, printed content), or none. _widely available (since 2026-06)_
- **Overflow media queries** `overflow`: The overflow-block and overflow-inline CSS media queries set styles based on the way a device displays content that's larger than the viewport or page area. For example, a laptop lets users scroll to reveal content, while a printer displays overflowing content on additional pages. _widely available (since 2026-03)_
- **Update frequency media query** `update`: The update CSS media query sets styles based on whether and how fast the user's device can modify display after it has been rendered. For example, you can avoid animations on devices that aren't fast enough to display them smoothly. _widely available (since 2026-03)_
- **Media query range syntax** `media-query-range-syntax`: The range syntax of CSS media queries allows you to use mathematical comparison operators such as <, >, <=, and >= to define a range of values for a media query. For example, (400px < width < 1000px) returns true if the viewport width is between 400px and 1000px. _widely available (since 2025-09)_
- **color-gamut media query** `color-gamut`: The color-gamut media query sets styles based on the colors a device can display. _widely available (since 2025-08)_
- **resolution media query** `resolution`: The resolution CSS media query sets styles based on the pixel density, or how many pixels a device uses to display a single CSS pixel. _widely available (since 2025-03)_
- **prefers-contrast media query** `prefers-contrast`: The prefers-contrast CSS media query sets styles based on whether the user prefers more or less contrast, the difference between foreground and background colors. _widely available (since 2024-11)_
- **dynamic-range media query** `dynamic-range`: The dynamic-range CSS media query sets styles based on whether a device can display at least standard range colors or at least high range colors. Non-visual devices will match neither. _widely available (since 2024-11)_
- **prefers-color-scheme media query** `prefers-color-scheme`: The prefers-color-scheme CSS media query sets styles based on the requested color scheme, light or dark. _widely available (since 2022-07)_
- **prefers-reduced-motion media query** `prefers-reduced-motion`: The prefers-reduced-motion CSS media query sets styles based on whether the user prefers to minimize the amount of non-essential animations on the device, such as scrolling, panning, zooming, and strobing. _widely available (since 2022-07)_

### Misc

- **light-dark() image values** `light-dark-image`: The light-dark() CSS function accepts, in addition to colors, two <image> values, such as a gradient or URL, and uses one depending on the current color scheme. _newly available (2026-09)_
- **Custom highlights** `highlight`: Custom highlights style arbitrary text ranges, without adding extra elements to the DOM. _newly available (2026-03)_
- **Registered custom properties** `registered-custom-properties`: The CSS.registerProperty() static method and the @property CSS at-rule register custom properties for which types and behaviors can be defined. _newly available (2024-07)_
- **zoom** `zoom`: The zoom CSS property scales the size of an element. Unlike the transform property, a zoomed element affects page layout. _widely available (since 2026-11)_
- **transform-box** `transform-box`: The transform-box CSS property sets the position and dimensions of the reference box relative to which an element's transformations are calculated. _widely available (since 2026-10)_
- **outline** `outline`: The outline CSS shorthand sets the color, style, and width of a line around an element, outside of the border. _widely available (since 2025-09)_
- **Small, large, and dynamic viewport units** `viewport-unit-variants`: The sv*, lv*, and dv* CSS viewport units are relative to the smallest, largest, and current (dynamic) viewport size. They are used to size elements in relation to the viewport's dimensions. _widely available (since 2025-06)_
- **text-emphasis** `text-emphasis`: The text-emphasis CSS property sets position and style for text emphasis marks, especially for East Asian languages. _widely available (since 2024-09)_
- **System font** `font-family-system`: The font-family: system-ui CSS declaration uses the operating system default font for text. _widely available (since 2024-03)_
- **object-fit** `object-fit`: The object-fit CSS property sets how images, videos, and other replaced elements are scaled within their container. _widely available (since 2022-07)_
- **object-position** `object-position`: The object-position CSS property places images, videos, and other replaced elements within their boxes. _widely available (since 2022-07)_
- **touch-action** `touch-action`: The touch-action CSS property sets whether an element on a touch screen can be panned or pinched to zoom. _widely available (since 2022-03)_

### Multi-column

- **column-span** `column-span`: The column-span CSS property controls whether a child element extends across all columns of a multi-column parent. _widely available (since 2023-01)_

### Positioning

- **Sticky positioning** `sticky-positioning`: The position: sticky CSS declaration positions an element in the normal flow until it crosses a specified threshold, at which points it becomes fixed (stuck) at that position. _widely available (since 2022-03)_

### Print media

- **print-color-adjust** `print-color-adjust`: The print-color-adjust CSS property sets whether styles of printed pages should be adjusted to use less ink, in cases such as light text on a dark background. _newly available (2025-05)_

### Ruby

- **ruby-align** `ruby-align`: The ruby-align CSS property sets the spacing and alignment of ruby annotation text when it does not fill its available space. _newly available (2024-12)_
- **ruby-position** `ruby-position`: The ruby-position CSS property sets the position of a ruby annotation in relation to its base text. Annotations can display over, under, or interleaved with the base text. _newly available (2024-12)_

### SVG

- **SVG** `svg`: The SVG image format, represented by the <svg> element, creates two-dimensional vector graphics with declarative or scripted interaction and animation. _widely available (since 2022-07)_
- **Opacity (SVG)** `opacity-svg`: The fill-opacity, and stroke-opacity SVG attributes and CSS properties control the transparency of a stroke or fill of an SVG element. _widely available (since ≤2022-09)_

### Scrolling

- **Scroll-driven animations** `scroll-driven-animations`: The animation-timeline, scroll-timeline, and view-timeline CSS properties advance animations based on the user's scroll position. _newly available (2026-10)_
- **overflow-anchor** `overflow-anchor`: The overflow-anchor CSS property sets an element as a possible scroll anchor, reducing unintended scrolling when document changes occur above the current scrollport. This is enabled by default where supported. _newly available (2026-09)_
- **scrollbar-color** `scrollbar-color`: The scrollbar-color CSS property sets the color of the scrollbar track and thumb. _newly available (2025-12)_
- **scrollbar-gutter** `scrollbar-gutter`: The scrollbar-gutter CSS property reserves space for the scrollbar, preventing unwanted layout changes as the scrollbar appears and disappears. _newly available (2024-12)_
- **scrollbar-width** `scrollbar-width`: The scrollbar-width CSS property sets the width of the scrollbar. _newly available (2024-12)_
- **scroll-behavior** `scroll-behavior`: The scroll-behavior CSS property controls whether scrolling is smooth or snaps, for scroll actions not performed by the user such as those triggered by navigation. _widely available (since 2024-09)_
- **Scroll snap** `scroll-snap`: CSS scroll snap controls the panning and scrolling behavior within a scroll container. _widely available (since 2022-07)_

### Selectors

- **:open** `open-pseudo`: The :open CSS pseudo-class matches elements that have open states, like <details>, <dialog>, or <select>, based on their state. _newly available (2026-05)_
- **::details-content** `details-content`: The ::details-content pseudo-element selects the expandable content of a <details> element, excluding the <summary>. _newly available (2025-09)_
- **:has()** `has`: The :has() CSS functional pseudo-class matches an element if any of the selectors passed as parameters would match at least one element. _widely available (since 2026-06)_
- **:dir()** `dir-pseudo`: The :dir() CSS functional pseudo-class matches elements by text direction, either right to left (rtl) or left to right (ltr). _widely available (since 2026-06)_
- **:user-valid and :user-invalid** `user-pseudos`: The :user-valid and :user-invalid pseudo-classes match form controls that have been marked as valid or invalid based on their validation constraints. _widely available (since 2026-05)_
- **:nth-child() of <selector>** `nth-child-of`: The of syntax for the :nth-child() and :nth-last-child() CSS functional pseudo-classes match elements by the relative position of elements, counted from the first or last sibling matching a selector list. _widely available (since 2025-11)_
- **:modal** `modal`: The :modal pseudo-class selects elements that put other elements into a non-interactive state, such as a fullscreen element or a <dialog> element used with showModal(). _widely available (since 2025-03)_
- **::backdrop** `backdrop`: The ::backdrop CSS pseudo-element is a box underneath an element in the top layer, such as a <dialog>. It can be used to create obscuring effects distinguishing a modal element from the elements underneath. _widely available (since 2024-09)_
- **:focus-visible** `focus-visible`: The :focus-visible CSS pseudo-class selects elements that match the :focus pseudo-class and meets the browser's criteria for visually emphasizing focused elements. _widely available (since 2024-09)_
- **::file-selector-button** `file-selector-button`: The ::file-selector-button CSS pseudo-element selects the button of a <input type="file"> element. _widely available (since 2023-10)_
- **:is()** `is`: The :is() CSS functional pseudo-class takes a selector list as its argument, and matches any element that can be selected by one of the selectors in that list. _widely available (since 2023-07)_
- **:not()** `not`: The :not() functional pseudo-class matches elements that do not match the selectors in its argument. _widely available (since 2023-07)_
- **:where()** `where`: The :where() CSS functional pseudo-class takes a selector list as its argument, and matches any element that can be selected by one of the selectors in that list. It is functionally equivalent to the selectors in the list, but doesn't affect the CSS rule specificity. _widely available (since 2023-07)_
- **Shadow parts** `shadow-parts`: The part and exportparts HTML attributes expose elements of a shadow DOM as named parts, which can be selected by the ::part() CSS pseudo-element for styling. _widely available (since 2023-01)_
- **Case-insensitive attribute selector** `case-insensitive-attributes`: The i identifier in a CSS attribute selector matches attribute values case-insensitively in document languages like XML where attribute values are case-sensitive. _widely available (since 2022-07)_
- **:default** `default`: The :default CSS pseudo-class matches the default element in a group of related form controls, such as checkboxes and radio buttons with the checked attribute. _widely available (since 2022-07)_
- **:focus-within** `focus-within`: The :focus-within CSS pseudo-class matches an element if the element or any of its children are focused. _widely available (since 2022-07)_
- **Host** `host`: The :host CSS pseudo-class selects the containing element of the shadow tree in which it is used. The :host() CSS pseudo-class selects the that element only if it matches the provided selector. _widely available (since 2022-07)_
- **Link selectors** `link-selectors`: The :link CSS pseudo-class matches unvisited links, :visited matches visited links, and :any-link matches both. _widely available (since 2022-07)_
- **::placeholder** `placeholder`: The ::placeholder CSS pseudo-element selects help text in <input> and <textarea> elements when no value is set. _widely available (since 2022-07)_
- **:placeholder-shown** `placeholder-shown`: The :placeholder-shown CSS pseudo-element selects <input> and <textarea> elements when no value is set and the element's placeholder attribute is not empty. Not to be confused with ::placeholder, which selects the placeholder text itself. _widely available (since 2022-07)_
- **:scope (pseudo-class)** `scope-pseudo`: The :scope CSS pseudo-class matches the scoping root, for instance the element that querySelector() is called on, or the root of a DOM subtree specified with @scope. _widely available (since 2022-07)_

### Text

- **text-box** `text-box`: The text-box CSS property sets the spacing above and below text based on a font's typographic features. For example, text-box: trim-both ex alphabetic trims the top to the top of the letter x and the bottom to the bottom of most letters, without descenders. _newly available (2026-08)_
- **text-decoration-skip-ink: all** `text-decoration-skip-ink-all`: The text-decoration-skip-ink: all CSS declaration forces interruptions in underlines and overlines where the line would cross a glyph. This contrasts with auto, which does not skip for CJK glyphs. _newly available (2026-05)_
- **baseline-shift** `baseline-shift`: The baseline-shift CSS property sets the position of an element relative to its dominant baseline. _newly available (2026-03)_
- **text-indent: each-line** `text-indent-each-line`: The text-indent: each-line CSS declaration indents text after forced breaks as well as to the first line of a block. _newly available (2026-03)_
- **text-indent: hanging** `text-indent-hanging`: The text-indent: hanging CSS declaration indents all lines except the first. _newly available (2026-03)_
- **Spelling and grammar text decorations** `text-decoration-spelling-grammar`: The text-decoration-line: spelling-error and text-decoration-line: grammar-error CSS declarations apply the browser's marking for spelling and grammatical mistakes. This is typically a wavy underline in red or green. _newly available (2025-12)_
- **text-align-last** `text-align-last`: The text-align-last CSS property sets the alignment of the last line of text before a forced line break. _widely available (since 2025-03)_
- **text-combine-upright** `text-combine-upright`: The text-combine-upright CSS property displays multiple characters in the space of a single character in vertical text. This is used in East Asian documents to display Latin-based strings such as components of a date or letters of an initialism. _widely available (since 2024-09)_
- **text-decoration-skip-ink** `text-decoration-skip-ink`: The text-decoration-skip-ink CSS property sets whether underlines and overlines may be interrupted where the line would cross a glyph. _widely available (since 2024-09)_
- **text-underline-offset** `text-underline-offset`: The text-underline-offset CSS property shifts underlines on text from the initial position by a given distance. The initial position is affected by the text-underline-position property. _widely available (since 2023-05)_
- **text-orientation** `text-orientation`: The text-orientation CSS property sets the how text is typeset within a line when the writing mode is vertical. _widely available (since 2023-03)_
- **text-underline-position** `text-underline-position`: The text-underline-position CSS property sets the position of underlines on text. For example, text-underline-position: under places the underline below the text, avoiding crossing descenders. The underline may be further adjusted by the text-underline-offset property. _widely available (since 2023-01)_
- **dominant-baseline** `dominant-baseline`: The dominant-baseline CSS property sets the specific baseline used to align an elements's text and inline-level contents. _widely available (since 2022-07)_

### Text fragments

- **::target-text** `target-text`: The ::target-text pseudo-element allows you to style text highlighted by a URL text fragment such as #:~:text=snippet. _newly available (2024-12)_

### Text wrapping and hyphenation

- **text-wrap** `text-wrap`: The text-wrap CSS property sets how lines break in text that overflows the container. It is a shorthand for text-wrap-style and text-wrap-mode. _newly available (2024-10)_
- **text-wrap: balance** `text-wrap-balance`: The text-wrap: balance CSS declaration balances the length of each line when text is broken into multiple lines. Also known as headline balancing. _widely available (since 2026-11)_
- **Hyphenate character** `hyphenate-character`: The hyphenate-character CSS property sets the character or string to use at the end of a line before a line break. _widely available (since 2026-03)_
- **line-break** `line-break`: The line-break CSS property sets how strictly to apply rules for wrapping text to new lines, especially for symbols and punctuation. _widely available (since 2023-01)_

### Transforms

- **Individual transform properties** `individual-transforms`: The translate, rotate, and scale CSS properties apply single transformations independently, as opposed to applying multiple transformations with the transform CSS property. _widely available (since 2025-02)_
- **3D transforms** `transforms3d`: The transform CSS property and its 3D transform functions allow rotations and other transforms in three dimensions, including perspective transforms. _widely available (since 2024-09)_

### Transitions (CSS)

- **transition-behavior** `transition-behavior`: The transition-behavior: allow-discrete CSS declaration allows transitions for properties whose animation behavior is discrete. Such properties can't be interpolated and swap from their start value to the end value at 50%. _newly available (2024-08)_

### Typographic font features

- **font-kerning** `font-kerning`: The font-kerning CSS property sets whether kerning data from a font is used to adjust the space between letters. _widely available (since 2022-07)_
- **font-variant-caps** `font-variant-caps`: The font-variant-caps CSS property sets whether text should be displayed in small caps, petite caps, or with capital letters designed for titles. _widely available (since 2022-07)_
- **font-variant-east-asian** `font-variant-east-asian`: The font-variant-east-asian CSS property controls glyph substitution and sizing in East Asian text. _widely available (since 2022-07)_
- **font-variant-ligatures** `font-variant-ligatures`: The font-variant-ligatures CSS property sets how characters can be visually combined for readability or stylistic reasons. _widely available (since 2022-07)_
- **font-variant-numeric** `font-variant-numeric`: The font-variant-numeric CSS property sets how numeric characters are displayed. For example, you can align columns of numbers or use zeroes that have a slash. _widely available (since 2022-07)_

### Units

- **rcap unit** `rcap`: The rcap CSS length unit is a font-relative length equal to the value of the cap unit on the root element. Cap-height is approximately equal to the height of a capital Latin letter. _newly available (2026-01)_
- **rch unit** `rch`: The rch CSS length unit is a font-relative length equal to the value of the ch unit on the root element. ch length is based on the width of the zero (0) character. _newly available (2026-01)_
- **rex unit** `rex`: The rex CSS length unit is a font-relative length that is equal to the x-height of the root element. _newly available (2026-01)_
- **ric unit** `ric`: The ric CSS length unit, or root international character, is a font-relative length equal to the width of CJK character relative to the root element. _newly available (2026-01)_
- **cap unit** `cap`: The cap CSS length unit corresponds to the height of Latin capital letters. _widely available (since 2026-06)_
- **lh unit** `lh`: The lh CSS length unit corresponds to the requested line height, the computed value of the line-height property. Some lines may be higher than this based on their content. _widely available (since 2026-05)_
- **rlh unit** `rlh`: The rlh CSS length unit is a font-relative length relative to the line height of root element. _widely available (since 2026-05)_
- **ic unit** `ic`: The ic CSS length unit corresponds to the width of CJK ideographic characters. _widely available (since 2025-04)_
- **Q unit** `q-unit`: The Q CSS length unit is an absolute length anchored to the physical measurement of quarter-millimeters. 1Q is equivalent to 1/40 of 1 centimeter. _widely available (since 2022-09)_

### View transitions

- **Cross-document view transitions** `cross-document-view-transitions`: The @view-transition CSS rule sets whether a document opts-in to transitions between documents in a multi-page application. Both the old and new document must opt-in for a transition to be triggered. _newly available (2026-12)_
- **Active view transition** `active-view-transition`: The :active-view-transition CSS pseudo-class matches the root element when a view transition is active. The :active-view-transition-type() CSS pseudo-class matches only when the active view transition was started with the specified type. _newly available (2026-01)_
- **view-transition-class** `view-transition-class`: The view-transition-class CSS property sets a name that can be used to apply styles to multiple named view transition pseudo-elements. _newly available (2025-10)_
- **View transitions** `view-transitions`: View transitions allow you to create animated visual transitions between different states of a document. _newly available (2025-10)_

### White space

- **white-space-collapse** `white-space-collapse`: The white-space-collapse CSS property sets whether new line characters are shown as line breaks, and whether multiple consecutive spaces are all displayed or combined. _widely available (since 2026-09)_
- **tab-size** `tab-size`: The tab-size CSS property sets the width of the tab character. _widely available (since 2024-02)_

## Web APIs (21)

### Animation

- **Animation accessors** `animations-css-animation-accessors`: The animation property of an AnimationEvent or TransitionEvent object is the Animation object that represents the animation (and thus the element) that fired an animation event. _newly available (2026-09)_
- **Web animations** `web-animations`: The web animation API programmatically creates, inspects, and controls element animations, to change and synchronize appearance over time. _widely available (since 2023-03)_
- **SMIL SVG animations** `smil-svg-animations`: The <animate>, <animateMotion>, and <animateTransform> SVG elements declaratively animate SVG elements. Also known as SMIL. _widely available (since 2022-07)_

### Clipboard

- **ClipboardItem.supports()** `clipboard-supports`: The ClipboardItem.supports() static method checks if the browser supports writing data types such as "image/svg+xml" or other custom formats to the system clipboard. _newly available (2025-03)_
- **Async clipboard** `async-clipboard`: The navigator.clipboard API asynchronously reads and writes to the system clipboard. _newly available (2024-06)_

### Custom elements

- **Form-associated custom elements** `form-associated-custom-elements`: Custom elements may act like built-in form elements, via the attachInternals() method of HTMLElement and the ElementInternals API. _widely available (since 2025-09)_

### DOM

- **getHTML()** `gethtml`: The getHTML() method of Element and ShadowRoot objects serializes an element's DOM to an HTML string. _newly available (2024-09)_
- **Shadow DOM** `shadow-dom`: Shadow DOM allows you to attach encapsulated "shadow" DOM trees to elements. A shadow DOM tree is a separate component, isolated from the scripts and styles in other parts of the document. This is a part of Web Components. _widely available (since 2022-07)_

### HTML

- **ToggleEvent source** `toggleevent-source`: The source property of a ToggleEvent object is the element which triggered the toggle event to fire for a popover, <dialog>, or <details> element, if applicable. _newly available (2026-05)_

### Navigation

- **Navigation API** `navigation`: The navigation API initiates, intercepts, or modifies browser navigation actions. Not to be confused with the navigator API. _newly available (2026-01)_

### Performance

- **Event timing performance entries** `event-timing`: An event or first-input performance entry measures the latency of user input events, such as mouse clicks or keypresses. They're used to calculate interaction to next paint (INP), a common metric for perceived responsiveness. _newly available (2025-12)_
- **Largest contentful paint (LCP) performance entries** `largest-contentful-paint`: A largest-contentful-paint performance entry measures the time it takes for the largest image or text to appear. Largest contentful paint (LCP) is a common metric for perceived loading times. _newly available (2025-12)_
- **Resource size** `resource-size`: The decodedBodySize, encodedBodySize, and transferSize properties of the PerformanceResourceTiming API reports the size of resources loaded. _widely available (since 2025-09)_
- **Server timing** `server-timing`: The serverTiming property of a resource performance entry contains server timing information about network requests. _widely available (since 2025-09)_
- **Navigation timing performance entries** `navigation-timing`: A navigation performance entry measures navigation events, such as loading time or the number of redirects. _widely available (since 2024-04)_
- **Paint timing performance entries** `paint-timing`: A paint performance entry measures the duration of "paint" (also called "render") operations as a page loads. It measures the time to First Paint (FP) and First Contentful Paint (FCP), common metrics for perceived loading times. _widely available (since 2023-10)_

### Scrolling

- **scrollend** `scrollend`: The scrollend event fires when an element or document has finished scrolling. _newly available (2025-12)_
- **Scroll methods on elements** `scroll-elements`: The scroll() and scrollBy() methods change the scroll position of overflow content within an element. Similar to setting scrollTop and scrollLeft properties, but with options setting whether the scroll should animate smoothly or jump. Note that scrollTo() is an alias for scroll(). _widely available (since 2023-03)_
- **scrollIntoView()** `scroll-into-view`: The scrollIntoView() method scrolls an element's ancestor containers such that the element is visible to the user. _widely available (since 2022-07)_

### Selection

- **Selection composed ranges** `composed-ranges`: The window.getSelection().getComposedRanges() method returns ranges that represent the current user selection, even if the selection spans across shadow tree boundaries. _newly available (2025-08)_

### Storage

- **Storage manager** `storage-manager`: The navigator.storage API provides information about the availability and persistence of the data that a site stores on the device, by using APIs such as the Cache API or the IndexedDB API. _widely available (since 2026-03)_

## Not Baseline yet: shipped in 2 of 3 engines (progressive enhancement only, with @supports / feature detection)

- **::marker** `marker`: The ::marker CSS pseudo-element selects list item markers for styling numbers or bullets. _missing: safari_
- **::spelling-error and ::grammar-error** `spelling-grammar-error`: The ::spelling-error and ::grammar-error CSS pseudo-elements match text that is highlighted as misspelled and grammatically incorrect, respectively. _missing: firefox_
- **:autofill** `autofill`: The :autofill pseudo-class matches <input> elements that have been filled in automatically by the browser. _missing: firefox_
- **<dialog closedby>** `dialog-closedby`: The closedby HTML attribute for <dialog> sets which user actions close a dialog. For example, closedby="any" allows the dialog to be closed by clicking outside of it. _missing: safari_
- **<img sizes="auto" loading="lazy">** `sizes-auto`: The sizes="auto" attribute for the <img> HTML element sets the layout size for the image based on the computed layout size when choosing a source from the srcset. This attribute only applies to images with the loading="lazy" attribute. _missing: safari_
- **<link rel="prefetch">** `link-rel-prefetch`: The rel="prefetch" attribute for the <link> HTML element is a hint to the browser that the user is likely to navigate to a resource, so the browser should preemptively fetch and cache the resource. _missing: safari_
- **alignment-baseline** `alignment-baseline`: The alignment-baseline CSS property sets which baseline of an element is aligned with the corresponding baseline of its parent. _missing: firefox_
- **Anchor positioning animations and transitions** `anchor-positioning-animations`: The anchor() and anchor-size() CSS functions animate or transition on changes such as the anchor box moving or the anchor element changing. _missing: firefox_
- **Anchor positioning transforms** `anchor-positioning-transforms`: Anchor positioned elements take CSS transforms on their anchor elements into account. _missing: firefox_
- **at-rule()** `supports-at-rule`: The at-rule() function, when used with @supports, checks if a CSS at-rule is supported. For example @supports at-rule(@starting-style) checks if the @starting-style at-rule is supported. _missing: safari_
- **attr()** `attr`: The attr() CSS function, in the context of any property, returns the value of an attribute of an HTML element, with the option to return it as a specific type or unit. You can set a default value for missing or invalid attributes. _missing: safari_
- **autocapitalize** `autocapitalize`: The autocapitalize global HTML attribute sets the virtual keyboard capitalization behavior for user input on an element, such as the first letter of sentences or all words. _missing: safari_
- **background-clip: text** `background-clip-text`: The background-clip: text CSS declaration draws the background underneath only the text in the element. _missing: firefox_
- **baseline-source** `baseline-source`: The baseline-source CSS property controls how inline-level boxes with multiple lines of text are aligned with the surrounding text. By default, which typographic baseline is used depends on the display property value. _missing: safari_
- **box-decoration-break** `box-decoration-break`: The box-decoration-break CSS property sets whether box decorations, such as borders or backgrounds, of an element divided across a page, column, or region wraps each fragment or splits across the break. _missing: safari_
- **Case-sensitive attribute selector** `case-sensitive-attributes`: The s identifier in a CSS attribute selector matches attribute values case-sensitively in document languages like HTML where attribute values are case-insensitive. _missing: chrome_
- **color-mix() with three or more colors** `color-mix-variadic`: The color-mix() CSS function accepts three or more colors. _missing: chrome_
- **COLRv1** `colrv1`: COLRv1 is a font format that supports multi-color glyphs. COLRv1 extends COLRv0 to support gradients, transforms, and blending modes. _missing: safari_
- **Compression Dictionary Transport** `compression-dictionary-transport`: Compression Dictionary Transport is a mechanism for using designated HTTP responses as an external dictionary for future HTTP responses for compression schemes that support using external dictionaries (e.g., Brotli and Zstandard) _missing: safari_
- **cross-origin() for url()** `url-cross-origin`: The url() CSS function accepts a cross-origin() modifier to control cross-origin resource sharing (CORS) when requesting the URL. For example, url("https://example.com" cross-origin(anonymous))) does not send credentials to the URL. _missing: firefox_
- **Custom formats for clipboard items** `clipboard-custom-format`: The web prefix for ClipboardItem data types (also known as MIME types) allows reading and writing unsanitized custom data from the device clipboard. _missing: safari_
- **Customizable <select>** `customizable-select`: The <select> element's appearance, including the button, selected option, picker dropdown, and options, can be customized using CSS. _missing: firefox_
- **Customized built-in elements** `customized-built-in-elements`: Customized built-in elements are HTML elements that extend built-in elements using the is attribute, to add new behaviors that you define. _missing: safari_
- **display animation** `display-animation`: You can animate elements between display: none and any other display value or animate between content-visibility: hidden and any other content-visibility value. This also applies to transitions. _missing: firefox_
- **Font metric overrides** `font-metric-overrides`: The ascent-override, descent-override, and line-gap-override descriptors adjust the display of a font declared in an @font-face statement. This can help make fallback fonts look the same size. _missing: safari_
- **font-language-override** `font-language-override`: The font-language-override CSS property sets which language-specific glyphs are displayed. _missing: safari_
- **font-variant-emoji** `font-variant-emoji`: The font-variant-emoji CSS property sets the default presentation for emoji characters. _missing: safari_
- **hidden="until-found"** `hidden-until-found`: The hidden="until-found" attribute hides an element until it is found using the browser's find-in-page search or it is directly navigated to by following a URL fragment. _missing: safari_
- **Hyphenate limit chars** `hyphenate-limit-chars`: The hyphenate-limit-chars CSS property sets the number of characters in a word before it is hyphenated and the minimum number of characters on either side of the hyphen. _missing: safari_
- **margin-trim** `margin-trim`: The margin-trim CSS property removes the margins of child elements when they meet the edges of the container. _missing: firefox_
- **moveBefore()** `move-before`: The moveBefore() DOM method relocates a node while preserving its state. For example, you can move the active element without losing focus, move an animated element without resetting the animation, or move an iframe without reloading its content. _missing: safari_
- **Navigation precommit handlers** `navigation-precommit-handlers`: The precommitHandler callback option to NavigateEvent's intercept() method returns a promise that defers navigation until the promise resolves. You can use this to change the navigation's URL, state, and history before navigation occurs. _missing: safari_
- **navigator.share()** `share`: The navigator.share() method invokes the device's native sharing mechanism and passes text, links, files, and other content to share targets. Also known as the Web Share API. _missing: firefox_
- **overscroll-behavior** `overscroll-behavior`: The overscroll-behavior CSS property disables default scrolling behaviors when the edges of a scrolling area are reached. _missing: safari_
- **Page selectors** `page-selectors`: The :first, :left, and :right pseudo-classes select pages based on their position in sequence after pagination. _missing: firefox_
- **page-orientation** `page-orientation`: The page-orientation CSS property sets the rotation of a page after pagination. This allows pages with the same size declaration to display with different orientations. _missing: safari_
- **path()** `path-shape`: The path() CSS shape function creates a shape for clip-path, shape-outside, and the SVG attribute d. _missing: safari_
- **Payment request** `payment-request`: The PaymentRequest API prompts the user to make a payment through the browser's user interface. _missing: firefox_
- **ping** `ping`: The ping attribute for <a> elements sets a URL to send a POST request to when the <a> is clicked. This is typically used for outbound link reporting. _missing: firefox_
- **popover="hint"** `popover-hint`: The popover="hint" global HTML attribute creates a popover that is subordinate to popovers with a popover="auto" attribute. You can use this to create tooltips that don't dismiss auto popovers. _missing: safari_
- **random()** `random-function`: The random() CSS function chooses a random numeric value within a specified range. This allows for dynamic, randomized styling using CSS. _missing: safari_
- **referrer-policy() for url()** `url-referrer-policy`: The url() CSS function accepts a referrer-policy() modifier to choose which referrer to send when requesting the URL. For example, `url("https://example.com" referrer-policy(no-referrer)) does not send a referrer to the URL. _missing: firefox_
- **Remote playback** `remote-playback`: The Remote Playback API initiates and controls playback of media on connected remote devices, such as smart TVs with AirPlay or Chromecast capabilities. _missing: firefox_
- **Retriable module loading** `retriable-module-loading`: You can retry importing a module that failed to import previously. Failed module imports, through the import JavaScript statement, the import() JavaScript syntax, or dynamically created <script src="…" type="module"> HTML elements, aren't cached. _missing: safari_
- **ruby-overhang** `ruby-overhang`: The ruby-overhang CSS property sets whether ruby annotations may overlap adjacent text. _missing: firefox_
- **showPicker() for <select>** `show-picker-select`: The showPicker() method for <select> elements shows the dropdown menu or other user interface for picking one of the options. _missing: safari_
- **stretch** `stretch`: The stretch CSS keyword expands a box as needed to fit its contents until the maximum size is reached, without preserving the content's preferred aspect ratio. _missing: firefox_
- **symbols()** `symbols-function`: The symbols() CSS function defines counter styles as a value of properties such as list-style. It's an inline alternative to the @counter-style CSS at-rule. _missing: safari_
- **text-autospace** `text-autospace`: The text-autospace CSS property sets whether and how to insert spaces in inter-script text (such as when mixing Latin and Chinese characters) and around punctuation. _missing: chrome_
- **text-decoration-inset** `text-decoration-inset`: The text-decoration-inset CSS property offsets the start and end point of a text decoration. You can use this to shorten, lengthen, or shift the position of an underline, overline, or line-through. _missing: safari_
- **text-justify** `text-justify`: The text-justify CSS property sets the justification method of text when text-align: justify is set. _missing: safari_
- **text-wrap: pretty** `text-wrap-pretty`: The text-wrap: pretty CSS declaration prioritizes better layout over speed when text is broken into multiple lines. _missing: firefox_
- **Time-relative pseudo-selectors** `time-relative-selectors`: The :past and :future CSS pseudo-classes match prior or upcoming text track cues during media playback. _missing: firefox_
- **user-select** `user-select`: The user-select CSS property controls which elements can be selected by the user. _missing: safari_
- **Web app manifest** `manifest`: A web app manifest file provides metadata about the site. The browser can use the metadata to install the site as a standalone application on the user's device. The metadata usually includes the app's name, icon, description, and ways in which the app wishes to integrate with the device. _missing: firefox_
- **Web MIDI** `web-midi`: The Web MIDI API enables selecting MIDI input and output devices and sending and receiving MIDI messages. _missing: safari_
- **Web serial** `serial`: The navigator.serial API communicates with devices over serial ports, such as microcontrollers. _missing: safari_
- **WebOTP** `web-otp`: The OTPCredential API represents a one-time-password (OTP). _missing: firefox_
- **Widows and orphans** `widows-orphans`: The widows and orphans CSS properties set the minimum lines included in a text fragment created by page, column, or region breaks. _missing: firefox_
- **writingsuggestions** `writingsuggestions`: The writingsuggestions HTML attribute turns on or off a browser's writing suggestions. Writing suggestions vary by browser. For example, if turned on then a browser might show inline text completions accepted by pressing Tab. _missing: firefox_

