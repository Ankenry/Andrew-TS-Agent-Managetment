# Andrew Brain — workspace ngoài được cho phép và Antigravity

## Phạm vi — candidate 21/11/2026

Theo yêu cầu “Hãy đồng bộ cho tôi, để tôi mở app cũng có thể điều khiển agent đó”, app có thêm quyền **chọn và đọc file** của đúng project AI Gen Video / workspace Khởi nghiệp. App root và kho Brain vẫn thuộc Andrew TS Tools; không đổi registry gốc, worktree lineage hoặc folder project ngoài.

Khả năng đã triển khai ở source là nhánh an toàn: xem trạng thái native và nút **Mở agent trong Orca**. **Gửi từ app chưa khả dụng** cho Antigravity. Không coi việc agent đang idle là input trống, không có dialog, hay quyền ghi input. Người dùng gửi và xem câu trả lời tại Orca; app chỉ giữ bản nháp, không tự chuyển text hoặc clipboard.

Source/build candidate chưa phải payload đã cài hoặc reader của cửa sổ desktop đang mở. Đợt này không đóng/reload desktop, không restart service, không tạo marker, không Git/push và không gửi prompt thật. Các sửa durable/C5/v5 đang dừng không được triển khai theo feature này.

## Allowlist và identity

`apps/andrew-brain/server/external-workspaces.json` là config local phía server, không có API sửa hoặc nhận path từ HTTP. Version1 hiện chỉ cho phép:

- Repo `6bb478f2-3725-45e9-95d5-c9cdf070c1ed`.
- Native worktree `6bb478f2-3725-45e9-95d5-c9cdf070c1ed::/home/avada/orca/workspaces/AI Gen Video/Khởi-nghiệp`.
- Instance `da6fb855-729e-4da9-a963-c60ef75ff1d2`, canonical path `/home/avada/orca/workspaces/AI Gen Video/Khởi-nghiệp`.
- Engine `antigravity`, terminal `term_0bad0926-9af5-494f-b13e-52e4b3789fc0`, incarnation `657db054-9372-4615-bc2e-ce1facf4dd7b` tại lúc xác minh metadata.

`external-workspaces.mjs` validate exact IDs/instance/engine/path và chỉ nhận một row native local, không hidden/archived. Catalog thiếu/duplicate/truncated hoặc path đổi/symlink thì không cấp row actionable. Không dùng tên, partial path hoặc metadata discovery cache làm quyền. Rebind/recreate/restart agent phải được đối chiếu và cập nhật config có chủ ý; không tự thay bằng agent cùng tên.

`workspace-hub.mjs` giữ provider local cũ và ghép riêng các row ngoài đã xác minh. Discovery hierarchy chỉ quyết định cách trình bày; chỉ allowlist đã match mới cho chọn. Native create/remove vẫn thuộc provider local; external workspace không đi qua native removal handler. Khi scope ngoài biến mất, UI nêu lỗi, giữ draft và không tự chọn workspace/agent khác.

## Luồng chọn, state và đọc file

1. GET `/api/workspaces` trả row actionable có instanceId, scopeKey và external=true, hoặc externalIssue cụ thể. Chưa có selected intent thì không đọc file/agent ngoài. Tên project/workspace hiển thị trong hierarchy và rail; tất cả project khác tiếp tục metadata-only.
2. GET `/api/workspace?workspaceId=...&workspaceInstanceId=...` cần đúng allowlist/native instance. Server cấp intent riêng cho API scope này, root file reader là canonical path được phép. Không thay app root/Brain root hay nhận arbitrary root từ client.
3. State app ngoài dùng `workspaces/<sha256(JSON.stringify([fullWorktreeId,instanceId]))>/state.json` trong thư mục state Andrew Brain. State legacy/default và các same-path workspace cũ giữ nguyên. GET không bootstrap state; chỉ thao tác checklist rõ ràng mới ghi state app, không ghi project ngoài.
4. Mọi request theo intent riêng, và catalog scope được đọc lại. Intent cũ/khác instance không được dùng để đọc file, mở agent hoặc ghi state của scope mới. UI key component, map draft và pending task storage bằng scopeKey gồm full ID/instance; draft chỉ thị còn tách handle/incarnation/worktree. Switch không tái sử dụng chat/native session.
5. `workspace-api.mjs` dùng file reader hiện có: Git ls-files chỉ đọc, lọc loại file và secret/private/runtime/dependencies; file preview phải thuộc danh sách, không traversal/symlink, tối đa256KiB, UTF-8 hợp lệ, kiểm FD/path. Target source không có endpoint ghi. Checklist vẫn là state app, không đổi Git target.

## Antigravity: metadata và navigation

