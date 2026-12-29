#!/usr/bin/env python3
"""用 Pillow 產生文章封面，例如 make-article-cover.py weekly-01 先選題 再動手 '本週整理 第 1 期' 3"""

import argparse
import re
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont, ImageOps

SIZE = (1600, 900)
SCALE = 2
MARGIN = 120
ORANGE = "#ff5a2b"
CREAM = "#f4efe6"
OUTPUT = Path(__file__).resolve().parents[1] / "assets" / "covers"


def font_faces():
    """從系統的單一字型與字型集取得可用字重。"""
    for root in (Path("/System/Library/Fonts"), Path("/Library/Fonts"), Path.home() / "Library/Fonts"):
        for path in sorted(root.rglob("*")):
            if path.suffix.lower() not in (".ttf", ".otf", ".ttc", ".otc"):
                continue
            if not re.search("notoserif(tc|cjk)|sourcehanserif|思源宋|songti|pingfang|heiti",
                             path.stem.replace(" ", "").replace("-", ""), re.I):
                continue
            for index in range(64):
                try:
                    font = ImageFont.truetype(str(path), 64, index=index)
                except OSError:
                    break
                yield font


def missing_glyphs(font, text):
    # 未收錄字元可能呈現空白或 .notdef 方框，兩種情況都要攔下。
    missing = font.getmask("\U0010ffff")
    for char in sorted(set(text)):
        if char == " " and font.getlength(char) > 0:
            continue
        mask = font.getmask(char)
        if not mask.getbbox() or (mask.size == missing.size and bytes(mask) == bytes(missing)):
            yield char


def choose_font(faces, families, text):
    weights = ("Black", "Heavy", "ExtraBold", "Bold", "Semibold", "Medium")
    for family in families:
        for weight in weights:
            for font in faces:
                if font.getname() == (family, weight) and not any(missing_glyphs(font, text)):
                    return font
    raise ValueError(f"找不到可完整顯示「{text}」的粗體字型")


def background(active):
    # 用橢圓漸層讓亮部落在兩行標題之間。
    ramp = Image.radial_gradient("L").resize((1200, 700), Image.Resampling.BICUBIC)
    ramp = ramp.crop((200, 105, 1000, 555))
    image = ImageOps.colorize(ramp, "#123343", "#081b29", mid="#0b2233", midpoint=172)
    image = image.resize(tuple(n * SCALE for n in SIZE), Image.Resampling.BICUBIC)
    draw = ImageDraw.Draw(image)

    def ellipse(x, y, rx, ry, **kwargs):
        draw.ellipse(tuple(v * SCALE for v in (x-rx, y-ry, x+rx, y+ry)), **kwargs)

    for inset, color in ((0, "#334e5b"), (22, "#213b49")):
        ellipse(800, 900, 760-inset, 870-inset, outline=color, width=2*SCALE)
    draw.line((560*SCALE, 168*SCALE, 1040*SCALE, 168*SCALE), fill="#709a9a", width=3*SCALE)
    for index, x in enumerate((560, 720, 880, 1040), 1):
        selected = index == active
        ellipse(x, 168, 54, 54, fill="#183b4a", outline=ORANGE if selected else "#709a9a",
                width=2*SCALE)
        radius = 24 if selected else 14
        ellipse(x, 168, radius, radius, fill=ORANGE if selected else "#537f84")
    return image


def draw_line(image, text, face, size, y, color, stroke, margin=MARGIN):
    # 依實際墨跡置中，包含英文字母、標點及描邊。
    limit = (SIZE[0] - 2*margin) * SCALE
    while size > 0:
        font = face.font_variant(size=size*SCALE)
        left, top, right, bottom = font.getbbox(text, stroke_width=stroke)
        if right-left <= limit:
            break
        size -= 1
    else:
        raise ValueError("封面文字太長")
    missing = "".join(missing_glyphs(font, text))
    if missing:
        raise ValueError(f"{font.getname()} 缺字「{missing}」")
    mask = Image.new("L", (right-left, bottom-top))
    draw = ImageDraw.Draw(mask)
    for run in re.finditer(r"[A-Za-z0-9]+|[^A-Za-z0-9]+", text):
        x = round(font.getlength(text[:run.start()])) - left
        offset = -top
        if run[0].isascii() and run[0].isalnum():
            # 拉丁字母和數字的視覺中心與漢字對齊。
            _, a, _, b = font.getbbox(run[0])
            offset = (mask.height - a - b) // 2
        draw.text((x, offset), run[0], font=font, fill=255, stroke_width=stroke)
    mask = mask.crop(mask.getbbox())
    x = (image.width-mask.width)//2
    image.paste(color, (x, y*SCALE-mask.height//2), mask)
    print(f"{text}　{' '.join(font.getname())} {size}px，左右留白至少 {x//SCALE}px，字形完整")


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("slug")
    parser.add_argument("orange", help="第一行橘字")
    parser.add_argument("white", help="第二行米白字")
    parser.add_argument("subtitle", help="下方小字")
    parser.add_argument("dot", type=int, choices=range(1, 5), help="由左到右點亮第幾顆圓點")
    args = parser.parse_args()
    if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", args.slug):
        parser.error("slug 格式不符")
    if not all(line.strip() for line in (args.orange, args.white, args.subtitle)):
        parser.error("三行文字皆不可空白")

    faces = list(font_faces())
    serif = choose_font(faces, ("Noto Serif TC", "Noto Serif CJK TC", "Source Han Serif TC",
                                "Source Han Serif TW", "Source Han Serif", "Songti TC"),
                        args.orange + args.white)
    sans = choose_font(faces, ("PingFang TC", "Heiti TC"), args.subtitle)
    image = background(args.dot)
    stroke = 4 if serif.getname()[0] == "Songti TC" else 0
    # 第一行多留一點空間，避開兩側圓弧。
    draw_line(image, args.orange, serif, 150, 386, ORANGE, stroke, margin=250)
    draw_line(image, args.white, serif, 150, 586, CREAM, stroke)
    draw_line(image, args.subtitle, sans, 50, 759, "#f8f6ef", 2)
    image = image.resize(SIZE, Image.Resampling.LANCZOS)
    for suffix, settings in (("jpg", dict(quality=94, subsampling=0, optimize=True)),
                             ("webp", dict(quality=94, method=6))):
        path = OUTPUT / f"{args.slug}.{suffix}"
        image.save(path, **settings)
        with Image.open(path) as saved:
            saved.load()
            if saved.size != SIZE:
                raise ValueError(f"{path} 尺寸錯誤 {saved.size}")
            print(f"{path.name} {saved.width}×{saved.height}")


if __name__ == "__main__":
    main()
