---
name: Andrew Brain
description: Dark personal workspace for reading notes and keeping selected sources beside a question.
colors:
  bg: '#111315'
  rail: '#1a1a1a'
  reader: '#111315'
  assistant: '#1a1a1a'
  line: '#343638'
  muted: '#b0b0b0'
  text: '#d4d4d4'
  accent: '#63b3df'
  focus: '#6dc7ff'
  nav-text: '#c5c5c5'
  nav-hover: '#2a2d2e'
  nav-active: '#2c2e2f'
  nav-active-text: '#9cdcfe'
  icon-text: '#c5c5c5'
  icon-hover: '#2a2d2e'
  white: '#f5f5f5'
  search: '#1f1f1f'
  search-line: '#72777b'
  search-muted: '#c5c5c5'
  placeholder: '#b0b0b0'
  filter-text: '#c5c5c5'
  filter-hover: '#2a2d2e'
  filter-active: '#2c2e2f'
  filter-active-text: '#9cdcfe'
  row-reading: '#252728'
  row-selected: '#2c2e2f'
  row-selected-reading: '#2c2e2f'
  row-hover: '#252728'
  button: '#2a2d2e'
  button-text: '#d4d4d4'
  button-selected: '#2c2e2f'
  button-selected-text: '#9cdcfe'
  reader-text: '#d4d4d4'
  code: '#111315'
  code-line: '#343638'
  code-text: '#d4d4d4'
  composer: '#111315'
  composer-line: '#72777b'
  composer-text: '#d4d4d4'
  composer-placeholder: '#b0b0b0'
  disabled-send: '#303234'
  disabled-send-text: '#c5c5c5'
  disabled-send-line: '#72777b'
  source-line: '#343638'
  source-text: '#d4d4d4'
  source-meta: '#c5c5c5'
  stale-text: '#e2c08d'
  provider: '#2b2720'
  provider-text: '#9cdcfe'
  error: '#2d2020'
  error-line: '#a65d54'
  error-text: '#f48771'
typography:
  headline:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 26px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.025em
  document-title:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 25px
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: -0.025em
  document-section:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 19px
    fontWeight: 600
    lineHeight: 1.75
  panel-title:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 17px
    fontWeight: 600
    letterSpacing: -0.02em
  body:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 14px
    fontWeight: 400
    lineHeight: 1.75
  ui:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 12px
    fontWeight: 400
  label:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 11px
    fontWeight: 400
  compact-action:
    fontFamily: Arial, Helvetica, sans-serif
    fontSize: 10px
    fontWeight: 400
  metadata:
    fontFamily: ui-monospace, SFMono-Regular, Consolas, monospace
    fontSize: 9px
    fontWeight: 400
    lineHeight: 1.6
  metadata-count:
    fontFamily: ui-monospace, SFMono-Regular, Consolas, monospace
    fontSize: 10px
    fontWeight: 400
  code:
    fontFamily: ui-monospace, SFMono-Regular, Consolas, monospace
    fontSize: 12px
    fontWeight: 400
    lineHeight: 1.75
rounded:
  inline-code: 3px
  badge: 4px
  compact-control: 5px
  control: 6px
  field: 7px
spacing:
  '4': 4px
  '5': 5px
  '6': 6px
  '7': 7px
  '8': 8px
  '9': 9px
  '10': 10px
  '11': 11px
  '12': 12px
  '13': 13px
  '14': 14px
  '15': 15px
  '17': 17px
  '18': 18px
  '20': 20px
  '22': 22px
  '23': 23px
  '24': 24px
  '25': 25px
  '26': 26px
  '28': 28px
  '30': 30px
