const PROJECT_TIMEZONE = "Asia/Ho_Chi_Minh";

// Chuyển deadline từ API thành YYYY-MM-DD cho input date.
export function toProjectDateInput(value) {
  if (!value) return "";

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) return "";

  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: PROJECT_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(date);

  const year = parts.find((p) => p.type === "year").value;
  const month = parts.find((p) => p.type === "month").value;
  const day = parts.find((p) => p.type === "day").value;

  return `${year}-${month}-${day}`;
}

// Hiển thị deadline theo định dạng Việt Nam.
export function formatProjectDeadline(value) {
  const date = toProjectDateInput(value);

  if (!date) return "Chưa đặt thời hạn";

  const [year, month, day] = date.split("-");

  return `${day}/${month}/${year}`;
}
