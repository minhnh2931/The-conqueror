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

## Tính năng chơi
- **3 độ khó bot** (Dễ, Vừa, Khó) chọn ở sảnh. Bot Khó nhắm chiếm trọn châu lục và tính tỉ lệ thắng trước khi đánh.
- **Tỉ lệ chiếm**: ô phần trăm cạnh mỗi vùng địch (xanh/vàng/đỏ). Nút **⚡ Đánh tới cùng** đổ xúc xắc liên tục tới khi chiếm được hoặc còn 1 quân.
- **Thưởng đổi thẻ**: tăng dần (cổ điển) hoặc cố định theo bộ (+4/+6/+8/+10).
- **Lưu ván tự động** (chơi đơn, chơi chung máy). Ngoài sảnh có nút tiếp tục ván đã lưu.
- Bấm 🏆 rồi rê chuột vào một châu lục để nó sáng lên trên bản đồ. Khi xem toàn cảnh, tên châu lục hiện to trên bản đồ.
- Tool cân bằng: `node tools/bot_selfplay.mjs <map> [số ván]` và `node tools/bot_league.mjs <map> <số ván> hard,normal,normal,easy`.

## Bản đồ địa lý thật (Thế Giới, Tam Quốc & Châu Âu)
Ba map **Thế Giới**, **Tam Quốc** và **Châu Âu** là bàn cờ liền trên biển. Bờ biển, biên giới, sông lấy từ dữ liệu thật **Natural Earth 1:50m** (miền công cộng).
- Thế Giới (39 vùng): mỗi vùng là một nhóm nước thật; nước lớn chia theo tỉnh/bang thật (Nga thành Nga, Siberia, Yakutsk, Kamchatka; Canada thành 3 vùng; Hoa Kỳ thành Tây/Đông; Úc theo bang).
- Tam Quốc (39 vùng): thủ phủ đặt theo toạ độ thật của các quận thời Tam Quốc. Ranh giới vùng chạy theo ranh giới tỉnh và men theo Hoàng Hà, Trường Giang. Đất thật xung quanh (Tây Tạng, Mông Cổ, Triều Tiên…) vẫn vẽ tiếp, tô màu tối, mép ngoài lượn tự nhiên.
- Châu Âu (24 vùng, ván nhanh khoảng 15–20 lượt): mỗi vùng là một nước hoặc nhóm nước nhỏ; Nga chỉ lấy phần phía Tây. Đất quanh (Bắc Phi, Thổ Nhĩ Kỳ, Nga phía Đông) tô màu tối.
- Núi là các dải sống núi liền, uốn theo dãy núi thật (Himalaya, Andes, Tần Lĩnh, Thái Hành…), hạ thấp ở chỗ đóng quân.
- Hai vùng chung biên giới thật thì đánh được nhau. Hai vùng cách một đoạn biển ngắn nối bằng **tuyến vượt biển** (bến gỗ hai bờ, thuyền ở giữa). Đường nối xuyên qua đất liền mà không chung biên giới đã bỏ.

Dữ liệu dựng sẵn nằm trong `js/geo/<map>.js` (mỗi map một file, chỉ tải khi chọn map đó). Muốn dựng lại (ví dụ đổi cách chia vùng trong `tools/build_geo_maps.py`):
```
python -I tools/build_geo_maps.py <thư mục chứa countries-50m.json, ne_50m_admin_1_states_provinces.geojson, ne_50m_rivers_lake_centerlines.geojson> --preview <thư mục ảnh xem trước>
```
Cần Python với `numpy` và `Pillow`.

## Tài nguyên bên thứ ba (CC0)
- **KayKit Adventurers Character Pack 1.0** — Kay Lousberg (www.kaylousberg.com), CC0: lính Knight/Barbarian có xương + hoạt ảnh (`assets/kaykit/characters/`).
- **Natural Earth** (naturalearthdata.com, miền công cộng): bờ biển, biên giới, tỉnh, sông cho map Thế Giới và Tam Quốc (bản TopoJSON `world-atlas` của Mike Bostock, giấy phép ISC).
- **KayKit Medieval Hexagon Pack 1.0** — Kay Lousberg, CC0: nhà, lâu đài, tháp, tường thành, núi, cây, đồ vật (`assets/kaykit/medieval/`).
