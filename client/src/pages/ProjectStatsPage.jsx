import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { Cell, Legend, Pie, PieChart, ResponsiveContainer, Tooltip } from "recharts";
import { useApi } from "../useApi.js";
import { Avatar, Empty, ErrorBox, Loading, ProgressBar } from "../components/Common.jsx";
import Button from "../components/Button.jsx";
import ConfirmDialog from "../components/ConfirmDialog.jsx";
import ProjectMembers from "../components/ProjectMembers.jsx";
import ProjectTasks from "../components/ProjectTasks.jsx";
import { TextField } from "../components/Field.jsx";
import { api, showToast } from "../api.js";
import { PROJECTS_CHANGED_EVENT } from "../components/AppLayout.jsx";
import { formatProjectDeadline, toProjectDateInput } from "../utils/projectDate.js";

const PIE = [
  { key: "TODO", name: "Chưa thực hiện", color: "#9ca3af" },
  { key: "IN_PROGRESS", name: "Đang thực hiện", color: "#3b82f6" },
  { key: "DONE", name: "Hoàn thành", color: "#22c55e" },
];

function Card({ title, children }) {
  return (
    <section className="rounded-xl border border-gray-200 bg-white p-4 shadow-sm sm:p-5">
      <h2 className="mb-3 text-base font-bold text-gray-900">{title}</h2>
      {children}
    </section>
  );
}

function ProjectEditForm({ project, onCancel, onSaved }) {
  const [name, setName] = useState(project.name);
  const [description, setDescription] = useState(project.description ?? "");
  const [deadline, setDeadline] = useState(toProjectDateInput(project.deadline));
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState("");

  const handleSubmit = async (e) => {
    e.preventDefault();

    if (saving) return;

    if (!name.trim()) {
      setFormError("Hãy nhập tên dự án");
      return;
    }

    if (name.trim().length > 200) {
      setFormError("Tên dự án không được vượt quá 200 ký tự");
      return;
    }

    setFormError("");
    setSaving(true);

    try {
      const result = await api.put(
        `/projects/${project.id}`,
        {
          name: name.trim(),
          description: description.trim() || null,
          deadline: deadline || null,
        },
        { toast: false }
      );

      showToast(result?.message || "Cập nhật dự án thành công!", "success");

      window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));

      await onSaved();
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card title="Chỉnh sửa thông tin dự án">
      <form onSubmit={handleSubmit} noValidate className="grid gap-4 sm:grid-cols-2">
        {formError && (
          <div role="alert" className="rounded-lg bg-red-50 p-3 text-sm text-red-600 sm:col-span-2">
            {formError}
          </div>
        )}

        <TextField
          label="Tên dự án"
          value={name}
          onChange={(e) => setName(e.target.value)}
          maxLength={200}
          disabled={saving}
          autoFocus
        />

        <TextField
          label="Mô tả"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          disabled={saving}
        />

        <TextField
          label="Thời hạn dự án"
          type="date"
          value={deadline}
          onChange={(e) => setDeadline(e.target.value)}
          hint="Để trống nếu không muốn đặt thời hạn."
          disabled={saving}
        />

        <div className="flex flex-wrap gap-3 sm:col-span-2">
          <Button type="submit" loading={saving}>
            {saving ? "Đang lưu..." : "Lưu thay đổi"}
          </Button>

          <Button type="button" variant="secondary" disabled={saving} onClick={onCancel}>
            Hủy
          </Button>
        </div>
      </form>
    </Card>
  );
}

function ProjectInformation({ project }) {
  const leader = project.members?.find((member) => member.role === "LEADER");

  return (
    <Card title="Thông tin dự án">
      <dl className="grid gap-4 sm:grid-cols-2">
        <div className="sm:col-span-2">
          <dt className="text-sm text-gray-500">Mô tả</dt>
          <dd className="mt-1 whitespace-pre-wrap break-words text-sm font-medium text-gray-900">
            {project.description || "Chưa có mô tả"}
          </dd>
        </div>

        <div>
          <dt className="text-sm text-gray-500">Thời hạn</dt>
          <dd className="mt-1 font-semibold text-gray-900">
            {formatProjectDeadline(project.deadline)}
          </dd>
        </div>

        <div>
          <dt className="text-sm text-gray-500">Trưởng nhóm</dt>
          <dd className="mt-1 font-semibold text-gray-900">
            {leader?.user?.name || "Chưa xác định"}
          </dd>
        </div>

        <div>
          <dt className="text-sm text-gray-500">Số thành viên</dt>
          <dd className="mt-1 font-semibold text-gray-900">
            {project.memberCount ?? project.members?.length ?? 0}
          </dd>
        </div>

        <div>
          <dt className="text-sm text-gray-500">Vai trò của bạn</dt>
          <dd className="mt-1 font-semibold text-gray-900">
            {project.role === "LEADER" ? "Trưởng nhóm" : "Thành viên"}
          </dd>
        </div>
      </dl>
    </Card>
  );
}

