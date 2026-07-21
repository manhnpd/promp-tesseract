"""Generate PrompTesseract Facebook avatar (square, circle-safe)."""
from PIL import Image, ImageDraw
import os

S = 4                      # supersample factor for anti-aliasing
BASE = 1024
N = BASE * S
CX = CY = N // 2

# Brand gradient stops (135deg: top-left -> bottom-right)
C1 = (124, 58, 237)        # #7c3aed violet
C2 = (236, 72, 153)        # #ec4899 pink
C3 = (245, 158, 11)        # #f59e0b amber


def lerp(a, b, t):
    return tuple(int(a[i] + (b[i] - a[i]) * t) for i in range(3))


def grad_color(t):         # t in [0,1] along diagonal
    if t < 0.5:
        return lerp(C1, C2, t / 0.5)
    return lerp(C2, C3, (t - 0.5) / 0.5)


img = Image.new("RGB", (N, N))
px = img.load()
# diagonal gradient: project (x+y) onto [0, 2N]
for y in range(N):
    for x in range(N):
        t = (x + y) / (2 * (N - 1))
        px[x, y] = grad_color(t)

draw = ImageDraw.Draw(img, "RGBA")

# --- Tesseract (nested squares + connectors) ---
outer = 270 * S
inner = 150 * S
white = (255, 255, 255, 255)
soft = (255, 255, 255, 235)
lw = 30 * S

o = [(CX - outer, CY - outer), (CX + outer, CY - outer),
     (CX + outer, CY + outer), (CX - outer, CY + outer)]
i = [(CX - inner, CY - inner), (CX + inner, CY - inner),
     (CX + inner, CY + inner), (CX - inner, CY + inner)]


def poly(pts, col, w):
    n = len(pts)
    for k in range(n):
        draw.line([pts[k], pts[(k + 1) % n]], fill=col, width=w)


def dot(p, r, col):
    draw.ellipse([p[0] - r, p[1] - r, p[0] + r, p[1] + r], fill=col)


# connectors first (behind), slightly soft
for a, b in zip(o, i):
    draw.line([a, b], fill=soft, width=lw)
# squares
poly(o, white, lw)
poly(i, white, lw)
# rounded vertices
for p in o + i:
    dot(p, lw // 2, white)

# central spark dot to anchor the eye
dot((CX, CY), 26 * S, white)

# downsample
img = img.resize((BASE, BASE), Image.LANCZOS)
out = os.path.expanduser("~/Downloads/promptesseract-avatar.png")
img.save(out, "PNG")
# also a 512 variant (FB min is 320; 512 is safe/light)
img.resize((512, 512), Image.LANCZOS).save(
    os.path.expanduser("~/Downloads/promptesseract-avatar-512.png"), "PNG")
print("Saved:", out)
