# Đặc tả định dạng JSON API - TaskFlow

> **Trạng thái triển khai:** Đã triển khai xác thực, quản lý hồ sơ, thống kê, quản lý dự án, quản lý thành viên, quản lý công việc, công việc con, Kanban, tìm kiếm, lọc, sắp xếp và phân trang. API tạo dự án, công việc và công việc con trả HTTP 201. Đã triển khai chức năng bình luận và thông báo.
- **Base URL:** `http://localhost:5000/api`
- **Xác thực (Authentication):** Các API yêu cầu đăng nhập gửi kèm header:
  ```http
  Authorization: Bearer <token>
  ```
- Định dạng thời gian: Chuẩn ISO 8601 (`YYYY-MM-DDTHH:mm:ss.sssZ`), ví dụ `"2026-11-25T17:00:00.000Z"`.
- Định dạng phản hồi lỗi chung:
  Mọi lỗi từ API đều trả về HTTP status code tương ứng kèm JSON duy nhất trường `error` bằng tiếng Việt:
  ```json
  {
    "error": "Thông báo lỗi bằng tiếng Việt"
  }
  ```
  | Mã HTTP | Ý nghĩa | Ví dụ thông báo |
  |---|---|---|
  | `400` | Dữ liệu đầu vào không hợp lệ / thiếu trường | `{"error": "Tên dự án không được để trống!"}` |
  | `401` | Chưa đăng nhập hoặc token hết hạn | `{"error": "Phiên đăng nhập không hợp lệ hoặc đã hết hạn!"}` |
  | `403` | Không đủ quyền (ví dụ MEMBER thực hiện lệnh của LEADER) | `{"error": "Chỉ trưởng nhóm (LEADER) mới có quyền thực hiện thao tác này!"}` |
  | `404` | Không tìm thấy tài nguyên hoặc sai đường dẫn | `{"error": "Không tìm thấy dự án!"}` |
  | `409` | Xung đột dữ liệu (trùng email, đã là thành viên...) | `{"error": "Người dùng này đã là thành viên của dự án!"}` |
  | `500` | Lỗi xử lý phía máy chủ | `{"error": "Lỗi hệ thống, vui lòng thử lại sau!"}` |

---

## 2. Người dùng (`User`)
*Lưu ý: Không bao giờ trả về các trường `passwordHash`, `resetTokenHash`, `resetTokenExpires`.*

### Đối tượng User cơ bản
```json
{
  "id": 1,
  "name": "Nguyễn Thị Anh Thư",
  "email": "anhthu@example.com",
  "avatarUrl": "/uploads/avatar-1.png",
  "createdAt": "2026-11-22T15:00:00.000Z",
  "updatedAt": "2026-11-22T15:00:00.000Z"
}
```

