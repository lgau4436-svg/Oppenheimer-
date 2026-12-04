# лист кадров: python3 tools/sheet3.py out.jpg w h file1 file2 ...   (подпись — имя файла)
import sys; from PIL import Image, ImageDraw, ImageFont
out, w, h = sys.argv[1], int(sys.argv[2]), int(sys.argv[3]); files = sys.argv[4:]
cols = min(3, len(files)); rows = (len(files) + cols - 1) // cols
font = ImageFont.truetype('/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf', 18)
S = Image.new('RGB', (cols * w, rows * (h + 24)), (0, 0, 0)); d = ImageDraw.Draw(S)
for i, f in enumerate(files):
    x, y = (i % cols) * w, (i // cols) * (h + 24)
    S.paste(Image.open(f).resize((w, h)), (x, y + 24)); d.text((x + 6, y + 2), f.split('/')[-1], fill=(255, 220, 120), font=font)
S.save(out, quality=86); print(out, S.size)
