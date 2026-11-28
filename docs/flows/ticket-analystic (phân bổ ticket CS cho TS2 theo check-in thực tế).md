# Ticket Analystic — phân bổ ticket CS cho TS2 theo check-in thực tế

## Trạng thái — backend candidate, DB prepared 13/11/2026

Chỉ **TS Management web5088**. Hanski owner scripts/API/DB; Hanbui owner web UI/navigation. Backend/core đã viết theo approval phaseA. Theo approval preparation riêng, DB production đã có10bảng Ticket Analystic và đúng một lượt GET-source budget10 ngày13/11; web chưa restart/nav activation, chưa bật schedule. Không phải tính năng Analytics chấm AI accuracy, không dùng tracing5077, extension hay Andrew Brain.

Tên sản phẩm giữ đúng **Ticket Analystic**. Candidate giúp xem CS-account assignments quan sát được so với manual-confirmed; comparison chỉ tính khi chứng minh được historical actor/member/provenance và toàn cohort online tại event time. Không suy ý định hay sự thiên vị từ số liệu.

## Cách người dùng thao tác

UI dùng date range VN, chọn các phiên check-in thật của Andrew, TS/CS/app/type, assignment kind và provenance. Mặc định assignmentKind=all và provenance=all: không âm thầm bỏ transfer/reassignment hay biến unknown thành manual. Bar/pie/table đọc cùng snapshot và cùng đơn vị observed recipient additions; unique tickets và action counts có nhãn riêng.

Mỗi check-in Andrew bắt đầu một ca thực tế; checkout là đầu mút loại trừ `[checkin,checkout)`. Một ngày có thể nhiều ca, ca có thể qua nửa đêm. Ca đang mở giữ checkOutAt=null; query chỉ clip phép tính tới asOf, không ghi checkout giả. Planned shift labels/giờ lịch không tạo ca, socket/browser online không phải trạng thái trực ca.

Các nhu cầu UI từ handoff `runtime/agent-artifacts/ticket-analystic-ui-plan-20261113/CONTRACT-NEEDS.md` đã được đưa vào backend contract: snapshot/filterEcho, revisions, source coverage, actual intervals, nullable baseline, same-basis paging và stable audit. Phần giao diện đang thuộc Hanbui; tài liệu này không chứng nhận UI/runtime đã nạp. UI flow notes bổ sung sẽ nhập vào chính tài liệu này, không tạo flow thứ hai.

## Luồng request và snapshot

1. GET `/api/ticket-analystic/capabilities` (alias options), members, registry đọc local schema/dữ liệu; không gọi Helpdesk. Nếu chưa có schema, readiness=false và coverage unavailable.
2. GET shifts với from/to hoặc GET summary với filters tạo snapshot bất biến trong bộ nhớ tối đa10phút/64snapshot mỗi process. Response mang contractVersion=`ticket-analystic.v2`, dataMode, serverTime, asOf, snapshotId, revisions, filterEcho, cohort/windows, coverage và data.
3. UI reuse snapshotId cho summary/events/tickets/cs-ranking/members/shifts/registry/coverage; aggregate/list không đọc phiên dữ liệu mới ngầm. Source cập nhật sau đó không sửa snapshot cũ. Refresh chủ động tạo snapshot mới.
4. events/tickets dùng cursor xác thực, bind snapshot/filter/unit/offset, limit1..200. Hết hạn/restart/eviction/filter đổi/cursor sai trả409 CURSOR_STALE. `total` là observed rows toàn snapshot; populationTotal=null khi source universe chưa đầy đủ, không lấy page size làm tổng.
5. `/events/:eventKey` trả rows cùng source event và evidence refs/hash; Helpdesk URL mở ticket, actionID ghi riêng. Không invent anchor hoặc trả transcript/merchant body/token.
6. GETs không sync/mutate. POST sync và PUT registry chỉ hoạt động khi `TICKET_ANALYSTIC_WRITES=on`, qua server-owned existing TS web auth + matching Host/Origin, JSON và `X-Ticket-Analystic-Request: 1`. Extension bị loại. PIN-off remote/proxy không có principal chỉ đọc; không temp key hoặc proxy qua5077 để nâng quyền.

Contract đầy đủ và machine schema/fixture nằm trong `runtime/agent-artifacts/ticket-analystic-20261113/`. `scripts/ticket-analystic/contracts.mjs` là machine source; `generate-fixtures.mjs` sinh v2 fixtures từ cùng metrics/read-api rồi validate. v1 baselines giữ riêng, không dùng để nối UI nữa.

## Normalization và metrics

