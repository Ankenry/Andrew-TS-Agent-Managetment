# Check-in ca Helpdesk bằng token — web và extension TS Management

## Nút Check-in trên extension Chrome máy tính

Trong widget TS Management, mở **Tickets → Check-in**. Nút chỉ bấm nút Check-in trên thẻ ca chính (nút cùng hàng với “Báo cáo ca”) để Helpdesk mở hộp xác nhận của nó. Người dùng kiểm tra tên ca, nhập ghi chú nếu cần và tự bấm Check-in trong hộp thoại để ghi nhận.

- **Đang ở trang Workshift** (`https://helpdesk.avada.net/workshift`): widget bấm thẳng nút trên chính trang đó, không mở tab mới. Widget báo kết quả ở dòng trạng thái: đã mở hộp xác nhận, hộp thoại Helpdesk đang mở, nút bị khóa, có nhiều nút ca chính, hoặc không thấy nút (đã check-in hoặc chưa tới giờ). Chờ nút hiện tối đa 8 giây.
- **Ở trang Helpdesk khác**: widget gửi `open-workshift-checkin` về background. Background mở một tab Workshift trong cùng hồ sơ Chrome, đợi tab tải xong rồi chạy lối tắt một lần trong tab đó.

Logic chọn nút nằm trong `chrome-extension/workshift-checkin.js`, đặt `globalThis.TsWorkshiftCheckin` (`isWorkshiftPage`, `openDialog`). File được nạp làm content script trên Helpdesk chỉ để định nghĩa hàm, tự nó không bấm gì khi tải trang; widget (`widget.js`, nút Check-in ở Tickets) và background (`background.js`, `openWorkshiftCheckin` + `tabs.onUpdated`) gọi cùng hàm này. Lịch tuần có thể có nút Check-in khác; chỉ nút ở thẻ ca chính được bấm, mỗi lần bấm widget tối đa một click. Click chỉ nhận từ người dùng thật (`event.isTrusted`).

Khi cần đăng nhập, ca đã vào, thiết bị bị khóa hoặc trang chưa hiện đúng thẻ ca, người dùng tiếp tục trực tiếp trên Workshift. Mở Workshift bình thường hoặc tải lại trang không kích hoạt lối tắt. Web TS Management chưa có nút này.

Kiểm thử: trang Workshift giả (Playwright headless, route `helpdesk.avada.net`) với nút ca chính hiện ngay/hiện muộn 0,5 giây, đường dẫn `/workshift/`, hộp thoại đang mở và trang không phải Workshift; nút Check-in của lịch tuần không bị bấm. Sau khi cập nhật code, phải Reload extension ở `chrome://extensions` và tải lại tab Helpdesk; nếu background còn bản cũ, widget báo “Unknown extension request.”.

## Phương án dùng token — trạng thái ngày 27/11/2026

**Phương án ghi bằng token chưa được triển khai.** Yêu cầu là check-in thật bằng token `API_AVADA_TICKET` phía server, không phải một link mở Helpdesk hoặc dùng phiên browser của người khác. Đã hoàn thành phần xác minh read-only bên dưới; không kết luận rằng upstream tuyệt đối không có External attendance endpoint.

Ảnh `MjcPRFqfq7dB` là Workshift → Ca làm của tôi → card ca tiếp theo → Check-in. Tên/giờ/ngày ca trong ảnh không được dùng làm dữ liệu hoặc eligibility cố định. Không có check-out/auto check-in trong phạm vi.

## Bằng chứng contract hiện tại

Đọc public production assets từ chính `https://helpdesk.avada.net`, không dùng cookie/Firebase session:

- `assets/index.DpxroKfN.js`: client authenticated `Ke` lấy Firebase currentUser.getIdToken(), gửi `Authorization: Bearer` tới base `/api`.
- Client ca: GET `/api/shifts/my`, GET `/api/shifts/:slug/checks`; Check-in dùng POST `/api/shifts/:slug/checkin`, body có note/type/email/device, type mong muốn `checkin`. Đây là **contract UI/internal**, không phải contract cho `X-API-Key`.
- `assets/MyWorkshiftPage.BXoSNFNg.js`: modal dùng shift.slug, mặc định type checkin; nút dựa trên lịch/checks và UI cho vào sớm10phút. Quy tắc này chưa chứng minh rule server, scope actor, pagination/eligibility/readback hay idempotency.
- `ApiKeysPage.BnBZqOK4.js`/`MyApiTokenPage.DURSQdpB.js`: External API dùng `X-API-Key` dưới `/api/external`, phân quyền từng endpoint. Catalog và tài liệu cá nhân được đọc qua client Firebase: GET `/api/my-api-key/endpoints`, GET `/api/my-api-key/docs`; catalog admin GET `/api/api-keys/endpoints`.
- GET `/api/my-api-key/docs` **không gửi auth** trả401 UNAUTHORIZED. Không gửi token External vào route nội bộ để thử header khác. Source Code API đã trả danh sách app nhưng không có Helpdesk; không có server/router Helpdesk hiện hành từ nguồn này.

