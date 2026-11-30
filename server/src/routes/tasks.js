import {
  buildTaskListQuery,
  setPaginationHeaders,
} from "../utils/taskQuery.js";
import express from "express";
import { prisma } from "../lib/prisma.js";
import { memberUserSelect } from "../lib/user.js";
import {
  requireProjectMember,
  requireLeader,
} from "../middleware/projectAuth.js";

const router = express.Router();

const VALID_STATUS = ["TODO", "IN_PROGRESS", "DONE"];
const VALID_PRIORITY = ["LOW", "MEDIUM", "HIGH"];

const EDITABLE_FIELDS = [
  "title",
  "description",
  "status",
  "priority",
  "dueDate",
  "assigneeId",
];

const TASK_INCLUDE = {
  assignee: {
    select: memberUserSelect,
  },
  subtasks: {
    include: {
      assignee: {
        select: memberUserSelect,
      },
    },
    orderBy: [
      { createdAt: "asc" },
      { id: "asc" },
    ],
  },
};

// ======================================================
// 1. Các hàm hỗ trợ
// ======================================================

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function isValidId(value) {
  return (
    Number.isSafeInteger(value) &&
    value > 0 &&
    value <= 2147483647
  );
}

function validateRouteIds(req, res, next) {
  for (const key of ["id", "projectId"]) {
    const raw = req.params[key];

    if (raw === undefined) continue;

    if (
      !/^[1-9]\d*$/.test(raw) ||
      !isValidId(Number(raw))
    ) {
      return res.status(400).json({
        error: "Mã dự án hoặc công việc không hợp lệ!",
      });
    }
  }

  next();
}

function validateCreateProjectId(req, res, next) {
  if (!isValidId(req.body?.projectId)) {
    return res.status(400).json({
      error: "Mã dự án không hợp lệ!",
    });
  }

  next();
}

function getBody(req) {
  const body = req.body;

  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    throw httpError(400, "Dữ liệu gửi lên không hợp lệ!");
  }

  return body;
}

function parseDueDate(raw) {
  if (raw === null || raw === "") {
    return null;
  }

  if (typeof raw !== "string") {
    throw httpError(400, "Thời hạn công việc không hợp lệ!");
  }

  const value = raw.trim();

  // Kiểm tra ngày thực tế, tránh các ngày như 30/02.
  const datePart = value.slice(0, 10);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) {
    throw httpError(400, "Thời hạn công việc không hợp lệ!");
  }

  const calendarDate = new Date(
    `${datePart}T00:00:00.000Z`
  );

  if (
    Number.isNaN(calendarDate.getTime()) ||
    calendarDate.toISOString().slice(0, 10) !== datePart
  ) {
    throw httpError(400, "Ngày hết hạn không tồn tại!");
  }

  // YYYY-MM-DD: cuối ngày theo giờ Việt Nam.
  if (value === datePart) {
    return new Date(`${value}T23:59:59.999+07:00`);
  }

  // ISO 8601: phải có thông tin múi giờ rõ ràng.
  const isoPattern =
    /^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-]\d{2}:\d{2})$/;

  if (!isoPattern.test(value)) {
    throw httpError(
      400,
      "Thời hạn phải có định dạng YYYY-MM-DD hoặc ISO 8601 hợp lệ!"
    );
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    throw httpError(400, "Thời hạn công việc không hợp lệ!");
  }

  return date;
}

