# Andrew Brain

## Bố cục Workspace — 10/11/2026

Màn chính theo ảnh Đại tá cung cấp `https://capture.avada.io/i/g4MUCONkt8Ra`: Work Space ở rail trái; agent ở thanh trên; checklist giữa trái; chỉ thị cho agent giữa phải; cây folder/file ngoài cùng bên phải. Trên màn nhỏ, dùng các tab Công việc/Giao việc/Files; ArrowLeft/Right, Home/End và Ctrl+K hỗ trợ bàn phím. Thư viện ghi chú cũ nằm ở nút **Thư viện Brain**.

- Checklist được lưu riêng tại `~/.local/state/andrew-brain/workspace.json`, không sửa note hay status Helpdesk. Cập nhật giữa reader desktop và web được khóa và ghi nguyên tử.
- Folder/file lấy từ project hiện tại theo Git, gồm thay đổi chưa commit; loại file bí mật, dotfiles, dữ liệu runtime, dependency và build. Preview chỉ đọc, tối đa 256 KB, không theo symlink hay đường dẫn ra ngoài workspace.
- Agent strip lấy metadata Orca đã xác minh trong đúng workspace. Khi chọn agent Codex, chat ràng buộc terminal handle, process incarnation, workspace và native session ID của chính process đang chạy. Không mở một Codex thứ hai hoặc thay account/model/permissions.
- Chat hai chiều đọc các message công khai từ hội thoại Codex local đang mở của agent đó: câu hỏi, câu trả lời và cập nhật tiến độ. Bộ lọc loại bỏ raw reasoning, system/developer messages, tool arguments/results và subagent sessions. Trạng thái **Đang suy nghĩ / Đang xử lý / Đang trả lời** và thời gian lấy từ lượt thực; không hiển thị suy nghĩ nội bộ.
- Chỉ gửi khi người dùng bấm **Gửi tin nhắn** hoặc Enter (Shift+Enter xuống dòng; Ctrl/Cmd+Enter vẫn dùng được). Nội dung được đưa qua stdin vào Orca CLI trong bộ nhớ; không nằm trong OS argv hay biến môi trường. Mở app, chọn agent hoặc kết nối lại không tự gọi model hay gửi prompt.
- Request ID và hash chống gửi trùng cả sau khi reader khởi động lại. Biên nhận input khác với kết thúc lượt trả lời. Mất kết nối không được coi là hoàn thành; kết nối lại chỉ đọc tiếp, không gửi lại. Native session đổi cần người dùng chọn lại agent.
- Lịch sử nội dung vẫn nằm tại Codex; app giữ nội dung hiển thị trong bộ nhớ và lưu riêng hash/ID/trạng thái của request tại workspace state, không sao chép transcript. Lượt chưa rõ kết quả bị chặn gửi lại; người dùng có thể đối chiếu Orca rồi xác nhận đã kiểm tra.

API đọc `/api/workspace` và `/api/workspace/file`; chat `/api/workspace/chat` và `/api/workspace/chat/events` cần intent của cửa sổ, stream NDJSON chỉ chứa hội thoại công khai. POST checklist/tin nhắn cần đúng Origin, JSON và intent. Vault API vẫn chỉ đọc, AI theo nguồn vẫn chưa kết nối. Cấu hình workspace desktop được installer ghi tại `~/.local/opt/andrew-brain/desktop/workspace.json`; không sao chép vault hoặc credentials.

## Ứng dụng desktop — 10/11/2026

Mở **Andrew Brain** bằng icon dưới Home trên desktop hoặc tìm trong danh sách ứng dụng. Bản Linux dùng cửa sổ GTK 3 và WebKitGTK riêng, không mở tab Chrome. Mỗi lần mở app tự khởi động reader chỉ đọc trên một cổng loopback riêng; đóng cửa sổ thì reader dừng. Bấm icon lần nữa đưa cửa sổ hiện có lên trước.

```sh
npm run desktop:install
npm run desktop
npm run test:desktop
```

Bộ cài build React production, chép UI, reader và dependency `yaml` vào `~/.local/opt/andrew-brain`, rồi đăng ký `com.ankenry.AndrewBrain.desktop` tại `~/.local/share/applications` và thư mục Desktop được `xdg-user-dir` xác định. Dữ liệu `/home/avada/avada-brain` không được sao chép vào bộ cài. Máy cần `/usr/bin/node` từ 20.19, `/usr/bin/python3`, PyGObject, GTK 3 và WebKit2 4.1; máy triển khai hiện đã có các dependency này.

Reader desktop độc lập với service web cổng 5191. WebKit dùng bộ nhớ phiên riêng, không dùng profile Chrome; sandbox bật, không có Node bridge cho UI, điều hướng trong app chỉ đến đúng origin reader. Link HTTP/HTTPS do người dùng chọn mở bằng ứng dụng mặc định. Chat Codex local qua Orca đã kết nối; trợ lý AI theo nguồn trong Thư viện Brain vẫn chưa cấu hình. App không ghi vào vault hay tự đồng bộ Git.

