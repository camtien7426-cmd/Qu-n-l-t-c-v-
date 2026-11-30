
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { api, showToast } from "../api.js";
import { PROJECTS_CHANGED_EVENT } from "./AppLayout.jsx";
import { Avatar, Empty } from "./Common.jsx";
import Button from "./Button.jsx";
import ConfirmDialog from "./ConfirmDialog.jsx";
import { TextField } from "./Field.jsx";

export default function ProjectMembers({ project, onChanged }) {
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [action, setAction] = useState(null);

  const isLeader = project.role === "LEADER";
  const members = project.members ?? [];

  const notifyChanged = async () => {
    window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));
    await onChanged();
  };

  const handleAddMember = async (e) => {
    e.preventDefault();

    if (busy || !isLeader) return;

    const value = email.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) {
      setError("Vui lòng nhập email hợp lệ.");
      return;
    }

    setBusy(true);
    setError("");

    try {
      const result = await api.post(
        `/projects/${project.id}/members`,
        { email: value },
        { toast: false }
      );

      setEmail("");
      showToast(result?.message || "Thêm thành viên thành công!", "success");

      await notifyChanged();
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleConfirm = async () => {
    if (busy || !action) return;

    if (action.type === "leave" ? isLeader : !isLeader) {
      return;
    }

    setBusy(true);
    setError("");

    try {
      let result;

      if (action.type === "remove") {
        result = await api.delete(
          `/projects/${project.id}/members/${action.member.user.id}`,
          { toast: false }
        );
      } else if (action.type === "transfer") {
        result = await api.patch(
          `/projects/${project.id}/transfer-leader`,
          { newLeaderId: action.member.user.id },
          { toast: false }
        );
      } else if (action.type === "leave") {
        result = await api.delete(
          `/projects/${project.id}/leave`,
          { toast: false }
        );
      } else {
        return;
      }

      setAction(null);

      showToast(
        result?.message || "Thao tác thành công!",
        "success"
      );

      if (action.type === "leave") {
        window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));
        navigate("/projects", { replace: true });
      } else {
        await notifyChanged();
      }
    } catch (err) {
      showToast(err.message || "Thao tác thất bại!", "error");
    } finally {
      setBusy(false);
    }
  };

  const dialogTitle =
    action?.type === "remove"
      ? "Xác nhận xóa thành viên"
      : action?.type === "transfer"
        ? "Xác nhận chuyển quyền"
        : "Xác nhận rời dự án";

  const dialogMessage =
    action?.type === "remove"
      ? `Bạn có chắc chắn muốn xóa "${action.member.user.name}" khỏi dự án? Các công việc được giao cho người này sẽ trở về trạng thái chưa có người thực hiện.`
      : action?.type === "transfer"
        ? `Bạn có chắc chắn muốn chuyển quyền trưởng nhóm cho "${action.member.user.name}"? Sau khi chuyển quyền, bạn sẽ trở thành thành viên.`
        : `Bạn có chắc chắn muốn rời khỏi dự án "${project.name}"? Bạn sẽ không còn quyền truy cập dự án này.`;

  const confirmText =
    action?.type === "remove"
      ? "Xóa thành viên"
      : action?.type === "transfer"
        ? "Chuyển quyền"
        : "Rời dự án";

  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-base font-bold text-gray-900">
          Thành viên dự án ({members.length})
        </h2>

        {!isLeader && (
          <Button
            variant="danger"
            disabled={busy}
            onClick={() => setAction({ type: "leave" })}
          >
            Rời dự án
          </Button>
        )}
      </div>

      {isLeader && (
        <form
          onSubmit={handleAddMember}
          noValidate
          className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-end"
        >
          <div className="flex-1">
            <TextField
              label="Email thành viên"
              type="email"
              placeholder="Nhập email thành viên..."
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              disabled={busy}
            />
          </div>

          <Button type="submit" loading={busy && !action}>
            Thêm thành viên
          </Button>
        </form>
      )}

      {error && (
        <div
          role="alert"
          className="mb-4 rounded-lg bg-red-50 p-3 text-sm text-red-600"
        >
          {error}
        </div>
      )}

      {members.length === 0 ? (
        <Empty>Dự án chưa có thành viên.</Empty>
      ) : (
        <div className="divide-y divide-gray-100">
          {members.map((member) => (
            <div
              key={member.user.id}
              className="flex flex-wrap items-center justify-between gap-3 py-4"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Avatar
                  name={member.user.name}
                  src={member.user.avatarUrl}
                  size={40}
                />

                <div className="min-w-0">
                  <p className="break-words font-semibold text-gray-900">
                    {member.user.name}
                  </p>

                  <p className="break-all text-sm text-gray-500">
                    {member.user.email}
                  </p>

                  <span
                    className={`mt-1 inline-block rounded-full px-2 py-1 text-xs font-medium ${
                      member.role === "LEADER"
                        ? "bg-blue-50 text-blue-700"
                        : "bg-gray-100 text-gray-600"
                    }`}
                  >
                    {member.role === "LEADER"
                      ? "Trưởng nhóm"
                      : "Thành viên"}
                  </span>
                </div>
              </div>

              {isLeader && member.role === "MEMBER" && (
                <div className="flex flex-wrap gap-2">
                  <Button
                    variant="secondary"
                    disabled={busy}
                    onClick={() =>
                      setAction({ type: "transfer", member })
                    }
                  >
                    Chuyển quyền
                  </Button>

                  <Button
                    variant="danger"
                    disabled={busy}
                    onClick={() =>
                      setAction({ type: "remove", member })
                    }
                  >
                    Xóa thành viên
                  </Button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {isLeader && (
        <p className="mt-3 text-xs text-gray-500">
          Trưởng nhóm cần chuyển quyền cho thành viên khác trước khi rời dự án.
        </p>
      )}

      <ConfirmDialog
        open={Boolean(action)}
        title={dialogTitle}
        message={dialogMessage}
        confirmText={confirmText}
        loading={busy}
        onConfirm={handleConfirm}
        onCancel={() => {
          if (!busy) setAction(null);
        }}
      />
    </section>
  );
}
