# Шея в текстурах тела (assets/ppl/out/{who}_front.jpg): ИИ-портреты дают красную шею с пятнами (тень под подбородком),
# лицо мы уже «раздували» (face_delight.py), а шея осталась. Здесь — то же сглаживание цветности в области шеи
# (верхние 7–22 %, центральные треть), яркость/тени сохраняем; воротник (белый) и пиджак (тёмный) не трогаем — только «кожа».
# usage: python3 tools/neck_fix.py [who …]   (по умолчанию все; оригиналы — в assets/ppl/out/src/, повторный запуск идёт от них)
import sys, os, shutil, numpy as np
from PIL import Image
sys.path.insert(0, 'tools'); from face_delight import boxblur
WHO = sys.argv[1:] or ['opp', 'robb', 'law']
for w in WHO:
    src = f'assets/ppl/out/src/{w}_front.jpg'; dst = f'assets/ppl/out/{w}_front.jpg'
    if not os.path.exists(src): shutil.copy(dst, src)                      # первая правка — бэкап оригинала; дальше всегда идём от него
    im = Image.open(src).convert('RGB'); a = np.asarray(im).astype(np.float32); H, W, _ = a.shape
    y0, y1, x0, x1 = int(H * 0.06), int(H * 0.23), int(W * 0.30), int(W * 0.70)
    reg = a[y0:y1, x0:x1]; r, g, b = reg[..., 0], reg[..., 1], reg[..., 2]
    lum = reg @ np.array([0.3, 0.59, 0.11], dtype=np.float32)
    skin = ((r > g + 4) & (g >= b - 6) & (r - b > 16) & (lum > 55)).astype(np.float32)
    keep = ((lum > 55) & (r - b > 12)).astype(np.float32)                          # мягкие края — только по коже: на тёмный пиджак и белый воротник не переливаем (иначе серая дымка на плечах)
    skin = np.clip(boxblur(skin, 5, 2) * 1.3, 0, 1) * keep
    chroma = reg / (lum[..., None] + 24.0)
    ch_low = np.stack([boxblur(chroma[..., c], 18, 2) for c in range(3)], 2)
    flat = (chroma * 0.3 + ch_low * 0.7) * (lum[..., None] + 24.0)
    # тень под подбородком — запечённый свет, снимаем 65 %; цветность — к цвету щёк с лицевой текстуры (как шейдер красит шею: те же точки)
    low = boxblur(lum, 24, 2) + 1.0; m = float(low[skin > 0.5].mean()) if (skin > 0.5).any() else float(low.mean())
    face = np.asarray(Image.open(f'assets/ppl/out/{w}_face.png').convert('RGBA')).astype(np.float32)
    fc = np.mean([face[int(v * face.shape[0]), int(u * face.shape[1]), :3] for u, v in [(0.3, 0.36), (0.7, 0.36), (0.5, 0.3)]], 0)
    tchroma = fc / (float(fc @ np.array([0.3, 0.59, 0.11], dtype=np.float32)) + 24.0)
    flat = (chroma * 0.2 + tchroma * 0.8) * (lum[..., None] + 24.0) * (m / low)[..., None] ** 0.65
    out = reg * (1 - skin[..., None]) + flat * skin[..., None]
    a[y0:y1, x0:x1] = out
    Image.fromarray(np.clip(a, 0, 255).astype(np.uint8)).save(dst, quality=92)
    print(w, 'ok', im.size, 'skin frac', round(float((skin > 0.5).mean()), 2))
