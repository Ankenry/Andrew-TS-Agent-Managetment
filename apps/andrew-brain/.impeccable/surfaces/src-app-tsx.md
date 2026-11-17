---
version: 1
slug: "src-app-tsx"
primary_target: "src/App.tsx"
related_targets: ["src/workspace.css","src/BrainLibrary.tsx","src/NativeCodexChat.tsx","src/ResizablePanes.tsx","src/AgentPicker.tsx","src/CodexControls.tsx"]
---

# Workspace điều phối cá nhân

Mode: Operate. Preserve the existing green-charcoal and amber identity. User-pinned layout: https://capture.avada.io/i/g4MUCONkt8Ra (10/11/2026).

## Direction contract

THESIS: A personal workspace with tasks beside agent instructions and files in reach.

OWN-WORLD: Existing dark green panels, amber selection, thin dividers, sans working text and monospace paths. Extend the existing identity without new decoration.

STORY: Choose the workspace, see verified agent connections, maintain a local checklist, chat with the selected native Codex agent and see its public reply/activity, and inspect project files. Preserve the original Brain library as a secondary view.

FIRST VIEWPORT: A narrow workspace rail at left; agent strip across the top; two central columns for checklist and agent chat, initially equal with a draggable separator; a folder/file tree at the far right. On small screens use task/chat/file tabs and a workspace drawer. Signature interaction: a checklist item can move into the instruction draft while the selected file stays visible.

FORM: The user's annotated five-region reference is the composition authority; code-led implementation, seed: none (unavailable). No invented agents, messages, tasks or completion status.

FINISH: unreviewed and undocumented is unfinished; this build ends with the finish review, the verdict, DESIGN.md, and every shipping raster carrying its provenance

## Boundaries

Project files and the personal Brain stay read-only. Checklist state is app-local. No automatic agent prompts, startup, hidden delegation or merchant actions. The user-selected Codex chat streams only public messages/activity from its verified native session; private reasoning, system/developer messages and tool logs stay excluded. Explicit instruction submission must bind a fresh terminal identity to the selected workspace and report acceptance separately from completion. Screenshots use synthetic fixtures only.

## Scoped refinement — 10/11/2026

Reference `https://capture.avada.io/i/Zmug4QPQxAnS`: make the task field focus frame match its complete boundary, and permit left/right resizing between checklist and chat. Preserve the five-region composition, palette, native chat binding and checklist data. The separator supports pointer and keyboard input, clamps pane widths on smaller desktop windows and is hidden on mobile. No transcript or model request is triggered by resizing.

## Task deletion — 10/11/2026

Reference `https://capture.avada.io/i/k0YZwFY8LdiF`: add a visible task delete button beside the task-to-chat action at the row's right edge. Operate extension using existing Lucide icons, focus and error colors. Delete only after an explicit user click and successful local API response; retain the row on error, update counts and announce success, preserve keyboard focus. No real user task is deleted during testing.

## Session controls — 10/11/2026

Pinned references: `https://capture.avada.io/i/s1l4IFt4gGmF` and `https://capture.avada.io/i/y7qaXtU3zxZq`. Add Edit/pencil for the agent display name synchronized to Orca. Context used/total belongs between conversation and composer. Permission, model and Fast controls belong below the textarea next to Send and wrap on mobile. Preserve current native session, draft, public activity and panel layout. Controls send only explicit typed choices; observe actual settings and pending confirmation, never infer success from input acceptance. Native approval UI is handled by the user, never auto-confirmed by the bridge. No real agent settings are changed for tests.


### Refinement 2026-11-11 — Enter + shortcut bar
Preserve incumbent dark/amber Operate Workspace and all controls. Command bar immediately after Context and before Agent select, matching W4sXGJJnKKu9. Enter sends, Shift+Enter newline; IME/menu cannot submit. Six bounded commands: status/pwd timestamped READ metadata, model/permissions focus existing controls, mcp/skills explicit native UI in Orca. Pending delivery is separate truthful guidance, not an assistant answer or fabricated completion. Unknown slash retains draft. No direct tool invocation, fake quota, or provider change. Synthetic test sessions only. DESIGN.md/design.json remain authority; behavioral extension only.


