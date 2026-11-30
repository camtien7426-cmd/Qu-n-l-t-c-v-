import express from "express";
import { prisma } from "../lib/prisma.js";

const router = express.Router();

const NOTIFICATION_INCLUDE = {
  project: {
    select: {
      id: true,
      name: true,
    },
  },
  task: {
    select: {
      id: true,
      title: true,
      status: true,
      projectId: true,
      parentId: true,
      dueDate: true,
    },
  },
};

// Chỉ truy cập thông báo của chính mình
// và những dự án mà mình vẫn là thành viên.
function visibleNotifications(userId) {
  return {
    userId,
    AND: [
      {
        OR: [
          { projectId: null },
          {
            project: {
              members: {
                some: { userId },
              },
            },
          },
        ],
      },
      {
        OR: [
          { taskId: null },
          {
            task: {
              project: {
                members: {
                  some: { userId },
                },
              },
            },
          },
        ],
      },
    ],
  };
}

function validateNotificationId(req, res, next) {
  const raw = req.params.id;
  const id = Number(raw);

  if (
    !/^[1-9]\d*$/.test(raw) ||
    !Number.isSafeInteger(id) ||
    id > 2147483647
  ) {
    return res.status(400).json({
      error: "Mã thông báo không hợp lệ!",
    });
  }

  next();
}

// ======================================================
// 1. GET /api/notifications
// ======================================================

router.get("/", async (req, res, next) => {
  try {
    const { unread } = req.query;

    if (
      unread !== undefined &&
      unread !== "true" &&
      unread !== "false"
    ) {
      return res.status(400).json({
        error: "Bộ lọc thông báo không hợp lệ!",
      });
    }

    const where = visibleNotifications(req.user.id);

    if (unread === "true") {
      where.isRead = false;
    }

    const notifications =
      await prisma.notification.findMany({
        where,
        include: NOTIFICATION_INCLUDE,
        orderBy: [
          { createdAt: "desc" },
          { id: "desc" },
        ],
      });

    res.json(notifications);
  } catch (error) {
    next(error);
  }
});

// ======================================================
// 2. GET /api/notifications/unread-count
// ======================================================

router.get("/unread-count", async (req, res, next) => {
  try {
    const count = await prisma.notification.count({
      where: {
        ...visibleNotifications(req.user.id),
        isRead: false,
      },
    });

    res.json({ count });
  } catch (error) {
    next(error);
  }
});

// ======================================================
// 3. PATCH /api/notifications/read-all
// ======================================================

router.patch("/read-all", async (req, res, next) => {
  try {
    const result = await prisma.notification.updateMany({
      where: {
        ...visibleNotifications(req.user.id),
        isRead: false,
      },
      data: {
        isRead: true,
      },
    });

    res.json({
      message: "Đã đánh dấu tất cả thông báo là đã đọc.",
      count: result.count,
    });
  } catch (error) {
    next(error);
  }
});

// ======================================================
// 4. PATCH /api/notifications/:id/read
// ======================================================

router.patch(
  "/:id/read",
  validateNotificationId,
  async (req, res, next) => {
    try {
      const result =
        await prisma.notification.updateMany({
          where: {
            ...visibleNotifications(req.user.id),
            id: Number(req.params.id),
          },
          data: {
            isRead: true,
          },
        });

      if (result.count === 0) {
        return res.status(404).json({
          error: "Không tìm thấy thông báo!",
        });
      }

      res.json({
        message: "Đã đánh dấu thông báo là đã đọc.",
      });
    } catch (error) {
      next(error);
    }
  }
);

export default router;