`orca-adapter.mjs` giữ toàn bộ diff Codex/readiness đang có, chỉ export adapter riêng từ `external-agent.mjs`. Adapter ngoài không có `send`, `prepareConversation`, rename, settings hoặc transcript reader. Không gọi `terminal.read`, không parse output/footer, không thu thập reasoning/tool logs, không đoán native session ID, không broaden bộ lọc Codex.

`terminal.list` luôn có includePreview=false, giới hạn đúng handle và yêu cầu PTY liveness. Match lại full worktree/path/engine/incarnation; missing, rebound hoặc disconnected được hiện rõ. Feed activity dùng `terminal.agentStatus` với expectedIncarnationId, bounded cycle/freshness hiện có; chỉ whitelist lifecycle metadata. Idle, interrupted, working, permission, unknown, stale và disconnected là nhãn riêng. Không biến trạng thái thành biên nhận gửi/AI hoàn thành. Header ngoài nói “Mở agent trong Orca”, không giữ count “6 đã kết nối” của project khác.

Click **Mở agent trong Orca** gửi POST `/api/workspace/agents/open` với Origin/intent, confirm=true và full binding đóng băng trong UI. Server đối chiếu allowlist/native workspace, engine, handle và incarnation trước navigation. Chỉ phiên Orca1.4.263 có native focus contract đã kiểm tra được mở; version khác giữ đọc metadata nhưng khóa navigation với lý do. Runtime source identity được kiểm lại; `terminal.focus` nhận expectedIncarnationId và navigation=host, sau đó inventory được đối chiếu. Đây chỉ là đổi tab/window native, không gửi draft, Enter, interrupt, tạo agent hay thay model/mode/account/quyền. Mất response không tự lặp thao tác. Late response không ghi vào draft/notice của workspace mới.

Backend POST commands ở adapter ngoài từ chối409 ANTIGRAVITY_SEND_UNAVAILABLE trước dispatch; không chỉ khóa nút trên UI. Không dùng generic ACK, consent boolean hoặc idle làm cách bypass. Bản nháp vẫn sửa được, Enter chỉ xuống dòng; nút Send disabled và tooltip nêu rõ bước tiếp theo.

## Giới hạn native và bàn giao

Đã kiểm source của Orca1.4.263 ở `out/cli/terminals/terminal-send.js`, `specs/terminal-send.js`, `shared/rpc-contract/terminal/terminal-unary-params.js` và focus handler. Public CLI terminal.send nhận handle/text/Enter nhưng không expose full workspace/engine/empty-composer precondition. Native schema có expectedIncarnationId và requireAgentStatus=sendable, nhưng chưa có bằng chứng bảo vệ nguyên tử input trống/dialog/draft cùng engine/workspace. Không gửi probe để suy khả năng. Vì vậy **không triển khai Antigravity Send** bằng đường PTY này.

Các khả năng agent-session structured của Orca không tự chứng minh một session ID/map public final cho PTY Antigravity đang mở. Không launch/convert/restart/replace agent để có protocol khác. Chưa có contract được xác minh chỉ trả user-facing final messages cho đúng handle này; xem response vẫn ở Orca. Muốn Send trong app cần một native API/protocol đã xác minh cho chính agent đang mở, exact binding và input ownership/dialog/draft an toàn; cần review/acceptance riêng, không bật bằng chỉnh version hoặc tắt guard.

## Kiểm chứng và adoption

`tests/external-workspaces.test.mjs` cùng fixture riêng kiểm allowlist/config, file/secret/symlink/traversal, per-instance state/intent, recreate same ID, default legacy bytes, navigation-only, wrong workspace/instance/engine/incarnation, offline/truncated/version, Origin và no Send/no transcript. Regression liên quan: workspace-hub và agent-activity.

`tests/external-workspaces.browser.mjs` chạy Chromium cô lập, desktop1440/mobile390, metadata project/agent, trạng thái idle/working/interrupted/offline, keyboard/ARIA, Send disabled/Enter không dispatch, giữ draft hai workspace, stale click và late navigation response. Mọi focus đều mock; không mở target thật. Build ở `.runtime/external-workspaces-dist`, không đè dist đang dùng. Detector chạy đúng một lần sau khi chốt UI; screenshots là synthetic, không phải ảnh cửa sổ GTK thật.

Artifacts và exact pins: `runtime/agent-artifacts/external-antigravity-20261121/`. Trước/sau giữ target Git status/index, source dirty và untracked cũ; không target source writes. Chưa copy payload installed hoặc reload reader. Lần adoption sau phải chọn đúng dependency closure/config và đối chiếu baseline, giữ/sao lưu mọi draft mới theo cách riêng đã duyệt trước bất kỳ close/reload; phê duyệt đóng cũ không được tái sử dụng. Không đưa shared durable/C5 candidate đang dừng vào một rollout nhỏ mà không review riêng.

## Thay đổi

- 21/11/2026: Source candidate cho exact external workspace, isolated state/draft và Antigravity metadata/navigation-only; Send và response reader chưa được mở.