function validateTaskData(body, { creating = false } = {}) {
  const data = {};

  if (creating || body.title !== undefined) {
    if (
      typeof body.title !== "string" ||
      !body.title.trim()
    ) {
      throw httpError(
        400,
        "Tên công việc không được để trống và phải là chuỗi!"
      );
    }

    if (body.title.trim().length > 200) {
      throw httpError(
        400,
        "Tên công việc không được vượt quá 200 ký tự!"
      );
    }

    data.title = body.title.trim();
  }

  if (body.description !== undefined) {
    if (
      body.description !== null &&
      typeof body.description !== "string"
    ) {
      throw httpError(400, "Mô tả công việc phải là chuỗi!");
    }

    data.description = body.description?.trim() || null;
  }

  if (body.status !== undefined) {
    if (!VALID_STATUS.includes(body.status)) {
      throw httpError(400, "Trạng thái không hợp lệ!");
    }

    data.status = body.status;
  }

  if (body.priority !== undefined) {
    if (!VALID_PRIORITY.includes(body.priority)) {
      throw httpError(400, "Mức ưu tiên không hợp lệ!");
    }

    data.priority = body.priority;
  }

  if (body.dueDate !== undefined) {
    data.dueDate = parseDueDate(body.dueDate);
  }

  if (body.assigneeId !== undefined) {
    if (
      body.assigneeId !== null &&
      !isValidId(body.assigneeId)
    ) {
      throw httpError(
        400,
        "ID người được giao công việc không hợp lệ!"
      );
    }

    data.assigneeId = body.assigneeId;
  }

  if (creating) {
    data.status ??= "TODO";
    data.priority ??= "MEDIUM";
  }

  if (Object.keys(data).length === 0) {
    throw httpError(
      400,
      "Không có thông tin công việc cần cập nhật!"
    );
  }

  return data;
}

function rejectUnknownFields(body, allowedFields) {
  const invalidFields = Object.keys(body).filter(
    (field) => !allowedFields.includes(field)
  );

  if (invalidFields.length > 0) {
    throw httpError(
      400,
      "Dữ liệu chứa trường không được phép cập nhật!"
    );
  }
}

// Bổ sung tiến độ cho công việc chính.
function formatTask(task) {
  if (task.parentId !== null) {
    const { subtasks, ...child } = task;
    return child;
  }

  const subtasks = task.subtasks ?? [];

  return {
    ...task,
    subtasks,
    subtaskProgress: {
      done: subtasks.filter(
        (item) => item.status === "DONE"
      ).length,
      total: subtasks.length,
    },
  };
}

// Khóa quan hệ thành viên trong transaction.
// Phối hợp với cơ chế loại thành viên của Người 3.
async function lockMembership(tx, projectId, userId) {
  const rows = await tx.$queryRaw`
    SELECT "role"
    FROM "ProjectMember"
    WHERE "projectId" = ${projectId}
      AND "userId" = ${userId}
    FOR UPDATE
  `;

  return rows[0] ?? null;
}

async function ensureActor(tx, req, leaderOnly = false) {
  const membership = await lockMembership(
    tx,
    req.project.id,
    req.user.id
  );

  if (!membership) {
    throw httpError(
      403,
      "Bạn không còn là thành viên của dự án này!"
    );
  }

  if (leaderOnly && membership.role !== "LEADER") {
    throw httpError(
      403,
      "Chỉ trưởng nhóm mới có quyền thực hiện thao tác này!"
    );
  }

  return membership;
}

async function ensureAssignee(tx, projectId, assigneeId) {
  if (assigneeId === undefined || assigneeId === null) {
    return;
  }

  const membership = await lockMembership(
    tx,
    projectId,
    assigneeId
  );

  if (!membership) {
    throw httpError(
      400,
      "Người được giao công việc phải là thành viên của dự án!"
    );
  }
}

// Khóa công việc trước khi sửa hoặc xóa.
async function lockTask(tx, taskId, projectId) {
  const rows = await tx.$queryRaw`
    SELECT "id"
    FROM "Task"
    WHERE "id" = ${taskId}
      AND "projectId" = ${projectId}
    FOR UPDATE
  `;

  if (rows.length === 0) {
    throw httpError(404, "Không tìm thấy công việc!");
  }

  const task = await tx.task.findUnique({
    where: { id: taskId },
  });

  if (!task) {
    throw httpError(404, "Không tìm thấy công việc!");
  }

  return task;
}

