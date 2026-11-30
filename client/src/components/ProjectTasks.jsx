import { useAuth } from "../context/AuthContext.jsx";
import TaskSearchList from "../features/tasks/TaskSearchList.jsx";
import { useState } from "react";
import { api, showToast } from "../api.js";
import { Avatar, Loading, ErrorBox, Empty, ProgressBar } from "./Common.jsx";
import Button from "./Button.jsx";
import TaskForm from "./TaskForm.jsx";
import TaskDetailPanel from "./TaskDetailPanel.jsx";
import {
  STATUS_LABEL,
  PRIORITY_LABEL,
  STATUS_STYLE,
  PRIORITY_STYLE,
  getSubtaskProgress,
  formatTaskDeadline,
  isTaskOverdue,
} from "../utils/taskUtils.js";

export function TaskCard({ task, onOpen }) {
  const progress = getSubtaskProgress(task);

  return (
    <button
      type="button"
      onClick={() => onOpen(task.id)}
      className="w-full rounded-xl border border-gray-200 bg-white p-4 text-left transition hover:border-brand-400 hover:shadow-md"
    >
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-gray-400">TASK-{task.id}</span>

        <span
          className={`rounded-full px-2 py-1 text-xs font-medium ${PRIORITY_STYLE[task.priority]}`}
        >
          {PRIORITY_LABEL[task.priority]}
        </span>
      </div>

      <h3 className="break-words font-semibold text-gray-900">{task.title}</h3>

      <p className="mt-2 line-clamp-2 break-words text-sm text-gray-500">
        {task.description || "Chưa có mô tả"}
      </p>

      <div className="mt-3">
        <span className={`rounded-full px-2 py-1 text-xs font-medium ${STATUS_STYLE[task.status]}`}>
          {STATUS_LABEL[task.status]}
        </span>
      </div>

      <div className="mt-4 flex items-center gap-2">
        {task.assignee ? (
          <>
            <Avatar name={task.assignee.name} src={task.assignee.avatarUrl} size={26} />

            <span className="text-sm text-gray-600">{task.assignee.name}</span>
          </>
        ) : (
          <span className="text-sm text-gray-400">Chưa giao cho ai</span>
        )}
      </div>

      <p
        className={`mt-3 text-xs ${
          isTaskOverdue(task) ? "font-semibold text-red-600" : "text-gray-500"
        }`}
      >
        Thời hạn: {formatTaskDeadline(task.dueDate)}
        {isTaskOverdue(task) && " — Quá hạn"}
      </p>

      {progress.total > 0 && (
        <div className="mt-4 border-t pt-3">
          <div className="mb-2 flex justify-between text-xs text-gray-500">
            <span>Công việc con</span>

            <span>
              {progress.done}/{progress.total}
            </span>
          </div>

          <ProgressBar percent={progress.percent} />
        </div>
      )}
    </button>
  );
}

async function loadTasks(projectId, params) {
  const query = new URLSearchParams(params).toString();

  return api.get(`/projects/${projectId}/tasks?${query}`, { toast: false });
}

export default function ProjectTasks({ project, onChanged }) {
  const { user } = useAuth();

  const [creating, setCreating] = useState(false);
  const [selectedTaskId, setSelectedTaskId] = useState(null);
  const [refreshKey, setRefreshKey] = useState(0);

  const isLeader = project.role === "LEADER";

  const refresh = async () => {
    setRefreshKey((key) => key + 1);
    await onChanged?.();
  };

  const handleCreate = async (payload) => {
    if (!isLeader) return;

    const result = await api.post(
      "/tasks",
      {
        ...payload,
        projectId: project.id,
      },
      { toast: false }
    );

    showToast(result.message || "Tạo công việc thành công!", "success");

    setCreating(false);
    await refresh();
  };

  const changeTaskStatus = async (taskId, status) => {
    const result = await api.patch(`/tasks/${taskId}`, { status }, { toast: false });

    showToast(result.message || "Cập nhật trạng thái thành công!", "success");

    setRefreshKey((key) => key + 1);

    // Không hoàn tác trạng thái đã lưu thành công
    // nếu việc tải lại thống kê gặp lỗi.
    try {
      await onChanged?.();
    } catch {
      showToast("Không thể tải lại thống kê dự án.");
    }

    return result.task;
  };

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-gray-900">Công việc</h2>

          <p className="mt-1 text-xs text-gray-500">Quản lý công việc và tiến độ của dự án.</p>
        </div>

        {isLeader && !creating && (
          <Button onClick={() => setCreating(true)}>+ Tạo công việc</Button>
        )}
      </div>

      {creating && isLeader && (
        <div className="mb-5 rounded-xl border bg-gray-50 p-4">
          <h3 className="mb-4 font-bold">Tạo công việc mới</h3>

          <TaskForm
            members={project.members}
            onSubmit={handleCreate}
            onCancel={() => setCreating(false)}
            submitText="Tạo công việc"
          />
        </div>
      )}

      <TaskSearchList
        key={project.id}
        projectId={project.id}
        members={project.members}
        currentUser={user}
        role={project.role}
        loadTasks={loadTasks}
        changeTaskStatus={changeTaskStatus}
        refreshKey={refreshKey}
        onOpenTask={setSelectedTaskId}
      />

      {selectedTaskId !== null && (
        <TaskDetailPanel
          key={selectedTaskId}
          taskId={selectedTaskId}
          project={project}
          onClose={() => setSelectedTaskId(null)}
          onChanged={refresh}
          onOpenTask={setSelectedTaskId}
        />
      )}
    </section>
  );
}
