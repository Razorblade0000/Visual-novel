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

monogatari.debug.level(5);
(() => {
	const time = {
		fall: 2,
		land: 2.5,
		stop: 3.4,
		eyes: 3,
		charge: 3.7,
		bite: 4.45,
		flood: 4.55,
		floodEnd: 5.4,
		ready: 6.4
	};
	const fogColor = [46, 34, 58];
	const eyeHeight = 1.65;
	const stride = 3.3;
	const maxTime = 9;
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

	const speedAt = (t) => {
		if (t < 0.7) {
			return 9 * smooth (t / 0.7);
		}
		if (t < time.land) {
			return 9;
		}
		if (t < time.stop) {
			return 9 * (1 - smooth ((t - time.land) / (time.stop - time.land)));
		}
		return 0;
	};

	const distances = [0];
	for (let i = 1; i <= maxTime * steps; i++) {
		distances.push (distances[i - 1] + speedAt (i / steps) / steps);
	}

	const distanceAt = (t) => {
		const position = clamp (t, 0, maxTime) * steps;
		const index = Math.min (Math.floor (position), distances.length - 2);
		return mix (distances[index], distances[index + 1], position - index);
	};

	const footsteps = [];
	for (let i = 1; i < time.stop * steps; i++) {
		if (Math.floor (distances[i] / stride) > Math.floor (distances[i - 1] / stride)) {
			footsteps.push (i / steps);
		}
	}

	const beats = [];
	for (let beat = 1; beat < time.bite; beat += 0.85 - 0.43 * clamp ((beat - 1) / 3.4)) {
		beats.push (beat);
	}

	const heartbeat = (t) => {
		let pulse = 0;
		for (const beat of beats) {
			const age = t - beat;
			if (age >= 0 && age < 0.6) {
				pulse = Math.max (pulse, Math.exp (-age * 8));
			}
			const second = t - beat - 0.18;
			if (second >= 0 && second < 0.6) {
				pulse = Math.max (pulse, 0.6 * Math.exp (-second * 9));
			}
		}
		return pulse;
	};

	const buildWorld = () => {
		const random = seeded (7);
		const buildings = [];
		const lamps = [];

		for (const side of [-1, 1]) {
			let z = -12;
			while (z < 240) {
				const length = 9 + random () * 14;
				const height = 8 + random () * 14;
				const windows = [];
				for (let wz = 1.5; wz < length - 2; wz += 3) {
					for (let wy = 3; wy < height - 2; wy += 3.4) {
						if (random () < 0.22) {
							windows.push ({ z: wz, y: wy, flicker: random () < 0.15 ? 5 + random () * 20 : 0 });
						}
					}
				}
				buildings.push ({ x: side * (7.5 + random () * 1.2), z0: z, z1: z + length, height, windows });
				z += length + (random () < 0.3 ? 4 + random () * 6 : 0);
			}
		}

		for (let i = 0; i < 16; i++) {
			lamps.push ({ z: 6 + i * 15, side: i % 2 ? 1 : -1, flicker: random () < 0.3 ? 5 + random () * 20 : 0 });
		}

		buildings.sort ((a, b) => b.z0 - a.z0);

		const drops = Array.from ({ length: 120 }, () => ({
			x: random (),
			y: random (),
			speed: 0.9 + random () * 0.9,
			length: 0.02 + random () * 0.03
		}));

		const puffs = Array.from ({ length: 28 }, () => ({
			angle: random () * Math.PI * 2,
			speed: 1.5 + random () * 3,
			rise: 0.6 + random () * 1.2,
			size: 0.5 + random () * 0.8
		}));

		return { buildings, lamps, drops, puffs, landZ: distanceAt (time.land) + 11 };
	};

	const createRenderer = (canvas) => {
		const ctx = canvas.getContext ('2d');
		const world = buildWorld ();
		let width = 0;
		let height = 0;
		let focal = 0;
		let centerX = 0;
		let horizon = 0;

		const resize = () => {
			const ratio = Math.min (window.devicePixelRatio || 1, 2) * 0.6;
			width = Math.max (320, Math.round (canvas.clientWidth * ratio));
			height = Math.max (180, Math.round (canvas.clientHeight * ratio));
			canvas.width = width;
			canvas.height = height;
			focal = Math.max (width * 0.55, height * 0.7);
			centerX = width / 2;
			horizon = height * 0.45;
		};

		const project = (x, y, z) => {
			const scale = focal / z;
			return { x: centerX + x * scale, y: horizon + (eyeHeight - y) * scale, scale };
		};

		const fogAt = (z) => clamp ((z - 6) / 100) ** 0.8;

		const shade = (base, z, alpha = 1) => {
			const fog = fogAt (z);
			const r = Math.round (mix (base[0], fogColor[0], fog));
			const g = Math.round (mix (base[1], fogColor[1], fog));
			const b = Math.round (mix (base[2], fogColor[2], fog));
			return `rgba(${r}, ${g}, ${b}, ${alpha})`;
		};

		const quad = (points) => {
			ctx.beginPath ();
			ctx.moveTo (points[0].x, points[0].y);
			for (let i = 1; i < points.length; i++) {
				ctx.lineTo (points[i].x, points[i].y);
			}
			ctx.closePath ();
		};

		const drawSky = () => {
			const sky = ctx.createLinearGradient (0, 0, 0, horizon);
			sky.addColorStop (0, '#07050c');
			sky.addColorStop (1, `rgb(${fogColor.join (',')})`);
			ctx.fillStyle = sky;
			ctx.fillRect (-width, -height, width * 3, height * 3);

			const moonX = centerX + height * 0.04;
			const moonY = horizon - height * 0.27;
			const glow = ctx.createRadialGradient (moonX, moonY, 0, moonX, moonY, height * 0.3);
			glow.addColorStop (0, 'rgba(230, 223, 207, 0.35)');
			glow.addColorStop (1, 'rgba(230, 223, 207, 0)');
			ctx.fillStyle = glow;
			ctx.fillRect (moonX - height * 0.3, moonY - height * 0.3, height * 0.6, height * 0.6);
			ctx.fillStyle = '#e6dfcf';
			ctx.beginPath ();
			ctx.arc (moonX, moonY, height * 0.035, 0, Math.PI * 2);
			ctx.fill ();
		};

		const drawRoad = (cam) => {
			const far = 240;
			const near = 0.4;
			const road = ctx.createLinearGradient (0, horizon, 0, height);
			road.addColorStop (0, `rgb(${fogColor.join (',')})`);
			road.addColorStop (0.35, '#16121c');
			road.addColorStop (1, '#07060a');
			ctx.fillStyle = road;
			ctx.fillRect (-width, horizon, width * 3, height * 2);

			ctx.fillStyle = shade ([26, 22, 32], 12);
			for (const side of [-1, 1]) {
				quad ([
					project (side * 5, 0, near),
					project (side * 8.5, 0, near),
					project (side * 8.5, 0, far),
					project (side * 5, 0, far)
				]);
				ctx.fill ();
			}

			for (let k = Math.floor (cam / 6) - 1; k < Math.floor (cam / 6) + 40; k++) {
				const z0 = k * 6 - cam;
				const z1 = z0 + 2.5;
				if (z1 < near) {
					continue;
				}
				const start = Math.max (z0, near);
				ctx.fillStyle = shade ([150, 142, 128], start, 0.55);
				quad ([
					project (-0.12, 0, start),
					project (0.12, 0, start),
					project (0.12, 0, z1),
					project (-0.12, 0, z1)
				]);
				ctx.fill ();
			}

			ctx.save ();
			ctx.globalCompositeOperation = 'lighter';
			for (const lamp of world.lamps) {
				const z = lamp.z - cam;
				if (z < 1 || z > 120) {
					continue;
				}
				const pool = project (lamp.side * 3.6, 0, z);
				const front = project (0, 0, Math.max (z - 3.5, 0.4));
				const back = project (0, 0, z + 3.5);
				const ry = Math.abs (front.y - back.y) / 2;
				const rx = 5 * pool.scale;
				const fade = (1 - fogAt (z) * 0.7) * clamp (z / 14);
				ctx.fillStyle = `rgba(255, 190, 110, ${0.14 * fade})`;
				ctx.beginPath ();
				ctx.ellipse (pool.x, pool.y, rx, ry, 0, 0, Math.PI * 2);
				ctx.fill ();

				const streak = ctx.createLinearGradient (0, pool.y, 0, pool.y + height * 0.3);
				streak.addColorStop (0, `rgba(255, 190, 110, ${0.2 * fade})`);
				streak.addColorStop (1, 'rgba(255, 190, 110, 0)');
				ctx.fillStyle = streak;
				ctx.fillRect (pool.x - 0.35 * pool.scale, pool.y, 0.7 * pool.scale, height * 0.3);
			}
			ctx.restore ();
		};

		const drawBuildings = (cam, t) => {
			for (const building of world.buildings) {
				const near = building.z0 - cam;
				const far = building.z1 - cam;
				if (far <= 0.5 || near > 200) {
					continue;
				}
				const start = Math.max (near, 0.5);
				const mid = (start + far) / 2;

				if (near > 0.5) {
					const outer = building.x * 3.5;
					ctx.fillStyle = shade ([14, 12, 20], near);
					quad ([
						project (building.x, 0, near),
						project (outer, 0, near),
						project (outer, building.height, near),
						project (building.x, building.height, near)
					]);
					ctx.fill ();
				}

				ctx.fillStyle = shade ([9, 8, 13], mid);
				quad ([
					project (building.x, 0, start),
					project (building.x, building.height, start),
					project (building.x, building.height, far),
					project (building.x, 0, far)
				]);
				ctx.fill ();

				for (const window of building.windows) {
					const z0 = building.z0 + window.z - cam;
					const z1 = z0 + 1.3;
					if (z0 < 0.6) {
						continue;
					}
					const on = window.flicker ? (Math.sin (t * 23 + window.flicker) > 0.1 ? 1 : 0.15) : 1;
					ctx.fillStyle = shade ([245, 190, 110], z0, 0.85 * on);
					quad ([
						project (building.x, window.y, z0),
						project (building.x, window.y + 1.5, z0),
						project (building.x, window.y + 1.5, z1),
						project (building.x, window.y, z1)
					]);
					ctx.fill ();
				}
			}
		};

		const drawLamps = (cam, t) => {
			for (const lamp of world.lamps) {
				const z = lamp.z - cam;
				if (z < 0.5 || z > 150) {
					continue;
				}
				const base = project (lamp.side * 5.6, 0, z);
				const top = project (lamp.side * 5.6, 6.4, z);
				const head = project (lamp.side * 4.6, 6.6, z);
				const strength = lamp.flicker ? (Math.sin (t * 19 + lamp.flicker) > -0.2 ? 1 : 0.25) : 1;

				ctx.strokeStyle = shade ([6, 5, 9], z);
				ctx.lineWidth = Math.max (1, 0.16 * base.scale);
				ctx.beginPath ();
				ctx.moveTo (base.x, base.y);
				ctx.lineTo (top.x, top.y);
				ctx.lineTo (head.x, head.y);
				ctx.stroke ();

				const radius = Math.max (8, 3.4 * head.scale);
				ctx.save ();
				ctx.globalCompositeOperation = 'lighter';
				const glow = ctx.createRadialGradient (head.x, head.y, 0, head.x, head.y, radius);
				glow.addColorStop (0, `rgba(255, 214, 150, ${0.95 * strength})`);
				glow.addColorStop (0.25, `rgba(255, 176, 90, ${0.4 * strength})`);
				glow.addColorStop (1, 'rgba(255, 150, 60, 0)');
				ctx.fillStyle = glow;
				ctx.fillRect (head.x - radius, head.y - radius, radius * 2, radius * 2);
				ctx.restore ();
			}
		};

		const drawFigure = (t, pose) => {
			const { sway, reach, hem, rim, lit } = pose;
			const dark = '#050309';
			const pale = '#8f8291';
			ctx.lineJoin = 'round';
			ctx.lineCap = 'round';
			ctx.lineWidth = 0.022;
			ctx.strokeStyle = rim;

			const wide = 0.42 + 0.34 * sway;
			ctx.beginPath ();
			ctx.moveTo (-0.27, 1.6);
			ctx.bezierCurveTo (-0.5, 1.45, -wide * 1.15, 0.9, -wide, hem + 0.1);
			const teeth = 6;
			for (let i = 0; i < teeth; i++) {
				const x0 = -wide + (2 * wide * i) / teeth;
				const x1 = -wide + (2 * wide * (i + 1)) / teeth;
				const drop = 0.1 + 0.07 * Math.sin (t * 5 + i * 1.7);
				ctx.lineTo ((x0 + x1) / 2, hem - drop);
				ctx.lineTo (x1, hem + 0.1);
			}
			ctx.bezierCurveTo (wide * 1.15, 0.9, 0.5, 1.45, 0.27, 1.6);
			ctx.closePath ();
			const cloth = ctx.createLinearGradient (0, 1.6, 0, hem);
			cloth.addColorStop (0, '#07040a');
			cloth.addColorStop (1, '#2a070b');
			ctx.fillStyle = cloth;
			ctx.fill ();
			ctx.stroke ();

			ctx.fillStyle = dark;
			for (const side of [-1, 1]) {
				ctx.beginPath ();
				ctx.moveTo (side * 0.04, 0.95);
				ctx.lineTo (side * 0.17, 0.95);
				ctx.lineTo (side * 0.14, 0.12);
				ctx.lineTo (side * 0.23, 0);
				ctx.lineTo (side * 0.04, 0);
				ctx.lineTo (side * 0.06, 0.12);
				ctx.closePath ();
				ctx.fill ();
				ctx.stroke ();
			}

			const coat = ctx.createLinearGradient (0, 1.55, 0, 0.35);
			coat.addColorStop (0, '#0d0a12');
			coat.addColorStop (1, '#040207');
			ctx.fillStyle = coat;
			ctx.beginPath ();
			ctx.moveTo (-0.25, 1.56);
			ctx.bezierCurveTo (-0.28, 1.4, -0.2, 1.2, -0.18, 1.02);
			ctx.bezierCurveTo (-0.24, 0.8, -0.34, 0.55, -0.4 - 0.05 * sway, 0.36);
			ctx.lineTo (-0.02, 0.41);
			ctx.lineTo (0.02, 0.41);
			ctx.lineTo (0.4 + 0.05 * sway, 0.36);
			ctx.bezierCurveTo (0.34, 0.55, 0.24, 0.8, 0.18, 1.02);
			ctx.bezierCurveTo (0.2, 1.2, 0.28, 1.4, 0.25, 1.56);
			ctx.closePath ();
			ctx.fill ();
			ctx.stroke ();

			ctx.save ();
			ctx.globalAlpha = 0.5;
			ctx.beginPath ();
			ctx.moveTo (0, 1.3);
			ctx.lineTo (0, 0.42);
			ctx.stroke ();
			ctx.restore ();

			ctx.fillStyle = dark;
			for (const side of [-1, 1]) {
				ctx.beginPath ();
				ctx.moveTo (side * 0.24, 1.55);
				ctx.lineTo (side * 0.33, 1.82);
				ctx.lineTo (side * 0.12, 1.64);
				ctx.lineTo (side * 0.06, 1.57);
				ctx.closePath ();
				ctx.fill ();
				ctx.stroke ();
			}

			for (const side of [-1, 1]) {
				const shoulder = [side * 0.24, 1.52];
				const elbow = [mix (side * 0.33, side * 0.52, reach), mix (1.12, 1.45, reach)];
				const wrist = [mix (side * 0.3, side * 0.64, reach), mix (0.72, 1.86, reach)];
				for (const [width, color] of [[0.15, rim], [0.12, dark]]) {
					ctx.strokeStyle = color;
					ctx.lineWidth = width;
					ctx.beginPath ();
					ctx.moveTo (shoulder[0], shoulder[1]);
					ctx.lineTo (elbow[0], elbow[1]);
					ctx.stroke ();
				}
				for (const [width, color] of [[0.12, rim], [0.09, dark]]) {
					ctx.strokeStyle = color;
					ctx.lineWidth = width;
					ctx.beginPath ();
					ctx.moveTo (elbow[0], elbow[1]);
					ctx.lineTo (wrist[0], wrist[1]);
					ctx.stroke ();
				}

				const angle = Math.atan2 (wrist[1] - elbow[1], wrist[0] - elbow[0]);
				ctx.save ();
				ctx.globalAlpha = lit;
				ctx.fillStyle = pale;
				ctx.beginPath ();
				ctx.ellipse (wrist[0], wrist[1], 0.035, 0.05, angle + Math.PI / 2, 0, Math.PI * 2);
				ctx.fill ();
				ctx.strokeStyle = '#b3a6b5';
				ctx.lineWidth = 0.014;
				for (let finger = 0; finger < 4; finger++) {
					const spread = angle + (finger - 1.5) * 0.28;
					ctx.beginPath ();
					ctx.moveTo (wrist[0] + Math.cos (angle) * 0.03, wrist[1] + Math.sin (angle) * 0.03);
					ctx.lineTo (wrist[0] + Math.cos (spread) * 0.17, wrist[1] + Math.sin (spread) * 0.17);
					ctx.stroke ();
				}
				ctx.restore ();
			}

			ctx.strokeStyle = rim;
			ctx.lineWidth = 0.02;
			ctx.fillStyle = '#3c3340';
			ctx.fillRect (-0.045, 1.58, 0.09, 0.1);

			ctx.fillStyle = '#4a3f4d';
			for (const side of [-1, 1]) {
				ctx.beginPath ();
				ctx.moveTo (side * 0.075, 1.77);
				ctx.lineTo (side * 0.17, 1.9);
				ctx.lineTo (side * 0.09, 1.7);
				ctx.closePath ();
				ctx.fill ();
			}

			ctx.save ();
			ctx.globalAlpha = lit;
			const face = ctx.createRadialGradient (0.01, 1.77, 0.01, 0, 1.75, 0.15);
			face.addColorStop (0, '#aa9eac');
			face.addColorStop (0.6, '#6d6070');
			face.addColorStop (1, '#1c1422');
			ctx.fillStyle = face;
			ctx.beginPath ();
			ctx.ellipse (0, 1.75, 0.085, 0.125, 0, 0, Math.PI * 2);
			ctx.fill ();
			ctx.stroke ();
			ctx.fillStyle = 'rgba(10, 5, 12, 0.55)';
			for (const side of [-1, 1]) {
				ctx.beginPath ();
				ctx.ellipse (side * 0.048, 1.71, 0.02, 0.045, 0, 0, Math.PI * 2);
				ctx.fill ();
			}
			ctx.restore ();

			ctx.fillStyle = '#040207';
			ctx.beginPath ();
			ctx.moveTo (-0.1, 1.76);
			ctx.bezierCurveTo (-0.12, 1.95, 0.12, 1.95, 0.1, 1.76);
			ctx.lineTo (0.09, 1.82);
			ctx.lineTo (0, 1.85);
			ctx.lineTo (-0.09, 1.82);
			ctx.closePath ();
			ctx.fill ();
			for (const side of [-1, 1]) {
				ctx.beginPath ();
				ctx.moveTo (side * 0.095, 1.78);
				ctx.quadraticCurveTo (side * 0.13, 1.7, side * 0.12, 1.58);
				ctx.lineTo (side * 0.09, 1.7);
				ctx.closePath ();
				ctx.fill ();
			}

			ctx.fillStyle = '#0a0509';
			for (const side of [-1, 1]) {
				ctx.beginPath ();
				ctx.ellipse (side * 0.04, 1.775, 0.028, 0.013, side * -0.25, 0, Math.PI * 2);
				ctx.fill ();
			}

			ctx.strokeStyle = '#1a0508';
			ctx.lineWidth = 0.008;
			ctx.beginPath ();
			ctx.moveTo (-0.03, 1.69);
			ctx.lineTo (0.03, 1.69);
			ctx.stroke ();
			if (t >= time.eyes) {
				ctx.fillStyle = '#efe4d8';
				for (const side of [-1, 1]) {
					ctx.beginPath ();
					ctx.moveTo (side * 0.02 - 0.008, 1.69);
					ctx.lineTo (side * 0.02 + 0.008, 1.69);
					ctx.lineTo (side * 0.02, 1.665);
					ctx.closePath ();
					ctx.fill ();
				}
			}
		};

		const drawVampire = (t, cam) => {
			if (t < time.fall) {
				return;
			}
			const distance = world.landZ - cam;
			let z = distance;
			let lift = 0;
			let stretch = 1;
			let squash = 1;

			if (t < time.land) {
				const k = (t - time.fall) / (time.land - time.fall);
				lift = mix (18, 0, k * k);
				stretch = 1.2;
			} else if (t < time.land + 0.7) {
				squash = 0.72 + 0.28 * smooth ((t - time.land - 0.1) / 0.5);
			}

			if (t >= time.charge) {
				const k = clamp ((t - time.charge) / (time.bite - time.charge));
				z = mix (distance, 1.1, k ** 2.2);
				lift = Math.sin (k * Math.PI) * 0.9;
			}
			if (z < 1.3) {
				return;
			}

			const p = project (0, lift, z);
			const unit = p.scale;
			const charge = t >= time.charge ? smooth ((t - time.charge) / (time.bite - time.charge)) : 0;
			const pose = {
				sway: 1 + 0.08 * Math.sin (t * 6) + 1.1 * charge,
				reach: t < time.land ? 0.7 : smooth ((t - time.charge) / 0.35),
				hem: t < time.land ? 1.2 : mix (0.9, 0.05, smooth ((t - time.land) / 0.5)),
				rim: shade ([150, 120, 170], z, 0.55),
				lit: 0.75 * (1 - fogAt (z) * 0.6)
			};

			ctx.save ();
			ctx.translate (p.x, p.y);
			ctx.scale (unit, -unit * squash * stretch);
			drawFigure (t, pose);
			ctx.restore ();

			if (t >= time.eyes) {
				const glow = clamp ((t - time.eyes) / 0.4);
				const radius = Math.max (3, 0.13 * unit * (0.6 + glow * 0.6));
				ctx.save ();
				ctx.globalCompositeOperation = 'lighter';
				for (const side of [-1, 1]) {
					const ex = p.x + side * 0.04 * unit;
					const ey = p.y - 1.775 * unit * squash * stretch;
					const halo = ctx.createRadialGradient (ex, ey, 0, ex, ey, radius);
					halo.addColorStop (0, `rgba(255, 60, 50, ${glow})`);
					halo.addColorStop (0.3, `rgba(255, 30, 30, ${0.5 * glow})`);
					halo.addColorStop (1, 'rgba(255, 0, 0, 0)');
					ctx.fillStyle = halo;
					ctx.fillRect (ex - radius, ey - radius, radius * 2, radius * 2);
				}
				ctx.restore ();
			}
		};

		const drawDust = (t, cam) => {
			const age = t - time.land;
			if (age < 0 || age > 1.6) {
				return;
			}
			for (const puff of world.puffs) {
				const reach = puff.speed * (1 - Math.exp (-age * 2.2)) / 2.2;
				const x = Math.cos (puff.angle) * reach;
				const z = world.landZ - cam + Math.sin (puff.angle) * reach;
				if (z < 0.8) {
					continue;
				}
				const p = project (x, 0.25 + puff.rise * age * 0.4, z);
				const radius = (puff.size + age * 1.4) * p.scale * 0.5;
				const alpha = 0.3 * Math.exp (-age * 1.8);
				const gradient = ctx.createRadialGradient (p.x, p.y, 0, p.x, p.y, radius);
				gradient.addColorStop (0, `rgba(120, 105, 130, ${alpha})`);
				gradient.addColorStop (1, 'rgba(120, 105, 130, 0)');
				ctx.fillStyle = gradient;
				ctx.fillRect (p.x - radius, p.y - radius, radius * 2, radius * 2);
			}
		};

		const drawRain = (t) => {
			ctx.strokeStyle = 'rgba(190, 200, 230, 0.16)';
			ctx.lineWidth = Math.max (1, height / 360);
			ctx.beginPath ();
			for (const drop of world.drops) {
				const x = (((drop.x - t * 0.08 * drop.speed) % 1) + 1) % 1 * width;
				const y = ((drop.y + t * drop.speed * 1.3) % 1) * height;
				ctx.moveTo (x, y);
				ctx.lineTo (x - width * 0.01, y + drop.length * height);
			}
			ctx.stroke ();
		};

		const drawArms = (t, run, phase) => {
			const alpha = clamp (run * 1.6);
			if (alpha <= 0) {
				return;
			}
			ctx.save ();
			ctx.globalAlpha = alpha;
			for (const side of [-1, 1]) {
				const swing = Math.sin ((phase + (side > 0 ? 0 : 0.5)) * Math.PI);
				const x = centerX + side * width * 0.3;
				const y = height * (1.0 - 0.07 * swing);
				ctx.fillStyle = '#0a090d';
				ctx.beginPath ();
				ctx.moveTo (x + side * width * 0.1, height * 1.05);
				ctx.lineTo (x + side * width * 0.2, height * 1.05);
				ctx.lineTo (x + side * width * 0.02, y);
				ctx.lineTo (x - side * width * 0.03, y);
				ctx.closePath ();
				ctx.fill ();
				ctx.fillStyle = '#2b2226';
				ctx.beginPath ();
				ctx.ellipse (x, y - height * 0.02, width * 0.028, height * 0.05, side * 0.3, 0, Math.PI * 2);
				ctx.fill ();
			}
			ctx.restore ();
		};

		const drawBite = (t) => {
			const k = smooth ((t - (time.bite - 0.2)) / 0.2);
			if (k <= 0) {
				return;
			}
			ctx.fillStyle = `rgba(0, 0, 0, ${0.85 * k})`;
			ctx.fillRect (0, 0, width, height);

			const spacing = height * 0.3;
			const eyeY = height * 0.36;
			ctx.save ();
			ctx.globalCompositeOperation = 'lighter';
			for (const side of [-1, 1]) {
				const ex = centerX + side * spacing * 0.5;
				const radius = height * 0.2 * k;
				const halo = ctx.createRadialGradient (ex, eyeY, 0, ex, eyeY, radius);
				halo.addColorStop (0, `rgba(255, 70, 55, ${k})`);
				halo.addColorStop (0.35, `rgba(255, 30, 30, ${0.55 * k})`);
				halo.addColorStop (1, 'rgba(255, 0, 0, 0)');
				ctx.fillStyle = halo;
				ctx.fillRect (ex - radius, eyeY - radius, radius * 2, radius * 2);
			}
			ctx.restore ();

			const mouthY = height * 0.74;
			const mouth = ctx.createRadialGradient (centerX, mouthY, 0, centerX, mouthY, height * 0.36);
			mouth.addColorStop (0, `rgba(70, 4, 8, ${k})`);
			mouth.addColorStop (1, 'rgba(0, 0, 0, 0)');
			ctx.fillStyle = mouth;
			ctx.fillRect (0, height * 0.4, width, height * 0.6);

			ctx.fillStyle = `rgba(238, 228, 214, ${k})`;
			for (const side of [-1, 1]) {
				const fx = centerX + side * height * 0.14;
				ctx.beginPath ();
				ctx.moveTo (fx - height * 0.04, height * 0.58);
				ctx.lineTo (fx + height * 0.04, height * 0.58);
				ctx.lineTo (fx, height * 0.82);
				ctx.closePath ();
				ctx.fill ();
			}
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

		const drawGrain = () => {
			ctx.fillStyle = 'rgba(255, 255, 255, 0.05)';
			for (let i = 0; i < 160; i++) {
				ctx.fillRect (Math.random () * width, Math.random () * height, 1.5, 1.5);
			}
		};

		const render = (t) => {
			const cam = distanceAt (t);
			const run = speedAt (t) / 9;
			const phase = cam / stride;
			const pulse = heartbeat (t);

			const landAge = Math.max (0, t - time.land);
			const biteAge = Math.max (0, t - time.bite);
			const shake = (t >= time.land ? Math.exp (-landAge * 6) : 0) + (t >= time.bite ? Math.exp (-biteAge * 7) * 1.4 : 0);
			const bob = height * 0.02 * run * Math.cos (phase * Math.PI * 2);
			const heave = height * 0.006 * Math.sin (t * 7) * (1 - run);
			const roll = 0.018 * run * Math.sin (phase * Math.PI) + 0.01 * Math.sin (t * 53) * shake;
			const sway = width * 0.006 * run * Math.sin (phase * Math.PI);
			const zoom = 1.05 + 0.05 * smooth ((t - time.charge) / (time.bite - time.charge));

			ctx.setTransform (1, 0, 0, 1, 0, 0);
			ctx.fillStyle = '#000';
			ctx.fillRect (0, 0, width, height);

			if (t < time.floodEnd + 0.1) {
				ctx.save ();
				ctx.translate (width / 2, height / 2);
				ctx.rotate (roll);
				ctx.scale (zoom, zoom);
				ctx.translate (-width / 2 + sway + Math.sin (t * 83) * width * 0.012 * shake, -height / 2 + bob + heave + Math.cos (t * 71) * height * 0.02 * shake);
				drawSky ();
				drawRoad (cam);
				drawBuildings (cam, t);
				drawLamps (cam, t);
				drawDust (t, cam);
				drawVampire (t, cam);
				drawRain (t);
				ctx.restore ();
				drawArms (t, run, phase);

				const tint = 0.22 * smooth ((t - time.land) / (time.bite - time.land));
				if (tint > 0) {
					ctx.fillStyle = `rgba(120, 10, 12, ${tint})`;
					ctx.fillRect (0, 0, width, height);
				}
			}

			const dark = 0.55 + 0.25 * smooth ((t - 1) / 3);
			const vignette = ctx.createRadialGradient (centerX, height * 0.5, height * 0.25, centerX, height * 0.5, Math.max (width, height) * 0.7);
			vignette.addColorStop (0, 'rgba(0, 0, 0, 0)');
			vignette.addColorStop (1, `rgba(${Math.round (60 * pulse)}, 0, 0, ${dark + pulse * 0.2})`);
			ctx.fillStyle = vignette;
			ctx.fillRect (0, 0, width, height);

			drawBite (t);
			drawFinish (t);

			if (t >= time.bite) {
				const flash = Math.exp (-(t - time.bite) * 9);
				if (flash > 0.01) {
					ctx.fillStyle = `rgba(255, 230, 220, ${flash * 0.95})`;
					ctx.fillRect (0, 0, width, height);
				}
			}

			drawGrain ();

			const fade = 1 - smooth (t / 0.8);
			if (fade > 0) {
				ctx.fillStyle = `rgba(0, 0, 0, ${fade})`;
				ctx.fillRect (0, 0, width, height);
			}
		};

		resize ();
		window.addEventListener ('resize', resize);
		return { render, destroy: () => window.removeEventListener ('resize', resize) };
	};

	const noiseBuffer = (audio) => {
		const buffer = audio.createBuffer (1, audio.sampleRate, audio.sampleRate);
		const data = buffer.getChannelData (0);
		for (let i = 0; i < data.length; i++) {
			data[i] = Math.random () * 2 - 1;
		}
		return buffer;
	};

	const scheduleSound = (audio, out, start) => {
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

		const swell = (at, length, peak, from, to) => {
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
			amp.gain.linearRampToValueAtTime (peak, at + length * 0.6);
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

		for (const t of footsteps) {
			burst (start + t, 0.09, 'lowpass', 420, 0.35);
			thump (start + t, 95, 45, 0.12, 0.45);
		}
		for (const t of beats) {
			thump (start + t, 62, 40, 0.16, 0.5);
			thump (start + t + 0.18, 55, 38, 0.14, 0.3);
		}
		for (let t = 0.8; t < time.stop + 0.3; t += 1.15) {
			swell (start + t, 0.55, 0.06, 900, 1400);
		}
		swell (start + time.fall, time.land - time.fall, 0.25, 2200, 400);
		burst (start + time.land, 0.4, 'lowpass', 900, 0.5);
		thump (start + time.land, 120, 30, 0.7, 0.8);
		swell (start + time.charge - 0.05, time.bite - time.charge + 0.05, 0.45, 300, 2600);
		burst (start + time.bite, 0.25, 'highpass', 3000, 0.45);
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

	const markup = `
		<canvas class="intro__canvas"></canvas>
		<div class="intro__text">
			<strong>Are you ready?</strong>
			<span>Tap to begin</span>
		</div>
	`;

	let playing = false;
	let bypass = false;

	const findStartButton = (target) => {
		const button = target.closest ? target.closest ('main-menu button') : null;
		if (!button) {
			return null;
		}
		const label = button.textContent.trim ().toLowerCase ();
		return button.dataset.action === 'start' || label === 'start' ? button : null;
	};

	const playIntro = (startButton) => {
		playing = true;

		const intro = document.createElement ('div');
		intro.className = 'intro';
		intro.innerHTML = markup;
		document.body.appendChild (intro);

		const renderer = createRenderer (intro.querySelector ('canvas'));
		let began = performance.now ();
		let frame = 0;
		let ready = false;

		const tick = (now) => {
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
			began -= 7000;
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

		const begin = () => {
			silence ();
			intro.classList.add ('intro--out');
			setTimeout (() => {
				cancelAnimationFrame (frame);
				renderer.destroy ();
				intro.remove ();
				playing = false;
				bypass = true;
				startButton.click ();
				bypass = false;
			}, 700);
		};

		intro.addEventListener ('click', () => {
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
		if (bypass || playing) {
			return;
		}
		const button = findStartButton (event.target);
		if (!button) {
			return;
		}
		event.preventDefault ();
		event.stopImmediatePropagation ();
		playIntro (button);
	}, true);

})();


$_ready (() => {
	// 2. Inside the $_ready function:

	monogatari.init ('#monogatari').then (() => {
		// 3. Inside the init function:

	});
});
