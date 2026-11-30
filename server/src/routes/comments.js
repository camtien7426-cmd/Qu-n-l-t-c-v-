import express from "express";
import { prisma } from "../lib/prisma.js";
import { memberUserSelect } from "../lib/user.js";
import { requireProjectMember } from "../middleware/projectAuth.js";

const router = express.Router();

const COMMENT_INCLUDE = {
  author: {
    select: memberUserSelect,
  },
};

const MAX_CONTENT_LENGTH = 2000;

// ======================================================
// 1. Các hàm hỗ trợ
// ======================================================

function httpError(status, message) {
  return Object.assign(new Error(message), { status });
}

function validateRouteId(req, res, next) {
  const raw = req.params.taskId ?? req.params.id;
  const id = Number(raw);

  if (
    !/^[1-9]\d*$/.test(raw) ||
    !Number.isSafeInteger(id) ||
    id > 2147483647
  ) {
    return res.status(400).json({
      error: "Mã công việc hoặc bình luận không hợp lệ!",
    });
  }

  next();
}

function validateContent(body) {
  if (
    !body ||
    typeof body !== "object" ||
    Array.isArray(body)
  ) {
    throw httpError(400, "Dữ liệu không hợp lệ!");
  }

  if (Object.keys(body).some((key) => key !== "content")) {
    throw httpError(
      400,
      "Dữ liệu chứa trường không được phép!"
    );
  }

  if (
    typeof body.content !== "string" ||
    !body.content.trim()
  ) {
    throw httpError(
      400,
      "Nội dung bình luận không được để trống!"
    );
  }

  const content = body.content.trim();

  if (content.length > MAX_CONTENT_LENGTH) {
    throw httpError(
      400,
      `Bình luận không được vượt quá ${MAX_CONTENT_LENGTH} ký tự!`
    );
  }

  return content;
}

// Kiểm tra lại tư cách thành viên trong transaction.
async function ensureMembership(tx, req) {
  const rows = await tx.$queryRaw`
    SELECT "role"
    FROM "ProjectMember"
    WHERE "projectId" = ${req.project.id}
      AND "userId" = ${req.user.id}
    FOR UPDATE
  `;

  if (!rows.length) {
    throw httpError(
      403,
      "Bạn không còn là thành viên của dự án này!"
    );
  }
}

// Khóa công việc để tránh bị xóa hoặc thay đổi
// trong lúc tạo bình luận.
async function lockTask(tx, taskId, projectId) {
  const rows = await tx.$queryRaw`
    SELECT "id"
    FROM "Task"
    WHERE "id" = ${taskId}
      AND "projectId" = ${projectId}
    FOR UPDATE
  `;

  if (!rows.length) {
    throw httpError(404, "Không tìm thấy công việc!");
  }

  return tx.task.findUnique({
    where: { id: taskId },
  });
}

async function ensureCommentOwner(tx, req) {
  await ensureMembership(tx, req);

  const comment = await tx.comment.findFirst({
    where: {
      id: Number(req.params.id),
      task: {
        projectId: req.project.id,
      },
    },
  });

  if (!comment) {
    throw httpError(404, "Không tìm thấy bình luận!");
  }

  if (comment.authorId !== req.user.id) {
    throw httpError(
      403,
      "Bạn chỉ được sửa hoặc xóa bình luận của chính mình!"
    );
  }

  return comment;
}

function handleCommentError(error, next) {
  if (error.code === "P2025") {
    return next(
      httpError(404, "Không tìm thấy dữ liệu!")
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
        "Dữ liệu đang được cập nhật. Vui lòng thử lại!"
      )
    );
  }

  next(error);
}

// ======================================================
// 2. GET /api/tasks/:taskId/comments
// Xem danh sách bình luận.
// ======================================================

router.get(
  "/tasks/:taskId/comments",
  validateRouteId,
  requireProjectMember,
  async (req, res, next) => {
    try {
      const comments = await prisma.comment.findMany({
        where: {
          taskId: Number(req.params.taskId),
          task: {
            projectId: req.project.id,
            project: {
              members: {
                some: { userId: req.user.id },
              },
            },
          },
        },
        include: COMMENT_INCLUDE,
        orderBy: [
          { createdAt: "asc" },
          { id: "asc" },
        ],
      });

      res.json(comments);
    } catch (error) {
      handleCommentError(error, next);
    }
  }
);

// ======================================================
// 3. POST /api/tasks/:taskId/comments
// Tạo bình luận và thông báo bình luận mới.
// ======================================================

router.post(
  "/tasks/:taskId/comments",
  validateRouteId,
  requireProjectMember,
  async (req, res, next) => {
    try {
      const content = validateContent(req.body);

      const comment = await prisma.$transaction(
        async (tx) => {
          await ensureMembership(tx, req);

          const task = await lockTask(
            tx,
            Number(req.params.taskId),
            req.project.id
          );

          const created = await tx.comment.create({
            data: {
              content,
              taskId: task.id,
              authorId: req.user.id,
            },
            include: COMMENT_INCLUDE,
          });

          // Người nhận gồm trưởng nhóm, người được giao
          // và những người đã tham gia bình luận.
          const participants = await tx.comment.findMany({
            where: { taskId: task.id },
            select: { authorId: true },
            distinct: ["authorId"],
          });

          const candidateIds = [
            ...new Set([
              task.assigneeId,
              ...participants.map((item) => item.authorId),
            ].filter((id) => id !== null)),
          ];

          // Chỉ gửi cho thành viên hiện tại.
          // Không gửi thông báo cho chính người bình luận.
          const recipients = await tx.projectMember.findMany({
            where: {
              projectId: task.projectId,
              userId: { not: req.user.id },
              OR: [
                { role: "LEADER" },
                { userId: { in: candidateIds } },
              ],
            },
            select: { userId: true },
          });

          if (recipients.length) {
            await tx.notification.createMany({
              data: recipients.map(({ userId }) => ({
                type: "NEW_COMMENT",
                message:
                  `${req.user.name} đã bình luận trong công việc "${task.title}"`,
                userId,
                projectId: task.projectId,
                taskId: task.id,
              })),
            });
          }

          return created;
        }
      );

      res.status(201).json({
        message: "Thêm bình luận thành công!",
        comment,
      });
    } catch (error) {
      handleCommentError(error, next);
    }
  }
);

// ======================================================
// 4. PATCH /api/comments/:id
// Chỉ tác giả được sửa bình luận.
// ======================================================

router.patch(
  "/comments/:id",
  validateRouteId,
  requireProjectMember,
  async (req, res, next) => {
    try {
      const content = validateContent(req.body);

      const comment = await prisma.$transaction(
        async (tx) => {
          const current = await ensureCommentOwner(tx, req);

          return tx.comment.update({
            where: { id: current.id },
            data: { content },
            include: COMMENT_INCLUDE,
          });
        }
      );

      res.json({
        message: "Cập nhật bình luận thành công!",
        comment,
      });
    } catch (error) {
      handleCommentError(error, next);
    }
  }
);

// ======================================================
// 5. DELETE /api/comments/:id
// Chỉ tác giả được xóa bình luận.
// ======================================================

router.delete(
  "/comments/:id",
  validateRouteId,
  requireProjectMember,
  async (req, res, next) => {
    try {
      await prisma.$transaction(async (tx) => {
        const comment = await ensureCommentOwner(tx, req);

        await tx.comment.delete({
          where: { id: comment.id },
        });
      });

      res.json({
        message: "Đã xóa bình luận.",
      });
    } catch (error) {
      handleCommentError(error, next);
    }
  }
);

export default router;