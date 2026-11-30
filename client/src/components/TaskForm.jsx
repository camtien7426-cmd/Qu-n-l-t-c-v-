import { useState } from "react";
import Button from "./Button.jsx";
import { TextField } from "./Field.jsx";
import {
  TASK_STATUSES,
  TASK_PRIORITIES,
  STATUS_LABEL,
  PRIORITY_LABEL,
  getTaskFormValues,
} from "../utils/taskUtils.js";

export default function TaskForm({
  task,
  members = [],
  onSubmit,
  onCancel,
  submitText = "Lưu công việc",
}) {
  const [values, setValues] = useState(
    () => getTaskFormValues(task)
  );

  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const change = (field, value) => {
    setValues((old) => ({
      ...old,
      [field]: value,
    }));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (saving) return;

    if (!values.title.trim()) {
      setError("Vui lòng nhập tên công việc.");
      return;
    }

    if (values.title.trim().length > 200) {
      setError("Tên công việc không được vượt quá 200 ký tự.");
      return;
    }

    setSaving(true);
    setError("");

    try {
      const payload = {
        title: values.title.trim(),
        description: values.description.trim() || null,
        status: values.status,
        priority: values.priority,
        assigneeId: values.assigneeId
          ? Number(values.assigneeId)
          : null,
        dueDate: values.dueDate || null,
      };

      // Giữ nguyên thời điểm deadline cũ nếu không sửa ngày.
      if (
        task &&
        values.dueDate === getTaskFormValues(task).dueDate
      ) {
        delete payload.dueDate;
      }

      await onSubmit(payload);
    } catch (err) {
      setError(err.message || "Không thể lưu công việc.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="space-y-4"
    >
      {error && (
        <div
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-600"
        >
          {error}
        </div>
      )}

      <TextField
        label="Tên công việc *"
        value={values.title}
        onChange={(e) => change("title", e.target.value)}
        maxLength={200}
        disabled={saving}
        autoFocus
        placeholder="Nhập tên công việc..."
      />

      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-slate-700">
          Mô tả
        </span>

        <textarea
          className="input min-h-[100px] resize-y"
          value={values.description}
          onChange={(e) =>
            change("description", e.target.value)
          }
          disabled={saving}
          placeholder="Mô tả nội dung công việc..."
        />
      </label>

      <label className="block">
        <span className="mb-1.5 block text-sm font-semibold text-slate-700">
          Người được giao
        </span>

        <select
          className="input"
          value={values.assigneeId}
          disabled={saving}
          onChange={(e) =>
            change("assigneeId", e.target.value)
          }
        >
          <option value="">Chưa giao cho ai</option>

          {members.map((member) => (
            <option
              key={member.user.id}
              value={member.user.id}
            >
              {member.user.name}
              {" - "}
              {member.user.email}
            </option>
          ))}
        </select>
      </label>

      <div className="grid gap-4 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-slate-700">
            Trạng thái
          </span>

          <select
            className="input"
            value={values.status}
            disabled={saving}
            onChange={(e) =>
              change("status", e.target.value)
            }
          >
            {TASK_STATUSES.map((status) => (
              <option key={status} value={status}>
                {STATUS_LABEL[status]}
              </option>
            ))}
          </select>
        </label>

        <label className="block">
          <span className="mb-1.5 block text-sm font-semibold text-slate-700">
            Độ ưu tiên
          </span>

          <select
            className="input"
            value={values.priority}
            disabled={saving}
            onChange={(e) =>
              change("priority", e.target.value)
            }
          >
            {TASK_PRIORITIES.map((priority) => (
              <option key={priority} value={priority}>
                {PRIORITY_LABEL[priority]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <TextField
        label="Thời hạn"
        type="date"
        value={values.dueDate}
        onChange={(e) =>
          change("dueDate", e.target.value)
        }
        disabled={saving}
        hint="Thời hạn tính theo giờ Việt Nam."
      />

      <div className="flex flex-wrap justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          disabled={saving}
          onClick={onCancel}
        >
          Hủy
        </Button>

        <Button type="submit" loading={saving}>
          {saving ? "Đang lưu..." : submitText}
        </Button>
      </div>
    </form>
  );
}