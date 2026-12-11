# Content and media

Edit `app/_content/entries.ts` to add a project or experience. Project cards and detail routes are generated from the same records. Experiences render completely on `/experiences` and use stable `#slug` anchors for incoming links; they have no case-study routes.

- Give each record a stable slug, title, summary, cover, sections, and HTTPS source links.
- Projects support `technologies`, `team`, and `event` for the search field. Search currently matches plain substrings across these fields and the title. The detail page shows verified teams, events, roles, and technologies as a compact fact list.
- Experiences support `role`, `startDate` and `endDate` as YYYY-MM, and up to four resume-style `bullets`. Use separate records with unique slugs for distinct roles at the same organization, as with BNY, Knight Hacks, and Graphics Programming Knights. Experience cards show the role, organization, company mark, gallery, and description by default. Native disclosures reveal role history, bullets, contextual sections, and Links & Resources. Dates sit above rounded cards capped at 720px; longer bullets wrap naturally. A null end date means Present. Records sort by start date descending; undated records follow. Never invent a date.
- `placeholder: true` identifies a future entry. It is visibly labeled, has no collection-card link, and cannot be published.
- Do not add future experience placeholders. Add actual new experiences with their verified start dates; they sort at the top.
- A placeholder cover uses the verified YouTube demo thumbnail when `demoVideoId` is available, otherwise it renders a letter on a flat color. Replace it with an optimized image in `public/media/`, with dimensions and meaningful alt text.
- `published: true` requires real media and body content. All current records are drafts. Drafts appear in protected previews and are excluded once production indexing is enabled.
- Review individual contributions, dates, metrics, photo permission, and content before publication.

The project catalog contains only the seven projects selected in Sebastian's local project guide: Permanence, Recall, Greghouse, T.K.'s Revenge, TideSense, Next Step, and DishDash. Do not add other Devpost entries or future-project placeholders. Case studies use each project's local README and devpost.md. Personal contribution sections are limited to explicit attribution in those sources or the selected project's public Devpost creator notes; other implementation details describe the team. Proposed features are identified as future work. Each case study includes a verified YouTube demo, a short description, and a direct watch link that remains usable if embedding is blocked. Images and videos are external embeds, not copied originals. TideSense is an exploratory prototype with simulated inference fallbacks, not a validated safety tool. Experience dates and bullets come from his supplied resume. The November 2026 refresh also uses owner-supplied LinkedIn and previous-resume screenshots. LinkedIn supplies role dates where older resume versions conflict; IST is May to July 2026 and FSEC is a Software Engineer Internship from May to September 2025. Use `**emphasis**` around phrases that were bold in the source; experience cards render those phrases in scarlet. Leave accomplishment bullets empty until the details are verified. Resource links point to the supplied paper or LinkedIn experience until direct project resources are supplied. Unknown dates remain absent.

## Contact

The About page links directly to Sebastian's approved public email,
`sebastian@snoel.dev`, using a `mailto:` link. Edit `app/about/page.tsx` to update
the address. The public resume includes this same approved public email.

## Resume

`public/resume.pdf` is the exact updated resume Sebastian selected on November 14, 2026. It includes his approved public email and the updated `linkedin.com/in/snoel-dev` profile. The supplied file was checked for private contact details before copying. Header and footer resume actions open this PDF in a new tab. `/resume` remains a shareable landing page.

Only commit the deliberately selected public resume. Do not commit private source resumes, private contact information, original assets, or secrets. Review text extraction and rendering whenever replacing the public PDF.

## Motion and home layout

The name types on each home visit, then triggers a radial tile flip. The complete accessible heading is present from server rendering. The background uses a single canvas for the radial tile wave and releases its bitmap when the wave stops. Each frame visits only the tiles whose colored faces are visible. Reduced motion displays the complete name and suppresses decorative animation. The intro settles when the splash scrolls offscreen, and hidden tabs cancel the active wave.

The experimental homepage has a wide project showcase, with Recall on the left,
Permanence larger in the center, and Greghouse on the right. Desktop reveals run
in the order Recall, Greghouse, Permanence. Below 1200px, the projects stack as
Permanence, Recall, Greghouse, matching source and keyboard order.

