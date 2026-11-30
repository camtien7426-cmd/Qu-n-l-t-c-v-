// Phân trang cho dạng danh sách: "Trang x/y" kèm nút Trước/Sau.
export default function TaskPagination({ page, totalPages, total, onChange }) {
  if (!total) return null;

  const buttonClass =
    "rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm font-medium text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <nav
      className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-600"
      aria-label="Phân trang"
    >
      <span>{total} công việc</span>

      {totalPages > 1 && (
        <div className="flex items-center gap-2">
          <button
            type="button"
            className={buttonClass}
            disabled={page <= 1}
            onClick={() => onChange(page - 1)}
          >
            ‹ Trước
          </button>
          <span>
            Trang {page}/{totalPages}
          </span>
          <button
            type="button"
            className={buttonClass}
            disabled={page >= totalPages}
            onClick={() => onChange(page + 1)}
          >
            Sau ›
          </button>
        </div>
      )}
    </nav>
  );
}
