// Hàm dùng chung cho dạng danh sách và dạng Kanban.

/** Ngày dạng dd/mm/yyyy theo giờ Việt Nam; `empty` là chữ hiện khi chưa có ngày. */
export function formatDate(value, empty = "Chưa đặt thời hạn") {
  if (!value) return empty;

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return empty;

  return date.toLocaleDateString("vi-VN", { timeZone: "Asia/Ho_Chi_Minh" });
}

/**
 * Việc quá hạn: hạn đã qua so với bây giờ và chưa hoàn thành.
 * Cùng cách tính với backend (`due=overdue`) và trang thống kê.
 */
export function isOverdue(task, now = Date.now()) {
  if (!task?.dueDate || task.status === "DONE") return false;

  const due = new Date(task.dueDate).getTime();
  return !Number.isNaN(due) && due < now;
}

/**
 * Quyền đổi trạng thái, khớp với backend: LEADER đổi mọi việc,
 * MEMBER chỉ đổi việc được giao cho mình. Chưa biết vai trò (role = null) thì không cho đổi.
 */
export function canChangeStatus(task, user, role) {
  if (role === "LEADER") return true;

  return (
    role === "MEMBER" &&
    user?.id != null &&
    task?.assigneeId != null &&
    String(task.assigneeId) === String(user.id)
  );
}