The homepage experience accordion opens BNY by default. On desktop it shares the
project grid’s width and side gutters. Moving the mouse onto a panel widens it and reveals its summary and links. Scrolling past a resting pointer
keeps the current panel open. Hover waits briefly for scrolling to settle before switching. Desktop selection applies the new widths once and
uses transforms for the short resize animation. The experience section is static during scrolling. At narrower widths the panels
stack and open vertically. Each disclosure also opens by tap or keyboard
with JavaScript disabled. BNY keeps separate links for both internships. The Knight
Hacks panel shows Outreach Director and links to all three Knight Hacks roles.
The panels use solid blue, violet, and burgundy fills in `showcase.module.css`.
Reduced motion switches panels instantly.

Speed Type Test sits below Featured Experiences. Edit
`app/_content/typing-passages.ts` to add a typing passage. Use a stable key and
up to 25 lowercase words separated by single spaces. Base each passage on
public portfolio facts, spell out short numbers, and distinguish individual
contributions from team results. The test balances each passage across three
lines and scales the text to fit the available width. Start race sits above the
outlined passage.

The project section uses a darker navy (`#020f20`) than the landing screen and
wider 16:9 media frames. Only the project name overlays the bottom fade; the longer
`featuredSummary` sits below the media. That copy comes from the local READMEs.
The desktop heading overlaps the otherwise empty space above the left panel,
bringing the project composition closer to the heading. Permanence's three-sentence
homepage description also explains its Jetson hardware, rover action, and live 3D
dashboard. Collection pages use concise summaries and demo thumbnails; detail pages add the complete case study, verified facts, and a lazy-loaded YouTube embed without autoplay.

`featuredAwards` holds each placement, category, submitted-project count, and logo.
Badges overlap the top edge of every video frame; hackathon names stay on the case-study pages.
Shared CSS grid rows align every desktop media frame and card bottom while the
wider Permanence frame grows upward. Equal-sized rounded badges use larger transparent logos on the left,
scaled to the text block with optical alignment offsets. HackUSF, NVIDIA, Hugging Face, and BloomKnights use
the same white alpha-dilation outline as the Knight Hacks IX sigil. On desktop, Recall's badge sits
on the left and tilts left; Greghouse's sits on the right and tilts right. Hover/focus enlarges
badges and moves them outward without changing their resting angles; reduced
motion preserves the static angles and disables the movement.
Permanence's badges form an arch through a raised center badge: NVIDIA left, Best Overall in the middle,
and Hugging Face right. Counts come from Sebastian's supplied resume: 1/212 overall,
1/21 NVIDIA, 1/78 Hugging Face, 2/85 Recall, and 3/86 Greghouse. See
[asset sources](media-assets.md) for the event logos, company SVGs, and selected
Permanence winners collage.

Each project's `demoBrief` describes the clip to supply. Recall and Greghouse still
show labeled placeholders; Permanence uses its approved collage as a static poster.
To add an approved loop:

1. Export a short, silent WebM or MP4 into `public/media/`. Start with 6 to 10
   seconds, 720px resolution, and a target of 1 to 2 MB per clip. Remove the audio
   track and use a 16:9 landscape crop. Keep the important action above the bottom
   title overlay, and check the crop on both desktop and phones.
2. Set the record's `demoClip` to its `/media/` path. Set `demoPoster` to an approved
   optimized WebP or AVIF still with `demoPosterAlt` for a meaningful static fallback.
   Posters render as responsive, lazy-loaded images even without a clip. Without a
   poster, the text placeholder remains the fallback. The build checks that files exist.
3. Verify playback in the actual browser, including mobile, reduced motion,
   background tabs, and an unavailable clip. Project summaries and detail links
   must remain understandable without video.

The small client motion component uses IntersectionObserver and Web Animations,
with no animation dependency or per-frame React updates. Clip sources attach only
when visible; playback pauses offscreen and in hidden tabs. Reduced motion and a
browser's Save-Data preference prevent autoplay. There is no motion button or
simulated video progress line. Hover or keyboard focus lifts and enlarges the
project, zooms the media slightly, and restores its color. Touch devices show color
without requiring hover. Reduced motion disables the lift and zoom. Content remains readable
and linked without JavaScript. Desktop project cards slide up from the bottom edge of
Featured Projects as the row enters view. Each slide takes 500 ms and starts 400 ms after the
previous card. Stacked cards slide 32 px over 450 ms as each enters view. A deliberate mouse
hover or keyboard focus enables prefetch for that case study. Without JavaScript or with reduced
motion, the real content appears immediately. The reveal is one-time per page mount, and keyboard
focus immediately reveals the focused project.