// Tạo thông báo khi giao việc.
// Không tạo thông báo nếu chưa giao cho ai.
async function notifyTaskAssigned(tx, task) {
  if (task.assigneeId === null) return;

  await tx.notification.create({
    data: {
      type: "TASK_ASSIGNED",
      message: `Bạn đã được giao công việc "${task.title}"`,
      userId: task.assigneeId,
      projectId: task.projectId,
      taskId: task.id,
    },
  });
}

function handleTaskError(error, next) {
  if (error.code === "P2025") {
    return next(
      httpError(404, "Không tìm thấy công việc!")
    );
  }

  if (
    error.code === "P2034" ||
    (
      error.code === "P2010" &&
      ["40P01", "40001"].includes(
        String(error.meta?.code)
      )
    )
  ) {
    return next(
      httpError(
        409,
        "Dữ liệu đang được cập nhật đồng thời. Vui lòng thử lại!"
      )
    );
  }

  next(error);
}

// ======================================================
// 2. GET /api/projects/:projectId/tasks
// Danh sách công việc chính trong dự án.
// ======================================================

router.get(
  "/projects/:projectId/tasks",
  validateRouteIds,
  requireProjectMember,
  async (req, res, next) => {
    try {
      const query = buildTaskListQuery(req.query);

      if (query.error) {
        return res.status(400).json({
          error: query.error,
        });
      }

      const finalWhere = {
        AND: [
          {
            projectId: req.project.id,
            parentId: null,
          },
          query.where,
        ],
      };

      const findOptions = {
        where: finalWhere,
        include: TASK_INCLUDE,
        orderBy: query.orderBy,
      };

      // Tương thích với frontend Người 4.
      if (!query.paged) {
        const tasks = await prisma.task.findMany(
          findOptions
        );

        return res.json(tasks.map(formatTask));
      }

      // Phân trang cho frontend Người 5.
      const [tasks, total] = await prisma.$transaction(
        [
          prisma.task.findMany({
            ...findOptions,
            skip: query.skip,
            take: query.take,
          }),

          prisma.task.count({
            where: finalWhere,
          }),
        ],
        {
          isolationLevel: "RepeatableRead",
        }
      );

      const { page, limit } = query.pagination;

      setPaginationHeaders(
        res,
        query.pagination,
        total
      );

      return res.json({
        items: tasks.map(formatTask),
        total,
        page,
        limit,
        totalPages: Math.max(
          1,
          Math.ceil(total / limit)
        ),
      });
    } catch (error) {
      handleTaskError(error, next);
    }
  }
);

// ======================================================
// 3. POST /api/tasks
// Tạo công việc chính - chỉ LEADER.
// ======================================================

router.post(
  "/tasks",
  validateCreateProjectId,
  requireLeader,
  async (req, res, next) => {
    try {
      const body = getBody(req);

      rejectUnknownFields(body, [
        "projectId",
        ...EDITABLE_FIELDS,
      ]);

      const data = validateTaskData(body, {
        creating: true,
      });

      const task = await prisma.$transaction(async (tx) => {
        await ensureActor(tx, req, true);

        await ensureAssignee(
          tx,
          req.project.id,
          data.assigneeId
        );

        const created = await tx.task.create({
          data: {
            ...data,
            projectId: req.project.id,
            parentId: null,
          },
          include: TASK_INCLUDE,
        });

        await notifyTaskAssigned(tx, created);

        return created;
      });

      res.status(201).json({
        message: "Thêm công việc thành công!",
        task: formatTask(task),
      });
    } catch (error) {
      handleTaskError(error, next);
    }
  }
);

// ======================================================
// 4. GET /api/tasks/:id
// Chi tiết công việc - thành viên dự án.
// ======================================================

router.get(
  "/tasks/:id",
  validateRouteIds,
  requireProjectMember,
  async (req, res, next) => {
    try {
      const task = await prisma.task.findFirst({
        where: {
          id: Number(req.params.id),
          projectId: req.project.id,
        },
        include: TASK_INCLUDE,
      });

      if (!task) {
        throw httpError(
          404,
          "Không tìm thấy công việc!"
        );
      }

      res.json(formatTask(task));
    } catch (error) {
      handleTaskError(error, next);
    }
  }
);