### Phản hồi khi đăng nhập / đăng ký thành công (`POST /api/auth/login`, `POST /api/auth/register`)
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9...",
  "user": {
    "id": 1,
    "name": "Nguyễn Thị Anh Thư",
    "email": "anhthu@example.com",
    "avatarUrl": null,
    "createdAt": "2026-11-22T15:00:00.000Z",
    "updatedAt": "2026-11-22T15:00:00.000Z"
  }
}
```

---

## 2b. Xác thực và hồ sơ (`/api/auth`)
Mật khẩu được băm bằng `bcryptjs` (cost 10). Token JWT sống 1 ngày (`JWT_EXPIRES_IN`), trình duyệt lưu ở `localStorage` và gửi qua header `Authorization: Bearer <token>`.

| Phương thức | Đường dẫn | Cần đăng nhập | Mô tả |
|---|---|---|---|
| POST | `/api/auth/register` | Không | Đăng ký, trả `201` kèm `{ token, user }` |
| POST | `/api/auth/login` | Không | Đăng nhập, trả `{ token, user }` |
| POST | `/api/auth/logout` | Không | Trả `{ "message": "Đã đăng xuất!" }`; trình duyệt tự xóa token |
| GET | `/api/auth/me` | Có | Trả `{ user }` của người đang đăng nhập |
| PATCH | `/api/auth/me` | Có | Sửa họ tên, gửi `{ "name": "..." }`, trả `{ message, user }` |
| POST | `/api/auth/change-password` | Có | Đổi mật khẩu, gửi `{ currentPassword, newPassword }` |
| POST | `/api/auth/avatar` | Có | Tải ảnh đại diện (`multipart/form-data`, trường `avatar`) |
| DELETE | `/api/auth/avatar` | Có | Xóa ảnh đại diện, trả `{ message, user }` |
| POST | `/api/auth/forgot-password` | Không | Tạo liên kết đặt lại mật khẩu, gửi `{ "email": "..." }` |
| POST | `/api/auth/reset-password` | Không | Đặt mật khẩu mới, gửi `{ "token": "...", "password": "..." }` |

Dữ liệu đăng ký / đăng nhập:

```json
{ "name": "Nguyễn Thị Cẩm Tiên", "email": "tien@example.com", "password": "matkhau123" }
```

- `name`: 2 đến 100 ký tự. `email`: đúng định dạng, không phân biệt hoa thường. `password`: 6 đến 72 ký tự.
- Đăng nhập sai email hoặc mật khẩu đều trả cùng một thông báo `401`; sai quá 10 lần trong 15 phút trả `429`.

**Ảnh đại diện:** chỉ nhận JPG, PNG, WebP (kiểm tra nội dung thật của file), tối đa 2 MB. File lưu ở `server/uploads`, `avatarUrl` có dạng `/uploads/avatar-<userId>-<thời gian>.png`. Tải ảnh mới thì ảnh cũ bị xóa. Chưa có ảnh (`avatarUrl = null`) thì giao diện hiện chữ cái đầu của tên.

**Đặt lại mật khẩu:**
- `forgot-password` luôn trả cùng một thông báo dù email có tồn tại hay không.
- Token ngẫu nhiên 32 byte, database chỉ lưu bản băm SHA-256 (`resetTokenHash`), hạn 15 phút (`resetTokenExpires`), dùng một lần.
- Ở môi trường dev (`NODE_ENV=development`) liên kết được in ra console của server và trả thêm trường `devResetLink`:

```json
{
  "message": "Nếu email đã đăng ký, liên kết đặt lại mật khẩu đã được tạo. Liên kết có hiệu lực trong 15 phút.",
  "devResetLink": "http://localhost:5173/reset-password?token=..."
}
```

- Lỗi: `400` dữ liệu sai hoặc token hết hạn / đã dùng, `401` sai thông tin đăng nhập hoặc chưa đăng nhập, `409` email đã đăng ký, `429` thử quá nhiều lần.

**Bảo vệ API:** middleware `requireAuth` chặn mọi đường dẫn `/api/projects`, `/api/tasks`, `/api/comments`, `/api/notifications`, `/api/stats`. Chưa gửi token trả `401`; token sai hoặc hết hạn trả `401` kèm `"Phiên đăng nhập không hợp lệ hoặc đã hết hạn!"`. Sau middleware, `req.user` chứa `{ id, name, email, avatarUrl, createdAt, updatedAt }`.

---


## 3. Dự án (`Project` & `ProjectMember`)

### 3.1. Quy định chung

- Tất cả API yêu cầu JWT qua header `Authorization: Bearer <token>`.
- Người dùng chỉ được truy cập các dự án mà mình tham gia.
- Vai trò trong dự án: `LEADER` (Trưởng nhóm) hoặc `MEMBER` (Thành viên).
- Mỗi dự án có một trưởng nhóm theo quy tắc nghiệp vụ.
- Người tạo dự án tự động trở thành `LEADER`.
- Không sử dụng `x-user-id`, `userId` hoặc `leaderId` từ client để xác thực người thực hiện.
- Thông tin người dùng trong danh sách thành viên chỉ gồm `id`, `name`, `email`, `avatarUrl`.

### 3.2. Danh sách API

| Phương thức | Đường dẫn | Quyền | Thành công | Mô tả |
|---|---|---|---|---|
| GET | `/api/projects` | Đã đăng nhập | 200 | Danh sách dự án đang tham gia |
| GET | `/api/projects/:id` | Thành viên dự án | 200 | Chi tiết dự án và thành viên |
| POST | `/api/projects` | Đã đăng nhập | 201 | Tạo dự án |
| PUT | `/api/projects/:id` | LEADER | 200 | Cập nhật dự án |
| DELETE | `/api/projects/:id` | LEADER | 200 | Xóa dự án |
| POST | `/api/projects/:id/members` | LEADER | 201 | Thêm thành viên bằng email |
| DELETE | `/api/projects/:id/members/:userId` | LEADER | 200 | Loại thành viên khỏi dự án |
| PATCH | `/api/projects/:id/transfer-leader` | LEADER | 200 | Chuyển quyền trưởng nhóm |
| DELETE | `/api/projects/:id/leave` | MEMBER | 200 | Rời khỏi dự án |

### 3.3. Đối tượng Project

```json
{
  "id": 1,
  "name": "Ứng dụng quản lý tác vụ TaskFlow",
  "description": "Đồ án môn Công nghệ phần mềm",
  "deadline": "2026-12-15T16:59:59.999Z",
  "createdAt": "2026-11-22T15:10:00.000Z",
  "updatedAt": "2026-11-22T15:10:00.000Z",
  "role": "LEADER",
  "memberCount": 1,
  "taskCount": 0,
  "members": [
    {
      "projectId": 1,
      "userId": 1,
      "role": "LEADER",
      "joinedAt": "2026-11-22T15:10:00.000Z",
      "user": {
        "id": 1,
        "name": "Nguyễn Văn A",
        "email": "vana@example.com",
        "avatarUrl": null
      }
    }
  ],
  "_count": {
    "tasks": 0,
    "members": 1
  }
}
```

- `role`: vai trò của người dùng hiện tại trong dự án.
- `memberCount`: tổng số thành viên.
- `taskCount`: tổng số công việc, bao gồm công việc con.
- API thống kê `/api/stats` chỉ tính công việc chính.

### 3.4. Danh sách dự án

`GET /api/projects`

- Chỉ trả về các dự án người dùng hiện tại tham gia.
- Sắp xếp theo `createdAt` giảm dần.
- Response: HTTP 200, mảng các đối tượng Project.
- Nếu chưa tham gia dự án nào, trả về `[]`.

### 3.5. Chi tiết dự án

`GET /api/projects/:id`

- Quyền: LEADER hoặc MEMBER của dự án.
- Response: HTTP 200, đối tượng Project.
- Thành viên được sắp xếp theo thời gian tham gia tăng dần.
- Trả về 403 nếu không phải thành viên.
- Trả về 404 nếu dự án không tồn tại.

### 3.6. Tạo dự án

`POST /api/projects`

Request:

```json
{
  "name": "Ứng dụng quản lý tác vụ TaskFlow",
  "description": "Đồ án môn Công nghệ phần mềm",
  "deadline": "2026-12-15"
}
```

Quy tắc kiểm tra:

- `name`: chuỗi bắt buộc, không được để trống, tối đa 200 ký tự sau khi loại bỏ khoảng trắng hai đầu.
- `description`: chuỗi hoặc null, không bắt buộc.
- `deadline`: ngày hợp lệ theo định dạng `YYYY-MM-DD`, không bắt buộc.
- `deadline` có thể là null hoặc chuỗi rỗng nếu không đặt thời hạn.
- Thời hạn được lưu tại 23:59:59.999 theo giờ Việt Nam (UTC+7).
- Ví dụ: `2026-12-15` được trả về dưới dạng `2026-12-15T16:59:59.999Z`.
- Người tạo được xác định từ JWT.

Response: HTTP 201, gồm `message` và `project` (đối tượng Project).

Thông báo: `Tạo dự án thành công!`

### 3.7. Cập nhật dự án

`PUT /api/projects/:id`

Quyền: LEADER.

Request:

```json
{
  "name": "Tên dự án đã cập nhật",
  "description": "Mô tả mới",
  "deadline": "2026-12-20"
}
```

- Chỉ cần gửi các trường muốn thay đổi.
- Quy tắc kiểm tra dữ liệu giống API tạo dự án.
- Truyền `deadline: null` hoặc chuỗi rỗng để xóa thời hạn.
- Truyền `description: null` hoặc chuỗi rỗng để xóa mô tả.
- Trường không được gửi sẽ giữ nguyên.
- Nếu không có trường hợp lệ cần cập nhật, trả về 400.

Response: HTTP 200, gồm `message` và `project` (đối tượng Project).

Thông báo: `Cập nhật dự án thành công!`

### 3.8. Xóa dự án

`DELETE /api/projects/:id`

Quyền: LEADER.

- Giao diện phải hiển thị hộp thoại xác nhận trước khi xóa.
- Xóa dự án và dữ liệu phụ thuộc theo quan hệ cascade trong database.
- Không xóa tài khoản người dùng.
- Không thể hoàn tác.

Response: HTTP 200.

```json
{
  "message": "Đã xóa dự án!"
}
```

### 3.9. Thêm thành viên

`POST /api/projects/:id/members`

Quyền: LEADER.

Request:

```json
{
  "email": "vanb@example.com"
}
```

- Email phải là chuỗi có định dạng hợp lệ.
- Email được loại bỏ khoảng trắng hai đầu và chuyển thành chữ thường.
- Người dùng phải có tài khoản trong hệ thống.
- Thành viên mới có vai trò MEMBER.
- Không cho phép thêm trùng thành viên.

Response: HTTP 201.

```json
{
  "message": "Thêm thành viên thành công!",
  "member": {
    "projectId": 1,
    "userId": 2,
    "role": "MEMBER",
    "joinedAt": "2026-11-23T13:30:00.000Z",
    "user": {
      "id": 2,
      "name": "Trần Văn B",
      "email": "vanb@example.com",
      "avatarUrl": null
    }
  }
}
```

- 400: Email không hợp lệ.
- 404: Không tìm thấy người dùng.
- 409: Người dùng đã là thành viên dự án.

### 3.10. Xóa thành viên

`DELETE /api/projects/:id/members/:userId`

Quyền: LEADER.

- ID thành viên phải là số nguyên dương hợp lệ.
- Không được xóa trưởng nhóm.
- Chỉ xóa quan hệ thành viên trong dự án hiện tại.
- Các công việc chính và công việc con được giao cho thành viên bị loại sẽ có `assigneeId = null`.
- Không xóa công việc, bình luận hoặc tài khoản người dùng.
- Thao tác loại thành viên và bỏ giao việc được thực hiện trong cùng transaction.

Response: HTTP 200.

```json
{
  "message": "Đã loại thành viên khỏi dự án!"
}
```

- 400: ID không hợp lệ hoặc cố gắng xóa trưởng nhóm.
- 404: Thành viên không thuộc dự án.
- 409: Tư cách thành viên đã thay đổi trong lúc xử lý.

### 3.11. Chuyển quyền trưởng nhóm

`PATCH /api/projects/:id/transfer-leader`

Quyền: LEADER.

Request:

```json
{
  "newLeaderId": 2
}
```

- `newLeaderId` phải là số nguyên dương, không phải chuỗi.
- Người nhận quyền phải là thành viên của dự án.
- Không được chuyển quyền cho chính mình.
- Trưởng nhóm cũ trở thành MEMBER.
- Thành viên nhận quyền trở thành LEADER.
- Hai thay đổi vai trò được thực hiện trong cùng transaction.
- Nếu một thao tác thất bại, transaction được rollback.

Response: HTTP 200.

```json
{
  "message": "Đã chuyển quyền trưởng nhóm cho Trần Văn B!"
}
```

- 400: ID không hợp lệ hoặc chuyển quyền cho chính mình.
- 403: Người thực hiện không còn quyền trưởng nhóm.
- 404: Người nhận quyền không thuộc dự án.
- 409: Thành viên nhận quyền không còn hợp lệ.

### 3.12. Rời khỏi dự án

`DELETE /api/projects/:id/leave`

Quyền: MEMBER.

- LEADER phải chuyển quyền trước khi rời dự án.
- Xóa quan hệ thành viên của người dùng hiện tại.
- Bỏ giao các công việc của người dùng trong dự án hiện tại bằng cách đặt `assigneeId = null`.
- Không xóa công việc hoặc tài khoản người dùng.
- Xóa quan hệ thành viên và bỏ giao việc trong cùng transaction.
- Sau khi rời, người dùng không còn quyền truy cập dự án.

Response: HTTP 200.

```json
{
  "message": "Bạn đã rời khỏi dự án!"
}
```

- 400: Trưởng nhóm chưa chuyển quyền.
- 403: Người dùng không thuộc dự án.
- 409: Vai trò hoặc tư cách thành viên đã thay đổi.

### 3.13. Mã lỗi chung

Tất cả lỗi API sử dụng cấu trúc:

```json
{
  "error": "Nội dung lỗi bằng tiếng Việt"
}
```

| HTTP | Ý nghĩa |
|---|---|
| 400 | Dữ liệu không hợp lệ hoặc vi phạm quy tắc nghiệp vụ |
| 401 | Chưa đăng nhập, JWT không hợp lệ hoặc hết hạn |
| 403 | Không có quyền thực hiện thao tác |
| 404 | Không tìm thấy tài nguyên |
| 409 | Dữ liệu trùng hoặc xung đột trạng thái |
| 500 | Lỗi xử lý phía máy chủ |

---



## 4. Công việc (`Task`) — Người 4 và Người 5

### 4.1. Quy định chung

- Tất cả API yêu cầu xác thực JWT qua header `Authorization: Bearer <token>`.
- Chỉ thành viên dự án được truy cập công việc trong dự án.
- LEADER được tạo, sửa, giao việc và xóa công việc.
- MEMBER chỉ được thay đổi trạng thái công việc được giao cho chính mình.
- Trạng thái (`status`): `TODO`, `IN_PROGRESS`, `DONE`.
- Mức ưu tiên (`priority`): `LOW`, `MEDIUM`, `HIGH`.
- `parentId = null`: công việc chính.
- `parentId != null`: công việc con.
- Công việc con chỉ được tạo tối đa một cấp.
- Không trả về thông tin mật khẩu hoặc token đặt lại mật khẩu.

### 4.2. Danh sách API

| Phương thức | Đường dẫn | Quyền | HTTP thành công | Response |
|---|---|---|---|---|
| GET | `/api/projects/:projectId/tasks` | Thành viên dự án | 200 | Mảng Task hoặc dữ liệu phân trang |
| POST | `/api/tasks` | LEADER | 201 | `{ message, task }` |
| GET | `/api/tasks/:id` | Thành viên dự án | 200 | Task |
| PATCH | `/api/tasks/:id` | LEADER hoặc MEMBER có quyền | 200 | `{ message, task }` |
| DELETE | `/api/tasks/:id` | LEADER | 200 | `{ message }` |
| POST | `/api/tasks/:id/subtasks` | LEADER | 201 | `{ message, task }` |

### 4.3. Đối tượng Task

```json
{
  "id": 10,
  "title": "Thiết kế trang đăng nhập",
  "description": "Hoàn thiện giao diện đăng nhập",
  "status": "IN_PROGRESS",
  "priority": "HIGH",
  "dueDate": "2026-12-15T16:59:59.999Z",
  "projectId": 1,
  "assigneeId": 2,
  "parentId": null,
  "createdAt": "2026-11-22T16:00:00.000Z",
  "updatedAt": "2026-11-22T16:05:00.000Z",
  "assignee": {
    "id": 2,
    "name": "Trần Văn B",
    "email": "vanb@example.com",
    "avatarUrl": null
  },
  "subtasks": [],
  "subtaskProgress": {
    "done": 0,
    "total": 0
  }
}
```

- `assignee`: thông tin cơ bản của người được giao hoặc null.
- `subtasks`: danh sách công việc con, sắp xếp theo thời gian tạo tăng dần, sử dụng ID làm khóa sắp xếp phụ.
- `subtaskProgress.done`: số công việc con đã hoàn thành.
- `subtaskProgress.total`: tổng số công việc con.
- Đối tượng công việc con không có `subtasks` và `subtaskProgress`.

### 4.4. Danh sách, tìm kiếm và lọc công việc

`GET /api/projects/:projectId/tasks`

Quyền: thành viên dự án.

Chỉ trả về công việc chính thuộc dự án hiện tại. Công việc con được đính kèm trong đối tượng công việc chính.

Các query parameter đều không bắt buộc:

| Tham số | Giá trị | Mô tả |
|---|---|---|
| `q` | Chuỗi tối đa 200 ký tự | Tìm theo tiêu đề, không phân biệt hoa thường |
| `status` | TODO, IN_PROGRESS, DONE | Lọc một hoặc nhiều trạng thái |
| `priority` | LOW, MEDIUM, HIGH | Lọc một hoặc nhiều mức ưu tiên |
| `assigneeId` | ID nguyên dương hoặc unassigned | Lọc theo người được giao |
| `due` | overdue, today, next7days, none | Lọc nhanh theo thời hạn |
| `dueFrom` | YYYY-MM-DD hoặc ISO 8601 | Thời hạn từ ngày chỉ định |
| `dueTo` | YYYY-MM-DD hoặc ISO 8601 | Thời hạn đến ngày chỉ định |
| `sortBy` | createdAt, dueDate, priority | Trường sắp xếp |
| `order` | asc, desc | Thứ tự tăng hoặc giảm dần |
| `page` | Số nguyên dương | Trang hiện tại, mặc định 1 |
| `limit` | Số nguyên từ 1 đến 100 | Số công việc mỗi trang, mặc định 50 |

Quy tắc kết hợp:

- Nhiều trạng thái hoặc mức ưu tiên được phân cách bằng dấu phẩy.
- Các giá trị trong cùng bộ lọc status hoặc priority được kết hợp theo OR.
- Các nhóm bộ lọc khác nhau được kết hợp theo AND.
- Tìm kiếm và lọc chỉ áp dụng cho công việc chính.
- `assigneeId=unassigned` lọc công việc chưa được giao.

Ví dụ:

```http
GET /api/projects/1/tasks?q=login&status=TODO,IN_PROGRESS&priority=HIGH
```

### 4.5. Bộ lọc thời hạn

| Giá trị due | Điều kiện |
|---|---|
| overdue | Thời hạn đã qua và trạng thái khác DONE |
| today | Thời hạn thuộc ngày hiện tại theo giờ Việt Nam |
| next7days | Thời hạn từ hiện tại đến trước thời điểm hiện tại cộng 7 ngày |
| none | Công việc không có thời hạn |

- Bộ lọc today và next7days không tự loại bỏ công việc DONE.
- `dueFrom` dạng ngày được tính từ 00:00:00.000 theo UTC+7.
- `dueTo` dạng ngày được tính đến 23:59:59.999 theo UTC+7.
- Khoảng thời hạn bao gồm cả hai đầu mút.
- ISO 8601 phải có thông tin múi giờ rõ ràng.
- Ngày không tồn tại hoặc khoảng thời hạn bị đảo ngược trả HTTP 400.

Ví dụ:

```http
GET /api/projects/1/tasks?dueFrom=2026-12-01&dueTo=2026-12-07
```

### 4.6. Sắp xếp

- Mặc định: `sortBy=createdAt&order=desc`.
- `createdAt`: sắp xếp theo thời gian tạo.
- `dueDate`: sắp xếp theo thời hạn; công việc không có thời hạn luôn nằm cuối.
- `priority`: thứ tự tăng dần LOW, MEDIUM, HIGH.
- ID được sử dụng làm khóa sắp xếp phụ theo cùng chiều để ổn định thứ tự.

Ví dụ:

```http
GET /api/projects/1/tasks?sortBy=priority&order=desc
```

### 4.7. Phân trang

Nếu không gửi cả `page` và `limit`, API trả về mảng Task như trước để tương thích với các chức năng cũ.

Nếu gửi ít nhất một trong hai tham số, API sử dụng phân trang.

- Page mặc định: 1.
- Limit mặc định: 50.
- Limit tối đa: 100.
- Offset `(page - 1) * limit` không được vượt quá 100000.
- `total` là tổng số công việc chính thỏa mãn bộ lọc.
- `totalPages` tối thiểu bằng 1.
- Trang vượt quá số trang hiện có trả về danh sách items rỗng nếu tham số vẫn hợp lệ.

Ví dụ:

```http
GET /api/projects/1/tasks?page=2&limit=20
```

Response HTTP 200 (ví dụ trang vượt quá số trang hiện có):

```json
{
  "items": [],
  "total": 8,
  "page": 2,
  "limit": 20,
  "totalPages": 1
}
```

Response header tương ứng:

```http
X-Total-Count: 8
X-Page: 2
X-Limit: 20
X-Total-Pages: 1
Access-Control-Expose-Headers: X-Total-Count, X-Page, X-Limit, X-Total-Pages
```

Frontend đọc thông tin phân trang từ JSON body.

### 4.8. Tạo công việc

`POST /api/tasks`

Quyền: LEADER.

Request:

```json
{
  "projectId": 1,
  "title": "Thiết kế trang đăng nhập",
  "description": null,
  "assigneeId": 2,
  "dueDate": "2026-12-15",
  "priority": "HIGH",
  "status": "TODO"
}
```

Quy tắc kiểm tra:

- `projectId`: số nguyên dương, bắt buộc.
- `title`: chuỗi không rỗng, tối đa 200 ký tự sau khi loại bỏ khoảng trắng hai đầu.
- `description`: chuỗi hoặc null.
- `assigneeId`: ID dạng số của thành viên dự án hoặc null.
- `status`: mặc định TODO.
- `priority`: mặc định MEDIUM.
- `dueDate`: YYYY-MM-DD, ISO 8601 có múi giờ, null hoặc chuỗi rỗng.
- Ngày dạng YYYY-MM-DD được lưu tại 23:59:59.999 theo giờ Việt Nam.
- Không cho phép client tự thiết lập parentId hoặc các trường ngoài danh sách cho phép.

Response HTTP 201: gồm `message` và `task`.

Thông báo thành công: `Thêm công việc thành công!`

Nếu công việc được giao cho thành viên, hệ thống tạo thông báo TASK_ASSIGNED trong cùng transaction.

### 4.9. Chi tiết công việc

`GET /api/tasks/:id`

Quyền: thành viên dự án.

- Hỗ trợ cả công việc chính và công việc con.
- Response HTTP 200: đối tượng Task.
- Trả HTTP 403 nếu người dùng không thuộc dự án.
- Trả HTTP 404 nếu công việc không tồn tại.

### 4.10. Cập nhật công việc

`PATCH /api/tasks/:id`

LEADER được cập nhật sáu trường:

- title
- description
- status
- priority
- dueDate
- assigneeId

Chỉ cần gửi các trường muốn thay đổi. Không cho phép thay đổi projectId, parentId hoặc ID công việc.

MEMBER chỉ được gửi trường status của công việc được giao cho mình.

Ví dụ:

```json
{
  "status": "DONE"
}
```

Response HTTP 200: gồm `message` và `task`.

Thông báo thành công: `Cập nhật công việc thành công!`

Khi người được giao thực sự thay đổi sang một thành viên khác, hệ thống tạo thông báo TASK_ASSIGNED. Không tạo thông báo trùng nếu người được giao không thay đổi hoặc được bỏ giao.

### 4.11. Xóa công việc

`DELETE /api/tasks/:id`

Quyền: LEADER.

- Xóa công việc chính hoặc công việc con.
- Xóa dữ liệu phụ thuộc theo quan hệ cascade, bao gồm công việc con, bình luận và thông báo liên quan.
- Giao diện yêu cầu xác nhận trước khi xóa.

Response HTTP 200:

```json
{
  "message": "Đã xóa công việc."
}
```

### 4.12. Tạo công việc con

`POST /api/tasks/:id/subtasks`

Quyền: LEADER.

Request:

```json
{
  "title": "Thiết kế biểu mẫu đăng nhập",
  "description": null,
  "assigneeId": 2,
  "status": "TODO",
  "priority": "MEDIUM",
  "dueDate": "2026-12-10"
}
```

- Quy tắc kiểm tra tương tự tạo công việc chính.
- Không gửi projectId hoặc parentId trong body.
- Dự án và công việc cha được xác định từ URL.
- Không cho phép tạo công việc con của một công việc con.

Response HTTP 201: gồm `message` và `task`.

Thông báo thành công: `Tạo công việc con thành công!`

### 4.13. Kanban

Frontend sử dụng API danh sách công việc kết hợp tìm kiếm, lọc và sắp xếp để hiển thị ba cột:

- TODO: Chưa thực hiện.
- IN_PROGRESS: Đang thực hiện.
- DONE: Hoàn thành.

Kéo thả hoặc chọn trạng thái sử dụng:

```http
PATCH /api/tasks/:id
```

```json
{
  "status": "IN_PROGRESS"
}
```

- LEADER được đổi trạng thái mọi công việc trong dự án.
- MEMBER chỉ được đổi trạng thái công việc được giao cho mình.
- Frontend cập nhật trạng thái tạm thời và hoàn tác nếu API thất bại.
- Chế độ danh sách sử dụng 20 công việc mỗi trang.
- Kanban tải tối đa 100 công việc theo bộ lọc hiện tại và hiển thị cảnh báo nếu còn kết quả chưa được tải.

### 4.14. Mã lỗi

| HTTP | Ý nghĩa |
|---|---|
| 400 | Dữ liệu, ID, bộ lọc hoặc phân trang không hợp lệ |
| 401 | Chưa đăng nhập hoặc JWT không hợp lệ |
| 403 | Không phải thành viên dự án hoặc không đủ quyền |
| 404 | Không tìm thấy dự án hoặc công việc |
| 409 | Xung đột khi cập nhật dữ liệu đồng thời |
| 500 | Lỗi xử lý phía máy chủ |

Cấu trúc lỗi:

```json
{
  "error": "Thông báo lỗi bằng tiếng Việt"
}
```

---

## 5. Bình luận và thông báo — Người 6
- Loại thông báo (`type`):`"TASK_ASSIGNED"` | `"NEW_COMMENT"` | `"DUE_SOON"` | `"OVERDUE"`

### 5.1. Ví dụ đối tượng thông báo (`GET /api/notifications`)
```json
[
  {
    "id": 5,
    "type": "TASK_ASSIGNED",
    "message": "Bạn đã được giao công việc \"Xây dựng API quản lý dự án\"",
    "isRead": false,
    "userId": 1,
    "projectId": 1,
    "taskId": 10,
    "createdAt": "2026-11-22T16:00:00.000Z"
  },
  {
    "id": 6,
    "type": "DUE_SOON",
    "message": "Công việc \"Viết API thêm thành viên\" sắp đến hạn trong 48 giờ",
    "isRead": true,
    "userId": 1,
    "projectId": 1,
    "taskId": 11,
    "createdAt": "2026-11-24T17:00:00.000Z"
  }
]
```
### 5.2. API bình luận

| Phương thức | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/tasks/:taskId/comments` | Thành viên dự án | Danh sách bình luận theo thời gian tăng dần |
| POST | `/api/tasks/:taskId/comments` | Thành viên dự án | Tạo bình luận, trả 201 kèm comment |
| PATCH | `/api/comments/:id` | Tác giả và là thành viên dự án | Chỉnh sửa bình luận |
| DELETE | `/api/comments/:id` | Tác giả và là thành viên dự án | Xóa bình luận |

