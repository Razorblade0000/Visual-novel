'use strict';
/* global Monogatari, monogatari */

/**
 * =============================================================================
 * This is the file where you should put all your custom JavaScript code,
 * depending on what you want to do, there are 3 different places in this file
 * where you can add code.
 *
 * 1. Outside the $_ready function: At this point, the page may not be fully
 *    loaded yet, however you can interact with Monogatari to register new
 *    actions, components, labels, characters, etc.
 *
 * 2. Inside the $_ready function: At this point, the page has been loaded, and
 *    you can now interact with the HTML elements on it.
 *
 * 3. Inside the init function: At this point, Monogatari has been initialized,
 *    the event listeners for its inner workings have been registered, assets
 *    have been preloaded (if enabled) and your game is ready to be played.
 *
 * You should always keep the $_ready function as the last thing on this file.
 * =============================================================================
 **/

const { $_ready, $_ } = Monogatari;

// 1. Outside the $_ready function:

monogatari.debug.level(1);
(() => {
	const time = {
		photo: 0.4,
		crush: 1.6,
		drop: 1.95,
		lift: 2,
		liftEnd: 2.8,
		glide: 2.7,
		glance: 3.65,
		away: 4.15,
		turn: 5.55,
		bite: 6.35,
		flood: 6.4,
		floodEnd: 7.2,
		ready: 9.4
	};
	const strikes = [0.45, 1.6, 2.55, 3.6, 4.55, 5.4, 6.3];
	const hall = { half: 2.1, ceiling: 4.4, eye: 1.75 };
	const fogColor = [20, 11, 24];
	const maxTime = 11;
	const steps = 120;

	const clamp = (value, min = 0, max = 1) => Math.min (max, Math.max (min, value));
	const mix = (a, b, amount) => a + (b - a) * amount;
	const smooth = (value) => {
		const x = clamp (value);
		return x * x * (3 - 2 * x);
	};

	const seeded = (seed) => {
		let state = seed >>> 0;
		return () => {
			state = (state + 0x6D2B79F5) >>> 0;
			let n = state;
			n = Math.imul (n ^ (n >>> 15), n | 1);
			n ^= n + Math.imul (n ^ (n >>> 7), n | 61);
			return ((n ^ (n >>> 14)) >>> 0) / 4294967296;
		};
	};

	const idleStrikes = [1.6, 7.8, 8.1, 15.5, 22, 22.4, 29];

	const flashAt = (t, list = strikes) => {
		let level = 0;
		for (const strike of list) {
			const age = t - strike;
			if (age < 0 || age > 1.2) {
				continue;
			}
			level = Math.max (level, Math.exp (-age * 10));
			if (age > 0.13) {
				level = Math.max (level, 0.7 * Math.exp (-(age - 0.13) * 12));
			}
		}
		return level;
	};

	const devinStart = 30;
	const gapAtTurn = 5;
	const devinSpeed = (t) => {
		if (t < 2.4) {
			return 0;
		}
		if (t < 3.9) {
			return 2.4;
		}
		return t < time.turn ? 6 : 0;
	};

	const integrate = (speed) => {
		const table = [0];
		for (let i = 1; i <= maxTime * steps; i++) {
			table.push (table[i - 1] + speed (i / steps) / steps);
		}
		return table;
	};

	const devinTable = integrate (devinSpeed).map ((distance) => distance + devinStart);
	const lookup = (table, t) => {
		const position = clamp (t, 0, maxTime) * steps;
		const index = Math.min (Math.floor (position), table.length - 2);
		return mix (table[index], table[index + 1], position - index);
	};

	const rampEnd = time.glide + 2.1;
	const rampArea = (until) => {
		let area = 0;
		for (let t = time.glide; t < until; t += 1 / steps) {
			area += smooth ((t - time.glide) / 2.1) / steps;
		}
		return area;
	};
	const peak = (lookup (devinTable, time.turn) - gapAtTurn) / rampArea (time.turn);
	const brakeEnd = time.turn + 0.25;
	const gapAfterBrake = gapAtTurn - peak * 0.125;
	const lunge = (gapAfterBrake - 0.5) / (time.bite - brakeEnd);

	const cameraSpeed = (t) => {
		if (t < time.glide) {
			return 0;
		}
		if (t < time.turn) {
			return peak * smooth ((t - time.glide) / 2.1);
		}
		if (t < brakeEnd) {
			return peak * (1 - smooth ((t - time.turn) / 0.25));
		}
		return t < time.bite ? lunge : 0;
	};

	const cameraTable = integrate (cameraSpeed);
	const cameraAt = (t) => lookup (cameraTable, t);
	const devinAt = (t) => lookup (devinTable, t);

	const stepTimes = [];
	let walked = 0;
	for (let i = 1; i < time.turn * steps; i++) {
		const speed = devinSpeed (i / steps);
		const before = Math.floor (walked / (speed > 3 ? 1.7 : 0.85));
		walked += speed / steps;
		if (speed > 0 && Math.floor (walked / (speed > 3 ? 1.7 : 0.85)) > before) {
			stepTimes.push (i / steps);
		}
	}

	const buildHall = () => {
		const random = seeded (11);
		const features = [];
		for (let k = 0; k < 24; k++) {
			features.push ({ kind: 'window', z: 8 + 7 * k, width: 1.5, seed: random () });
			features.push ({ kind: 'lamp', side: -1, z: 11.5 + 7 * k });
		}
		for (let k = 0; k < 18; k++) {
			features.push ({ kind: 'door', z: 10 + 9 * k, width: 1.2 });
			features.push ({ kind: 'painting', z: 14.5 + 9 * k, width: 1.3 });
			features.push ({ kind: 'lamp', side: 1, z: 12.25 + 9 * k });
			features.push ({ kind: 'lamp', side: 1, z: 16.75 + 9 * k });
		}
		for (let k = 0; k < 30; k++) {
			features.push ({ kind: 'beam', z: 4 + 5 * k });
		}
		for (let k = 0; k < 8; k++) {
			features.push ({ kind: 'chandelier', z: 18 + 20 * k });
		}
		features.sort ((a, b) => b.z - a.z);

		const drops = Array.from ({ length: 40 }, () => ({ u: random (), v: random (), speed: 0.8 + random () * 1.2 }));
		const streaks = Array.from ({ length: 28 }, (_, i) => ({ angle: (i / 28) * Math.PI * 2 + random () * 0.2, inner: 0.25 + random () * 0.2, outer: 0.7 + random () * 0.4 }));
		return { features, drops, streaks };
	};

	const createRenderer = (canvas, portrait) => {
		const ctx = canvas.getContext ('2d');
		const world = buildHall ();
		let quality = 1;
		let width = 0;
		let height = 0;
		let focal = 0;
		let centerX = 0;
		let horizon = 0;

		const resize = () => {
			const ratio = [0.4, 0.6, Math.min (window.devicePixelRatio || 1, 2) * 0.6][quality];
			width = Math.max (240, Math.round (canvas.clientWidth * ratio));
			height = Math.max (135, Math.round (canvas.clientHeight * ratio));
			canvas.width = width;
			canvas.height = height;
			focal = Math.max (width * 0.5, height * 0.8);
			centerX = width / 2;
			horizon = height * 0.46;
		};

		const project = (x, y, z) => {
			const scale = focal / z;
			return { x: centerX + x * scale, y: horizon + (hall.eye - y) * scale, scale };
		};

		const fogAt = (z) => clamp (z / 110) ** 0.7;

		const shade = (base, z, alpha = 1) => {
			const fog = fogAt (z);
			const r = Math.round (mix (base[0], fogColor[0], fog));
			const g = Math.round (mix (base[1], fogColor[1], fog));
			const b = Math.round (mix (base[2], fogColor[2], fog));
			return `rgba(${r}, ${g}, ${b}, ${alpha})`;
		};

		const poly = (points) => {
			ctx.beginPath ();
			ctx.moveTo (points[0].x, points[0].y);
			for (let i = 1; i < points.length; i++) {
				ctx.lineTo (points[i].x, points[i].y);
			}
			ctx.closePath ();
		};

		const softCache = {};
		const soft = (r, g, b) => {
			const key = `${r},${g},${b}`;
			if (!softCache[key]) {
				const image = document.createElement ('canvas');
				image.width = 64;
				image.height = 64;
				const c = image.getContext ('2d');
				const gradient = c.createRadialGradient (32, 32, 0, 32, 32, 32);
				gradient.addColorStop (0, `rgba(${r}, ${g}, ${b}, 1)`);
				gradient.addColorStop (1, `rgba(${r}, ${g}, ${b}, 0)`);
				c.fillStyle = gradient;
				c.fillRect (0, 0, 64, 64);
				softCache[key] = image;
			}
			return softCache[key];
		};

		const glow = (image, x, y, rx, ry, alpha) => {
			ctx.globalAlpha = alpha;
			ctx.drawImage (image, x - rx, y - ry, rx * 2, ry * 2);
		};

		const drawPlanes = (cam, flash) => {
			const near = 0.3;
			const far = 140;
			const half = hall.half;
			const top = hall.ceiling;

			const ceiling = ctx.createLinearGradient (0, project (0, top, near).y, 0, horizon);
			ceiling.addColorStop (0, '#160c12');
			ceiling.addColorStop (1, `rgb(${fogColor.join (',')})`);
			ctx.fillStyle = ceiling;
			ctx.fillRect (-width, -height * 2, width * 3, horizon + height * 2);

			const floor = ctx.createLinearGradient (0, horizon, 0, project (0, 0, near).y);
			floor.addColorStop (0, `rgb(${fogColor.join (',')})`);
			floor.addColorStop (0.5, '#1c100d');
			floor.addColorStop (1, '#2a1812');
			ctx.fillStyle = floor;
			ctx.fillRect (-width, horizon, width * 3, height * 3);

			for (const side of [-1, 1]) {
				const edge = project (side * half, 0, near).x;
				const wall = ctx.createLinearGradient (edge, 0, centerX, 0);
				wall.addColorStop (0, '#3a1018');
				wall.addColorStop (0.6, '#2a0c14');
				wall.addColorStop (1, `rgb(${fogColor.join (',')})`);
				ctx.fillStyle = wall;
				poly ([project (side * half, 0, near), project (side * half, top, near), project (side * half, top, far), project (side * half, 0, far)]);
				ctx.fill ();

				const wainscot = ctx.createLinearGradient (edge, 0, centerX, 0);
				wainscot.addColorStop (0, '#241410');
				wainscot.addColorStop (1, `rgb(${fogColor.join (',')})`);
				ctx.fillStyle = wainscot;
				poly ([project (side * half, 0, near), project (side * half, 1, near), project (side * half, 1, far), project (side * half, 0, far)]);
				ctx.fill ();
				ctx.strokeStyle = 'rgba(150, 110, 50, 0.35)';
				ctx.lineWidth = Math.max (1, height / 300);
				ctx.beginPath ();
				ctx.moveTo (project (side * half, 1, near).x, project (side * half, 1, near).y);
				ctx.lineTo (project (side * half, 1, far).x, project (side * half, 1, far).y);
				ctx.stroke ();

				if (quality > 0) {
					ctx.strokeStyle = 'rgba(0, 0, 0, 0.18)';
					ctx.beginPath ();
					for (let z = Math.ceil (cam / 0.9) * 0.9 - cam; z < 70; z += 0.9) {
						if (z < near) {
							continue;
						}
						const a = project (side * half, 1.05, z);
						const b = project (side * half, top - 0.3, z);
						ctx.moveTo (a.x, a.y);
						ctx.lineTo (b.x, b.y);
					}
					ctx.stroke ();
				}
			}

			const end = 130 - cam;
			if (end > 0.5) {
				const brightness = 0.1 + flash * 0.5;
				ctx.fillStyle = `rgb(${Math.round (30 + 140 * brightness)}, ${Math.round (22 + 150 * brightness)}, ${Math.round (40 + 190 * brightness)})`;
				poly ([project (-half, 0.3, end), project (-half, top, end), project (half, top, end), project (half, 0.3, end)]);
				ctx.fill ();
			}

			ctx.fillStyle = 'rgb(96, 14, 26)';
			const carpet = ctx.createLinearGradient (0, horizon, 0, project (0, 0, near).y);
			carpet.addColorStop (0, `rgb(${fogColor.join (',')})`);
			carpet.addColorStop (0.4, '#5a0c18');
			carpet.addColorStop (1, '#7a1220');
			ctx.fillStyle = carpet;
			poly ([project (-0.7, 0, near), project (0.7, 0, near), project (0.7, 0, far), project (-0.7, 0, far)]);
			ctx.fill ();

			for (const side of [-1, 1]) {
				ctx.fillStyle = 'rgba(176, 134, 60, 0.55)';
				poly ([project (side * 0.62, 0, near), project (side * 0.68, 0, near), project (side * 0.68, 0, far), project (side * 0.62, 0, far)]);
				ctx.fill ();
			}

			for (let z = Math.ceil (cam / 1.4) * 1.4 - cam; z < 45; z += 1.4) {
				if (z < near + 0.4) {
					continue;
				}
				ctx.fillStyle = shade ([170, 130, 60], z, 0.35);
				poly ([project (0, 0, z - 0.4), project (0.3, 0, z), project (0, 0, z + 0.4), project (-0.3, 0, z)]);
				ctx.fill ();
			}

			if (quality > 0) {
				ctx.strokeStyle = 'rgba(0, 0, 0, 0.3)';
				ctx.lineWidth = Math.max (1, height / 400);
				ctx.beginPath ();
				for (let k = -5; k <= 5; k++) {
					if (Math.abs (k * 0.35) < 0.7) {
						continue;
					}
					const a = project (k * 0.38, 0, near);
					const b = project (k * 0.38, 0, 90);
					ctx.moveTo (a.x, a.y);
					ctx.lineTo (b.x, b.y);
				}
				for (let z = Math.ceil (cam) - cam; z < 40; z += 1) {
					if (z < near) {
						continue;
					}
					const a = project (-half, 0, z);
					const b = project (half, 0, z);
					ctx.moveTo (a.x, a.y);
					ctx.lineTo (b.x, b.y);
				}
				ctx.stroke ();
			}

			if (flash > 0.02) {
				ctx.fillStyle = `rgba(160, 190, 255, ${flash * 0.28})`;
				for (const offset of [0, 7]) {
					const base = 8 + Math.ceil ((cam - 8 - offset) / 7) * 7 + offset;
					const z0 = Math.max (base - cam, near);
					ctx.beginPath ();
					const a = project (-half, 0, z0);
					const b = project (0.7, 0, z0 + 2.6);
					const c = project (0.7, 0, z0 + 4.4);
					const d = project (-half, 0, z0 + 1.6);
					ctx.moveTo (a.x, a.y);
					ctx.lineTo (b.x, b.y);
					ctx.lineTo (c.x, c.y);
					ctx.lineTo (d.x, d.y);
					ctx.closePath ();
					ctx.fill ();
					break;
				}
			}
		};

		const drawFeature = (feature, cam, t, flash) => {
			const zr = feature.z - cam;
			if (zr > 125 || zr < 0.5) {
				return;
			}
			const w = feature.width || 0.5;
			const z0 = Math.max (zr - w / 2, 0.35);
			const z1 = zr + w / 2;
			if (z1 < 0.45) {
				return;
			}
			const half = hall.half;

			if (feature.kind === 'window') {
				const x = -half;
				const corners = [project (x, 0.9, z0), project (x, 3.3, z0), project (x, 3.3, z1), project (x, 0.9, z1)];
				const pts = [corners[0], corners[1]];
				for (let i = 1; i < 6; i++) {
					const u = i / 6;
					pts.push (project (x, 3.3 + 0.5 * Math.sin (Math.PI * u), mix (z0, z1, u)));
				}
				pts.push (corners[2], corners[3]);
				const lit = clamp (flash * 1.2 + 0.05);
				ctx.fillStyle = `rgb(${Math.round (mix (14, 205, lit))}, ${Math.round (mix (20, 218, lit))}, ${Math.round (mix (40, 255, lit))})`;
				poly (pts);
				ctx.fill ();

				const mapping = (u, v) => ({
					x: mix (mix (corners[0].x, corners[3].x, u), mix (corners[1].x, corners[2].x, u), v),
					y: mix (mix (corners[0].y, corners[3].y, u), mix (corners[1].y, corners[2].y, u), v)
				});
				const size = Math.abs (corners[1].y - corners[0].y);
				if (size > 12) {
					ctx.save ();
					poly (pts);
					ctx.clip ();
					ctx.strokeStyle = `rgba(200, 215, 255, ${0.25 + lit * 0.2})`;
					ctx.lineWidth = Math.max (1, size / 160);
					ctx.beginPath ();
					const count = quality === 0 ? 3 : quality === 1 ? 6 : 10;
					for (let i = 0; i < count; i++) {
						const drop = world.drops[(i + Math.floor (feature.seed * 20)) % world.drops.length];
						const v = 1 - ((drop.v + t * drop.speed) % 1);
						const a = mapping (drop.u, v);
						const b = mapping (Math.min (1, drop.u + 0.04), Math.min (1, v + 0.14));
						ctx.moveTo (a.x, a.y);
						ctx.lineTo (b.x, b.y);
					}
					ctx.stroke ();
					ctx.restore ();
				}

				ctx.strokeStyle = shade ([22, 12, 8], zr);
				ctx.lineWidth = Math.max (1, 0.07 * corners[0].scale);
				poly (pts);
				ctx.stroke ();
				const m1 = mapping (0.5, 0);
				const m2 = mapping (0.5, 1);
				const m3 = mapping (0, 0.55);
				const m4 = mapping (1, 0.55);
				ctx.beginPath ();
				ctx.moveTo (m1.x, m1.y);
				ctx.lineTo (m2.x, m2.y);
				ctx.moveTo (m3.x, m3.y);
				ctx.lineTo (m4.x, m4.y);
				ctx.stroke ();

				ctx.fillStyle = shade ([84, 12, 24], zr);
				const before = Math.max (z0 - 0.4, 0.5);
				if (z0 > before + 0.05) {
					poly ([project (x, 0.2, before), project (x, 4, before), project (x, 4, z0), project (x, 0.2, z0)]);
					ctx.fill ();
				}
				if (z1 > 0.5) {
					poly ([project (x, 0.2, z1), project (x, 4, z1), project (x, 4, z1 + 0.4), project (x, 0.2, z1 + 0.4)]);
					ctx.fill ();
				}
			} else if (feature.kind === 'door') {
				const x = half;
				ctx.fillStyle = shade ([40, 24, 18], zr);
				poly ([project (x, 0, z0), project (x, 2.5, z0), project (x, 2.5, z1), project (x, 0, z1)]);
				ctx.fill ();
				ctx.strokeStyle = shade ([96, 62, 36], zr, 0.8);
				ctx.lineWidth = Math.max (1, 0.05 * project (x, 0, z0).scale);
				ctx.stroke ();
				ctx.fillStyle = shade ([26, 15, 12], zr);
				poly ([project (x, 0.25, mix (z0, z1, 0.15)), project (x, 1.1, mix (z0, z1, 0.15)), project (x, 1.1, mix (z0, z1, 0.85)), project (x, 0.25, mix (z0, z1, 0.85))]);
				ctx.fill ();
				poly ([project (x, 1.4, mix (z0, z1, 0.15)), project (x, 2.25, mix (z0, z1, 0.15)), project (x, 2.25, mix (z0, z1, 0.85)), project (x, 1.4, mix (z0, z1, 0.85))]);
				ctx.fill ();
				const handle = project (x, 1.1, mix (z0, z1, 0.12));
				ctx.fillStyle = `rgba(200, 160, 80, ${0.5 + flash * 0.5})`;
				ctx.beginPath ();
				ctx.arc (handle.x, handle.y, Math.max (1, 0.05 * handle.scale), 0, Math.PI * 2);
				ctx.fill ();
			} else if (feature.kind === 'painting') {
				const x = half;
				ctx.fillStyle = shade ([126, 96, 42], zr);
				poly ([project (x, 1.3, z0), project (x, 2.9, z0), project (x, 2.9, z1), project (x, 1.3, z1)]);
				ctx.fill ();
				const inset = (w * 0.08);
				ctx.fillStyle = shade ([24 + flash * 40, 17 + flash * 34, 22 + flash * 40], zr);
				poly ([project (x, 1.42, z0 + inset), project (x, 2.78, z0 + inset), project (x, 2.78, z1 - inset), project (x, 1.42, z1 - inset)]);
				ctx.fill ();
				const face = project (x, 2.25, zr);
				ctx.fillStyle = shade ([54, 40, 44], zr, 0.8);
				ctx.beginPath ();
				ctx.ellipse (face.x, face.y, Math.max (1, 0.18 * face.scale * 0.35), Math.max (1, 0.3 * face.scale * 0.5), 0, 0, Math.PI * 2);
				ctx.fill ();
			} else if (feature.kind === 'lamp') {
				if (zr < 0.6) {
					return;
				}
				const p = project (feature.side * (half - 0.12), 2.3, zr);
				const flicker = 0.82 + 0.18 * Math.sin (t * 13 + feature.z * 3);
				ctx.save ();
				ctx.globalCompositeOperation = 'lighter';
				const reach = Math.min (height * 0.5, Math.max (6, 0.9 * p.scale));
				glow (soft (255, 168, 90), p.x, p.y, reach, reach, 0.55 * flicker);
				ctx.restore ();
				ctx.globalAlpha = 1;
				ctx.fillStyle = `rgba(255, 224, 160, ${flicker})`;
				ctx.beginPath ();
				ctx.arc (p.x, p.y, Math.max (1, 0.035 * p.scale), 0, Math.PI * 2);
				ctx.fill ();
			} else if (feature.kind === 'beam') {
				ctx.fillStyle = shade ([26, 15, 12], zr);
				poly ([project (-half, hall.ceiling - 0.3, zr), project (half, hall.ceiling - 0.3, zr), project (half, hall.ceiling, zr), project (-half, hall.ceiling, zr)]);
				ctx.fill ();
			} else if (feature.kind === 'chandelier') {
				if (zr < 0.8) {
					return;
				}
				const p = project (0, 3.3, zr);
				const top = project (0, hall.ceiling, zr);
				const flicker = 0.85 + 0.15 * Math.sin (t * 9 + feature.z);
				ctx.strokeStyle = shade ([60, 44, 30], zr);
				ctx.lineWidth = Math.max (1, 0.02 * p.scale);
				ctx.beginPath ();
				ctx.moveTo (top.x, top.y);
				ctx.lineTo (p.x, p.y);
				ctx.stroke ();
				ctx.strokeStyle = shade ([150, 110, 60], zr);
				ctx.beginPath ();
				ctx.ellipse (p.x, p.y, 0.5 * p.scale, 0.12 * p.scale, 0, 0, Math.PI * 2);
				ctx.stroke ();
				ctx.save ();
				ctx.globalCompositeOperation = 'lighter';
				const reach = Math.min (height * 0.6, Math.max (8, 1.8 * p.scale));
				glow (soft (255, 176, 96), p.x, p.y, reach, reach * 0.7, 0.5 * flicker);
				ctx.restore ();
				ctx.globalAlpha = 1;
			}
		};

		const ppm = 250;
		const spriteW = 256;
		const spriteH = 520;
		const footX = 128;
		const footY = 505;
		const frontBase = document.createElement ('canvas');
		const backBase = document.createElement ('canvas');
		const devin = document.createElement ('canvas');
		for (const sheet of [frontBase, backBase, devin]) {
			sheet.width = spriteW;
			sheet.height = spriteH;
		}
		const dc = devin.getContext ('2d');
		let devinReady = false;

		const buildDevin = () => {
			if (devinReady || !(portrait.complete && portrait.naturalWidth > 0)) {
				return;
			}
			devinReady = true;

			const f = frontBase.getContext ('2d');
			f.setTransform (ppm, 0, 0, -ppm, footX, footY);
			const coat = f.createLinearGradient (0, 1.05, 0, 0.42);
			coat.addColorStop (0, '#2f5a49');
			coat.addColorStop (1, '#1d3a30');
			f.fillStyle = coat;
			f.beginPath ();
			f.moveTo (-0.3, 1.05);
			f.lineTo (0.3, 1.05);
			f.lineTo (0.4, 0.42);
			f.lineTo (-0.4, 0.42);
			f.closePath ();
			f.fill ();
			f.fillStyle = '#c4aa7e';
			f.fillRect (-0.2, 0.84, 0.09, 0.06);
			f.fillRect (-0.2, 0.7, 0.09, 0.06);
			f.fillStyle = '#1b1517';
			f.fillRect (-0.17, 0.1, 0.14, 0.34);
			f.fillRect (0.03, 0.1, 0.14, 0.34);
			f.fillStyle = '#0e0b0c';
			f.fillRect (-0.2, 0, 0.18, 0.12);
			f.fillRect (0.02, 0, 0.18, 0.12);

			const pw = 0.9 * ppm;
			const ph = pw * portrait.naturalHeight / portrait.naturalWidth;
			const temp = document.createElement ('canvas');
			temp.width = Math.round (pw);
			temp.height = Math.round (ph);
			const tc = temp.getContext ('2d');
			tc.drawImage (portrait, 0, 0, temp.width, temp.height);
			tc.globalCompositeOperation = 'destination-out';
			const fade = tc.createLinearGradient (0, ph - 26, 0, ph);
			fade.addColorStop (0, 'rgba(0, 0, 0, 0)');
			fade.addColorStop (1, 'rgba(0, 0, 0, 1)');
			tc.fillStyle = fade;
			tc.fillRect (0, ph - 26, pw, 26);
			f.setTransform (1, 0, 0, 1, 0, 0);
			f.drawImage (temp, footX - pw / 2, footY - 1.9 * ppm);

			const b = backBase.getContext ('2d');
			b.setTransform (ppm, 0, 0, -ppm, footX, footY);
			b.fillStyle = '#46464c';
			b.beginPath ();
			b.moveTo (-0.2, 1.5);
			b.lineTo (-0.46, 1.66);
			b.lineTo (-0.5, 2);
			b.lineTo (-0.28, 2);
			b.lineTo (-0.12, 1.7);
			b.closePath ();
			b.fill ();
			const back = b.createLinearGradient (0, 1.55, 0, 0.42);
			back.addColorStop (0, '#2f5a49');
			back.addColorStop (1, '#1d3a30');
			b.fillStyle = back;
			b.beginPath ();
			b.moveTo (-0.32, 1.55);
			b.lineTo (0.32, 1.55);
			b.lineTo (0.26, 1.02);
			b.lineTo (0.42, 0.42);
			b.lineTo (-0.42, 0.42);
			b.lineTo (-0.26, 1.02);
			b.closePath ();
			b.fill ();
			b.strokeStyle = '#17302a';
			b.lineWidth = 0.02;
			b.beginPath ();
			b.moveTo (0, 1.5);
			b.lineTo (0, 0.42);
			b.stroke ();
			b.strokeStyle = '#231819';
			b.lineWidth = 0.075;
			b.beginPath ();
			b.moveTo (-0.3, 1.5);
			b.lineTo (0.28, 0.8);
			b.stroke ();
			b.fillStyle = '#2a4a3b';
			b.beginPath ();
			b.moveTo (-0.2, 1.52);
			b.lineTo (0.2, 1.52);
			b.lineTo (0.1, 1.66);
			b.lineTo (-0.1, 1.66);
			b.closePath ();
			b.fill ();
			b.fillStyle = '#1d1418';
			b.fillRect (-0.08, 1.6, 0.16, 0.08);
			b.fillStyle = '#d6c5a2';
			b.fillRect (-0.05, 1.66, 0.1, 0.08);
			b.beginPath ();
			b.ellipse (-0.125, 1.78, 0.03, 0.04, 0, 0, Math.PI * 2);
			b.ellipse (0.125, 1.78, 0.03, 0.04, 0, 0, Math.PI * 2);
			b.fill ();
			b.fillStyle = '#5c2f29';
			b.beginPath ();
			b.ellipse (0, 1.82, 0.13, 0.15, 0, 0, Math.PI * 2);
			b.fill ();
			b.strokeStyle = '#7a4034';
			b.lineWidth = 0.014;
			for (let i = 0; i < 6; i++) {
				b.beginPath ();
				b.moveTo (-0.09 + i * 0.036, 1.7);
				b.lineTo (-0.08 + i * 0.036 + Math.sin (i * 2) * 0.03, 1.95);
				b.stroke ();
			}
		};

		const frontness = (t) => {
			const ramp = (start, length) => clamp ((t - start) / length);
			if (t < time.glance) {
				return 0;
			}
			if (t < time.away - 0.25) {
				return ramp (time.glance, 0.25);
			}
			if (t < time.away) {
				return 1 - ramp (time.away - 0.25, 0.25);
			}
			if (t < time.turn - 0.3) {
				return 0;
			}
			return ramp (time.turn - 0.3, 0.3);
		};

		const paintDevin = (view, phase, flash, dark) => {
			dc.setTransform (1, 0, 0, 1, 0, 0);
			dc.globalCompositeOperation = 'source-over';
			dc.clearRect (0, 0, spriteW, spriteH);
			if (view === 'back') {
				dc.setTransform (ppm, 0, 0, -ppm, footX, footY);
				dc.lineCap = 'round';
				for (const side of [-1, 1]) {
					const swing = Math.sin (phase * Math.PI + (side > 0 ? 0 : Math.PI)) * 0.45;
					const hipX = side * 0.1;
					const footPoint = [hipX + Math.sin (swing) * 0.5, 0.5 - Math.cos (swing) * 0.5 + Math.max (0, -Math.sin (swing)) * 0.08];
					dc.strokeStyle = '#1b1517';
					dc.lineWidth = 0.15;
					dc.beginPath ();
					dc.moveTo (hipX, 0.5);
					dc.lineTo (footPoint[0], footPoint[1]);
					dc.stroke ();
					dc.strokeStyle = '#0e0b0c';
					dc.lineWidth = 0.17;
					dc.beginPath ();
					dc.moveTo (mix (hipX, footPoint[0], 0.78), mix (0.5, footPoint[1], 0.78));
					dc.lineTo (footPoint[0], footPoint[1]);
					dc.stroke ();
				}
				dc.setTransform (1, 0, 0, 1, 0, 0);
				dc.drawImage (backBase, 0, 0);
			} else {
				dc.drawImage (frontBase, 0, 0);
			}
			dc.globalCompositeOperation = 'source-atop';
			dc.fillStyle = `rgba(8, 5, 18, ${dark})`;
			dc.fillRect (0, 0, spriteW, spriteH);
			if (flash > 0.02) {
				dc.fillStyle = `rgba(170, 195, 255, ${flash * 0.6})`;
				dc.fillRect (0, 0, spriteW, spriteH);
			}
			dc.fillStyle = 'rgba(255, 160, 80, 0.07)';
			dc.fillRect (0, 0, spriteW, spriteH);
			dc.globalCompositeOperation = 'source-over';
		};

		const drawDevin = (t, gap, flash) => {
			if (!devinReady || gap < 0.5) {
				return;
			}
			const front = frontness (t);
			const view = front >= 0.5 ? 'front' : 'back';
			const facing = Math.max (0.08, Math.abs (Math.cos (front * Math.PI)));
			const running = t >= 3.9 && t < time.turn - 0.3;
			const cadence = running ? 3.5 : 2.8;
			const phase = t * cadence;
			const weave = 0.3 * Math.sin (t * 1.7) * (t < time.turn ? 1 : 0);
			const ground = project (weave, 0, gap);
			const unit = ground.scale;
			const dark = clamp (0.52 - smooth ((gap < 8 ? 8 - gap : 0) / 8) * 0.25, 0.2, 0.55);
			paintDevin (view, phase, flash, dark);

			const bob = (t >= 2.4 && t < time.turn - 0.3) ? Math.abs (Math.sin (phase * Math.PI)) * 0.05 * unit : 0;
			const sway = (t >= 2.4 && t < time.turn - 0.3) ? Math.sin (phase * Math.PI) * 0.03 : 0;
			const lean = running ? 0.08 : 0;

			glow (soft (0, 0, 0), ground.x, ground.y, 0.7 * unit, Math.max (2, 0.12 * unit), 0.55);
			ctx.globalAlpha = 1;
			ctx.save ();
			ctx.translate (ground.x, ground.y - bob);
			ctx.rotate (sway + lean * (view === 'back' ? 1 : 0));
			ctx.scale (facing * unit / ppm, unit / ppm);
			ctx.drawImage (devin, -footX, -footY);
			ctx.restore ();
		};

		const drawHand = (x, y, size, angle, curl, side) => {
			ctx.save ();
			ctx.translate (x, y);
			ctx.rotate (angle);
			ctx.scale (side, 1);

			ctx.fillStyle = '#1d0c12';
			ctx.beginPath ();
			ctx.moveTo (-0.42 * size, 0.1 * size);
			ctx.lineTo (0.42 * size, 0.1 * size);
			ctx.lineTo (0.75 * size, 3.4 * size);
			ctx.lineTo (-0.75 * size, 3.4 * size);
			ctx.closePath ();
			ctx.fill ();
			ctx.fillStyle = 'rgba(214, 204, 194, 0.85)';
			ctx.beginPath ();
			ctx.moveTo (-0.46 * size, 0.04 * size);
			for (let i = 0; i <= 6; i++) {
				ctx.lineTo ((-0.46 + i * 0.153) * size, (0.04 + (i % 2) * 0.1) * size);
			}
			ctx.lineTo (0.46 * size, 0.3 * size);
			ctx.lineTo (-0.46 * size, 0.3 * size);
			ctx.closePath ();
			ctx.fill ();

			const skin = ctx.createLinearGradient (-0.4 * size, 0, 0.4 * size, 0);
			skin.addColorStop (0, '#6f6475');
			skin.addColorStop (0.5, '#aa9daf');
			skin.addColorStop (1, '#7a6f80');
			ctx.fillStyle = skin;
			ctx.beginPath ();
			ctx.ellipse (0, -0.38 * size, 0.36 * size, 0.5 * size, 0, 0, Math.PI * 2);
			ctx.fill ();

			const lengths = [0.62, 0.78, 0.74, 0.56];
			const fractions = [0.45, 0.32, 0.23];
			ctx.lineCap = 'round';
			for (let i = 0; i < 4; i++) {
				let px = (i - 1.5) * 0.19 * size;
				let py = -0.8 * size;
				const lean = (i - 1.5) * 0.1;
				let angleNow = lean;
				const joints = [[px, py]];
				for (let seg = 0; seg < 3; seg++) {
					angleNow = lean + curl * seg * 0.6 * (i < 2 ? 1 : 0.7);
					const length = lengths[i] * size * fractions[seg] * (1 - curl * 0.18);
					px += Math.sin (angleNow) * length;
					py -= Math.cos (angleNow) * length;
					joints.push ([px, py]);
				}
				for (const [lineWidth, color] of [[0.15, '#33283a'], [0.115, '#a095a6']]) {
					ctx.strokeStyle = color;
					ctx.lineWidth = lineWidth * size;
					ctx.beginPath ();
					ctx.moveTo (joints[0][0], joints[0][1]);
					for (let j = 1; j < joints.length; j++) {
						ctx.lineTo (joints[j][0], joints[j][1]);
					}
					ctx.stroke ();
				}
				ctx.fillStyle = '#0c0709';
				const tipX = joints[3][0];
				const tipY = joints[3][1];
				ctx.beginPath ();
				ctx.moveTo (tipX - Math.cos (angleNow) * 0.05 * size, tipY - Math.sin (angleNow) * 0.05 * size);
				ctx.lineTo (tipX + Math.cos (angleNow) * 0.05 * size, tipY + Math.sin (angleNow) * 0.05 * size);
				ctx.lineTo (tipX + Math.sin (angleNow) * 0.2 * size, tipY - Math.cos (angleNow) * 0.2 * size);
				ctx.closePath ();
				ctx.fill ();
			}

			ctx.strokeStyle = '#33283a';
			ctx.lineWidth = 0.16 * size;
			ctx.beginPath ();
			ctx.moveTo (0.3 * size, -0.3 * size);
			ctx.lineTo (0.62 * size, -0.62 * size - curl * 0.1 * size);
			ctx.lineTo (0.7 * size, -0.95 * size);
			ctx.stroke ();
			ctx.strokeStyle = '#a095a6';
			ctx.lineWidth = 0.12 * size;
			ctx.stroke ();
			ctx.restore ();
		};

		const handPose = (t) => {
			const spread = height * 0.3;
			if (t < time.drop) {
				const crush = smooth ((t - time.crush) / 0.25);
				return { lx: width / 2 - spread, ly: height * 1.03, rx: width / 2 + spread, ry: height * 1.03, angle: 0.22, size: height * 0.19, curl: 0.35 + 0.5 * crush, alpha: 1 };
			}
			const reach = smooth ((t - (time.turn - 0.3)) / 0.5);
			if (reach > 0) {
				const y = height * mix (1.3, 1.1, reach);
				return { lx: width * 0.2, ly: y, rx: width * 0.8, ry: y, angle: 0.15, size: height * 0.2, curl: 0.9, alpha: reach * 0.9 };
			}
			const away = 1 - smooth ((t - time.drop) / 0.4);
			const sink = height * 0.4 * (1 - away);
			return { lx: width / 2 - spread, ly: height * 1.03 + sink, rx: width / 2 + spread, ry: height * 1.03 + sink, angle: 0.22, size: height * 0.19, curl: 0.85, alpha: away };
		};

		const drawHands = (t) => {
			if (t >= time.bite - 0.04) {
				return;
			}
			const pose = handPose (t);
			if (pose.alpha < 0.01) {
				return;
			}
			ctx.globalAlpha = pose.alpha;
			drawHand (pose.lx, pose.ly, pose.size, pose.angle, pose.curl, 1);
			drawHand (pose.rx, pose.ry, pose.size, -pose.angle, pose.curl, -1);
			ctx.globalAlpha = 1;
		};

		const drawPhoto = (t, flash) => {
			if (!(portrait.complete && portrait.naturalWidth > 0) || t > time.drop + 1) {
				return;
			}
			const age = Math.max (0, t - time.drop);
			const crush = smooth ((t - time.crush) / 0.25);
			const ch = height * 0.6;
			const cw = ch * 0.8;
			const tremble = Math.sin (t * 31) * height * 0.003 * (1 + crush * 3);
			const fall = age * age * height * 2.2;
			ctx.save ();
			ctx.translate (width / 2 + tremble, height * 0.46 + fall);
			ctx.rotate (-0.05 + age * 1.6 * (t < time.drop ? 0 : 1) + Math.sin (t * 3) * 0.01);
			ctx.scale (1 - crush * 0.08, 1 - crush * 0.04);
			ctx.fillStyle = 'rgba(0, 0, 0, 0.55)';
			ctx.fillRect (-cw / 2 + 6, -ch / 2 + 9, cw, ch);
			ctx.fillStyle = '#d9d0ba';
			ctx.fillRect (-cw / 2, -ch / 2, cw, ch);
			const inner = cw * 0.88;
			const picture = inner * portrait.naturalHeight / portrait.naturalWidth;
			ctx.drawImage (portrait, -inner / 2, -ch / 2 + cw * 0.06, inner, picture);
			ctx.fillStyle = 'rgba(70, 36, 30, 0.85)';
			ctx.font = `${Math.round (ch * 0.075)}px "EB Garamond", Georgia, serif`;
			ctx.textAlign = 'center';
			ctx.fillText ('Devin', 0, ch / 2 - ch * 0.07);
			if (crush > 0) {
				ctx.strokeStyle = `rgba(60, 45, 40, ${0.5 * crush})`;
				ctx.lineWidth = Math.max (1, height / 260);
				ctx.beginPath ();
				ctx.moveTo (-cw * 0.45, -ch * 0.3);
				ctx.lineTo (cw * 0.1, ch * 0.2);
				ctx.moveTo (cw * 0.4, -ch * 0.4);
				ctx.lineTo (-cw * 0.05, ch * 0.1);
				ctx.moveTo (-cw * 0.3, ch * 0.3);
				ctx.lineTo (cw * 0.35, ch * 0.05);
				ctx.stroke ();
			}
			ctx.fillStyle = `rgba(5, 3, 12, ${clamp (0.74 - flash * 0.8)})`;
			ctx.fillRect (-cw / 2, -ch / 2, cw, ch);
			ctx.restore ();
		};

		const drawFinish = (t) => {
			const k = smooth ((t - time.flood) / (time.floodEnd - time.flood));
			if (k <= 0) {
				return;
			}
			const breath = 1 + 0.06 * Math.sin (t * 4.5);
			const gradient = ctx.createRadialGradient (centerX, height * 0.55, 0, centerX, height * 0.55, Math.max (width, height) * 0.75 * breath);
			gradient.addColorStop (0, '#a3151a');
			gradient.addColorStop (0.48, '#5c0a0d');
			gradient.addColorStop (1, '#1c0204');
			ctx.globalAlpha = k;
			ctx.fillStyle = gradient;
			ctx.fillRect (0, 0, width, height);
			ctx.globalAlpha = 1;
		};

		const render = (t) => {
			const cam = cameraAt (t);
			const speed = cameraSpeed (t);
			const flash = flashAt (t);
			buildDevin ();

			ctx.setTransform (1, 0, 0, 1, 0, 0);
			ctx.globalAlpha = 1;
			ctx.globalCompositeOperation = 'source-over';
			ctx.fillStyle = '#000';
			ctx.fillRect (0, 0, width, height);

			if (t < time.floodEnd + 0.1) {
				const pitch = height * 0.6 * (1 - smooth ((t - time.lift) / (time.liftEnd - time.lift)));
				const drift = Math.sin (t * 2.3) * height * 0.004;
				const rush = clamp (speed / peak);
				const shake = (t >= time.bite ? Math.exp (-(t - time.bite) * 7) * 1.4 : 0) + flash * 0.25;
				const roll = Math.sin (t * 1.7) * 0.006 + Math.sin (t * 47) * 0.006 * shake;
				const zoom = 1.04 + rush * 0.06 + smooth ((t - (time.turn - 0.1)) / (time.bite - time.turn)) * 0.1;

				ctx.save ();
				ctx.translate (width / 2, height / 2);
				ctx.rotate (roll);
				ctx.scale (zoom, zoom);
				ctx.translate (-width / 2 + Math.sin (t * 61) * width * 0.008 * shake, -height / 2 - pitch + drift + Math.cos (t * 53) * height * 0.012 * shake);
				drawPlanes (cam, flash);
				for (const feature of world.features) {
					drawFeature (feature, cam, t, flash);
				}
				drawDevin (t, devinAt (t) - cam, flash);
				ctx.restore ();

				if (quality > 0 && rush > 0.35) {
					ctx.strokeStyle = `rgba(190, 200, 255, ${0.14 * rush})`;
					ctx.lineWidth = Math.max (1, height / 300);
					ctx.beginPath ();
					const reach = Math.max (width, height);
					for (const streak of world.streaks) {
						const wobble = 0.85 + 0.3 * ((t * 3 + streak.angle) % 1);
						const dx = Math.cos (streak.angle);
						const dy = Math.sin (streak.angle) * 0.7;
						ctx.moveTo (centerX + dx * reach * streak.inner * wobble, height / 2 + dy * reach * streak.inner * wobble);
						ctx.lineTo (centerX + dx * reach * streak.outer, height / 2 + dy * reach * streak.outer);
					}
					ctx.stroke ();
				}

				drawPhoto (t, flash);
				drawHands (t);

				if (flash > 0.02) {
					ctx.fillStyle = `rgba(150, 180, 255, ${flash * 0.14})`;
					ctx.fillRect (0, 0, width, height);
				}

				const hunger = smooth ((t - time.glide) / 3);
				const vignette = ctx.createRadialGradient (centerX, height * 0.5, height * 0.3, centerX, height * 0.5, Math.max (width, height) * 0.72);
				vignette.addColorStop (0, 'rgba(0, 0, 0, 0)');
				vignette.addColorStop (1, `rgba(${Math.round (80 * hunger)}, 0, ${Math.round (8 * hunger)}, ${0.66 - flash * 0.3})`);
				ctx.fillStyle = vignette;
				ctx.fillRect (0, 0, width, height);
			}

			drawFinish (t);

			if (t >= time.bite) {
				const burst = Math.exp (-(t - time.bite) * 9);
				if (burst > 0.01) {
					ctx.fillStyle = `rgba(255, 236, 228, ${burst * 0.95})`;
					ctx.fillRect (0, 0, width, height);
				}
			}

			if (quality === 2) {
				ctx.fillStyle = 'rgba(255, 255, 255, 0.04)';
				for (let i = 0; i < 140; i++) {
					ctx.fillRect (Math.random () * width, Math.random () * height, 1.5, 1.5);
				}
			}

			const fade = 1 - smooth (t / 0.7);
			if (fade > 0) {
				ctx.fillStyle = `rgba(0, 0, 0, ${fade})`;
				ctx.fillRect (0, 0, width, height);
			}
		};

		const renderIdle = (t) => {
			const flash = flashAt (t % 34, idleStrikes);
			const cam = 5;
			ctx.setTransform (1, 0, 0, 1, 0, 0);
			ctx.globalAlpha = 1;
			ctx.globalCompositeOperation = 'source-over';
			ctx.fillStyle = '#000';
			ctx.fillRect (0, 0, width, height);

			ctx.save ();
			ctx.translate (width / 2, height / 2);
			ctx.rotate (Math.sin (t * 0.35) * 0.004);
			ctx.scale (1.05, 1.05);
			ctx.translate (-width / 2 + Math.sin (t * 0.23) * width * 0.006, -height / 2 + Math.sin (t * 0.31) * height * 0.005);
			drawPlanes (cam, flash);
			for (const feature of world.features) {
				drawFeature (feature, cam, t, flash);
			}
			ctx.restore ();

			if (flash > 0.02) {
				ctx.fillStyle = `rgba(150, 180, 255, ${flash * 0.14})`;
				ctx.fillRect (0, 0, width, height);
			}

			const side = ctx.createLinearGradient (width * 0.3, 0, width, 0);
			side.addColorStop (0, 'rgba(6, 4, 8, 0)');
			side.addColorStop (1, 'rgba(6, 4, 8, 0.75)');
			ctx.fillStyle = side;
			ctx.fillRect (0, 0, width, height);

			const vignette = ctx.createRadialGradient (centerX, height * 0.5, height * 0.3, centerX, height * 0.5, Math.max (width, height) * 0.72);
			vignette.addColorStop (0, 'rgba(0, 0, 0, 0)');
			vignette.addColorStop (1, `rgba(0, 0, 0, ${0.62 - flash * 0.25})`);
			ctx.fillStyle = vignette;
			ctx.fillRect (0, 0, width, height);
		};

		resize ();
		window.addEventListener ('resize', resize);
		return {
			render,
			renderIdle,
			destroy: () => window.removeEventListener ('resize', resize),
			setQuality: (level) => {
				quality = Math.max (0, Math.min (2, level));
				resize ();
			},
			getQuality: () => quality
		};
	};

	const theme = new Audio ('assets/music/theme.mp3');
	theme.loop = true;
	theme.preload = 'auto';
	theme.volume = 0;
	let themeTimer = 0;
	let themeUnlocked = false;

	const fadeTheme = (target, seconds) => {
		clearInterval (themeTimer);
		const from = theme.volume;
		const since = performance.now ();
		const rising = target > from;
		themeTimer = setInterval (() => {
			const k = clamp ((performance.now () - since) / (seconds * 1000));
			const shaped = rising ? (10 ** (2.2 * k) - 1) / (10 ** 2.2 - 1) : k;
			theme.volume = mix (from, target, shaped);
			if (k >= 1) {
				clearInterval (themeTimer);
				if (target === 0) {
					theme.pause ();
				}
			}
		}, 50);
	};

	let themeFirst = true;

	const playTheme = (volume, seconds) => {
		Promise.resolve (theme.play ()).then (() => {
			fadeTheme (volume, themeFirst ? 8 : seconds);
			themeFirst = false;
		}).catch (() => {});
	};

	const noiseBuffer = (audio) => {
		const buffer = audio.createBuffer (1, audio.sampleRate, audio.sampleRate);
		const data = buffer.getChannelData (0);
		for (let i = 0; i < data.length; i++) {
			data[i] = Math.random () * 2 - 1;
		}
		return buffer;
	};

	const voices = (audio, out) => {
		const noise = noiseBuffer (audio);

		const burst = (at, length, type, frequency, gain, sweepTo) => {
			const source = audio.createBufferSource ();
			source.buffer = noise;
			const filter = audio.createBiquadFilter ();
			filter.type = type;
			filter.frequency.setValueAtTime (frequency, at);
			if (sweepTo) {
				filter.frequency.exponentialRampToValueAtTime (sweepTo, at + length);
			}
			const amp = audio.createGain ();
			amp.gain.setValueAtTime (gain, at);
			amp.gain.exponentialRampToValueAtTime (0.0001, at + length);
			source.connect (filter);
			filter.connect (amp);
			amp.connect (out);
			source.start (at, Math.random () * 0.4, length + 0.05);
		};

		const swell = (at, length, peakGain, from, to) => {
			const source = audio.createBufferSource ();
			source.buffer = noise;
			source.loop = true;
			const filter = audio.createBiquadFilter ();
			filter.type = 'bandpass';
			filter.Q.value = 0.8;
			filter.frequency.setValueAtTime (from, at);
			filter.frequency.exponentialRampToValueAtTime (to, at + length);
			const amp = audio.createGain ();
			amp.gain.setValueAtTime (0.0001, at);
			amp.gain.linearRampToValueAtTime (peakGain, at + length * 0.6);
			amp.gain.linearRampToValueAtTime (0.0001, at + length);
			source.connect (filter);
			filter.connect (amp);
			amp.connect (out);
			source.start (at);
			source.stop (at + length + 0.05);
		};

		const thump = (at, from, to, length, gain) => {
			const osc = audio.createOscillator ();
			osc.frequency.setValueAtTime (from, at);
			osc.frequency.exponentialRampToValueAtTime (to, at + length);
			const amp = audio.createGain ();
			amp.gain.setValueAtTime (gain, at);
			amp.gain.exponentialRampToValueAtTime (0.0001, at + length);
			osc.connect (amp);
			amp.connect (out);
			osc.start (at);
			osc.stop (at + length + 0.05);
		};

		return { noise, burst, swell, thump };
	};

	const scheduleSound = (audio, out, start) => {
		const { noise, burst, swell, thump } = voices (audio, out);

		const rain = audio.createBufferSource ();
		rain.buffer = noise;
		rain.loop = true;
		const high = audio.createBiquadFilter ();
		high.type = 'highpass';
		high.frequency.value = 700;
		const low = audio.createBiquadFilter ();
		low.type = 'lowpass';
		low.frequency.value = 7000;
		const rainGain = audio.createGain ();
		rainGain.gain.setValueAtTime (0.0001, start);
		rainGain.gain.linearRampToValueAtTime (0.07, start + 0.8);
		rain.connect (high);
		high.connect (low);
		low.connect (rainGain);
		rainGain.connect (out);
		rain.start (start);
		rain.stop (start + 12);

		strikes.forEach ((strike, i) => {
			const at = start + strike + 0.3 + (i % 3) * 0.12;
			burst (start + strike, 0.12, 'highpass', 2500, 0.1);
			burst (at, 2.2, 'lowpass', 240, 0.5, 60);
			thump (at, 70, 30, 1.2, 0.45);
		});

		for (const t of [0.9, 1.9]) {
			swell (start + t, 0.7, 0.05, 700, 1100);
		}
		for (const offset of [0, 0.08, 0.16]) {
			burst (start + time.crush + offset, 0.1, 'highpass', 2500, 0.16);
		}
		burst (start + time.drop + 0.35, 0.08, 'lowpass', 900, 0.15);

		for (const t of stepTimes) {
			const gap = devinAt (t) - cameraAt (t);
			const level = clamp (3 / Math.max (gap, 1.5), 0.08, 0.7);
			burst (start + t, 0.09, 'lowpass', 500, 0.3 * level);
			thump (start + t, 90, 45, 0.12, 0.4 * level);
		}

		swell (start + time.glide, time.turn - time.glide, 0.3, 200, 2800);
		burst (start + time.bite, 0.25, 'highpass', 3000, 0.4);
		thump (start + time.bite, 90, 28, 1.2, 0.85);

		for (const frequency of [55, 57.5]) {
			const drone = audio.createOscillator ();
			drone.frequency.value = frequency;
			const amp = audio.createGain ();
			amp.gain.setValueAtTime (0.0001, start + time.bite);
			amp.gain.linearRampToValueAtTime (0.14, start + time.floodEnd);
			drone.connect (amp);
			amp.connect (out);
			drone.start (start + time.bite);
			drone.stop (start + time.bite + 12);
		}
	};

	const veilSound = (kind) => {
		try {
			const AudioContextClass = window.AudioContext || window.webkitAudioContext;
			if (!AudioContextClass) {
				return;
			}
			const audio = new AudioContextClass ();
			const out = audio.createGain ();
			out.gain.value = 0.5;
			out.connect (audio.destination);
			audio.resume ();
			const { burst, swell, thump } = voices (audio, out);
			const now = audio.currentTime + 0.02;
			if (kind === 'load') {
				for (const offset of [0.05, 0.2, 0.34]) {
					thump (now + offset, 900, 380, 0.12, 0.2);
				}
				swell (now, 0.8, 0.12, 250, 600);
			} else if (kind === 'settings') {
				swell (now, 0.45, 0.14, 300, 900);
				thump (now + 0.45, 180, 120, 0.6, 0.35);
				thump (now + 0.45, 267, 190, 0.5, 0.2);
				burst (now + 0.45, 0.12, 'highpass', 2000, 0.25);
			} else {
				swell (now, 0.9, 0.12, 400, 1200);
				thump (now, 140, 90, 0.6, 0.05);
			}
			setTimeout (() => audio.close (), 2000);
		} catch (error) {
			return;
		}
	};

	const markup = `
		<canvas class="intro__canvas"></canvas>
		<div class="intro__text">
			<strong>Will you hunt?</strong>
			<em>Or will you be the hunted?</em>
			<span>Tap to begin</span>
		</div>
	`;

	let playing = false;
	let busy = false;
	let bypass = false;

	const findMenuButton = (target) => {
		const button = target.closest ? target.closest ('main-menu button') : null;
		if (!button) {
			return null;
		}
		const label = button.textContent.trim ().toLowerCase ();
		const action = (button.dataset.action || '').toLowerCase ();
		const open = (button.dataset.open || '').toLowerCase ();
		if (action === 'start' || label === 'start') {
			return { button, kind: 'start' };
		}
		for (const kind of ['load', 'settings', 'help']) {
			if (open === kind || label === kind) {
				return { button, kind };
			}
		}
		return null;
	};

	const playVeil = (kind, button) => {
		busy = true;
		const cover = { load: 700, settings: 520, help: 600 }[kind];
		const reveal = { load: 600, settings: 520, help: 600 }[kind];
		const element = document.createElement ('div');
		element.className = `veil veil--${kind}`;
		if (kind === 'load') {
			for (let i = 0; i < 14; i++) {
				const drip = document.createElement ('i');
				drip.style.setProperty ('--i', i);
				drip.style.setProperty ('--delay', `${(Math.random () * 0.2).toFixed (2)}s`);
				element.appendChild (drip);
			}
		} else if (kind === 'settings') {
			element.innerHTML = '<b></b><b></b>';
		}
		document.body.appendChild (element);
		element.classList.add ('veil--in');
		veilSound (kind);

		setTimeout (() => {
			bypass = true;
			button.click ();
			bypass = false;
			element.classList.remove ('veil--in');
			element.classList.add ('veil--out');
			setTimeout (() => {
				element.remove ();
				busy = false;
			}, reveal);
		}, cover);
	};

	const playIntro = (startButton) => {
		playing = true;
		fadeTheme (0, 0.5);

		const intro = document.createElement ('div');
		intro.className = 'intro';
		intro.innerHTML = markup;
		document.body.appendChild (intro);

		const portrait = new Image ();
		portrait.src = 'assets/images/devin.webp';
		const renderer = createRenderer (intro.querySelector ('canvas'), portrait);
		let frame = 0;
		let ready = false;

		const frameCost = () => {
			renderer.render (4.6);
			const start = performance.now ();
			for (const t of [4.6, 4.9, 5.4, 5.9]) {
				renderer.render (t);
			}
			return (performance.now () - start) / 4;
		};

		renderer.setQuality (1);
		const cost = frameCost ();
		if (cost > 9) {
			renderer.setQuality (0);
		} else if (cost < 3) {
			renderer.setQuality (2);
			if (frameCost () > 9) {
				renderer.setQuality (1);
			}
		}

		let began = performance.now ();
		let lastFrame = 0;
		let counted = 0;
		let spent = 0;

		const tick = (now) => {
			if (lastFrame) {
				counted++;
				spent += Math.min (now - lastFrame, 100);
				if (counted >= 25) {
					if (spent / counted > 30) {
						renderer.setQuality (renderer.getQuality () - 1);
					}
					counted = 0;
					spent = 0;
				}
			}
			lastFrame = now;
			renderer.render ((now - began) / 1000);
			frame = requestAnimationFrame (tick);
		};
		frame = requestAnimationFrame (tick);

		let sound = null;
		try {
			const AudioContextClass = window.AudioContext || window.webkitAudioContext;
			if (AudioContextClass) {
				const context = new AudioContextClass ();
				const master = context.createGain ();
				master.gain.value = 0.55;
				master.connect (context.destination);
				context.resume ();
				scheduleSound (context, master, context.currentTime + 0.1);
				sound = { context, master };
			}
		} catch (error) {
			sound = null;
		}

		const silence = () => {
			if (!sound) {
				return;
			}
			const { context, master } = sound;
			sound = null;
			master.gain.setTargetAtTime (0, context.currentTime, 0.08);
			setTimeout (() => context.close (), 700);
		};

		const skipAhead = () => {
			began -= 9000;
			intro.classList.add ('intro--skip');
			silence ();
			ready = true;
		};

		const readyTimer = setTimeout (() => {
			ready = true;
		}, time.ready * 1000);

		if (window.matchMedia && window.matchMedia ('(prefers-reduced-motion: reduce)').matches) {
			skipAhead ();
		}

		let started = false;

		const begin = () => {
			started = true;
			silence ();
			bypass = true;
			startButton.click ();
			bypass = false;
			playTheme (0.25, 3);

			const game = document.querySelector ('game-screen');
			const waited = performance.now ();
			const reveal = () => {
				if (game && game.offsetHeight === 0 && performance.now () - waited < 2500) {
					setTimeout (reveal, 50);
					return;
				}
				intro.classList.add ('intro--out');
				setTimeout (() => {
					cancelAnimationFrame (frame);
					renderer.destroy ();
					intro.remove ();
					playing = false;
				}, 900);
			};
			setTimeout (reveal, 250);
		};

		intro.addEventListener ('click', () => {
			if (started) {
				return;
			}
			if (ready) {
				ready = false;
				begin ();
				return;
			}
			clearTimeout (readyTimer);
			skipAhead ();
		});
	};

	window.addEventListener ('click', (event) => {
		if (themeUnlocked) {
			return;
		}
		themeUnlocked = true;
		const match = findMenuButton (event.target);
		if (!match || match.kind !== 'start') {
			playTheme (0.35, 2.5);
		}
	}, true);

	window.addEventListener ('click', (event) => {
		if (bypass || playing || busy) {
			return;
		}
		const match = findMenuButton (event.target);
		if (!match) {
			return;
		}
		event.preventDefault ();
		event.stopImmediatePropagation ();
		if (match.kind === 'start') {
			playIntro (match.button);
		} else {
			playVeil (match.kind, match.button);
		}
	}, true);
	const startMenuScene = (attempt = 0) => {
		const screen = document.querySelector ('main-screen');
		if (!screen) {
			if (attempt < 20) {
				setTimeout (() => startMenuScene (attempt + 1), 250);
			}
			return;
		}

		const canvas = document.createElement ('canvas');
		canvas.className = 'menu-scene';
		const attach = () => {
			if (canvas.parentNode !== screen) {
				screen.prepend (canvas);
			}
		};
		attach ();
		new MutationObserver (attach).observe (screen, { childList: true });

		const renderer = createRenderer (canvas, new Image ());
		renderer.setQuality (1);
		const began = performance.now ();
		let last = 0;
		let width = 0;
		let spent = 0;
		let frames = 0;

		const loop = (now) => {
			requestAnimationFrame (loop);
			if (document.hidden || playing || busy || screen.offsetHeight === 0 || now - last < (renderer.getQuality () === 0 ? 42 : 32)) {
				return;
			}
			last = now;
			if (canvas.clientWidth !== width) {
				width = canvas.clientWidth;
				renderer.setQuality (1);
				renderer.renderIdle (0);
				const check = performance.now ();
				for (let i = 1; i <= 3; i++) {
					renderer.renderIdle (i);
				}
				if ((performance.now () - check) / 3 > 9) {
					renderer.setQuality (0);
				}
			}
			const start = performance.now ();
			renderer.renderIdle ((now - began) / 1000);
			spent += performance.now () - start;
			frames++;
			if (frames >= 30) {
				if (spent / frames > 14 && renderer.getQuality () > 0) {
					renderer.setQuality (renderer.getQuality () - 1);
				}
				spent = 0;
				frames = 0;
			}
		};
		requestAnimationFrame (loop);
	};

	let uiAudio = null;
	const tick = () => {
		try {
			if (!uiAudio) {
				const AudioContextClass = window.AudioContext || window.webkitAudioContext;
				if (!AudioContextClass) {
					return;
				}
				uiAudio = new AudioContextClass ();
			}
			uiAudio.resume ();
			const now = uiAudio.currentTime;
			const osc = uiAudio.createOscillator ();
			const amp = uiAudio.createGain ();
			osc.frequency.setValueAtTime (1500, now);
			osc.frequency.exponentialRampToValueAtTime (900, now + 0.05);
			amp.gain.setValueAtTime (0.05, now);
			amp.gain.exponentialRampToValueAtTime (0.0001, now + 0.07);
			osc.connect (amp);
			amp.connect (uiAudio.destination);
			osc.start (now);
			osc.stop (now + 0.08);
		} catch (error) {
			return;
		}
	};

	window.addEventListener ('pointerdown', (event) => {
		if (event.target.closest && event.target.closest ('main-menu button, quick-menu button, choice-container button')) {
			tick ();
		}
	}, true);

	const revealTitle = () => document.documentElement.classList.add ('fonts-ready');
	const whenFontsReady = () => {
		if (!document.fonts || !document.fonts.load) {
			revealTitle ();
			return;
		}
		Promise.race ([
			document.fonts.load ('1em "EB Garamond"', 'THE DIH PROJECT'),
			new Promise ((resolve) => setTimeout (resolve, 2500))
		]).then (revealTitle, revealTitle);
	};
	if (document.readyState === 'complete') {
		whenFontsReady ();
	} else {
		window.addEventListener ('load', whenFontsReady);
	}

	if (document.readyState === 'loading') {
		document.addEventListener ('DOMContentLoaded', () => startMenuScene ());
	} else {
		startMenuScene ();
	}
})();


$_ready (() => {
	// 2. Inside the $_ready function:

	monogatari.init ('#monogatari').then (() => {
		// 3. Inside the init function:

	});
});
