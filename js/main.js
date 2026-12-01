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
		let spriteScale = 300;
		const spriteOrigin = { x: 400, y: 650 };
		const sprite = document.createElement ('canvas');
		const sc = sprite.getContext ('2d');
		const mirror = document.createElement ('canvas');
		const mc = mirror.getContext ('2d');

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

		const blob = (image, x, y, rx, ry, alpha) => {
			ctx.globalAlpha = alpha;
			ctx.drawImage (image, x - rx, y - ry, rx * 2, ry * 2);
		};

		const sizeSprite = () => {
			const factor = [0.4, 0.55, 1][quality];
			spriteScale = 300 * factor;
			spriteOrigin.x = 400 * factor;
			spriteOrigin.y = 650 * factor;
			sprite.width = Math.round (800 * factor);
			sprite.height = Math.round (700 * factor);
			mirror.width = sprite.width;
			mirror.height = Math.round (400 * factor);
			lastPaint = -1;
		};
		const portrait = new Image ();
		let portraitReady = false;
		portrait.onload = () => {
			portraitReady = true;
		};
		portrait.src = 'assets/images/devin.webp';
		let quality = 1;
		let lastPaint = -1;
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

				if (quality > 0) {
					const streak = ctx.createLinearGradient (0, pool.y, 0, pool.y + height * 0.3);
					streak.addColorStop (0, `rgba(255, 190, 110, ${0.2 * fade})`);
					streak.addColorStop (1, 'rgba(255, 190, 110, 0)');
					ctx.fillStyle = streak;
					ctx.fillRect (pool.x - 0.35 * pool.scale, pool.y, 0.7 * pool.scale, height * 0.3);
				}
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

				for (let index = 0; index < building.windows.length; index += quality === 0 ? 2 : 1) {
					const window = building.windows[index];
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
				if (z < 0.5 || z > (quality === 0 ? 90 : 150)) {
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

				const radius = Math.min (height * 0.5, Math.max (8, 3.4 * head.scale));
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

		const drawFigure = (c, t, pose) => {
			const { sway, reach, hem, rim, lit } = pose;
			const dark = '#050309';
			const pale = '#8f8291';
			c.lineJoin = 'round';
			c.lineCap = 'round';
			c.lineWidth = 0.022;
			c.strokeStyle = rim;

			const wide = 0.3 + 0.26 * sway;
			c.beginPath ();
			c.moveTo (-0.27, 1.6);
			c.bezierCurveTo (-0.5, 1.45, -wide * 1.15, 0.9, -wide, hem + 0.1);
			const teeth = 6;
			for (let i = 0; i < teeth; i++) {
				const x0 = -wide + (2 * wide * i) / teeth;
				const x1 = -wide + (2 * wide * (i + 1)) / teeth;
				const drop = 0.1 + 0.07 * Math.sin (t * 5 + i * 1.7);
				c.lineTo ((x0 + x1) / 2, hem - drop);
				c.lineTo (x1, hem + 0.1);
			}
			c.bezierCurveTo (wide * 1.15, 0.9, 0.5, 1.45, 0.27, 1.6);
			c.closePath ();
			const cloth = c.createLinearGradient (0, 1.6, 0, hem);
			cloth.addColorStop (0, '#07040a');
			cloth.addColorStop (1, '#17070b');
			c.fillStyle = cloth;
			c.fill ();
			c.stroke ();

			c.fillStyle = dark;
			for (const side of [-1, 1]) {
				c.beginPath ();
				c.moveTo (side * 0.04, 0.95);
				c.lineTo (side * 0.17, 0.95);
				c.lineTo (side * 0.14, 0.12);
				c.lineTo (side * 0.23, 0);
				c.lineTo (side * 0.04, 0);
				c.lineTo (side * 0.06, 0.12);
				c.closePath ();
				c.fill ();
				c.stroke ();
			}

			const coat = c.createLinearGradient (0, 1.55, 0, 0.35);
			coat.addColorStop (0, '#0d0a12');
			coat.addColorStop (1, '#040207');
			c.fillStyle = coat;
			c.beginPath ();
			c.moveTo (-0.25, 1.56);
			c.bezierCurveTo (-0.28, 1.4, -0.2, 1.2, -0.18, 1.02);
			c.bezierCurveTo (-0.24, 0.8, -0.34, 0.55, -0.4 - 0.05 * sway, 0.36);
			c.lineTo (-0.02, 0.41);
			c.lineTo (0.02, 0.41);
			c.lineTo (0.4 + 0.05 * sway, 0.36);
			c.bezierCurveTo (0.34, 0.55, 0.24, 0.8, 0.18, 1.02);
			c.bezierCurveTo (0.2, 1.2, 0.28, 1.4, 0.25, 1.56);
			c.closePath ();
			c.fill ();
			c.stroke ();

			c.save ();
			c.globalAlpha = 0.5;
			c.beginPath ();
			c.moveTo (0, 1.3);
			c.lineTo (0, 0.42);
			c.stroke ();
			c.restore ();

			c.fillStyle = dark;
			for (const side of [-1, 1]) {
				c.beginPath ();
				c.moveTo (side * 0.24, 1.55);
				c.lineTo (side * 0.33, 1.82);
				c.lineTo (side * 0.12, 1.64);
				c.lineTo (side * 0.06, 1.57);
				c.closePath ();
				c.fill ();
				c.stroke ();
			}

			for (const side of [-1, 1]) {
				const shoulder = [side * 0.24, 1.52];
				const elbow = [mix (side * 0.33, side * 0.52, reach), mix (1.12, 1.45, reach)];
				const wrist = [mix (side * 0.3, side * 0.64, reach), mix (0.72, 1.86, reach)];
				for (const [width, color] of [[0.15, rim], [0.12, dark]]) {
					c.strokeStyle = color;
					c.lineWidth = width;
					c.beginPath ();
					c.moveTo (shoulder[0], shoulder[1]);
					c.lineTo (elbow[0], elbow[1]);
					c.stroke ();
				}
				for (const [width, color] of [[0.12, rim], [0.09, dark]]) {
					c.strokeStyle = color;
					c.lineWidth = width;
					c.beginPath ();
					c.moveTo (elbow[0], elbow[1]);
					c.lineTo (wrist[0], wrist[1]);
					c.stroke ();
				}

				const angle = Math.atan2 (wrist[1] - elbow[1], wrist[0] - elbow[0]);
				c.save ();
				c.globalAlpha = lit;
				c.fillStyle = pale;
				c.beginPath ();
				c.ellipse (wrist[0], wrist[1], 0.035, 0.05, angle + Math.PI / 2, 0, Math.PI * 2);
				c.fill ();
				c.strokeStyle = '#b3a6b5';
				c.lineWidth = 0.014;
				for (let finger = 0; finger < 4; finger++) {
					const spread = angle + (finger - 1.5) * 0.28;
					c.beginPath ();
					c.moveTo (wrist[0] + Math.cos (angle) * 0.03, wrist[1] + Math.sin (angle) * 0.03);
					c.lineTo (wrist[0] + Math.cos (spread) * 0.17, wrist[1] + Math.sin (spread) * 0.17);
					c.stroke ();
				}
				c.restore ();
			}

			c.strokeStyle = rim;
			c.lineWidth = 0.02;
			c.fillStyle = '#3c3340';
			c.fillRect (-0.045, 1.58, 0.09, 0.1);

			c.save ();
			c.globalAlpha = lit;
			const face = c.createRadialGradient (0.01, 1.77, 0.01, 0, 1.75, 0.15);
			face.addColorStop (0, '#aa9eac');
			face.addColorStop (0.6, '#6d6070');
			face.addColorStop (1, '#1c1422');
			c.fillStyle = face;
			c.beginPath ();
			c.ellipse (0, 1.75, 0.085, 0.125, 0, 0, Math.PI * 2);
			c.fill ();
			c.stroke ();
			c.fillStyle = 'rgba(10, 5, 12, 0.55)';
			for (const side of [-1, 1]) {
				c.beginPath ();
				c.ellipse (side * 0.048, 1.71, 0.02, 0.045, 0, 0, Math.PI * 2);
				c.fill ();
			}
			c.restore ();

			c.fillStyle = '#040207';
			c.beginPath ();
			c.moveTo (-0.1, 1.76);
			c.bezierCurveTo (-0.12, 1.95, 0.12, 1.95, 0.1, 1.76);
			c.lineTo (0.09, 1.82);
			c.lineTo (0, 1.85);
			c.lineTo (-0.09, 1.82);
			c.closePath ();
			c.fill ();
			for (const side of [-1, 1]) {
				c.beginPath ();
				c.moveTo (side * 0.095, 1.78);
				c.quadraticCurveTo (side * 0.13, 1.7, side * 0.12, 1.58);
				c.lineTo (side * 0.09, 1.7);
				c.closePath ();
				c.fill ();
			}

			c.fillStyle = '#040207';
			c.beginPath ();
			c.moveTo (-0.1, 1.88);
			c.bezierCurveTo (-0.21, 1.8, -0.2, 1.45, -0.13, 1.2);
			c.lineTo (-0.1, 1.3);
			c.lineTo (-0.08, 1.17);
			c.lineTo (-0.05, 1.3);
			c.lineTo (-0.03, 1.2);
			c.bezierCurveTo (0, 1.45, 0.012, 1.6, 0.012, 1.7);
			c.bezierCurveTo (0.01, 1.8, -0.02, 1.86, -0.03, 1.9);
			c.closePath ();
			c.fill ();
			c.beginPath ();
			c.moveTo (0.1, 1.88);
			c.bezierCurveTo (0.2, 1.8, 0.19, 1.45, 0.13, 1.2);
			c.lineTo (0.1, 1.3);
			c.lineTo (0.08, 1.17);
			c.lineTo (0.06, 1.32);
			c.bezierCurveTo (0.066, 1.5, 0.068, 1.6, 0.066, 1.7);
			c.bezierCurveTo (0.06, 1.8, 0.05, 1.86, 0.04, 1.9);
			c.closePath ();
			c.fill ();

			c.fillStyle = '#0a0509';
			for (const side of [-1, 1]) {
				c.beginPath ();
				c.ellipse (side * 0.04, 1.775, 0.028, 0.013, side * -0.25, 0, Math.PI * 2);
				c.fill ();
			}

			c.strokeStyle = '#1a0508';
			c.lineWidth = 0.008;
			c.beginPath ();
			c.moveTo (-0.03, 1.69);
			c.lineTo (0.03, 1.69);
			c.stroke ();
			if (t >= time.eyes) {
				c.fillStyle = '#efe4d8';
				for (const side of [-1, 1]) {
					c.beginPath ();
					c.moveTo (side * 0.02 - 0.008, 1.69);
					c.lineTo (side * 0.02 + 0.008, 1.69);
					c.lineTo (side * 0.02, 1.665);
					c.closePath ();
					c.fill ();
				}
			}
		};

		const vampireState = (t) => {
			if (t < time.fall) {
				return null;
			}
			const cam = distanceAt (t);
			const distance = world.landZ - cam;
			const state = { cam, z: distance, lift: 0, stretch: 1, squash: 1, charge: 0, tilt: 0 };

			if (t < time.land) {
				const k = (t - time.fall) / (time.land - time.fall);
				state.lift = mix (18, 0, k * k);
				state.stretch = 1.2;
			} else if (t < time.land + 0.7) {
				state.squash = 0.72 + 0.28 * smooth ((t - time.land - 0.1) / 0.5);
			} else if (t >= time.charge - 0.2 && t < time.charge) {
				state.squash = mix (1, 0.82, smooth ((t - (time.charge - 0.2)) / 0.2));
			}

			if (t >= time.charge) {
				const k = clamp ((t - time.charge) / (time.bite - time.charge));
				state.z = mix (distance, 1.1, k ** 2.2);
				state.lift = Math.sin (k * Math.PI) * 0.9;
				state.charge = smooth (k);
				state.squash = mix (0.82, 1, smooth ((t - time.charge) / 0.12));
				state.stretch = 1 + 0.15 * state.charge;
				state.tilt = 0.08 * state.charge * Math.sin (k * 9);
			}
			return state;
		};

		const paintSprite = (t, state) => {
			const absolute = state.cam + state.z;
			const charge = state.charge;
			const pose = {
				sway: 1 + 0.08 * Math.sin (t * 6) + 1.1 * charge,
				reach: t < time.land ? 0.7 : smooth ((t - time.charge) / 0.35),
				hem: t < time.land ? 1.2 : mix (0.9, 0.05, smooth ((t - time.land) / 0.5)),
				rim: 'rgba(150, 120, 170, 0.55)',
				lit: 0.75
			};

			sc.setTransform (1, 0, 0, 1, 0, 0);
			sc.globalCompositeOperation = 'source-over';
			sc.clearRect (0, 0, sprite.width, sprite.height);
			sc.setTransform (spriteScale, 0, 0, -spriteScale, spriteOrigin.x, spriteOrigin.y);
			drawFigure (sc, t, pose);
			sc.setTransform (1, 0, 0, 1, 0, 0);

			sc.globalCompositeOperation = 'source-atop';
			let lamp = null;
			for (const candidate of world.lamps) {
				if (!lamp || Math.abs (candidate.z - absolute) < Math.abs (lamp.z - absolute)) {
					lamp = candidate;
				}
			}
			const strength = clamp (1 - Math.abs (lamp.z - absolute) / 22);
			const warm = sc.createLinearGradient (spriteOrigin.x + lamp.side * spriteScale * 1.2, 0, spriteOrigin.x - lamp.side * spriteScale * 0.13, 0);
			warm.addColorStop (0, `rgba(255, 180, 100, ${0.4 * strength})`);
			warm.addColorStop (0.5, `rgba(255, 180, 100, ${0.08 * strength})`);
			warm.addColorStop (1, 'rgba(255, 180, 100, 0)');
			sc.fillStyle = warm;
			sc.fillRect (0, 0, sprite.width, sprite.height);

			const moon = sc.createLinearGradient (0, spriteScale * 0.07, 0, spriteScale * 0.93);
			moon.addColorStop (0, 'rgba(190, 180, 235, 0.3)');
			moon.addColorStop (1, 'rgba(190, 180, 235, 0)');
			sc.fillStyle = moon;
			sc.fillRect (0, 0, sprite.width, sprite.height);

			sc.fillStyle = `rgba(${fogColor.join (', ')}, ${fogAt (state.z) * 0.5})`;
			sc.fillRect (0, 0, sprite.width, sprite.height);

			if (t >= time.eyes) {
				const glow = clamp ((t - time.eyes) / 0.4);
				sc.globalCompositeOperation = 'lighter';
				for (const side of [1]) {
					const ex = spriteOrigin.x + side * 0.04 * spriteScale;
					const ey = spriteOrigin.y - 1.775 * spriteScale;
					const radius = 0.16 * spriteScale * (0.6 + glow * 0.6);
					const halo = sc.createRadialGradient (ex, ey, 0, ex, ey, radius);
					halo.addColorStop (0, `rgba(255, 60, 50, ${glow})`);
					halo.addColorStop (0.3, `rgba(255, 30, 30, ${0.5 * glow})`);
					halo.addColorStop (1, 'rgba(255, 0, 0, 0)');
					sc.fillStyle = halo;
					sc.fillRect (ex - radius, ey - radius, radius * 2, radius * 2);
				}
			}
			sc.globalCompositeOperation = 'source-over';
		};

		const placeSprite = (image, state, alpha, offsetY = 0) => {
			const body = project (0, state.lift, state.z);
			const unit = body.scale;
			ctx.save ();
			ctx.globalAlpha = alpha;
			ctx.translate (body.x, body.y + offsetY);
			ctx.rotate (state.tilt);
			ctx.scale (unit * 0.9 / spriteScale, unit * state.squash * state.stretch * 1.07 / spriteScale);
			ctx.drawImage (image, -spriteOrigin.x, -spriteOrigin.y);
			ctx.restore ();
		};

		const drawMist = (t, cam, front) => {
			const age = t - time.land;
			if (age < 0) {
				return;
			}
			const fade = clamp (age / 0.6) * (1 - smooth ((t - time.bite + 0.2) / 0.3));
			if (fade <= 0) {
				return;
			}
			const image = soft (150, 135, 170);
			for (let i = 0; i < (quality === 0 ? 3 : 7); i++) {
				const x = (i - 3) * 0.28 + Math.sin (t * 0.8 + i * 1.9) * 0.25;
				const z = world.landZ - cam + (front ? -0.35 : 0.3) + Math.cos (i * 2.3) * 0.3;
				if (z < 0.8) {
					continue;
				}
				const p = project (x, 0.18 + 0.05 * Math.sin (t + i), z);
				const rx = 0.6 * p.scale;
				blob (image, p.x, p.y, rx, rx * 0.36, (front ? 0.07 : 0.1) * fade);
			}
			ctx.globalAlpha = 1;
		};

		const drawVampire = (t, cam) => {
			const state = vampireState (t);
			if (!state || state.z < 1.3) {
				return;
			}
			if (quality === 2 || t - lastPaint >= 0.08 || t < lastPaint) {
				paintSprite (t, state);
				lastPaint = t;
			}

			const ground = project (0, 0, state.z);
			const unit = ground.scale;
			const near = project (0, 0, Math.max (state.z - 0.5, 0.4));
			const far = project (0, 0, state.z + 0.5);
			const shadow = 0.6 * clamp (1 - state.lift / 5);
			if (shadow > 0) {
				blob (soft (0, 0, 0), ground.x, ground.y, 0.75 * unit, Math.max (2, Math.abs (near.y - far.y) * 0.6), shadow);
				ctx.globalAlpha = 1;
			}

			if (quality === 2 && state.lift < 0.4 && t >= time.land) {
				mc.setTransform (1, 0, 0, 1, 0, 0);
				mc.globalCompositeOperation = 'source-over';
				mc.clearRect (0, 0, mirror.width, mirror.height);
				mc.setTransform (1, 0, 0, -1, 0, spriteOrigin.y);
				mc.drawImage (sprite, 0, 0);
				mc.setTransform (1, 0, 0, 1, 0, 0);
				mc.globalCompositeOperation = 'destination-in';
				const fade = mc.createLinearGradient (0, 0, 0, mirror.height);
				fade.addColorStop (0, 'rgba(0, 0, 0, 0.32)');
				fade.addColorStop (1, 'rgba(0, 0, 0, 0)');
				mc.fillStyle = fade;
				mc.fillRect (0, 0, mirror.width, mirror.height);
				mc.globalCompositeOperation = 'source-over';

				ctx.save ();
				ctx.translate (ground.x, ground.y);
				ctx.scale (unit * 0.9 / spriteScale, unit * state.squash * state.stretch * 1.07 / spriteScale);
				ctx.drawImage (mirror, -spriteOrigin.x, 0);
				ctx.restore ();
			}

			if (quality === 2 && state.charge > 0) {
				for (let i = 3; i >= 1; i--) {
					const earlier = vampireState (t - i * 0.03);
					if (earlier && earlier.z > state.z) {
						placeSprite (sprite, earlier, 0.16 / i);
					}
				}
			}

			placeSprite (sprite, state, 1);
		};

		const drawDust = (t, cam) => {
			const age = t - time.land;
			if (age < 0 || age > 1.6) {
				return;
			}
			const image = soft (120, 105, 130);
			const count = quality === 0 ? 10 : quality === 1 ? 16 : 28;
			for (let i = 0; i < count; i++) {
				const puff = world.puffs[i];
				const reach = puff.speed * (1 - Math.exp (-age * 2.2)) / 2.2;
				const x = Math.cos (puff.angle) * reach;
				const z = world.landZ - cam + Math.sin (puff.angle) * reach;
				if (z < 0.8) {
					continue;
				}
				const p = project (x, 0.25 + puff.rise * age * 0.4, z);
				const radius = (puff.size + age * 1.4) * p.scale * 0.5;
				blob (image, p.x, p.y, radius, radius, 0.3 * Math.exp (-age * 1.8));
			}
			ctx.globalAlpha = 1;
		};

		const drawRain = (t) => {
			ctx.strokeStyle = 'rgba(190, 200, 230, 0.16)';
			ctx.lineWidth = Math.max (1, height / 360);
			ctx.beginPath ();
			const count = quality === 0 ? 40 : quality === 1 ? 80 : 120;
			for (let i = 0; i < count; i++) {
				const drop = world.drops[i];
				const x = (((drop.x - t * 0.08 * drop.speed) % 1) + 1) % 1 * width;
				const y = ((drop.y + t * drop.speed * 1.3) % 1) * height;
				ctx.moveTo (x, y);
				ctx.lineTo (x - width * 0.01, y + drop.length * height);
			}
			ctx.stroke ();
		};

		const drawPuddle = (t) => {
			const show = smooth ((t - 1) / 0.4) * (1 - smooth ((t - time.land) / 0.3));
			if (show <= 0 || !portraitReady) {
				return;
			}
			const cx = centerX;
			const cy = height * 0.9;
			const rx = width * 0.21;
			const ry = height * 0.19;

			let ripple = 0;
			for (const step of footsteps) {
				if (step > 0.9 && step < t) {
					ripple = Math.max (ripple, Math.exp (-(t - step) * 5));
				}
			}
			if (t >= time.land) {
				ripple += 4 * Math.exp (-(t - time.land) * 5);
			}

			ctx.save ();
			ctx.beginPath ();
			ctx.ellipse (cx, cy, rx, ry, 0, 0, Math.PI * 2);
			ctx.clip ();

			const water = ctx.createRadialGradient (cx, cy, 0, cx, cy, rx);
			water.addColorStop (0, 'rgb(38, 30, 56)');
			water.addColorStop (1, 'rgb(12, 9, 18)');
			ctx.globalAlpha = show;
			ctx.fillStyle = water;
			ctx.fillRect (cx - rx, cy - ry, rx * 2, ry * 2);

			const h = ry * 3;
			const w = h * portrait.width / portrait.height;
			const left = cx - w * 0.5;
			const top = cy - h * 0.36;
			const slice = quality === 0 ? portrait.height : 6;
			ctx.globalAlpha = show * 0.78;
			for (let sy = 0; sy < portrait.height; sy += slice) {
				const dx = quality === 0 ? 0 : Math.sin (sy * 0.09 + t * 7) * w * 0.012 * (1 + ripple * 3);
				ctx.drawImage (portrait, 0, sy, portrait.width, slice, left + dx, top + sy * h / portrait.height, w, slice * h / portrait.height + 0.5);
			}

			ctx.globalAlpha = show;
			ctx.fillStyle = 'rgba(24, 20, 52, 0.45)';
			ctx.fillRect (cx - rx, cy - ry, rx * 2, ry * 2);

			const edge = ctx.createRadialGradient (cx, cy, rx * 0.45, cx, cy, rx);
			edge.addColorStop (0, 'rgba(10, 8, 16, 0)');
			edge.addColorStop (1, 'rgba(10, 8, 16, 0.95)');
			ctx.fillStyle = edge;
			ctx.fillRect (cx - rx, cy - ry, rx * 2, ry * 2);

			ctx.globalCompositeOperation = 'lighter';
			const pulse = 0.45 + heartbeat (t);
			for (const [fx, fy] of [[0.57, 0.24], [0.7, 0.255]]) {
				const ex = left + fx * w;
				const ey = top + fy * h;
				const radius = w * 0.1;
				const glint = ctx.createRadialGradient (ex, ey, 0, ex, ey, radius);
				glint.addColorStop (0, `rgba(255, 60, 50, ${0.55 * pulse})`);
				glint.addColorStop (1, 'rgba(255, 0, 0, 0)');
				ctx.fillStyle = glint;
				ctx.fillRect (ex - radius, ey - radius, radius * 2, radius * 2);
			}
			ctx.globalCompositeOperation = 'source-over';

			ctx.strokeStyle = 'rgba(190, 180, 220, 0.25)';
			ctx.lineWidth = Math.max (1, height / 300);
			for (const step of footsteps) {
				const age = t - step;
				if (step > 0.9 && age > 0 && age < 0.7) {
					const spread = age * 1.3;
					ctx.globalAlpha = show * (1 - age / 0.7);
					ctx.beginPath ();
					ctx.ellipse (cx + Math.sin (step * 9) * rx * 0.3, cy + ry * 0.1, rx * 0.5 * spread, ry * 0.5 * spread, 0, 0, Math.PI * 2);
					ctx.stroke ();
				}
			}
			ctx.restore ();

			ctx.save ();
			ctx.globalAlpha = show * 0.35;
			ctx.strokeStyle = 'rgba(255, 190, 110, 0.5)';
			ctx.lineWidth = Math.max (1, height / 260);
			ctx.beginPath ();
			ctx.ellipse (cx, cy, rx, ry, 0, Math.PI * 1.05, Math.PI * 1.95);
			ctx.stroke ();
			ctx.restore ();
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

			ctx.strokeStyle = `rgba(0, 0, 0, ${0.9 * k})`;
			ctx.lineWidth = height * 0.012;
			for (let i = 0; i < 16; i++) {
				const x = width * (0.15 + 0.7 * i / 15);
				ctx.beginPath ();
				ctx.moveTo (x, -10);
				ctx.quadraticCurveTo (x + Math.sin (i * 2.1) * 40, height * 0.2, x + Math.sin (i * 1.3) * 60, height * (0.3 + 0.12 * Math.sin (i * 3.7) ** 2));
				ctx.stroke ();
			}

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
			const pitch = height * 0.08 * (smooth ((t - 1) / 0.35) - smooth ((t - 1.95) / 0.35));
			const zoom = 1.05 + 0.05 * smooth ((t - time.charge) / (time.bite - time.charge));

			ctx.setTransform (1, 0, 0, 1, 0, 0);
			ctx.fillStyle = '#000';
			ctx.fillRect (0, 0, width, height);

			if (t < time.floodEnd + 0.1) {
				ctx.save ();
				ctx.translate (width / 2, height / 2);
				ctx.rotate (roll);
				ctx.scale (zoom, zoom);
				ctx.translate (-width / 2 + sway + Math.sin (t * 83) * width * 0.012 * shake, -height / 2 + bob + heave - pitch + Math.cos (t * 71) * height * 0.02 * shake);
				drawSky ();
				drawRoad (cam);
				drawPuddle (t);
				drawBuildings (cam, t);
				drawLamps (cam, t);
				drawDust (t, cam);
				drawMist (t, cam, false);
				drawVampire (t, cam);
				drawMist (t, cam, true);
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

			if (quality === 2) {
				drawGrain ();
			}

			const fade = 1 - smooth (t / 0.8);
			if (fade > 0) {
				ctx.fillStyle = `rgba(0, 0, 0, ${fade})`;
				ctx.fillRect (0, 0, width, height);
			}
		};

		sizeSprite ();
		resize ();
		window.addEventListener ('resize', resize);
		return {
			render,
			destroy: () => window.removeEventListener ('resize', resize),
			setQuality: (level) => {
				quality = Math.max (0, Math.min (2, level));
				sizeSprite ();
				resize ();
			},
			getQuality: () => quality
		};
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
		let frame = 0;
		let ready = false;

		const frameCost = () => {
			renderer.render (3.4);
			const start = performance.now ();
			for (const t of [3.4, 3.6, 4, 4.2]) {
				renderer.render (t);
			}
			return (performance.now () - start) / 4;
		};

		renderer.setQuality (1);
		const cost = frameCost ();
		if (cost > 8) {
			renderer.setQuality (0);
		} else if (cost < 3) {
			renderer.setQuality (2);
			if (frameCost () > 8) {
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
