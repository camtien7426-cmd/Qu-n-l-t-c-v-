import {
  toProjectDateInput,
  formatProjectDeadline,
} from "./projectDate.js";

export const TASK_STATUSES = [
  "TODO",
  "IN_PROGRESS",
  "DONE",
];

export const TASK_PRIORITIES = [
  "LOW",
  "MEDIUM",
  "HIGH",
];

export const STATUS_LABEL = {
  TODO: "Chưa thực hiện",
  IN_PROGRESS: "Đang thực hiện",
  DONE: "Hoàn thành",
};

export const PRIORITY_LABEL = {
  LOW: "Thấp",
  MEDIUM: "Trung bình",
  HIGH: "Cao",
};

export const STATUS_STYLE = {
  TODO: "bg-gray-100 text-gray-700",
  IN_PROGRESS: "bg-blue-100 text-blue-700",
  DONE: "bg-green-100 text-green-700",
};

export const PRIORITY_STYLE = {
  LOW: "bg-gray-100 text-gray-600",
  MEDIUM: "bg-amber-100 text-amber-700",
  HIGH: "bg-red-100 text-red-700",
};

export function canUpdateTask(task, project, user) {
  return (
    project.role === "LEADER" ||
    (
      project.role === "MEMBER" &&
      user?.id != null &&
      task.assigneeId === user.id
    )
  );
}

export function getSubtaskProgress(task) {
  const subtasks = task.subtasks ?? [];

  const total =
    task.subtaskProgress?.total ?? subtasks.length;

  const done =
    task.subtaskProgress?.done ??
    subtasks.filter((item) => item.status === "DONE").length;

  return {
    done,
    total,
    percent: total > 0
      ? Math.round((done / total) * 100)
      : 0,
  };
}

export function isTaskOverdue(task) {
  return Boolean(
    task.dueDate &&
    task.status !== "DONE" &&
    new Date(task.dueDate).getTime() < Date.now()
  );
}

export function formatTaskDeadline(value) {
  return value
    ? formatProjectDeadline(value)
    : "Chưa đặt thời hạn";
}

export function getTaskFormValues(task) {
  return {
    title: task?.title ?? "",
    description: task?.description ?? "",
    status: task?.status ?? "TODO",
    priority: task?.priority ?? "MEDIUM",
    assigneeId: task?.assigneeId == null
      ? ""
      : String(task.assigneeId),
    dueDate: toProjectDateInput(task?.dueDate),
  };
}