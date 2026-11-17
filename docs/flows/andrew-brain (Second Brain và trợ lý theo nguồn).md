# Andrew Brain — Second Brain và trợ lý theo nguồn

## Trạng thái hiện tại — 10/11/2026

Andrew Brain có cửa sổ GTK/WebKit riêng mở từ icon desktop và bản web local tại `http://127.0.0.1:5191/`. Workspace chính gồm rail trái, thanh agent trên, checklist và chat giữa, folder/file phải; Thư viện Brain giữ luồng ghi chú phía dưới. Checklist lưu riêng, Brain và source project chỉ đọc. Chat Workspace dùng đúng phiên Codex local đang chạy trong Orca; trợ lý AI theo nguồn của Thư viện Brain vẫn chưa kết nối.

## Luồng Workspace, chat và co giãn pane — 10/11/2026

1. `src/App.tsx` đọc GET `/api/workspace` để lấy checklist, file được phép và metadata Orca trong đúng workspace. Không tự gửi prompt khi mở app/chọn agent.
2. Focus ô Thêm công việc dùng viền amber liên tục quanh toàn bộ form, gồm icon và nút thêm. Input bên trong không có vòng outline riêng; keyboard focus vẫn hiện trên khung cha.
3. `src/ResizablePanes.tsx` giữ nguyên hai section checklist và chat, đặt separator 9px ở giữa. Kéo trái/phải bằng pointer capture để thay đổi tỷ lệ, không remount chat hay gọi API agent. Thả chuột hoặc mất capture thì dừng kéo.
4. Separator nhận Tab và có role/label/giá trị cho assistive technology. ←/→ đổi 1 điểm phần trăm, Shift đổi 10, Home/End tới giới hạn, Enter hoặc double-click đặt về tỷ lệ đều trong giới hạn hiện tại. Tỷ lệ chỉ nằm trong state cửa sổ.
5. ResizeObserver cập nhật giới hạn khi cửa sổ đổi kích thước: checklist ít nhất 280px và chat 320px khi tổng phần pane đủ 600px; giới hạn chung 25–75%. Khi không đủ chỗ, giữ tỷ lệ đều và khóa kéo. Mobile 760px trở xuống ẩn separator, dùng các tab Công việc/Giao việc/Files như trước.
6. Checklist POST `/api/workspace/tasks` thêm/đánh dấu task; DELETE cùng route nhận JSON `{id}` xóa đúng task sau khi người dùng bấm thùng rác bên cạnh nút đưa vào chat. Cả hai cần cùng Origin, JSON và intent; backend khóa/ghi nguyên tử, DELETE idempotent khi retry sau mất response, chỉ thay mảng tasks và giữ chat metadata. UI chờ kết quả rồi bỏ dòng/cập nhật đếm/thông báo; lỗi giữ task và chỉ rõ bấm thùng rác để thử xóa lại. Nút Tải lại checklist chỉ refresh và xóa lỗi hiển thị, không tự retry DELETE; pending khóa thao tác. Focus bàn phím chuyển sang task lân cận hoặc ô thêm việc. Chỉ cập nhật state app. Duyệt file GET `/api/workspace/file` giữ allowlist, chặn symlink/secrets và không ghi source.
7. Chọn agent mở `/api/workspace/chat` và stream `/api/workspace/chat/events` với intent. Bridge kiểm terminal handle, incarnation, workspace và native Codex session của process đang chạy. Chỉ public user/assistant messages, commentary và activity được đưa vào UI; loại private reasoning/system/developer/tool logs/subagent sessions.
8. Submit rõ ràng gửi qua Orca CLI vào đúng terminal. Chiều nhận đọc structured conversation của chính phiên Codex đó, không khởi tạo provider/harness mới. Request hashes/IDs/status chống gửi trùng qua restart, không sao chép transcript vào workspace state. Mất stream báo hoạt động chưa xác định, dừng thinking/timer; reconnect chỉ đọc tiếp cùng phiên, không gửi lại prompt.

Kiểm chứng refinement dùng fixture riêng: viền focus cha/input, kéo và nhả chuột, giới hạn, keyboard reset, resize desktop và mobile, không gọi agent thật. Các kiểm tra native chat vẫn bao phủ thinking/phản hồi/reconnect. Smoke GTK/WebKit dùng adapter synthetic; screenshots tại `apps/andrew-brain/.impeccable/review/refinement-*.png`.

## Đổi tên và điều khiển cấu hình phiên — 10/11/2026

`AgentPicker.tsx` có chuột phải/Shift+F10 → Edit tên phiên và bút chì. POST `/api/workspace/agents/name` kiểm Origin/intent và đúng live terminal incarnation/workspace, gọi Orca terminal rename qua stdin/in-memory CLI rồi lưu nhãn cục bộ theo binding. Tên không được dùng để chọn agent, native session ID và outbox/bản nháp không đổi khi rename.

`codex-conversation.mjs` lọc thêm metadata token_count cho thanh Context ngay trên composer: last_token_usage.total_tokens/model_context_window, thời gian native sample; compact/model-change xóa mẫu cũ. Unknown và mất nguồn không thành số 0 hoặc tiến độ hoàn thành.

`CodexControls.tsx` đặt ba select quyền/model/tốc độ dưới textarea. GET `/api/workspace/chat/settings` cần intent và verified chat ID/binding; `codex-controls.mjs` kiểm native version/catalog và `codex-runtime.py` chỉ đọc row SQLite trùng ID/cwd/rollout_path, không đọc transcript/private text từ DB. POST cùng route nhận action/value whitelist, request ID và confirm rõ ràng; native turn phải idle và không còn prompt/config chưa đối chiếu. Gửi inline `/model`, `/model --speed=...`, `/permissions ...` qua Orca đúng terminal, không ghi config.toml hoặc resume thread vào harness khác.

Ledger controlRequests giữ ID/digest/action/value/state riêng, không phát lại sau reconnect/restart; GET settings đối chiếu model/quyền với metadata, tier với native event. Pending permission/unconfirmed input khóa gửi chat; người dùng xử lý confirmation native trong Orca rồi tải lại. Nút Đã kiểm tra trong Orca chỉ ghi nhận người dùng đã đối chiếu, không đổi quyền hoặc trả lời native approval.

## Luồng Thư viện Brain được giữ lại

## Mục tiêu và thao tác

Andrew mở thư viện, lọc theo nhóm hoặc cá nhân/ví dụ/template, tìm kiếm tiếng Việt có/không dấu, mở note và chọn tối đa8nguồn. Desktop giữ rail trái, list/search phía trên reader và panel trợ lý bên phải. Mobile chia Nguồn/Đọc/Trợ lý; giữ source selection/draft khi đổi tab. Ctrl/Cmd+K đưa focus về tìm kiếm; Escape đóng danh mục hoặc phần yêu cầu kết nối.

Nút Tải lại nguồn đọc snapshot mới. Khi một note khác hash đang chọn, reader báo nguồn thay đổi và cho Tải bản mới; không âm thầm lấy phiên bản mới làm bằng chứng cũ. Nhãn provider chưa kết nối luôn hiện; phần cấu hình giải thích bước còn thiếu. Draft chỉ lưu tạm trong tab, nút gửi disabled, không có response giả.

## Luồng và file

1. `src/BrainLibrary.tsx`, `src/types.ts` gọi GET `/api/notes` qua cùng origin. Search debounce220ms; mỗi request có AbortController/generation, request cũ khi đổi filter/page bị bỏ.
2. `server/index.mjs` nhận GET, kiểm Host/Origin loopback, gọi `server/brain-reader.mjs`; các phương thức ghi của API ghi chú trả405. Không proxy các endpoint của TS Management hoặc provider.
3. Reader đi qua8folder allowlist của `/home/avada/avada-brain`, bỏ README, dotfiles/private/secrets/credentials/auth/logs/sessions/memories/keys/tokens và symlinks. Frontmatter private/sensitive bị loại. Chỉ đọc file .md tối đa1MiB, lỗi một file làm `complete=false` kèm issues; không cắt source âm thầm.
4. Frontmatter YAML safe parser lấy title/type/tags và warning. YAML lỗi vẫn trả nội dung gốc để đọc. Hash nguyên raw UTF-8, ID theo path, index revision theo các ID/hash. Cursor gắn query/filter/limit/revision; mismatch409.
5. Ví dụ được nhận diện theo marker trong tên hoặc field example. `server/template-origin.json` chỉ chứa path/hash của2guide public và URL/commit template; bytes khớp mới là reference. Không coi mọi Markdown là note cá nhân hay khẳng định tác giả từ category.
6. GET `/api/notes/:id?sourceHash=...` trả body/metadata và wikilinks có target duy nhất trong allowlist. SourceHash khác trả409; thiếu nguồn404. API không nhận arbitrary file path.
7. ReactMarkdown+GFM không rawHTML; URL nguy hiểm không thành link, ảnh từ xa không tự tải. Code giữ nguyên nội dung, có cuộn ngang. Selection giữ ID/path/hash; source khác sau refresh/read được đánh dấu, không trộn câu trả lời giữa note.
8. GET `/api/provider` chỉ trả configured=false và yêu cầu thiết lập. API trợ lý theo nguồn chưa có POST chat hay inference; chat Workspace là luồng riêng ở trên. Không tự training, gửi ticket/Slack/Telegram, dùng Hermes hoặc git sync.

`src/styles.css` giữ dark tokens, density và focus state. Đường chạy thường dùng Node phục vụ `dist/` và `/api` ngay5191; Vite5191/API5190 chỉ còn là lựa chọn development khi đã dừng service riêng này. Config dự án và dependency/lock chỉ trong app. Không sửa root package, web/app, chrome-extension, controller/History/Analytics.

## Dữ liệu và quyền

- Brain là nguồn đọc bên ngoài app, không bulk-copy vào repo. Chỉ local OS user có quyền đọc file; app không tạo account/PIN hoặc mở LAN. Đây không phải sandbox chống toàn bộ process cùng OS user.
- Không source writes, không save note/rename/delete/commit/push. Selection/draft ở React memory, không localStorage/DB. Ngoài artifacts build/test, Workspace ghi checklist và request metadata vào state app riêng, không ghi Brain.
- Fixture mode chỉ trên server test có `BRAIN_FIXTURE=1`; UI gắn “Dữ liệu minh họa”. Captures không dùng notes thật.
- Git history brain giữ main395f784ad16385670e7d98ed30bbe9a777f5ecb3 và backupbranch local-initial-20261105. Luồng đọc Brain không gọi Git; cây file Workspace dùng Git chỉ đọc để liệt kê source.
- Chuẩn bị provider thật là bước riêng: chốt provider/model/auth và no-action contract; secret server-only; smoke có duyệt. Không dùng auth Codex hiện có qua endpoint unsupported.

## Cài/chạy/dừng