**Quy định:**

- Nội dung bình luận không được để trống và tối đa 2000 ký tự sau khi loại bỏ khoảng trắng ở hai đầu.
- Hỗ trợ bình luận trên công việc chính và công việc con.
- Hiển thị thông tin người gửi, thời gian gửi và thời gian chỉnh sửa.
- LEADER không được sửa hoặc xóa bình luận của người khác.
- Bình luận mới tạo thông báo cho trưởng nhóm, người được giao và những thành viên đã tham gia bình luận, ngoại trừ chính người gửi.

### 5.3. API thông báo

| Phương thức | Đường dẫn | Quyền | Mô tả |
|---|---|---|---|
| GET | `/api/notifications` | Người dùng đã đăng nhập | Danh sách thông báo của bản thân, mới nhất trước |
| GET | `/api/notifications/unread-count` | Người dùng đã đăng nhập | Trả số thông báo chưa đọc |
| PATCH | `/api/notifications/:id/read` | Chủ sở hữu thông báo | Đánh dấu một thông báo đã đọc |
| PATCH | `/api/notifications/read-all` | Người dùng đã đăng nhập | Đánh dấu tất cả thông báo có thể truy cập là đã đọc |

**Bộ lọc:**

- `?unread=true`: Chỉ lấy thông báo chưa đọc.
- `?unread=false`: Lấy tất cả thông báo.