components:
  button-small:
    backgroundColor: '{colors.button}'
    textColor: '{colors.button-text}'
    typography: '{typography.compact-action}'
    rounded: '{rounded.compact-control}'
    padding: 7px 9px
  button-small-selected:
    backgroundColor: '{colors.button-selected}'
    textColor: '{colors.button-selected-text}'
    typography: '{typography.compact-action}'
    rounded: '{rounded.compact-control}'
    padding: 7px 9px
  button-icon:
    textColor: '{colors.icon-text}'
    rounded: '{rounded.compact-control}'
  button-icon-hover:
    backgroundColor: '{colors.icon-hover}'
    textColor: '{colors.white}'
  search-field:
    backgroundColor: '{colors.search}'
    textColor: '{colors.text}'
    rounded: '{rounded.field}'
    padding: 0 12px
  filter:
    textColor: '{colors.filter-text}'
    typography: '{typography.label}'
    rounded: '{rounded.compact-control}'
    padding: 7px 9px
  filter-active:
    backgroundColor: '{colors.filter-active}'
    textColor: '{colors.filter-active-text}'
    rounded: '{rounded.compact-control}'
    padding: 7px 9px
  nav-item:
    textColor: '{colors.nav-text}'
    rounded: '{rounded.control}'
    padding: 11px 12px
  nav-item-active:
    backgroundColor: '{colors.nav-active}'
    textColor: '{colors.nav-active-text}'
    rounded: '{rounded.control}'
    padding: 11px 12px
  code-block:
    backgroundColor: '{colors.code}'
    textColor: '{colors.code-text}'
    typography: '{typography.code}'
    rounded: '{rounded.field}'
    padding: 17px
  question-field:
    backgroundColor: '{colors.composer}'
    textColor: '{colors.composer-text}'
    rounded: '{rounded.field}'
    padding: 12px
    width: 100%
    height: 100px
  button-send-disabled:
    backgroundColor: '{colors.disabled-send}'
    textColor: '{colors.disabled-send-text}'
    typography: '{typography.ui}'
    rounded: '{rounded.control}'
    padding: 11px
    width: 100%
  chosen-source:
    textColor: '{colors.source-text}'
    padding: 13px 0
  provider-status:
    backgroundColor: '{colors.provider}'
    textColor: '{colors.provider-text}'
    typography: '{typography.label}'
    rounded: '{rounded.control}'
    padding: 5px 8px 5px 12px
  error-notice:
    backgroundColor: '{colors.error}'
    textColor: '{colors.error-text}'
    rounded: '{rounded.control}'
    padding: 12px
---

# Design System: Andrew Brain

## Overview

The primary screen now follows the user's annotated workspace reference of 10 November 2026 (`https://capture.avada.io/i/g4MUCONkt8Ra`). It extends the existing green-charcoal/amber identity into five working regions. The original source-based Brain library remains a secondary view; the library and AI states documented below apply to that retained view.

**Creative North Star: "Nguồn cạnh câu hỏi"**

“Nguồn cạnh câu hỏi” is the confirmed direction for this personal web workspace. Its dark default combines green-charcoal task panels, warm amber selection and readable working text. Familiar table, reading and form controls express the developer-oriented brief without a simulated terminal or decorative neon.

The reusable identity is selected-source continuity: a note stays recognizable in the library, reader and question context through its title, checked state and revision metadata. Reading remains useful while AI is unconnected. The source body and assistant area retain separate visual roles; no generated answer or connected-provider treatment is implied by a draft field.

**Key Characteristics:**
- Dark green-charcoal panels separated by fine rules.
- Compact working controls with a calmer, longer-line-height reader.
- Amber selection paired with checkboxes, labels and source counts.
- Sans UI and prose; monospace paths, revisions, counts and code.
- Truthful read-only, unconnected, empty, stale and recovery states.

This is the implemented, code-led system at this app boundary. [PRODUCT.md](PRODUCT.md) carries product constraints; [.impeccable/surfaces/src-app-tsx.md](.impeccable/surfaces/src-app-tsx.md) carries the selected surface composition. “Andrew Brain” remains a working name. The earlier light concept was superseded by the explicit dark brief; there is no approved raster comp to reproduce.

## Colors

