"""Build real-geography board data (js/geo/<map>.js) from Natural Earth.

Usage:  python -I tools/build_geo_maps.py <natural-earth-dir> [--preview <png-dir>]

<natural-earth-dir> must contain:
  countries-50m.json                       (npm world-atlas@2, Natural Earth 1:50m, public domain)
  ne_50m_admin_1_states_provinces.geojson  (Natural Earth, public domain)
  ne_50m_rivers_lake_centerlines.geojson   (Natural Earth, public domain)

Pipeline (no shapely/scipy): rasterize land into a territory label grid,
trace cell-edge borders shared by neighbouring labels, smooth + simplify each
shared border chain once (so neighbours stay gap-free), export polygons.
"""
import heapq
import json
import math
import os
import sys
from collections import deque

import numpy as np
from PIL import Image, ImageDraw

SEA = 0

# ---------------------------------------------------------------- data loading

def load_countries(path):
    topo = json.load(open(path, encoding='utf-8'))
    (sx, sy), (tx, ty) = topo['transform']['scale'], topo['transform']['translate']
    arcs = []
    for arc in topo['arcs']:
        x = y = 0
        pts = []
        for dx, dy in arc:
            x += dx
            y += dy
            pts.append((x * sx + tx, y * sy + ty))
        arcs.append(pts)

    def ring(idxs):
        pts = []
        for i in idxs:
            p = arcs[i] if i >= 0 else arcs[~i][::-1]
            pts.extend(p if not pts else p[1:])
        return pts

    out = {}
    for g in topo['objects']['countries']['geometries']:
        if g['type'] == 'Polygon':
            polys = [[ring(r) for r in g['arcs']]]
        elif g['type'] == 'MultiPolygon':
            polys = [[ring(r) for r in p] for p in g['arcs']]
        else:
            continue
        out[g['properties']['name']] = polys
    return out


def geojson_polys(geom):
    if geom['type'] == 'Polygon':
        return [geom['coordinates']]
    if geom['type'] == 'MultiPolygon':
        return geom['coordinates']
    return []


def load_admin1(path):
    feats = json.load(open(path, encoding='utf-8'))['features']
    out = {}
    for f in feats:
        p = f['properties']
        out.setdefault(p['admin'], []).append((p['name'], geojson_polys(f['geometry'])))
    return out