### Refinement 2026-11-11 — uncertain delivery and Orca workspaces
Preserve incumbent Operate composition. A pending input receipt is a static explanation/reconcile action, not endless thinking or a success marker; keep unsent/edited draft. Native stage/receipt source and time remain truthful. Rail gains real Orca instance cards and a small inline name form at the user-marked position; instance IDs isolate same-path workspaces. Removal visibly unavailable when the native API lacks an atomic no-session guard; never simulate removal. Keep existing UI controls and mobile navigation. Fixture-only captures, no live agent probes, provider/account changes or new design world. DESIGN/token authority preserved.


### Refinement 2026-11-11 — manual legacy recovery and native close-all consent
The confirmed scope replaces empty-only removal with explicit native close-all consent. Keep the dark/amber Operate world. Root/coordinator and unresolved requests remain protected. Modal must name exact instance/path, inventory uncertainty, running-task interruption, and native tabs/PTY scrollback/host-browser cleanup; name entry and two unticked consents precede the action. Entry removal and complete session closure are separate outcomes. Legacy /status recovery is a manual, append-only release of a wrongly expected AI turn, never fake completion or resend. Keep draft and expose orphaned-draft copy. Ordinary refinement; no new direction/comp and preserve DESIGN authority. Fixtures only; no real deletion/recovery/probe by the worker.


### Refinement 2026-11-12 — Orca-reported activity on each agent tab
User reference xRL4VxPndNik pins the indicator beside each card name. Preserve Operate dark/amber composition, pencil actions, selection and drafts. Fixed 14px icon slot and stable card width; multiple/unselected tabs update without opening conversation. Only normalized working spins. Idle uses a static circle, not completion check; permission/wait/failure/stale/unknown/offline are static with visible labels, tooltip/ARIA and query time. Motion reduction keeps text. Source is Orca-reported status (native title fallback acknowledged), not direct reasoning/provenance or delivery proof. One bounded shared read feed, scope/incarnation fences, stale expiry and hidden-view cleanup. DESIGN/design.json preserved; fixture screenshots only.


### Refinement 2026-11-12 — resumed legacy /status recovery
Reference aHL3qvnqW9sC targets the disabled Send button. Preserve the existing Operate world, composer and draft. Explain that the historical /status belongs to an earlier Orca incarnation of the same native session; expand old/current IDs on demand. Distinct actionable version/identity/busy reasons precede explicit consent. Only confirmed append-only resolution releases this old pending gate; show the readback without claiming completion or sending a draft. Keep unknown/permission/race guards. Synthetic desktop/mobile captures cover blocked, proof, consent and enabled Send. Ordinary extension; no new direction, tokens or DESIGN rewrite.

### Refinement candidate — 16/11/2026 (tTp3ATeIRcWJ)
Operate refinement giữ dark green/amber. User yêu cầu bỏ hai hàng thường trực Giao việc cho agent / Codex local qua Orca; chat/file navigation chỉ xuất hiện khi có file preview. Connection/model/full session identity chuyển vào disclosure accessible cạnh compact Gửi tới native select. Một textarea cho chat và sáu slash commands; menu portal tránh clip, Enter chọn rồi Enter tiếp thực hiện, IME/ShiftEnter/repeat giữ semantics cũ. READ status/pwd giữ source/time/unknown và được đọc khi normal chat pending nếu catalog cho phép; model/permissions chỉ focus, mcp/skills giữ native consent/ledger. Unknown/multiline không fallback chat. Lệnh lỗi, menu/agent/workspace switch không làm mất draft. Không thêm native tools hoặc quyền.
Context vẫn trên composer; controls/footer/activity/resize/recovery/workspaces giữ. Source scope App, NativeCodexChat, CommandBar, workspace.css; không đổi backend hoặc runtime resolver. Source candidate và fixture chưa đồng nghĩa desktop live adopt; mọi userwindow/draft giữ nguyên, chưa close/reload. Ticket Analystic STOP.

