/**
 * What a drag reads from its context: the feel, in screen px (`Feel`, a reference with Dragology's defaults), and how a
 * `vary` is solved (`VarySolver`, read optionally: Levenberg-Marquardt where no layer gives one, so `start` never asks
 * for it). Both solvers are plain: a solve runs inside the actor's kernel step, many residuals a move.
 */
import * as Units from "@effect-diagram/scene/Units";
import * as Array from "effect/Array";
import * as Context from "effect/Context";
import * as Layer from "effect/Layer";
import * as Number from "effect/Number";
import { tolerance } from "./dragTypes.js";
/**
 * The feel a drag reads: Dragology's defaults unless a layer says otherwise (`layerFeel`).
 *
 * @stability unstable
 */
export class Feel extends /*#__PURE__*/ Context.Reference("~effect-diagram/drag/Feel", {
    defaultValue: () => ({
        admitPx: Units.ScreenPx.set(64),
        stickinessPx: Units.ScreenPx.set(8),
        farPx: Units.ScreenPx.set(48),
        jitterPx: Units.ScreenPx.set(2),
        admitMs: Units.Ms.set(120)
    })
}) {
}
/**
 * A feel of one's own, over the defaults.
 *
 * @stability unstable
 */
export const layerFeel = (override) => Layer.succeed(Feel, Feel.of({ ...Feel.defaultValue(), ...override }));
/** Whether every constraint holds at `q`, to the one tolerance. */
const feasible = (p, q) => Array.every(p.constraints, (c) => Number.isLessThanOrEqualTo(c(q), tolerance));
/** `q` within the constraints: as far towards it from `from` as they allow, then along each number in turn. */
export const within = (p, from, q) => {
    if (feasible(p, q))
        return q;
    const line = (a, b, t) => Array.map(a, (x, i) => x + t * ((b[i] ?? x) - x));
    const farthest = (a, b) => {
        if (feasible(p, b))
            return b;
        let lo = 0;
        let hi = 1;
        for (let it = 0; it < 52; it++) {
            const t = (lo + hi) / 2;
            if (feasible(p, line(a, b, t)))
                lo = t;
            else
                hi = t;
        }
        return line(a, b, lo);
    };
    let at = farthest(from, q);
    for (let i = 0; i < at.length; i++)
        at = farthest(at, Array.map(at, (x, j) => (j === i ? (q[i] ?? x) : x)));
    return at;
};
const norm2 = (r) => r[0] * r[0] + r[1] * r[1];
const finite = (q) => Array.every(q, globalThis.Number.isFinite);
const dot = (a, b) => Number.sumAll(Array.map(a, (x, i) => x * (b[i] ?? 0)));
/** A number's units per screen px of the grabbed point's move. */
const unitsPerPx = (p, i) => 1 / Math.max(1e-9, p.scale[i] ?? 1);
/** A number's step for a slope by differences: a thousandth of it, of a unit, or of a px's worth, whichever is most. */
const stepOf = (p, x, i) => 1e-3 * Math.max(1, Math.abs(x), unitsPerPx(p, i));
/**
 * A number's step `h` for a slope from `q`: on, or back where on leaves the constraints and back stays within them. At
 * their edge a guess may hold the numbers within them, drawing the part a step past it as at it: no slope there
 * (memory.ts `reading` reads a guess-less vary's slope so).
 */
const inward = (p, q, i, h) => {
    const by = (d) => Array.map(q, (y, j) => (j === i ? y + d : y));
    return feasible(p, by(h)) || !feasible(p, by(-h)) ? h : -h;
};
/**
 * The residual's Jacobian at `q`, by differences sized by each number's scale, a step on or back (`inward`): two rows,
 * one per axis.
 */
