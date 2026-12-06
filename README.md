# Sổ Tay Thu Chi AI (Open-Source Local-First PWA)

Ứng dụng quản lý tài chính cá nhân & gia đình **Mobile-first PWA**, lưu dữ liệu **Local-first (IndexedDB)** 100% trên thiết bị, tích hợp **Gemini AI Server Proxy**, đa chế độ giao diện **Theme-reactive SVG Illustrations**, và báo cáo **Dual biến động Thu – Chi nhiều tháng**.

## Tính năng nổi bật (V1)
- **Local-first & Offline 100%:** Mở lên dùng ngay, không bắt buộc đăng ký hay cài cơ sở dữ liệu máy chủ.
- **Sổ cái kép chuẩn xác:** Đa ví (Tiền mặt, Ngân hàng, Ví điện tử), Thu / Chi / Chuyển khoản (kèm phí) / Đối soát số dư, Hạng mục Global 2 cấp + Multi-Tag + **Split Transaction** (tách 1 hóa đơn nhiều hạng mục).
- **Tích hợp Gemini AI (`@google/genai` Interactions API):**
  - Nhập liệu bằng **Chat / Giọng nói tiếng Việt tự nhiên** (tự tách nhiều khoản trong 1 câu).
  - **Quét hóa đơn / Ảnh chụp màn hình chuyển khoản** (Multimodal OCR).
  - **Trợ lý AI Hỏi đáp & Phân tích tài chính** dựa trên dữ liệu thực tế.
- **Báo cáo Dual nhiều tháng:** Chọn preset (`3T / 6T / 12T`) hoặc tick chọn bất kỳ tháng nào để xem biểu đồ cột kép/đường kép **Thu – Chi + Dòng tiền ròng**.
- **Ngân sách Rollover, Recurring, Bills & Travel Mode:** Chu kỳ lương tùy chỉnh (ngày 1–28), ngân sách cộng dồn, lịch định kỳ tự chạy, hóa đơn nhắc hạn và Chế độ Du lịch đa tiền tệ.
- **Siêu Tùy Biến & Đa Theme Illustration:** 6 bộ màu chủ đạo × Light/Dark/System tự đổi màu toàn bộ SVG Illustration, tùy biến bật/tắt & sắp xếp Widget trang chủ, tùy biến hành vi nút `(+)`, Mẫu ghi nhanh 1 chạm, Privacy Mode ẩn số dư.
- **Tự chủ dữ liệu:** Xuất/Khôi phục JSON 1 chạm, xuất Excel (`.xlsx`) 3 sheet, sẵn sàng tầng Adapter đồng bộ Google Drive AppData cá nhân.

## Chạy ở máy cá nhân (Local)

```bash
npm install
cp .env.example .env.local
# (Tùy chọn) Thêm GEMINI_API_KEY vào .env.local để bật đầy đủ Gemini AI
npm run dev
```

Mở `http://localhost:3000` trên trình duyệt (khuyến nghị thu gọn màn hình mobile hoặc mở trực tiếp từ điện thoại chung mạng Wi-Fi).

## Triển khai miễn phí lên Vercel (cho người nhà & bạn bè dùng)
1. Đẩy mã nguồn lên GitHub và import vào Vercel.
2. Thêm biến môi trường `GEMINI_API_KEY` (lấy miễn phí tại Google AI Studio) trong Project Settings → Environment Variables.
3. Deploy và gửi đường dẫn cho người nhà/bạn bè — trên điện thoại chọn **"Thêm vào màn hình chính (Add to Home Screen)"** để dùng như ứng dụng native!
