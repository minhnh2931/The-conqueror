"""
Tạo 4 bộ 4-view chuẩn (TOP, SIDE, FRONT, BACK) theo đúng quy chuẩn repo danielwh2/sprite-stacking
cho 4 quân chủng từ bản thiết kế của người dùng:
  1. infantry  (Bộ Binh: mũ giáp bạc, mào đỏ, áo choàng đỏ, khiên sư tử vàng, KIẾM BẠC LỚN)
  2. cavalry   (Kỵ Binh: chiến mã nâu giáp bạc, kỵ sĩ mào đỏ, thương dài, khiên sư tử)
  3. elephant  (Tượng Binh: voi chiến xám, ngà trắng, thảm đỏ viền vàng, kiệu gỗ & lính cầm giáo)
  4. artillery (Pháo Binh: nòng pháo đồng lớn, bánh xe gỗ đai sắt, pháo thủ cầm đuốc)
Sau đó chạy trực tiếp views_to_slices.py (--slices 36 --order reading) để tạo dải cắt 36 lớp chuẩn!
"""
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
SLICER = ROOT / "views_to_slices.py"
VIEWS_DIR = ROOT / "views_4units"
OUT_DIR = ROOT.parent.parent / "assets" / "units" / "stacks36"
BACKUP_DIR = Path(r"D:\FloatingIsland-Assets\sprite-stacks\units36")

VIEWS_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)
BACKUP_DIR.mkdir(parents=True, exist_ok=True)

CELL = 48
GAP = 10


def make_sheet(draw_fn, name):
    w = CELL * 4 + GAP * 3 + 12
    h = CELL + 12
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    # Thứ tự chuẩn của views_to_slices.py (--order reading): TOP, SIDE (mặt hướng trái), FRONT, BACK
    for idx, view in enumerate(["top", "side", "front", "back"]):
        ox = 6 + idx * (CELL + GAP)
        oy = 6
        draw_fn(d, ox, oy, view)
    path = VIEWS_DIR / f"{name}_4views.png"
    img.save(path)
    return path


