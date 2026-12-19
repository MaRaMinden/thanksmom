/** mulberry32 PRNG: returns a function producing uniform floats in [0, 1). */
export function mulberry32(seed: number): () => number {
	let a = seed >>> 0;
	return () => {
		a = (a + 0x6d2b79f5) >>> 0;
		let t = a;
		t = Math.imul(t ^ (t >>> 15), t | 1);
		t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
	};
}

/** Triangular distribution (a=min, c=mode, b=max), inverse CDF with one uniform draw u. */
export function triangularInv(u: number, a: number, c: number, b: number): number {
	const fc = (c - a) / (b - a);
	if (u < fc) return a + Math.sqrt(u * (b - a) * (c - a));
	return b - Math.sqrt((1 - u) * (b - a) * (b - c));
}
