"""Step 1 of 2 (see encode.mjs) — generate an inflated ('liquid chrome') 3D mesh from the logo's alpha mask.

u solves  lap(u) = -2 inside the mask, u = 0 on the boundary, so sqrt(u) is
a circular cross-section whose radius equals the local stroke half-width.
The solid is { |z| <= K * sqrt(u) } -> implicit F = u - (z/K)^2 (>0 inside),
meshed with marching cubes, decimated, then given analytic normals from
grad F so chrome reflections stay perfectly smooth.  Front/back symmetric,
so seen from behind the logo reads mirrored, like a real object.
"""
import sys, time, struct
import numpy as np
from PIL import Image
from scipy import ndimage, sparse
from scipy.sparse.linalg import spsolve
from skimage import measure
import fast_simplification

SRC = sys.argv[1]
OUT = sys.argv[2]
SCALE = float(sys.argv[3]) if len(sys.argv) > 3 else 2.0   # supersampling of the 500px logo
TARGET_TRIS = int(sys.argv[4]) if len(sys.argv) > 4 else 50000
K = float(sys.argv[5]) if len(sys.argv) > 5 else 0.9        # depth factor (1 = round tubes)

t0 = time.time()
im = Image.open(SRC).convert('RGBA')
W, H = im.size
alpha = im.getchannel('A')
alpha = alpha.resize((int(W * SCALE), int(H * SCALE)), Image.BICUBIC)
a = np.asarray(alpha).astype(np.float32) / 255.0
mask = a > 0.5
# drop specks
lab, n = ndimage.label(mask)
sizes = ndimage.sum(mask, lab, range(1, n + 1))
keep = np.zeros(n + 1, bool); keep[1:] = sizes > 50 * SCALE * SCALE
mask = keep[lab]
# crop with padding
ys, xs = np.where(mask)
pad = int(6 * SCALE)
y0, y1 = ys.min() - pad, ys.max() + pad + 1
x0, x1 = xs.min() - pad, xs.max() + pad + 1
mask = mask[y0:y1, x0:x1]
h, w = mask.shape
print('mask', mask.shape, 'inside px', mask.sum(), f'{time.time()-t0:.1f}s')

# ---- Poisson solve: lap(u) = -2 inside, u = 0 outside ----
idx = -np.ones(mask.shape, np.int64)
inside = np.argwhere(mask)
N = len(inside)
idx[mask] = np.arange(N)
rows, cols, vals = [], [], []
rows.append(np.arange(N)); cols.append(np.arange(N)); vals.append(np.full(N, 4.0))
for dy, dx in ((1, 0), (-1, 0), (0, 1), (0, -1)):
    ny = inside[:, 0] + dy; nx = inside[:, 1] + dx
    ok = (ny >= 0) & (ny < h) & (nx >= 0) & (nx < w)
    nb = np.full(N, -1, np.int64)
    nb[ok] = idx[ny[ok], nx[ok]]
    good = nb >= 0
    rows.append(np.arange(N)[good]); cols.append(nb[good]); vals.append(np.full(good.sum(), -1.0))
A = sparse.csr_matrix((np.concatenate(vals), (np.concatenate(rows), np.concatenate(cols))), shape=(N, N))
b = np.full(N, 2.0)
sol = spsolve(A.tocsc(), b, permc_spec='COLAMD')
u = np.zeros(mask.shape, np.float64)
u[mask] = sol
print('poisson done, max u', u.max(), 'max half-width ~', np.sqrt(u.max()), f'{time.time()-t0:.1f}s')

# extend below zero outside so the zero level sits on the silhouette
d_out = ndimage.distance_transform_edt(~mask)
d_in = ndimage.distance_transform_edt(mask)
# boundary slope of u ~ 2*halfwidth; use a typical value for the extension
slope = 2.0 * np.sqrt(np.percentile(u[mask], 75))
u_ext = np.where(mask, u, -slope * (d_out - 0.5))
# sub-pixel smoothing to remove the staircase of the binary mask
u_s = ndimage.gaussian_filter(u_ext, sigma=1.2 * SCALE / 2.0)

