import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.util.*;

/**
 * Grid router for the LC-C24 / LC-C60 boards. Negotiated congestion: nets may first overlap at a price, the price grows until no
 * clearance is violated. Clearances are given per pair of net classes, so the isolation distances are part of the search.
 * Usage: java Router.java in.txt out.txt [max rounds] [max seconds]
 */
public class Router {
    static double W, H, G, edge = 0.45, EPS = 0.004, H2H = 0.27;
    static int nx, ny, nl, P2;
    static int[] layCost, layDir;         // cost in percent, 0 = no signal tracks; 1 horizontal, 2 vertical preferred

    static class Net {
        String name, miss = ""; int id, cls, prio, fails; double w, neck, viaD, viaH, len; boolean open = true;
        List<Pad> pads = new ArrayList<>(); List<Seg> fixed = new ArrayList<>(), segs = new ArrayList<>(); List<double[]> fvias = new ArrayList<>(), vias = new ArrayList<>(), planes = new ArrayList<>();
        int[] cells = new int[0]; int[] vcells = new int[0]; byte[] wide = new byte[0]; List<Path> paths = new ArrayList<>(), bp = new ArrayList<>(); List<Seg> bs = new ArrayList<>(); List<double[]> bv = new ArrayList<>(); boolean bo;
        void save() { bs = new ArrayList<>(segs); bv = new ArrayList<>(vias); bp = new ArrayList<>(paths); bo = open; }
        void load() { segs = new ArrayList<>(bs); vias = new ArrayList<>(bv); paths = new ArrayList<>(bp); open = bo; for (Path p : paths) p.bad = false; }
    }
    /** One connection to a plane; kept as long as nothing is in conflict with it. */
    static class Path { int comp; Path parent; List<Seg> segs; List<double[]> vias; int[] cells; List<Integer> vc; boolean bad; }
    static class Pad { int net, mask; double x, y, w, h, r, hole, c; }
    static class Seg { int lay; double w, x1, y1, x2, y2; Seg(int l, double w, double a, double b, double c, double d) { lay = l; this.w = w; x1 = a; y1 = b; x2 = c; y2 = d; } }
    static class Keep { int mask; boolean trk, via; double x0, y0, x1, y1; long except; }

    static List<Net> nets = new ArrayList<>();
    static List<Pad> pads = new ArrayList<>();
    static List<Keep> keeps = new ArrayList<>();
    static double[][] clr;
    static byte[] hardW, hardN, hardV, own, mark;      // mark: 1 = tree, 2 = target
    static short[] softT, softN, softV;
    static float[] hist, histV, g;
    static int[] from, stamp;
    static int st = 0;

    static double len(double x, double y) { return Math.sqrt(x * x + y * y); }
    static double dSeg(double px, double py, double ax, double ay, double bx, double by) {
        double dx = bx - ax, dy = by - ay, l = dx * dx + dy * dy, t = l == 0 ? 0 : ((px - ax) * dx + (py - ay) * dy) / l;
        t = Math.max(0, Math.min(1, t));
        return len(px - ax - t * dx, py - ay - t * dy);
    }
    static double dPad(double px, double py, Pad p) {
        double dx = Math.abs(px - p.x) - (p.w / 2 - p.r), dy = Math.abs(py - p.y) - (p.h / 2 - p.r);
        if (dx <= 0 && dy <= 0) return Math.max(dx, dy) - p.r;
        return len(Math.max(dx, 0), Math.max(dy, 0)) - p.r;
    }
    static int lo(double v) { return Math.max(0, (int) Math.ceil(v / G - 1e-9)); }
    static int hx(double v) { return Math.min(nx - 1, (int) Math.floor(v / G + 1e-9)); }
    static int hy(double v) { return Math.min(ny - 1, (int) Math.floor(v / G + 1e-9)); }

    static void pad(byte[] m, int lay, Pad p, double d) {
        int off = lay * P2;
        for (int j = lo(p.y - p.h / 2 - d), j1 = hy(p.y + p.h / 2 + d); j <= j1; j++) for (int i = lo(p.x - p.w / 2 - d), i1 = hx(p.x + p.w / 2 + d); i <= i1; i++)
            if (dPad(i * G, j * G, p) < d - EPS) m[off + j * nx + i] = 1;
    }
    static void seg(byte[] m, short[] s, int lay, Seg q, double d) {
        d += q.w / 2; int off = lay * P2;
        for (int j = lo(Math.min(q.y1, q.y2) - d), j1 = hy(Math.max(q.y1, q.y2) + d); j <= j1; j++) for (int i = lo(Math.min(q.x1, q.x2) - d), i1 = hx(Math.max(q.x1, q.x2) + d); i <= i1; i++)
            if (dSeg(i * G, j * G, q.x1, q.y1, q.x2, q.y2) < d - EPS) { if (m != null) m[off + j * nx + i] = 1; else s[off + j * nx + i]++; }
    }
    static void circ(byte[] m, short[] s, int lay, double x, double y, double d) {
        int off = lay * P2;
        for (int j = lo(y - d), j1 = hy(y + d); j <= j1; j++) for (int i = lo(x - d), i1 = hx(x + d); i <= i1; i++)
            if (len(i * G - x, j * G - y) < d - EPS) { if (m != null) m[off + j * nx + i] = 1; else s[off + j * nx + i]++; }
    }
    static boolean signal(int l) { return layCost[l] > 0; }

