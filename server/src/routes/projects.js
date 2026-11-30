import { memberUserSelect } from "../lib/user.js";
import express from "express";
import { prisma } from "../lib/prisma.js";
import { requireProjectMember, requireLeader } from "../middleware/projectAuth.js";

const router = express.Router();

// Kiểm tra và chuẩn hóa trường thời hạn (deadline)
function parseDeadline(rawDeadline) {
  if (rawDeadline === undefined) {
    return { value: undefined };
  }

  if (rawDeadline === null || rawDeadline === "") {
    return { value: null };
  }

  if (typeof rawDeadline !== "string") {
    return { error: "Thời hạn dự án phải là chuỗi ngày hợp lệ!" };
  }

  const value = rawDeadline.trim();

  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return { error: "Thời hạn dự án phải có định dạng YYYY-MM-DD!" };
  }

  const calendarDate = new Date(`${value}T00:00:00.000Z`);

  if (Number.isNaN(calendarDate.getTime()) || calendarDate.toISOString().slice(0, 10) !== value) {
    return { error: "Thời hạn dự án không hợp lệ!" };
  }

  // Thời hạn kết thúc vào cuối ngày theo giờ Việt Nam (UTC+7).
  const deadline = new Date(`${value}T23:59:59.999+07:00`);

  return { value: deadline };
}

// 1. Lấy danh sách dự án CHỈ CỦA NGƯỜI DÙNG HIỆN TẠI THAM GIA
router.get("/", async (req, res, next) => {
  try {
    const userId = Number(req.user?.id);
    if (!Number.isInteger(userId) || userId <= 0) {
      return res.status(401).json({ error: "Vui lòng đăng nhập để xem danh sách dự án!" });
    }

    const projects = await prisma.project.findMany({
      where: {
        members: {
          some: { userId },
        },
      },
      include: {
        members: {
          include: { user: { select: memberUserSelect } },
          orderBy: { joinedAt: "asc" },
        },
        _count: {
          select: { tasks: true, members: true },
        },
      },
      orderBy: { createdAt: "desc" },
    });

    const formatted = projects.map((p) => {
      const myMembership = p.members.find((m) => m.userId === userId);
      return {
        ...p,
        role: myMembership?.role || "MEMBER",
        memberCount: p._count.members,
        taskCount: p._count.tasks,
      };
    });

    res.json(formatted);
  } catch (error) {
    next(error);
  }
});

// 2. Lấy chi tiết một dự án & danh sách thành viên (Chỉ thành viên dự án mới được xem)
router.get("/:id", requireProjectMember, async (req, res, next) => {
  try {
    const project = await prisma.project.findUnique({
      where: { id: req.project.id },
      include: {
        members: {
          include: { user: { select: memberUserSelect } },
          orderBy: { joinedAt: "asc" },
        },
        _count: {
          select: { tasks: true, members: true },
        },
      },
    });

    if (!project) {
      return res.status(404).json({ error: "Không tìm thấy dự án!" });
    }

    res.json({
      ...project,
      role: req.projectMember.role,
      memberCount: project._count.members,
      taskCount: project._count.tasks,
    });
  } catch (error) {
    next(error);
  }
});

// 3. Tạo dự án mới (Người tạo tự động trở thành LEADER)
router.post("/", async (req, res, next) => {
  try {
    const { name, description, deadline } = req.body ?? {};

    if (typeof name !== "string" || !name.trim()) {
      return res.status(400).json({
        error: "Tên dự án không được để trống và phải là chuỗi!",
      });
    }

    if (name.trim().length > 200) {
      return res.status(400).json({
        error: "Tên dự án không được vượt quá 200 ký tự!",
      });
    }

    if (description !== undefined && description !== null && typeof description !== "string") {
      return res.status(400).json({
        error: "Mô tả dự án phải là chuỗi!",
      });
    }
    const parsedDeadline = parseDeadline(deadline);
    if (parsedDeadline.error) {
      return res.status(400).json({ error: parsedDeadline.error });
    }

    const creatorId = Number(req.user?.id);
    if (!Number.isInteger(creatorId) || creatorId <= 0) {
      return res.status(401).json({ error: "Vui lòng đăng nhập để tạo dự án!" });
    }

    const userExists = await prisma.user.findUnique({
      where: { id: creatorId },
      select: { id: true },
    });
    if (!userExists) {
      return res.status(404).json({ error: "Không tìm thấy người dùng tạo dự án!" });
    }

    const project = await prisma.project.create({
      data: {
        name: name.trim(),
        description: description?.trim() || null,
        deadline: parsedDeadline.value ?? null,
        members: {
          create: {
            userId: creatorId,
            role: "LEADER",
          },
        },
      },
      include: {
        members: {
          include: { user: { select: memberUserSelect } },
        },
        _count: {
          select: { tasks: true, members: true },
        },
      },
    });

    res.status(201).json({
      message: "Tạo dự án thành công!",
      project: {
        ...project,
        role: "LEADER",
        memberCount: project._count.members,
        taskCount: project._count.tasks,
      },
    });
  } catch (error) {
    next(error);
  }
});

