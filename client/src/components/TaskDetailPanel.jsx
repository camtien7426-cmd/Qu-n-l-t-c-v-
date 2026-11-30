import { useState } from "react";
import { api, showToast } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useApi } from "../useApi.js";
import {
  Avatar,
  Loading,
  ErrorBox,
  Empty,
  ProgressBar,
} from "./Common.jsx";
import Button from "./Button.jsx";
import ConfirmDialog from "./ConfirmDialog.jsx";
import TaskForm from "./TaskForm.jsx";
import {
  TASK_STATUSES,
  STATUS_LABEL,
  PRIORITY_LABEL,
  STATUS_STYLE,
  PRIORITY_STYLE,
  canUpdateTask,
  getSubtaskProgress,
  formatTaskDeadline,
  isTaskOverdue,
} from "../utils/taskUtils.js";

export default function TaskDetailPanel({
  taskId,
  project,
  onClose,
  onChanged,
  onOpenTask,
}) {
  const { user } = useAuth();

  const {
    data: task,
    loading,
    error,
    reload,
  } = useApi(`/tasks/${taskId}`);

  const [mode, setMode] = useState("view");
  const [busy, setBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);

  const isLeader = project.role === "LEADER";

  const refresh = async () => {
    await Promise.all([
      reload(),
      onChanged(),
    ]);
  };

  const handleStatus = async (status) => {
    if (
      busy ||
      !task ||
      !canUpdateTask(task, project, user)
    ) return;

    setBusy(true);

    try {
      const result = await api.patch(
        `/tasks/${task.id}`,
        { status },
        { toast: false }
      );

      showToast(
        result.message || "Cập nhật trạng thái thành công!",
        "success"
      );

      await refresh();
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleEdit = async (payload) => {
    if (!isLeader) return;

    const result = await api.patch(
      `/tasks/${task.id}`,
      payload,
      { toast: false }
    );

    showToast(result.message, "success");

    setMode("view");
    await refresh();
  };

  const handleCreateSubtask = async (payload) => {
    if (!isLeader || task.parentId !== null) return;

    const result = await api.post(
      `/tasks/${task.id}/subtasks`,
      payload,
      { toast: false }
    );

    showToast(result.message, "success");

    setMode("view");
    await refresh();
  };

  const handleDelete = async () => {
    if (!isLeader || busy || !task) return;

    setBusy(true);

    try {
      const result = await api.delete(
        `/tasks/${task.id}`,
        { toast: false }
      );

      showToast(result.message, "success");

      setDeleteOpen(false);

      if (task.parentId !== null) {
        onOpenTask(task.parentId);
      } else {
        onClose();
      }

      await onChanged();
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const progress = task
    ? getSubtaskProgress(task)
    : null;

  return (
    <>
      <aside
        className="fixed inset-y-0 right-0 z-40 flex w-full max-w-xl flex-col border-l border-gray-200 bg-white shadow-2xl"
        aria-label="Chi tiết công việc"
      >
        <header className="flex items-center justify-between border-b p-4">
          <div>
            <p className="text-xs text-gray-500">
              Công việc #{taskId}
            </p>

            <h2 className="text-lg font-bold">
              Chi tiết công việc
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Đóng chi tiết công việc"
            className="rounded-lg px-3 py-2 text-xl hover:bg-gray-100"
          >
            ×
          </button>
        </header>

        <div className="flex-1 space-y-5 overflow-y-auto p-5">
          {loading && <Loading />}

          {error && (
            <ErrorBox
              message={error}
              onRetry={reload}
            />
          )}

          {!loading && !error && task && (
            <>
              {task.parentId !== null && (
                <button
                  type="button"
                  className="text-sm font-medium text-brand-600 hover:underline"
                  onClick={() =>
                    onOpenTask(task.parentId)
                  }
                >
                  ← Quay lại công việc chính
                </button>
              )}

              <h3 className="break-words text-2xl font-bold text-gray-900">
                {task.title}
              </h3>

              {mode === "edit" && isLeader ? (
                <TaskForm
                  task={task}
                  members={project.members}
                  onSubmit={handleEdit}
                  onCancel={() => setMode("view")}
                  submitText="Lưu thay đổi"
                />
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${STATUS_STYLE[task.status]}`}
                    >
                      {STATUS_LABEL[task.status]}
                    </span>

                    <span
                      className={`rounded-full px-3 py-1 text-xs font-medium ${PRIORITY_STYLE[task.priority]}`}
                    >
                      Ưu tiên: {PRIORITY_LABEL[task.priority]}
                    </span>
                  </div>

                  <section>
                    <h4 className="mb-2 font-semibold">
                      Mô tả
                    </h4>

                    <p className="whitespace-pre-wrap break-words text-sm text-gray-600">
                      {task.description || "Chưa có mô tả."}
                    </p>
                  </section>

                  <section className="space-y-4 rounded-xl border bg-gray-50 p-4">
                    <div>
                      <p className="mb-2 text-sm font-medium text-gray-500">
                        Người được giao
                      </p>

                      {task.assignee ? (
                        <div className="flex items-center gap-2">
                          <Avatar
                            name={task.assignee.name}
                            src={task.assignee.avatarUrl}
                            size={32}
                          />

                          <span className="text-sm font-semibold">
                            {task.assignee.name}
                          </span>
                        </div>
                      ) : (
                        <p className="text-sm">
                          Chưa giao cho ai
                        </p>
                      )}
                    </div>

                    <div>
                      <p className="text-sm text-gray-500">
                        Thời hạn
                      </p>

                      <p
                        className={`mt-1 font-semibold ${
                          isTaskOverdue(task)
                            ? "text-red-600"
                            : "text-gray-900"
                        }`}
                      >
                        {formatTaskDeadline(task.dueDate)}

                        {isTaskOverdue(task) && " — Quá hạn"}
                      </p>
                    </div>

                    <div>
                      <label className="block">
                        <span className="mb-2 block text-sm font-medium text-gray-500">
                          Trạng thái
                        </span>

                        <select
                          className="input"
                          value={task.status}
                          disabled={
                            busy ||
                            !canUpdateTask(task, project, user)
                          }
                          onChange={(e) =>
                            handleStatus(e.target.value)
                          }
                        >
                          {TASK_STATUSES.map((status) => (
                            <option
                              key={status}
                              value={status}
                            >
                              {STATUS_LABEL[status]}
                            </option>
                          ))}
                        </select>
                      </label>

                      {!canUpdateTask(task, project, user) && (
                        <p className="mt-2 text-xs text-gray-500">
                          Bạn chỉ được xem công việc này.
                        </p>
                      )}
                    </div>
                  </section>

                  {isLeader && mode === "view" && (
                    <div className="flex flex-wrap gap-2">
                      <Button
                        disabled={busy}
                        onClick={() => setMode("edit")}
                      >
                        Chỉnh sửa
                      </Button>

                      <Button
                        variant="danger"
                        disabled={busy}
                        onClick={() => setDeleteOpen(true)}
                      >
                        Xóa công việc
                      </Button>
                    </div>
                  )}

                  {task.parentId === null && (
                    <section className="space-y-4 border-t pt-5">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <h4 className="font-bold">
                          Công việc con
                        </h4>

                        {isLeader && mode === "view" && (
                          <Button
                            variant="secondary"
                            disabled={busy}
                            onClick={() =>
                              setMode("subtask")
                            }
                          >
                            + Thêm công việc con
                          </Button>
                        )}
                      </div>

                      <div>
                        <div className="mb-2 flex justify-between text-sm">
                          <span>
                            {progress.done}/{progress.total} hoàn thành
                          </span>

                          <span>{progress.percent}%</span>
                        </div>

                        <ProgressBar
                          percent={progress.percent}
                        />
                      </div>

                      {mode === "subtask" && isLeader && (
                        <div className="rounded-xl border p-4">
                          <TaskForm
                            members={project.members}
                            onSubmit={handleCreateSubtask}
                            onCancel={() => setMode("view")}
                            submitText="Tạo công việc con"
                          />
                        </div>
                      )}

                      {task.subtasks?.length ? (
                        <div className="divide-y rounded-xl border">
                          {task.subtasks.map((child) => (
                            <button
                              key={child.id}
                              type="button"
                              disabled={busy}
                              onClick={() =>
                                onOpenTask(child.id)
                              }
                              className="flex w-full flex-wrap items-center justify-between gap-3 p-3 text-left hover:bg-gray-50"
                            >
                              <div className="min-w-0 flex-1">
                                <p className="break-words text-sm font-semibold">
                                  {child.title}
                                </p>

                                <p className="mt-1 text-xs text-gray-500">
                                  {child.assignee?.name ||
                                    "Chưa giao cho ai"}
                                </p>
                              </div>

                              <span
                                className={`rounded-full px-2 py-1 text-xs ${STATUS_STYLE[child.status]}`}
                              >
                                {STATUS_LABEL[child.status]}
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <Empty>
                          Chưa có công việc con.
                        </Empty>
                      )}
                    </section>
                  )}
                </>
              )}
            </>
          )}
        </div>
      </aside>

      {isLeader && task && (
        <ConfirmDialog
          open={deleteOpen}
          title="Xác nhận xóa công việc"
          message={`Bạn có chắc chắn muốn xóa "${task.title}"? Công việc con và dữ liệu liên quan cũng sẽ bị xóa. Thao tác này không thể hoàn tác.`}
          confirmText="Xóa công việc"
          loading={busy}
          onConfirm={handleDelete}
          onCancel={() => {
            if (!busy) setDeleteOpen(false);
          }}
        />
      )}
    </>
  );
}