The palette is muted green-charcoal with warm amber for selected work and a distinct warm error treatment. The frontmatter is normative; token names below refer to it rather than creating a second palette.

### Primary

- **Warm amber** (`accent`): native checkbox selection and caret. Related `focus` is the keyboard outline, not a glow or surface wash.
- **Olive amber selection** (`row-selected`, `row-selected-reading`, `button-selected`, `filter-active`, `nav-active`): region-specific fills that retain legible text. Their accompanying text tokens preserve the distinctions already in the UI.
- **Provider amber** (`provider`, `provider-text`): unconnected status, always paired with the explicit “AI chưa kết nối” label.

### Neutral

- **Green charcoal** (`bg`): library and workspace ground.
- **Deep green rail** (`rail`): navigation; `reader` is the quiet reading ground and `assistant` the question-context surface.
- **Fine green rule** (`line`): structural separators. Field, code, selected-source and error borders have their own observed tokens.
- **Pale green text** (`text`, `reader-text`): working UI and reading prose. `muted` and metadata variants support secondary information.
- **Recessed field tones** (`search`, `composer`, `code`): editable question, search and code regions remain distinct from their surrounding panel.

### State colors

`row-reading` and `row-hover` distinguish reading and hover from source selection. `stale-text` marks a changed revision with explanatory text. `error`, `error-line` and `error-text` carry the readable offline/retry notice. These are semantic states, not additional brand accents.

**The Selection Continuity Rule.** Use amber with explicit checked or selected labels across the source table, reader action and question-source count; color alone is not the source identity.

## Typography

**Body and UI Font:** Arial, Helvetica, sans-serif.
**Label/Mono Font:** ui-monospace, SFMono-Regular, Consolas, monospace.
**Display Font:** None established. Arial is the accepted workhorse UI font for this Operate surface, not an expressive display identity.

### Hierarchy

- **Headline:** `headline` for the library title; its restrained negative tracking does not introduce a hero display scale.
- **Document title and section:** `document-title` and `document-section`; third-level headings are 16px and inherit the reader's line height.
- **Panel title:** `panel-title` for the assistant heading. Supporting UI uses the `ui`, `label` and `compact-action` roles.
- **Body:** `body` for Markdown, capped at 72ch and centered within the reader. It has more line spacing than table metadata.
- **Metadata:** `metadata` for document provenance; `metadata-count` for counters and paths where used. The list path adds a 9px/1.6 treatment, while document and chosen-source revision lines have their own context.
- **Code:** `code`; inline code has a small tinted background, and multiline code uses the bordered block component with horizontal overflow.

The source uses a practical role-based ramp, not a fixed mathematical ratio. Desktop metadata spans 9–11px, compact actions 10–12px, and primary reading text 14px. These small roles are secondary; do not reduce the reader to their scale. Mobile title and field adjustments are documented under Layout.

**The Metadata Separation Rule.** Keep paths, hashes, counts and code in monospace; keep reading prose and working controls in the sans stack.

## Layout

### Primary workspace board

The desktop board uses a 192px workspace rail, a flexible middle region and a 288px file rail. A 76px connected-agent strip spans the middle and file rail. Under it, the central region defaults to equal checklist and agent chat panes, with a 9px draggable divider. Each pane scrolls within its viewport rather than scrolling the desktop. At 1800px and wider the rails are 208px and 308px; from 761–1200px they are 164px and 236px. At 760px and below the workspace becomes a 230px drawer, the agent strip remains horizontally scrollable, and a 46px tab bar selects Công việc, Giao việc or Files.

Keep the five regions in these positions: they are the user's composition, not interchangeable cards. File preview is a tab in the instruction pane, so inspecting a file preserves the instruction draft. A task's arrow transfers its text to the draft; it does not submit it. The active agent is selected through a bordered connection chip or native select, bound to its current identity. The strip says connected rather than inventing busy/idle. The selected Codex chat shows native turn activity, public commentary and actual completion separately from connection status.