Token được load trong process từ `.env_my`, chỉ dùng đúng một GET External đã được xác minh `/api/external/members?limit=1000` bằng X-API-Key, TLS/IPv4, không redirect/retry. HTTP200/success,181member và đúng directory row Andrew `HEYWuzF9rTdG59pE8TNtBKL6W1x1`. Không lưu raw roster, credential/header/body hoặc các member khác. Directory row chỉ chứng minh nguồn đọc hoạt động, **không chứng minh token thuộc Andrew hoặc có quyền check-in của Andrew**.

Không có POST/PUT/PATCH/DELETE Helpdesk, không chấm công thật, không đoán External shift/checkin path, không dùng login/Firebase/cookie, không thử API_AVADA_TICKET_ALL/CRM hoặc key khác. Không tiếp tục Ticket Analystic, không restart notifier/web/Chrome/dịch vụ khác.

## Contract còn thiếu để triển khai an toàn

Một bộ tài liệu/router chính thức áp dụng **cho chính API_AVADA_TICKET** cần xác nhận:

1. Actor/token-owner binding là Andrew, endpoint/scope đọc self; không suy từ tên/roster và không cho browser caller truyền email/member tùy ý để gọi hộ.
2. External method/path/auth/scope để đọc đúng ca hiện tại/tiếp theo của self, trạng thái checks, server eligibility, slug/ID và thời gian authoritative; phân biệt lịch với actual check-in.
3. External method/path/body/scope để self check-in, success/error schema, rule already checked/ca không hợp lệ và idempotency hoặc cách đối soát một write mất response.
4. GET readback xác minh trạng thái/event đúng actor/shift sau click; timeout không có proof phải giữ unknown và không tự retry write.

Trang **API Token cá nhân → Token của tôi làm được gì?** của Andrew cho phép xem thành viên đang trực. Danh sách không có thao tác tự chấm công vào hoặc ra ca làm. Quyền “Tự check-in đào tạo” thuộc luồng đào tạo riêng. Tích hợp trên web bằng token cần endpoint tự chấm công được Helpdesk hỗ trợ cho thiết bị và tài khoản này.

## Luồng được đề xuất sau khi contract được xác minh (chưa triển khai)

- Một server/native-host adapter dùng key phía máy chủ cho cả web5088 và extension; không đưa key vào JS/client storage/argv/log/report.
- GET ca thật và actor tự thân; trước ghi revalidate identity/shift/eligibility. Nút Check-in chỉ enabled khi đủ bằng chứng; loading/already checked/unavailable/auth/unknown rõ. Một explicit user click tạo một request; không auto check-in/check-out.
- Caller theo owner principal/PIN và installed extension origin/native-host allowlist hiện có. LAN được đọc app không tự có quyền chấm công. Không dựa vào consent boolean từ HTTP hoặc caller-supplied email.
- Khóa/CAS/audit riêng phía server dùng chung giữa web và native-host processes để ngăn race/doubleclick; request identity gắn actor/shift. Lost response chỉ readback, không retry POST hoặc hiện fake success. Không chấm công production để nghiệm thu.
- UI web/extension dùng cùng trạng thái/adapter, fixture kiểm cả hai surface. Triển khai/restart web hoặc tác động notifier/Chrome/draft phải có kế hoạch riêng theo handoff.

Nút trên extension dùng hộp xác nhận của Helpdesk. Adapter ghi bằng External API cho web vẫn đang chờ Helpdesk hỗ trợ.

## Artifacts và kiểm chứng

`runtime/agent-artifacts/helpdesk-checkin-20261127/`: public assets + hashes, CONTRACT-EVIDENCE.json, DOCS-ACCESS.json, EXTERNAL-READBACK.json (sanitized), source snapshot và FINAL. `verify-external-read.mjs` là read-only evidence helper, không adapter production và không được gọi từ UI. Không đọc hoặc ghi live attendance ledger; không gọi write để dò quyền.

## Thay đổi

- 27/11/2026: xác minh production internal Firebase flow và External-key read; ghi rõ thiếu External actor/attendance contract và bước unblock; chưa triển khai/chưa check-in thật.

- 27/11/2026: thêm lối tắt Check-in trong widget Chrome máy tính. Người dùng xác nhận trên Helpdesk.

- 28/11/2026: nút Check-in của widget bấm thẳng nút ca chính khi đang ở trang Workshift (không mở tab mới); logic chọn nút gom vào `TsWorkshiftCheckin` trong `workshift-checkin.js` dùng chung cho widget và background; extension 1.4.11.
