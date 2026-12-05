# «Разосвещение» портретов (assets/ppl/out/{who}_face.png): убираем ~55 % вшитой в фото освещённости (она на 3D-голове
# читается как «синяки/грязь» при другом свете) и поднимаем локальный контраст в глазах (зрачки/радужки темнее, белки
# светлее — глаза «открыты»). Оригиналы — в assets/ppl/out/src/. Глаза на текстуре всегда в u=0.37/0.63, v=0.446 (warp
# нормирует IPD на меш) → px (237,525)/(403,525), радиусы ~46×26. python3 tools/face_delight.py [who…]
import sys, os, shutil, numpy as np
from PIL import Image, ImageFilter
OUT = 'assets/ppl/out'; SRC = os.path.join(OUT, 'src')

def boxblur(a, r, passes=3):
    """размытие в float32 (PIL не умеет 'F'): 3 прохода box-фильтра ≈ гауссиан радиуса r"""
    a = a.astype(np.float64); r = max(1, int(round(r / 1.7))); n0 = a.shape
    for _ in range(passes):
        for axis in (0, 1):
            pad = np.pad(a, [(r, r) if k == axis else (0, 0) for k in range(2)], mode='edge')
            P = np.concatenate([np.zeros((1, pad.shape[1])) if axis == 0 else np.zeros((pad.shape[0], 1)), np.cumsum(pad, axis=axis)], axis=axis)
            hi = [slice(None), slice(None)]; lo = [slice(None), slice(None)]; n = a.shape[axis]
            hi[axis] = slice(2 * r + 1, 2 * r + 1 + n); lo[axis] = slice(0, n)
            a = (P[tuple(hi)] - P[tuple(lo)]) / (2 * r + 1)
    assert a.shape == n0
    return a.astype(np.float32)

KEEP = 0.55          # доля низкочастотного затенения, которую оставляем (robb — мягкий студийный свет, ему хватает)
STRONG = {'opp': (16, 0.35), 'law': (24, 0.3)}   # рябая/пятнистая кожа (Оппенгеймер, адвокат): делим на размытие r=16 px, оставляем 35–40 % — пятна «синяков» уходят, края (глаза/губы/нос) остаются
EYE_K = 1.35         # контраст в области глаз (1.75 давало «выпученный взгляд» — белки пересвечены)
EYES = [(237, 525), (403, 525)]; RX, RY = 50, 28
def main():
    who = sys.argv[1:] or ['opp', 'robb', 'law']
    os.makedirs(SRC, exist_ok=True)
    for w in who:
        png = os.path.join(OUT, f'{w}_face.png'); bak = os.path.join(SRC, f'{w}_face.png')
        if not os.path.exists(bak): shutil.copy(png, bak)
        im = Image.open(bak).convert('RGBA'); a = np.asarray(im).astype(np.float32); rgb, alpha = a[..., :3], a[..., 3:]
        # 1) разосвещение: делим на низкочастотную яркость (внутри альфы), оставляем KEEP
        lum = (rgb * np.array([0.3, 0.59, 0.11])).sum(2)
        inside = alpha[..., 0] > 128
        rb, keep = STRONG.get(w, (55, KEEP))
        low = boxblur(lum, rb, 3) + 1.0; mean_low = float(low[inside].mean()) if inside.any() else 100.0
        rgb = rgb * (mean_low / low)[..., None] ** (1.0 - keep)
        rgb *= 0.92 * float(lum[inside].mean()) / max(1.0, float((rgb * np.array([0.3, 0.59, 0.11])).sum(2)[inside].mean()))   # средняя яркость как в оригинале ×0.92
        chroma_low_r = 42
        # 1b) хрома: крупные красные/бурые пятна (щёки, лоб) выравниваем к размытой хроме — кожа ровная, губы/глаза/брови (мелкий масштаб) остаются
        lum1 = lum + 24.0
        chroma = rgb / lum1[..., None]
        ch_low = np.stack([boxblur(chroma[..., c], 30 if w in STRONG else 42) for c in range(3)], 2)
        chroma = chroma * (0.35 if w in STRONG else 0.45) + ch_low * (0.65 if w in STRONG else 0.55)
        rgb = chroma * lum1[..., None]
        # 1c) кожа: сглаживаем поры/пятна на ровных участках (края — глаза, губы, ноздри — остаются резкими)
        lum_s = boxblur((rgb * np.array([0.3, 0.59, 0.11])).sum(2), 2.2, 2)
        rgb_s = np.stack([boxblur(rgb[..., c], 2.2, 2) for c in range(3)], 2)
        edge = np.abs((rgb * np.array([0.3, 0.59, 0.11])).sum(2) - lum_s)
        kS = np.clip((edge - 8.0) / 14.0, 0, 1)[..., None]; kS = kS if w in STRONG else kS * 0.7 + 0.3     # robb — почти без сглаживания (лицо и так гладкое, иначе «воск»)
        rgb = rgb * kS + rgb_s * (1.0 - kS)
        # 2) глаза: локальный контраст
        yy, xx = np.mgrid[0:rgb.shape[0], 0:rgb.shape[1]]
        m = np.zeros(lum.shape, np.float32)
        for cx, cy in EYES:
            d = ((xx - cx) / RX) ** 2 + ((yy - cy) / RY) ** 2
            m = np.maximum(m, np.clip(1.0 - d, 0, 1) ** 0.7)
        loc = np.stack([np.asarray(Image.fromarray(np.clip(rgb[..., c], 0, 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(22))).astype(np.float32) for c in range(3)], 2)
        k = (m * 0.9)[..., None]
        adj = loc + (rgb - loc) * EYE_K
        adj = np.where(adj > loc, loc + (adj - loc) * 0.32, adj) * 0.86   # v4.6: белок — слоновая кость, не белый (светлее локального среднего почти не добавляем: было 0.55/0.92 — «одни белки»)
        rgb = rgb * (1 - k) + adj * k
        # тень верхнего века: верхняя часть области глаза темнее — глаз не «выпучен», радужка читается
        lid = np.clip((EYES[0][1] - yy) / (RY * 0.95), 0, 1) * m
        rgb = rgb * (1.0 - 0.32 * lid)[..., None]
        # 3) лёгкая насыщенность и тепло
        g = rgb.mean(2, keepdims=True); rgb = g + (rgb - g) * 1.0
        out = Image.fromarray(np.clip(np.concatenate([rgb, alpha], 2), 0, 255).astype(np.uint8), 'RGBA')
        out.save(png); out.save(os.path.join(OUT, f'{w}_face.webp'), 'WEBP', quality=90, method=6)
        print(w, 'ok', out.size, 'mean', rgb[inside].mean(0).round(1))

if __name__ == '__main__':
    main()
