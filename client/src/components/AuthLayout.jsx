import Logo from "./Logo.jsx";
import { APP_NAME } from "../config/constants.js";
import { CheckIcon } from "./Icons.jsx";

const FEATURES = [
  "Chia dự án thành công việc và công việc con",
  "Giao việc cho từng thành viên, theo dõi hạn chót",
  "Bình luận và nhận thông báo ngay trong nhóm",
];

const WORKFLOW_STEPS = [
  {
    number: "01",
    title: "Tạo dự án",
    description: "Tổ chức công việc trong một không gian chung.",
  },
  {
    number: "02",
    title: "Phân công nhiệm vụ",
    description: "Giao việc và phối hợp cùng các thành viên.",
  },
  {
    number: "03",
    title: "Theo dõi tiến độ",
    description: "Cập nhật trạng thái và hoàn thành đúng hạn.",
  },
];

// Khung chung cho các trang đăng nhập / đăng ký / quên mật khẩu:
// bên trái là phần giới thiệu (ẩn trên điện thoại), bên phải là biểu mẫu.
export default function AuthLayout({ title, subtitle, children, footer }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[1.05fr_1fr]">
      {/* Cột giới thiệu */}
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 p-12 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -left-24 -top-24 h-80 w-80 rounded-full bg-white/10 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-32 -right-20 h-96 w-96 rounded-full bg-brand-300/20 blur-3xl" />

        <div className="relative">
          <Logo light />
        </div>

        <div className="relative max-w-md">
          <h2 className="text-4xl font-extrabold leading-tight tracking-tight">
            Làm việc nhóm gọn gàng, <span className="text-brand-200">không bỏ sót việc nào.</span>
          </h2>
          <ul className="mt-8 space-y-4">
            {FEATURES.map((text) => (
              <li key={text} className="flex items-start gap-3 text-brand-50">
                <span className="mt-0.5 inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-white/15">
                  <CheckIcon className="h-4 w-4" />
                </span>
                <span className="leading-relaxed">{text}</span>
              </li>
            ))}
          </ul>

          {/* Thẻ minh họa bảng công việc */}

          {/* Minh họa quy trình làm việc */}
          <div className="mt-9 max-w-sm space-y-3" aria-hidden="true">
            {WORKFLOW_STEPS.map((step, index) => (
              <div
                key={step.number}
                className="group flex items-center gap-4 rounded-2xl border border-white/15 bg-white/10 p-4 shadow-lg backdrop-blur-md transition-all duration-300 hover:translate-x-2 hover:bg-white/20"
                style={{
                  animation: `fade-up 0.6s ease-out ${index * 0.15}s both`,
                }}
              >
                {/* Số thứ tự */}
                <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-white text-brand-700 shadow-md transition-transform duration-300 group-hover:scale-110">
                  <span className="text-sm font-extrabold">{step.number}</span>
                </div>

                {/* Nội dung */}
                <div className="min-w-0 flex-1">
                  <h3 className="font-bold text-white">{step.title}</h3>
                  <p className="mt-1 text-xs leading-relaxed text-brand-100">{step.description}</p>
                </div>

                {/* Dấu hoàn thành */}
                <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-white/15 text-brand-100">
                  <CheckIcon className="h-4 w-4" />
                </div>
              </div>
            ))}
          </div>
        </div>

        <p className="relative text-sm text-brand-200">
          © {new Date().getFullYear()} {APP_NAME} · Đồ án môn Lập trình Web
        </p>
      </aside>

      {/* Cột biểu mẫu */}
      <main className="flex items-center justify-center bg-slate-50 px-5 py-10 sm:px-10">
        <div className="w-full max-w-md animate-fade-up">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </div>
          <div className="card p-7 sm:p-9">
            <div className="mb-7">
              <h1 className="text-2xl font-extrabold tracking-tight text-slate-900">{title}</h1>
              {subtitle && (
                <p className="mt-1.5 text-sm leading-relaxed text-slate-500">{subtitle}</p>
              )}
            </div>
            {children}
          </div>
          {footer && <div className="mt-6 text-center text-sm text-slate-600">{footer}</div>}
        </div>
      </main>
    </div>
  );
}