The checklist heading uses 23px/600 (21px on compact desktop), area headings 14px/600 and chat tab headings 13px/600. Empty-state titles use 22px/500 or 18px/500; task prose is 13px at 1.6 line height, 14px on mobile. These compact additions use the incumbent Arial stack. Fine separators, muted panels, amber focus and checked states remain the visual grammar; no new visual world or raster art was introduced.

The only selected mobile tab is in the tab sequence; Left/Right wrap, Home/End jump, and each tab controls its named panel. Agent and file controls retain text labels. Capture transitions after they settle; transitional selected colors are not the intended final state.

### Retained Brain library

The retained library is a fixed viewport surface: a 208px rail next to a flexible main region, with a 60px topbar. The remaining work grid pairs a flexible library/reader column with a 320px assistant. The shell uses `100dvh`, a 600px minimum height and contained overflow. The library sits above the reader with a 56% maximum height and 260px minimum height; its table scrolls independently. The reader and assistant have their own overflow regions.

Library padding is 20px 26px 0; reader content is 25px 30px 48px; assistant padding is 26px 21px 20px. The reader toolbar is 48px high. Chosen sources have a 240px maximum-height scrolling region. Spacing is compact and role-specific: small gaps of 4–12px, working-region insets generally 17–30px. There is no universal four-pixel grid or generic card gutter in the code.

| Exact query | Implemented change |
| --- | --- |
| `min-width: 1700px` | Assistant expands to 370px; library side padding becomes 36px, assistant 28px and reader 50px. |
| `max-width: 1100px` and `min-width: 701px` | Rail becomes 176px, assistant 276px; library uses 22px 17px 0, assistant 22px 16px, reader 22px and topbar sides 17px. Date column and illustration badge are hidden. |
| `max-width: 700px` | Rail becomes a fixed 240px drawer; topbar becomes 55px, then a 49px task-tab strip. Only the selected Nguồn, Đọc or Trợ lý surface is visible. The workspace remains `100dvh`; shell minimum height is 500px, body minimum width is 320px. |

Mobile library padding is 23px 17px 0, reader 23px 19px 40px and assistant 24px 23px 20px. The library title becomes 25px, Markdown title 24px, Markdown second heading 18px, assistant heading 20px, chosen-source title 13px and composer text 14px. The table hides the date column and uses 13px 5px cell padding. Search shortcut hint is hidden. Opening a note selects Đọc; source handoff selects Trợ lý. Source selection and the draft are shared across these tabs, not remade per panel.

## Elevation & Depth

There are no box shadows in the implementation. Depth comes from near-dark surface differences, one-pixel separators, inset fields and explicit hover/selection fills. The mobile drawer uses stacking and a translucent black backdrop (`#0008`), not a shadow. Code and notices are bordered in place; panels do not float above the workspace.

**The Tonal Panel Rule.** Separate working regions through dark surface tones and thin borders, without adding drop shadows.

The drawer moves with a transform transition (0.18s ease-out). The refresh icon rotates while loading (1.4s linear, infinite). There are no ornamental entrance animations. Reduced-motion preference removes animations and transitions and restores automatic scroll behavior. These extensions live in the sidecar, not the YAML token groups.

## Shapes

Rectangular panels and table rows establish the structure. Smaller controls soften locally: `compact-control` for small actions and filters, `control` for navigation/status/notice treatments, and `field` for search, textarea and code blocks. Inline code and illustration badges use the smaller radius tokens. Do not convert the rows into rounded cards; the selection field belongs to the table geometry.

Controls and metadata use Lucide line icons rendered as SVG, not Unicode glyph substitutions. Native source checkboxes are 14px square with an accent color. The sidecar preserves representative line icons as inline SVG and keeps interactive names in HTML.

## Components

### Buttons