Unit `~/.config/systemd/user/andrew-brain.service`; bản sao để bảo trì tại `apps/andrew-brain/systemd/andrew-brain.service`. `WorkingDirectory` đúng app, `ExecStart=/usr/bin/node` với `server/index.mjs`, `PORT=5191`, `UI_PORT=5191`, brain root cố định. API bind127.0.0.1; server đã có graceful SIGTERM.

Dùng `systemctl --user start|stop|restart|status andrew-brain.service`; đọc log bằng `journalctl --user -u andrew-brain.service -n 40 --no-pager`. Unit enabled ở user default.target, Restart=on-failure/3s; tự chạy theo user login, không theo terminal agent. `Linger=no` giữ nguyên nên không đảm bảo chạy trước login/sau phiên user cuối cùng hoặc24/7. Không system service/sudo, không cùng cgroup với Andrew TS. Không restart5088/5077/notifier.

Source đổi thì build riêng app bằng `npm run build` rồi restart service riêng; không reinstall dependencies khi đã có đúnglock. Chạydev thủ công cần stop service trước vì Vite dùng cùng5191; đây không phải đường sử dụng thường. PID preview05/11 là lịch sử, không dùng để kill PID tái sử dụng.

## Kiểm chứng và giới hạn

Logic tests kiểm Unicode/hash/pagination/revision, source đổi, private/symlink/traversal, YAML lỗi, code80KB, file quá1MiB, wikilink, Host/Origin/write rejection và exact template provenance. Browser matrix desktop1440/mobile390 kiểm real fixture API/search/selection/reader, keyboard, pagination, XSS/unsafe media, long code, stale response, conflict refresh, loading/offline/empty, no writes. Screenshot/review trong app `.impeccable/review`; evidence logs/baseline trong `runtime/agent-artifacts/brain-app-build-20261105`.

Selected-source freshness chỉ được kiểm khi có lượt đọc/refresh, không watch filesystem nền. Chưa cấu hìnhAI, chưa live inference, chưa note-edit hoặc sync. File ngoài allowlist/private không xuất hiện; file quá giới hạn hoặc lỗi đọc có notice completeness. UI không tuyên dữ liệu legacy/template là tác phẩm của người dùng. Review verdict và DESIGN/tokens được ghi sau finish review, không lấy build pass thay verdict.

## Nghiệm thu build 05/11/2026

Logic8/8, browser matrix10/10 và các lượt targeted cho thay đổi/fix đều pass. TypeScript/Vite build pass. Detector chạy1lần, một warning Arial được reviewer chấp nhận trong Operate workhorse UI; không chạy detector lần hai. Finish review ban đầu disposition fix với2finding; verdict pass chấm cả2resolved và ship ở phạm vi các finding đó. Không diễn giải thành audit toàn app mới. DESIGN.md và sidecar schemaVersion2 do shipped documenter ghi từ code đã built.

Live GET cuối:9nguồn trong allowlist =1ghi chú cá nhân,6ví dụ mẫu,2guide template khớp provenance; không phải17Markdown là17note cá nhân. Source hashes khớp file gốc và snapshot đọc trước đó, brain Git HEAD/status không đổi. Preview chỉ127.0.0.1:5190/5191; providerConfigured=false. Vite deny phục vụ PRODUCT/DESIGN/.impeccable/server/tests/.runtime qua HTTP để không đưa development contract ra browser; Node bản build chỉ phục vụ index/assets.

BOM UTF-8 không che được private frontmatter; invalid UTF-8 bị loại với completeness notice, không thay ký tự âm thầm. Mobile tabs có roving tabindex và Left/Right/Home/End; Ctrl/Cmd+K focus sau khi đổi vùng. Nút xem nguồn trên desktop chuyển focus thật; offline nêu dịch vụ/lệnh/APIport và nút Thử lại. API task có SIGTERM đóng server; không tác động dịch vụ project cũ.

## Sửa truy cập — 06/11/2026

Ảnh báo ERR_CONNECTION_REFUSED tại5191. Preflight: cả5190/5191 không có listener; các PID preview05/11 không tồn tại, host boot mới lúc03:51:31 UTC+7 ngày06/11; không có unit Andrew Brain. Logs chỉ ghi startup/dev allowlist trước reboot, không có crash receipt chứng minh lỗi provider/firewall. Nguyên nhân quan sát được là preview tạm không được khởi động lại sau boot, không có cơ chế autostart.

Đã tạo/enable/start dedicated user service, phục vụ production build+API cùng5191. URL/routes giữ nguyên, UI dark/sources và providerOPEN giữ; chỉ sửa recovery copy offline và assertion liên quan để chỉ đúng service mới. Build app-local một lần; không reinstall, không chạy suite thiết kế không liên quan.

HTTP200 index/JS/CSS/health/notes/search/detail; sourceHash của guide public khớp disk. Các đường source/doc/private trả404. Browser Chrome cô lập tại URL thật desktop1440 và mobile390 render đúng, đọc guide từ template, không console error/request failure/response4xx, không screenshot note riêng. AI chưa kết nối và nút gửi vẫn disabled. Hash17Markdown trong phạm vi baseline, brain HEAD/branch/status đối chiếu trước/sau. Chưa kiểm bằng reboot host thật; persistence được xác minh bằng enabled unit + user manager/cgroup + Restart policy, không giả nghiệm thu24/7.

Evidence/backup: `runtime/agent-artifacts/brain-access-fix-20261106/`.

## Thay đổi

- 10/11/2026: Viền focus ô thêm việc khớp toàn khung; thêm separator kéo/co giãn checklist–chat và điều khiển bàn phím theo ảnh `Zmug4QPQxAnS`. Cập nhật mô tả Workspace và chat Codex local qua Orca hiện hành; luồng Thư viện Brain vẫn chỉ đọc.

- 10/11/2026: Thêm nút thùng rác xóa từng task theo ảnh `k0YZwFY8LdiF`, endpoint DELETE có intent/Origin và ghi nguyên tử; kiểm thử chỉ dùng task fixture.

- 10/11/2026: Thêm Edit/pencil đổi tên tab, context đã dùng/tổng trên composer, select quyền/model/Fast phía dưới input; binding/dedupe và native confirmation được giữ.


## Composer Enter và shortcuts — 11/11/2026

`composer-keyboard.ts` dùng chung NativeCodexChat/fallback: ưu tiên defaultPrevented, IME ref/isComposing/keyCode229/composition-end, Shift, menu selection, rồi submit. Enter gửi, Shift+Enter newline, Ctrl/Cmd+Enter giữ tương thích; keyrepeat không gửi. Busy/permission/delivery/binding/dedupe cũ giữ nguyên.

`CommandBar.tsx` là sibling giữa Context và composer theo W4sXGJJnKKu9. Combobox/listbox, ↑/↓/Home/End/Enter/Escape, active descendant và scroll selected option. Chọn chỉ điền; Enter tiếp/Chạy thực hiện. Unknown/multiline slash giữ draft, không normal chat; mở menu không inference.

`codex-shortcuts.mjs`: GET catalog/status xác minh binding, native version và runtime row qua adapter hiện có; không dùng settings sync có mutation. `/status` READ projection có source/capturedAt/observedAt; mẫu stale sau60s/đang chạy/thiếu timestamp. Quota unknown, không native refresh. `/pwd` cùng nguồn. `/model` và `/permissions` chỉ focus controls.

POST native shortcut chỉ bare `/mcp` listing và `/skills` picker trong Orca, contract0.167.x; version khác/unknown khóa. `$skill` trong prompt là đường gọi skill; inline từng tool chưa hỗ trợ. Kiểm Origin/JSON/intent/confirm/request ID, fresh same-session/process/workspace và idle; atomic reservation `nativeCommandRequests` riêng, digest gắn session/binding/command. Transport stdin Orca hiện có; duplicate không replay, mismatch409. Sending/accepted/unconfirmed khóa chat/controls, input acceptance không completed. Acknowledge chỉ `acknowledged_by_user`, không tự đáp native approval. Không rewrite ledger cũ.

Request ID mất response giữ trong sessionStorage theo exact binding; GET chỉ readback receipt cùng native session. Không có record vẫn uncertain, không cho retry mù. Native UI pending có hướng dẫn riêng để người dùng xử lý tại Orca, không giả output là assistant chat.

Contract sources: official developer-commands/build-skills; rust-v0.167.0 commit086ccc833bc9cf01024ad2dd6af7dbd421b6bf9a, slash_command.rs và chatwidget/slash_dispatch.rs. Không thêm `/fast` chỉ từ docs chung; control speed hiện có giữ nguyên.

Tests synthetic: Enter/Shift/IME229/composition-end/menu, unknown slash, metadata/quota, native receipt/uncertain/dedupe/restart, stale binding/busy, Origin, chat/control gates và lost response. Browser desktop1440/mobile390 và WebKit native dùng fixture; không agent thật. Evidence `runtime/agent-artifacts/composer-shortcuts-20261111/`, captures app `.impeccable/review/shortcuts-*.png`.

Rollout chỉ andrew-brain.service sau ledger idle+backup; desktop snapshot/copy dist và changed server files, không installer rộng. Giữ cửa sổ/draft hiện có; payload mới chưa chứng minh reader đang mở đã nạp. Không restart Codex/TS/Trace, đổi model/quyền hay push.


### Nghiệm thu và rollout shortcut — 11/11/2026 09:12 UTC+7

- Build TypeScript/Vite pass; logic32/32, browser regression35pass/1skip desktop-only, targeted shortcut10/10 sau fix; desktop unit3/3 và GTK/WebKit smoke synthetic pass. IME là composition event synthetic, chưa kiểm mọi bộ gõ vật lý. Smoke kiểm chọn gợi ý, status READ, đóng panel để thấy hội thoại, IME không gửi, Enter nhận phản hồi/thinking qua fixture.
- Detector chạy1lần:4warning Arial của hệ hiện hữu,27advisory token; không đổi visual authority unasked. Reviewer tìm1lỗi clipping mobile, bản sửa chấm resolved/ship ở phạm vi fix đó; không tuyên audit toàn app.
- Restart đúng1lần andrew-brain.service09:12:06 UTC+7, PID5720→88374, active; loopback127.0.0.1:5191. GET health/index/assets200, asset hashes khớp build; browser cô lập actualURL không console/network errors, commandbar có mặt. Route mới trả409 AGENT_CHANGED với id giả (không bind/đọc agent thật). Không gửi probe model/native command.
- State byte-identical SHA256ff458cd1001f0397e1454d1268f6134a8ccfc3da2baddf3b6fd4eb7fd43fffbb; chatRequests4/controlRequests6, pending0; không native record mới do test live. Brain HEAD395f784ad16385670e7d98ed30bbe9a777f5ecb3,123trackedhashes và Git status giữ nguyên.
- Desktop copy dist+3serverfiles đã hash-equal; không installer rộng. Cửa sổ PID12503/reader12617 giữ nguyên vì draft không observable, chưa nạp module mới. Người dùng giữ draft rồi tự đóng/mở lại app để áp dụng desktop; payload saved khác runtime activated. Web đã nạp code mới.
- Backup source và deployed payload/state/unit/config ở runtime/agent-artifacts/composer-shortcuts-20261111/, deployment-20261111T021146Z (local protected). Không push/delete hoặc thay dịch vụ khác. DESIGN.md/design.json giữ nguyên; surface brief bổ sung hành vi.