    /** Fixed obstacles as one kind of net (class, widths, via) sees them: number of pads, keep-outs and fixed tracks that forbid a cell. */
    static class Fix { short[] w, n, v, st, sn, sv; int cls; double hw, hn, hv, vh; }
    static Map<String, Fix> fixes = new HashMap<>();
    static void add(Fix F, Net N, Pad p, int d) {
        double hw = N.w / 2, hn = N.neck / 2, hv = N.viaD / 2, c = p.net < 0 ? p.c : clr[N.cls][nets.get(p.net).cls];
        for (int l = 0; l < nl; l++) if ((p.mask >> l & 1) == 1 && signal(l)) { pad(F.w, l, p, hw + c, d); pad(F.n, l, p, hn + c, d); }
        pad(F.v, 0, p, hv + c, d);
    }
    static void add(Fix F, Net N, Net M, int d) {
        double hw = N.w / 2, hn = N.neck / 2, hv = N.viaD / 2, c = clr[N.cls][M.cls];
        for (Seg s : M.fixed) { if (signal(s.lay)) { seg(F.w, s.lay, s, hw + c, d); seg(F.n, s.lay, s, hn + c, d); } seg(F.v, 0, s, hv + c, d); }
        for (double[] v : M.fvias) { for (int l = 0; l < nl; l++) if (signal(l)) { circ(F.w, l, v[0], v[1], v[2] / 2 + hw + c, d); circ(F.n, l, v[0], v[1], v[2] / 2 + hn + c, d); }
            circ(F.v, 0, v[0], v[1], Math.max((v[2] + N.viaD) / 2 + c, (v[3] + N.viaH) / 2 + H2H), d); }
    }
    static Fix fix(Net N) {
        String key = N.cls + "/" + N.w + "/" + N.neck + "/" + N.viaD + "/" + N.viaH;
        Fix F = fixes.get(key); if (F != null) return F;
        F = new Fix(); F.w = new short[P2 * nl]; F.n = new short[P2 * nl]; F.v = new short[P2]; F.st = new short[P2 * nl]; F.sn = new short[P2 * nl]; F.sv = new short[P2]; F.cls = N.cls; F.hw = N.w / 2; F.hn = N.neck / 2; F.hv = N.viaD / 2; F.vh = N.viaH;
        double hw = N.w / 2, hn = N.neck / 2, hv = N.viaD / 2;
        for (int j = 0; j < ny; j++) for (int i = 0; i < nx; i++) {
            double e = Math.min(Math.min(i * G, W - i * G), Math.min(j * G, H - j * G)); int c = j * nx + i;
            if (e < edge + hv - EPS) F.v[c]++;
            for (int l = 0; l < nl; l++) { if (e < edge + hw - EPS) F.w[l * P2 + c]++; if (e < edge + hn - EPS) F.n[l * P2 + c]++; }
        }
        for (Keep k : keeps) {
            if ((k.except >> N.cls & 1) == 1) continue;
            for (int l = 0; l < nl; l++) if ((k.mask >> l & 1) == 1) { if (k.trk) { box(F.w, l, k, hw); box(F.n, l, k, hn); } if (k.via) box(F.v, 0, k, hv); }
        }
        for (Pad p : pads) { add(F, N, p, 1); if (p.hole > 0) circ(F.v, 0, p.x, p.y, p.hole / 2 + N.viaH / 2 + H2H, 1); }
        for (Net M : nets) add(F, N, M, 1);
        fixes.put(key, F); return F;
    }
    /** Put the movable tracks of net M into the maps of all kinds of nets (d = 1) or take them out (d = -1). */
    static void soft(Net M, int d) {
        if (M.segs.isEmpty() && M.vias.isEmpty()) return;
        fixes.values().parallelStream().forEach(F -> {
            double c = clr[F.cls][M.cls]; boolean two = F.hn < F.hw;
            for (Seg s : M.segs) { seg(F.st, s.lay, s, F.hw + c, d); if (two) seg(F.sn, s.lay, s, F.hn + c, d); seg(F.sv, 0, s, F.hv + c, d); }
            for (double[] v : M.vias) { for (int l = 0; l < nl; l++) if (signal(l)) { circ(F.st, l, v[0], v[1], v[2] / 2 + F.hw + c, d); if (two) circ(F.sn, l, v[0], v[1], v[2] / 2 + F.hn + c, d); }
                circ(F.sv, 0, v[0], v[1], Math.max(v[2] / 2 + F.hv + c, (v[3] + F.vh) / 2 + H2H), d); }
        });
    }
    /** Obstacle maps as net N sees them. hard = pads, keep-outs, fixed copper; soft = tracks of other nets that can still move. */
    static void maps(Net N) {
        Arrays.fill(own, (byte) 0);
        Fix F = fix(N); softT = F.st; softN = F.hn < F.hw ? F.sn : F.st; softV = F.sv;
        for (Pad p : N.pads) add(F, N, p, -1);          // the own copper is no obstacle
        add(F, N, N, -1);
        for (int c = 0; c < hardW.length; c++) { hardW[c] = (byte) (F.w[c] > 0 ? 1 : 0); hardN[c] = (byte) (F.n[c] > 0 ? 1 : 0); }
        for (int c = 0; c < P2; c++) hardV[c] = (byte) (F.v[c] > 0 ? 1 : 0);
        for (Pad p : N.pads) add(F, N, p, 1);
        add(F, N, N, 1);
        for (Pad p : N.pads) { if (p.hole == 0) pad(hardV, 0, p, N.viaH / 2 + 0.1); for (int l = 0; l < nl; l++) if ((p.mask >> l & 1) == 1) padCells(p, l, own, (byte) 1); }     // no via in an SMD pad
        for (double[] v : N.fvias) circ(hardV, null, 0, v[0], v[1], (v[3] + N.viaH) / 2 + H2H);
    }
    static void pad(short[] m, int lay, Pad p, double d, int s) {
        int off = lay * P2;
        for (int j = lo(p.y - p.h / 2 - d), j1 = hy(p.y + p.h / 2 + d); j <= j1; j++) for (int i = lo(p.x - p.w / 2 - d), i1 = hx(p.x + p.w / 2 + d); i <= i1; i++) if (dPad(i * G, j * G, p) < d - EPS) m[off + j * nx + i] += s;
    }
    static void seg(short[] m, int lay, Seg q, double d, int s) {
        d += q.w / 2; int off = lay * P2;
        for (int j = lo(Math.min(q.y1, q.y2) - d), j1 = hy(Math.max(q.y1, q.y2) + d); j <= j1; j++) for (int i = lo(Math.min(q.x1, q.x2) - d), i1 = hx(Math.max(q.x1, q.x2) + d); i <= i1; i++) if (dSeg(i * G, j * G, q.x1, q.y1, q.x2, q.y2) < d - EPS) m[off + j * nx + i] += s;
    }
    static void circ(short[] m, int lay, double x, double y, double d, int s) {
        int off = lay * P2;
        for (int j = lo(y - d), j1 = hy(y + d); j <= j1; j++) for (int i = lo(x - d), i1 = hx(x + d); i <= i1; i++) if (len(i * G - x, j * G - y) < d - EPS) m[off + j * nx + i] += s;
    }
    static void box(short[] m, int lay, Keep k, double d) {
        int off = lay * P2;
        for (int j = lo(k.y0 - d + 1e-6), j1 = hy(k.y1 + d - 1e-6); j <= j1; j++) for (int i = lo(k.x0 - d + 1e-6), i1 = hx(k.x1 + d - 1e-6); i <= i1; i++) m[off + j * nx + i]++;
    }
    static void padCells(Pad p, int l, byte[] m, byte val) {
        boolean any = false; double need = Math.min(nets.get(p.net).neck / 2, Math.min(p.w, p.h) / 2 - G / 2);
        for (int j = lo(p.y - p.h / 2), j1 = hy(p.y + p.h / 2); j <= j1; j++) for (int i = lo(p.x - p.w / 2), i1 = hx(p.x + p.w / 2); i <= i1; i++)
            if (-dPad(i * G, j * G, p) >= need - 1e-6) { m[l * P2 + j * nx + i] = val; any = true; }
        if (!any) m[l * P2 + (int) Math.round(p.y / G) * nx + (int) Math.round(p.x / G)] = val;
    }

