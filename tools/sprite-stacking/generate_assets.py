"""
Tạo 5 bộ 4-view pixel art chi tiết cao (40x40, 32 lát, có bóng đổ & viền sắc nét)
theo chuẩn tier Detailed của repo danielwh2/sprite-stacking.
"""
import subprocess
import sys
from pathlib import Path
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent
SLICER = ROOT / "views_to_slices.py"
VIEWS_DIR = ROOT / "views"
OUT_DIR = ROOT.parent.parent / "assets" / "stacks"
BACKUP_DIR = Path(r"D:\FloatingIsland-Assets\sprite-stacks")

VIEWS_DIR.mkdir(parents=True, exist_ok=True)
OUT_DIR.mkdir(parents=True, exist_ok=True)
BACKUP_DIR.mkdir(parents=True, exist_ok=True)

CELL = 40
GAP = 8


def make_sheet(draw_fn, name):
    w = CELL * 4 + GAP * 3 + 8
    h = CELL + 8
    img = Image.new("RGBA", (w, h), (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    for idx, view in enumerate(["top", "side", "front", "back"]):
        ox = 4 + idx * (CELL + GAP)
        oy = 4
        draw_fn(d, ox, oy, view)
    path = VIEWS_DIR / f"{name}_views.png"
    img.save(path)
    return path


def draw_soldier(d, ox, oy, view):
    steel_hi = (232, 238, 248, 255)
    steel = (176, 188, 206, 255)
    steel_dk = (92, 104, 126, 255)
    tunic = (52, 118, 232, 255)
    tunic_dk = (30, 68, 162, 255)
    cape = (205, 48, 52, 255)
    cape_dk = (142, 26, 34, 255)
    gold = (250, 204, 21, 255)
    gold_dk = (186, 130, 12, 255)
    skin = (252, 214, 168, 255)
    visor = (32, 38, 52, 255)
    leather = (116, 70, 38, 255)

    if view == "top":
        # Mũ giáp tròn + mào vàng + vai giáp + khiên trái + kiếm phải
        d.ellipse([ox + 12, oy + 12, ox + 27, oy + 27], fill=steel, outline=steel_dk)
        d.ellipse([ox + 14, oy + 14, ox + 25, oy + 25], fill=steel_hi)
        d.rectangle([ox + 18, oy + 9, ox + 21, oy + 28], fill=gold)
        d.rectangle([ox + 18, oy + 24, ox + 21, oy + 30], fill=cape)
        # Khiên trái
        d.rectangle([ox + 6, oy + 14, ox + 11, oy + 26], fill=tunic_dk)
        d.rectangle([ox + 7, oy + 17, ox + 10, oy + 23], fill=gold)
        # Kiếm phải
        d.rectangle([ox + 28, oy + 8, ox + 32, oy + 25], fill=steel_hi)
        d.rectangle([ox + 27, oy + 21, ox + 33, oy + 24], fill=gold_dk)
    elif view == "front":
        # Ủng & chân
        d.rectangle([ox + 13, oy + 31, ox + 18, oy + 39], fill=leather)
        d.rectangle([ox + 21, oy + 31, ox + 26, oy + 39], fill=leather)
        d.rectangle([ox + 14, oy + 26, ox + 18, oy + 32], fill=tunic_dk)
        d.rectangle([ox + 21, oy + 26, ox + 25, oy + 32], fill=tunic_dk)
        # Giáp thân + thắt lưng vàng
        d.rectangle([ox + 12, oy + 15, ox + 27, oy + 27], fill=tunic, outline=tunic_dk)
        d.rectangle([ox + 14, oy + 16, ox + 25, oy + 23], fill=steel)
        d.rectangle([ox + 12, oy + 24, ox + 27, oy + 26], fill=gold)
        # Vai giáp
        d.rectangle([ox + 10, oy + 14, ox + 14, oy + 20], fill=steel_hi)
        d.rectangle([ox + 25, oy + 14, ox + 29, oy + 20], fill=steel_hi)
        # Đầu & mũ hiệp sĩ + mào vàng
        d.rectangle([ox + 14, oy + 7, ox + 25, oy + 15], fill=skin)
        d.rectangle([ox + 13, oy + 4, ox + 26, oy + 11], fill=steel_hi, outline=steel_dk)
        d.rectangle([ox + 15, oy + 10, ox + 24, oy + 12], fill=visor)
        d.rectangle([ox + 18, oy + 1, ox + 21, oy + 6], fill=gold)
        # Khiên trái có chữ thập vàng
        d.polygon([(ox + 6, oy + 15), (ox + 12, oy + 15), (ox + 12, oy + 26), (ox + 9, oy + 30), (ox + 6, oy + 26)], fill=tunic_dk)
        d.rectangle([ox + 8, oy + 17, ox + 10, oy + 26], fill=gold)
        d.rectangle([ox + 7, oy + 20, ox + 11, oy + 22], fill=gold)
        # Kiếm phải vung lên
        d.rectangle([ox + 29, oy + 6, ox + 32, oy + 22], fill=steel_hi, outline=steel_dk)
        d.rectangle([ox + 27, oy + 21, ox + 34, oy + 23], fill=gold_dk)
        d.rectangle([ox + 29, oy + 23, ox + 31, oy + 27], fill=leather)
    elif view == "back":
        d.rectangle([ox + 13, oy + 31, ox + 18, oy + 39], fill=leather)
        d.rectangle([ox + 21, oy + 31, ox + 26, oy + 39], fill=leather)
        # Áo choàng đỏ phủ lưng
        d.polygon([(ox + 12, oy + 15), (ox + 27, oy + 15), (ox + 29, oy + 33), (ox + 10, oy + 33)], fill=cape)
        d.rectangle([ox + 14, oy + 16, ox + 25, oy + 31], fill=cape_dk)
        # Mũ giáp & mào
        d.rectangle([ox + 13, oy + 4, ox + 26, oy + 15], fill=steel, outline=steel_dk)
        d.rectangle([ox + 18, oy + 1, ox + 21, oy + 9], fill=gold)
        # Khiên & kiếm nhìn từ sau
        d.rectangle([ox + 27, oy + 15, ox + 33, oy + 28], fill=tunic_dk)
        d.rectangle([ox + 7, oy + 6, ox + 10, oy + 25], fill=steel)
    else:  # side (mặt hướng trái)
        d.rectangle([ox + 16, oy + 31, ox + 23, oy + 39], fill=leather)
        d.rectangle([ox + 15, oy + 15, ox + 25, oy + 31], fill=tunic)
        d.polygon([(ox + 22, oy + 15), (ox + 28, oy + 32), (ox + 23, oy + 32)], fill=cape)
        d.rectangle([ox + 14, oy + 4, ox + 25, oy + 15], fill=steel_hi, outline=steel_dk)
        d.rectangle([ox + 14, oy + 10, ox + 19, oy + 12], fill=visor)
        d.rectangle([ox + 12, oy + 1, ox + 25, oy + 5], fill=gold)
        d.rectangle([ox + 16, oy + 6, ox + 20, oy + 26], fill=steel)


def draw_barracks(d, ox, oy, view):
    stone_hi = (220, 224, 232, 255)
    stone = (178, 184, 196, 255)
    stone_dk = (118, 126, 142, 255)
    roof_hi = (239, 92, 78, 255)
    roof = (198, 52, 46, 255)
    roof_dk = (142, 32, 30, 255)
    wood = (112, 68, 36, 255)
    gold = (250, 204, 21, 255)
    glow = (254, 240, 138, 255)

    if view == "top":
        d.rectangle([ox + 4, oy + 8, ox + 35, oy + 32], fill=roof, outline=roof_dk)
        d.rectangle([ox + 6, oy + 16, ox + 33, oy + 24], fill=roof_hi)
        # Tháp canh góc phải
        d.rectangle([ox + 24, oy + 6, ox + 36, oy + 18], fill=stone_hi, outline=stone_dk)
        d.rectangle([ox + 27, oy + 9, ox + 33, oy + 15], fill=stone)
        d.rectangle([ox + 29, oy + 11, ox + 31, oy + 13], fill=gold)
    elif view == "front":
        d.rectangle([ox + 4, oy + 19, ox + 35, oy + 39], fill=stone_hi, outline=stone_dk)
        d.polygon([(ox + 2, oy + 19), (ox + 18, oy + 8), (ox + 37, oy + 19)], fill=roof)
        d.polygon([(ox + 6, oy + 19), (ox + 18, oy + 10), (ox + 31, oy + 19)], fill=roof_hi)
        # Cửa vòm gỗ & cửa sổ sáng
        d.rectangle([ox + 13, oy + 26, ox + 22, oy + 39], fill=wood)
        d.rectangle([ox + 7, oy + 24, ox + 10, oy + 29], fill=glow)
        # Tháp canh góc phải + cờ vàng
        d.rectangle([ox + 25, oy + 6, ox + 36, oy + 39], fill=stone, outline=stone_dk)
        d.rectangle([ox + 25, oy + 4, ox + 28, oy + 8], fill=stone_hi)
        d.rectangle([ox + 33, oy + 4, ox + 36, oy + 8], fill=stone_hi)
        d.rectangle([ox + 29, oy + 1, ox + 31, oy + 6], fill=gold)
    elif view == "back":
        d.rectangle([ox + 4, oy + 19, ox + 35, oy + 39], fill=stone, outline=stone_dk)
        d.polygon([(ox + 2, oy + 19), (ox + 21, oy + 8), (ox + 37, oy + 19)], fill=roof_dk)
        d.rectangle([ox + 4, oy + 6, ox + 15, oy + 39], fill=stone_hi, outline=stone_dk)
        d.rectangle([ox + 8, oy + 1, ox + 10, oy + 6], fill=gold)
    else:  # side
        d.rectangle([ox + 8, oy + 19, ox + 32, oy + 39], fill=stone, outline=stone_dk)
        d.rectangle([ox + 6, oy + 10, ox + 34, oy + 19], fill=roof)
        d.rectangle([ox + 6, oy + 6, ox + 18, oy + 39], fill=stone_hi, outline=stone_dk)
        d.rectangle([ox + 10, oy + 1, ox + 12, oy + 6], fill=gold)


def draw_tree(d, ox, oy, view):
    bark = (128, 78, 38, 255)
    bark_dk = (86, 48, 22, 255)
    l1 = (34, 148, 66, 255)
    l2 = (56, 192, 86, 255)
    l3 = (116, 232, 114, 255)

    if view == "top":
        d.ellipse([ox + 5, oy + 5, ox + 34, oy + 34], fill=l1)
        d.ellipse([ox + 9, oy + 8, ox + 30, oy + 30], fill=l2)
        d.ellipse([ox + 14, oy + 13, ox + 25, oy + 24], fill=l3)
    else:
        d.rectangle([ox + 17, oy + 26, ox + 22, oy + 39], fill=bark)
        d.rectangle([ox + 20, oy + 26, ox + 22, oy + 39], fill=bark_dk)
        d.polygon([(ox + 4, oy + 29), (ox + 19, oy + 15), (ox + 35, oy + 29)], fill=l1)
        d.polygon([(ox + 7, oy + 22), (ox + 19, oy + 10), (ox + 32, oy + 22)], fill=l2)
        d.polygon([(ox + 11, oy + 15), (ox + 19, oy + 4), (ox + 28, oy + 15)], fill=l3)


def draw_mountain(d, ox, oy, view):
    r_dk = (92, 104, 124, 255)
    r_md = (134, 148, 168, 255)
    r_hi = (176, 188, 206, 255)
    snow = (248, 251, 255, 255)

    if view == "top":
        d.polygon([(ox + 4, oy + 20), (ox + 13, oy + 5), (ox + 28, oy + 7), (ox + 36, oy + 22), (ox + 25, oy + 35), (ox + 10, oy + 33)], fill=r_dk)
        d.ellipse([ox + 11, oy + 11, ox + 28, oy + 28], fill=r_md)
        d.ellipse([ox + 15, oy + 15, ox + 24, oy + 24], fill=snow)
    else:
        d.polygon([(ox + 2, oy + 39), (ox + 19, oy + 5), (ox + 37, oy + 39)], fill=r_dk)
        d.polygon([(ox + 8, oy + 39), (ox + 19, oy + 5), (ox + 30, oy + 39)], fill=r_md)
        d.polygon([(ox + 13, oy + 39), (ox + 19, oy + 5), (ox + 24, oy + 39)], fill=r_hi)
        d.polygon([(ox + 13, oy + 17), (ox + 19, oy + 5), (ox + 26, oy + 17)], fill=snow)


def draw_river_bridge(d, ox, oy, view):
    water = (56, 189, 248, 255)
    foam = (224, 242, 254, 255)
    wood = (146, 86, 40, 255)
    rail = (212, 148, 72, 255)
    stone = (164, 174, 188, 255)

    if view == "top":
        d.rectangle([ox + 2, oy + 11, ox + 37, oy + 28], fill=water)
        d.rectangle([ox + 2, oy + 17, ox + 37, oy + 21], fill=foam)
        d.rectangle([ox + 12, oy + 7, ox + 27, oy + 32], fill=wood)
        d.rectangle([ox + 12, oy + 7, ox + 15, oy + 32], fill=rail)
        d.rectangle([ox + 24, oy + 7, ox + 27, oy + 32], fill=rail)
    else:
        d.rectangle([ox + 2, oy + 33, ox + 37, oy + 39], fill=water)
        d.polygon([(ox + 6, oy + 33), (ox + 13, oy + 23), (ox + 26, oy + 23), (ox + 33, oy + 33)], fill=stone)
        d.rectangle([ox + 12, oy + 18, ox + 27, oy + 23], fill=rail)


SPECS = [
    ("tree", draw_tree, ["--round"]),
    ("mountain", draw_mountain, ["--round"]),
    ("barracks", draw_barracks, []),
    ("river_bridge", draw_river_bridge, []),
    ("soldier", draw_soldier, []),
]

for name, fn, extra in SPECS:
    views_path = make_sheet(fn, name)
    out_path = OUT_DIR / f"{name}_slices.png"
    cmd = [
        sys.executable,
        str(SLICER),
        str(views_path),
        str(out_path),
        "--order", "reading",
        "--slices", "32",
        "--colours", "0",
        *extra,
    ]
    res = subprocess.run(cmd, capture_output=True, text=True)
    if res.returncode != 0:
        print(f"FAIL {name}: {res.stderr}")
        sys.exit(1)
    (BACKUP_DIR / f"{name}_slices.png").write_bytes(out_path.read_bytes())
    print(f"OK {name} (32 slices) -> {out_path.name}")