**Các loại thông báo:**

| Loại | Ý nghĩa |
|---|---|
| `TASK_ASSIGNED` | Được giao công việc |
| `NEW_COMMENT` | Có bình luận mới |
| `DUE_SOON` | Công việc sẽ đến hạn trong vòng 48 giờ |
| `OVERDUE` | Công việc đã quá hạn |

**Cơ chế hoạt động:**

- Backend kiểm tra thời hạn mỗi 60 giây.
- Frontend cập nhật thông báo bằng polling mỗi 30 giây.
- Không tạo thông báo thời hạn cho công việc đã hoàn thành hoặc chưa có người được giao.
- Mỗi người nhận chỉ nhận một thông báo thời hạn cho mỗi loại trên cùng công việc.
- Trạng thái đã đọc được lưu trong cơ sở dữ liệu.
- Người dùng không được truy cập thông báo của người khác hoặc thông báo thuộc dự án mà mình không còn là thành viên.
- Tất cả API yêu cầu JWT Bearer hợp lệ.


---

## 6. Middleware phân quyền dự án dùng chung
*File khai báo:* `server/src/middleware/projectAuth.js`

Gồm 2 hàm kiểm tra quyền theo từng dự án (`requireProjectMember` và `requireLeader`). **Lưu ý:** Luôn đặt sau middleware xác thực đăng nhập (`requireAuth`) để có sẵn `req.user`. Middleware xác định người dùng từ `req.user.id` sau khi JWT đã được xác thực.