function OverviewCards({ stats }) {
  const pieData = PIE.map((s) => ({
    name: s.name,
    value: stats.byStatus[s.key],
    color: s.color,
  })).filter((d) => d.value > 0);

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <Card title="Công việc theo trạng thái">
        {stats.total === 0 ? (
          <Empty>Dự án chưa có công việc nào để thống kê.</Empty>
        ) : (
          <div className="h-64">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={pieData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius="45%"
                  outerRadius="75%"
                  paddingAngle={2}
                  label={({ value }) => value}
                >
                  {pieData.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip formatter={(v, n) => [`${v} việc`, n]} />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          </div>
        )}
      </Card>

      <div className="space-y-5">
        <Card title="Tỷ lệ hoàn thành">
          <div className="flex items-end justify-between">
            <span className="text-4xl font-extrabold text-brand-600">
              {stats.completionPercent}%
            </span>
            <span className="text-sm text-gray-500">
              {stats.byStatus.DONE}/{stats.total} việc hoàn thành
            </span>
          </div>
          <div className="mt-3">
            <ProgressBar percent={stats.completionPercent} />
          </div>
        </Card>
        <Card title="Việc quá hạn">
          <p
            className={`text-4xl font-extrabold ${stats.overdue > 0 ? "text-red-600" : "text-green-600"}`}
          >
            {stats.overdue}
          </p>
          <p className="mt-1 text-sm text-gray-500">
            {stats.overdue > 0
              ? "Việc đã qua hạn mà chưa hoàn thành."
              : "Không có việc nào quá hạn."}
          </p>
        </Card>
      </div>
    </div>
  );
}

// Tiến độ từng thành viên: chỉ trưởng nhóm xem; không tính công việc con
function MemberProgress({ projectId }) {
  const { data, loading, error, reload } = useApi(`/stats/projects/${projectId}/members`);
  return (
    <Card title="Tiến độ từng thành viên">
      <p className="mb-3 text-xs text-gray-500">
        Chỉ trưởng nhóm xem được. Tính theo công việc chính được giao, không tính công việc con.
      </p>
      {loading && <Loading />}
      {error && <ErrorBox message={error} onRetry={reload} />}
      {!loading && !error && data && data.length === 0 && <Empty>Dự án chưa có thành viên.</Empty>}
      {!loading && !error && data && data.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead>
              <tr className="border-b border-gray-200 text-xs uppercase text-gray-500">
                <th className="py-2 pr-3 font-semibold">Thành viên</th>
                <th className="px-2 py-2 text-center font-semibold">Được giao</th>
                <th className="px-2 py-2 text-center font-semibold">Đang làm</th>
                <th className="px-2 py-2 text-center font-semibold">Hoàn thành</th>
                <th className="px-2 py-2 text-center font-semibold">Quá hạn</th>
                <th className="w-44 py-2 pl-3 font-semibold">Tiến độ</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-100">
              {data.map((m) => (
                <tr key={m.user.id}>
                  <td className="py-3 pr-3">
                    <div className="flex items-center gap-2">
                      <Avatar name={m.user.name} src={m.user.avatarUrl} size={28} />
                      <div className="min-w-0">
                        <p className="truncate font-medium text-gray-900">{m.user.name}</p>
                        <p className="text-xs text-gray-500">
                          {m.role === "LEADER" ? "Trưởng nhóm" : "Thành viên"}
                        </p>
                      </div>
                    </div>
                  </td>
                  <td className="px-2 py-3 text-center">{m.total}</td>
                  <td className="px-2 py-3 text-center">{m.inProgress}</td>
                  <td className="px-2 py-3 text-center text-green-700">{m.done}</td>
                  <td
                    className={`px-2 py-3 text-center ${m.overdue > 0 ? "font-semibold text-red-600" : ""}`}
                  >
                    {m.overdue}
                  </td>
                  <td className="py-3 pl-3">
                    <div className="flex items-center gap-2">
                      <div className="flex-1">
                        <ProgressBar percent={m.completionPercent} />
                      </div>
                      <span className="w-9 text-right text-xs font-medium text-gray-600">
                        {m.completionPercent}%
                      </span>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

// Trang chi tiết và thống kê dự án
export default function ProjectStatsPage() {
  const { projectId } = useParams();

  return <ProjectStatsContent key={projectId} projectId={projectId} />;
}

function ProjectStatsContent({ projectId }) {
  const navigate = useNavigate();

  const [editing, setEditing] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [membersVersion, setMembersVersion] = useState(0);
  const {
    data: project,
    loading: projectLoading,
    error: projectError,
    reload: reloadProject,
  } = useApi(`/projects/${projectId}`);

  // Thống kê dự án - Người 2
  const { data, loading, error, reload } = useApi(`/stats/projects/${projectId}`);
  const handleDeleteProject = async () => {
    if (deleting || !project || project.role !== "LEADER") {
      return;
    }

    setDeleting(true);

    try {
      const result = await api.delete(`/projects/${project.id}`, { toast: false });

      setDeleteOpen(false);

      showToast(result?.message || "Xóa dự án thành công!", "success");

      window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));

      navigate("/projects", { replace: true });
    } catch (err) {
      showToast(err.message || "Không thể xóa dự án!", "error");
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl space-y-5">
      <nav className="text-sm text-gray-500">
        <Link to="/projects" className="hover:underline">
          Quản lý dự án
        </Link>
        {" / "}
        <span>Chi tiết dự án</span>
      </nav>

      {projectLoading && <Loading text="Đang tải thông tin dự án..." />}

      {projectError && <ErrorBox message={projectError} onRetry={reloadProject} />}

      {!projectLoading && !projectError && project && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h1 className="text-2xl font-bold text-gray-900">{project.name}</h1>

            {project.role === "LEADER" && !editing && (
              <div className="flex flex-wrap gap-2">
                <Button onClick={() => setEditing(true)}>Chỉnh sửa dự án</Button>

                <Button variant="danger" onClick={() => setDeleteOpen(true)} disabled={deleting}>
                  Xóa dự án
                </Button>
              </div>
            )}
          </div>

          {editing && project.role === "LEADER" ? (
            <ProjectEditForm
              project={project}
              onCancel={() => setEditing(false)}
              onSaved={async () => {
                setEditing(false);
                await reloadProject();
              }}
            />
          ) : (
            <ProjectInformation project={project} />
          )}

          {!editing && (
            <ProjectMembers
              project={project}
              onChanged={async () => {
                await Promise.all([reloadProject(), reload()]);

                setMembersVersion((version) => version + 1);
              }}
            />
          )}

          {!editing && (
            <ProjectTasks
              project={project}
              onChanged={async () => {
                window.dispatchEvent(new Event(PROJECTS_CHANGED_EVENT));

                await reload();

                setMembersVersion((version) => version + 1);
              }}
            />
          )}

          {loading && <Loading text="Đang tải thống kê..." />}

          {error && <ErrorBox message={error} onRetry={reload} />}

          {!loading && !error && data && <OverviewCards stats={data} />}

          {project.role === "LEADER" && (
            <MemberProgress key={`${projectId}-${membersVersion}`} projectId={projectId} />
          )}
          {project.role === "LEADER" && (
            <ConfirmDialog
              open={deleteOpen}
              title="Xác nhận xóa dự án"
              message={`Bạn có chắc chắn muốn xóa dự án "${project.name}"? Toàn bộ công việc và dữ liệu liên quan sẽ bị xóa. Thao tác này không thể hoàn tác.`}
              confirmText="Xóa dự án"
              loading={deleting}
              onConfirm={handleDeleteProject}
              onCancel={() => {
                if (!deleting) setDeleteOpen(false);
              }}
            />
          )}
        </>
      )}
    </div>
  );
}