Compact and task-specific. Reader source actions use `button-small` and `button-small-selected`, carrying their label and check/link icon. Icon actions use a transparent default, `button-icon-hover`, and a minimum 32px target; selected-source removal and provider-settings controls reduce the target to 24px in their compact rows. These are observed dimensions, not a new universal accessibility target.

The send control uses `button-send-disabled`, a one-pixel state border and a not-allowed cursor. It is disabled because AI is unconnected; no enabled primary-send variant exists to document. No speculative enabled, hover or active state should be inherited from this placeholder.

This disabled send control belongs to the retained source-AI library. The workspace's separate **Gửi tin nhắn** button is enabled only with a freshly bound agent, non-empty text and no pending or uncertain send. Its enabled fill is incumbent amber with dark ink; disabled uses the existing muted green. Instruction receipts state acceptance explicitly and never present it as task completion. Checklist state is app-local and its footer distinguishes it from external ticket statuses.

### Chips and filters

Category filters are real buttons with `aria-pressed`, transparent default, `filter-hover` and the selected `filter-active` fill. They use compact text and do not adopt pill shapes. The provider status is a compact rectangular capsule with a dot, literal unconnected label and a settings action. The illustration badge labels fixture data rather than claiming provenance for private notes.

### Cards and containers

Task panels use tonal depth and dividing rules. The code block is a bordered, gently rounded container with 17px padding on desktop and 13px on mobile. It preserves whitespace, scrolls horizontally and is keyboard-focusable. Markdown blocks remain reading content; no generic elevated card abstraction is established. The configuration disclosure uses the small-action surface tone with 14px padding and the field radius.

### Inputs and focus

The search field is at least 43px high, with a one-pixel border, 12px horizontal inset and a 13px desktop input. Its `focus-within` state changes the border to amber; the inner input suppresses its outline. Other buttons, input controls, textareas, links and code blocks use a two-pixel `focus` outline with a three-pixel offset on `:focus-visible`.

The question textarea is 100px high, vertically resizable between 80px and 220px, with 12px text at 1.65 line height on desktop and 14px on mobile. Draft length is displayed against the 4000-character limit, with tab-local retention explicitly labeled. Source handoff focuses the programmatically focusable source heading and scrolls it into view; that heading has a two-pixel focus outline offset by six pixels.

Ctrl/Cmd+K selects the sources view and focuses search after the pane switch. Escape closes the navigation drawer and configuration disclosure. Mobile task tabs use `role=tab`, `aria-selected` and roving tabindex: Left/Right cycle through the three tabs; Home/End select the first/last tab. These keys update both the selected view and keyboard focus.

### Navigation

A left rail groups note folders and exposes a single active selection with `nav-item-active`; the hover variant lightens the surface and text. Counts use monospace. Mobile replaces the persistent rail with the drawer and a backdrop close action. The three task tabs switch workspace visibility; the assistant tab shows a selected-source count when nonzero.

### Selected-source continuity

This is the signature component relationship. Table selection, current reading and combined reading/selection have separate fills. Checkbox, reader button and question-source tray refer to the same selected note. The tray shows its title and shortened revision, allows removal or reopening, and exposes an explicit stale-source message when needed. Selection is capped at eight. The source-heading count and handoff focus make the destination visible on desktop and mobile.

### Empty, unconnected and recovery states

Library, reader and selected-source empty states explain the next useful action without invented content. Unconnected AI is stated before the composer and again alongside the disabled send action. The error notice carries a visible retry action; the offline capture names the unavailable note service, its local startup command and port. Stale sources offer a new-version read instead of silently presenting the previous revision as current. Functional note/search/reader/selection controls remain distinct from the unimplemented AI response capability.

## Do's and Don'ts

### Do:

- **Do** carry the selected note title, revision and selection state between library, reader and assistant.
- **Do** keep dark as the default, and use the existing green-charcoal surfaces with restrained amber states.
- **Do** keep a visible focus indicator, a labeled control and a concrete destination for a source handoff.
- **Do** preserve selected sources and the question draft while changing the mobile task tab.
- **Do** distinguish actual note content, labeled illustration data, unconnected AI and stale source revisions.
- **Do** let the note reader and code blocks scroll independently inside the available viewport.