Kiểm tra cửa sổ desktop với dữ liệu synthetic, không chụp ghi chú thật:

```sh
/usr/bin/python3 desktop/andrew_brain.py --smoke-test
```

Lệnh này dùng riêng `tests/fixtures/vault`, kiểm tra UI thực trong WebKit và lưu ảnh tại `.runtime/desktop-smoke/native-window.png`. Trạng thái cửa sổ thật nằm ở `~/.cache/andrew-brain/desktop-status.json`, không chứa nội dung ghi chú. Phần chạy web local bên dưới vẫn có thể dùng riêng khi cần.

App cá nhân web local: đọc/tìm ghi chú Markdown và chọn nguồn cho câu hỏi. Giao diện **Nguồn cạnh câu hỏi**, dark/developer. **AI theo nguồn chưa kết nối** trong Thư viện Brain; chat agent ở Workspace dùng phiên Codex local qua Orca riêng biệt.

## Chạy local — service từ 06/11/2026

URL giữ nguyên: **http://127.0.0.1:5191/**. Một Node process phục vụ `dist/` và `/api/*` cùng origin trên5191; không còn phụ thuộc Vite hoặc API5190 cho đường chạy thường.

```sh
systemctl --user status andrew-brain.service
systemctl --user start andrew-brain.service
systemctl --user stop andrew-brain.service
systemctl --user restart andrew-brain.service
journalctl --user -u andrew-brain.service -n 40 --no-pager
curl http://127.0.0.1:5191/api/health
```

Unit `~/.config/systemd/user/andrew-brain.service`, source copy `systemd/andrew-brain.service`; Node `/usr/bin/node`, cwd app, `PORT=5191`, `UI_PORT=5191`. `Restart=on-failure`, enabled dưới user `default.target`: tự chạy cùng user manager khi đăng nhập. `Linger=no` giữ nguyên; không hứa host24/7 hoặc chạy khi chưa login. Process do systemd user quản lý, không phụ thuộc terminal Codex. Không system service/sudo/LAN/tunnel, không ghép cgroup TS Management/Trace.

Nếu sửa source: dùng dependency app-local đã pin, `npm run build` rồi restart đúng `andrew-brain.service`. Bản build chỉ phục vụ index/assets; PRODUCT/DESIGN/.impeccable/server/tests/.runtime và file bí mật không được phục vụ.

### Chế độ development tùy chọn

Node20.20.2 hiện có, dependency pin trong lockfile. Dừng service Andrew Brain trước khi dùng lại port5191, rồi trong thư mục app chạy riêng `npm run api` (5190) và `npm run dev` (Vite5191 proxy về5190). Không cần development mode để người dùng mở app. PID preview cũ trong `.runtime/preview-processes.json` là lịch sử05/11, không được dùng để kill process hiện tại; runtime mới ở `.runtime/service-status.json` và `systemctl --user show`.

## Dữ liệu và giới hạn

- Mặc định đọc `/home/avada/avada-brain`. `BRAIN_ROOT` là cấu hình server, không nhận đường dẫn từ browser.
- Allowlist: `00-inbox`, `01-to-do`, `10-daily`, `20-meetings`, `30-projects`, `50-learning`, `60-guides`, `70-decisions`. Chỉ Markdown, bỏ README, dotfiles, private/secrets/auth/logs/session/memory/credential/key folders và symlink. Frontmatter `private: true` hoặc `sensitivity: private|secret|confidential` không được index.
- Ví dụ có dấu sample/example/template/mẫu hoặc `example: true` được gắn nhãn. Hai guide public từ template chỉ được nhận diện “Từ template” khi path+SHA256 khớp manifest có commit nguồn; thay nội dung thì không còn nhận diện như bản template nguyên vẹn. “Ghi chú cá nhân” là nhóm còn lại trong vault cá nhân, không chứng minh tác giả.
- Source ID ổn định theo relative path; `sourceHash` theo nguyên byte nội dung UTF-8; revision/cursor gắn snapshot. Ghi chú quá 1 MiB không bị cắt: API báo index chưa đầy đủ. Không có background scan; tải khi GET hoặc người dùng bấm tải lại.
- Markdown không render HTML thô. Image ngoài không tự tải; link http/https chỉ mở khi người dùng chọn, có noopener/noreferrer. Wikilink được hiển thị kèm danh sách nguồn liên quan, chỉ mở target duy nhất trong allowlist.
- Source selection và draft của thư viện Brain chỉ ở bộ nhớ tab, mất khi reload; tối đa 8 nguồn. Không ghi vào brain, không git commit/push, không DB hoặc migration. Các route vault/provider chỉ nhận GET; phương thức ghi trên các route này trả 405. POST riêng của Workspace tuân theo quyền chủ động và intent mô tả ở trên. Host/Origin ngoài allowlist bị từ chối.
- Đây là read-only boundary của app local, không phải OS sandbox chống người có cùng quyền tài khoản sửa filesystem đồng thời. `realpath/lstat/O_NOFOLLOW` và revision checks giảm lỗi traversal/race thông thường; không hứa atomic CAS với mọi chương trình ngoài app.