## Loading và workspace instances — candidate 11/11/2026

Biên nhận `input_accepted` chỉ xác nhận Orca nhận input. Không đồng nhất RPC completed, native idle hoặc lượt agent khác với yêu cầu đang gửi. Transport chưa được chứng minh nhận Enter cho request cũ319bc230/c1e540d5; không retry, thêmEnter, autoACK hoặc reset ledger để hết loading.

`orca-adapter.mjs` giữ stages/observation/requestId/incarnation/time/source của receipt. `workspace-api.mjs` lưu metadata kèm request hiện có; matcher vẫn phải đúng session/hash/time/turn. `NativeCodexChat` chỉ chạy thinking khi có native running; accepted-only hiện cảnh báo tĩnh, quá10s ghi quá thời gian chờ xác minh. HTTP Submit có deadline15s; timeout là chưa rõ kết quả, không gửi lại. Draft mới không clear chỉ vì input được nhận; chỉ clear khi thấy public user message phù hợp và draft chưa sửa. Người dùng sửa draft trong khi chờ vẫn giữ bản mới.

Nút Kiểm tra giao lệnh gọi GET `/api/workspace/chat/delivery` với intent+binding+app requestId. `receipt-observation.py` chỉ SELECT một knownnativeRequestId từ mutation_receipts qua SQLite mode=ro/query_only, kiểm schema/handle/incarnation; không đọc prompt/history/auth. Adapter đọc native agentStatus riêng làm metadata hiện tại. Đây là receipt snapshot đã lưu (có updatedAt/observedAt), không refresh submission và không suy idle là thành công. GET không sửa ledger/ACK hoặc gọi terminal.send. Unknown/thiếu adapter hiện rõ.

Rail Workspace lấy catalog Orca của CHÍNH folder project, nhận full instanceID vì nhiều workspace cùng path. Chọn workspace tách agent/task/receipt/intent và giữ draft composer theo workspace+agent, draft task mới theo workspace; không tự chọn agent ở workspace mới. API file vẫn read-only allowlist project cũ, không mở repo/path tùy ý. UI không tự đọc history agent khi đổi workspace.

`server/workspace-hub.mjs` dùng config server-owned `~/.local/state/andrew-brain/workspace-registry.json` schema1 gồm root/repoId/defaultWorktreeId. Legacy workspace.json giữ nguyên cho Agent Work Space462184a9...; state khác nằm `workspaces/<sha256(fullinstanceID)>/state.json`, folder0700/file0600. GET không bootstrap state. Endpoint `/api/workspace?workspaceId=...` cấp intent riêng; các request tiếp theo route theo intent server-owned, không theo path/client author. Khi instance bị gỡ/đổi ngoài app, fail closed và giữ draft.

+Thêm workspace chỉ khi user nhập tên và xác nhận: native worktree.create, cùng repo kind=folder/root/localhost, setupDecision=skip, noParent, không agent/prompt/startup command/hooks/Git branch. Orca có thể tạo tab shell trống. Native clientMutationId/creationId và app ledger workspace-operations.json chống duplicate; một native call rồi catalog readback. Outcomeunknown không retry; GET chỉ đọc lại, giữ record. Name/race từ chối trước dispatch được ghi not_dispatched, không bịa uncertain. Native catalog/capability chưa xác minh thì khóa create.

**Gỡ workspace trong app đang khóa trên runtime Orca hiện tại**: native remove có thể dừng phiên mới xuất hiện giữa preflight và mutation; không có atomic empty-session fence đã xác minh. UI giải thích rõ và backend trả REMOVE_UNSAFE trước mutation. Root/draft/terminal/session/pending/uncertain luôn được bảo vệ. Không gọi rm/force/delete-branch/hook hoặc xóa folder/Git/state. Test adapter có atomic fence riêng để kiểm protected paths và race, KHÔNG chứng minh native production có khả năng đó. Không livecreate/remove workspace để nghiệm thu.

Registry/ledger cũng dùng giữa web và desktop. Build candidate vào `.runtime/loading-workspaces-dist`; server fixture nhận BRAIN_TEST_DIST riêng, bản web hiện hữu giữ compiled index đã deploy đến lúc rollout API. Sau tests mới chép candidate dist+changed server payload và tối đa1restart andrew-brain.service; giữ unknown receipt và tất cả state. Desktop không tự đóng/reload vì draft chưa observable; installed payload mới không đồng nghĩa cửa sổ đang mở đã nạp.

Evidence/baseline: runtime/agent-artifacts/loading-workspaces-20261111/. Tests gồm receipt snapshot read-only/identity/no-replay, pending draft/deadline/IME, samepath distinct instances, wrong intent/cross-scope, create dedupe/unknown, protected remove/race và browser desktop/mobile/GTK synthetic. Không probe agent thật, không đổi quyền/model, không push hay đụng dịch vụ khác.


### Runtime 11/11/2026 — 10:08:23 UTC+7

Đã restart đúng1lần andrew-brain.service, PID88374→146278, active trên127.0.0.1:5191. Live GET health/catalog/workspace/index/assets200;3nativeinstances cùngfolder hiển thị đúng, default Agent Work Space giữ1task/6agent, haiinstance khác0task/0agent. Tất cả agent.worktreeId khớp instance đang chọn. Browser Chrome cô lập actualURL thấy3card, createenabled, removedisabled, không auto chọnagent, không console/network error. Delivery route mới từ chối idgiả409AGENT_CHANGED; không mở/đọc hội thoại agent thật đểprobe.

Native read-only adapter thật đã đối chiếu c1e540d5-2fde-43d7-a1f5-519bd686682b: receipt snapshot chỉinput_accepted, nativeActivityidle, chưaturnId. **Chưa chứng minh nguyên nhân Enter/submit, chưa nhận là đã sửa đường giao lệnh thật.** Không retry/extraEnter/autoACK/reset request319bc230. Bản sửa giải quyết spinner vô hạn, deadline, receipt provenance/READ recovery và giữdraft. Native probe /pwd chưa được duyệt và không chạy.

Legacy state byte-identical SHA256a8531181ae1d0c7c99a6ffb54dd5dcfc280f77ce358baa9210ad853143e75b1b; record319bc230 nguyên trạngaccepted. Registry mới0600 map đúng fullinstanceID; không tạo operations ledger hoặc workspace/state mới do nghiệmthu. Brain HEAD395f784ad16385670e7d98ed30bbe9a777f5ecb3,123trackedhashes/Gitstatus giữ nguyên.

Installed desktop đã copy đúng7servermodules+currentdistrefs, hash-equal. DesktopPID102953/reader103068 vẫn nguyên từ09:29; đây là cửa sổ trước đợtfix10:08, chưa nạp module mới. Giữ/copydraft rồi người dùng tự đóng/mở lại để áp dụng; không tự đóng hay reload cửa sổ đang mở. Web window cũ cũng cần reload sau khi giữdraft nếu muốn dùng UI mới.

Kiểm chứng: logic41/41; impacted browser regression41PASS/1SKIP (mobile-only case skipdesktop); focused7PASS/1SKIP gồm deadline15s (case deadline chạy một lần trên desktop), stage turn_started chỉREAD vàdraft/ledgerkhôngđổi; additional error captures3PASS/1SKIP; desktopunit3/3 và WebKit syntheticPASS. Không livecreate/remove hoặc gửiAI/nativeprompt đểtest. Detector1lần4incumbentArialwarnings+33advisory. Fresh finish reviewer dispositionSHIP ở phạm vi fixture-backed refinement; không xác nhậndeploy/nativeEnter. DESIGN/sidecar giữ nguyên.

Backup/state/unit/installedpayload: runtime/agent-artifacts/loading-workspaces-20261111/deployment-20261111T030823Z/; sourcebaseline cùng thư mục task. Readback live-readback.json, actual-adapter-readback.json, native-catalog-readback.json và after.json. Tạo workspace chỉ sau Submit người dùng, nativecontract đã kiểm/sourcecapabilitytrue; chưa cólivecreate đểclaim. Gỡ vẫn khóa vì thiếuatomic-no-session guarantee, không giảđãxóa hoặc bỏcard localthayOrca.


## Legacy `/status` recovery và gỡ native entry có xác nhận — candidate 11/11/2026

Phần này thay constraint empty-only của bản10:08 sau approval A/B. Không thực hiện recovery hoặc native create/remove khi install/test/deploy; consent chỉ đến từ thao tác UI runtime của người dùng.

### Nguyên nhân loading và cách phục hồi

Hash request319bc230/c1e540d5 khớp `/status`, không phải câu hỏi mới trong composer. Lệnh native Codex0.167 này không tạo lượt AI; API cũ đã xếp nó vào chatRequests và đợi turn/public message nên pending không kết thúc. Receipt20bytes và byte/CLI fixtures không chứng minh thiếuEnter:7bytes/status+12framing+1CR phù hợp. Không đổi text/Enter/Node hoặc tăng timeout để che lỗi phân loại này. Source/receipt proof trong `/tmp/hanbui-delivery-remove-plan-20261111/`.

Người dùng chọn đúng phiên → **Kiểm tra giao lệnh** → nếu đủ proof, thấy “Lệnh native /status không tạo lượt AI” → đối chiếu Orca/giữdraft → tick xác nhận → **Bỏ chờ lượt AI cho /status**. Thao tác không gửi lại/status, không thêmEnter, không tựgửi draft và không tuyên output native/completed. Record/receipt gốc giữ nguyên. Worker không tự bấm cho request319bc230.

`request-resolutions.mjs` xác minh hash/recordDigest/session/nativeReceiptId/accepted/20bytes/handle/incarnation/nativeCodex0.167 và activityidle. Normal/unknown/interactive command, sending/running, wrongbinding hoặc thiếuproof không được release. POST `/api/workspace/chat/resolve-native` cần Origin+intent, expectedRecordDigest, resolutionId và hai consent explicit. Audit append-only tại `<stateFile>.resolutions.jsonl`,0600; actor là local-app-confirmation, không chứng minh danh tính cá nhân. Originalstate không viết lại trong recovery. Doubleclick/lostreply/restart không ghi lại event hoặc gửinativeinput.