### Don't:

- **Don't** turn the developer brief into a fake terminal, decorative neon or fabricated metrics.
- **Don't** present the disabled send control as an available AI action or invent a provider/model choice.
- **Don't** use source-category or revision metadata as a decorative heading pattern on unrelated surfaces.
- **Don't** apply monospace to all prose or treat Arial as a distinctive brand display face.
- **Don't** replace the current tonal depth with decorative shadows or floating cards.
- **Don't** treat the superseded light concept sketch as color authority.

Documentation evidence: [App.tsx](src/App.tsx), [styles.css](src/styles.css), all five existing desktop/mobile/offline captures in [.impeccable/review](.impeccable/review/), and the scoped [ship verdict](.impeccable/review/verdict-pass.md). The review accepted Arial for working UI; it is not promoted into an expressive display rule. Decorative brand microcopy is not canonized as a reusable eyebrow component. This documentation does not add a new UI audit or claim fresh browser validation.

### Native Codex chat extension — 10 November 2026

The chat connection line sits above the independent conversation scroller. Public messages use fine separators, a small author label and the incumbent sans prose; agent replies render safe Markdown and horizontally scrolling code. Public commentary carries a progress label. The bottom composer remains visible with agent selection, draft, character count, Ctrl+Enter hint and amber send. No new palette, raster artwork, display font or panel topology is introduced.

A bordered tonal activity row carries a Lucide spinner, the native thinking/working/responding label, elapsed time and an explicit source description. Reduced motion removes spin; text and elapsed state remain. Private reasoning is never rendered. Completed, interrupted, missing reply and disconnected states have distinct text; retry reconnects the read stream and never resubmits a prompt. A native session change requires explicit reselection.

Evidence: synthetic desktop/mobile thinking and answer captures `codex-*.png` in `.impeccable/review/` and actual WebKit smoke at `.runtime/desktop-smoke/native-window.png`. Incumbent Arial and type/color detector advisories are preserved; this ordinary extension does not repair unrelated design-system drift. The retained library source-AI remains unconnected independently of the working native agent chat.

### Pane resizing and field focus — 10 November 2026

User refinement reference: `https://capture.avada.io/i/Zmug4QPQxAnS`. The task field owns a continuous amber focus border/outline around its complete rounded frame; its inner input suppresses the separate focus outline. Other controls retain visible keyboard focus.

A 9px separator with a centered grip sits between checklist and chat. Its thin rule carries the former pane boundary. Hover, keyboard focus and dragging emphasize the grip in incumbent amber. Pointer capture retains the gesture outside the grip; release or loss of capture restores text selection. The chat stays mounted while resizing. Keyboard arrows adjust 1 percentage point (Shift: 10); Home/End choose the available limits; Enter or double-click resets to equal preference.

Ratios are clamped to keep 280px for checklist and 320px for chat where space permits, with an overall 25–75 percent range. Below 600px of combined pane space the divider is inactive and the default is equal; mobile hides it and retains tabs. ResizeObserver adapts bounds as the window changes. Ratio is window state, not a persisted preference or an agent command. No new tokens or visual world are introduced.

### Checklist delete action — 10 November 2026

The task row ends with a quiet Lucide Trash2 button immediately before the existing task-to-chat arrow, matching reference `https://capture.avada.io/i/k0YZwFY8LdiF`. It remains visible without hovering, has an explicit task-specific accessible name and tooltip, and uses the incumbent warm error colors on hover/focus. The desktop target is 32px and mobile is 40px; long task text wraps alongside the actions. Pending task updates disable deletion.