- Source actor/member IDs là canonical. Description “Added member Andrew” được giữ là **name-only observed addition**, không resolve sang ID Andrew từ directory hiện tại. Unresolved recipients vào bucket riêng, không mất volume.
- Full before/after member ID arrays mới cho exact delta. NewValue snapshot-only không phải grant; createTicket time không thay assignment time. Transfer cần verified delta, không ghép các event gần nhau chỉ vì giống tên. Self relation tách khỏi provenance.
- Human actor/current CS role/authUid/caller-supplied source flag không chứng minh manual. Current external reader đặt unknown; một reviewed producer adapter mới có thể attest exact event ID + evidence hash. Service/automatic/manual không suy từ title/name. Các role hiện tại chỉ hỗ trợ observed CS-account breakdown, có `roleBasis=current`; benchmark đòi effective evidence.
- Registry default roleTS/groupTS2, min sample20; TSL không tự bật. GroupTS2 chứa cả DEV/PM/BA nên không group-only roster. Current observations không backdate membership.
- Mỗi comparable one-recipient grant trong cửa sổ Andrew online tính `E_i += 1/Neligible` nếu i thuộc full cohort đang online lúc event. Unknown roster/attendance hoặc offline recipient không ép vào Neligible. Multi-recipient/self/unknown-source giữ observed nhưng loại khỏi supported benchmark.
- Primary CS metric `andrew_under_allocation=max(E_A−A_A,0)/N`. `deltaSharePp=100*(A_A−E_A)/N`; deficit=E−A, shortfall=max(deficit,0). TVD toàn đội là metric riêng `team_tvd`. Frontend chỉ format.
- Sample20 là threshold cấu hình, không significance. Partial/unavailable =>không full-window winner; verified-subset comparisons có nhãn/sample/coverage. N=0 =>comparison null, không divide0. Known observed0 không đồng nghĩa total0 nếu coverage chưa complete.
- tsIds chỉ lọc recipient rows hiển thị; không làm nhỏ online denominator. CS/app/type/date/shift/operation/provenance lọc cohort. App/type từ current ticket snapshot được ghi CURRENT_TICKET_ATTRIBUTES khi historical attribute chưa có.

## Attendance source và giới hạn access đã kiểm

Ảnh tham chiếu đã xem bằng isolated Chrome; UI “Lịch trực của tôi” có actual check-in15:52 khác planned16:00. Không có member ID/team trong ảnh cắt.

Production client Helpdesk có authenticated GET `/api/shifts/my`, `/api/shifts`, `/api/shifts/:id/checks` (optional all=true), checks có type và createdAt theo UI. Client base/api dùng Firebase Bearer. Existing External X-API-Key gửi internal route nhận401: **auth contract mismatch**, không kết luận không có quyền/history. Chưa có full response để xác minh timestamp/retention/pagination/member mapping; không dùng UI `.find` lấy một cặp để làm timeline nhiều ca. CRM data có thể đồng bộ trễ; actual timestamp và observedAt tách riêng.

BrowserSkill CLI tái dùng được daemon riêng52800, nhưng chỉ có instance “Andrew MCP V2 dedicated”, chưa thấy instance browser cá nhân đã đăng nhập Helpdesk. Default daemon không chạy; không start/restart, không đổi profile/Automation settings, không export token/cookies. Không mở session rồi thay profile để vượt thiếu access. Cần instance đúng được kết nối hoặc durable supported read-only history adapter/export. `CRM_TOKEN` hiện có thuộc Public Admin PAT cho shop, không có contract attendance đã kiểm; không dùng PAT làm Firebase token. `API_AVADA_TICKET_ALL` có cấu hình nhưng tên key không chứng minh endpoint/scope mới; không thử headers/tokens tùy tiện.

External `/members` credential hiện có đủ cho latest state; `/tickets/admin` đủ observed assignment discovery across members. Đây là đường collector thực tế sẵn có sau activation, không chỉ fixture charts. Nó không thể chứng nhận full historical manual counts/expected.

## Dedicated collection và dữ liệu

`source.mjs` chỉ allow GET members/tickets-admin/ticket-actions với params đã kiểm, IPv4/TLS,15s và8MiB bound. Không follow redirect credential, không ghi usage vào service khác, không gửi Helpdesk mutation/notification.401/403 là source auth error;429 lấy Retry-After và kết thúc run có retryAt, không giữ vòng lặp retry nền.

`sync.mjs` chỉ explicit finite run, mặc định OFF; max200requests/45s budget (+in-flight bound), một request tại một thời điểm và250ms gap. Advisory lock một leader. RequestID/digest dedup, checkpoint page/pending tickets và data commit cùng transaction; cursor-loop/range change có reason. Run completed chỉ nghĩa hết công việc bounded hiện tại; coverage vẫn partial khi chưa chứng minh full source.

Admin listing hiện chỉ open/notdeleted. Actions total quan sát được bằng số rows trả về, không có cursor: code không giả pagination hoặc complete; không stop discovery theo ticket.createdAt. Backfill range lọc theo action time khi ingest, vẫn khám phá ticket toàn trang để không mất old-ticket reassignment. Thiếu time giữ quarantine. Đổi range reset cursor với range fingerprint/audit; không reuse checkpoint sai range.

Mỗi run lấy safe member head observations, actualAt=null/reportedTransitionAt+observedAt riêng. Distinct head observations được giữ, không dựng ca cũ; nhiều toggle giữa snapshots và outage vẫn là gaps. `trackingStartedAt` là first successful member observation commit, không cam kết schedule đang chạy. Candidate này chưa đăng ký scheduled collector; scheduleEnabled=false. Ongoing unattended collection cần activation riêng sau khi chốt access/rate budget.

