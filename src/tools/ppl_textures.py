# Из сгенерированных опорных картинок (assets/ppl/*_front/back/portrait.png) — текстуры для планарной проекции
# на GLB-фигуру (assets/models/man.glb): body_front / body_back (фигура → bbox меша во фронтальной плоскости),
# face (портрет → область головы). Вывод: assets/ppl/out/<who>_{front,back,face}.png + отладочные числа.
import numpy as np, sys, json
from PIL import Image, ImageFilter
WHO = sys.argv[1:] or ['robb', 'law', 'opp']
MESH = dict(x0=-0.322, x1=0.334, y0=-0.018, y1=1.755)           # bbox меша, м
HEAD = dict(x0=-0.125, x1=0.125, y0=1.49, y1=1.86)              # область текстуры лица (с запасом на волосы/шею), м
FACE_W = 0.165; CHIN_Y = 1.548; HAIR_TOP = 1.752                 # ширина лица по скулам, подбородок, макушка (м)
BODY_W, BODY_H = 768, 1344
FACE_W_PX, FACE_H_PX = 640, 947
def load(p): return np.asarray(Image.open(p).convert('RGB')).astype(np.float32)
def save(a, p, q=82): Image.fromarray(np.clip(a,0,255).astype(np.uint8)).save(p, quality=q, optimize=True); 
KEY_T = {'robb': 18, 'law': 48, 'opp': 25}      # порог «маджентовости» фона: у Робба на фоне тень-стена (низкий), у адвоката костюм ловит мадженту (высокий)
def magenta_key(a, t0=18):
    # фон — маджента (и чёрные полосы сверху/снизу у части картинок): альфа = 1 − «маджентовость» (min(r,b) − g)
    m=np.minimum(a[...,0],a[...,2])-a[...,1]
    fg=np.clip(1.0-(m-t0)/70.0,0,1)
    fg*=np.clip((a.max(2)-10)/12.0,0,1)                       # почти чёрное (0..12) — полосы-фон
    return fg, np.array([255,0,255],np.float32)
def despill(a, alpha, mean_col):
    r,g,b=a[...,0],a[...,1],a[...,2]
    m=np.maximum(0,np.minimum(r,b)-g)
    inside=alpha>=0.9
    out=a.copy()
    # внутри фигуры: убрать маджентовый отсвет (r,b − 0.9m). Кромку (a<0.9) считаем фоном: её заполняет edge_extend цветом фигуры
    out[...,0]=np.where(inside, r-m*0.9, r); out[...,2]=np.where(inside, b-m*0.9, b)
    out=np.where((~inside)[...,None], mean_col[None,None,:], out)
    return np.clip(out,0,255)
def figure_bbox(alpha, thr=0.5):
    ys,xs=np.where(alpha>thr)
    return xs.min(),xs.max(),ys.min(),ys.max()
def body_tex(path, out, flip, who):
    a=load(path); al,bg=magenta_key(a, KEY_T[who])
    # закрыть дыры внутри силуэта (тёмный костюм мог попасть под порог): заливка по строкам между крайними fg-пикселями
    al=fill_holes(al)
    x0,x1,y0,y1=figure_bbox(al)
    print(f'  {path}: bg={bg.round(0)} bbox x{x0}-{x1} y{y0}-{y1} ({x1-x0}x{y1-y0})')
    # фигура (без фона) → весь кадр текстуры: bbox фигуры ↔ bbox меша. Масштаб равномерный НЕ нужен: UV считает
    # u=(x-x0)/W, v=(y-y0)/H, значит растяжение кадра ровно компенсируется на модели.
    figmask=al>0.5
    mean_col=a[figmask].mean(0)
    rgb=despill(a,al,mean_col)
    rgb=edge_extend(rgb,al)
    # ресэмпл: обрезаем bbox фигуры и растягиваем на BODY_W x BODY_H
    im=Image.fromarray(np.clip(rgb,0,255).astype(np.uint8)).crop((x0,y0,x1+1,y1+1)).resize((BODY_W,BODY_H),Image.LANCZOS)
    if flip: im=im.transpose(Image.FLIP_LEFT_RIGHT)
    save(np.asarray(im).astype(np.float32), out, 80)
    return dict(bbox=[int(x0),int(x1),int(y0),int(y1)], size=[int(x1-x0+1),int(y1-y0+1)])
