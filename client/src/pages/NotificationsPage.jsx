
import { useState } from "react";
import { Link } from "react-router-dom";
import { showToast } from "../api.js";
import { useNotifications } from "../context/NotificationContext.jsx";
import {
  Loading,
  ErrorBox,
  Empty,
} from "../components/Common.jsx";
import Button from "../components/Button.jsx";
import {
  FolderIcon,
  MailIcon,
  InfoIcon,
  AlertIcon,
  CheckIcon,
} from "../components/Icons.jsx";

const NOTIFICATION_TYPES = {
  TASK_ASSIGNED: {
    label: "Được giao công việc",
    icon: FolderIcon,
    style: "bg-blue-100 text-blue-600",
  },
  NEW_COMMENT: {
    label: "Bình luận mới",
    icon: MailIcon,
    style: "bg-purple-100 text-purple-600",
  },
  DUE_SOON: {
    label: "Sắp đến hạn",
    icon: InfoIcon,
    style: "bg-amber-100 text-amber-600",
  },
  OVERDUE: {
    label: "Quá hạn",
    icon: AlertIcon,
    style: "bg-red-100 text-red-600",
  },
};

function formatNotificationTime(value) {
  return new Date(value).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function NotificationsPage() {
  const {
    notifications,
    unreadCount,
    loading,
    error,
    busy,
    refresh,
    markRead,
    markAllRead,
  } = useNotifications();

  const [filter, setFilter] = useState("all");

  const visibleNotifications =
    filter === "unread"
      ? notifications.filter((item) => !item.isRead)
      : notifications;

  const handleMarkRead = async (id) => {
    try {
      await markRead(id);
    } catch (err) {
      showToast(err.message);
    }
  };

  const handleMarkAllRead = async () => {
    try {
      const result = await markAllRead();

      if (result) {
        showToast(
          result.message || "Đã đánh dấu tất cả thông báo là đã đọc!",
          "success"
        );
      }
    } catch (err) {
      showToast(err.message);
    }
  };

  return (
    <div className="mx-auto max-w-4xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">
            Thông báo
          </h1>

          <p className="mt-1 text-sm text-gray-500">
            Bạn có {unreadCount} thông báo chưa đọc.
          </p>
        </div>

        <div className="flex flex-wrap gap-2">
          <Button
            variant="secondary"
            disabled={busy || loading}
            onClick={refresh}
          >
            Làm mới
          </Button>

          <Button
            disabled={busy || loading || !!error || unreadCount === 0}
            onClick={handleMarkAllRead}
          >
            Đánh dấu tất cả đã đọc
          </Button>
        </div>
      </div>

      <section className="overflow-hidden rounded-xl border border-gray-200 bg-white shadow-sm">
        <div className="flex flex-wrap gap-2 border-b p-4">
          {[
            { value: "all", label: "Tất cả" },
            {
              value: "unread",
              label: `Chưa đọc (${unreadCount})`,
            },
          ].map((item) => (
            <button
              key={item.value}
              type="button"
              aria-pressed={filter === item.value}
              onClick={() => setFilter(item.value)}
              className={`rounded-lg px-4 py-2 text-sm font-medium transition ${
                filter === item.value
                  ? "bg-brand-100 text-brand-700"
                  : "text-gray-600 hover:bg-gray-100"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        <div className="p-4">
          {loading && (
            <Loading text="Đang tải thông báo..." />
          )}

          {error && (
            <ErrorBox message={error} onRetry={refresh} />
          )}

          {!loading && !error && (
            <>
              {visibleNotifications.length === 0 ? (
                <Empty>
                  {filter === "unread"
                    ? "Bạn không có thông báo chưa đọc."
                    : "Bạn chưa có thông báo nào."}
                </Empty>
              ) : (
                <div className="space-y-3">
                  {visibleNotifications.map((notification) => {
                    const type =
                      NOTIFICATION_TYPES[notification.type] || {
                        label: "Thông báo",
                        icon: InfoIcon,
                        style: "bg-gray-100 text-gray-600",
                      };

                    const TypeIcon = type.icon;

                    return (
                      <article
                        key={notification.id}
                        className={`flex items-start gap-3 rounded-xl border p-4 ${
                          notification.isRead
                            ? "border-gray-200 bg-white"
                            : "border-brand-200 bg-brand-50"
                        }`}
                      >
                        <div
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${type.style}`}
                        >
                          <TypeIcon className="h-5 w-5" />
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="text-sm font-bold text-gray-900">
                              {type.label}
                            </h3>

                            {!notification.isRead && (
                              <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs font-medium text-brand-700">
                                Chưa đọc
                              </span>
                            )}
                          </div>

                          <p className="mt-2 whitespace-pre-wrap break-words text-sm text-gray-700">
                            {notification.message}
                          </p>

                          <p className="mt-2 text-xs text-gray-500">
                            {formatNotificationTime(
                              notification.createdAt
                            )}
                          </p>

                          <div className="mt-3 flex flex-wrap items-center gap-4">
                            {notification.project && (
                              <Link
                                to={`/projects/${notification.project.id}`}
                                className="break-words text-xs font-medium text-brand-600 hover:underline"
                              >
                                Xem dự án: {notification.project.name}
                              </Link>
                            )}

                            {!notification.isRead ? (
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  handleMarkRead(notification.id)
                                }
                                className="text-xs font-medium text-brand-600 hover:underline disabled:opacity-50"
                              >
                                Đánh dấu đã đọc
                              </button>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-xs text-gray-500">
                                <CheckIcon className="h-4 w-4" />
                                Đã đọc
                              </span>
                            )}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </>
          )}
        </div>
      </section>
    </div>
  );
}