Mười bảng `ticket_analystic_*`: state, registry_versions, member_observations, source_events, assignment_events, attendance_events, coverage, sync_runs, checkpoints, audit. Chỉ dedicated additive migration. Source versions immutable/dedup; conflicts giữ bằng chứng và quarantine. Membership edges/attendance intervals được derive từ event records trong snapshot để tránh hai projection write lệch; attendance revision giữ riêng. Registry Save CAS, actor server-owned audit. Không có retention/delete/reset.

## Files

- contracts.mjs: filters, units, JSON schema, envelopes/error validation.
- assignment.mjs: redaction/normalization/provenance boundary; registry.mjs: policy/effective membership; attendance.mjs: timeline/half-open intervals.
- metrics.mjs: common projection, observed/comparable/ranking; read-api.mjs: immutable snapshots/cursors/routes.
- source.mjs: bounded GET adapter; sync.mjs: finite source run, coverage/checkpoints; store.mjs: dedicated transactions/schema verification/advisory lock/CAS.
- api.mjs: feature read/write dispatcher. `scripts/ts-management-web.mjs` mounts handler after existing web access gate; no startup migration/sync.
- cli.mjs: dedicated verify/migrate/sync; mutation commands require --apply. Uses existing DB connection settings, never prints secrets.
- `db/migrations/20261113_ticket_analystic.sql`:10new tables/indexes only; never invoke generic db:migrate.
- fixtures.mjs/generate-fixtures.mjs and *.test.mjs: synthetic-only test inputs, not imported by live store/source.

## Validation và activation

Run `TICKET_ANALYSTIC_DB_TEST=1 node --test scripts/ticket-analystic/*.test.mjs`. DB test target is fixed isolated database `ticket_analystic_phasea_20261113` with unique ta_test_* schemas retained; no production DDL/drop. Tests cover exact variable cohort expectations, normalization/unknown/name identity, interval edges/conflicts, >1200-row aggregate/pagination, token expiry/filter mismatch, HTTP/auth/source guards,429/no advancement, migration/schema drift/CAS/atomic rollback/dedup/leader lock.

Web activation vẫn cần approval riêng sau Hanbui FINAL: review exact5088 payload/UI → một restart5088 được duyệt nếu cần. Migration và bounded source run bên dưới đã thực hiện, không lặp lại. Không notifier/trace5077/Orca/Brain/extension restart. Plan gốc `runtime/agent-artifacts/ticket-analystic-20261113/ACTIVATION-PLAN.md` là lịch sử trước preparation; handoff hiện hành ở `db-preparation/DB-PREPARED.md`. Giữ old Analytics data/services và mọi drift; không xóa/restore DB đè hoạt động hiện tại.

## DB preparation đã thực hiện — 13/11/2026

Manifest21files khớp trước thao tác. Verify(false) → dedicated transactional migrate --apply → verify(true), chỉ10bảng mới/indexes tương ứng. Đối chiếu columns/constraints/indexes của schema legacy giữ nguyên. Exact requestId `ticket-analystic-activation-20261113-01` được kiểm tra chưa có trước khi chạy; chỉ một run,10GETs, state partial_budget, không error/429/retry. Có2assignment action records:1observed addition và1snapshot-only action; cả2provenance unknown.202member observations và202latest-head state observations, actualAt đều null; không nhập fixture.

First member observation `2026-11-13T12:35:33.616Z` (19:35:33.616 UTC+7); marker trackingStartedAt trong state là `2026-11-13T12:35:33.624Z` (timestamp batch của ứng dụng). Đây là mốc quan sát, không giờ check-in. Population totals, expected và CS winner đều null; default roleTS/groupTS2/min20, registry history trống. Checkpoint còn42tickets; không tự tiếp tục. scheduleEnabled=false, web writes flag unset/OFF, service5088 giữ PID4865 và start time cũ; chưa web/nav activation.

Snapshot web state private và settings redacted nằm trong thư mục preparation0700, artifacts0600. Web state/settings/env/unit files hashes giữ nguyên. `runtime/check-ticket/state.json` đổi hash trong cửa sổ do hoạt động ngoài write scope của task; không đọc nội dung để điều tra writer, không ghi/reset/restore nó. Không tuyên toàn DB/queue byte-identical khi các service khác vẫn chạy. Readback: `db-preparation/CURRENT.json` trỏ snapshot cùng schema-before/after, MIGRATION-READBACK và DB-READBACK. Collector monitoring lâu dài là bước thiết kế/duyệt tiếp, không đồng nghĩa lượt sample10GET này.

## Thay đổi

- 13/11/2026: phaseA backend candidate; contract v2 all observed additions, primary Andrew shortfall, complete route schema + generated fixtures; actual attendance model, partial data preserved; production OFF/chưa activation. UI needs merged from Hanbui handoff; UI implementation verification belongs to Hanbui.
- 13/11/2026 19:35 UTC+7: additive DB preparation + một bounded GET run đã duyệt; web/schedule vẫn chưa activation. Cập nhật trạng thái/readback, giữ code executable và mọi runtime drift.
