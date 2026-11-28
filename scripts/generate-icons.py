"""Genera íconos PWA provisionales (iniciales "NA"). Uso: python3 scripts/generate-icons.py
Reemplazar por el logotipo definitivo de NesAura Tech cuando esté aprobado."""
from pathlib import Path
from PIL import Image, ImageDraw, ImageFont

BLUE = (21, 101, 192)
DARK = (13, 59, 102)
ROOT = Path(__file__).resolve().parent.parent
FONT = "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf"

def make(size: int, maskable: bool) -> Image.Image:
    img = Image.new("RGBA", (size, size), BLUE if maskable else (0, 0, 0, 0))
    d = ImageDraw.Draw(img)
    if not maskable:
        r = int(size * 0.22)
        d.rounded_rectangle([0, 0, size - 1, size - 1], radius=r, fill=BLUE)
    # zona segura maskable = 80% central
    text_size = int(size * (0.30 if maskable else 0.40))
    font = ImageFont.truetype(FONT, text_size)
    d.text((size / 2, size / 2), "NA", font=font, fill="white", anchor="mm")
    bar_w, bar_h = int(size * 0.28), max(2, int(size * 0.035))
    y = size / 2 + text_size * 0.62
    d.rounded_rectangle([size / 2 - bar_w / 2, y, size / 2 + bar_w / 2, y + bar_h], radius=bar_h, fill=(227, 240, 252))
    return img

out = ROOT / "public" / "icons"
out.mkdir(parents=True, exist_ok=True)
make(192, False).save(out / "icon-192.png")
make(512, False).save(out / "icon-512.png")
make(512, True).save(out / "maskable-512.png")
app = ROOT / "src" / "app"
make(180, True).convert("RGB").save(app / "apple-icon.png")
make(256, False).save(app / "favicon.ico", sizes=[(16, 16), (32, 32), (48, 48), (64, 64)])
print("Íconos generados")
