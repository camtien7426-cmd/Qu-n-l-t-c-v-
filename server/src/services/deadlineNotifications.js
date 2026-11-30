import { prisma } from "../lib/prisma.js";

const CHECK_INTERVAL = 60 * 1000;
const DUE_SOON_WINDOW = 48 * 60 * 60 * 1000;

let running = false;
let timer = null;

// ======================================================
// Kiểm tra và tạo thông báo cho một công việc.
// ======================================================

async function processTask(candidate) {
  return prisma.$transaction(async (tx) => {
    // Khóa thành viên trước, cùng thứ tự với
    // các thao tác cập nhật công việc hiện tại.
    const members = await tx.$queryRaw`
      SELECT "userId"
      FROM "ProjectMember"
      WHERE "projectId" = ${candidate.projectId}
        AND "userId" = ${candidate.assigneeId}
      FOR UPDATE
    `;

    if (!members.length) return 0;

    // Khóa công việc để tránh tạo thông báo trùng
    // khi có nhiều tiến trình kiểm tra cùng lúc.
    const rows = await tx.$queryRaw`
      SELECT "id"
      FROM "Task"
      WHERE "id" = ${candidate.id}
      FOR UPDATE
    `;

    if (!rows.length) return 0;

    const task = await tx.task.findUnique({
      where: {
        id: candidate.id,
      },
    });

    // Kiểm tra lại dữ liệu sau khi đã khóa.
    if (
      !task ||
      task.projectId !== candidate.projectId ||
      task.assigneeId !== candidate.assigneeId ||
      task.status === "DONE" ||
      !task.dueDate
    ) {
      return 0;
    }

    const now = Date.now();
    const dueTime = task.dueDate.getTime();

    let type;
    let message;

    if (dueTime < now) {
      type = "OVERDUE";

      message =
        `Công việc "${task.title}" đã quá hạn!`;
    } else if (dueTime <= now + DUE_SOON_WINDOW) {
      type = "DUE_SOON";

      message =
        `Công việc "${task.title}" sẽ đến hạn trong vòng 48 giờ.`;
    } else {
      return 0;
    }

    // Mỗi người nhận chỉ nhận một thông báo
    // cho mỗi loại trên cùng công việc.
    const existing = await tx.notification.findFirst({
      where: {
        userId: task.assigneeId,
        projectId: task.projectId,
        taskId: task.id,
        type,
      },
      select: {
        id: true,
      },
    });

    if (existing) return 0;

    await tx.notification.create({
      data: {
        type,
        message,
        userId: task.assigneeId,
        projectId: task.projectId,
        taskId: task.id,
      },
    });

    return 1;
  });
}

// ======================================================
// Quét công việc chưa hoàn thành và có thời hạn.
// ======================================================

export async function checkDeadlineNotifications() {
  if (running) return;

  running = true;

  try {
    const horizon = new Date(
      Date.now() + DUE_SOON_WINDOW
    );

    const candidates = await prisma.task.findMany({
      where: {
        status: {
          not: "DONE",
        },
        assigneeId: {
          not: null,
        },
        dueDate: {
          lte: horizon,
        },
      },
      select: {
        id: true,
        projectId: true,
        assigneeId: true,
      },
      orderBy: {
        id: "asc",
      },
    });

    let created = 0;

    for (const candidate of candidates) {
      try {
        created += await processTask(candidate);
      } catch (error) {
        console.error(
          `[Deadline] Task ${candidate.id}:`,
          error.message
        );
      }
    }

    if (created > 0) {
      console.log(
        `[Deadline] Đã tạo ${created} thông báo thời hạn.`
      );
    }
  } catch (error) {
    console.error(
      "[Deadline] Kiểm tra thời hạn thất bại:",
      error.message
    );
  } finally {
    running = false;
  }
}

// ======================================================
// Khởi động bộ kiểm tra tự động.
// ======================================================

export function startDeadlineNotifications() {
  if (timer !== null) return;

  console.log(
    "[Deadline] Đã bật kiểm tra thời hạn mỗi 60 giây."
  );

  void checkDeadlineNotifications();

  timer = setInterval(() => {
    void checkDeadlineNotifications();
  }, CHECK_INTERVAL);

  timer.unref();
}