def edge_extend(rgb, al):
    # размазать цвет фигуры на фон (чтобы билинейная выборка на краях не тянула мадженту)
    m=al>0.5
    out=rgb.copy()
    for it in range(60):
        mb=m if it==0 else (al>0.02)
        blur=np.stack([np.asarray(Image.fromarray(np.clip(out[...,c],0,255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(4))).astype(np.float32) for c in range(3)],2)
        mask=~mb
        out[mask]=blur[mask]
        mb=mb|(np.asarray(Image.fromarray((mb*255).astype(np.uint8)).filter(ImageFilter.MaxFilter(9)))>0)
    return out
def fill_holes(al):
    # дыры внутри силуэта (тёмный костюм/волосы под порогом) — заливка областей, не связанных с рамкой
    from scipy import ndimage
    hard=(al>0.5)
    hard=ndimage.binary_closing(hard, iterations=3)
    hard=ndimage.binary_fill_holes(hard)
    hard=ndimage.binary_opening(hard, iterations=2)      # убрать одиночный шум
    out=np.where(hard, np.maximum(al,0.6), al*0.0)
    im=Image.fromarray((out*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(1.0))
    return np.asarray(im).astype(np.float32)/255
def skin_mask(a):
    r,g,b=a[...,0],a[...,1],a[...,2]
    return (r>95)&(g>55)&(b>40)&(r>g+12)&(g>b-5)&(r-b>25)&(r<250)
LANDMARKS = {   # px в портрете: линия глаз, центр лица по x, межзрачковое расстояние, подбородок
  'opp':  dict(eye_y=815, cx=360, ipd=180, chin_y=1128, hair_top=502),   # портрет 704×1504 (Dec 4): зрачки (270|450, 815), подбородок 1128, макушка 502
  'robb': dict(eye_y=516, cx=355, ipd=156, chin_y=829, hair_top=150),
  'law':  dict(eye_y=534, cx=350, ipd=145, chin_y=804, hair_top=150),
}
MESH_EYE_Y, MESH_IPD, MESH_CHIN = 1.655, 0.065, 1.526
CROWN_M = 1.775   # сюда должна лечь макушка портрета (верх меша 1.755 + 2 см на объём волос)
OVR = {'opp': dict(s=1.0, dx=0.0, dy=0.0), 'robb': dict(s=1.0, dx=0.0, dy=0.0), 'law': dict(s=1.0, dx=0.0, dy=0.0)}
def face_tex(portrait_path, out, who):
    a=load(portrait_path); h,w,_=a.shape
    L=LANDMARKS[who]; o=OVR[who]
    sh=MESH_IPD/L['ipd']; sv=(MESH_EYE_Y-MESH_CHIN)/(L['chin_y']-L['eye_y']); s=float(np.sqrt(sh*sv))*o['s']
    cx=L['cx']+o['dx']/s; eye_y=L['eye_y']+o['dy']/s
    print(f'  face {who}: sh={sh:.6f} sv={sv:.6f} -> s={s:.6f} m/px; IPD→{L["ipd"]*s:.3f} m, eye→chin→{(L["chin_y"]-L["eye_y"])*s:.3f} m')
    X0=cx+(HEAD['x0'])/s; X1=cx+(HEAD['x1'])/s
    Ytop=eye_y-(HEAD['y1']-MESH_EYE_Y)/s; Ybot=eye_y-(HEAD['y0']-MESH_EYE_Y)/s
    bg=np.median(np.concatenate([a[h//2-40:h//2+40,:24].reshape(-1,3),a[h//2-40:h//2+40,-24:].reshape(-1,3)]),0)
    d=np.sqrt(((a-bg)**2).sum(2)); al=np.clip((d-30)/50,0,1)
    # v4.6: фон портретов тёмный (~60) → тёмные детали лица (радужка, зрачок, ресницы, ноздри, тень под подбородком) попадали в
    # прозрачность: на модели сквозь глаз видно проекцию тела («белки не доделаны»). Силуэт лица = al>0.5 после закрытия +
    # заливка дыр; внутри силуэта альфа ≥ 0.97. Дыры, связанные с рамкой (фон между волосами и плечом), остаются прозрачными.
    from scipy import ndimage
    sil=ndimage.binary_closing(al>0.5, iterations=4); sil=ndimage.binary_fill_holes(sil); sil=ndimage.binary_opening(sil, iterations=3)
    sil=ndimage.binary_fill_holes(sil)
    al=np.where(sil, np.maximum(al, 0.97), al)
    al=np.asarray(Image.fromarray((al*255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(0.8))).astype(np.float32)/255
    box=(int(round(X0)),int(round(Ytop)),int(round(X1)),int(round(Ybot)))
    print(f'    crop {box}  bg={bg.round(0)}')
    # вертикальный варп: ниже линии глаз (+2.5 см над глазами) — масштаб s; выше — сжатие, чтобы макушка портрета
    # (hair_top) легла на верх меша (HEAD['y1']−0.03): у портретов лоб+волосы выше глаз ~16 см, у меша ~10 см
    ht=L.get('hair_top'); y_break_m=MESH_EYE_Y+0.025
    if ht is not None:
        s_up=(CROWN_M-y_break_m)/((eye_y-60)-ht) if (eye_y-60)>ht else s
        s_up=min(s_up, s)
    def ypx(ym):   # метры (вверх) → пиксели портрета (вниз)
        y0=eye_y-(ym-MESH_EYE_Y)/s
        if ht is not None and ym>y_break_m:
            yb=eye_y-60; y0=yb-(ym-y_break_m)/s_up
        return y0
    ys_m=HEAD['y1']-(np.arange(FACE_H_PX)+0.5)/FACE_H_PX*(HEAD['y1']-HEAD['y0'])
    src_y=np.array([ypx(v) for v in ys_m]); src_y=np.clip(src_y,(ht if ht is not None else 0),h-1.001)
    xs_m=HEAD['x0']+(np.arange(FACE_W_PX)+0.5)/FACE_W_PX*(HEAD['x1']-HEAD['x0'])
    src_x=np.clip(np.array([cx+v/s for v in xs_m]),0,w-1.001)
    y0i=np.floor(src_y).astype(int); yi1=np.minimum(y0i+1,h-1); fy=(src_y-y0i)[:,None,None]
    x0i=np.floor(src_x).astype(int); xi1=np.minimum(x0i+1,w-1); fx=(src_x-x0i)[None,:,None]
    def samp(img):
        A=img[y0i][:,x0i]; B=img[y0i][:,xi1]; C=img[yi1][:,x0i]; D=img[yi1][:,xi1]
        return (A*(1-fx)+B*fx)*(1-fy)+(C*(1-fx)+D*fx)*fy
    rgbw=samp(a); alw=samp(al[...,None].astype(np.float32))[...,0]
    crop=Image.fromarray(np.clip(rgbw,0,255).astype(np.uint8)); alc=Image.fromarray(np.clip(alw*255,0,255).astype(np.uint8))
    rgba=crop.convert('RGBA'); rgba.putalpha(alc)
    print(f'    warp: s={s:.6f} s_up={s_up:.6f} hair_top→{CROWN_M:.3f} m')
    A=np.asarray(alc).astype(np.float32)/255
    yy,xx=np.mgrid[0:FACE_H_PX,0:FACE_W_PX]; u=(xx/FACE_W_PX-0.5)*2; v=(yy/FACE_H_PX-0.5)*2
    # эллипс вокруг головы: центр чуть выше середины, срезает плечи снизу
    ell=np.clip(1.5-(u**2*1.15+((v+0.42)*1.15)**2),0,1); ell=np.sqrt(ell)
    rgba.putalpha(Image.fromarray((A*ell*255).astype(np.uint8)))
    rgba.save(out, optimize=True)
    rgba.save(out[:-4] + '.webp', 'WEBP', quality=90, method=6, alpha_quality=85)   # сайт: webp в 7 раз меньше png (base64 внутри одного HTML)
    return dict(s=s, crop=box)
if __name__=='__main__':
    info={}
    for who in WHO:
        print(who)
        info[who]=dict(front=body_tex(f'assets/ppl/{who}_front.png', f'assets/ppl/out/{who}_front.jpg', False, who),
                       back=body_tex(f'assets/ppl/{who}_back.png', f'assets/ppl/out/{who}_back.jpg', True, who),
                       face=face_tex(f'assets/ppl/{who}_portrait.png', f'assets/ppl/out/{who}_face.png', who))
    json.dump(info, open('assets/ppl/out/info.json','w'), indent=1)