def draw_infantry(d, ox, oy, view):
    steel_hi = (224, 232, 245, 255)
    steel = (158, 170, 192, 255)
    steel_dk = (84, 96, 118, 255)
    red_hi = (228, 62, 58, 255)
    red = (186, 38, 42, 255)
    red_dk = (128, 22, 28, 255)
    gold = (248, 200, 62, 255)
    gold_dk = (182, 128, 24, 255)
    skin = (250, 206, 162, 255)
    dark = (28, 32, 44, 255)
    leather = (128, 76, 40, 255)

    if view == "top":
        # Mũ giáp tròn + mào đỏ cong ra sau + vai giáp
        d.ellipse([ox + 15, oy + 15, ox + 32, oy + 32], fill=steel, outline=steel_dk)
        d.ellipse([ox + 18, oy + 17, ox + 29, oy + 28], fill=steel_hi)
        d.rectangle([ox + 21, oy + 11, ox + 26, oy + 34], fill=red_hi)
        d.rectangle([ox + 16, oy + 29, ox + 31, oy + 36], fill=red)
        # Khiên sư tử vàng bên trái
        d.rectangle([ox + 7, oy + 16, ox + 14, oy + 31], fill=gold)
        d.rectangle([ox + 9, oy + 18, ox + 12, oy + 29], fill=red_dk)
        # KIẾM BẠC LỚN vươn rõ bên phải
        d.rectangle([ox + 33, oy + 6, ox + 39, oy + 28], fill=steel_hi, outline=steel_dk)
        d.rectangle([ox + 31, oy + 24, ox + 41, oy + 28], fill=gold)
    elif view == "front":
        # Đôi ủng da nâu
        d.rectangle([ox + 16, oy + 38, ox + 22, oy + 46], fill=leather)
        d.rectangle([ox + 25, oy + 38, ox + 31, oy + 46], fill=leather)
        # Váy giáp đỏ + thắt lưng vàng
        d.rectangle([ox + 15, oy + 31, ox + 32, oy + 39], fill=red)
        d.rectangle([ox + 15, oy + 29, ox + 32, oy + 32], fill=gold)
        # Áo giáp ngực thép + khăn choàng đỏ
        d.rectangle([ox + 15, oy + 20, ox + 32, oy + 30], fill=steel, outline=steel_dk)
        d.rectangle([ox + 14, oy + 18, ox + 33, oy + 22], fill=red_hi)
        # Mặt & mắt pixel
        d.rectangle([ox + 17, oy + 12, ox + 30, oy + 19], fill=skin)
        d.rectangle([ox + 19, oy + 14, ox + 21, oy + 17], fill=dark)
        d.rectangle([ox + 26, oy + 14, ox + 28, oy + 17], fill=dark)
        # Mũ giáp bạc + mào đỏ lớn
        d.rectangle([ox + 15, oy + 6, ox + 32, oy + 14], fill=steel_hi, outline=steel_dk)
        d.rectangle([ox + 21, oy + 1, ox + 26, oy + 8], fill=red_hi)
        # Khiên sư tử viền vàng bên trái
        d.polygon([(ox + 7, oy + 20), (ox + 15, oy + 20), (ox + 15, oy + 34), (ox + 11, oy + 39), (ox + 7, oy + 34)], fill=gold)
        d.rectangle([ox + 9, oy + 22, ox + 13, oy + 34], fill=red_dk)
        d.rectangle([ox + 10, oy + 25, ox + 12, oy + 31], fill=gold)
        # KIẾM BẠC LỚN bên phải (rộng 6px để không bao giờ bị mất khi cắt lát!)
        d.polygon([(ox + 34, oy + 10), (ox + 39, oy + 10), (ox + 39, oy + 28), (ox + 34, oy + 28)], fill=steel_hi)
        d.rectangle([ox + 37, oy + 10, ox + 39, oy + 28], fill=steel)
        d.rectangle([ox + 32, oy + 27, ox + 41, oy + 30], fill=gold)
        d.rectangle([ox + 35, oy + 30, ox + 38, oy + 35], fill=leather)
    elif view == "back":
        d.rectangle([ox + 16, oy + 38, ox + 22, oy + 46], fill=leather)
        d.rectangle([ox + 25, oy + 38, ox + 31, oy + 46], fill=leather)
        # Áo choàng đỏ phủ kín lưng
        d.polygon([(ox + 14, oy + 19), (ox + 33, oy + 19), (ox + 35, oy + 40), (ox + 12, oy + 40)], fill=red)
        d.rectangle([ox + 17, oy + 20, ox + 30, oy + 38], fill=red_dk)
        # Mũ giáp & mào đỏ
        d.rectangle([ox + 15, oy + 6, ox + 32, oy + 19], fill=steel, outline=steel_dk)
        d.rectangle([ox + 21, oy + 1, ox + 26, oy + 11], fill=red_hi)
        # Khiên (phải khi nhìn sau) & Kiếm (trái khi nhìn sau)
        d.rectangle([ox + 33, oy + 20, ox + 40, oy + 36], fill=gold_dk)
        d.rectangle([ox + 8, oy + 10, ox + 14, oy + 30], fill=steel_hi)
        d.rectangle([ox + 7, oy + 27, ox + 15, oy + 30], fill=gold)
    else:  # side (hướng trái)
        d.rectangle([ox + 19, oy + 38, ox + 28, oy + 46], fill=leather)
        d.rectangle([ox + 17, oy + 20, ox + 30, oy + 38], fill=steel)
        # Áo choàng tung bay phía sau (bên phải)
        d.polygon([(ox + 26, oy + 19), (ox + 36, oy + 39), (ox + 27, oy + 39)], fill=red)
        # Đầu & mũ giáp + mào đỏ dài phía sau
        d.rectangle([ox + 15, oy + 12, ox + 28, oy + 19], fill=skin)
        d.rectangle([ox + 14, oy + 6, ox + 30, oy + 14], fill=steel_hi, outline=steel_dk)
        d.polygon([(ox + 17, oy + 1), (ox + 31, oy + 2), (ox + 35, oy + 11), (ox + 28, oy + 11)], fill=red_hi)
        # Khiên & Kiếm dày rõ trên mặt hông để cắt khối ra lưỡi kiếm
        d.rectangle([ox + 10, oy + 10, ox + 18, oy + 30], fill=steel_hi)
        d.rectangle([ox + 12, oy + 27, ox + 22, oy + 30], fill=gold)


