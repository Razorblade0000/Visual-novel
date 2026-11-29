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

const introMarkup = `
	<svg class="intro__scene" viewBox="0 0 1600 900" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
	<defs>
		<linearGradient id="intro-sky" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#07050c"/>
			<stop offset="1" stop-color="#3a2438"/>
		</linearGradient>
		<linearGradient id="intro-street" x1="0" y1="0" x2="0" y2="1">
			<stop offset="0" stop-color="#2a2030"/>
			<stop offset="1" stop-color="#0d0a12"/>
		</linearGradient>
		<radialGradient id="intro-lamp" cx="0.5" cy="0" r="0.9">
			<stop offset="0" stop-color="#f4cf86" stop-opacity="0.6"/>
			<stop offset="1" stop-color="#f4cf86" stop-opacity="0"/>
		</radialGradient>
		<filter id="intro-glow" x="-100%" y="-100%" width="300%" height="300%">
			<feGaussianBlur stdDeviation="5"/>
		</filter>
	</defs>
	<rect width="1600" height="900" fill="url(#intro-sky)"/>
	<g transform="translate(0 -30)">
	<circle cx="1260" cy="240" r="130" fill="#e6dfcf" opacity="0.12" filter="url(#intro-glow)"/>
	<circle cx="1260" cy="240" r="84" fill="#e6dfcf"/>
	<path d="M0 560 H140 V480 H260 V540 H420 V450 H560 V560 H760 V500 H900 V560 H1100 V470 H1240 V560 H1600 V800 H0 Z" fill="#120d19"/>
	<path d="M1020 350 H1400 V800 H1020 Z" fill="#0a0810"/>
	<g fill="#f0c36d" opacity="0.85">
		<rect x="610" y="600" width="16" height="24"/>
		<rect x="680" y="640" width="16" height="24"/>
		<rect x="1060" y="420" width="18" height="28"/>
		<rect x="1140" y="500" width="18" height="28"/>
		<rect x="1260" y="420" width="18" height="28"/>
		<rect x="1300" y="620" width="18" height="28"/>
	</g>
	<path d="M0 420 H430 V440 H470 V396 H500 V440 H520 V800 H0 Z" fill="#050408"/>
	<rect y="780" width="1600" height="200" fill="url(#intro-street)"/>
	<path class="lamp-light" d="M870 520 L930 520 L1060 790 L740 790 Z" fill="url(#intro-lamp)"/>
	<rect x="896" y="520" width="8" height="270" fill="#050408"/>
	<rect x="880" y="512" width="40" height="12" fill="#050408"/>
	<g transform="translate(330 420)">
		<g class="vamp">
			<path class="cape" d="M-6 -72 C-70 -82 -130 -42 -162 8 C-122 -8 -100 12 -78 36 C-60 8 -34 -8 -4 -24 Z" fill="#050408" stroke="#7a6a8a" stroke-opacity="0.5" stroke-width="2"/>
			<path d="M-18 0 L-6 -34 L18 -42 L36 -10 L30 0 Z" fill="#050408" stroke="#7a6a8a" stroke-opacity="0.5" stroke-width="2"/>
			<path d="M-10 -34 L-2 -86 L30 -98 L44 -60 L26 -30 Z" fill="#050408" stroke="#7a6a8a" stroke-opacity="0.5" stroke-width="2"/>
			<path d="M30 -80 L96 -62 L90 -52 L28 -64 Z" fill="#050408" stroke="#7a6a8a" stroke-opacity="0.5" stroke-width="2"/>
			<circle cx="34" cy="-114" r="17" fill="#050408" stroke="#7a6a8a" stroke-opacity="0.5" stroke-width="2"/>
			<g class="eyes">
				<circle cx="41" cy="-117" r="8" fill="#ff2a2a" opacity="0.8" filter="url(#intro-glow)"/>
				<circle cx="49" cy="-116" r="8" fill="#ff2a2a" opacity="0.8" filter="url(#intro-glow)"/>
				<circle cx="41" cy="-117" r="2.6" fill="#ff5a4a"/>
				<circle cx="49" cy="-116" r="2.6" fill="#ff5a4a"/>
			</g>
		</g>
	</g>
	<g transform="translate(0 780)">
		<g class="victim">
			<g class="bob">
				<path d="M-16 -140 Q0 -152 16 -140 L22 -50 L-22 -50 Z" fill="#050407" stroke="#7a6a8a" stroke-opacity="0.5" stroke-width="2"/>
				<circle cx="0" cy="-160" r="15" fill="#050407" stroke="#7a6a8a" stroke-opacity="0.5" stroke-width="2"/>
				<rect class="leg" x="-12" y="-52" width="9" height="52" fill="#050407"/>
				<rect class="leg" x="3" y="-52" width="9" height="52" fill="#050407"/>
			</g>
		</g>
	</g>
</g>
</svg>

	<div class="intro__flash"></div>
	<div class="intro__red"></div>
	<div class="intro__text">
		<strong>Are you ready?</strong>
		<span>Tap to begin</span>
	</div>
`;

let introPlaying = false;
let introBypass = false;

const findStartButton = (target) => {
	const button = target.closest ? target.closest ('main-menu button') : null;
	if (!button) {
		return null;
	}
	const label = button.textContent.trim ().toLowerCase ();
	return button.dataset.action === 'start' || label === 'start' ? button : null;
};

const playIntro = (startButton) => {
	introPlaying = true;

	const intro = document.createElement ('div');
	intro.className = 'intro';
	intro.innerHTML = introMarkup;
	document.body.appendChild (intro);

	let ready = false;
	const readyTimer = setTimeout (() => {
		ready = true;
	}, 6200);

	const begin = () => {
		intro.classList.add ('intro--out');
		setTimeout (() => {
			intro.remove ();
			introPlaying = false;
			introBypass = true;
			startButton.click ();
			introBypass = false;
		}, 700);
	};

	intro.addEventListener ('click', () => {
		if (ready) {
			ready = false;
			begin ();
			return;
		}
		clearTimeout (readyTimer);
		intro.classList.add ('intro--skip');
		ready = true;
	});
};

window.addEventListener ('click', (event) => {
	if (introBypass || introPlaying) {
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


$_ready (() => {
	// 2. Inside the $_ready function:

	monogatari.init ('#monogatari').then (() => {
		// 3. Inside the init function:

	});
});