### Unified composer refinement — 16 November 2026
Reference tTp3ATeIRcWJ authorizes removing the two permanent chat/connection header rows and separate command input. One textarea owns chat and slash suggestions, with selection separate from execution. Context remains above it, compact native Gửi tới select and connection disclosure share the toolbar, and permissions/model/Fast/Send remain below. Connection details expand within toolbar flow so model/session text can wrap and be selected without viewport clipping. Compact chat/file navigation appears only when a file is open. At1024px and below the existing workspace drawer and task/chat/file tabs replace cramped multi-column panes; CSS and App compact semantics share that breakpoint. Existing colors, typography and tokens remain unchanged. Draft, binding, receipt and recovery behavior stay authoritative; fixture/GTK screenshots do not establish adoption by an already-open desktop reader.

### Local project catalog — candidate 16/11/2026
Sidebar hiển thị hierarchy Project→workspace từ Orca metadata, giữ rootchild riêng và tên native; sortOrder giảm dần khi đủ rank, không tự gọi thứtự unknown là parity. `discovery` là additiveprojection độc lập với `.items` actionable cùng AndrewTS Tools. BaIDs hiện có/default462184a9/registry giữ nguyên; không routing theo tên. Ngoài scope chỉ disclosure text (path/host/fullID/instance), không chuyển selectedworkspace hoặc request agent/file/chat/intent/state. Backendguards không thay.
Helper `orca-catalog-discovery.mjs` dùng sharedresolver đãverify,2RPC bounded local repo.list/worktree.list,500workspace/100repo cap,timeout5s,coalesced TTL5s và explicitrefresh rate1s. Cache/runtimeidentity fence; failed refresh giữ bảntrước cóstale label/source/querytime,partial/truncated/omittedhost khôngfakecomplete. Projectcount/workspacecount từprojection; countunknown không0giả. API GET không bootstrap/sync/write. UIpartialcatalog giữ actionableitems riêng; stale response cógeneration fence đãcó ởApp, không ghi registry hoặc orphan draft bởi ngoại scope.
Read-only metadata parity không phải quyền điều khiển project khác. External content/actions cần scope riêng; task này không mởfile/agent/chat ngoài root. TicketAnalystic STOP. Candidate!=runtime, deploymentreadback ghi riêng.

### Color-only refinement — 16/11/2026
Reference ggw3sKxfi8J2 replaces green/amber with neutral black/gray surfaces and restrained cyan accent. Canvas #111315; rail #1a1a1a; raised/selected #252728/#2c2e2f; text #d4d4d4/#b0b0b0; accent/focus #63b3df/#6dc7ff. Warning/error/success keep distinct labeled semantic colors. Layout/DOM/typography/spacing/geometry/icon shape/motion/breakpoints/behavior are locked; no new toggle. CSS color literals only; source TSX, native binding, data, registry, receipts and all server modules remain unchanged. No userwindow reload or service restart; runtime readback documented after publish.