    // ---------------------------------------------------------------- search
    static long[] heap = new long[1 << 20]; static int hn;
    static void push(float f, int c) {
        if (hn + 1 >= heap.length) heap = Arrays.copyOf(heap, heap.length * 2);
        long v = ((long) Float.floatToIntBits(f) << 32) | (c & 0xffffffffL); int i = hn++;
        while (i > 0) { int p = (i - 1) >> 1; if (heap[p] <= v) break; heap[i] = heap[p]; i = p; }
        heap[i] = v;
    }
    static long pop() {
        long r = heap[0], v = heap[--hn]; int i = 0;
        while (true) { int c = 2 * i + 1; if (c >= hn) break; if (c + 1 < hn && heap[c + 1] < heap[c]) c++; if (heap[c] >= v) break; heap[i] = heap[c]; i = c; }
        heap[i] = v; return r;
    }
    static final int[] DX = {1, 1, 0, -1, -1, -1, 0, 1}, DY = {0, 1, 1, 1, 0, -1, -1, -1};
    static double pf = 0.5; static double VIA = 8;      // via price in mm of track

    /** Path from the tree (mark 1) to a target (mark 2). bounds of the targets give the estimate. */
    static int search(Net N, int[] srcCells, int ns, int tx0, int ty0, int tx1, int ty1, boolean anyLayer) {
        st++; hn = 0; int base = layBase; capped = false;
        for (int k = 0; k < ns; k++) { int c = srcCells[k]; g[c] = 0; from[c] = -1; stamp[c] = st; push(est(c, tx0, ty0, tx1, ty1), c); }
        long pops = 0; boolean thin = N.neck < N.w - 1e-6;
        while (hn > 0) {
            long v = pop(); int c = (int) v; float f = Float.intBitsToFloat((int) (v >> 32));
            int l = c / P2, r = c - l * P2, j = r / nx, i = r - j * nx; float gc = g[c];
            if (f > gc + est(c, tx0, ty0, tx1, ty1) + 1e-3f) continue;
            if (mark[c] == 2) return c;
            if (++pops > 60_000_000) { capped = true; return -1; }       // long nets across a 171 mm board need many steps
            int pd = from[c] >= 0 && from[c] / P2 == l ? dir(from[c] - l * P2, r) : -1;
            if (signal(l)) for (int d = 0; d < 8; d++) {
                int a = i + DX[d], b = j + DY[d]; if (a < 0 || b < 0 || a >= nx || b >= ny) continue;
                int q = l * P2 + b * nx + a; float step = (d & 1) == 0 ? 1f : 1.4142f;
                boolean o = own[q] == 1; float m = layCost[l] / 100f;
                if (!o) { int s = softT[q]; if (hardW[q] == 1) { if (hardN[q] == 1 || !near(N, q)) continue; m *= 1.2f; s = softN[q]; } else if (s > 0 && thin && softN[q] < s && near(N, q)) { m *= 1.2f; s = softN[q]; }
                    if (layDir[l] == 1 && DX[d] == 0 || layDir[l] == 2 && DY[d] == 0) m *= 1.25f;
                    m *= 1 + hist[q]; if (s > 0) m += (float) pf * s * 4; }
                float ng = gc + step * m * (float) G;
                if (pd >= 0 && pd != d) { int t = Math.abs(pd - d); t = Math.min(t, 8 - t); if (t > 2) continue; ng += 0.06f * t * t; }
                if (stamp[q] != st || ng < g[q] - 1e-5f) { stamp[q] = st; g[q] = ng; from[q] = c; push(ng + est(q, tx0, ty0, tx1, ty1), q); }
            }
            if (hardV[r] == 0) {
                float vc = (float) VIA * (1 + histV[r]) * 0.25f + (float) pf * softV[r] * 3;
                for (int k = 0; k < nl; k++) { if (k == l) continue; int q = k * P2 + r; if (!signal(k) && mark[q] != 2) continue;
                    if (signal(k) && mark[q] == 0 && hardW[q] == 1 && hardN[q] == 1) continue;
                    float ng = gc + vc; if (stamp[q] != st || ng < g[q] - 1e-5f) { stamp[q] = st; g[q] = ng; from[q] = c; push(ng + est(q, tx0, ty0, tx1, ty1), q); } }
            }
        }
        return -1;
    }
    static int layBase = 0; static boolean capped = false;
    static int dir(int a, int b) { int dj = b / nx - a / nx, di = b % nx - a % nx; for (int d = 0; d < 8; d++) if (DX[d] == di && DY[d] == dj) return d; return -1; }
    static float est(int c, int x0, int y0, int x1, int y1) {
        int r = c % P2, j = r / nx, i = r - j * nx; float dx = Math.max(Math.max(x0 - i, i - x1), 0), dy = Math.max(Math.max(y0 - j, j - y1), 0);
        return (float) G * minCost * (Math.max(dx, dy) + 0.4142f * Math.min(dx, dy));
    }
    static float minCost = 1;
    static byte[] nearMap;
    static boolean near(Net N, int q) { return nearMap[q % P2] == 1; }