def draw_cavalry(d, ox, oy, view):
    horse = (156, 98, 56, 255)
    horse_dk = (108, 64, 34, 255)
    steel_hi = (224, 232, 245, 255)
    steel = (158, 170, 192, 255)
    red = (212, 48, 52, 255)
    gold = (248, 200, 62, 255)
    skin = (250, 206, 162, 255)

    if view == "top":
        # Thân ngựa dài theo trục trước-sau + đầu ngựa phía trước (y lớn)
        d.ellipse([ox + 16, oy + 8, ox + 31, oy + 40], fill=horse, outline=horse_dk)
        d.rectangle([ox + 18, oy + 16, ox + 29, oy + 30], fill=red)
        d.ellipse([ox + 18, oy + 17, ox + 29, oy + 28], fill=steel_hi)
        d.rectangle([ox + 22, oy + 12, ox + 25, oy + 27], fill=red)
        # Khiên trái & Thương dài phải
        d.rectangle([ox + 9, oy + 18, ox + 15, oy + 30], fill=gold)
        d.rectangle([ox + 32, oy + 4, ox + 36, oy + 42], fill=steel_hi)
    elif view == "front":
        # 2 chân ngựa trước + ngực giáp bạc + đầu ngựa
        d.rectangle([ox + 16, oy + 34, ox + 21, oy + 46], fill=horse_dk)
        d.rectangle([ox + 26, oy + 34, ox + 31, oy + 46], fill=horse_dk)
        d.rectangle([ox + 15, oy + 24, ox + 32, oy + 36], fill=horse)
        d.rectangle([ox + 18, oy + 26, ox + 29, oy + 33], fill=steel)
        d.rectangle([ox + 20, oy + 18, ox + 27, oy + 29], fill=horse)
        # Kỵ sĩ ngồi trên yên
        d.rectangle([ox + 17, oy + 13, ox + 30, oy + 23], fill=steel)
        d.rectangle([ox + 19, oy + 8, ox + 28, oy + 14], fill=skin)
        d.rectangle([ox + 17, oy + 4, ox + 30, oy + 10], fill=steel_hi)
        d.rectangle([ox + 22, oy + 1, ox + 25, oy + 6], fill=red)
        # Khiên trái + Thương dựng phải
        d.rectangle([ox + 10, oy + 17, ox + 16, oy + 30], fill=gold)
        d.rectangle([ox + 32, oy + 2, ox + 36, oy + 38], fill=steel_hi)
    elif view == "back":
        d.rectangle([ox + 16, oy + 34, ox + 21, oy + 46], fill=horse_dk)
        d.rectangle([ox + 26, oy + 34, ox + 31, oy + 46], fill=horse_dk)
        d.rectangle([ox + 15, oy + 24, ox + 32, oy + 36], fill=horse)
        d.rectangle([ox + 22, oy + 26, ox + 25, oy + 39], fill=horse_dk)  # Đuôi ngựa
        d.rectangle([ox + 17, oy + 12, ox + 30, oy + 24], fill=red)
        d.rectangle([ox + 17, oy + 4, ox + 30, oy + 13], fill=steel)
        d.rectangle([ox + 22, oy + 1, ox + 25, oy + 7], fill=red)
        d.rectangle([ox + 11, oy + 2, ox + 15, oy + 38], fill=steel_hi)
    else:  # side (hướng trái)
        # 4 chân ngựa + thân ngựa + cổ/đầu ngựa hướng trái + đuôi phải
        d.rectangle([ox + 12, oy + 35, ox + 17, oy + 46], fill=horse_dk)
        d.rectangle([ox + 30, oy + 35, ox + 35, oy + 46], fill=horse_dk)
        d.rectangle([ox + 12, oy + 24, ox + 36, oy + 36], fill=horse)
        d.rectangle([ox + 18, oy + 23, ox + 30, oy + 31], fill=red)
        d.polygon([(ox + 6, oy + 18), (ox + 15, oy + 16), (ox + 18, oy + 29), (ox + 10, oy + 29)], fill=horse)
        d.rectangle([ox + 6, oy + 18, ox + 12, oy + 23], fill=steel_hi)  # Giáp đầu ngựa
        d.rectangle([ox + 36, oy + 25, ox + 40, oy + 37], fill=horse_dk)  # Đuôi
        # Kỵ sĩ
        d.rectangle([ox + 19, oy + 12, ox + 29, oy + 24], fill=steel)
        d.rectangle([ox + 18, oy + 4, ox + 29, oy + 13], fill=steel_hi)
        d.rectangle([ox + 22, oy + 1, ox + 32, oy + 6], fill=red)
        # Thương chĩa về trước (trái)
        d.rectangle([ox + 4, oy + 18, ox + 36, oy + 22], fill=steel_hi)


