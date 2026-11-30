
import { useState } from "react";
import { api, showToast } from "../api.js";
import { useAuth } from "../context/AuthContext.jsx";
import { useApi } from "../useApi.js";
import {
  Avatar,
  Loading,
  ErrorBox,
  Empty,
} from "./Common.jsx";
import Button from "./Button.jsx";
import ConfirmDialog from "./ConfirmDialog.jsx";

const MAX_CONTENT_LENGTH = 2000;

function formatCommentTime(value) {
  if (!value) return "";

  return new Date(value).toLocaleString("vi-VN", {
    timeZone: "Asia/Ho_Chi_Minh",
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export default function TaskComments({ taskId }) {
  const { user } = useAuth();

  const {
    data,
    loading,
    error,
    reload,
  } = useApi(`/tasks/${taskId}/comments`);

  const [content, setContent] = useState("");
  const [editingId, setEditingId] = useState(null);
  const [editContent, setEditContent] = useState("");
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [busy, setBusy] = useState(false);

  const comments = Array.isArray(data) ? data : [];

  const isOwner = (comment) =>
    user?.id === comment.authorId;

  const validateContent = (value) => {
    const text = value.trim();

    if (!text) {
      showToast("Nội dung bình luận không được để trống!");
      return null;
    }

    if (text.length > MAX_CONTENT_LENGTH) {
      showToast("Bình luận không được vượt quá 2000 ký tự!");
      return null;
    }

    return text;
  };

  const handleCreate = async (event) => {
    event.preventDefault();

    if (busy) return;

    const text = validateContent(content);
    if (!text) return;

    setBusy(true);

    try {
      const result = await api.post(
        `/tasks/${taskId}/comments`,
        { content: text },
        { toast: false }
      );

      setContent("");

      showToast(
        result.message || "Thêm bình luận thành công!",
        "success"
      );

      await reload();
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const startEdit = (comment) => {
    if (busy || !isOwner(comment)) return;

    setEditingId(comment.id);
    setEditContent(comment.content);
  };

  const cancelEdit = () => {
    if (busy) return;

    setEditingId(null);
    setEditContent("");
  };

  const handleEdit = async (event, comment) => {
    event.preventDefault();

    if (busy || !isOwner(comment)) return;

    const text = validateContent(editContent);
    if (!text) return;

    setBusy(true);

    try {
      const result = await api.patch(
        `/comments/${comment.id}`,
        { content: text },
        { toast: false }
      );

      setEditingId(null);
      setEditContent("");

      showToast(
        result.message || "Cập nhật bình luận thành công!",
        "success"
      );

      await reload();
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async () => {
    if (busy || !deleteTarget || !isOwner(deleteTarget)) {
      return;
    }

    setBusy(true);

    try {
      const result = await api.delete(
        `/comments/${deleteTarget.id}`,
        { toast: false }
      );

      if (editingId === deleteTarget.id) {
        setEditingId(null);
        setEditContent("");
      }

      setDeleteTarget(null);

      showToast(
        result.message || "Đã xóa bình luận.",
        "success"
      );

      await reload();
    } catch (err) {
      showToast(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="space-y-4 border-t pt-5">
      <div className="flex items-center justify-between gap-2">
        <h4 className="font-bold text-gray-900">
          Bình luận
          {!loading && !error && (
            <span className="ml-2 text-sm font-normal text-gray-500">
              ({comments.length})
            </span>
          )}
        </h4>

        <button
          type="button"
          disabled={loading || busy}
          onClick={reload}
          className="text-xs font-medium text-brand-600 hover:underline disabled:opacity-50"
        >
          Làm mới
        </button>
      </div>

      {loading && (
        <Loading text="Đang tải bình luận..." />
      )}

      {error && (
        <ErrorBox
          message={error}
          onRetry={reload}
        />
      )}

      {!loading && !error && (
        <>
          {comments.length === 0 ? (
            <Empty>
              Chưa có bình luận nào.
            </Empty>
          ) : (
            <div className="divide-y rounded-xl border border-gray-200">
              {comments.map((comment) => {
                const own = isOwner(comment);

                const edited =
                  new Date(comment.updatedAt).getTime() >
                  new Date(comment.createdAt).getTime();

                return (
                  <article
                    key={comment.id}
                    className="flex items-start gap-3 p-4"
                  >
                    <div className="shrink-0">
                      <Avatar
                        name={comment.author?.name || "?"}
                        src={comment.author?.avatarUrl}
                        size={36}
                      />
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <p className="break-words text-sm font-semibold text-gray-900">
                          {comment.author?.name || "Người dùng"}
                        </p>

                        {own && (
                          <span className="rounded-full bg-brand-100 px-2 py-0.5 text-xs text-brand-700">
                            Bạn
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-gray-500">
                        {formatCommentTime(comment.createdAt)}
                        {edited && " · Đã chỉnh sửa"}
                      </p>

                      {editingId === comment.id && own ? (
                        <form
                          className="mt-3 space-y-2"
                          onSubmit={(event) =>
                            handleEdit(event, comment)
                          }
                        >
                          <textarea
                            className="input min-h-[100px] w-full resize-y"
                            value={editContent}
                            maxLength={MAX_CONTENT_LENGTH}
                            disabled={busy}
                            aria-label="Chỉnh sửa bình luận"
                            onChange={(event) =>
                              setEditContent(event.target.value)
                            }
                            autoFocus
                          />

                          <p className="text-right text-xs text-gray-400">
                            {editContent.length}/{MAX_CONTENT_LENGTH}
                          </p>

                          <div className="flex flex-wrap justify-end gap-2">
                            <Button
                              type="button"
                              variant="secondary"
                              disabled={busy}
                              onClick={cancelEdit}
                            >
                              Hủy
                            </Button>

                            <Button
                              type="submit"
                              loading={busy}
                              disabled={
                                busy || !editContent.trim()
                              }
                            >
                              Lưu
                            </Button>
                          </div>
                        </form>
                      ) : (
                        <>
                          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-relaxed text-gray-700">
                            {comment.content}
                          </p>

                          {own && (
                            <div className="mt-3 flex items-center gap-4">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => startEdit(comment)}
                                className="text-xs font-medium text-brand-600 hover:underline disabled:opacity-50"
                              >
                                Sửa
                              </button>

                              <button
                                type="button"
                                disabled={busy}
                                onClick={() =>
                                  setDeleteTarget(comment)
                                }
                                className="text-xs font-medium text-red-600 hover:underline disabled:opacity-50"
                              >
                                Xóa
                              </button>
                            </div>
                          )}
                        </>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}

          <form
            onSubmit={handleCreate}
            className="space-y-3 rounded-xl border border-gray-200 bg-gray-50 p-4"
          >
            <div className="flex items-center gap-2">
              <Avatar
                name={user?.name || "?"}
                src={user?.avatarUrl}
                size={32}
              />

              <span className="text-sm font-medium text-gray-700">
                {user?.name}
              </span>
            </div>

            <textarea
              className="input min-h-[100px] w-full resize-y"
              placeholder="Nhập bình luận của bạn..."
              aria-label="Nội dung bình luận"
              value={content}
              maxLength={MAX_CONTENT_LENGTH}
              disabled={busy}
              onChange={(event) =>
                setContent(event.target.value)
              }
            />

            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs text-gray-500">
                {content.length}/{MAX_CONTENT_LENGTH} ký tự
              </span>

              <Button
                type="submit"
                loading={busy && editingId === null && !deleteTarget}
                disabled={busy || !content.trim()}
              >
                Gửi bình luận
              </Button>
            </div>
          </form>
        </>
      )}

      <ConfirmDialog
        open={deleteTarget !== null}
        title="Xác nhận xóa bình luận"
        message="Bạn có chắc chắn muốn xóa bình luận này? Thao tác này không thể hoàn tác."
        confirmText="Xóa bình luận"
        loading={busy}
        onConfirm={handleDelete}
        onCancel={() => {
          if (!busy) setDeleteTarget(null);
        }}
      />
    </section>
  );
}