    static boolean route(Net N) {
        boolean keepOld = !N.planes.isEmpty() && !ripAll; thinNet = N.neck < N.w - 1e-6;
        if (keepOld) { boolean more = true; while (more) { more = false; for (Path p : N.paths) if (!p.bad && p.parent != null && p.parent.bad) { p.bad = true; more = true; } } N.paths.removeIf(p -> p.bad); } else N.paths.clear();
        N.miss = ""; soft(N, -1); N.segs.clear(); N.vias.clear(); Arrays.fill(mark, (byte) 0);
        maps(N);
        Arrays.fill(nearMap, (byte) 0);
        for (Pad p : N.pads) { double d = Math.max(1.6, 2.5 * N.w); if (N.w > N.neck + 1e-6) circ(nearMap, null, 0, p.x, p.y, d + Math.max(p.w, p.h) / 2); }
        // components: pads joined by fixed tracks or planes
        int n = N.pads.size(); int[] comp = new int[n]; for (int i = 0; i < n; i++) comp[i] = i;
        boolean pl = !N.planes.isEmpty();
        boolean[] onPlane = new boolean[n];
        if (pl) for (int i = 0; i < n; i++) { Pad p = N.pads.get(i); for (double[] q : N.planes) if (p.hole > 0 && in(q, p.x, p.y)) onPlane[i] = true; }
        for (int i = 0; i < n; i++) for (int k = i + 1; k < n; k++) { boolean j = onPlane[i] && onPlane[k] || (N.pads.get(i).mask & N.pads.get(k).mask) != 0 && overlap(N.pads.get(i), N.pads.get(k)); if (j) join(comp, i, k); }
        if (!N.fixed.isEmpty()) { int m = N.fixed.size(); int[] fc = new int[m + n]; for (int i = 0; i < m + n; i++) fc[i] = i;
            for (int i = 0; i < m; i++) { Seg a = N.fixed.get(i);
                for (int k = i + 1; k < m; k++) { Seg b = N.fixed.get(k); if ((a.lay == b.lay || viaAt(N, a, b)) && (touch(a, b) || touch(b, a))) join(fc, i, k); }
                for (int k = 0; k < n; k++) { Pad p = N.pads.get(k); if ((p.mask >> a.lay & 1) == 1 && (dPad(a.x1, a.y1, p) < 0.01 || dPad(a.x2, a.y2, p) < 0.01 || dSeg(p.x, p.y, a.x1, a.y1, a.x2, a.y2) < 0.02)) join(fc, i, m + k); } }
            for (int i = 0; i < n; i++) for (int k = i + 1; k < n; k++) if (fc[m + i] == fc[m + k]) join(comp, i, k); }
        List<Integer> path = new ArrayList<>(); int[] srcBuf = new int[1024]; boolean ok = true;
        Set<Integer> vs = new HashSet<>();
        // plane nets: every component that is not on the plane gets its own connection
        Set<Integer> done = new HashSet<>();
        if (pl) { for (double[] q : N.planes) { int l = (int) q[0]; Keep k = new Keep(); k.x0 = q[1] + 0.5; k.y0 = q[2] + 0.5; k.x1 = q[3] - 0.5; k.y1 = q[4] - 0.5; int off = l * P2;
                for (int j = lo(k.y0), j1 = hy(k.y1); j <= j1; j++) for (int i = lo(k.x0), i1 = hx(k.x1); i <= i1; i++) mark[off + j * nx + i] = 2; }
            for (int i = 0; i < n; i++) if (onPlane[i]) done.add(comp[i]);
        }
        Map<Integer, Path> at = new HashMap<>();
        for (Path p : N.paths) { done.add(p.comp); N.segs.addAll(p.segs); N.vias.addAll(p.vias); for (double[] v : p.vias) ring(N, v); for (int c : p.cells) { path.add(c); at.put(c, p); } /* plane nets: every part goes to the plane itself, not to the path of another part */ vs.addAll(p.vc); for (int i = 0; i < n; i++) if (comp[i] == p.comp) { markPad(N.pads.get(i), (byte) 2); for (int l = 0; l < nl; l++) if ((N.pads.get(i).mask >> l & 1) == 1 && signal(l)) for (int c : cellsOf(N.pads.get(i), l)) at.put(c, p); } }
        Integer first = null;
        List<Integer> order = new ArrayList<>(); for (int i = 0; i < n; i++) if (!order.contains(comp[i])) order.add(comp[i]);
        if (!pl) { first = order.get(0); done.add(first); for (int i = 0; i < n; i++) if (comp[i] == first) markPad(N.pads.get(i), (byte) 1); for (Seg s : N.fixed) if (segComp(N, s, comp) == first) markSeg(s, (byte) 1);
            int[] bb = {nx, ny, 0, 0};
            while (done.size() < order.size()) {
                int ns = 0; for (int i = 0; i < n; i++) if (!done.contains(comp[i])) { markPad(N.pads.get(i), (byte) 2); }
                for (Seg s : N.fixed) { int c = segComp(N, s, comp); if (c >= 0 && !done.contains(c)) markSeg(s, (byte) 2); }
                bb[0] = nx; bb[1] = ny; bb[2] = 0; bb[3] = 0;
                for (int c = 0; c < mark.length; c++) { if (mark[c] == 0) continue; if (mark[c] == 1) { if (ns == srcBuf.length) srcBuf = Arrays.copyOf(srcBuf, ns * 2); srcBuf[ns++] = c; } else { int r = c % P2; bb[0] = Math.min(bb[0], r % nx); bb[2] = Math.max(bb[2], r % nx); bb[1] = Math.min(bb[1], r / nx); bb[3] = Math.max(bb[3], r / nx); } }
                int e = search(N, srcBuf, ns, bb[0], bb[1], bb[2], bb[3], true);
                if (e < 0) { ok = false; if (capped) N.miss += " [search limit]"; capped = false; for (int i = 0; i < n; i++) if (!done.contains(comp[i])) N.miss += String.format(Locale.ROOT, " (%.2f, %.2f)", N.pads.get(i).x, N.pads.get(i).y); break; }
                int hit = -1; for (int i = 0; i < n; i++) if (!done.contains(comp[i]) && cellIn(N.pads.get(i), e)) hit = comp[i];
                if (hit < 0) for (Seg s : N.fixed) { int c = segComp(N, s, comp); if (c >= 0 && !done.contains(c) && s.lay == e / P2 && dSeg(e % P2 % nx * G, e % P2 / nx * G, s.x1, s.y1, s.x2, s.y2) < G) hit = c; }
                if (hit < 0) { ok = false; break; }
                add(N, e, path, vs); done.add(hit); for (int i = 0; i < n; i++) if (comp[i] == hit) markPad(N.pads.get(i), (byte) 1); for (Seg s : N.fixed) if (segComp(N, s, comp) == hit) markSeg(s, (byte) 1);
            }
        } else for (int c0 : order) {
            if (done.contains(c0)) continue;
            int ns = 0;
            for (int i = 0; i < n; i++) if (comp[i] == c0) { Pad p = N.pads.get(i); for (int l = 0; l < nl; l++) if ((p.mask >> l & 1) == 1 && signal(l)) { byte[] tmp = scratch; for (int c : cellsOf(p, l)) { if (ns == srcBuf.length) srcBuf = Arrays.copyOf(srcBuf, ns * 2); srcBuf[ns++] = c; mark[c] = 0; } } }
            int e = search(N, srcBuf, ns, 0, 0, nx, ny, true);
            if (e < 0) { ok = false; for (int i = 0; i < n; i++) if (comp[i] == c0) N.miss += String.format(Locale.ROOT, " (%.2f, %.2f)", N.pads.get(i).x, N.pads.get(i).y); continue; }
            int s0 = N.segs.size(), v0 = N.vias.size(), p0 = path.size(); Path q = new Path(); q.comp = c0; q.parent = at.get(e);
            add(N, e, path, vs); done.add(c0);
            q.segs = new ArrayList<>(N.segs.subList(s0, N.segs.size())); q.vias = new ArrayList<>(N.vias.subList(v0, N.vias.size())); q.vc = new ArrayList<>(); for (double[] v : q.vias) q.vc.add((int) Math.round(v[1] / G) * nx + (int) Math.round(v[0] / G));
            q.cells = new int[path.size() - p0]; for (int i = p0; i < path.size(); i++) { int c = path.get(i); q.cells[i - p0] = c; at.putIfAbsent(c, q); }
            N.paths.add(q);
            for (int i = 0; i < n; i++) if (comp[i] == c0) { markPad(N.pads.get(i), (byte) 2); for (int l = 0; l < nl; l++) if ((N.pads.get(i).mask >> l & 1) == 1 && signal(l)) for (int c : cellsOf(N.pads.get(i), l)) at.put(c, q); }
        }
        N.cells = new int[path.size()]; for (int i = 0; i < N.cells.length; i++) N.cells[i] = path.get(i);
        N.vcells = new int[vs.size()]; int q = 0; for (int v : vs) N.vcells[q++] = v;
        N.open = !ok; soft(N, 1);
        return ok;
    }
    static byte[] scratch;
    static boolean viaAt(Net N, Seg a, Seg b) { for (double[] v : N.fvias) if (dSeg(v[0], v[1], a.x1, a.y1, a.x2, a.y2) < 0.05 && dSeg(v[0], v[1], b.x1, b.y1, b.x2, b.y2) < 0.05) return true; return false; }
    static boolean touch(Seg a, Seg b) { return dSeg(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2) < 0.05 || dSeg(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2) < 0.05; }
    static boolean overlap(Pad a, Pad b) { return Math.abs(a.x - b.x) < (a.w + b.w) / 2 - 1e-3 && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - 1e-3; }
    static void join(int[] c, int a, int b) { int x = c[a], y = c[b]; if (x != y) for (int i = 0; i < c.length; i++) if (c[i] == y) c[i] = x; }
    static boolean in(double[] q, double x, double y) { return x > q[1] && x < q[3] && y > q[2] && y < q[4]; }
    static void markPad(Pad p, byte v) { for (int l = 0; l < nl; l++) if ((p.mask >> l & 1) == 1 && signal(l)) padCells(p, l, mark, v); }
    static List<Integer> cellsOf(Pad p, int l) {
        List<Integer> r = new ArrayList<>(); double need = Math.min(nets.get(p.net).neck / 2, Math.min(p.w, p.h) / 2 - G / 2);
        for (int j = lo(p.y - p.h / 2), j1 = hy(p.y + p.h / 2); j <= j1; j++) for (int i = lo(p.x - p.w / 2), i1 = hx(p.x + p.w / 2); i <= i1; i++)
            if (-dPad(i * G, j * G, p) >= need - 1e-6) r.add(l * P2 + j * nx + i);
        if (r.isEmpty()) r.add(l * P2 + (int) Math.round(p.y / G) * nx + (int) Math.round(p.x / G));
        return r;
    }
    static boolean cellIn(Pad p, int c) { int l = c / P2; return (p.mask >> l & 1) == 1 && cellsOf(p, l).contains(c); }
    static void markSeg(Seg s, byte v) { int k = (int) (len(s.x2 - s.x1, s.y2 - s.y1) / G) + 1; for (int i = 0; i <= k; i++) { int a = (int) Math.round((s.x1 + (s.x2 - s.x1) * i / k) / G), b = (int) Math.round((s.y1 + (s.y2 - s.y1) * i / k) / G); if (dSeg(a * G, b * G, s.x1, s.y1, s.x2, s.y2) < s.w / 2) mark[s.lay * P2 + b * nx + a] = v; } }
    static int segComp(Net N, Seg s, int[] comp) {      // component of a fixed track: follow the chain of fixed tracks to a pad
        Set<Seg> seen = new HashSet<>(); Deque<Seg> q = new ArrayDeque<>(); q.add(s); seen.add(s);
        while (!q.isEmpty()) { Seg a = q.poll(); for (int k = 0; k < N.pads.size(); k++) { Pad p = N.pads.get(k); if ((p.mask >> a.lay & 1) == 1 && (dPad(a.x1, a.y1, p) < 0.01 || dPad(a.x2, a.y2, p) < 0.01 || dSeg(p.x, p.y, a.x1, a.y1, a.x2, a.y2) < 0.02)) return comp[k]; }
            for (Seg b : N.fixed) if (!seen.contains(b) && (a.lay == b.lay || viaAt(N, a, b)) && (touch(a, b) || touch(b, a))) { seen.add(b); q.add(b); } }
        return -1;
    }