### Cách hoạt động
**`requireProjectMember`**: Kiểm tra người dùng hiện tại có nằm trong bảng `ProjectMember` của dự án hay không (`LEADER` hoặc `MEMBER`). Hàm tự động tìm `projectId` theo thứ tự ưu tiên sau (mã trên URL luôn thắng `req.body`):
  1. `req.params.projectId` (ví dụ: `/api/projects/:projectId/tasks`)
  2. `req.params.id` trên route `/api/projects/:id`
  3. `taskId` hoặc `id` trên route công việc (ví dụ: `/api/tasks/:id`, `/api/tasks/:taskId/comments`)
  4. `commentId` hoặc `id` trên route bình luận (ví dụ: `/api/comments/:id`)
  5. `req.body.projectId`, chỉ khi URL không có mã nào ở trên (ví dụ: `POST /api/tasks`)

  Sau khi kiểm tra hợp lệ, middleware gắn sẵn `req.project` và `req.projectMember` để controller phía sau dùng lại.

**`requireLeader`**: Kiểm tra vai trò của thành viên trong dự án phải là `"LEADER"`. Nếu thiếu quyền sẽ trả về mã `403` kèm `{ "error": "Chỉ trưởng nhóm (LEADER) mới có quyền thực hiện thao tác này!" }`.