// 4. Cập nhật thông tin dự án (Chỉ LEADER)
router.put("/:id", requireProjectMember, requireLeader, async (req, res, next) => {
  try {
    const { name, description, deadline } = req.body ?? {};
    const data = {};

    if (name !== undefined) {
      if (typeof name !== "string" || !name.trim()) {
        return res.status(400).json({
          error: "Tên dự án không được để trống và phải là chuỗi!",
        });
      }

      if (name.trim().length > 200) {
        return res.status(400).json({
          error: "Tên dự án không được vượt quá 200 ký tự!",
        });
      }

      data.name = name.trim();
    }

    if (description !== undefined) {
      if (description !== null && typeof description !== "string") {
        return res.status(400).json({
          error: "Mô tả dự án phải là chuỗi!",
        });
      }

      data.description = description?.trim() || null;
    }

    if (deadline !== undefined) {
      const parsedDeadline = parseDeadline(deadline);
      if (parsedDeadline.error) {
        return res.status(400).json({ error: parsedDeadline.error });
      }
      data.deadline = parsedDeadline.value;
    }

    if (Object.keys(data).length === 0) {
      return res.status(400).json({
        error: "Không có thông tin dự án cần cập nhật!",
      });
    }

    const project = await prisma.project.update({
      where: { id: req.project.id },
      data,
      include: {
        members: {
          include: { user: { select: memberUserSelect } },
        },
        _count: {
          select: { tasks: true, members: true },
        },
      },
    });

    res.json({
      message: "Cập nhật dự án thành công!",
      project: {
        ...project,
        role: "LEADER",
        memberCount: project._count.members,
        taskCount: project._count.tasks,
      },
    });
  } catch (error) {
    next(error);
  }
});

// 5. Xóa dự án (Chỉ LEADER)
router.delete("/:id", requireProjectMember, requireLeader, async (req, res, next) => {
  try {
    await prisma.project.delete({ where: { id: req.project.id } });
    res.json({ message: "Đã xóa dự án!" });
  } catch (error) {
    if (error.code === "P2025") {
      return res.status(404).json({ error: "Không tìm thấy dự án!" });
    }
    next(error);
  }
});

// 6. Thêm thành viên vào dự án theo email (Chỉ LEADER)
router.post("/:id/members", requireProjectMember, requireLeader, async (req, res, next) => {
  try {
    const rawEmail = req.body?.email;

    if (typeof rawEmail !== "string" || !rawEmail.trim()) {
      return res.status(400).json({
        error: "Email thành viên không được để trống và phải là chuỗi!",
      });
    }

    const normalizedEmail = rawEmail.trim().toLowerCase();

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      return res.status(400).json({
        error: "Email thành viên không hợp lệ!",
      });
    }

    const targetUser = await prisma.user.findUnique({
      where: { email: normalizedEmail },
      select: memberUserSelect,
    });

    if (!targetUser) {
      return res.status(404).json({ error: "Không tìm thấy người dùng với email này!" });
    }

    const existingMember = await prisma.projectMember.findUnique({
      where: {
        projectId_userId: {
          projectId: req.project.id,
          userId: targetUser.id,
        },
      },
    });

    if (existingMember) {
      return res.status(409).json({ error: "Người dùng này đã là thành viên của dự án!" });
    }

    const newMember = await prisma.projectMember.create({
      data: {
        projectId: req.project.id,
        userId: targetUser.id,
        role: "MEMBER",
      },
      include: {
        user: { select: memberUserSelect },
      },
    });

    res.status(201).json({
      message: "Thêm thành viên thành công!",
      member: newMember,
    });
  } catch (error) {
    if (error.code === "P2002") {
      return res.status(409).json({
        error: "Người dùng này đã là thành viên của dự án!",
      });
    }

    next(error);
  }
});

