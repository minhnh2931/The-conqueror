# SkyRisk 3D — Chinh Phục Quần Đảo Bay, Thế Giới & Tam Quốc Chí

Game board chiến thuật 3D lấy cảm hứng từ **Risk** dựng bằng Three.js, chạy 100% tĩnh trên **GitHub Pages** (không cần server backend).

## Tính năng nổi bật
- **3 Bản Đồ Chiến Thuật 3D** (chọn ngay tại sảnh):
  1. **🏝️ Quần Đảo Bay:** 5 đại lục tự nhiên bất đối xứng (30 vùng đất), sông núi rừng và 7 cầu Cửa Ngõ.
  2. **🌍 Bản Đồ Thế Giới (Risk Cổ Điển):** 6 châu lục (`Bắc Mỹ`, `Nam Mỹ`, `Châu Âu`, `Châu Phi`, `Châu Á`, `Châu Đại Dương` — 30 vùng đất).
  3. **🐉 Tam Quốc Chí (Ngụy – Thục – Ngô):** 5 đại vùng (28 vùng đất với `Lạc Dương`, `Hổ Lao Quan`, `Đồng Quan`, `Xích Bích`, `Thành Đô`, `Kiến Nghiệp`...).
- **4 Quân Chủng 3D (36 lát Sprite-Stack chuẩn `danielwh2/sprite-stacking`):** **Bộ Binh**, **Kỵ Binh**, **Pháo Binh**, **Tượng Binh** (xem trước tại `units-preview.html` hoặc nút **🛡️ Quân**).
- **Hiệu Ứng & Âm Thanh:** Hiệu ứng pixel VFX từ `patch-gg/pixelfx` (`double-slash`, `fire-ring`, `divine-shield`), chiến binh chibi lao vào chém nhau, cột đèn **Spotlight 3D**, thẻ bài kết quả giao tranh, âm thanh kiếm va nhau / trống hành quân / kèn chiến thắng.
- **Điều Khiển Camera Tự Do & Chế Độ Theo Dõi:**
  - `W/A/S/D` hoặc phím mũi tên / kéo chuột phải để trượt bản đồ trái-phải-tiến-lùi.
  - Kéo chuột trái để xoay góc nhìn, cuộn chuột để phóng to/thu nhỏ.
  - Nút **🎥 Theo Dõi / 🧭 Tự Do**, **🌍 Toàn Cảnh**, **👁️ Bảng**, **🗺️ Bản Đồ 2D** và **🤖 Tốc độ Bot (`1x / 2x / Dừng`)**.
- **Chơi Đa Chế Độ:** Chơi với AI Bot, Chơi chung máy (Pass & Play), và **Chơi Online P2P** qua mã phòng / link mời (PeerJS WebRTC).

## Chạy trên máy
Không mở `index.html` bằng cách bấm đúp (trình duyệt chặn tải model 3D với `file://`). Bấm đúp **`chay-game.bat`**: máy chủ cục bộ bật ở `http://localhost:8765/` và trình duyệt tự mở trang xem trước quân (`troops-preview.html`); vào game ở `http://localhost:8765/index.html`. Cần Python (hoặc Node.js).

## Cách đưa lên GitHub Pages để chơi cùng bạn bè
1. Tạo repository mới trên GitHub (ví dụ `sky-risk-3d`).
2. Push toàn bộ thư mục `risk-3d-game` lên nhánh `main`.
3. Vào **Settings → Pages → Source**, chọn nhánh `main` và thư mục `/ (root)`, bấm **Save**.
4. Mở link `https://<ten-ban>.github.io/sky-risk-3d/`, chọn bản đồ, tạo phòng Online và bấm **Sao chép Link mời** gửi cho bạn bè!

## Tài nguyên bên thứ ba (CC0)
- **KayKit Adventurers Character Pack 1.0** — Kay Lousberg (www.kaylousberg.com), CC0: lính Knight/Barbarian có xương + hoạt ảnh (`assets/kaykit/characters/`).
- **KayKit Medieval Hexagon Pack 1.0** — Kay Lousberg, CC0: nhà, lâu đài, tháp, tường thành, núi, cây, đồ vật (`assets/kaykit/medieval/`).