def draw_elephant(d, ox, oy, view):
    ele = (138, 138, 144, 255)
    ele_dk = (96, 96, 104, 255)
    red = (198, 44, 46, 255)
    gold = (248, 198, 62, 255)
    wood = (142, 92, 48, 255)
    wood_dk = (98, 60, 28, 255)
    ivory = (252, 244, 214, 255)
    steel = (212, 222, 238, 255)

    if view == "top":
        d.ellipse([ox + 11, oy + 7, ox + 36, oy + 41], fill=ele, outline=ele_dk)
        d.rectangle([ox + 14, oy + 15, ox + 33, oy + 33], fill=red, outline=gold)
        d.rectangle([ox + 17, oy + 17, ox + 30, oy + 29], fill=wood, outline=wood_dk)
        d.ellipse([ox + 20, oy + 19, ox + 27, oy + 26], fill=steel)
    elif view == "front":
        # 2 chân trụ + vòng đồng
        d.rectangle([ox + 13, oy + 33, ox + 20, oy + 46], fill=ele_dk)
        d.rectangle([ox + 27, oy + 33, ox + 34, oy + 46], fill=ele_dk)
        d.rectangle([ox + 13, oy + 40, ox + 20, oy + 44], fill=gold)
        d.rectangle([ox + 27, oy + 40, ox + 34, oy + 44], fill=gold)
        # Thân & tai voi rộng
        d.ellipse([ox + 8, oy + 19, ox + 39, oy + 37], fill=ele, outline=ele_dk)
        # Thảm trán đỏ viền vàng
        d.rectangle([ox + 18, oy + 19, ox + 29, oy + 28], fill=red, outline=gold)
        # Vòi & 2 ngà trắng
        d.rectangle([ox + 21, oy + 28, ox + 26, oy + 43], fill=ele_dk)
        d.polygon([(ox + 16, oy + 29), (ox + 20, oy + 29), (ox + 17, oy + 39)], fill=ivory)
        d.polygon([(ox + 27, oy + 29), (ox + 31, oy + 29), (ox + 30, oy + 39)], fill=ivory)
        # Kiệu gỗ + chiến binh cầm giáo trên lưng
        d.rectangle([ox + 16, oy + 10, ox + 31, oy + 20], fill=wood, outline=wood_dk)
        d.rectangle([ox + 20, oy + 3, ox + 27, oy + 11], fill=steel)
        d.rectangle([ox + 22, oy + 1, ox + 25, oy + 4], fill=red)
    elif view == "back":
        d.rectangle([ox + 13, oy + 33, ox + 20, oy + 46], fill=ele_dk)
        d.rectangle([ox + 27, oy + 33, ox + 34, oy + 46], fill=ele_dk)
        d.ellipse([ox + 10, oy + 19, ox + 37, oy + 37], fill=ele, outline=ele_dk)
        d.rectangle([ox + 15, oy + 19, ox + 32, oy + 27], fill=red, outline=gold)
        d.rectangle([ox + 16, oy + 10, ox + 31, oy + 20], fill=wood, outline=wood_dk)
        d.rectangle([ox + 20, oy + 3, ox + 27, oy + 11], fill=steel)
    else:  # side (voi hướng trái)
        d.rectangle([ox + 12, oy + 33, ox + 19, oy + 46], fill=ele_dk)
        d.rectangle([ox + 29, oy + 33, ox + 36, oy + 46], fill=ele_dk)
        d.ellipse([ox + 10, oy + 19, ox + 38, oy + 36], fill=ele, outline=ele_dk)
        # Vòi & ngà phía trái
        d.rectangle([ox + 6, oy + 25, ox + 11, oy + 41], fill=ele_dk)
        d.polygon([(ox + 8, oy + 28), (ox + 14, oy + 31), (ox + 7, oy + 35)], fill=ivory)
        # Thảm đỏ viền vàng phủ hông
        d.rectangle([ox + 17, oy + 20, ox + 32, oy + 32], fill=red, outline=gold)
        # Kiệu gỗ & lính
        d.rectangle([ox + 18, oy + 10, ox + 31, oy + 20], fill=wood, outline=wood_dk)
        d.rectangle([ox + 21, oy + 3, ox + 28, oy + 11], fill=steel)
        d.rectangle([ox + 23, oy + 1, ox + 26, oy + 4], fill=red)