Sebastian approved this showcase for `dev` after the requested final refinements.
Production remains subject to review of the exact `dev` preview. No game logic or
backend is implemented yet.

The shared footer centers "Made with [heart] by Sebastian" between the copyright and
profile links on desktop. The three groups stack and remain centered on phones.

## Release

PR #5 holds the accepted first draft. Design polish is still pending, and a production release from `main` requires explicit approval. Protected previews remain noindex and have an empty sitemap. Real media, complete content, game features, and launch checks follow approval in separate scoped PRs.

## Projects collection layout

The Projects catalog uses two equal desktop columns with natural-height cards and
16:9 cover images. Titles and categories sit above the image; descriptions and a
compact award results strip sit below. The strip reuses verified award copy, not
the homepage's badges. Below 900px cards stack. Hover and keyboard focus lift the
card, fade in a full scarlet perimeter glow, and turn the border scarlet over 420ms.
Fine-pointer hover adds a small image zoom. Touch needs no hover, and reduced motion
disables movement and transitions.

## Visual project case studies

Permanence is the first `visualStudy` record. Optional section fields add stable
`id` anchors, `navLabel` text, additional `paragraphs`, captioned `image` evidence, and a typed
`diagram` key. `heroCaption` supplies the cover caption. `**marked phrases**` render as semantic bold scarlet text using the
Experiences treatment. Other records retain the existing template until reviewed.
Use optimized WebP derivatives in `public/media`, preserving original assets outside
the repository. Figures retain their full aspect ratio and link to the full image.
Diagrams are responsive server-rendered HTML/SVG with readable text, not screenshots
or claimed experimental results. The diagrams describe the README's pipeline and
shell-game behavior; they are not measurements.

Permanence sources: local project README, devpost.md, viewer/README.md and containment
code; public [repository](https://github.com/billpquach/permanence) and
[submission](https://devpost.com/software/permanence). Supplied rover and dashboard
images are optimized without cropping or metadata. The award image reuses the
existing approved site derivative. Captions distinguish observed screenshots from
benchmark claims. Sebastian's dashboard ownership is separate from team outcomes.

Permanence uses a team-focused narrative, without personal-role or contribution
callouts. `teamProfiles` maps team names to verified LinkedIn URLs. Bill's URL comes
from his linked Devpost profile; Isabelle's and Alejandro's come from the project
README. The third conceptual diagram explains remembered-target navigation and
is explicitly labeled as an illustration, not a captured trajectory.
The case study centers prose, headings, and captions. Its desktop contents rail
sticks to the left; at 1000px and below it becomes a horizontally scrollable sticky
row beneath the site header. Section offsets keep headings clear of both bars.

## Experience galleries and details

The Experiences page uses rounded cards capped at 720px, a sticky desktop timeline,
and a compact jump menu on phones. The timeline follows the visible experience;
its links preserve existing `/experiences#slug` anchors and move keyboard focus to
the role heading. Dates remain outside the cards.

Cards show the role, company, company mark, image carousel, and summary first.
Native Show more details disclosures contain role history, bullets, contextual
sections, and links. Show all details opens every card; Hide all details closes them.
Individual disclosures also work without JavaScript. Opening or closing one card
keeps the global control in sync.

Optional `gallery` arrays accept the same reviewed photo shape as real covers:
`{ placeholder: false, src, alt, width, height }`. Add approved optimized derivatives
under `public/media`; builds verify those files exist. Omitted galleries show three
explicitly labeled blank slots. Carousels support swipe, previous/next, image dots,
and Left/Right/Home/End keys while the image viewport is focused, without autoplay.
Optional `logo` records use `{ src, alt }`; `logoText` is a typographic fallback until
approved organization artwork is supplied. Knight Hacks reuses the existing approved
sigil. Other marks currently use company names/initials, not invented logo artwork.
`organizationShortName` controls compact timeline labels without changing company names.

Scroll entrances run once with Web Animations; hover lifts the card and gently
rotates the company mark. Focus finishes pending entrances. Reduced motion removes
entrances, lifts, rotations, and smooth scrolling. No content waits hidden for a
scroll trigger, and touch does not depend on hover.
