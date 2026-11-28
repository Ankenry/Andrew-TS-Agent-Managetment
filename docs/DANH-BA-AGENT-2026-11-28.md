# Danh bạ agent của Andrew TS Tools

Cập nhật lúc **16:05:41 ngày 28/11/2026** (UTC+7). Đối chiếu trên host Orca local, trong dự án `/home/avada/Andrew Tools CS-TS/Andrew TS Tools`.

Có **9 tên agent** trong quy tắc và tài liệu dự án. Orca liệt kê **6 phiên** ở thời điểm kiểm tra. Trạng thái và mã phiên bên dưới có thể thay đổi khi mở lại terminal hoặc tạo cuộc hội thoại mới.

## Agent và công việc phụ trách

| Agent | Trạng thái Orca | Công việc được ghi nhận | Nguồn |
|---|---|---|---|
| **Hanlead** | `working` | Điều phối agent, giao việc đúng phiên, duyệt kế hoạch trong phạm vi Đại tá đã giao và tổng hợp kết quả. | [Quy tắc điều phối](../AGENTS.md#agent-delegation-visible-sessions) |
| **Hanbui** | `done` | Xây dựng tính năng TS Management. Tài liệu dự án ghi nhận các phần giao diện web, extension và đồng bộ mã nguồn ứng dụng. | [Luồng đồng bộ mã nguồn](<flows/apps-doc-sync (đồng bộ bản sao mã nguồn app làm dự phòng cho Source API).md>) |
| **Hancal** | `done` | Điều tra ticket thường từ nguồn dự án. Luồng check-ticket-v2 dùng các bước điều tra, kiểm tra và viết báo cáo. | [Luồng Hancal](<flows/check-ticket-v2 (luồng 3 vai điều tra-kiểm-viết cho check ticket).md>) |
| **Hachimi** | `done` | Theo dõi ticket Dev Fix và luồng trao đổi Slack liên quan qua skill avada-dev-follow. | [Quy trình Dev Fix](<flows/tickets-dev-fix (section Dev fix trong mục Tickets, theo dõi ticket chờ dev sửa).md>) |
| **Hanski** | `done` | Phụ trách skill feature-follow để đánh giá yêu cầu tính năng từ luồng Slack. Tài liệu cũng ghi nhận công việc đối soát liên kết terminal Orca. | [Luồng Feature](<flows/tickets-feature (section Feature trong mục Tickets, theo dõi ticket Feature Request chờ dev làm).md>) |
| **Hanrul** | `done` | Viết và cập nhật quy tắc theo chỉ đạo, chọn nơi lưu theo phạm vi áp dụng và báo cho Hanlead. | [Quy tắc của Hanrul](../AGENTS.md#rule-writing-hanrul) |
| **Hanlite** | Chưa thấy phiên | Kiểm tra ticket thường theo luồng TS Elite 2, phân loại và xử lý bằng skill tương ứng. | [Quy tắc ticket](../AGENTS.md) |
| **Handfy** | Chưa thấy phiên | Phụ trách ticket Done For You, gồm DFY Accessibility, kiểm tra bằng chứng và đề xuất sửa. | [Luồng DFY Accessibility](<flows/dfy-accessibility (ticket Done For You, nộp report accessibility scan và AI phân tích issue).md>) |
| **Hancom** | Chưa thấy phiên | Được nhắc trong quy tắc kiểm tra storefront và hồ sơ thử nghiệm liên kết terminal. Phân công hiện tại chưa xác minh. | [Hồ sơ liên kết Orca](<flows/codex-orca-binding (cách ly môi trường terminal của agent).md>) |

`working` và `done` là trạng thái lượt xử lý do Orca báo. Một terminal có thể vẫn kết nối sau khi lượt xử lý kết thúc. Với các tên chưa thấy phiên, trạng thái công việc hiện tại chưa xác minh.

## Workspace trong Orca

| Workspace | Agent Orca liệt kê |
|---|---|
| Andrew TS Tools | Chưa thấy phiên |
| Agent Work Space | Hanlead, Hanbui, Hancal, Hachimi, Hanski, Hanrul |
| Check memory | Chưa thấy phiên |

Ba workspace trên dùng chung đường dẫn thư mục dự án. Orca phân biệt chúng bằng workspace ID. Trong **Agent Work Space**, tên agent là nhãn tab của terminal.

## Định danh từng phiên

Mỗi bản ghi được ghép bằng workspace ID và cặp tab/pane. Mã phiên dưới đây do Orca cấp. Mốc cập nhật là thời điểm Orca ghi nhận trạng thái của phiên.

### Hanlead

- Workspace **Agent Work Space** · Host `local` · Loại `terminal` · CLI **Codex**.
- Phiên Orca `20a9ac25-635b-41fc-ab71-bd7bc172815d`.
- Terminal `term_d2643365-c943-4f1f-b804-6878061d9eb7` · Tab `b826ee20-c2b7-4054-8f1b-c113f61cde9d` · Pane `1389d040-6b9c-44a6-af60-ecee05d69ca6`.
- Trạng thái `working`, cập nhật 16:05:40 ngày 28/11/2026. Kết nối terminal: có. Orca báo terminal cho phép nhập: có.

### Hanbui

- Workspace **Agent Work Space** · Host `local` · Loại `terminal` · CLI **Codex**.
- Phiên Orca `5d26a504-c467-4cbb-92a1-a1a34deccaef`.
- Terminal `term_ed72280e-8a2d-4405-ac00-3951ce271194` · Tab `cb2f26ca-8f8b-4879-8653-1022cfcff2c1` · Pane `40944cf9-1974-4dab-b2c6-e3c0a92af88a`.
- Trạng thái `done`, cập nhật 15:53:43 ngày 28/11/2026. Kết nối terminal: có. Orca báo terminal cho phép nhập: có.

### Hancal

- Workspace **Agent Work Space** · Host `local` · Loại `terminal` · CLI **Codex**.
- Phiên Orca `codex_1cf36953_84a2_479a_a9f8_58f56c3c3720`.
- Terminal `term_1ab0408b-0c9f-40d0-8233-8357c7e11f90` · Tab `bf274a48-29b4-4c04-9221-4103e93b1d76` · Pane `c8d3a5f0-ba26-4a74-a430-b5e4509783ed`.
- Trạng thái `done`, cập nhật 15:53:43 ngày 28/11/2026. Kết nối terminal: có. Orca báo terminal cho phép nhập: có.

### Hachimi

- Workspace **Agent Work Space** · Host `local` · Loại `terminal` · CLI **Claude**.
- Phiên Orca `989d6a64-4a09-46a6-a06b-00718d8b7c29`.
- Terminal `term_c1fefe05-c36f-43c9-8472-af85227ed8bd` · Tab `03a196e2-ccc0-4102-902d-216cf7f96081` · Pane `9fdedd05-54e0-425a-97d4-41c6c397b452`.
- Trạng thái `done`, cập nhật 16:04:51 ngày 28/11/2026. Kết nối terminal: có. Orca báo terminal cho phép nhập: có.

### Hanski

- Workspace **Agent Work Space** · Host `local` · Loại `terminal` · CLI **Codex**.
- Phiên Orca `codex_437f0472_a313_4092_bb35_cc5b8148d22c`.
- Terminal `term_e324b02c-2f69-4305-990d-db73a34129d5` · Tab `a4bc6d0e-58cf-4544-9f26-e4760f35c0ff` · Pane `8cd13b0a-1cbd-485f-ab87-9477b2b38c93`.
- Trạng thái `done`, cập nhật 15:53:43 ngày 28/11/2026. Kết nối terminal: có. Orca báo terminal cho phép nhập: có.

### Hanrul

- Workspace **Agent Work Space** · Host `local` · Loại `terminal` · CLI **Codex**.
- Phiên Orca `codex_96230bc2_f145_480b_b840_1e18b4de936f`.
- Terminal `term_f2b177fc-8de3-440e-9174-ca25bbf07879` · Tab `86b72ac3-b847-4514-bd98-c57ca9c78310` · Pane `3058461e-ec3f-4bf2-b595-af8914736eb5`.
- Trạng thái `done`, cập nhật 15:53:42 ngày 28/11/2026. Kết nối terminal: có. Orca báo terminal cho phép nhập: có.

## Cách đối chiếu lại

Dùng các lệnh chỉ đọc sau, đối chiếu tên tab với cùng workspace và pane trước khi giao việc. Theo quy tắc dự án, Hanlead nhận báo cáo cuối, yêu cầu duyệt hoặc trở ngại cần xử lý từ đúng phiên được giao.

```sh
orca worktree list --repo 'name:Andrew TS Tools' --json
orca agent list --worktree 'name:Agent Work Space' --json
orca terminal list --worktree 'name:Agent Work Space' --include-visual-layouts --json
```