Shared `isChatPending/stateHasPending` áp dụng cho chat/sync, controls, shortcuts, workspace guard. State reader gắn resolution overlay khôngenumerable, không serialize vào originalstate. Resolution chỉ áp dụng khi originalrecord vẫn khớp exactdigest; drift/corrupt audit failclosed. GET snapshot có audit source/time; completion của lượt trước không được trình bày như kết quả recovery. `mutate` bỏ no-op writes để giữ originalbytes cả với JSON có formatting.

### Gỡ workspace — consent đóng toàn bộ phiên

Trash khả dụng cho instance thuộc chính folder project có nativecontract đã kiểm (Orca1.4.255), không phải root hoặc default/currentcoordinator. Không đòi workspace không cóterminal. GET `/api/workspaces/removal-preview` đọc exactID/path/name, inventory metadata và cấp nonce/fingerprint120s; không mutationnative hoặc đọc history/thinking. Người dùng gõ đúngtên, xác nhận đãgiữdraft và đồng ý đóng TẤT CẢ terminal/session/task của instance khi thực hiện, kể cả phiên vừa mở. Dialog nói rõ dọn native tabs, PTY scrollback/history và host-browser tabs; không hứa giữ mọi nativecache.

Folder/.git/Brain và AndrewBrain state được giữ. Currentappdraft chặn gỡ; draft của entry bịgỡ ngoàiapp vẫn có mục copy trong cửa sổ, không chuyển/gửi sangagentkhác. Draft còn ởbộnhớ cửa sổ: copy trước khi tựclose/reload. Root/coordinator462184a9... và apppending/uncertain được bảo vệ phía server, không chỉdisabledUI.

POST `/api/workspaces/remove` yêu cầu nonce/fingerprint/name và consent explicit. Revalidate ngaymutation; inventory/state đổi thì yêu cầu đọc/xác nhận lại. `workspace-fence.py/mjs` dùng kernel flock riêng từngnamespace, chặn readerkhác gửi/write khi removaladmitted; tựnhả khiownerchết, không reclaim locklive bằngTTL, không xóa data. Fence chỉ bao các writer AndrewBrain, không giả chặn mọi tác động ngoàiOrca. Race sau finalcheck được bao bởi userconsent đóng toàn bộ đúnginstance.

Đúng1 native worktree.rm, force=false/deleteBranch=false/runHooks=false/allowUnverifiedPtyStop=false. Không fallbackkill/orphancleanup/retry. Nativefolderteardown có thể gỡmetadata dùstopchưaxácminh; vì vậy result tách entryRemoved, terminalsStopped, sessionsStopped và nativeOutcome. Adapter hiện chỉ xác minh terminal/PID metadata, structured/browser inventory chưa đầyđủ: sessionsStopped unknown phải là partial, không claim đónghết. GET `/api/workspaces/removal-readback` chỉ quan sát, không sửaoperation hoặc gọi rm. Unknown request được giữ qua reload và khóa retry; oldrequestID trả receipt, không dispatch lần2. UI cache chỉ giữ receipt metadata trong sessionStorage, không drafttext.

### Kiểm chứng và activation

Source/ui mới: request-resolutions, workspace-fence, workspace-removal; receipt-observation, workspace-api/catalog/hub, shortcuts; NativeCodexChat/WorkspacePicker/App. README/flow/surface cập nhật; DESIGN giữ nguyên. Fixtures kiểm originalbytes, no-autoSend, hash/binding/interactive refusal, sharedgates/restart; typedname/impact/fingerprint, root/coordinator/pending/draft, multi-reader fence, partial/unknown/no-retry, orphaneddraftcopy. NativeAPI create/remove và recovery319bc230 không chạy thật khi nghiệmthu. Normal chat vẫn chưa live-test bằngprobe.

Rollout dự kiến đúng1restart andrew-brain.service sau snapshot+HTTPsendidle, copy exact changedserver/currentdist vào desktop. Không đóng cửa sổ códraft; installedpayload khác runtimeadoption. Sourcebaseline/evidence: `runtime/agent-artifacts/legacy-recovery-remove-20261111/`. Cập nhật actualPID/readback sau activation, không coi candidate làđãnạp.


### A/B đã nạp trên web — 11/11/2026 11:43:56 UTC+7

Đúng1restart andrew-brain.service, PID146278→233477, active127.0.0.1:5191. Health/catalog/scopedworkspace/index/assets200, hashkhớpbuild; Chrome isolated actualURL có3card, root/coordinator disabledremove, instance khác enabledconfirmation. Protected previewGET trả409PROTECTED_WORKSPACE trước inventory; khôngPOST/probe/agentselection trong nghiệmthu. Không thực hiện recovery319bc230 hoặc nativecreate/remove.

Originalstate+registry hai file byte-identical, legacySHAa8531181ae1d0c7c99a6ffb54dd5dcfc280f77ce358baa9210ad853143e75b1b; record319bc230 vẫnaccepted. Resolutionstore và workspaceoperations đều chưa được tạo thật. BrainHEAD395f784ad16385670e7d98ed30bbe9a777f5ecb3/123trackedhashes/Gitstatus giữ nguyên.

Installed desktop đã copy10servermodules+currentdist, hash-equal; PID102953/reader103068 vẫn giữ từ09:29, chưa nạp A/B. Người dùng giữ/copydraft rồi tựđóng/mở lại app (hoặc reloadweb saugiữdraft) đểadopt. Sau đó chọn đúngphiên → Kiểm tra giao lệnh → đối chiếuOrca/tickcheckbox → Bỏ chờ lượt AI cho/status. Nút này mới làconsent runtime; approval triểnkhai không thaythế. Chỉ gỡworkspace saugõtên+hai consent đóngallsessions/nativecleanup; root/coordinator/pending/draft tiếp tụcprotected.

Validation:51/51logic, A/B10/10browser; impactedregression52PASS/2SKIP cóchủđích, readback-other-client2/2; GTK/WebKit syntheticPASS. Detector1lần4Arialwarnings+42advisory/0error. Fresh reviewer /root/recovery_close_review:SHIP trongphạmviUI/captures, không chứng nhậnbackend/runtime/liveaction. Normalchat chưa live-test, no nativeprobe. Khôngclaimnative output/status đãhoàn tất hoặc tấtcảphiên đãđóng nếu readbackunknown.

Evidence/baseline: runtime/agent-artifacts/legacy-recovery-remove-20261111/; snapshotdeployment-20261111T044356Z/ cóbefore/after/restart/payload. live-readback.json chứngminhGET/UI/guards; ảnhrecovery/remove/orphaned-draft trongapp.impeccable/review. KhôngOrca/configquyền/serviceskhác/push.


### Agent tab activity — 12/11/2026 (candidate, activation recorded below)

Mỗi card agent có icon cố định bên trái tên, kể cả tab chưa chọn; nhiều agent có thể cùng quay. Chỉ `working` từ supported `terminal.agentStatus` quay. Idle là “đang rảnh”, không phải đã hoàn thành request. Permission/wait/failure/unknown/offline/stale đứng yên và có nhãn, tooltip/ARIA, thời điểm truy vấn; reduced-motion giữ nhãn và bỏ quay. Đây là **Orca-reported activity**, source=`orcaReported`, không phải direct Codex reasoning/event hoặc bằng chứng giao lệnh. Orca 1.4.257 có title/OSC fallback nội bộ; ứng dụng không tự parse title, lastOutputAt hay receipt để suy activity. API hiện không phân biệt đầy đủ mọi failure/wait của provider: giá trị không nhận diện hiện unknown, không bịa trạng thái.

GET `/api/workspace/agents/activity` yêu cầu intent của workspace và Origin phù hợp. Không mở chat, không đọc transcript/hook DB/worktree.ps, không gửi prompt hoặc thay gates chat/control/shortcut. Mỗi backend giữ một demand scheduler/cache cho mỗi full workspace ID: coalesce cùng flight, tối thiểu 5 giây giữa cycle, tối đa 12 handles/cycle theo round-robin và 3 RPC song song. Hai lần `terminal.list` preview/layout OFF fence live handle+PTY incarnation+full worktree ID/path trước/sau query; binding đổi thì unknown. Status RPC timeout 1.5 giây, inventory 2 giây; `fetchedAt` là lúc query trả về, không phải evidenceObservedAt. Không tuyên kiểm chứng nativeThread cho indicator này.

Một vòng client chung cho cả strip, đọc lại 5 giây sau response, deadline 12 giây; dừng khi hidden/library/unmount/offline, abort và generation fence khi đổi workspace/intent. Một status quá 15 giây ngừng quay dù request mới đang treo. Loss feed là “mất tín hiệu”, không complete. Thông thường cập nhật khoảng 5 giây + RPC; nhiều hơn 12 agents cần nhiều vòng, sample hết hạn giữ stale/unknown. Web và desktop mỗi reader có cache riêng; không scheduler24/7 hay service khác. Dữ liệu activity không ghi vào request ledger/state.

Files: server/agent-activity.mjs, orca-adapter.mjs, workspace-api.mjs; src/agent-activity.ts, useAgentActivity.ts, AgentPicker.tsx, App.tsx, workspace.css; targeted tests và GTK fixture. Giữ mọi draft/receipt/recovery/remove behavior cũ. Baseline nguyên byte + mode trước sửa: runtime/agent-artifacts/agent-tab-status-20261112/baseline-20261112T064443Z/ (111 files); source cũ/uncommitted được bảo toàn. Không sửa Orca, không probe/send agent thật, không push. Desktop payload adoption khác cửa sổ đang chạy; không tự reload/close khi draft chưa rõ.


### Agent activity đã nạp trên web — 12/11/2026 13:52:55 UTC+7

Đúng 1 restart `andrew-brain.service`, PID 8860 → 104055, active/running tại **http://127.0.0.1:5191/** (loopback). Live isolated Chrome chỉ GET index/assets/health/catalog/workspace/activity: HTTP200, assets đúng hash, 6 card hiển thị `idle/working/offline/idle/unknown/unknown`, không console error; không chọn chat/send/probe. Ảnh chỉ strip agent: runtime/agent-artifacts/agent-tab-status-20261112/live-agent-strip.png. Unknown được giữ, không ép thành idle/complete.

Snapshot trước restart: runtime/agent-artifacts/agent-tab-status-20261112/deployment-20261112T065255Z/. Hai state/registry files giữ nguyên byte; request319bc230 vẫn accepted, chưa recovery/ACK/replay. Brain HEAD/Gitstatus/123 tracked hashes không đổi. Desktop installed nhận 3 server modules + current dist, hash-equal; giữ window PID16470/reader16584, không close/reload vì draft chưa quan sát được. **Cửa sổ desktop đang mở chưa nạp runtime mới**: người dùng giữ/copy draft rồi tự đóng/mở lại để dùng payload mới. Trang web đang mở từ trước cũng cần reload sau khi giữ draft. Không chạy desktop installer rộng.