def draw_artillery(d, ox, oy, view):
    bronze_hi = (232, 182, 86, 255)
    bronze = (182, 132, 52, 255)
    bronze_dk = (118, 80, 28, 255)
    wood = (128, 78, 40, 255)
    wood_dk = (84, 48, 22, 255)
    iron = (82, 92, 108, 255)
    dark = (24, 24, 30, 255)

    if view == "top":
        # 2 bánh xe hai bên + giá gỗ + nòng pháo đồng vươn ra trước (y lớn)
        d.rectangle([ox + 8, oy + 16, ox + 13, oy + 34], fill=iron)
        d.rectangle([ox + 34, oy + 16, ox + 39, oy + 34], fill=iron)
        d.rectangle([ox + 14, oy + 12, ox + 33, oy + 34], fill=wood)
        d.rectangle([ox + 18, oy + 6, ox + 29, oy + 40], fill=bronze, outline=bronze_dk)
        d.rectangle([ox + 21, oy + 8, ox + 26, oy + 38], fill=bronze_hi)
    elif view == "front":
        # 2 bánh xe + giá pháo + miệng nòng pháo tròn lớn ở giữa
        d.rectangle([ox + 8, oy + 22, ox + 13, oy + 45], fill=iron)
        d.rectangle([ox + 34, oy + 22, ox + 39, oy + 45], fill=iron)
        d.rectangle([ox + 13, oy + 30, ox + 34, oy + 42], fill=wood, outline=wood_dk)
        d.ellipse([ox + 15, oy + 13, ox + 32, oy + 31], fill=bronze_hi, outline=bronze_dk)
        d.ellipse([ox + 19, oy + 17, ox + 28, oy + 27], fill=dark)
    elif view == "back":
        d.rectangle([ox + 8, oy + 22, ox + 13, oy + 45], fill=iron)
        d.rectangle([ox + 34, oy + 22, ox + 39, oy + 45], fill=iron)
        d.rectangle([ox + 13, oy + 28, ox + 34, oy + 44], fill=wood, outline=wood_dk)
        d.ellipse([ox + 16, oy + 15, ox + 31, oy + 31], fill=bronze, outline=bronze_dk)
    else:  # side (nòng pháo chĩa sang trái)
        # Nòng pháo đồng nghiêng nhẹ hướng trái
        d.polygon([(ox + 6, oy + 16), (ox + 38, oy + 22), (ox + 38, oy + 33), (ox + 6, oy + 27)], fill=bronze)
        d.polygon([(ox + 6, oy + 16), (ox + 38, oy + 22), (ox + 38, oy + 26), (ox + 6, oy + 20)], fill=bronze_hi)
        # Giá gỗ & bánh xe tròn lớn
        d.polygon([(ox + 14, oy + 28), (ox + 40, oy + 32), (ox + 40, oy + 44), (ox + 16, oy + 40)], fill=wood)
        d.ellipse([ox + 14, oy + 23, ox + 34, oy + 45], fill=wood_dk, outline=iron, width=3)
        d.ellipse([ox + 21, oy + 31, ox + 27, oy + 37], fill=iron)


SPECS = [
    ("infantry", draw_infantry, []),
    ("cavalry", draw_cavalry, []),
    ("elephant", draw_elephant, ["--round"]),
    ("artillery", draw_artillery, []),
]

for name, fn, extra in SPECS:
    views_path = make_sheet(fn, name)
    out_path = OUT_DIR / f"{name}_slices36.png"
    cmd = [
        sys.executable,
        str(SLICER),
        str(views_path),
        str(out_path),
        "--order", "reading",
        "--slices", "36",
        "--colours", "0",
        *extra,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"FAIL {name}: {res.stderr}")
        sys.exit(1)
    (BACKUP_DIR / f"{name}_slices36.png").write_bytes(out_path.read_bytes())
    print(f"OK {name} (36 slices) -> {out_path.name}")