### Ví dụ áp dụng trong các file Route
```javascript
import { requireProjectMember, requireLeader } from "../middleware/projectAuth.js";

// 1. Thao tác dành cho mọi thành viên dự án (LEADER & MEMBER)
router.get("/projects/:projectId/tasks", requireAuth, requireProjectMember, ...);

router.patch("/tasks/:id", requireAuth, requireProjectMember, ...);
router.post("/tasks/:taskId/comments", requireAuth, requireProjectMember, ...);

// 2. Thao tác chỉ dành cho Trưởng nhóm (LEADER)
router.put("/projects/:id", requireAuth, requireProjectMember, requireLeader, ...);
router.delete("/projects/:id", requireAuth, requireProjectMember, requireLeader, ...);
router.post("/tasks", requireAuth, requireLeader, ...);
```


---

## Thống kê (`/api/stats`) — Người 2

*Tất cả API yêu cầu đăng nhập. Quy ước: chỉ tính **công việc chính** (không tính công việc con); "quá hạn" = có hạn đã qua và chưa hoàn thành.*

### Bảng điều khiển (`GET /api/stats/dashboard`)
Tổng hợp trong các dự án mà người dùng tham gia.
```json
{ "total": 14, "todo": 4, "inProgress": 5, "done": 5, "overdue": 2 }
```