Validation: tsc và candidate build PASS; 23/23 node regression (activity/workspace/hub), sau chỉnh icon 6/6 activity PASS; 8/8 browser desktop/mobile gồm viewport1903, concurrent unselected, transition/wrongbinding/stale/deadline/hidden/geometry/reduced-motion; GTK/WebKit synthetic PASS, agentTabOrcaReportedSeen=true và sandboxEnabled=true. Fresh reviewer `/root/agent_status_finish_review`: SHIP trong phạm vi source/UI fixture, không thay nghiệm thu runtime. Detector 1 lần: 4 warning Arial hiện có +44 advisory, 0error. Ordinary extension so với DESIGN/design.json, giữ nguyên hai file authority. Evidence manifest/patch/validation/native-read/live-readback cùng task directory. Indicator là Orca-reported có fallback nội bộ của Orca, không direct Codex event/reasoning hoặc biên nhận hoàn thành. Không native probe, push hoặc restart service khác.


### Recovery /status sau resume — 12/11/2026 (candidate)

Ảnh aHL3qvnqW9sC chỉ nút Gửi tin nhắn, không phải tạo shortcut/workspace. Legacy request319bc230 vẫn accepted chặn pending; receipt c1e540d5 thuộc handle/incarnation cũ, trong khi phiên UUID01a186b8 đã resume vào handle/incarnation mới. Probe version cũ chạy đường readlink đã `(deleted)` → ENOENT, dù exact process image vẫn Codex0.167.1. Mở lại app không giải quyết hai lỗi thuật toán này.

`codex-version.mjs` đọc version qua `/proc/PID/exe`; kiểm UID/cwd/startTicks/executable device+inode trước/sau, kiểm source startTicks và cache theo identity đầy đủ. Không gọi CLI global thay thế, không mở thread hoặc đổi model/quyền/account. Process đổi hoặc version không xác minh được thì fail closed.

`readHistoricalStatusReceipt` là projection RIÊNG cho recovery, không nới `readReceiptMetadata` của normal delivery. Chỉ exact receipt ID, metadata có whitelist và SHA256 nguyên receipt; không export prompt/tool/conversation. Original request digest phải khớp SHA256(JSON.stringify([oldHandle,oldIncarnation,fullWorkspaceID,'/status'])), messageHash đúng literal /status, không turnId, state accepted/unconfirmed, provider codex/accepted/20bytes/input_accepted. Current source phải cùng native UUID/root, đúng terminal/incarnation/full workspace, process còn sống và là foreground hoặc direct child của wrapper native. Inventory trước/sau + source/foreground fence; old target absent/nonlive (hoặc old incarnation đã mất); current idle. Unknown/old-live/busy/permission/sai session/digest/version vẫn chặn. Idle không chứng minh lệnh đã chạy.

GET delivery trả historical proof tách biệt current delivery. UI nói rõ lần mở Orca trước, có details old/current IDs, lỗi version riêng và checkbox xác nhận. POST resolve-native giữ Origin/intent/consent, CAS originalRecordDigest và expectedReceiptDigest; recheck dưới lock. Audit envelope schema1 + proofVersion2 append-only lưu original request/receipt hashes, old/current binding, query source/time/version/idle và actor app-local; reader cũ vẫn đọc được envelope schema1 và bỏ qua các proof fields bổ sung; reader mới kiểm proofVersion2, unknown schema/proof version fail. Original state/receipt không rewrite hoặc migrate. Lost-response GET phản ánh event đã lưu, không auto replay/ACK/Enter/send. Shared pending resolver mở đúng record đã được user xác nhận, các gate normal/control/shortcut khác giữ nguyên.

Cách dùng sau nạp bản sửa: chọn đúng Hanlead → Kiểm tra giao lệnh → đối chiếu Orca và giữ draft → khi proof đủ/phiên idle, tick checkbox → Bỏ chờ lượt AI cho /status. GET đọc lại resolution rồi Gửi tin nhắn khả dụng nếu không còn gate khác; người dùng tự bấm gửi. Không coi approval triển khai là consent giải phóng record319bc230. Worker không resolve hay gửi draft thật. Nếu đang busy/chờ quyền, giải quyết tại đúng native phiên rồi kiểm tra lại; không gửi /status lần nữa.

Tests dùng synthetic sources/SQLite/HTTP/real renderer: strict current-binding vẫn từ chối historical receipt; resumed proof đủ mới release; backend chat/control/shortcut guard trước và sau, record CAS/audit schema/idempotency, wrong/missing proof/busy/permission/old-live, lost response/reload giữ draft và original bytes. Version fixture kiểm process replacement/UID/cwd/inode/cache không xóa binary thật. Browser desktop/mobile chạy disabled→consent→GET confirmed→Send enabled và một dispatch chỉ do click synthetic. GTK smoke giữ native compatibility, không thay thế full recovery test trên Chromium. Live diagnosis chỉ metadata/proc FD names và exact receipt; không đọc agent history/thinking, không mở chat hoặc probe.

Baseline và evidence: runtime/agent-artifacts/command-diagnosis-20261112/. Runtime activation ghi riêng sau triển khai. Chỉ Brain service/payload nếu HTTP-send idle; không đóng desktop có draft, không restart Orca/Codex hoặc service khác/push. DESIGN/design.json giữ nguyên theo refinement.


### Recovery sau resume đã nạp trên web — 12/11/2026 14:39:59 UTC+7

Đúng 1 restart `andrew-brain.service`, PID104055 →152039; active/running **http://127.0.0.1:5191/**, loopback. Index/assets/health và browser GET-only đạt, không console/network error; không mở chat hoặc click recovery trên phiên thật. Installed 8 server modules + current dist hash-equal. Metadata-only readback từ installed code (exact process/FD names, không đọc conversation): version0.167.1, historical receipt available, old target absent, current idle, classification eligible=true tại thời điểm kiểm. Đây là proof cho phép trình consent, không phải đã resolve hoặc đã giao chat mới.

**Request319bc230 vẫn accepted, receipt c1e540d5 nguyên byte; resolution store thật chưa tồn tại.** Hai state/registry files giữ nguyên, Brain HEAD/Gitstatus/123 tracked hashes không đổi. Snapshot `runtime/agent-artifacts/command-diagnosis-20261112/deployment-20261112T073959Z/` giữ code/dist/state và exact native receipt trong bản local0700/0600.

Cách dùng: giữ draft; dùng trang web mới tại5191 hoặc bản desktop sau khi người dùng chủ động mở lại → chọn đúng Hanlead cùngUUID01a186b8 → Kiểm tra giao lệnh → khi phiên idle/proof đủ, tick “Tôi đã đối chiếu Orca và giữ bản nháp cần thiết” → “Bỏ chờ lượt AI cho /status”. Chờ readback audit, kiểm draft vẫn đúng, rồi tự bấm Gửi. Không cần gửi lại/status hoặc mở thread khác. Nếu busy/chờ quyền, giải quyết tại đúng Orca rồi kiểm tra lại; không bỏ gate.

Desktop payload đã cập nhật nhưng windowPID16470/reader16584 đang giữ nguyên và **chưa nạp backend mới**. Không tự close/reload vì draft chưa quan sát được. Việc mở lại sau giữ draft là bước adoption bản sửa, không phải cách che lỗi cũ; web mới có thể dùng ngay mà giữ cửa sổ desktop cũ. Audit envelope1 + proofVersion2 đã được đọc thử bằng chính codec baseline cũ trên fixture: pending được giải phóng đúng record, không lỗi schema/không thay bytes; không migrate audit hoặc ép cửa sổ cũ reload.

Validation:23 unique related node cases, final13/13 legacy+resumed; browser regression18/18 và final6/6 resumed desktop/mobile; tsc/build PASS; GTK compatibility smoke PASS (full recovery flow kiểm trên Chromium, không coi GTK smoke là cùng test). Fresh Impeccable reviewer `/root/resumed_status_finish_review`: SHIP cho scoped UI/source, detector follow-up đã đọc4Arial warnings cũ/44advisories/0errors. DESIGN/design.json giữ nguyên. Không live chat probe, live resolve/ACK/replay, không đổi model/quyền/Orca hoặc restart service khác/push.

Evidence: task.patch/candidate-manifest.json/validation.json/old-reader-compatibility.json/installed-proof.json/live-readback.json tại task directory; ảnh `apps/andrew-brain/.impeccable/review/resumed-status-{proof,confirm,ready,blocked}-{desktop,mobile}.png`. Baseline116files: baseline-20261112T072033Z, manifest SHA2568fecd6abbcb6ec60e1e7cc1e15e74f38864249008b302770dca564fc5ad08d6e.


### Chẩn đoán icon chưa hiện trong cửa sổ cũ — 12/11/2026

Ảnh fwskLTTm1C8v chọn card Hanbui thứ hai, vẫn dùng chấm tròn nhỏ và subtitle `codex · đã kết nối`. Đây là renderer trước indicator (source/bundle baseline index-CCNgyLym.js), không phải trạng thái unknown hoặc reduced-motion của renderer mới. Ảnh crop không mang URL/OS window chrome, nên không gán PID chỉ từ ảnh.

Readback actual hai origin tại cùng binding Hanbui term_3a441ca2.../incarnation734ae0cf.../full workspace462184a9...: web5191 trả activity200/working; desktop reader34999 trả405 METHOD_DENIED dù native terminal.agentStatus vẫnworking. Cả hai hiện serve latestassets index-BcLpzxSI.js/index-UDTEVENu.css; installed module hashes bằng source. Vì vậy không thể lấy served index mới để kết luận cửa sổ/backend cũ đã nạp code. DesktopPID16470/reader16584 còn từ12:03:42, endpoint405 chứng minh adapter cũ chưa có route. Refresh riêng frontend ở origin này không đủ nạp backend.

Chrome cô lập đọc actual origin, không chọn agent/chat hoặc gửi probe: web Hanbui unselected có icon14×14 ở đúngcard, animation wm-agent-spin/1.2s chạy, transform đổi giữa2frame; tooltip đúngOrca-reported, queryrow và native working cùnghandle/incarnation/fullworkspace. document.hidden=false, reduced-motion=false, icon trongcard/khôngclip. Actual desktop-origin client mới hiện mất tín hiệu, phù hợp405; không phải bịCSS che. Ảnhweb-actual-strip.png/desktop-actual-strip.png + actual-ui-readback.json tại runtime/agent-artifacts/indicator-visibility-20261112/. Đây không phải fixture và cũng không phải ảnh chụp DOM của cửa sổ GTK cũ.