## AI theo nguồn trong Thư viện Brain còn cần gì?

Người dùng chưa chọn provider/model/auth. Chọn một API hỗ trợ text-only/no-action tools, cấu hình credential chỉ ở server, kiểm quyền và thực hiện smoke được duyệt trước khi nối UI. Không dùng OAuth Codex như bearer cho endpoint tự suy đoán, không fallback generic agent/TS Elite/Hermes. Hiện chỉ `/api/provider` trả trạng thái và hướng dẫn; nút gửi disabled có lý do, không trả lời mô phỏng.

## Kiểm tra

```sh
npm test
npm run build
npm run test:browser
```

Browser test dùng Chrome có sẵn, profile cô lập, server ephemeral và vault synthetic trong `tests/fixtures/vault`. Chặn request ngoài app fixture; không gọi AI/Helpdesk. Captures ở `.impeccable/review/`, không chứa note riêng. Dữ liệu test `.runs` được giữ local và gitignored; không tự xóa artifacts.

`BRAIN_FIXTURE=1` chỉ gắn nhãn fixture khi chạy test; không dùng nó để gọi dữ liệu thật là minh họa. Thư mục brain thật không được dùng để chụp ảnh kiểm thử.

## Kiểm chứng chat Codex local — 10/11/2026

Backend kiểm binding terminal/process/workspace/session, loại nội dung riêng, UTF-8 từng phần, mất nguồn và chống gửi trùng qua restart. Browser fixture kiểm lịch sử, thinking trước câu trả lời, nhận phản hồi, reload/reconnect và đổi nguồn. Smoke WebKit thật gửi vào adapter synthetic và kiểm đã thấy thinking rồi nhận phản hồi; không gửi lệnh thử tới agent thật. Đối chiếu agent thật chỉ đọc lại câu hỏi/câu trả lời có sẵn.

Transport gửi là Orca CLI; đường nhận là reader của public messages trong structured session file mà đúng native Codex process đang mở. Đây không phải một app-server Codex mới hay provider API mới. Nếu phiên chưa mở, không phải Codex hoặc binding không xác minh được, chat báo lỗi và không tự thay bằng agent khác.

## Điều chỉnh khung làm việc — 10/11/2026

Theo ảnh `https://capture.avada.io/i/Zmug4QPQxAnS`, focus của ô Thêm công việc bao quanh cả khung, gồm icon và nút thêm; input không có vòng focus riêng bên trong. Kéo thanh chia có tay nắm giữa checklist và chat sang trái/phải để đổi độ rộng. Có thể Tab tới thanh chia, dùng ←/→ (Shift để đổi nhanh), Home/End tới giới hạn, Enter hoặc double-click để chia đều. Tỷ lệ giữ trong cửa sổ hiện tại; không sửa dữ liệu checklist hay phiên agent. Desktop giữ checklist tối thiểu 280px và chat 320px khi đủ chỗ; cửa sổ hẹp tự giới hạn khoảng kéo, mobile vẫn dùng các tab.

## Xóa task — 10/11/2026

Mỗi dòng checklist có nút thùng rác **Xóa công việc** ngay cạnh nút đưa vào chat, theo ảnh `https://capture.avada.io/i/k0YZwFY8LdiF`. Bấm nút xóa đúng task đó khỏi checklist đang lưu trên máy, cả task cần làm và đã hoàn thành. Trong lúc chờ, task được khóa thao tác; xóa thành công cập nhật bộ đếm và thông báo. Nếu lỗi, task vẫn hiện; thông báo hướng dẫn bấm thùng rác để thử xóa lại. Nút Tải lại checklist chỉ đọc lại danh sách và đóng lỗi, không tự xóa. Thao tác không xóa note, source hay tác vụ của agent.

## Tên phiên, context và cấu hình Codex — 10/11/2026