### Dự án gần đây (`GET /api/stats/recent-projects`)
Tối đa 5 dự án mới cập nhật gần nhất.
```json
[
  {
    "id": 1,
    "name": "Ứng dụng quản lý tác vụ TaskFlow",
    "description": null,
    "deadline": "2026-12-15T23:59:59.000Z",
    "updatedAt": "2026-11-25T08:00:00.000Z",
    "role": "LEADER",
    "taskCount": 10,
    "doneCount": 4,
    "overdueCount": 2,
    "completionPercent": 40
  }
]
```

### Việc sắp đến hạn (`GET /api/stats/upcoming-tasks`)
Việc chưa hoàn thành có hạn trong 48 giờ tới, sắp xếp theo hạn tăng dần (tối đa 20).
```json
[
  {
    "id": 7,
    "title": "Nộp báo cáo tuần 3",
    "status": "IN_PROGRESS",
    "priority": "HIGH",
    "dueDate": "2026-11-26T09:00:00.000Z",
    "project": { "id": 1, "name": "Ứng dụng quản lý tác vụ TaskFlow" },
    "assignee": { "id": 2, "name": "Trần Văn B" }
  }
]
```

### Thống kê một dự án (`GET /api/stats/projects/:projectId`)
- Quyền: thành viên dự án (`403` nếu không phải thành viên, `404` nếu không có dự án).
```json
{
  "project": { "id": 1, "name": "Ứng dụng quản lý tác vụ TaskFlow", "deadline": null },
  "myRole": "LEADER",
  "total": 10,
  "byStatus": { "TODO": 3, "IN_PROGRESS": 3, "DONE": 4 },
  "completionPercent": 40,
  "overdue": 2
}
```

### Tiến độ từng thành viên (`GET /api/stats/projects/:projectId/members`)
- Quyền: **chỉ trưởng nhóm** (`403` với thành viên thường). Tính theo công việc chính được giao cho từng người.
```json
[
  {
    "user": { "id": 1, "name": "Nguyễn Thị Anh Thư", "email": "anhthu@example.com", "avatarUrl": null },
    "role": "LEADER",
    "total": 4,
    "todo": 1,
    "inProgress": 1,
    "done": 2,
    "overdue": 1,
    "completionPercent": 50
  }
]
```