Adoption còn cần xử lý cửa sổ desktop, không cần sửa/rebuild feed hay restart Brain web lần nữa. DraftStore hiện chỉ là Map trong bộ nhớ và có thể giữ draft của agent/workspace khác; một composer đang0/8000 không chứng minh mọi draft đã lưu. Theo giới hạn không tựclose/reload cửa sổ códraft, chưa đóng/mở app. Sau khi người dùng xác nhận đãgiữ cácdraft cần thiết và đồng ý đóng riêngAndrewBrain: kiểm HTTPsendidle/state snapshot; native action `gapplication action com.ankenry.AndrewBrain quit` (runtime Actions.List xác nhận quit); xác minh chỉ window/reader cũ thoát; mở đúng installeddesktop bằng `gtk-launch com.ankenry.AndrewBrain`, không duplicate/kill. Sau đó GETactivity từ origin mới + actual icon screenshot/native metadata, không chọn chat/send/recovery. Nếu quit không xác minh thoát, dừng khôngkill tay. Web5191 dùng được ngay mà giữ nguyên cửa sổ desktop đang códraft.

Chẩn đoán này không thay source/feed/permissions/state/receipts, khôngclose/reload/restart/push. Không nhận desktop đãadopt khi chưa thực hiện bước trên.

## Orca runtime layout compatibility — 16/11/2026

Andrew Brain từng trả `/api/workspaces` 503 `MODULE_NOT_FOUND` trên web5191 và desktop41021 trong khi health/index/assets200: Orca1.4.259 đã tách `out/cli/runtime-client.js` thành `runtime/client.js` và `runtime/metadata.js`. Native workspace vẫn tồn tại; không cần tạo/rebind workspace hoặc xử lý lại receipt.

`server/orca-runtime.mjs` là compatibility boundary dùng chung cho workspace catalog, activity và receipt reader. Nó đọc current shim, kiểm realpath nằm trong đúng runtime/CLI, file identity và required exports; cache invalidates khi shim/mount/file đổi. Chỉ khi entry legacy thật sự absent mới dùng layout split. Broken symlink, dependency `MODULE_NOT_FOUND`, missing exports và race trong discovery fail closed, không fallback giấu lỗi. Đây là internal package layout đã xác minh, không cam kết public stable SDK cho mọi phiên bản Orca. Catalog RPC/binding/send/create/remove/receipt guards giữ nguyên; remove vẫn không được mở chỉ vì runtime mới tải được.

Validation: fixture tests cho hai layout, cache/replacement/mount, broken/escaped files, exports/dependency failure; real catalog/activity/receipt adapter dùng synthetic data, no native sends. Tests giữ exact `input_accepted` và DB bytes, unknown không thành completed/idle. Live nghiệm thu chỉ GET metadata/catalog/static; không mở agent conversation, probe/send/ACK/recovery. Ticket Analystic giữ STOP.

Deployment tách web và desktop: server payload có thể stage vào `~/.local/opt/andrew-brain/server/`, nhưng reader desktop đang sống vẫn giữ module cũ. Không tự close/reload cửa sổ GTK có draft trong bộ nhớ. Khi người dùng đã lưu toàn bộ draft và consent đóng riêng Andrew Brain: snapshot state, kiểm HTTPsend idle; `gapplication action com.ankenry.AndrewBrain quit`, xác minh đúng window/reader cũ thoát rồi `gtk-launch com.ankenry.AndrewBrain`. Không kill/restart Orca/Codex và không duplicate nếu quit chưa xác minh.

Baseline/evidence: `runtime/agent-artifacts/app-load-diagnosis-20261116/`. Mốc readback runtime sau rollout ghi riêng bên dưới; staged payload không phải desktop adoption.

### Runtime readback — 16/11/2026 05:47 UTC+7

Đã stage đúng 3 server modules (`orca-runtime.mjs`, `workspace-catalog.mjs`, `orca-adapter.mjs`) và restart **một lần** `andrew-brain.service` lúc05:46:27 UTC+7, PID3728→77443. Preflight `sending=0`, kernel workspace fence giữ trong cửa sổ snapshot/restart;4state/registry/audit/lock files giữ nguyên bytes và mode. Existing accepted/unknown semantics không đổi, không resolve/replay.

Web **http://127.0.0.1:5191/** đã nghiệm thu bằng Chrome cô lập GET-only: catalog/workspace/activity/health/index/assets200,3workspace,6agent cùng fullworkspace462184a9; native activity source `orcaReported` available (Hanbui working tại query), không console/page/network errors. Không chọn agent/mở chat/POST; asset hashes giữ nguyên, không cần frontend rebuild vì chỉ sửa server modules. Snapshot ảnh đã che task/file content.

Desktop **http://127.0.0.1:41021** vẫn catalog503 `MODULE_NOT_FOUND`; GTK65436/reader65551 không đổi. Payload mới đã stage nhưng **desktop adoption pending**; reload trang đơn thuần không nạp lại Node reader. Cần user lưu/giữ toàn bộ draft và consent quit/reopen riêng app theo quy trình trên. Chưa thực hiện bước đó, không nhận desktop đã sửa xong.

Validation42/42 targeted node cases:11resolver+31activity/delivery/legacy/resumed/workspace guards. Syntax checks3server files pass. Không build/test Ticket Analystic hoặc send agent thật. Evidence: `live-after.json`, `web-fixed.png`, `desktop-still-old.png`, `final-state-readback.json`, test TAP và snapshot trong artifact directory.

### Refinement candidate — 16/11/2026 (tTp3ATeIRcWJ)
Operate refinement giữ dark green/amber. User yêu cầu bỏ hai hàng thường trực Giao việc cho agent / Codex local qua Orca; chat/file navigation chỉ xuất hiện khi có file preview. Connection/model/full session identity chuyển vào disclosure accessible cạnh compact Gửi tới native select. Một textarea cho chat và sáu slash commands; menu portal tránh clip, Enter chọn rồi Enter tiếp thực hiện, IME/ShiftEnter/repeat giữ semantics cũ. READ status/pwd giữ source/time/unknown và được đọc khi normal chat pending nếu catalog cho phép; model/permissions chỉ focus, mcp/skills giữ native consent/ledger. Unknown/multiline không fallback chat. Lệnh lỗi, menu/agent/workspace switch không làm mất draft. Không thêm native tools hoặc quyền.
Context vẫn trên composer; controls/footer/activity/resize/recovery/workspaces giữ. Source scope App, NativeCodexChat, CommandBar, workspace.css; không đổi backend hoặc runtime resolver. Source candidate và fixture chưa đồng nghĩa desktop live adopt; mọi userwindow/draft giữ nguyên, chưa close/reload. Ticket Analystic STOP.

### UI refinement deployed — 16/11/2026 06:02–06:04 UTC+7
Đã publish exact candidate dist vào web và installed desktop, giữ oldhashedassets; không restart service hoặc reload/close userwindow. Liveweb5191 GET-only health/catalog/workspace/activity/assets200,3workspaces/6agents,0console/pageerror; DOM không còn hai permanentrows/separatecommandinput, còn1textarea và compacttarget. Source/runtimefix3servermodules và4state/receipt/audit/registry/lockfiles nguyênhash. ServicewebPID77443 khôngđổi.
Currentdesktop metadata lúcdeploy là GTK79504/reader79620/origin41817 (khác mốc65551/41021 trước; task này không khởi động/thayprocess). Fresh isolatedcontext từ41817 trảcatalog200 và assets/layout mới; KHÔNG chứngminh cửa sổ GTK đangmở đãreload UI. Không tácđộng drafts/window.
Validation:22targetednode PASS;15unique shortcut/refinement/filepreview browsercasesPASS (1mobilefilecase skipped),2cross-workspace draftregressionsPASS; GTK/WebKit synthetic smokePASS với sandbox,IME/selection-vs-execute/status/controls. Tsc+VitebuildPASS. Samefixturebaseline/current: conversationheight tăng191px tại1440x900 và1652x900. Narrowlayout <=1024 dùng tabs; boundary1024/1025 kiểmselect/control đọcđược, disclosure390px trongviewport. Detector mộtlần:4Arialwarnings hiệncó/44advisories/0errors; khôngrerun. Freshreviewer dispositionfix rồi verdictship cho3materialfixes resolved; khôngclaim wholeapp/liveagentchat.
Evidence/baseline/diff/deploy: runtime/agent-artifacts/andrew-brain-ui-refinement-20261116/. No nativeprobe/send/ACK/recovery/model-permissionchange. TicketAnalystic vẫnSTOP.

### Local project catalog — candidate 16/11/2026
Sidebar hiển thị hierarchy Project→workspace từ Orca metadata, giữ rootchild riêng và tên native; sortOrder giảm dần khi đủ rank, không tự gọi thứtự unknown là parity. `discovery` là additiveprojection độc lập với `.items` actionable cùng AndrewTS Tools. BaIDs hiện có/default462184a9/registry giữ nguyên; không routing theo tên. Ngoài scope chỉ disclosure text (path/host/fullID/instance), không chuyển selectedworkspace hoặc request agent/file/chat/intent/state. Backendguards không thay.
Helper `orca-catalog-discovery.mjs` dùng sharedresolver đãverify,2RPC bounded local repo.list/worktree.list,500workspace/100repo cap,timeout5s,coalesced TTL5s và explicitrefresh rate1s. Cache/runtimeidentity fence; failed refresh giữ bảntrước cóstale label/source/querytime,partial/truncated/omittedhost khôngfakecomplete. Projectcount/workspacecount từprojection; countunknown không0giả. API GET không bootstrap/sync/write. UIpartialcatalog giữ actionableitems riêng; stale response cógeneration fence đãcó ởApp, không ghi registry hoặc orphan draft bởi ngoại scope.
Read-only metadata parity không phải quyền điều khiển project khác. External content/actions cần scope riêng; task này không mởfile/agent/chat ngoài root. TicketAnalystic STOP. Candidate!=runtime, deploymentreadback ghi riêng.

### Catalog metadata activation — 16/11/2026 06:20:55 UTC+7
Đúng1restart `andrew-brain.service`, PID77443→122311, loopback5191, sau snapshot+kernel fence và HTTPsending=0.4state/registry/audit/lockfiles giữbyte/mode; accepted2records khôngđổi.3runtimecompatmodules/composer và DESIGNworld giữhash; noextra nativeactions.
LiveGET/browser web5191 đọc3project/10workspace, same-snapshot comparison exactproject/name/fullID/instance/path/host/root/order khớp nativecontemporary. UI3actionable +7metadata-only; defaultAgentWorkSpace462184a9 và registry giữ. Click externaldisclosure phát sinh0requests và không đổiselection. Health/catalog/workspace/activity/assets200, pageerror0, assethashkhớp dist. Đây là parity DANH SÁCHmetadata, không mở quyền điều khiển projectkhác.
DesktopGTK101975/reader102094/origin33573 giữ nguyên; installed3servermodules+diststage nhưng liveAPI chưa códiscovery, vẫn3actionablerows. Freshcontext báo Catalog project chưa sẵn sàng. Khôngclose/reload window códraft. Cần user đãgiữ tấtcảdraft+consent riêng trước quit/reopen đúngapp; khôngcoi servedassets mới làloadedbackend mới.
Validation17uniqueNode tests (5discovery +12workspace/fence),8unique browsercases desktop/mobile gồm cachecold2lần/partial/stale/race/foreignclick/draft; GTKsynthetic3groups7externalPASS với sandbox. Coldfailure không cólastGood:countsnull/—/chưarõ, stale=false; failedrefresh sau success mới cóbảnlưutrước. Reviewer fix→verdictship cho coldcache finding đãresolved; detector1lần4incumbentArialwarnings/44advisories/0errors. Evidence/baseline/snapshot/patch/manifests runtime/agent-artifacts/workspace-parity-diagnosis-20261116/. TicketAnalysticSTOP.