- Đổi tên: bấm bút chì trên chip agent, hoặc chuột phải → **Edit tên phiên** (bàn phím: Shift+F10). Nhập tên, bấm Lưu tên hoặc Hủy/Escape. Tên được đồng bộ bằng Orca terminal rename và lưu nhãn theo đúng workspace/terminal/incarnation; tên không dùng để định tuyến agent hay đổi vai trò phiên. Đổi tên giữ nguyên native chat và bản nháp.
- Context: thanh **đã dùng / tổng tokens** nằm ngay trên composer, lấy `token_count.info.last_token_usage.total_tokens` và `model_context_window` của native session. Không lấy tổng token cộng dồn hay đếm ký tự. Khi compact hoặc model đổi, chờ mẫu mới; mất kết nối giữ mẫu cuối có nhãn. Không có mẫu thì ghi Chưa có số liệu.
- Dưới ô chat có Quyền, Model và Tốc độ. Danh sách model đọc catalog local của đúng Codex home; trạng thái model/quyền đọc metadata SQLite chỉ đọc của đúng session/path, service tier chỉ hiện khi được native session báo. Inline controls cần Codex 0.167 trở lên. Unknown/unsupported được hiển thị rõ, không đoán model/quyền/Fast.
- Người dùng chọn thì app gửi lệnh inline có cấu trúc qua Orca vào đúng phiên: `/model <id>`, `/model --speed=standard|priority`, `/permissions <profile-id>`. Không tự đổi cấu hình khi mở app; không sửa config.toml hay mở Codex thứ hai. Fast dùng session-only model speed, không gọi toggle `/fast` để tránh thay mặc định chung.
- Chờ lượt đang chạy kết thúc trước khi đổi cấu hình. Input acceptance khác với đã áp dụng. Request có ID chống lặp; khi còn chờ, app đối chiếu metadata/stream. Nếu Codex hỏi xác nhận quyền thì người dùng xử lý tại Orca, app không tự bấm/đáp approval. Chưa rõ quyền hoặc delivery thì chặn gửi tiếp; sau khi đối chiếu có nút Đã kiểm tra trong Orca. Nối lại không tự gửi lại cấu hình.

Kiểm thử điều khiển dùng adapter/catalog/runtime synthetic. Đối chiếu phiên thật chỉ đọc binding, catalog, runtime metadata và token counts; không tự đổi model, quyền, speed hoặc tên agent thật để thử.


## Composer và shortcut Codex — 11/11/2026

Ngay dưới Context, trước Agent nhận việc có ô **Lệnh Codex**. Gõ `/` mở sáu gợi ý; ↑/↓, Home/End chọn, Enter đầu chỉ điền lệnh; Enter nữa hoặc **Chạy** thực hiện. Escape đóng menu, giữ nội dung. Composer cũng nhận slash đầu dòng đầu. Lệnh lạ/nhiều dòng giữ draft và báo chưa hỗ trợ, không gửi thành chat thường.

- Enter dùng cùng gate/request ID với Gửi; Shift+Enter xuống dòng. IME/composition, Enter lặp, menu selection, empty, disconnected, busy, permission hoặc delivery chưa đối chiếu không gửi nhầm.
- `/status`: READ metadata từ binding process/workspace/session, runtime row đúng phiên và mẫu token_count. Có nguồn/thời điểm đọc/thời điểm mẫu/unknown-stale. Không raw native output, không refresh quota, không model call. `/pwd` chỉ đọc cwd đã bind.
- `/model`, `/permissions`: focus controls hiện có; chỉ lựa chọn tiếp theo của người dùng mới thay giá trị.
- `/mcp`, `/skills`: bare native commands đã xác minh cho0.167.x; chỉ khi user chủ động và idle. `/mcp` liệt kê MCP tại Orca; `/skills` mở picker tại Orca, gọi skill bằng `$skill` trong prompt. Menu app không gọi từng tool trực tiếp, không full terminal parity.
- Native ledger riêng `nativeCommandRequests`: accepted khác completed. Pending khóa chat/controls. Hoàn tất/đóng picker hoặc kết quả tại Orca rồi bấm **Đã hoàn tất thao tác tại Orca**; app ghi xác nhận của người dùng, không tự trả lời permission prompt hoặc giả native completion.
- Không replay sau lỗi/reload. Request ID chưa có phản hồi được giữ trong sessionStorage theo binding (không nội dung/auth). GET Tải lại lệnh chỉ reconcile; không tìm thấy receipt vẫn chặn, không suy là chưa gửi. Nếu receipt không xuất hiện cần đối chiếu hỗ trợ, không tự xóa guard để thử lại.

GET `/api/workspace/chat/shortcuts` và `/status` cần intent/binding; POST `/shortcut` và `/shortcut/acknowledge` cần JSON/Origin/intent/confirm/request ID. Backend từ chối raw slash tại route chat, giữ ledger chat/settings cũ.

Test dùng fixture/synthetic, không probe agent thật. Web/desktop dùng cùng bundle/routes. Chép bản mới không tự reload cửa sổ desktop đang mở; hãy giữ nội dung cần thiết trước khi tự đóng/mở lại để nạp reader/UI mới.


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