const jacobian = (p, q, r0) => Array.map(q, (x, i) => {
    const h = inward(p, q, i, stepOf(p, x, i));
    const r1 = p.residual(Array.map(q, (y, j) => (j === i ? y + h : y)));
    // The residual is pointer less point: the point's slope is its negative.
    return [(r0[0] - r1[0]) / h, (r0[1] - r1[1]) / h];
});
/** How near a constraint, in screen px, a solve's numbers count as at it: a step pushing on past it slides along it. */
const AT_PX = 1e-3;
/** A constraint's slope at `q`, per screen px each number moves the grabbed point, by central differences. */
const slopeOf = (p, c, q) => Array.map(q, (x, i) => {
    const h = stepOf(p, x, i);
    const at = (d) => c(Array.map(q, (y, j) => (j === i ? y + d : y)));
    return ((at(h) - at(-h)) / (2 * h)) * unitsPerPx(p, i);
});
/** The constraints the numbers are at: each met within `AT_PX` of where it stops them, by its slope. */
const boundsAt = (p, q) => Array.flatMap(p.constraints, (c) => {
    const slope = slopeOf(p, c, q);
    const n = Math.hypot(...slope);
    return finite(slope) && n > 0 && c(q) >= -AT_PX * n ? [{ c, slope }] : [];
});
/** `v` with its part along each of `basis` (orthonormal) taken out: what of a move goes along every constraint held. */
const along = (v, basis) => Array.reduce(basis, v, (w, u) => {
    const d = dot(w, u);
    return Array.map(w, (x, i) => x - d * (u[i] ?? 0));
});
const NO_BASIS = [];
/** An orthonormal basis of the slopes of the constraints held, by Gram-Schmidt: one that adds nothing is left out. */
const basisOf = (held) => Array.reduce(held, NO_BASIS, (basis, b) => {
    const w = along(b.slope, basis);
    const n = Math.hypot(...w);
    return n > 1e-9 * Math.hypot(...b.slope) ? [...basis, Array.map(w, (x) => x / n)] : basis;
});
/**
 * One damped step in the dual form, in screen px each number moves the grabbed point: `x = J̃ᵀ(J̃J̃ᵀ + μI)⁻¹·r`, with
 * `J̃` the Jacobian per px each number moves it, its rows taken along the constraints held. The 2×2 system is always
 * invertible (μ > 0), so a rank-deficient or diagonal constraint never freezes.
 */
const dual = (rows, held, r, mu) => {
    const basis = basisOf(held);
    const u = along(rows[0], basis);
    const v = along(rows[1], basis);
    // Held constraints can leave the two rows alike: damped by less than a billionth of their size, the step would be
    // rounding, the residual's part off the constraints magnified into it.
    const m = Math.max(mu, 1e-9 * (dot(u, u) + dot(v, v)));
    const a = m + dot(u, u);
    const b = dot(u, v);
    const d = m + dot(v, v);
    const det = a * d - b * b;
    if (!globalThis.Number.isFinite(det) || Math.abs(det) < 1e-300)
        return Array.map(u, () => 0);
    const y0 = (d * r[0] - b * r[1]) / det;
    const y1 = (a * r[1] - b * r[0]) / det;
    return Array.map(u, (x, i) => x * y0 + (v[i] ?? 0) * y1);
};
/** How hard a step pushes on past a constraint the numbers are at: its px along the constraint's slope. */
const pushOf = (b, x) => dot(b.slope, x) / Math.hypot(...b.slope);
/** Whether a step pushes on past a constraint the numbers are at. */
const pushes = (b, x) => pushOf(b, x) > 0;
/**
 * A damped step (`dual`) that slides along the constraints the numbers are at and it would push past: held one at a
 * time, the one pushed hardest first, and let go where the step without it draws away from it (an active set), so a
 * pull past a constraint slides along it to the nearest point it reaches, rather than creeping there a step a solve.
 * Each number's change, and the constraints it slides along.
 */
const heldStep = (p, q, J, r, mu) => {
    const rows = [
        Array.map(J, (c, i) => c[0] * unitsPerPx(p, i)),
        Array.map(J, (c, i) => c[1] * unitsPerPx(p, i))
    ];
    const bounds = boundsAt(p, q);
    let held = [];
    let x = dual(rows, held, r, mu);
    for (let k = 0; k < 2 * bounds.length; k++) {
        let hardest;
        for (const b of bounds) {
            if (!held.includes(b) && pushes(b, x) && (hardest === undefined || pushOf(b, x) > pushOf(hardest, x)))
                hardest = b;
        }
        if (hardest !== undefined) {
            held = [...held, hardest];
            x = dual(rows, held, r, mu);
            continue;
        }
        const freed = Array.findFirst(held, (b) => !pushes(b, dual(rows, Array.filter(held, (h) => h !== b), r, mu)));
        if (freed._tag === "None")
            break;
        held = Array.filter(held, (h) => h !== freed.value);
        x = dual(rows, held, r, mu);
    }
    return { dq: Array.map(x, (xi, i) => xi * unitsPerPx(p, i)), held };
};
/**
 * The numbers a step slid along constraints, back on any it went past (a slide along a curved one leaves it): a few
 * rounds of a Newton step along each one's slope. `within` keeps what is left over within them.
 */
