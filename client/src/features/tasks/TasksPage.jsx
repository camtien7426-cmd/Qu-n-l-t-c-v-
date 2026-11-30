import { Link, useParams } from "react-router-dom";
import { api } from "../../api.js";
import { useApi } from "../../useApi.js";
import { useAuth } from "../../context/AuthContext.jsx";
import TaskSearchList from "./TaskSearchList.jsx";

// API chưa trả sẵn subtaskProgress thì tự đếm từ danh sách công việc con
function withProgress(task) {
  if (task.subtaskProgress) return task;
  const subtasks = Array.isArray(task.subtasks) ? task.subtasks : [];
  return {
    ...task,
    subtaskProgress: {
      done: subtasks.filter((s) => s.status === "DONE").length,
      total: subtasks.length,
    },
  };
}

// Khai báo ngoài component để hàm không đổi giữa các lần render (tránh gọi API lặp)
// Lỗi tải hiện ngay trong danh sách nên tắt toast ({ toast: false }).
async function loadTasks(projectId, params) {
  const query = new URLSearchParams(params).toString(); // tự mã hóa tiếng Việt và khoảng trắng
  const data = await api.get(`/projects/${projectId}/tasks?${query}`, { toast: false });
  if (Array.isArray(data)) return data.map(withProgress);
  return { ...data, items: (data?.items ?? []).map(withProgress) };
}

// Ném lỗi khi thất bại để Kanban đưa thẻ về cột cũ và hiện thông báo
async function changeTaskStatus(taskId, status) {
  await api.patch(`/tasks/${taskId}`, { status }, { toast: false });
}

// Trang công việc của một dự án: tìm kiếm, lọc, sắp xếp, phân trang, danh sách và Kanban
export default function TasksPage() {
  const { projectId } = useParams();
  const { user } = useAuth();
  const projects = useApi("/projects");

  const project = Array.isArray(projects.data)
    ? projects.data.find((p) => p.id === Number(projectId))
    : null;
  const members = project?.members ?? [];
  // Vai trò thật của người đang đăng nhập trong dự án này (chưa biết thì chưa cho đổi trạng thái)
  const role =
    user?.id == null
      ? null
      : (members.find((m) => String(m.userId) === String(user.id))?.role ?? null);

  return (
    <div className="space-y-4">
      <div>
        <Link to={`/projects/${projectId}`} className="text-sm text-indigo-600 hover:underline">
          ‹ Thống kê dự án
        </Link>
        <h1 className="text-xl font-bold text-slate-900">
          Công việc{project ? ` – ${project.name}` : ""}
        </h1>
      </div>

      {/* Không biết vai trò thì mọi thẻ bị khóa: báo rõ lý do thay vì khóa im lặng */}
      {projects.error && (
        <p
          role="alert"
          className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-800"
        >
          Không tải được thông tin dự án nên tạm thời chưa đổi được trạng thái công việc:{" "}
          {projects.error}
        </p>
      )}

      <TaskSearchList
        key={projectId} // đổi key khi chuyển dự án để reset trạng thái tìm kiếm
        projectId={Number(projectId)}
        loadTasks={loadTasks}
        members={members}
        currentUser={user}
        role={role}
        changeTaskStatus={changeTaskStatus}
      />
    </div>
  );
}