    /** Store the path that ends at cell e: cells, vias and joined track pieces. */
    static void add(Net N, int e, List<Integer> all, Set<Integer> vs) {
        List<Integer> p = new ArrayList<>(); for (int c = e; c >= 0; c = from[c]) p.add(c);
        for (int c : p) { all.add(c); mark[c] = N.planes.isEmpty() ? (byte) 1 : mark[c]; }
        int a = 0, v0 = N.vias.size();
        for (int i = 1; i < p.size(); i++) {
            int c = p.get(i), b = p.get(i - 1);
            if (c / P2 != b / P2) { if (i - 1 > a) piece(N, p, a, i - 1); int r = c % P2; if (!vs.contains(r)) N.vias.add(new double[]{r % nx * G, r / nx * G, N.viaD, N.viaH}); vs.add(r); a = i; }
        }
        if (p.size() - 1 > a) piece(N, p, a, p.size() - 1);
        for (double[] v : N.vias.subList(v0, N.vias.size())) ring(N, v);
    }
    /** No second via of the same net so close that the drill holes touch; the same place may be used again. */
    static void ring(Net N, double[] v) { int r = (int) Math.round(v[1] / G) * nx + (int) Math.round(v[0] / G); byte o = hardV[r]; circ(hardV, null, 0, v[0], v[1], (v[3] + N.viaH) / 2 + H2H); hardV[r] = o; }
    static boolean narrow(int q) { return hardW[q] == 1 || softT[q] > 0 && softN[q] < softT[q] && thinNet && nearMap[q % P2] == 1; }
    static boolean thinNet;
    static void piece(Net N, List<Integer> p, int a, int b) {
        int l = p.get(a) / P2, s = a;
        for (int i = a + 1; i <= b; i++) {
            boolean end = i == b, w0 = narrow(p.get(i - 1)) || narrow(p.get(i));
            if (!end) { int d0 = dir(p.get(i - 1) % P2, p.get(i) % P2), d1 = dir(p.get(i) % P2, p.get(i + 1) % P2); boolean w1 = narrow(p.get(i)) || narrow(p.get(i + 1)); end = d0 != d1 || w0 != w1; }
            if (end) { int u = p.get(s) % P2, v = p.get(i) % P2; N.segs.add(new Seg(l, w0 ? N.neck : N.w, u % nx * G, u / nx * G, v % nx * G, v / nx * G)); s = i; }
        }
    }