const restore = (p, q, held) => {
    let at = q;
    for (let round = 0; round < 4; round++) {
        const past = Array.filter(held, (b) => b.c(at) > tolerance);
        if (past.length === 0)
            break;
        for (const b of past) {
            const v = b.c(at);
            const g = slopeOf(p, b.c, at);
            const n2 = dot(g, g);
            if (finite(g) && n2 > 0)
                at = Array.map(at, (y, i) => y - ((g[i] ?? 0) * v * unitsPerPx(p, i)) / n2);
        }
    }
    return at;
};
/** How far a landing leaves the grabbed point from the pointer, squared: endless where it is not a number. */
const missOf = ([q, r]) => (finite(q) && finite(r) ? norm2(r) : Infinity);
/**
 * Where a step lands: `q` moved by `dq`, back on the constraints it slid along (`restore`) and within them all
 * (`within`). A slide reads a curved constraint as straight, so where the pointer is far past it the slide overshoots
 * the nearest point: a step that slid tries its halves too, keeping each that comes nearer the pointer.
 */
const landing = (p, q, dq, held) => {
    const at = (s) => {
        const next = within(p, q, restore(p, Array.map(q, (x, i) => x + (dq[i] ?? 0) * s), held));
        return [next, p.residual(next)];
    };
    let best = at(1);
    for (let s = 0.5; held.length > 0 && s > 1e-3; s /= 2) {
        const half = at(s);
        if (missOf(half) >= missOf(best))
            break;
        best = half;
    }
    return best;
};
/**
 * Levenberg-Marquardt in the dual 2×2 form, each step held within the constraints: the numbers it pushes against one
 * held (`heldStep`), then landed within them (`landing`).
 */
export const levenbergMarquardt = {
    solve: (p) => {
        let q = p.params;
        let r = p.residual(q);
        if (!finite(r))
            return p.params;
        let mu = 1e-3;
        for (let it = 0; it < 12 && norm2(r) > 1e-12; it++) {
            const { dq, held } = heldStep(p, q, jacobian(p, q, r), r, mu);
            const [next, rn] = landing(p, q, dq, held);
            if (finite(next) && norm2(rn) < norm2(r)) {
                const moved = Math.hypot(...Array.map(next, (x, i) => (x - (q[i] ?? 0)) * (p.scale[i] ?? 1)));
                q = next;
                r = rn;
                mu = Math.max(1e-9, mu / 3);
                if (moved < 1e-6)
                    break;
            }
            else {
                mu *= 10;
                if (mu > 1e12)
                    break;
            }
        }
        return q;
    }
};
/**
 * Constrained optimisation by linear approximations, derivative-free: a linear model of the residual read off a
 * simplex of `n + 1` points, a step on it within a trust radius `ρ` (in px), and `ρ` halved where the step fails.
 * Constraints are held as the default solve holds them. Not Powell's COBYLA yet (v2.1): the constraints are
 * projected onto, not modelled.
 */
export const cobyla = {
    solve: (p) => {
        let q = p.params;
        let r = p.residual(q);
        if (!finite(r))
            return p.params;
        let rho = Math.max(1, Math.sqrt(norm2(r)));
        for (let it = 0; it < 40 && rho > 1e-6 && norm2(r) > 1e-12; it++) {
            // The simplex: q and one vertex `rho` px along each number, on or back (`inward`).
            const J = Array.map(q, (_, i) => {
                const h = inward(p, q, i, rho / Math.max(1e-9, p.scale[i] ?? 1));
                const r1 = p.residual(Array.map(q, (y, j) => (j === i ? y + h : y)));
                return [(r[0] - r1[0]) / h, (r[1] - r1[1]) / h];
            });
            const { dq, held } = heldStep(p, q, J, r, 1e-12);
            const len = Math.hypot(...Array.map(dq, (x, i) => x * (p.scale[i] ?? 1)));
            const s = len > rho ? rho / len : 1;
            const [next, rn] = landing(p, q, Array.map(dq, (x) => x * s), held);
            if (finite(next) && norm2(rn) < norm2(r)) {
                q = next;
                r = rn;
            }
            else
                rho /= 2;
        }
        return q;
    }
};
/**
 * How a `vary` is solved. Read optionally (`Effect.serviceOption`), once when a session starts: Levenberg-Marquardt
 * where no layer gives one, so `start` never asks for it (B4).
 */
export class VarySolver extends /*#__PURE__*/ Context.Service()("~effect-diagram/drag/VarySolver") {
}
/** Damped least squares, the solve used where no layer gives one, said outright. */
export const layerLevenbergMarquardt = /*#__PURE__*/ Layer.succeed(VarySolver, levenbergMarquardt);
/** The derivative-free solve by linear approximations: p4's constrained solver, the real COBYLA being v2.1's. */
export const layerCobyla = /*#__PURE__*/ Layer.succeed(VarySolver, cobyla);