### Color-only refinement — 16/11/2026
Reference ggw3sKxfi8J2 replaces green/amber with neutral black/gray surfaces and restrained cyan accent. Canvas #111315; rail #1a1a1a; raised/selected #252728/#2c2e2f; text #d4d4d4/#b0b0b0; accent/focus #63b3df/#6dc7ff. Warning/error/success keep distinct labeled semantic colors. Layout/DOM/typography/spacing/geometry/icon shape/motion/breakpoints/behavior are locked; no new toggle. CSS color literals only; source TSX, native binding, data, registry, receipts and all server modules remain unchanged. No userwindow reload or service restart; runtime readback documented after publish.

### Color palette deployed — 16/11/2026 06:40:53 UTC+7
User reference ggw3sKxfi8J2 applied as color-only: neutral canvas #111315, rail #1a1a1a, selected #2c2e2f, cyan accent #63b3df/focus #6dc7ff, readable gray text; semantic labeled success/warning/error retained. CSS proof after masking color literals is byte-identical;37TS/TSX/server source hashes unchanged.14paired fixture scenes desktop1440/mobile390 measured4449visible nodes with0geometry/font/spacing differences; GTK10structuralboxes identical at sameviewport/settledstate. No DOM/spacing/font/motion/breakpoint/behavior changes.
Active text minimum5.93:1, control border3.64:1, focus9.99:1, error6.39:1. The preexisting disabled removal-submit opacity0.45 remains (3.116:1, inactive-control WCAG exemption); no opacity changed. Color-vision emulation deuteranopia/protanopia/tritanopia retained labels. Fresh reviewer dispositionSHIP for color-only candidate; detector once5incumbentArialwarnings/42advisories/0errors. Tsc/buildPASS.
Exactdist copied web+installed,0restart/0userwindowreload. Fresh Chrome5191 and desktoporigin33573 shownewpalette,assets hash-equal,health/catalog200,0console/pageerror. Service122311 unchanged;4state/registry/audit/lockfiles byte/mode unchanged. Current desktopGTK101975/reader102094 kept; servednewassets do not prove loadeduserwindow adopted. Fixture-owned server/window processes stopped; no real agentprobe/send/ACK or permissions/systemtheme changes. TicketAnalysticSTOP.
Evidence runtime/agent-artifacts/brain-colors-20261116/: reference.webp; before/after-<scene>-<width>.png; geometry-comparison.json,color-only-proof.json,contrast-summary.json; gtk-before-final/gtk-after-final snapshots+gtk-geometry-proof.json; live-after.json/live-web-colors.png/desktop-origin-colors.png; protected0700/0600baseline/deployment manifests.

### Checklist task details — candidate 16/11/2026
Enter hoặc nút thêm ở inline title mở dialog, không ghi task theo keystroke. Popup có title prefilled/editable/required(1–500 ký tự trim), miêu tả multiline optional(4.000), priority low/normal/high/urgent(defaultnormal); Cancel trái/Add phải/X trênphải, Escape và focus trap/restore. Enter trong description xuống dòng, title Enter/IME không tạo task. Chỉ nút Add explicit gọi save; pending chốngdouble, error giữfields. Cancel/X/Escape khôngAPI, inline title và draftdetails theo workspace giữ.
New reader GETworkspace taskFeatures.version2; POST /api/workspace/tasks/create yêu cầu version2/fullworkspace/requestUUID+intent/Origin. Servervalidate, atomicstate lock, hash exactnormalizedpayload+scope và durable taskCreateRequests ledger; duplicate cùngID trảsame task, changedpayload409, removedtask khôngresurrect. GET tasks/create-status chỉread. Lostresponse khôngautoreplay; Kiểm tra kết quả trước, khi chưa córeceipt thì user cóthể explicitAdd cùngUUID. Request/payload tạm lưu sessionStorage scoped fullworkspace đểreload khôngtạorequestmới; storagefailed blocktrướcsend. Invalid/misbound persisted draft failclosed giữraw, không âmthầmbỏUUID.
Taskdata additive title/description/priority. GETprojection legacytext→title/descriptionempty/normal, khôngrewrite data. ExistingIDs/done/custommetadata/order giữ; tick chỉđổi done. Oldreader baseline thực đãtest tick+legacytitleadd khôngstripnewfields hoặc ledger. UIv2 nóiunsupported khioldreader thiếucapability; dedicated create route trênoldreader405 khôngsavepartialfields. OldUI vẫn tạo legacytitle-only task, newUI đọcdefaultnormal. Khôngedit/sort/sync/AI/Helpdesk action mới; task-to-chat chỉ điền draft(title+description+non-normalpriority), khôngautosend.
Scopeserverintent/fullworkspace guard giữ. Popup rowbadge darkgray/cyan + goldhigh/redurgent, textlabels không chỉmàu. Production taskstate chưa đượccreate/delete trongnghiệmthu; testfixture/mockonly. Rollout backend cần approval đãcó tốiđa1Brainrestart sau snapshot/writeidle; desktopstage khôngclose/reload userwindow. Candidate!=loadedruntime. TicketAnalysticSTOP.

### Task-details activation — 16/11/2026 16:46:55 UTC+7
Đã restart đúng1lần `andrew-brain.service`, PID3336→60014 sau snapshot/kernel fence/HTTPsending0. Web5191 GETworkspace có taskFeatures.version2/idempotentCreate; popup titleprefill/descriptionempty/prioritynormal/Addenabled, Cancel giữinline; livevalidation chỉGET + clientpreview,0POST/0taskcreated.4state/registry/audit/lockfiles byte+mode unchanged, production taskcount0 giữ. Health/catalog/workspace/assets200 và hash-equal, khôngconsoleerrors.
DesktopGTK12843/reader12957/origin42759 giữ nguyên;2servermodules+dist đãstage nhưng liveAPI chưa cótaskFeatures. FreshUIAdd disabled vớiunsupportednotice thay vì gửi mấtfields. Khôngclose/reload userwindow. Baseline actualoldAPI SHAa50f0b26... trùnginstalled trướcstage, mtime12Nov trướcreaderstart16Nov15:58; testactualoldcode cùngstate vớinewreader xácminh tick/legacyadd và concurrentnewcreate khôngstrip metadata/ledger.
Tests12uniqueNode (5task+7workspace),18unique browser (14task/shortviewport +4existingchecklist),GTKdialog/row syntheticPASS. IncludesIME/Enter/Cancel/focustrap/lostresponse+reload/sameIDretry/unsupportedoldreader/misbounddraft/storagefailure/legacyprojection/valid4priorities/limits/foreignscope/deletedreceipt noresurrection. ReviewerSHIP;detectoronce4Arialwarnings/35advisories/0errors. Tsc/VitePASS; nonblockingchunk>500KB advisory (no dependencyinstall). Task-to-chat fills draft only. No production taskPOST/delete/nativeprobe/send/ACK;TicketAnalysticSTOP.
Evidence runtime/agent-artifacts/task-details-20261116/: reference.webp, baseline/deployment manifests, mixed-reader-proof.json, live-after.json, live-web-dialog-crop.png/live-desktop-unsupported-crop.png, protected-final.json, GTKcaptures and task-dialog/row/uncertain desktop/mobile captures in .impeccable/review. Masked first livecaptures are not used for modal visual acceptance; cropped captures show the complete dialog safely.

### File rail toggle — candidate16/11/2026
References0WokPfTUNuBB/WdIHXl5dFt6N. Desktop “Ẩn cột file” besideFolder&file heading/count; when hidden, “Hiện cột file” remains in top agenttoolbar. LucidePanelRightClose/Open, title/ARIA labels and aria-expanded/controls; focus transfers to the matching visible button. State is window-local/defaultvisible, no DB/settings/native Orca layout actions.
File aside/tree remain mounted. CSS zeroes the third grid track only on desktop; existing ResizeObserver clamps checklist/chat widths while retaining preferred ratio. Search,expandedtree,scroll,selectedfile/preview and chatdraft/session stay; toggle does not change fetch dependencies or remountchat/SSE. Scroll saved/restored throughref+layout effect. At<=1024px mobile Files tab still openspanel regardlessdesktop preference; keyboard crossing transfersfiletogglefocus toFiles tab. CtrlK ondesktop revealsfilepanel beforefocusingsearch. No automaticfile/agentselection or allowlist changes.
Palette xámđen/cyan, all other controls/taskdialog/native receipts remain. Scope App/workspaceCSS onlyplusbehavior test/docs, no backendrestart. Installeddiststage is not loadeddesktop adoption; neverclose/reload draftwindow. TicketAnalysticSTOP.

### File rail UI deployed — 16/11/2026 18:52 UTC+7
Exactdist đãcopyweb+installeddesktop;0service restart/0userwindowreload. Live isolatedcontexts5191 và desktoporigin41461 đều before960px→hidden1248px→restored960px (+288px); focusẨn→Hiện→Ẩn đúng, selectedworkspace giữ,0newrequests do toggle,0pageerrors,health/assets200/hash-equal. Freshcontext không chứngminh cửa sổ GTK đangmở đãnạpJSmới; giữdraft/window, không tựclose/reload.
Targetedbrowser2behaviorcasesPASS (2intentionalviewportskips), covering desktop1440/1920,1106/mobile390/crossingbreakpoint,scroll/search/expanded/selectedfile/preview/draft, samechatDOM/SSE count1,noextra fileGET. Measured236/288/308px freed; ratio60 retained and existingclamp unchanged. GTK2syntheticPASS: +288px,scroll160restored,sameDOM/stream/filecounts,sandboxenabled. Tsc/buildPASS with preexistingchunkadvisory. Fresh reviewerSHIP; detectoronce4Arialwarnings/35advisories/0errors. No liveagent/taskwrite/probe.
4state/receipt/audit/registry/lockfiles byte+modeunchanged;25server/resizer sourcefiles hashunchanged. Runtimecompat, taskmetadata, palette, recovery preserved. Evidence runtime/agent-artifacts/file-rail-toggle-20261116/ and .impeccable/review/rail-*.png/rail-width*.json. TicketAnalysticSTOP.

