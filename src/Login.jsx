import React, { useState } from "react";

export default function Login({ onSuccess }) {
  const [pass, setPass] = useState("");
  const [show, setShow] = useState(false);
  const [error, setError] = useState("");

  // รองรับหลายรหัส: ตั้งใน .env.local เป็น VITE_ACCESS_CODE=codeA,codeB
  const ACCESS_CODES = (
    import.meta.env.VITE_ACCESS_CODE ? String(import.meta.env.VITE_ACCESS_CODE) : "sordjaeng"
  )
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean);

  function handleSubmit(e) {
    e.preventDefault();
    if (ACCESS_CODES.includes(pass)) {
      localStorage.setItem("sj_auth", "ok");
      onSuccess?.();
    } else {
      setError("รหัสไม่ถูกต้อง");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-gradient-to-br from-indigo-600 via-blue-600 to-cyan-500 p-6">
      <div className="w-full max-w-md">
        <div className="bg-white/90 backdrop-blur-xl rounded-2xl shadow-2xl p-8 border border-white">
          <div className="flex items-center gap-3 mb-6">
            <div className="w-12 h-12 rounded-xl bg-indigo-100 flex items-center justify-center">
              <span className="text-2xl">🔒</span>
            </div>
            <div>
              <h1 className="text-2xl font-extrabold text-gray-900">ล็อกอินเพื่อเข้าใช้งาน</h1>
              <p className="text-sm text-gray-500">กรอกรหัสผ่านที่ผู้ดูแลระบบกำหนด</p>
            </div>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div>
              <label className="block text-sm font-medium text-gray-700">รหัสผ่าน</label>
              <div className="mt-1 relative">
                <input
                  type={show ? "text" : "password"}
                  value={pass}
                  onChange={(e) => setPass(e.target.value)}
                  autoFocus
                  className="w-full rounded-lg border border-gray-300 focus:ring-2 focus:ring-indigo-500 focus:border-indigo-500 px-3 py-2 pr-12"
                  placeholder="ใส่รหัสผ่าน"
                />
                <button
                  type="button"
                  onClick={() => setShow((s) => !s)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 text-gray-500 hover:text-gray-700 text-sm"
                >
                  {show ? "ซ่อน" : "แสดง"}
                </button>
              </div>
              {error && <p className="mt-2 text-sm text-red-600">{error}</p>}
            </div>

            <button
              type="submit"
              className="w-full bg-indigo-600 hover:bg-indigo-700 text-white font-semibold py-2.5 rounded-lg shadow-lg"
            >
              เข้าสู่ระบบ
            </button>

            <p className="text-xs text-gray-500 text-center">
              ระบบนี้ป้องกันด้วยรหัสผ่านเท่านั้น ไม่มีการเก็บข้อมูลบัญชีผู้ใช้
            </p>
          </form>
        </div>

        <p className="text-white/80 text-xs text-center mt-4">
          © {new Date().getFullYear()} SORD JAENG — Secure Access
        </p>
      </div>
    </div>
  );
}