    static boolean ripAll = false; static List<String> bestLog = new ArrayList<>();
    static double dSS(Seg a, Seg b) {
        double d1 = cross(b, a.x1, a.y1), d2 = cross(b, a.x2, a.y2), d3 = cross(a, b.x1, b.y1), d4 = cross(a, b.x2, b.y2);
        if (d1 * d2 < 0 && d3 * d4 < 0) return 0;
        return Math.min(Math.min(dSeg(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2), dSeg(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2)), Math.min(dSeg(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2), dSeg(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2)));
    }
    static double cross(Seg s, double x, double y) { return (s.x2 - s.x1) * (y - s.y1) - (s.y2 - s.y1) * (x - s.x1); }
    static boolean far(Seg a, Seg b, double d) { return Math.min(a.x1, a.x2) - d > Math.max(b.x1, b.x2) || Math.min(b.x1, b.x2) - d > Math.max(a.x1, a.x2) || Math.min(a.y1, a.y2) - d > Math.max(b.y1, b.y2) || Math.min(b.y1, b.y2) - d > Math.max(a.y1, a.y2); }

    /** Real violations between movable copper of two nets; teaches the history map, marks plane connections as bad. */
    static int violations(List<Net> L, Set<Net> bad, List<double[]> spots) {
        int k = 0; double[][] bb = new double[L.size()][];
        for (int i = 0; i < L.size(); i++) { double[] q = {1e9, 1e9, -1e9, -1e9}; for (Seg s : L.get(i).segs) { q[0] = Math.min(q[0], Math.min(s.x1, s.x2)); q[1] = Math.min(q[1], Math.min(s.y1, s.y2)); q[2] = Math.max(q[2], Math.max(s.x1, s.x2)); q[3] = Math.max(q[3], Math.max(s.y1, s.y2)); } for (double[] v : L.get(i).vias) { q[0] = Math.min(q[0], v[0]); q[1] = Math.min(q[1], v[1]); q[2] = Math.max(q[2], v[0]); q[3] = Math.max(q[3], v[1]); } bb[i] = q; }
        for (int i = 0; i < L.size(); i++) for (int j = i + 1; j < L.size(); j++) {
            Net A = L.get(i), C = L.get(j); double c = clr[A.cls][C.cls], m = c + 4;
            if (bb[i][0] - m > bb[j][2] || bb[j][0] - m > bb[i][2] || bb[i][1] - m > bb[j][3] || bb[j][1] - m > bb[i][3]) continue;
            for (Seg a : A.segs) { for (Seg b : C.segs) { if (a.lay != b.lay) continue; double d = (a.w + b.w) / 2 + c - EPS; if (far(a, b, d) || dSS(a, b) >= d) continue; k++; hit(A, C, a, b, null, null, bad, spots); }
                for (double[] v : C.vias) if (dSeg(v[0], v[1], a.x1, a.y1, a.x2, a.y2) < (a.w + v[2]) / 2 + c - EPS) { k++; hit(A, C, a, null, null, v, bad, spots); } }
            for (double[] v : A.vias) { for (Seg b : C.segs) if (dSeg(v[0], v[1], b.x1, b.y1, b.x2, b.y2) < (b.w + v[2]) / 2 + c - EPS) { k++; hit(A, C, null, b, v, null, bad, spots); }
                for (double[] u : C.vias) if (len(u[0] - v[0], u[1] - v[1]) < Math.max((u[2] + v[2]) / 2 + c, (u[3] + v[3]) / 2 + H2H) - EPS) { k++; hit(A, C, null, null, v, u, bad, spots); } }
        }
        return k;
    }
    static List<String> log = new ArrayList<>();
    static void hit(Net A, Net C, Seg a, Seg b, double[] v, double[] u, Set<Net> bad, List<double[]> spots) {
        Seg z = a != null ? a : b; double[] zv = v != null ? v : u; log.add(String.format(Locale.ROOT, "%s - %s %s at %.1f, %.1f", A.name, C.name, zv != null ? "via" : "layer " + z.lay, zv != null ? zv[0] : (z.x1 + z.x2) / 2, zv != null ? zv[1] : (z.y1 + z.y2) / 2));
        bad.add(A); bad.add(C);
        for (Path p : A.paths) if (p.segs.contains(a) || p.vias.contains(v)) p.bad = true;
        for (Path p : C.paths) if (p.segs.contains(b) || p.vias.contains(u)) p.bad = true;
        if (v != null) { learn(0, v[0], v[1], true); spots.add(v); }
        if (u != null) { learn(0, u[0], u[1], true); spots.add(u); }
        Seg s = a != null ? a : b; if (s == null) return;
        int n = Math.max(1, (int) Math.round(len(s.x2 - s.x1, s.y2 - s.y1) / G)); double lim = (s.w + 0.5) / 2 + clr[A.cls][C.cls]; boolean one = false;
        for (int i = 0; i <= n; i++) { double x = s.x1 + (s.x2 - s.x1) * i / n, y = s.y1 + (s.y2 - s.y1) * i / n; double d = a != null && b != null ? dSeg(x, y, b.x1, b.y1, b.x2, b.y2) : len(x - (u != null ? u[0] : v[0]), y - (u != null ? u[1] : v[1]));
            if (d < lim) { learn(s.lay, x, y, false); if (!one) spots.add(new double[]{x, y}); one = true; } }
    }
    static void learn(int l, double x, double y, boolean via) { int r = (int) Math.round(y / G) * nx + (int) Math.round(x / G); if (via) histV[r] += 0.5f; else hist[l * P2 + r] += 0.3f; }
    static boolean close(Net N, List<double[]> spots, double d) { for (Seg s : N.segs) for (double[] q : spots) if (dSeg(q[0], q[1], s.x1, s.y1, s.x2, s.y2) < d) return true; return false; }