// 7. Xóa thành viên khỏi dự án (Chỉ LEADER, không được xóa chính LEADER)
router.delete(
  "/:id/members/:userId",
  requireProjectMember,
  requireLeader,
  async (req, res, next) => {
    try {
      const rawUserId = req.params.userId;
      const targetUserId = Number(rawUserId);

      if (
        !/^[1-9]\d*$/.test(rawUserId) ||
        !Number.isSafeInteger(targetUserId) ||
        targetUserId > 2147483647
      ) {
        return res.status(400).json({ error: "ID thành viên không hợp lệ!" });
      }

      const membership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId: req.project.id,
            userId: targetUserId,
          },
        },
      });

      if (!membership) {
        return res.status(404).json({ error: "Thành viên không thuộc dự án này!" });
      }

      if (membership.role === "LEADER") {
        return res.status(400).json({ error: "Không thể xóa trưởng nhóm khỏi dự án!" });
      }

      await prisma.$transaction(async (tx) => {
        // Kiểm tra và khóa quyền của người thực hiện.
        const leader = await tx.projectMember.updateMany({
          where: {
            projectId: req.project.id,
            userId: req.user.id,
            role: "LEADER",
          },
          data: {
            role: "LEADER",
          },
        });

        if (leader.count !== 1) {
          throw Object.assign(new Error("Bạn không còn là trưởng nhóm của dự án!"), {
            status: 403,
          });
        }

        // Chỉ được loại thành viên có vai trò MEMBER.
        const removed = await tx.projectMember.deleteMany({
          where: {
            projectId: req.project.id,
            userId: targetUserId,
            role: "MEMBER",
          },
        });

        if (removed.count !== 1) {
          throw Object.assign(new Error("Thành viên không còn hợp lệ để loại khỏi dự án!"), {
            status: 409,
          });
        }

        // Bỏ giao việc nhưng không xóa công việc.
        await tx.task.updateMany({
          where: {
            projectId: req.project.id,
            assigneeId: targetUserId,
          },
          data: {
            assigneeId: null,
          },
        });
      });

      res.json({ message: "Đã loại thành viên khỏi dự án!" });
    } catch (error) {
      next(error);
    }
  }
);

// 8. Chuyển quyền trưởng nhóm cho thành viên khác (Chỉ LEADER)
router.patch(
  "/:id/transfer-leader",
  requireProjectMember,
  requireLeader,
  async (req, res, next) => {
    try {
      const newLeaderId = req.body?.newLeaderId;

      if (!Number.isSafeInteger(newLeaderId) || newLeaderId <= 0 || newLeaderId > 2147483647) {
        return res.status(400).json({ error: "Vui lòng chọn thành viên nhận quyền hợp lệ!" });
      }

      if (newLeaderId === req.projectMember.userId) {
        return res.status(400).json({ error: "Bạn đã là trưởng nhóm của dự án này!" });
      }

      const targetMembership = await prisma.projectMember.findUnique({
        where: {
          projectId_userId: {
            projectId: req.project.id,
            userId: newLeaderId,
          },
        },
        include: {
          user: { select: memberUserSelect },
        },
      });

      if (!targetMembership) {
        return res
          .status(404)
          .json({ error: "Người được chuyển quyền phải là thành viên của dự án!" });
      }

      // Chuyển quyền nguyên tử và kiểm tra lại vai trò hiện tại.
      await prisma.$transaction(async (tx) => {
        const demoted = await tx.projectMember.updateMany({
          where: {
            projectId: req.project.id,
            userId: req.user.id,
            role: "LEADER",
          },
          data: {
            role: "MEMBER",
          },
        });

        if (demoted.count !== 1) {
          throw Object.assign(new Error("Bạn không còn là trưởng nhóm của dự án!"), {
            status: 403,
          });
        }

        const promoted = await tx.projectMember.updateMany({
          where: {
            projectId: req.project.id,
            userId: newLeaderId,
            role: "MEMBER",
          },
          data: {
            role: "LEADER",
          },
        });

        if (promoted.count !== 1) {
          throw Object.assign(new Error("Thành viên nhận quyền không còn hợp lệ!"), {
            status: 409,
          });
        }
      });

      res.json({
        message: `Đã chuyển quyền trưởng nhóm cho ${targetMembership.user.name}!`,
      });
    } catch (error) {
      next(error);
    }
  }
);

// 9. Tự rời khỏi dự án (LEADER không thể rời nếu chưa chuyển quyền)
router.delete("/:id/leave", requireProjectMember, async (req, res, next) => {
  try {
    if (req.projectMember.role === "LEADER") {
      return res.status(400).json({
        error: "Trưởng nhóm không thể rời dự án khi chưa chuyển quyền cho thành viên khác!",
      });
    }

    await prisma.$transaction(async (tx) => {
      const removed = await tx.projectMember.deleteMany({
        where: {
          projectId: req.project.id,
          userId: req.user.id,
          role: "MEMBER",
        },
      });

      if (removed.count !== 1) {
        throw Object.assign(new Error("Vai trò hoặc tư cách thành viên đã thay đổi!"), {
          status: 409,
        });
      }

      await tx.task.updateMany({
        where: {
          projectId: req.project.id,
          assigneeId: req.user.id,
        },
        data: {
          assigneeId: null,
        },
      });
    });

    res.json({
      message: "Bạn đã rời khỏi dự án!",
    });
  } catch (error) {
    next(error);
  }
});

export default router;