zmax = K * np.sqrt(max(u_s.max(), 1e-6)) + 3
nz = int(np.ceil(zmax)) * 2 + 1
zs = np.linspace(-np.ceil(zmax), np.ceil(zmax), nz)
print('volume', (h, w, nz))
vol = u_s[:, :, None].astype(np.float32) - (zs[None, None, :].astype(np.float32) / K) ** 2
verts, faces, _, _ = measure.marching_cubes(vol, level=0.0, spacing=(1.0, 1.0, zs[1] - zs[0]), step_size=1, allow_degenerate=False)
verts[:, 2] += zs[0]
del vol
print('marching cubes', len(verts), 'verts', len(faces), 'faces', f'{time.time()-t0:.1f}s')

# ---- decimate ----
ratio = 1.0 - min(1.0, TARGET_TRIS / len(faces))
v2, f2 = fast_simplification.simplify(verts.astype(np.float32), faces.astype(np.int32), target_reduction=ratio, agg=7)
print('decimated', len(v2), 'verts', len(f2), 'faces', f'{time.time()-t0:.1f}s')

# ---- project vertices back onto the implicit surface + analytic normals ----
gy, gx = np.gradient(u_s)
def sample(img, yy, xx):
    return ndimage.map_coordinates(img, [yy, xx], order=1, mode='nearest')
v = v2.astype(np.float64)
for _ in range(3):
    uu = sample(u_s, v[:, 0], v[:, 1])
    ux = sample(gx, v[:, 0], v[:, 1]); uy = sample(gy, v[:, 0], v[:, 1])
    F = uu - (v[:, 2] / K) ** 2
    g = np.stack([uy, ux, -2 * v[:, 2] / K ** 2], 1)  # (dF/dy_img, dF/dx_img, dF/dz)
    gn2 = (g ** 2).sum(1) + 1e-12
    v -= (F / gn2)[:, None] * g                       # Newton step toward F = 0
uu = sample(u_s, v[:, 0], v[:, 1])
ux = sample(gx, v[:, 0], v[:, 1]); uy = sample(gy, v[:, 0], v[:, 1])
g = np.stack([uy, ux, -2 * v[:, 2] / K ** 2], 1)
n_img = -g / np.linalg.norm(g, axis=1, keepdims=True)       # outward (F>0 inside)

# image coords (row=y down, col=x) -> 3D (x right, y up, z toward viewer)
P = np.stack([v[:, 1], -v[:, 0], v[:, 2]], 1)
Nn = np.stack([n_img[:, 1], -n_img[:, 0], n_img[:, 2]], 1)
# mirror of axes flips handedness -> flip winding to keep faces outward
f2 = f2[:, [0, 2, 1]]
# check orientation with signed volume
def signed_volume(P, F):
    a, b, c = P[F[:, 0]], P[F[:, 1]], P[F[:, 2]]
    return np.einsum('ij,ij->i', a, np.cross(b, c)).sum() / 6.0
if signed_volume(P, f2) < 0:
    f2 = f2[:, [0, 2, 1]]
print('signed volume', signed_volume(P, f2))

# normalise: centre on bbox centre, height = 2 units
c = (P.max(0) + P.min(0)) / 2
P -= c
s = 2.0 / (P[:, 1].max() - P[:, 1].min())
P *= s
ext = np.abs(P).max(0)
print('extent', ext)

np.save(OUT + '.pos.npy', np.ascontiguousarray(P, dtype=np.float32)); np.save(OUT + '.nor.npy', np.ascontiguousarray(Nn, dtype=np.float32)); np.save(OUT + '.idx.npy', np.ascontiguousarray(f2, dtype=np.uint32))
# ---- pack: header + int16 positions (normalised to ext) + int16 normals + uint16/32 indices ----
nv, nf = len(P), len(f2)
qp = np.round(P / ext * 32767).astype(np.int16)
qn = np.round(Nn * 32767).astype(np.int16)
idx_dtype = np.uint16 if nv < 65536 else np.uint32
with open(OUT, 'wb') as fh:
    fh.write(b'DQ3D')
    fh.write(struct.pack('<IIIfff', 1, nv, nf, *ext.astype(np.float32)))
    fh.write(struct.pack('<I', 2 if idx_dtype == np.uint16 else 4))
    fh.write(qp.tobytes()); fh.write(qn.tobytes())
    fh.write(f2.astype(idx_dtype).tobytes())
import os
print('wrote', OUT, os.path.getsize(OUT), 'bytes', f'{time.time()-t0:.1f}s')