    public static void main(String[] av) throws Exception {
        long t0 = System.currentTimeMillis();
        for (String line : Files.readAllLines(Paths.get(av[0]), StandardCharsets.UTF_8)) {
            String[] t = line.split("\t"); double[] v = new double[t.length]; for (int i = 1; i < t.length; i++) try { v[i] = Double.parseDouble(t[i]); } catch (Exception x) { v[i] = Double.NaN; }
            switch (t[0]) {
                case "board": W = v[1]; H = v[2]; nl = (int) v[3]; G = v[4]; edge = v[5]; nx = (int) Math.round(W / G) + 1; ny = (int) Math.round(H / G) + 1; P2 = nx * ny; layCost = new int[nl]; layDir = new int[nl]; break;
                case "layer": layCost[(int) v[1]] = (int) v[2]; layDir[(int) v[1]] = (int) v[3]; break;
                case "classes": int n = (int) v[1]; clr = new double[n][n]; break;
                case "clear": clr[(int) v[1]][(int) v[2]] = clr[(int) v[2]][(int) v[1]] = v[3]; break;
                case "net": Net N = new Net(); N.id = nets.size(); N.name = t[1]; N.cls = (int) v[2]; N.w = v[3]; N.neck = v[4]; N.viaD = v[5]; N.viaH = v[6]; N.prio = (int) v[7]; nets.add(N); break;
                case "pad": Pad p = new Pad(); p.net = (int) v[1]; p.mask = (int) v[2]; p.x = v[3]; p.y = v[4]; p.w = v[5]; p.h = v[6]; p.r = v[7]; p.hole = v[8]; p.c = v[9]; pads.add(p); if (p.net >= 0) nets.get(p.net).pads.add(p); break;
                case "keep": Keep k = new Keep(); k.mask = (int) v[1]; k.trk = v[2] > 0; k.via = v[3] > 0; k.x0 = v[4]; k.y0 = v[5]; k.x1 = v[6]; k.y1 = v[7]; k.except = Long.parseLong(t[8]); keeps.add(k); break;
                case "track": nets.get((int) v[1]).fixed.add(new Seg((int) v[2], v[3], v[4], v[5], v[6], v[7])); break;
                case "via": nets.get((int) v[1]).fvias.add(new double[]{v[2], v[3], v[4], v[5]}); break;
                case "plane": nets.get((int) v[1]).planes.add(new double[]{v[2], v[3], v[4], v[5], v[6]}); break;
                default:
            }
        }
        int S = P2 * nl; hardW = new byte[S]; hardN = new byte[S]; own = new byte[S]; mark = new byte[S]; scratch = new byte[0]; hardV = new byte[P2]; nearMap = new byte[P2]; softT = new short[S]; softN = new short[S]; softV = new short[P2]; hist = new float[S]; histV = new float[P2]; g = new float[S]; from = new int[S]; stamp = new int[S];
        int mc = 1000; for (int c : layCost) if (c > 0) mc = Math.min(mc, c); minCost = mc / 100f * 1.2f;      // a little more than the true minimum: much faster, tracks at most a little longer
        List<Net> L = new ArrayList<>();
        for (Net N : nets) { if (N.pads.size() < 2) { N.open = false; continue; } double x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9; for (Pad p : N.pads) { x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y); } N.len = N.planes.isEmpty() ? x1 - x0 + y1 - y0 : 1e6; L.add(N); }
        L.sort(Comparator.comparingInt((Net N) -> N.prio).thenComparingDouble(N -> N.len));
        int rounds = av.length > 2 ? Integer.parseInt(av[2]) : 40, maxS = av.length > 3 ? Integer.parseInt(av[3]) : 900; int best = Integer.MAX_VALUE;
        for (Net N : L) fix(N);
        List<Net> todo = new ArrayList<>(L);
        if (av.length > 4 && new File(av[4]).exists()) todo = seed(L, av[4]);
        int since = 0; Random rnd = new Random(Long.parseLong(System.getenv().getOrDefault("ROUTER_SEED", "7")));
        for (int r = 1; r <= rounds; r++) {
            for (Net N : todo) route(N);
            ripAll = false;
            Set<Net> set = new LinkedHashSet<>(); List<double[]> spots = new ArrayList<>(); log.clear(); int v = violations(L, set, spots), open = 0;
            for (Net N : L) if (N.open) { open++; set.add(N); }
            List<Net> bad = new ArrayList<>(); for (Net N : L) if (set.contains(N)) bad.add(N);
            if (r == 1) for (Net N : L) if (N.open) System.out.println("   open " + N.name + N.miss);
            System.out.printf("round %d: %d nets to do again, %d open, %d violations, %.0f s%n", r, bad.size(), open, v, (System.currentTimeMillis() - t0) / 1e3);
            if (r % 5 == 0 && !log.isEmpty()) {          // where the conflicts are: 5 mm squares with the most of them
                Map<String, Integer> cnt = new HashMap<>(); Map<String, String> ex = new HashMap<>();
                for (String e : log) { String[] p = e.substring(e.lastIndexOf(" at ") + 4).split(", "); String key = (int) (Double.parseDouble(p[0]) / 5) * 5 + "," + (int) (Double.parseDouble(p[1]) / 5) * 5; cnt.merge(key, 1, Integer::sum); ex.putIfAbsent(key, e); }
                List<String> ks = new ArrayList<>(cnt.keySet()); ks.sort((a, b) -> cnt.get(b) - cnt.get(a));
                for (String key : ks.subList(0, Math.min(8, ks.size()))) System.out.println("     hot " + key + ": " + cnt.get(key) + "  e.g. " + ex.get(key));
            }
            int score = open * 1000 + v; since++; if (score < best) { best = score; since = 0; bestLog = new ArrayList<>(log); for (Net N : L) N.save(); Files.write(Paths.get(av[1]), out(L, bad).getBytes(StandardCharsets.UTF_8)); }
            if (bad.isEmpty() || (System.currentTimeMillis() - t0) / 1000 > maxS) break;
            pf = Math.min(30, pf * 1.45); todo = bad; if (r % 3 == 0) Collections.shuffle(todo, rnd);
            if (since >= 6 && (best < 300 || since >= 12)) {       // stuck: take up the neighbours of the trouble spots as well and negotiate again
                for (Net N : L) { soft(N, -1); N.load(); soft(N, 1); } set.clear(); spots.clear(); log.clear(); violations(L, set, spots); for (Net N : L) if (N.open) set.add(N);
                double d = 0.4 + 0.4 * rnd.nextInt(best < 30 ? 11 : 6);       // few conflicts left: sometimes take up a wider ring todo = new ArrayList<>(); for (Net N : L) if (set.contains(N) || N.planes.isEmpty() && close(N, spots, d)) todo.add(N);
                for (Net N : todo) if (N.planes.isEmpty()) { soft(N, -1); N.segs.clear(); N.vias.clear(); } Collections.shuffle(todo, rnd); pf = 4; since = 0;
                System.out.println("   stuck at " + best + ": " + todo.size() + " nets again; " + String.join("; ", log.subList(0, Math.min(5, log.size()))));
            }
        }
        System.out.println("best score " + best); for (String s : bestLog) System.out.println("   " + s);
    }
    /** True when a kept track is too close to a pad or a fixed track that has moved since. */
    static boolean blocked(Net N) {
        for (Seg s : N.segs) { int n = (int) (len(s.x2 - s.x1, s.y2 - s.y1) / G) + 1; for (int i = 0; i <= n; i++) if (blockedAt(N, s.x1 + (s.x2 - s.x1) * i / n, s.y1 + (s.y2 - s.y1) * i / n, s.w / 2, 1 << s.lay, 0)) return true; }
        for (double[] v : N.vias) if (blockedAt(N, v[0], v[1], v[2] / 2, (1 << nl) - 1, v[3])) return true;
        return false;
    }
    static boolean blockedAt(Net N, double x, double y, double r, int mask, double hole) {
        for (Pad p : pads) { if (p.net == N.id || (p.mask & mask) == 0) { if (hole > 0 && p.net == N.id && p.hole == 0 && dPad(x, y, p) < hole / 2 + 0.05) return true; continue; } double c = p.net < 0 ? p.c : clr[N.cls][nets.get(p.net).cls]; if (Math.abs(p.x - x) < p.w + 8 && Math.abs(p.y - y) < p.h + 8 && dPad(x, y, p) < r + c - 0.012) return true; }
        for (Net M : nets) { if (M == N) continue; double c = clr[N.cls][M.cls] - 0.012; for (Seg s : M.fixed) if ((mask >> s.lay & 1) == 1 && dSeg(x, y, s.x1, s.y1, s.x2, s.y2) < r + c + s.w / 2) return true; for (double[] v : M.fvias) if (len(x - v[0], y - v[1]) < r + c + v[2] / 2) return true; }
        for (Keep k : keeps) if ((k.except >> N.cls & 1) == 0 && (k.mask & mask) != 0 && (hole > 0 ? k.via : k.trk) && x > k.x0 - r + 0.02 && x < k.x1 + r - 0.02 && y > k.y0 - r + 0.02 && y < k.y1 + r - 0.02) return true;
        return false;
    }
    /** Pads and fixed tracks of a net as text: an earlier result may be used again when nothing of this has changed. */
    static String sig(Net N) { StringBuilder b = new StringBuilder(); for (Pad p : N.pads) b.append(String.format(Locale.ROOT, "%.3f,%.3f,%d;", p.x, p.y, p.mask)); for (Seg s : N.fixed) b.append(String.format(Locale.ROOT, "%.3f,%.3f,%.3f,%.3f;", s.x1, s.y1, s.x2, s.y2)); for (double[] q : N.planes) b.append(Arrays.toString(q)); if (!N.planes.isEmpty()) b.append("own-via"); b.append(N.w).append(N.neck).append(N.viaD); return Integer.toHexString(b.toString().hashCode()); }
    /** Start from an earlier result: nets with unchanged pads keep their tracks; returns the nets to route. */
    static List<Net> seed(List<Net> L, String f) throws IOException {
        Map<String, Net> by = new HashMap<>(); for (Net N : L) if (N.planes.isEmpty()) by.put(N.name, N);
        Set<Net> ok = new HashSet<>();
        List<String> rows = Files.readAllLines(Paths.get(f), StandardCharsets.UTF_8);
        for (String r : rows) { String[] t = r.split("\t"); if (t[0].equals("sig") && by.containsKey(t[1]) && (t[2].equals("*") || sig(by.get(t[1])).equals(t[2]))) ok.add(by.get(t[1])); }
        for (String r : rows) { String[] t = r.split("\t"); if (t[0].equals("open")) ok.remove(by.get(t[1])); }
        for (String r : rows) { String[] t = r.split("\t"); Net N = by.get(t.length > 1 ? t[1] : ""); if (N == null || !ok.contains(N)) continue; double[] v = new double[t.length]; for (int i = 2; i < t.length && !t[0].equals("sig"); i++) v[i] = Double.parseDouble(t[i]);
            if (t[0].equals("track")) N.segs.add(new Seg((int) v[2], v[3], v[4], v[5], v[6], v[7])); if (t[0].equals("via")) N.vias.add(new double[]{v[2], v[3], v[4], v[5]}); }
        for (Net N : ok) { N.open = false; soft(N, 1); }
        pf = 6; Set<Net> bad = new HashSet<>(); violations(new ArrayList<>(ok), bad, new ArrayList<>());
        for (Net N : ok) if (blocked(N)) bad.add(N);
        List<Net> r = new ArrayList<>(); for (Net N : L) if (!ok.contains(N) || bad.contains(N)) r.add(N);
        System.out.println("   start from " + f + ": " + ok.size() + " of " + L.size() + " nets kept, " + r.size() + " to route"); return r;
    }
    static String out(List<Net> L, List<Net> bad) {
        StringBuilder b = new StringBuilder();
        for (Net N : L) {
            b.append("sig\t").append(N.name).append("\t").append(sig(N)).append("\n");
            for (Seg s : N.segs) b.append(String.format(Locale.ROOT, "track\t%s\t%d\t%.3f\t%.4f\t%.4f\t%.4f\t%.4f%n", N.name, s.lay, s.w, s.x1, s.y1, s.x2, s.y2));
            for (double[] v : N.vias) b.append(String.format(Locale.ROOT, "via\t%s\t%.4f\t%.4f\t%.3f\t%.3f%n", N.name, v[0], v[1], v[2], v[3]));
            if (N.open) b.append("open\t").append(N.name).append("\n");
        }
        for (Net N : bad) if (!N.open) b.append("conflict\t").append(N.name).append("\n");
        return b.toString();
    }
}