// ======================================================
// 5. PATCH /api/tasks/:id
// LEADER: sửa thông tin công việc.
// MEMBER: chỉ đổi status của việc được giao cho mình.
// ======================================================

router.patch(
  "/tasks/:id",
  validateRouteIds,
  requireProjectMember,
  async (req, res, next) => {
    try {
      const body = getBody(req);

      const updated = await prisma.$transaction(
        async (tx) => {
          const actor = await ensureActor(tx, req);

          if (actor.role === "MEMBER") {
            const fields = Object.keys(body);

            if (
              fields.length !== 1 ||
              fields[0] !== "status"
            ) {
              throw httpError(
                403,
                "Thành viên chỉ được thay đổi trạng thái công việc!"
              );
            }
          }

          rejectUnknownFields(body, EDITABLE_FIELDS);

          const data = validateTaskData(body);

          await ensureAssignee(
            tx,
            req.project.id,
            data.assigneeId
          );

          const current = await lockTask(
            tx,
            Number(req.params.id),
            req.project.id
          );

          if (
            actor.role === "MEMBER" &&
            current.assigneeId !== req.user.id
          ) {
            throw httpError(
              403,
              "Bạn chỉ được cập nhật công việc được giao cho mình!"
            );
          }

          const task = await tx.task.update({
            where: { id: current.id },
            data,
            include: TASK_INCLUDE,
          });

          // Chỉ thông báo khi thực sự đổi người được giao.
          if (
            task.assigneeId !== null &&
            task.assigneeId !== current.assigneeId
          ) {
            await notifyTaskAssigned(tx, task);
          }

          return task;
        }
      );

      res.json({
        message: "Cập nhật công việc thành công!",
        task: formatTask(updated),
      });
    } catch (error) {
      handleTaskError(error, next);
    }
  }
);

// ======================================================
// 6. DELETE /api/tasks/:id
// Xóa công việc - chỉ LEADER.
// Cascade xóa công việc con, bình luận và thông báo.
// ======================================================

router.delete(
  "/tasks/:id",
  validateRouteIds,
  requireLeader,
  async (req, res, next) => {
    try {
      await prisma.$transaction(async (tx) => {
        await ensureActor(tx, req, true);

        const task = await lockTask(
          tx,
          Number(req.params.id),
          req.project.id
        );

        await tx.task.delete({
          where: { id: task.id },
        });
      });

      res.json({
        message: "Đã xóa công việc.",
      });
    } catch (error) {
      handleTaskError(error, next);
    }
  }
);

// ======================================================
// 7. POST /api/tasks/:id/subtasks
// Tạo công việc con - chỉ LEADER, tối đa một cấp.
// ======================================================

router.post(
  "/tasks/:id/subtasks",
  validateRouteIds,
  requireLeader,
  async (req, res, next) => {
    try {
      const body = getBody(req);

      rejectUnknownFields(body, EDITABLE_FIELDS);

      const data = validateTaskData(body, {
        creating: true,
      });

      const subtask = await prisma.$transaction(
        async (tx) => {
          await ensureActor(tx, req, true);

          await ensureAssignee(
            tx,
            req.project.id,
            data.assigneeId
          );

          const parent = await lockTask(
            tx,
            Number(req.params.id),
            req.project.id
          );

          if (parent.parentId !== null) {
            throw httpError(
              400,
              "Công việc con chỉ được tạo tối đa một cấp!"
            );
          }

          const created = await tx.task.create({
            data: {
              ...data,
              projectId: parent.projectId,
              parentId: parent.id,
            },
            include: {
              assignee: {
                select: memberUserSelect,
              },
            },
          });

          await notifyTaskAssigned(tx, created);

          return created;
        }
      );

      res.status(201).json({
        message: "Tạo công việc con thành công!",
        task: formatTask(subtask),
      });
    } catch (error) {
      handleTaskError(error, next);
    }
  }
);

export default router;