### Catalog load repair — Orca 1.4.261, 16/11/2026
Ảnh Z5QSkxJEzmiq là cửa sổ đã mở nhưng catalog lỗi503/ENOENT. Orca chuyển metadata.js từ runtime/ sang runtime/profile/; đây là lỗi phụ thuộc layout module nội bộ, không phải mất workspace. Catalog root và project discovery nay đọc qua public CLI JSON `status`, `repo show/list`, `worktree list`, chỉ `--environment local`, whitelist metadata, timeout/buffer bounds và runtimeId snapshot fence. Shim/current mount/launcher realpath, owner/mode, expected filesystem identities và version được kiểm trước/sau subprocess; không hardcode đường mount. CLI read không phụ thuộc thư mục out/cli và không nhận method ghi/generic RPC.
Resolver nội bộ hỗ trợ legacy/split/split-profile cho activity/receipt; chỉ exact entry missing mới chọn layout khác, transitive missing/export sai vẫn lỗi. Khi internal client không sẵn sàng, catalog public vẫn đọc được, controls phụ thuộc native bị khóa; không thay binding/send/recovery/version/permission gates. Không đọc chat/history hay gửi probe.
40 targeted tests PASS (runtime/layout/cache, public command whitelist/projection/identity/runtime changes, catalog independence, discovery, activity/delivery/workspace guards). Không thay UI/dist/task fields/brain data. Stage payload không đồng nghĩa reader desktop đang mở đã nạp module mới; cần consent giữ draft rồi quit/reopen đúng app nếu reader cũ còn lỗi. Không tự đóng/reload cửa sổ. Ticket Analystic STOP.
Evidence: runtime/agent-artifacts/app-load-Z5QSkxJEzmiq/ (reference.webp, diagnosis.json, tests.log, baseline/deployment/readback).

### Runtime readback — 16/11/2026 20:06 UTC+7
Đúng một restart andrew-brain.service, PID60014→188195, sau snapshot và HTTPsending0/fences. Web5191 actual Chrome GET-only: health/index/assets/catalog/workspace/activity200, 3project/10workspace metadata,3workspace trong scope, default462184a9 giữ; không pageerror và render đầy đủ. Index/assets giữ nguyên bản file-rail/task-dialog/palette, không frontendbuild hay đổi UI.4state/registry/audit/lockfiles byte+mode nguyên, accepted/unknown receipts giữ.
DesktopGTK174397/reader174511/origin41435 vẫn chạy, chưa được đóng/reload.4serverpayload đãstage nhưng actual oldreader /api/workspaces còn503/ENOENT; assets200 không đồng nghĩa app usable. Pending: user lưu/xác nhận giữ draft trước native quit đúng com.ankenry.AndrewBrain và gtk-launch một lần; nghiệmthu origin mới/catalog/render sau đó. Chưa thực hiện quit/reopen. Không livechat/task write/nativeprobe; TicketAnalysticSTOP. Evidence: live-web.png, live-desktop.png, live-after.json, catalog-verified.json, deployment-20261116T130608Z/continuity.json.

### Durable requests + general recovery — candidate 16/11/2026
Request state is independent of the UI tail: metadata-only version1 sidecar records exact session/workspace/request/hash/source-offset/turn/outcome and checkpoints. Atomic writes under existing workspace lock; original transport records, receipt bytes and legacy/status audit preserved. Public hash matching is bounded by source fence and time; unique non-null turn + exact terminal event + public final required for completion. Duplicate/ambiguous/compacted-away evidence remains unknown with explicit recovery, not automatic replay or expiry-completed.
Frontend uses backend durable outcome to settle queued attempts after bubble eviction. A request ID is saved before POST, scoped fullworkspace+UUID; reconnect/reload reads it, never autosends. Lost-response readback uses sameID. Explicit retry when server has no record reuses the sameID+originalcontent and durable server reservation; never a new UUID. Draft consumption is once per exact submitted revision/identity; later identical draft survives delayed/replayed acknowledgements and target switches.
Generic “Đối chiếu yêu cầu”→explicit checkbox→“Xác nhận bỏ chờ yêu cầu” is a wait release only. Fresh original/current metadata proof, sameUUID/workspace, oldtarget/live guard, currentidle/readiness, CAS record+receipt digest, idempotency and shared operation fence apply. Source/time and identities are visible. No fakecompleted/autoACK/extraEnter. Legacy broad chat/native ACK routes reject; valid historical /status audit remains readable. Raw edits by an old reader cannot settle new version1/durable unknown records in the new reader. Native /mcp,/skills remain native UI, not AI turns; version gates unchanged. Model/permission only explicit controls; verified oldnonlive unknown chat can stop blocking independent controls while chat wait still needs resolution.
Current implementation lives in request-journal/public-request-metadata/request-recovery + workspace-api/request-resolutions/receipt-observation/orca-adapter/codex-shortcuts; shared UI NativeCodexChat/RequestRecovery/CommandBar/chat-attempt. Layout/palette/file rail/taskdetails/nativebinding preserved. No new protocol session/provider/model. Public lifecycle docs: https://learn.chatgpt.com/docs/app-server ; local terminal rollout adapter is separately tested, not advertised as the app-server API.
Candidate status: specific25801acc bounded metadata found no exact public hash, so outcome remains unknown; originalrecord not released. Native real app→Orca→Codex→app acceptance and desktop adoption require coordinated idle target/emptycomposer and draft-safe window consent. Synthetic fixtures are not production delivery proof. Installed/runtime status recorded in task handoff after deployment. TicketAnalysticSTOP.

### C1–C5 review candidate; ROLLOUT HOLD — 16/11/2026
- C1: không dùng khoảng5giây để gắn user vào context sau. Chỉ explicit turnID hoặc native turn boundary đi trước; user boundary khác/compaction/thiếu association giữunknown. IDs null không chứngminh completion.
- C2: bỏ file-size/endOffset ở transport return. Incremental checkpoint đọc delayed flush/token writes/partial lines đến đúng newline; bounded32MiB/4s. Existing endOffset không được dùng làm semantic boundary.
- C3: exact GET request trực tiếp cập nhật persisted attempt/outbox/pending, kể cả ngoài recent100. Settled/released không relock sau tail eviction; running/unknown/notfound giữ guard. Draft mới cùngtext khôngclear.
- C4: occurrence ownership bền vững theo session/turn/hash/public timestamp; đối chiếu mọi record registered (cảsettled/released), không chỉpending hoặc threshold30s. Claim được giữqua release/restart; mộtoccurrence không hoàn tất2request.
- C5: awaited/coalesced refresh; unknown/disconnected/stale không thànhidle. Positive native readiness + exact source/foreground PID/binding được kiểmtrước reserve và sát dispatch, native adapter kiểm lại; pre-dispatch refusal ghi not_dispatched, khôngfakecompleted. Phiên mới chỉ có header chưa có lifecycle giữunknown; không tựwarm-up/probe. Native CLI text+Enter không cóatomic empty-composer guard; requireAgentStatus sendable củaRPC không dùng được cho compoundtext+Enter. Appfence khôngkhóa usergõnative; residualrace được ghi rõ, khôngclaimnativeinputempty.
HOLD: chưadeploy/restart/reconcile actual258/liveprobe. Request258 vẫnunknown vì bounded public hashscan trướcHOLD khôngmatch; cần explicituserconfirmationnếu muốnrelease. Cácfile candidate cósẵn, runtime vàinstalledpayloadgiữnguyên. Candidate build nằmriêng trong runtime/agent-artifacts/durable-request-repair-20261116/candidate-dist-reviewed. Bản buildđầu trót dùngdist mặcđịnh; đãkhôi phụcindex/assetsbaseline ngay, disclose trongbuild-isolation.json; khôngforcereloaduserwindow.

### Containment — 17/11/2026 12:32:59 UTC+7
Source-backed web had externally started11:56:16 (PID5358) before worker resume. Under explicit containment approval and all3namespace operationfences +4transactionlocks, sending0, stopped andrew-brain.service exactlyonce via systemctl; graceful exit0, inactive/dead/MainPID0, TCP5191refused. No restart/unit/enablement change; enabled state remains and can autostart again until the separately proposed immutable-release amendment is approved.
Original4state/audit/registry/fence files byte+mode unchanged; no production requestjournal. Two new empty0600operationfences remain for previously absent namespaces; transient task locks released. Desktop17643/17759/origin36367 unchanged, no close/reload/staging. C1–C5 candidate/test work isolated; no actual258release/probe. Evidence: runtime/agent-artifacts/durable-request-repair-20261116/containment-20261117/. Rollout amendment there at ROLLOUT-AMENDMENT.md is proposal only; no unit/drop-in/release path applied.

### Review handoff — durable candidate, 17/11/2026
C1 also keeps an implicit final from a different explicitly identified user/turn from completing the old target. A terminal event without the target's public final leaves outcome unknown/public_final_missing, not falsely running/completed. C4 pins known occurrence ownership across release/restart; a distinct later occurrence may complete a new request. Identical content after a released, unowned unknown request remains ambiguous (unowned_historical_same_hash) and uses explicit recovery; no time-threshold workaround or false attribution. Journal read validation rejects missing consent/identity and terminal rows without turn/receipt/final proof.
The reviewed candidate is not activated: web5191 contained/stopped, installed desktop unchanged. Live one-shot acceptance and immutable release amendment await Hanlead coordination/review. Do not interpret fixture passes or UI review as live delivery proof.

### P1/P2 candidate — 17/11/2026, HOLD retained
P1 separates final frontier from an already proven user association. Any intervening unassociated user boundary, including missing text/timestamp, clears implicit final ownership; an explicit final-A + terminal-A remains valid. Checkpoint parser revision4 invalidates older cache interpretations; original requests/audits are not rewritten.
P2 uses one serialized UTF-8 budget (16 MiB) for reader/writer/admission preflight. Serialization and same-version validation happen before a temp file is opened. Over-budget commits preserve the last readable journal, mode, outcomes, occurrence ownership and audit. Known storage failures are latched per reader and stop new native dispatch/recovery writes; checklist reading/writing uses the still-readable committed store. The preflight is not a reservation for unbounded future growth: if persistence fails after accepted input, outcome stays unknown/pending and the UI reports the storage issue without replay.
File fsync→rename→directory fsync is explicit. Before-rename failure keeps old commit; directory-sync failure after rename is COMMIT_UNCERTAIN and requires exact readback. Fault injection/order tests do not establish power-loss durability. No automatic retention, sharding, truncation or cleanup is implemented. A pre-existing oversized/corrupt store needs a separately reviewed lossless maintenance plan; it is never silently reset or partially trusted.
Packaging remains task-owned/offline. New manifests distinguish sourceMode, snapshotMode and release mode; no chmod of user source/state. The original core snapshot/manifests remain unchanged. Unit/drop-in/production path changes and live pilot remain pending review/HOLD lift.