def load_rivers(path):
    feats = json.load(open(path, encoding='utf-8'))['features']
    out = []
    for f in feats:
        g = f['geometry']
        lines = [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']
        for ln in lines:
            out.append((f['properties'].get('name') or '', f['properties']['scalerank'], ln))
    return out


def ring_center(ring):
    xs = [p[0] for p in ring]
    ys = [p[1] for p in ring]
    return (min(xs) + max(xs)) / 2, (min(ys) + max(ys)) / 2


def ring_area(ring):
    a = 0.0
    for i in range(len(ring)):
        x1, y1 = ring[i][:2]
        x2, y2 = ring[(i + 1) % len(ring)][:2]
        a += x1 * y2 - x2 * y1
    return a / 2

# ---------------------------------------------------------------- grid

class Grid:
    def __init__(self, project, lon_range, lat_range, cell):
        self.project = project
        self.cell = cell
        xs, zs = [], []
        for lon in np.linspace(*lon_range, 60):
            for lat in np.linspace(*lat_range, 60):
                x, z = project(lon, lat)
                xs.append(x)
                zs.append(z)
        cx, cz = (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2
        self.x0 = min(xs) - cx
        self.z0 = min(zs) - cz
        self.cx, self.cz = cx, cz
        self.W = int(math.ceil((max(xs) - min(xs)) / cell))
        self.H = int(math.ceil((max(zs) - min(zs)) / cell))

    def to_game(self, lon, lat):
        x, z = self.project(lon, lat)
        return x - self.cx, z - self.cz

    def to_px(self, lon, lat):
        x, z = self.to_game(lon, lat)
        return (x - self.x0) / self.cell, (z - self.z0) / self.cell

    def corner_to_game(self, c, r):
        return self.x0 + c * self.cell, self.z0 + r * self.cell

    def cell_of_game(self, x, z):
        return int((z - self.z0) / self.cell), int((x - self.x0) / self.cell)

    def raster(self, items, size_sort=True):
        """items: (label, polys) with polys = [[outer, hole...], ...] in lon/lat."""
        img = Image.new('I', (self.W, self.H), 0)
        draw = ImageDraw.Draw(img)
        flat = []
        for label, polys in items:
            for poly in polys:
                lons = [p[0] for p in poly[0]]
                if max(lons) - min(lons) > 120:  # ring wrapping the antimeridian
                    continue
                outer = [self.to_px(*p[:2]) for p in poly[0]]
                if len(outer) < 3:
                    continue
                holes = [[self.to_px(*p[:2]) for p in h] for h in poly[1:]]
                flat.append((abs(ring_area(outer)), label, outer, holes))
        if size_sort:
            flat.sort(key=lambda f: -f[0])
        for _, label, outer, holes in flat:
            draw.polygon(outer, fill=int(label))
            for h in holes:
                if len(h) >= 3:
                    draw.polygon(h, fill=0)
        return np.array(img, dtype=np.int32)

    def draw_lines(self, lines, width):
        img = Image.new('L', (self.W, self.H), 0)
        draw = ImageDraw.Draw(img)
        for ln in lines:
            pts = [self.to_px(*p[:2]) for p in ln]
            if len(pts) >= 2:
                draw.line(pts, fill=1, width=width)
        return np.array(img, dtype=bool)

# ---------------------------------------------------------------- raster ops

def shifts(a, fill):
    """4-neighbour views of a (up, down, left, right), padded with fill."""
    p = np.pad(a, 1, constant_values=fill)
    return p[:-2, 1:-1], p[2:, 1:-1], p[1:-1, :-2], p[1:-1, 2:]


def components(mask):
    """4-connected components of a boolean mask → list of (rows, cols) arrays."""
    H, W = mask.shape
    seen = np.zeros_like(mask)
    comps = []
    for r0, c0 in zip(*np.nonzero(mask)):
        if seen[r0, c0]:
            continue
        q = deque([(r0, c0)])
        seen[r0, c0] = True
        rs, cs = [], []
        while q:
            r, c = q.popleft()
            rs.append(r)
            cs.append(c)
            for dr, dc in ((1, 0), (-1, 0), (0, 1), (0, -1)):
                rr, cc = r + dr, c + dc
                if 0 <= rr < H and 0 <= cc < W and mask[rr, cc] and not seen[rr, cc]:
                    seen[rr, cc] = True
                    q.append((rr, cc))
        comps.append((np.array(rs), np.array(cs)))
    return comps


def drop_specks(L, min_cells):
    for lab in np.unique(L):
        if lab == SEA:
            continue
        for rs, cs in components(L == lab):
            if len(rs) < min_cells:
                L[rs, cs] = SEA


def grow_into(L, unassigned, max_steps):
    """Give unassigned land cells the label of the nearest labelled cell."""
    for _ in range(max_steps):
        todo = L == unassigned
        if not todo.any():
            break
        for nb in shifts(L, SEA):
            take = todo & (nb != SEA) & (nb != unassigned)
            L[take] = nb[take]
            todo &= ~take
    L[L == unassigned] = SEA


def depth_map(L, max_steps=80):
    """Steps of erosion until a cell touches a different label (≈ distance to border)."""
    d = np.zeros(L.shape, dtype=np.int32)
    inside = np.ones(L.shape, dtype=bool)
    for k in range(max_steps):
        same = np.ones(L.shape, dtype=bool)
        for nb in shifts(L, -1):
            same &= nb == L
        for nb in shifts(inside, False):
            same &= nb
        inside &= same
        if not inside.any():
            break
        d[inside] = k + 1
    return d


def dilate(mask, steps):
    m = mask.copy()
    for _ in range(steps):
        out = m.copy()
        for nb in shifts(m, False):
            out |= nb
        m = out
    return m

# ---------------------------------------------------------------- borders → polygons

def trace(L, grid, smooth_iters=8, tol=0.05, min_area=0.4):
    """Return {label: [shape]} with shape = {'outer': [x,z,...], 'holes': [[...]]}."""
    H, W = L.shape
    P = np.pad(L, 1, constant_values=SEA)
    VW = W + 1

    def vid(r, c):
        return r * VW + c

    directed = {}  # label -> {from: [to, ...]}
    undirected = {}

    def add(lab, a, b):
        directed.setdefault(lab, {}).setdefault(a, []).append(b)
        undirected.setdefault(a, set()).add(b)
        undirected.setdefault(b, set()).add(a)

    labs = P[1:-1, 1:-1]
    up, down, left, right = P[:-2, 1:-1], P[2:, 1:-1], P[1:-1, :-2], P[1:-1, 2:]
    for lab in np.unique(L):
        if lab == SEA:
            continue
        m = labs == lab
        # clockwise on screen (y down): region on the right of travel
        for r, c in zip(*np.nonzero(m & (up != lab))):
            add(lab, vid(r, c), vid(r, c + 1))
        for r, c in zip(*np.nonzero(m & (right != lab))):
            add(lab, vid(r, c + 1), vid(r + 1, c + 1))
        for r, c in zip(*np.nonzero(m & (down != lab))):
            add(lab, vid(r + 1, c + 1), vid(r + 1, c))
        for r, c in zip(*np.nonzero(m & (left != lab))):
            add(lab, vid(r + 1, c), vid(r, c))

    pos = {}
    for v in undirected:
        r, c = divmod(v, VW)
        pos[v] = np.array(grid.corner_to_game(c, r), dtype=float)
    junction = {v for v, nb in undirected.items() if len(nb) != 2}

    # Laplacian smoothing of non-junction vertices along their own border
    for _ in range(smooth_iters):
        new = {}
        for v, nb in undirected.items():
            if v in junction:
                continue
            a, b = tuple(nb)
            new[v] = 0.5 * pos[v] + 0.25 * (pos[a] + pos[b])
        pos.update(new)

    # Douglas–Peucker once per shared chain → identical result on both sides
    keep = set(junction)

    def dp(chain):
        if len(chain) < 3:
            keep.update(chain)
            return
        pts = np.array([pos[v] for v in chain])
        stack = [(0, len(chain) - 1)]
        keep.add(chain[0])
        keep.add(chain[-1])
        while stack:
            i, j = stack.pop()
            if j <= i + 1:
                continue
            a, b = pts[i], pts[j]
            ab = b - a
            n = np.hypot(*ab)
            seg = pts[i + 1:j]
            if n < 1e-9:
                dist = np.hypot(*(seg - a).T)
            else:
                dist = np.abs(ab[0] * (seg[:, 1] - a[1]) - ab[1] * (seg[:, 0] - a[0])) / n
            k = int(np.argmax(dist))
            if dist[k] > tol:
                m = i + 1 + k
                keep.add(chain[m])
                stack.append((i, m))
                stack.append((m, j))

    visited = set()
    for j in junction:
        for n in undirected[j]:
            if (j, n) in visited:
                continue
            chain = [j, n]
            visited.add((j, n))
            visited.add((n, j))
            prev, cur = j, n
            while cur not in junction:
                nxt = next(x for x in undirected[cur] if x != prev)
                visited.add((cur, nxt))
                visited.add((nxt, cur))
                chain.append(nxt)
                prev, cur = cur, nxt
            dp(chain)
    for v in undirected:  # pure loops (islands without junctions)
        if v in junction:
            continue
        nb = next(iter(undirected[v]))
        if (v, nb) in visited:
            continue
        loop = [v]
        prev, cur = v, nb
        visited.add((v, nb))
        visited.add((nb, v))
        while cur != v:
            loop.append(cur)
            nxt = next(x for x in undirected[cur] if x != prev)
            visited.add((cur, nxt))
            visited.add((nxt, cur))
            prev, cur = cur, nxt
        far = int(np.argmax([np.hypot(*(pos[x] - pos[v])) for x in loop]))
        dp(loop[:far + 1])
        dp(loop[far:] + [v])

    result = {}
    for lab, out in directed.items():
        out = {a: list(bs) for a, bs in out.items()}
        loops = []
        while out:
            start = next(iter(out))
            loop = [start]
            prev_dir = None
            cur = start
            while True:
                nexts = out[cur]
                if len(nexts) == 1 or prev_dir is None:
                    nxt = nexts[0]
                else:  # saddle: turn right so diagonal cells stay apart
                    rr = (-prev_dir[1], prev_dir[0])
                    def turn(b):
                        r1, c1 = divmod(cur, VW)
                        r2, c2 = divmod(b, VW)
                        return (c2 - c1, r2 - r1)
                    nxt = next((b for b in nexts if turn(b) == rr), nexts[0])
                nexts.remove(nxt)
                if not nexts:
                    del out[cur]
                r1, c1 = divmod(cur, VW)
                r2, c2 = divmod(nxt, VW)
                prev_dir = (c2 - c1, r2 - r1)
                cur = nxt
                if cur == start:
                    break
                loop.append(cur)
            pts = [pos[v] for v in loop if v in keep]
            if len(pts) >= 3:
                loops.append(pts)
        outers, holes = [], []
        for pts in loops:
            a = ring_area([(p[0], p[1]) for p in pts])
            if abs(a) < min_area:
                continue
            # clockwise on screen with y down == positive shoelace in (x, z)
            (outers if a > 0 else holes).append((abs(a), pts))
        outers.sort(key=lambda o: -o[0])
        shapes = [{'outer': pts, 'holes': [], 'area': a} for a, pts in outers]
        for _, h in holes:
            hx, hz = h[0]
            for s in shapes:
                if point_in_ring(hx, hz, s['outer']):
                    s['holes'].append(h)
                    break
        result[int(lab)] = shapes
    return result


def point_in_ring(x, z, ring):
    inside = False
    n = len(ring)
    for i in range(n):
        x1, z1 = ring[i][0], ring[i][1]
        x2, z2 = ring[(i + 1) % n][0], ring[(i + 1) % n][1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            inside = not inside
    return inside


def flat(pts):
    # 0.1 game units is under a pixel at the overview zoom; drop points that round onto their neighbour
    out = []
    for p in pts:
        q = (round(float(p[0]), 1), round(float(p[1]), 1))
        if not out or q != out[-1]:
            out.append(q)
    if len(out) > 1 and out[0] == out[-1]:
        out.pop()
    if len(out) < 3:
        out = [(round(float(p[0]), 2), round(float(p[1]), 2)) for p in pts]
    return [int(v) if v == int(v) else v for q in out for v in q]


def export_shapes(shapes):
    return [{'outer': flat(s['outer']), 'holes': [flat(h) for h in s['holes']]} for s in shapes]


def adjacency(L, ids, min_contact=8):
    pairs = {}
    for a, b in ((L[:, :-1], L[:, 1:]), (L[:-1, :], L[1:, :])):
        m = (a != b) & (a > 0) & (b > 0) & (a <= len(ids)) & (b <= len(ids))
        for x, y in zip(a[m], b[m]):
            k = (min(x, y), max(x, y))
            pairs[k] = pairs.get(k, 0) + 1
    return sorted([ids[x - 1], ids[y - 1]] for (x, y), n in pairs.items() if n >= min_contact)


def rivers_on_land(grid, land, lines, tol=0.12):
    out = []
    for ln in lines:
        seg = []
        pts = [grid.to_game(*p[:2]) for p in ln]
        # densify so the land test does not skip over coasts
        dense = []
        for (x1, z1), (x2, z2) in zip(pts, pts[1:]):
            n = max(1, int(math.hypot(x2 - x1, z2 - z1) / (grid.cell * 0.7)))
            dense += [(x1 + (x2 - x1) * k / n, z1 + (z2 - z1) * k / n) for k in range(n)]
        if pts:
            dense.append(pts[-1])
        for x, z in dense:
            r, c = grid.cell_of_game(x, z)
            ok = 0 <= r < land.shape[0] and 0 <= c < land.shape[1] and land[r, c]
            if ok:
                seg.append((x, z))
            else:
                if len(seg) >= 2:
                    out.append(seg)
                seg = []
        if len(seg) >= 2:
            out.append(seg)
    res = []
    for seg in out:
        s = simplify_line(seg, tol)
        if sum(math.hypot(b[0] - a[0], b[1] - a[1]) for a, b in zip(s, s[1:])) > 1.5:
            res.append(flat(s))
    return res


def simplify_line(pts, tol):
    if len(pts) < 3:
        return pts
    a, b = np.array(pts[0]), np.array(pts[-1])
    ab = b - a
    n = np.hypot(*ab) or 1e-9
    seg = np.array(pts[1:-1])
    d = np.abs(ab[0] * (seg[:, 1] - a[1]) - ab[1] * (seg[:, 0] - a[0])) / n
    k = int(np.argmax(d))
    if d[k] <= tol:
        return [pts[0], pts[-1]]
    return simplify_line(pts[:k + 2], tol)[:-1] + simplify_line(pts[k + 1:], tol)


def mountain_points(grid, L, ranges, spacing, label_of):
    out = []
    for ln in ranges:
        pts = [grid.to_game(*p) for p in ln]
        if len(pts) == 1:
            pts = pts * 2
        acc = 0.0
        for (x1, z1), (x2, z2) in zip(pts, pts[1:]):
            d = math.hypot(x2 - x1, z2 - z1)
            t = 0.0 if acc == 0 else spacing - acc
            while t <= d:
                x, z = x1 + (x2 - x1) * t / max(d, 1e-9), z1 + (z2 - z1) * t / max(d, 1e-9)
                r, c = grid.cell_of_game(x, z)
                if 0 <= r < L.shape[0] and 0 <= c < L.shape[1] and L[r, c] != SEA:
                    out.append([round(x, 2), round(z, 2), label_of(int(L[r, c]))])
                t += spacing
            acc = (acc + d) % spacing
    return out


def best_interior(L, lab, depth):
    comps = components(L == lab)
    rs, cs = max(comps, key=lambda c: len(c[0]))
    k = int(np.argmax(depth[rs, cs]))
    return rs[k], cs[k]


def save_preview(L, path, n_terr):
    rng = np.random.default_rng(3)
    pal = rng.integers(60, 230, size=(L.max() + 2, 3)).astype(np.uint8)
    pal[SEA] = (25, 80, 140)
    if n_terr + 1 < len(pal):
        pal[n_terr + 1] = (150, 150, 140)
    Image.fromarray(pal[L]).save(path)

# ---------------------------------------------------------------- WORLD

WORLD_COUNTRIES = {
    'na_quebec': ['St. Pierre and Miquelon'],
    'na_greenland': ['Greenland'],
    'na_mexico': ['Mexico', 'Guatemala', 'Belize', 'Honduras', 'El Salvador', 'Nicaragua', 'Costa Rica',
                  'Panama', 'Cuba', 'Jamaica', 'Haiti', 'Dominican Rep.', 'Bahamas', 'Puerto Rico'],
    'sa_colombia': ['Colombia', 'Venezuela', 'Ecuador', 'Guyana', 'Suriname', 'Trinidad and Tobago'],
    'sa_brazil': ['Brazil'],
    'sa_peru': ['Peru', 'Bolivia'],
    'sa_argentina': ['Argentina', 'Chile', 'Paraguay', 'Uruguay', 'Falkland Is.'],
    'eu_uk': ['United Kingdom', 'Ireland', 'Isle of Man', 'Faeroe Is.'],
    'eu_north': ['Norway', 'Sweden', 'Finland', 'Denmark', 'Iceland', 'Estonia', 'Latvia', 'Lithuania', 'Åland'],
    'eu_west': ['France', 'Spain', 'Portugal', 'Belgium', 'Netherlands', 'Luxembourg', 'Germany', 'Switzerland',
                'Andorra', 'Monaco', 'Liechtenstein', 'Jersey', 'Guernsey'],
    'eu_south': ['Italy', 'Austria', 'Slovenia', 'Croatia', 'Bosnia and Herz.', 'Serbia', 'Montenegro', 'Kosovo',
                 'Albania', 'Macedonia', 'Greece', 'Bulgaria', 'Malta', 'San Marino', 'Vatican'],
    'eu_east': ['Poland', 'Czechia', 'Slovakia', 'Hungary', 'Romania', 'Moldova', 'Ukraine', 'Belarus'],
    'af_north': ['Morocco', 'W. Sahara', 'Algeria', 'Tunisia', 'Libya'],
    'af_sahel': ['Mauritania', 'Mali', 'Niger', 'Chad'],
    'af_egypt': ['Egypt', 'Sudan', 'S. Sudan', 'Ethiopia', 'Eritrea', 'Djibouti', 'Somalia', 'Somaliland'],
    'af_west': ['Senegal', 'Gambia', 'Guinea-Bissau', 'Guinea', 'Sierra Leone', 'Liberia', "Côte d'Ivoire",
                'Ghana', 'Togo', 'Benin', 'Nigeria', 'Burkina Faso', 'Cabo Verde'],
    'af_congo': ['Dem. Rep. Congo', 'Congo', 'Gabon', 'Eq. Guinea', 'Central African Rep.', 'Cameroon', 'Uganda',
                 'Rwanda', 'Burundi', 'Kenya', 'Tanzania', 'São Tomé and Principe'],
    'af_south': ['South Africa', 'Namibia', 'Botswana', 'Zimbabwe', 'Mozambique', 'Malawi', 'Zambia', 'Angola',
                 'Lesotho', 'eSwatini', 'Madagascar', 'Comoros', 'Mauritius'],
    'as_central': ['Kazakhstan', 'Uzbekistan', 'Turkmenistan', 'Kyrgyzstan', 'Tajikistan'],
    'as_mideast': ['Turkey', 'Cyprus', 'N. Cyprus', 'Syria', 'Lebanon', 'Israel', 'Palestine', 'Jordan', 'Iraq',
                   'Saudi Arabia', 'Kuwait', 'Qatar', 'Bahrain', 'United Arab Emirates', 'Oman', 'Yemen',
                   'Georgia', 'Armenia', 'Azerbaijan'],
    'as_persia': ['Iran', 'Afghanistan', 'Pakistan'],
    'as_india': ['India', 'Bangladesh', 'Nepal', 'Bhutan', 'Sri Lanka', 'Siachen Glacier'],
    'as_china': ['Taiwan', 'Hong Kong', 'Macao', 'North Korea', 'South Korea'],
    'as_mongolia': ['Mongolia'],
    'as_japan': ['Japan'],
    'as_sea': ['Myanmar', 'Thailand', 'Laos', 'Cambodia', 'Vietnam', 'Malaysia', 'Singapore', 'Brunei',
               'Philippines'],
    'oc_indo': ['Indonesia', 'Timor-Leste', 'Papua New Guinea', 'Solomon Is.'],
    'oc_nz': ['New Zealand'],
}
WORLD_SKIP = {'Antarctica', 'Fr. S. Antarctic Lands', 'Heard I. and McDonald Is.', 'S. Geo. and the Is.'}
AUS_WEST = {'Western Australia', 'Northern Territory', 'South Australia'}
CAN_NORTHWEST = {'Yukon', 'Northwest Territories', 'Nunavut'}
CAN_WEST = {'British Columbia', 'Alberta', 'Saskatchewan', 'Manitoba'}

WORLD_MOUNTAINS = [
    [(-150, 63), (-141, 61)],                                                   # Alaska Range
    [(-136, 61), (-126, 56), (-118, 51), (-113, 46), (-109, 41), (-106, 36)],    # Rockies
    [(-106, 28), (-103, 23), (-99, 18.5)],                                      # Sierra Madre
    [(-84, 34.5), (-80.5, 37.5), (-77.5, 40.5)],                                # Appalachians
    [(-75, 7), (-78, -1), (-77, -9), (-71, -16), (-68, -23), (-70, -31), (-71, -39), (-72, -47)],  # Andes
    [(6, 45.3), (9.5, 46.4), (13, 47.1)],                                       # Alps
    [(-1, 42.8), (2, 42.5)],                                                    # Pyrenees
    [(7, 60.5), (11, 63), (15, 66), (18.5, 68.8)],                              # Scandes
    [(19.5, 49.3), (23.5, 48.4), (25.5, 46.3)],                                 # Carpathians
    [(41, 43.2), (44.5, 42.6), (47.5, 41.6)],                                   # Caucasus
    [(59, 52), (59.5, 56), (60, 61), (62, 66)],                                 # Urals
    [(-8, 31.2), (-4, 33), (2, 34.8), (8, 35.8)],                               # Atlas
    [(38, 8), (39, 12)],                                                        # Ethiopian Highlands
    [(29, -29.5), (30.5, -27)],                                                 # Drakensberg
    [(46, 35), (50, 31.5), (54.5, 28)],                                         # Zagros
    [(72, 36), (77, 33), (81, 30.5), (85, 28.5), (89, 28), (94, 28.8)],         # Himalaya
    [(72, 40.5), (78, 42), (84, 43), (90, 43.5)],                               # Tian Shan
    [(80, 36), (87, 35.7), (94, 35.5)],                                         # Kunlun
    [(86, 50), (90, 48.5), (95, 47)],                                           # Altai
    [(127, 63), (133, 67)],                                                     # Verkhoyansk
    [(137.5, 36), (138.6, 36.8)],                                               # Japanese Alps
    [(146, -37), (149, -33), (151.5, -28), (146.5, -20)],                       # Great Dividing Range
    [(168.5, -44.8), (171, -43.2)],                                             # Southern Alps
]


def miller(lon, lat):
    S = 30.0
    phi = math.radians(max(-84.0, min(84.0, lat)))
    return math.radians(lon) * S, -1.25 * math.log(math.tan(math.pi / 4 + 0.4 * phi)) * S


def build_world(data, ids, preview):
    countries = load_countries(os.path.join(data, 'countries-50m.json'))
    admin1 = load_admin1(os.path.join(data, 'ne_50m_admin_1_states_provinces.geojson'))
    grid = Grid(miller, (-170, 180), (-56, 84), 0.25)
    lab = {tid: i + 1 for i, tid in enumerate(ids)}
    UNASSIGNED = len(ids) + 2
    items, used = [], set()
    for tid, names in WORLD_COUNTRIES.items():
        for n in names:
            if n not in countries:
                print('  ! missing country', n)
                continue
            polys = countries[n]
            if tid.startswith('eu_'):  # drop overseas pieces (French Guiana, Réunion, ...)
                polys = [p for p in polys if -32 < ring_center(p[0])[0] < 45 and ring_center(p[0])[1] > 33]
            items.append((lab[tid], polys))
            used.add(n)
    for name, polys in admin1['United States of America']:
        if name == 'Hawaii':
            continue
        lon = ring_center(max(polys, key=lambda p: abs(ring_area(p[0])))[0])[0]
        tid = 'na_alaska' if name == 'Alaska' else ('na_westus' if lon < -97 else 'na_usa')
        items.append((lab[tid], polys))
    for name, polys in admin1['Canada']:
        tid = ('na_northwest' if name in CAN_NORTHWEST else 'na_canada' if name in CAN_WEST else 'na_quebec')
        items.append((lab[tid], polys))
    for name, polys in admin1['China']:
        items.append((lab['as_mongolia' if name == 'Inner Mongol' else 'as_china'], polys))
    for name, polys in admin1['Australia']:
        items.append((lab['oc_wa'] if name in AUS_WEST else lab['oc_ea'], polys))
    for name, polys in admin1['Russia']:
        polys = [p for p in polys if ring_center(p[0])[0] > 0]  # Chukotka wraps past 180°
        if not polys:
            continue
        lon = ring_center(max(polys, key=lambda p: abs(ring_area(p[0])))[0])[0]
        tid = ('eu_east' if name == 'Kaliningrad' else 'as_russia' if lon < 60 else 'as_siberia' if lon < 95
               else 'as_yakutsk' if lon < 130 else 'as_kamchatka')
        items.append((lab[tid], polys))
    used |= {'United States of America', 'Australia', 'Russia', 'Canada', 'China'}
    for n, polys in countries.items():
        if n not in used and n not in WORLD_SKIP:
            items.append((UNASSIGNED, polys))

    L = grid.raster(items)
    grow_into(L, UNASSIGNED, 14)
    drop_specks(L, 10)
    return finish(grid, L, ids, None, WORLD_MOUNTAINS, 3.2, preview, 'world',
                  river_filter=lambda name, rank: rank <= 2, data=data)

# ---------------------------------------------------------------- THREE KINGDOMS

TK_CITIES = {  # real (lon, lat) of each seat
    'tk_bingzhou': (112.55, 37.87), 'tk_ye': (114.6, 36.3), 'tk_youzhou': (116.4, 39.9),
    'tk_beiping': (120.4, 41.5), 'tk_pingyuan': (116.6, 37.4), 'tk_puyang': (115.6, 35.6),
    'tk_changan': (108.94, 34.26), 'tk_tongguan': (110.25, 34.55), 'tk_luoyang': (112.45, 34.62),
    'tk_hulao': (113.3, 34.85), 'tk_xuchang': (113.85, 34.03), 'tk_xuzhou': (117.6, 34.3),
    'tk_hanzhong': (107.0, 33.07), 'tk_jiange': (105.5, 32.2), 'tk_chengdu': (104.07, 30.67),
    'tk_yongan': (109.5, 31.05), 'tk_nanzhong': (103.8, 26.2),
    'tk_xiangyang': (112.15, 31.9), 'tk_fancheng': (112.5, 33.0), 'tk_jiangling': (112.2, 30.35),
    'tk_chibi': (113.9, 29.85), 'tk_changsha': (112.95, 28.0),
    'tk_hefei': (117.25, 31.85), 'tk_jianye': (118.8, 32.05), 'tk_chaisang': (116.0, 29.2),
    'tk_wu': (120.6, 31.3), 'tk_kuaiji': (119.9, 28.8), 'tk_jiaozhou': (111.3, 23.48),
    'tk_liaodong': (123.17, 41.27), 'tk_baxian': (106.55, 29.56), 'tk_yuexi': (102.27, 27.9),
    'tk_zangke': (106.7, 26.6), 'tk_yongchang': (99.17, 25.12), 'tk_wuling': (111.7, 29.03),
    'tk_lingling': (111.6, 26.43), 'tk_luling': (114.98, 27.11), 'tk_jianan': (119.3, 26.08),
    'tk_panyu': (113.26, 23.13), 'tk_jiaozhi': (105.85, 21.03),
}
HAN_PROVINCES = {'Beijing', 'Tianjin', 'Hebei', 'Shanxi', 'Shandong', 'Henan', 'Shaanxi', 'Ningxia',
                 'Sichuan', 'Chongqing', 'Guizhou', 'Yunnan', 'Hubei', 'Hunan', 'Jiangxi', 'Anhui', 'Jiangsu',
                 'Shanghai', 'Zhejiang', 'Fujian', 'Guangdong', 'Guangxi', 'Liaoning'}
TK_RIVER_COST = {'Huang': 40, 'Chang Jiang': 40, 'Yangtze': 40, 'Jinsha': 25, 'Han': 14}

TK_MOUNTAINS = [
    [(104.5, 34.2), (106.5, 33.9), (108.5, 33.9), (110.5, 33.7)],     # Tần Lĩnh
    [(106.3, 32.5), (108.3, 31.95), (110, 31.6)],                     # Đại Ba Sơn
    [(113.3, 35.4), (113.7, 36.6), (114.2, 38), (114.8, 39.6)],       # Thái Hành
    [(111.0, 36.6), (111.4, 38.1), (111.9, 39.2)],                    # Lữ Lương
    [(116.0, 40.7), (118.0, 40.5), (119.6, 40.3)],                    # Yến Sơn
    [(103.0, 30.3), (103.6, 31.6), (104.6, 32.6)],                    # Long Môn
    [(109.0, 28.6), (110.6, 29.6)],                                   # Vũ Lăng
    [(110.0, 25.5), (112.5, 25.2), (114.6, 24.9)],                    # Nam Lĩnh
    [(116.4, 26.0), (117.9, 27.6)],                                   # Vũ Di
    [(114.4, 31.3), (116.2, 31.0)],                                   # Đại Biệt
    [(117.1, 36.25)],                                                 # Thái Sơn
    [(101.8, 26.0), (103.8, 25.0), (105.6, 26.6)],                    # Vân Quý
    [(101.6, 29.0), (101.8, 32.2)],                                   # rìa cao nguyên Tây Tạng
    [(99.0, 30.0), (97.8, 32.5), (100.0, 34.5)],                      # (đất ngoài) Tây Tạng
]


def equirect_tk(lon, lat):
    S = 6.0
    return (lon - 110.5) * math.cos(math.radians(30)) * S, -(lat - 30.0) * S


def build_tk(data, ids, preview):
    countries = load_countries(os.path.join(data, 'countries-50m.json'))
    admin1 = load_admin1(os.path.join(data, 'ne_50m_admin_1_states_provinces.geojson'))
    rivers = load_rivers(os.path.join(data, 'ne_50m_rivers_lake_centerlines.geojson'))
    # wide extent so the surrounding real land continues past the play zone (no straight cuts)
    grid = Grid(equirect_tk, (84, 138), (8, 54), 0.25)
    n = len(ids)
    NEUTRAL = n + 1

    land = grid.raster([(1, p) for name, p in countries.items() if name != 'Antarctica']) > 0
    prov_names = [name for name, _ in admin1['China']]
    prov = grid.raster([(i + 1, polys) for i, (_, polys) in enumerate(admin1['China'])])
    viet = grid.raster([(1, countries['Vietnam']), (1, countries['Hong Kong']), (1, countries['Macao'])]) > 0

    H, W = land.shape
    zone = np.zeros((H, W), dtype=bool)
    for r in range(H):
        for c in range(W):
            if not land[r, c]:
                continue
            x, z = grid.corner_to_game(c + 0.5, r + 0.5)
            lat = 30.0 - z / 6.0
            lon = 110.5 + x / (math.cos(math.radians(30)) * 6.0)
            p = prov[r, c]
            if p and prov_names[p - 1] in HAN_PROVINCES:
                zone[r, c] = True
            elif viet[r, c] and lat >= 18.0:
                zone[r, c] = True

    # river barriers make borders follow the great rivers
    barrier = np.zeros((H, W), dtype=np.float32)
    for name, cost in TK_RIVER_COST.items():
        lines = [ln for nm, rank, ln in rivers if nm == name and min(p[0] for p in ln) < 122]
        barrier = np.maximum(barrier, grid.draw_lines(lines, 2) * cost)

    # seeds at real coordinates, nudged apart only where the board would be too crowded
    seeds = {tid: np.array(grid.to_game(*TK_CITIES[tid])) for tid in ids}
    for _ in range(80):
        moved = False
        for a in ids:
            for b in ids:
                if a >= b:
                    continue
                d = seeds[b] - seeds[a]
                dist = np.hypot(*d)
                if dist < 8.5:
                    push = (8.5 - dist) / 2 * d / max(dist, 1e-6)
                    seeds[a] -= push * 0.5
                    seeds[b] += push * 0.5
                    moved = True
        if not moved:
            break

    # low-frequency noise so borders wander like real ones instead of Voronoi straight cuts
    rng = np.random.default_rng(7)
    coarse = Image.fromarray((rng.random((H // 18 + 2, W // 18 + 2)) * 255).astype(np.uint8))
    noise = np.array(coarse.resize((W, H), Image.BICUBIC), dtype=np.float32) / 255.0
    fine = Image.fromarray((rng.random((H // 6 + 2, W // 6 + 2)) * 255).astype(np.uint8))
    noise = 0.7 * noise + 0.3 * np.array(fine.resize((W, H), Image.BICUBIC), dtype=np.float32) / 255.0

    # multi-source Dijkstra over the Han zone (cost: distance + river + province crossings)
    INF = 1e18
    dist = np.full((H, W), INF)
    owner = np.zeros((H, W), dtype=np.int32)
    heap = []
    for i, tid in enumerate(ids):
        r, c = grid.cell_of_game(*seeds[tid])
        if not zone[r, c]:  # snap to nearest zone cell
            rs, cs = np.nonzero(zone)
            k = int(np.argmin((rs - r) ** 2 + (cs - c) ** 2))
            r, c = rs[k], cs[k]
            seeds[tid] = np.array(grid.corner_to_game(c + 0.5, r + 0.5))
        dist[r, c] = 0
        owner[r, c] = i + 1
        heapq.heappush(heap, (0.0, r, c, i + 1))
    steps = [(1, 0, 1), (-1, 0, 1), (0, 1, 1), (0, -1, 1), (1, 1, 1.414), (1, -1, 1.414), (-1, 1, 1.414),
             (-1, -1, 1.414)]
    while heap:
        d, r, c, o = heapq.heappop(heap)
        if d > dist[r, c]:
            continue
        for dr, dc, w in steps:
            rr, cc = r + dr, c + dc
            if not (0 <= rr < H and 0 <= cc < W) or not zone[rr, cc]:
                continue
            nd = d + w * (0.4 + 1.6 * noise[rr, cc]) + barrier[rr, cc] * (barrier[r, c] == 0) + (6 if prov[rr, cc] != prov[r, c] else 0)
            if nd < dist[rr, cc]:
                dist[rr, cc] = nd
                owner[rr, cc] = o
                heapq.heappush(heap, (nd, rr, cc, o))

    # neutral land: a band of real land around the play zone whose outer edge wanders,
    # so the board ends in an organic coastline instead of a rectangle
    band = 72
    steps = np.full((H, W), 10**6, dtype=np.int32)
    m = zone.copy()
    steps[m] = 0
    for k in range(1, band + 1):
        grown = dilate(m, 1)
        steps[grown & ~m] = k
        m = grown
    edge = np.array(Image.fromarray((rng.random((H // 28 + 2, W // 28 + 2)) * 255).astype(np.uint8))
                    .resize((W, H), Image.BICUBIC), dtype=np.float32) / 255.0
    keep = land & (steps <= band * (0.45 + 0.55 * edge))
    L = np.where(keep, NEUTRAL, SEA).astype(np.int32)
    L[zone & (owner > 0)] = owner[zone & (owner > 0)]
    # every territory keeps only its seed's piece; stray bits become neighbours' land
    for i, tid in enumerate(ids):
        comps = components(L == i + 1)
        r, c = grid.cell_of_game(*seeds[tid])
        for rs, cs in comps:
            if not np.any((rs == r) & (cs == c)):
                L[rs, cs] = NEUTRAL + 1
    grow_into(L, NEUTRAL + 1, 30)
    drop_specks(L, 10)
    fixed_pos = {tid: seeds[tid] for tid in ids}
    return finish(grid, L, ids, fixed_pos, TK_MOUNTAINS, 2.8, preview, 'three_kingdoms',
                  river_filter=lambda name, rank: rank <= 6, data=data, neutral=NEUTRAL)

# ---------------------------------------------------------------- EUROPE (quick map, 24 territories)

EU_COUNTRIES = {
    'eur_iberia': ['Spain', 'Portugal', 'Andorra'],
    'eur_france': ['France', 'Monaco'],
    'eur_benelux': ['Belgium', 'Netherlands', 'Luxembourg'],
    'eur_britain': ['United Kingdom', 'Jersey', 'Guernsey', 'Isle of Man'],
    'eur_ireland': ['Ireland'],
    'eur_iceland': ['Iceland'],
    'eur_norway': ['Norway'],
    'eur_sweden': ['Sweden', 'Åland'],
    'eur_finland': ['Finland'],
    'eur_denmark': ['Denmark', 'Faeroe Is.'],
    'eur_baltic': ['Estonia', 'Latvia', 'Lithuania'],
    'eur_germany': ['Germany'],
    'eur_alps': ['Switzerland', 'Austria', 'Liechtenstein'],
    'eur_poland': ['Poland'],
    'eur_czech': ['Czechia', 'Slovakia'],
    'eur_hungary': ['Hungary', 'Slovenia', 'Croatia'],
    'eur_italy': ['Italy', 'San Marino', 'Vatican', 'Malta'],
    'eur_balkan': ['Serbia', 'Bosnia and Herz.', 'Montenegro', 'Kosovo'],
    'eur_greece': ['Greece', 'Albania', 'Macedonia'],
    'eur_bulgaria': ['Bulgaria'],
    'eur_romania': ['Romania', 'Moldova'],
    'eur_ukraine': ['Ukraine'],
    'eur_belarus': ['Belarus'],
}

EU_MOUNTAINS = [
    [(5.8, 45.2), (7.5, 46.0), (9.5, 46.4), (12, 47.0), (14.5, 47.2)],         # Alps
    [(-1.5, 43.0), (0.7, 42.7), (2.5, 42.5)],                                  # Pyrenees
    [(-6.5, 43.0), (-4.0, 43.1)],                                              # Cantabrian
    [(6.5, 59.8), (8.5, 61.8), (11.5, 63.3), (14.5, 65.8), (17.5, 68.0)],      # Scandes
    [(18.8, 49.4), (22.5, 48.7), (24.5, 47.6), (25.8, 46.0), (23.5, 45.4)],     # Carpathians
    [(9.0, 44.4), (11.5, 43.9), (13.4, 42.5), (15.4, 40.9), (16.1, 39.3)],      # Apennines
    [(15.5, 45.0), (17.5, 43.6), (19.5, 42.4)],                                # Dinaric Alps
    [(22.5, 43.2), (25.5, 42.7)],                                              # Balkan Mts
    [(-5.4, 56.8), (-4.0, 57.4)],                                              # Scottish Highlands
    [(41.5, 43.4), (44.5, 42.7), (47.0, 41.8)],                                # Caucasus (neutral land)
]


def equirect_eu(lon, lat):
    S = 4.0
    return (lon - 14.0) * math.cos(math.radians(52)) * S, -(lat - 54.0) * S


def build_europe(data, ids, preview):
    countries = load_countries(os.path.join(data, 'countries-50m.json'))
    admin1 = load_admin1(os.path.join(data, 'ne_50m_admin_1_states_provinces.geojson'))
    grid = Grid(equirect_eu, (-30, 62), (31, 73), 0.25)
    n = len(ids)
    NEUTRAL = n + 1
    lab = {tid: i + 1 for i, tid in enumerate(ids)}
    in_frame = lambda poly: -32 < ring_center(poly[0])[0] < 64 and 30 < ring_center(poly[0])[1] < 74

    items, used = [], set()
    for tid, names in EU_COUNTRIES.items():
        for name in names:
            if name not in countries:
                print('  ! missing country', name)
                continue
            items.append((lab[tid], [p for p in countries[name] if in_frame(p)]))
            used.add(name)
    for name, polys in admin1['Russia']:
        polys = [p for p in polys if in_frame(p)]
        if not polys:
            continue
        lon, lat = ring_center(max(polys, key=lambda p: abs(ring_area(p[0])))[0])
        if name == 'Kaliningrad':
            items.append((lab['eur_baltic'], polys))
        elif lon < 41 and 50 < lat < 61:
            items.append((lab['eur_russia'], polys))
        else:
            items.append((NEUTRAL, polys))
    used.add('Russia')
    for name, polys in countries.items():
        if name not in used and name != 'Antarctica':
            items.append((NEUTRAL, [p for p in polys if -32 < ring_center(p[0])[0] < 64 and ring_center(p[0])[1] > 12]))

    L = grid.raster(items)
    drop_specks(L, 10)
    zone = (L >= 1) & (L <= n)

    # neutral land only as a band around the play zone, with a wandering outer edge
    H, W = L.shape
    rng = np.random.default_rng(11)
    band = 56
    steps = np.full((H, W), 10**6, dtype=np.int32)
    m = zone.copy()
    steps[m] = 0
    for k in range(1, band + 1):
        grown = dilate(m, 1)
        steps[grown & ~m] = k
        m = grown
    edge = np.array(Image.fromarray((rng.random((H // 28 + 2, W // 28 + 2)) * 255).astype(np.uint8))
                    .resize((W, H), Image.BICUBIC), dtype=np.float32) / 255.0
    neutral = (L == NEUTRAL) & (steps <= band * (0.45 + 0.55 * edge))
    L[(L == NEUTRAL) & ~neutral] = SEA
    drop_specks(L, 10)
    return finish(grid, L, ids, None, EU_MOUNTAINS, 2.6, preview, 'europe',
                  river_filter=lambda name, rank: rank <= 4, data=data, neutral=NEUTRAL)


# ---------------------------------------------------------------- shared output

def finish(grid, L, ids, fixed_pos, ranges, spacing, preview, key, river_filter, data, neutral=None):
    n = len(ids)
    if preview:
        save_preview(L, os.path.join(preview, f'{key}.png'), n)
    missing = [tid for i, tid in enumerate(ids) if not (L == i + 1).any()]
    if missing:
        raise SystemExit(f'{key}: territories without land: {missing}')

    depth = depth_map(L)
    shapes = trace(L, grid)
    land = L != SEA
    shelf_shapes = trace(dilate(land, 5).astype(np.int32), grid, smooth_iters=14, tol=0.08)

    territories = {}
    for i, tid in enumerate(ids):
        if fixed_pos:
            # giữ gần toạ độ thành thật nhưng dời vào chỗ rộng hơn để đủ chỗ đóng quân
            x, z = fixed_pos[tid]
            r0, c0 = grid.cell_of_game(x, z)
            best, br, bc = -1e9, r0, c0
            for r in range(max(0, r0 - 14), min(L.shape[0], r0 + 15)):
                for c in range(max(0, c0 - 14), min(L.shape[1], c0 + 15)):
                    if L[r, c] != i + 1:
                        continue
                    score = min(depth[r, c], 10) - 0.25 * math.hypot(r - r0, c - c0)
                    if score > best:
                        best, br, bc = score, r, c
            x, z = grid.corner_to_game(bc + 0.5, br + 0.5)
        else:
            r, c = best_interior(L, i + 1, depth)
            x, z = grid.corner_to_game(c + 0.5, r + 0.5)
        sh = shapes[i + 1]
        main = next((k for k, s in enumerate(sh) if point_in_ring(x, z, s['outer'])), 0)
        rr, cc = grid.cell_of_game(x, z)
        territories[tid] = {'pos': [round(float(x), 2), round(float(z), 2)], 'main': main,
                            'room': round(float(depth[rr, cc] * grid.cell), 2),
                            'shapes': export_shapes(sh)}

    rivers = [ln for name, rank, ln in load_rivers(os.path.join(data, 'ne_50m_rivers_lake_centerlines.geojson'))
              if river_filter(name, rank)]
    label_of = lambda v: ids[v - 1] if 1 <= v <= n else None
    play = [sh for lab, s in shapes.items() if 1 <= lab <= n for sh in s]
    xs = [p[0] for sh in play for p in sh['outer']]
    zs = [p[1] for sh in play for p in sh['outer']]
    out = {
        'bounds': [round(float(v), 1) for v in (min(xs), max(xs), min(zs), max(zs))],
        'territories': territories,
        'neutral': export_shapes(shapes.get(neutral, [])) if neutral else [],
        'shelf': export_shapes(shelf_shapes.get(1, [])),
        'rivers': rivers_on_land(grid, land, rivers),
        'mountains': mountain_points(grid, L, ranges, spacing, label_of),
        'landAdjacency': adjacency(L, ids),
    }
    for tid, t in territories.items():
        if t['room'] < 2.2:
            print(f"  tight: {tid} room {t['room']:.2f}")
    contact = {}
    for a, b in ((L[:, :-1], L[:, 1:]), (L[:-1, :], L[1:, :])):
        m = (a != b) & (a > 0) & (b > 0) & (a <= n) & (b <= n)
        for x, y in zip(a[m], b[m]):
            k = (ids[min(x, y) - 1], ids[max(x, y) - 1])
            contact[k] = contact.get(k, 0) + 1
    print('  contacts:', sorted((round(v * grid.cell, 1), k) for k, v in contact.items())[:14])
    nverts = sum(len(s['outer']) for t in territories.values() for s in t['shapes'])
    print(f'{key}: grid {grid.W}x{grid.H}, bounds {out["bounds"]}, {nverts // 2} territory vertices, '
          f'{len(out["rivers"])} rivers, {len(out["mountains"])} peaks')
    return out


def territory_ids(map_id):
    src = open(os.path.join(os.path.dirname(__file__), '..', 'js', 'mapData.js'), encoding='utf-8').read()
    start = src.index(f'  {map_id}: {{')
    end = src.index('gateBridges', start)
    import re
    return re.findall(r"\{ id: '([a-z_]+)', name: '[^']*', continent:", src[start:end])


def main():
    data = sys.argv[1]
    preview = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    out = {
        'world': build_world(data, territory_ids('world'), preview),
        'three_kingdoms': build_tk(data, territory_ids('three_kingdoms'), preview),
        'europe': build_europe(data, territory_ids('europe'), preview),
    }
    # one module per map so the game only downloads the map being played
    folder = os.path.join(os.path.dirname(__file__), '..', 'js', 'geo')
    os.makedirs(folder, exist_ok=True)
    for key, data_out in out.items():
        target = os.path.join(folder, f'{key}.js')
        with open(target, 'w', encoding='utf-8') as f:
            f.write('// Generated by tools/build_geo_maps.py from Natural Earth 1:50m (public domain). Do not edit.
')
            f.write('export default ')
            json.dump(data_out, f, separators=(',', ':'))
            f.write(';
')
        print(f'wrote js/geo/{key}.js', os.path.getsize(target) // 1024, 'KB')

if __name__ == '__main__':
    main()