### Checklist task details — candidate 16/11/2026
Enter hoặc nút thêm ở inline title mở dialog, không ghi task theo keystroke. Popup có title prefilled/editable/required(1–500 ký tự trim), miêu tả multiline optional(4.000), priority low/normal/high/urgent(defaultnormal); Cancel trái/Add phải/X trênphải, Escape và focus trap/restore. Enter trong description xuống dòng, title Enter/IME không tạo task. Chỉ nút Add explicit gọi save; pending chốngdouble, error giữfields. Cancel/X/Escape khôngAPI, inline title và draftdetails theo workspace giữ.
New reader GETworkspace taskFeatures.version2; POST /api/workspace/tasks/create yêu cầu version2/fullworkspace/requestUUID+intent/Origin. Servervalidate, atomicstate lock, hash exactnormalizedpayload+scope và durable taskCreateRequests ledger; duplicate cùngID trảsame task, changedpayload409, removedtask khôngresurrect. GET tasks/create-status chỉread. Lostresponse khôngautoreplay; Kiểm tra kết quả trước, khi chưa córeceipt thì user cóthể explicitAdd cùngUUID. Request/payload tạm lưu sessionStorage scoped fullworkspace đểreload khôngtạorequestmới; storagefailed blocktrướcsend. Invalid/misbound persisted draft failclosed giữraw, không âmthầmbỏUUID.
Taskdata additive title/description/priority. GETprojection legacytext→title/descriptionempty/normal, khôngrewrite data. ExistingIDs/done/custommetadata/order giữ; tick chỉđổi done. Oldreader baseline thực đãtest tick+legacytitleadd khôngstripnewfields hoặc ledger. UIv2 nóiunsupported khioldreader thiếucapability; dedicated create route trênoldreader405 khôngsavepartialfields. OldUI vẫn tạo legacytitle-only task, newUI đọcdefaultnormal. Khôngedit/sort/sync/AI/Helpdesk action mới; task-to-chat chỉ điền draft(title+description+non-normalpriority), khôngautosend.
Scopeserverintent/fullworkspace guard giữ. Popup rowbadge darkgray/cyan + goldhigh/redurgent, textlabels không chỉmàu. Production taskstate chưa đượccreate/delete trongnghiệmthu; testfixture/mockonly. Rollout backend cần approval đãcó tốiđa1Brainrestart sau snapshot/writeidle; desktopstage khôngclose/reload userwindow. Candidate!=loadedruntime. TicketAnalysticSTOP.

### File rail toggle — candidate16/11/2026
References0WokPfTUNuBB/WdIHXl5dFt6N. Desktop “Ẩn cột file” besideFolder&file heading/count; when hidden, “Hiện cột file” remains in top agenttoolbar. LucidePanelRightClose/Open, title/ARIA labels and aria-expanded/controls; focus transfers to the matching visible button. State is window-local/defaultvisible, no DB/settings/native Orca layout actions.
File aside/tree remain mounted. CSS zeroes the third grid track only on desktop; existing ResizeObserver clamps checklist/chat widths while retaining preferred ratio. Search,expandedtree,scroll,selectedfile/preview and chatdraft/session stay; toggle does not change fetch dependencies or remountchat/SSE. Scroll saved/restored throughref+layout effect. At<=1024px mobile Files tab still openspanel regardlessdesktop preference; keyboard crossing transfersfiletogglefocus toFiles tab. CtrlK ondesktop revealsfilepanel beforefocusingsearch. No automaticfile/agentselection or allowlist changes.
Palette xámđen/cyan, all other controls/taskdialog/native receipts remain. Scope App/workspaceCSS onlyplusbehavior test/docs, no backendrestart. Installeddiststage is not loadeddesktop adoption; neverclose/reload draftwindow. TicketAnalysticSTOP.

## Durable request recovery refinement — 2026-11-16
Operate; incumbent gray/cyan world and layout locked. Recovery is an inline disclosure beside the existing receipt, with source/time, identity details, explicit consent and a release-wait button; no new modal. Outcome and wait release are separate. Draft survives errors, unknown response, target switch and later identical text. No premature success label or active native probe. Old backend without requestFeatures.version1 disables send with an actionable notice; staged payload is not loaded desktop adoption. Browser synthetic desktop/mobile evidence in durable-*.png; real acceptance pending coordinated idle target.

### Readiness and exact readback review
Unknown is distinct from idle. Unknown-source heading/Send/controls stay unready with preserved draft; the notice must not claim the request was never sent. Exact request projection updates outbox outside recent100 without clearing a new identical draft. Keep the existing compact gray/cyan layout. Rollout HOLD and coordinated real test remain pending.

### Storage failure UX — P2
Preserve the submitted draft and last committed checklist. Capacity and commit-uncertain notices describe persistence, not model completion or network state. Disable new native writes on known journal failure; read-only commands remain separate. A transport receipt already accepted must not become a rejected outbox item merely because later readback failed. Keep current layout/tokens.