Deletion waits for the server result before removing a row; failure retains it with an error explaining that the trash button retries deletion. Its separate Tải lại checklist control only refreshes the list and clears the error; it never claims to retry deletion. Success updates counts and announces completion. Keyboard focus goes to the neighboring delete action, or the add-task field when no visible row remains. This is an explicit per-task user action, not a bulk clear or agent command. Existing palette, panel topology, resizing and native chat remain unchanged.

### Session identity and native composer controls — 10 November 2026

References: `s1l4IFt4gGmF` adds Edit to the agent context menu; `y7qaXtU3zxZq` pins context above the composer and permission/model/Fast below the textarea. The five-region board and incumbent green/amber Arial system remain.

An agent chip has a distinct pencil action at its trailing edge; right-click or Shift+F10 opens a one-item Edit menu. A compact anchored rename editor owns a label, text field, Save/Cancel, Escape/outside dismissal, saving and inline error. It avoids a nested button and preserves native selection/context. Names are explicit display metadata, never routing identity.

The fixed context strip sits between the conversation scroller and composer, carrying native used/total tokens in mono and a restrained native progress element. Unknown/reset samples are literal text; disconnection labels the retained last sample. Compact permission/model/speed selects form the left side of the composer footer while Send stays at the right. At narrow widths controls wrap while the character count/shortcut moves to the next row. All controls keep labels, task-specific accessible names and amber focus.

Observed current settings remain separate from pending requests. Native busy/disconnected or unsupported states disable changes; accepted-but-unconfirmed requests display progress and recovery, never a fabricated applied state. Permission prompts remain under the native client's approval mechanism; the app does not answer them. No palette/type tokens or decorative raster assets were added.

### Unified composer refinement — 16 November 2026
Reference tTp3ATeIRcWJ authorizes removing the two permanent chat/connection header rows and separate command input. One textarea owns chat and slash suggestions, with selection separate from execution. Context remains above it, compact native Gửi tới select and connection disclosure share the toolbar, and permissions/model/Fast/Send remain below. Connection details expand within toolbar flow so model/session text can wrap and be selected without viewport clipping. Compact chat/file navigation appears only when a file is open. At1024px and below the existing workspace drawer and task/chat/file tabs replace cramped multi-column panes; CSS and App compact semantics share that breakpoint. Existing colors, typography and tokens remain unchanged. Draft, binding, receipt and recovery behavior stay authoritative; fixture/GTK screenshots do not establish adoption by an already-open desktop reader.

### Color authority — 16 November 2026
User reference ggw3sKxfi8J2 supersedes the former green/amber palette only. Canvas/reader #111315, rails #1a1a1a, raised #252728, selection #2c2e2f, working text #d4d4d4/#b0b0b0, cyan accent #63b3df and focus #6dc7ff. Semantic success/warning/error remain green/gold/red with their existing labels. Historical captures retain the previous colors; current frontmatter is color authority. Layout, typography, geometry, icon shapes, motion, breakpoints and behavior are locked and unchanged.


### Navigation layout authority — 25 November 2026
User reference pEOg1miSTu2x replaces the header agent strip with the chosen parent folder’s child workspaces, and limits the left rail to parent folders/projects. Keep the existing gray/cyan world, five regions, composer and source/binding guards. Parent browsing is presentation-only; explicit permitted child selection changes scope. Agent selection remains in the composer; a child-to-agent dropdown is deferred. Existing agent/session data and backend controls are retained. Narrow headers scroll to the active child, and foreign children disclose metadata without acquiring content/action authority.


### Workspace agent dropdown — 25 November 2026
The user reference ZjrkJuDeie7k adds a compact agent listbox trigger immediately beneath each permitted child workspace name. It is a sibling control, never nested in the workspace/remove buttons. Keep the parent rail and gray/cyan world. Metadata-only children cannot fetch agents; opening a menu is read-only, and explicit option choice alone transfers to the verified workspace/agent. Composer selection and scoped drafts stay in sync. Accessible portal menus stay within the viewport, report unknown/loading/empty/offline/stale/error honestly, and never infer idle or native send permission.
