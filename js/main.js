let canvas, textbox, gl, shader, batcher, assetManager, skeletonRenderer;
let mvp = new spine.Matrix4();

let lastFrameTime;
let initialLoadTimer;
let modelFrame;
let renderFrame;
let renderTimer;
let loadingResolution;
let spineData;

// Timing and mix values from the game lobby SpineClip.
const idleAnimation = {
	track: 4,
	minDelay: 70,
	maxDelay: 80,
	mixIn: 0.3,
	mixOut: 0.3,
	blocksInteraction: true
};

let idleAnimationEnabled = true;

function isIdleAnimationBlocking() {
	return idleAnimationEnabled && idleAnimation.blocksInteraction && spineData?.idleVariationPlaying;
}

function updateIdleAnimation(state, skeleton, delta) {
	const { track, minDelay, maxDelay, mixIn, mixOut } = idleAnimation;
	const current = state.getCurrent(track);
	const active = current?.animation.name === 'Idle_01_R' || current?.next?.animation.name === 'Idle_01_R';

	if (!idleAnimationEnabled || state.getCurrent(0)?.animation.name !== 'Idle_01') {
		if (active) state.setEmptyAnimation(track, mixOut);
		spineData.idleVariationPlaying = false;
		spineData.idleVariationWait = undefined;
		return;
	}

	if (active) return;

	const randomDelay = () => minDelay + Math.random() * (maxDelay - minDelay);
	if (spineData.idleVariationPlaying) {
		spineData.idleVariationPlaying = false;
		spineData.idleVariationWait = randomDelay();
		return;
	}

	if (spineData.idleVariationWait === undefined) {
		if (!skeleton.data.findAnimation('Idle_01_R')) return;
		spineData.idleVariationWait = 45 + Math.random() * 5;
	} else {
		spineData.idleVariationWait -= delta;
	}

	if (spineData.idleVariationWait > 0) return;

	if (!acceptingClick || isVoicelinePlaying || mouseSelect !== -1) {
		spineData.idleVariationWait = randomDelay();
		return;
	}

	// The game queues one pass on its own track, 0.01 seconds after an empty entry.
	state.setEmptyAnimation(track, 0);
	const entry = state.addAnimation(track, 'Idle_01_R', false, 0.01);
	entry.mixDuration = mixIn;
	state.addEmptyAnimation(track, mixOut, entry.animationEnd);
	spineData.idleVariationPlaying = true;
}

let customScale = 1;
let positionX = 0;
let positionY = 0;
let targetFps = 60;
let bgmfile = './assets/audio/Theme_341.ogg';
let bgmvolume = 0.2;
let bgm;
let bufferColor = [0.3, 0.3, 0.3];

let introAnimation, acceptingClick;
let dialogBox = false;
let currentVoiceline = 1;
let mouseSelect = -1;
let trackerID = -1;
let untrackerID = -1;
let EPointX, EPointY;
let TPoint, TEye;
let headpatOrigin;
let headpatTarget = new spine.Vector2();
let headpatOffset = new spine.Vector2();
let pinchBone;
let pinchOrigin;
let pinchTarget;
let pinchOffset = new spine.Vector2();
let pinchDrag = new spine.Vector2();
let pinchCorrection = new spine.Vector2();
let pinchEnd;
let flipped = false;

let transpose = 1;

let currentTracks = []; // 跟踪当前播放的音频
let interfaceLanguage = 'default';
let steamLanguage = '';
let subtitleLanguagePreference = 'auto';
window.selectedLanguage = 'English';
const subtitleLocales = {
	English: 'en',
	Chinese: 'zh-Hans',
	TraditionalChinese: 'zh-Hant',
	Japanese: 'ja',
	Korean: 'ko',
	Thai: 'th'
};
let isVoicelinePlaying = false;


const CHARACTER = 'CH0335';
let modelResolution = '2k';
const HAS_A = { eye: false, point: true };

// Subtitles follow the Talk events in each Spine animation.

const AUDIO_DETAIL = [
	{
		dialog: {
			Japanese: [
				"心配しないでください。",
				"私が消えることはありません。"
			],
			English: [
				"Don't worry.",
				"I won't disappear."
			],
			Chinese: [
				"别担心。",
				"我是不会消失的。"
			],
			TraditionalChinese: [
				"請不要擔心。",
				"我不會消失的。"
			],
			Korean: [
				"걱정하지 말아요.",
				"전 사라지지 않아요."
			],
			Thai: ["ไม่ต้องกังวลนะคะ","ฉันไม่หายไปไหนหรอกค่ะ"]
		}
	},
	{
		dialog: {
			Japanese: [
				"むしろ、その逆ですね。",
				"私は、どんな手を使ってでも生き残ってやるつもりですから。"
			],
			English: [
				"It'll be the opposite, in fact.",
				"I will struggle to survive no matter what it takes."
			],
			Chinese: [
				"恰恰相反。",
				"不管用什么手段，我都会活下去。"
			],
			TraditionalChinese: [
				"反而，正好相反。",
				"我，無論用什麼方法都打算活下去。"
			],
			Korean: [
				"오히려 그 반대죠.",
				"무슨 수를 써서라도 아득바득 살아남아 줄 생각이니까요."
			],
			Thai: ["จะตรงกันข้ามด้วยซ้ำค่ะ","ไม่ว่าจะต้องใช้วิธีไหน ฉันก็จะดิ้นรนมีชีวิตต่อให้ได้ค่ะ"]
		}
	},
	{
		dialog: {
			Japanese: [
				"先生がこの世界を見捨てないというのなら。",
				"私だって最後まで、絶対に諦めたりしません。"
			],
			English: [
				"If Sensei does not give up on this world...",
				"I too, will never give up."
			],
			Chinese: [
				"如果老师不抛弃这个世界的话。",
				"那我到最后也不会放弃的。"
			],
			TraditionalChinese: [
				"既然老師不放棄這個世界，",
				"我也直到最後都絕對不會放棄。"
			],
			Korean: [
				"선생님이 이 세계를 포기하지 않는다면.",
				"저 역시, 언제까지나 포기하지 않을 생각이고요."
			],
			Thai: ["ถ้าคุณครูไม่ยอมแพ้ ต่อโลกใบนี้","ฉันก็จะ ไม่มีวันยอมแพ้ค่ะ"]
		}
	},
	{
		dialog: {
			Japanese: [
				"だから大丈夫……絶対、大丈夫です。",
				"私はずっとここにいます。"
			],
			English: [
				"So... It's okay. Everything is okay.",
				"I'll continue to be here."
			],
			Chinese: [
				"所以放心吧……绝对，没问题的。",
				"我会一直在这里。"
			],
			TraditionalChinese: [
				"所以沒事的……絕對，沒事的。",
				"我會一直待在這裡。"
			],
			Korean: [
				"그러니까…… 괜찮아요. 전부 괜찮아요.",
				"저는, 쭉 여기에 있을 거예요."
			],
			Thai: ["เพราะงั้น... ไม่เป็นไรหรอกค่ะ ทุกอย่างจะไม่เป็นไรค่ะ","ฉันจะอยู่ที่นี่ไปตลอดค่ะ"]
		}
	},
	{
		dialog: {
			Japanese: [
				"ここだけの話ですけど……私は――",
				"先生のこと、嫌いじゃありませんから。"
			],
			English: [
				"I'm just saying this here... But I...",
				"...don't hate you that much."
			],
			Chinese: [
				"这话我只在这里说……我——",
				"并不讨厌老师呢。"
			],
			TraditionalChinese: [
				"偷偷告訴你……我呢──",
				"對於老師，並不覺得討厭。"
			],
			Korean: [
				"여기에서만 하는 말이지만…… 저는……",
				"선생님을, 그렇게 싫어하지 않으니까요."
			],
			Thai: ["ถึงฉันจะพูดแค่ที่นี่เท่านั้น... แต่ฉัน...","ก็ไม่ได้ไม่ชอบคุณครู ขนาดนั้นหรอกค่ะ"]
		}
	}
];



const HITBOX = {
	headpat: { xMin: 1400, xMax: 1900, yMin: 0, yMax: 450 },
	voiceline: { xMin: 600, xMax: 1320, yMin: 870, yMax: 1400 },
	pinch: { xMin: 1420, xMax: 1800, yMin: 500, yMax: 830 }
};

const INTRO_TIMEOUT = 19500;
const HEADPAT_CLAMP = 30;
const HEADPAT_DRAG_SCALE = 0.35;
const HEADPAT_FOLLOW_TIME = 0.055;
const HEADPAT_RETURN_TIME = 0.08;
const EYE_CLAMP_X = 200;
const EYE_CLAMP_Y = EYE_CLAMP_X * (9 / 16);
const EYE_STEP = 10;
const PINCH_PULL_SCALE = 0.25;
const PINCH_MAX_PULL = 35;
const PINCH_RETURN_TIME = 0.2;

let mousePos = { x: 0, y: 0 };
let volume = 0.2;
let mouseOptions = { voicelines: true, headpatting: true, mousetracking: true, drawHitboxes: false };

// Helper clamp function. Math does not appear to have clamp() in this version.
function clamp(num, min, max) {
	return Math.min(Math.max(num, min), max);
}

// NOTE: X and Y appears to be inversely related from cursor position to bone adjustment.
//       This behavior's reason is unknown, but it LOOKS right so leave it alone!
function trackMouse() {
	let adjX = (mousePos.x / canvas.width) - 0.5;
	let adjY = (mousePos.y / canvas.height) - 0.5;
	TEye.y = TEye.y - (Math.sign(adjX) * EYE_STEP);
	TEye.x = TEye.x - (Math.sign(adjY) * EYE_STEP);
	TEye.y = clamp(TEye.y, EPointY - (Math.abs(adjX) * EYE_CLAMP_X), EPointY + (Math.abs(adjX) * EYE_CLAMP_X));
	TEye.x = clamp(TEye.x, EPointX - (Math.abs(adjY) * EYE_CLAMP_Y), EPointX + (Math.abs(adjY) * EYE_CLAMP_Y));
}

function untrackMouse() {
	if (Math.abs(TEye.y - EPointY) <= EYE_STEP && Math.abs(TEye.x - EPointX) <= EYE_STEP) {
		if (untrackerID != -1) {
			TEye.y = EPointY;
			TEye.x = EPointX;
			clearInterval(untrackerID);
			untrackerID = -1;
			setTimeout(function () {
				acceptingClick = true;
			}, 500);
		}
	}
	if (TEye.y > EPointY) TEye.y -= EYE_STEP;
	if (TEye.y < EPointY) TEye.y += EYE_STEP;
	if (TEye.x > EPointX) TEye.x -= EYE_STEP;
	if (TEye.x < EPointX) TEye.x += EYE_STEP;
}

function applyHeadpat(delta) {
	const dx = headpatTarget.x - headpatOffset.x;
	const dy = headpatTarget.y - headpatOffset.y;
	if (Math.abs(dx) < 0.01 && Math.abs(dy) < 0.01) {
		headpatOffset.set(headpatTarget.x, headpatTarget.y);
	} else {
		const blend = 1 - Math.exp(-delta / (headpatOrigin ? HEADPAT_FOLLOW_TIME : HEADPAT_RETURN_TIME));
		headpatOffset.x += dx * blend;
		headpatOffset.y += dy * blend;
	}
	TPoint.x += headpatOffset.x;
	TPoint.y += headpatOffset.y;
}

function playVoiceline() {
	const state = spineData.state;
	const animationName = `Talk_0${currentVoiceline}`;
	const { dialog } = AUDIO_DETAIL[currentVoiceline - 1];
	const motion = state.setAnimation(1, `${animationName}_M`, false);
	const expression = state.setAnimation(2, `${animationName}_A`, false);
	state.addEmptyAnimation(1, 0.5, motion.animationEnd);
	state.addEmptyAnimation(2, 0.5, expression.animationEnd);

	const cues = motion.animation.timelines
		.flatMap(timeline => timeline.events || [])
		.filter(event => event.data.name === 'Talk');
	const clips = new Map(cues.map((event, index) => {
		const filename = CHARACTER + event.stringValue.slice(CHARACTER.length).toLowerCase();
		const track = new Audio(`./assets/audio/${filename}.ogg`);
		track.preload = 'auto';
		track.volume = volume;
		return [event, { track, dialog, index }];
	}));

	isVoicelinePlaying = true;
	motion.listener = {
		event: (_entry, event) => {
			const clip = clips.get(event);
			if (!clip) return;
			const { track, index } = clip;
			currentTracks.push(clip);
			const finish = () => {
				if (!currentTracks.includes(clip)) return;
				currentTracks = currentTracks.filter(active => active !== clip);
				if (!currentTracks.length) textbox.style.opacity = 0;
			};
			track.addEventListener('ended', finish, { once: true });
			track.play().catch(finish);

			if (dialogBox) {
				textbox.textContent = getSubtitleText(dialog, window.selectedLanguage, index);
				textbox.style.opacity = 1;
			}
		},
		complete: () => {
			isVoicelinePlaying = false;
			acceptingClick = true;
			currentVoiceline = currentVoiceline % AUDIO_DETAIL.length + 1;
		}
	};
}

// Hitbox Scaling
function t(n, side) {
	let d = { x: { length: 2560, mid: (canvas.width / 2) }, y: { length: 1600, mid: (canvas.height / 2) } }
	n = d[side].mid - n;
	n = (d[side].length / (transpose * 2)) - n;
	n = (n - (d[side].length / (transpose * 2))) / customScale;
	return (n + (d[side].length / (transpose * 2))) * transpose;
}

// -1 = [No Entry], 1 = Headpat, 2 = Voiceline, 3 = Eye Track, 4 = Pinch
function pressedMouse(x, y) {
	tx = t(x, 'x');
	ty = t(y, 'y');
	if (tx > HITBOX.headpat.xMin && tx < HITBOX.headpat.xMax && ty > HITBOX.headpat.yMin && ty < HITBOX.headpat.yMax && mouseOptions.headpatting) {
		spineData.state.setAnimation(1, 'Pat_01_M', false);
		// if (HAS_A.point) spineData.state.setAnimation(2, 'Pat_01_A', false);
		headpatOrigin = { x, y };
		mouseSelect = 1;
	}
	else if (tx > HITBOX.pinch.xMin && tx < HITBOX.pinch.xMax && ty > HITBOX.pinch.yMin && ty < HITBOX.pinch.yMax && mouseOptions.headpatting) {
		const state = spineData.state;
		const start = state.setAnimation(1, 'Pinch_01_M', false);
		start.mixDuration = 0.1;
		const hold = state.addAnimation(1, 'Pinch_02_M', true, start.animationEnd);
		hold.mixDuration = 0;
		pinchOrigin = pinchTarget = { x, y };
		pinchDrag.set(0, 0);
		mouseSelect = 4;
	}
	else if (tx > HITBOX.voiceline.xMin && tx < HITBOX.voiceline.xMax && ty > HITBOX.voiceline.yMin && ty < HITBOX.voiceline.yMax && mouseOptions.voicelines) {
		mouseSelect = 2;
	}
	else if (mouseOptions.mousetracking) {
		if (trackerID == -1) {
			trackerID = setInterval(trackMouse, 20);
		}
		spineData.state.setEmptyAnimation(1, 0);
		spineData.state.setEmptyAnimation(2, 0);
		let eyetracking = spineData.state.addAnimation(1, 'Look_01_M', false, 0);
		eyetracking.mixDuration = 0.2;
		if (HAS_A.eye) {
			let eyetracking2 = spineData.state.addAnimation(2, 'Look_01_A', false, 0);
			eyetracking2.mixDuration = 0.2;
		}
		mousePos.x = x;
		mousePos.y = y;
		mouseSelect = 3;
	}
	else if (mouseSelect == -1) {
		acceptingClick = true;
	}
}

function drawHitboxes() {
	if (!overlay || !overlay.getContext) return;
	const ctx = overlay.getContext('2d');
	if (!ctx) return;

	ctx.clearRect(0, 0, overlay.width, overlay.height);
	if (!mouseOptions.drawHitboxes) return;


	ctx.save();
	ctx.lineWidth = 2;
	ctx.strokeStyle = 'red';
	ctx.globalAlpha = 0.5;

	function worldToScreen(n, side) {
		let d = { x: { length: 2560, mid: (canvas.width / 2) }, y: { length: 1600, mid: (canvas.height / 2) } };
		n = (n / transpose) - (d[side].length / (transpose * 2));
		n = n * customScale + (d[side].length / (transpose * 2));
		n = (d[side].length / (transpose * 2)) - n;
		const offset = side === 'x' ? canvas.width * positionX : canvas.height * positionY;
		return d[side].mid - n + offset;
	}

	for (const key in HITBOX) {
		const box = HITBOX[key];
		const x1 = worldToScreen(box.xMin, 'x');
		const y1 = worldToScreen(box.yMin, 'y');
		const x2 = worldToScreen(box.xMax, 'x');
		const y2 = worldToScreen(box.yMax, 'y');
		const width = x2 - x1;
		const height = y1 - y2;
		ctx.strokeRect(x1, y2, width, height);
	}

	ctx.restore();
}

function movedMouse(x, y) {
	switch (mouseSelect) {
		case 1: {
			const scale = HEADPAT_DRAG_SCALE * transpose / customScale;
			const parent = TPoint.parent;
			headpatTarget.set(
				parent.worldX + (x - headpatOrigin.x) * scale,
				parent.worldY + (headpatOrigin.y - y) * scale
			);
			parent.worldToLocal(headpatTarget);
			const distance = headpatTarget.length();
			if (distance > HEADPAT_CLAMP) {
				headpatTarget.x *= HEADPAT_CLAMP / distance;
				headpatTarget.y *= HEADPAT_CLAMP / distance;
			}
			break;
		}
		case 2:
			mouseSelect = -1;
			acceptingClick = true;
			break;
		case 3:
			mousePos.x = x;
			mousePos.y = y;
			break;
		case 4:
			pinchTarget = { x, y };
			break;
		default:
	}
}

function releasedMouse() {
	switch (mouseSelect) {
		case 1: {
			headpatOrigin = null;
			headpatTarget.set(0, 0);
			const state = spineData.state;
			const motion = state.setAnimation(1, 'PatEnd_01_M', false);
			const expression = state.setAnimation(2, 'PatEnd_01_A', false);
			state.addEmptyAnimation(1, 0.5, motion.animationEnd);
			state.addEmptyAnimation(2, 0.5, expression.animationEnd);
			motion.listener = {
				complete: () => { acceptingClick = true; }
			};
			break;
		}
		case 2:
			playVoiceline();
			break;
		case 3:
			if (trackerID != -1) {
				clearInterval(trackerID);
				trackerID = -1;
			}
			if (untrackerID == -1) {
				untrackerID = setInterval(untrackMouse, 20);
			}
			let eyetracking = spineData.state.setAnimation(1, 'LookEnd_01_M', false);
			let eyetracking2 = spineData.state.setAnimation(2, 'LookEnd_01_A', false);
			eyetracking.mixDuration = 0;
			eyetracking2.mixDuration = 0;
			spineData.state.addEmptyAnimation(1, 0.5, 0);
			spineData.state.addEmptyAnimation(2, 0.5, 0);
			break;
		case 4: {
			pinchTarget = null;
			const state = spineData.state;
			const motion = state.setAnimation(1, 'PinchEnd_01_M', false);
			const expression = state.setAnimation(2, 'PinchEnd_01_A', false);
			motion.mixDuration = 0.1;
			expression.mixDuration = 0;
			state.addEmptyAnimation(1, 0.2, motion.animationEnd);
			state.addEmptyAnimation(2, 0.2, expression.animationEnd);
			pinchEnd = motion;
			motion.listener = {
				complete: () => {
					pinchEnd = null;
					pinchOffset.set(0, 0);
					acceptingClick = true;
				}
			};
			break;
		}
		default:
	}
	mouseSelect = -1;
}

// adjusts mouse values for flipped canvas
function setMouse(event) {
	const x = flipped ? canvas.width - event.clientX : event.clientX;
	return { x: x - canvas.width * positionX, y: event.clientY - canvas.height * positionY };
}

function applyPinch(skeleton, delta) {
	if (!pinchTarget && !pinchEnd) return;

	if (pinchTarget) {
		// Measure the animated cheek before applying the drag offset and the physics step.
		skeleton.updateWorldTransform(spine.Physics.none);
		const matrix = mvp.values;
		// Mouse coordinates already account for mirroring; this cheek pulls toward +X.
		let dx = Math.max(0, 2 * (pinchTarget.x - pinchOrigin.x) / (canvas.width * matrix[spine.M00]) * PINCH_PULL_SCALE);
		// Keep vertical movement continuous at the outward boundary.
		let dy = clamp(2 * (pinchOrigin.y - pinchTarget.y) / (canvas.height * matrix[spine.M11]) * PINCH_PULL_SCALE, -dx, dx);
		const distance = Math.hypot(dx, dy);
		const pull = distance > PINCH_MAX_PULL ? PINCH_MAX_PULL / distance : 1;
		const blend = 1 - Math.exp(-delta / 0.05);
		pinchDrag.x += (dx * pull - pinchDrag.x) * blend;
		pinchDrag.y += (dy * pull - pinchDrag.y) * blend;
		dx = pinchDrag.x;
		dy = pinchDrag.y;
		const targetX = pinchBone.worldX + dx;
		const targetY = pinchBone.worldY + dy;
		const parent = pinchBone.parent;
		pinchOffset.set(parent.worldX + dx, parent.worldY + dy);
		parent.worldToLocal(pinchOffset);

		// The cheek also drives the head through IK. Correct for that movement before drawing.
		pinchBone.x += pinchOffset.x;
		pinchBone.y += pinchOffset.y;
		skeleton.updateWorldTransform(spine.Physics.none);
		pinchCorrection.set(
			parent.worldX + targetX - pinchBone.worldX,
			parent.worldY + targetY - pinchBone.worldY
		);
		parent.worldToLocal(pinchCorrection);
		pinchBone.x += pinchCorrection.x * 0.65;
		pinchBone.y += pinchCorrection.y * 0.65;
		pinchOffset.x += pinchCorrection.x * 0.65;
		pinchOffset.y += pinchCorrection.y * 0.65;
		return;
	}

	const weight = Math.max(0, 1 - pinchEnd.trackTime / PINCH_RETURN_TIME);
	pinchBone.x += pinchOffset.x * weight;
	pinchBone.y += pinchOffset.y * weight;
}

function getSubtitleText(dialog, language, index) {
	let text = dialog?.[language]?.[index];
	if (text == null && language === 'Thai') {
		language = 'English';
		text = dialog?.[language]?.[index];
	}
	textbox.lang = subtitleLocales[language];
	return text ?? "";
}

function updateSubtitleLanguage() {
	let language = subtitleLanguagePreference;
	if (language === 'auto') {
		const locale = interfaceLanguage === 'default' ? steamLanguage : interfaceLanguage;
		const [primary, region] = locale.split(/[-_]/);
		if (primary === 'tchinese' || (primary === 'zh' && ['cht', 'hant', 'tw', 'hk', 'mo'].includes(region))) {
			language = 'TraditionalChinese';
		} else if (primary === 'schinese' || primary === 'zh') {
			language = 'Chinese';
		} else if (primary === 'ja' || primary === 'japanese') {
			language = 'Japanese';
		} else if (primary === 'ko' || primary === 'korean' || primary === 'koreana') {
			language = 'Korean';
		} else if (primary === 'th' || primary === 'thai') {
			language = 'Thai';
		} else {
			language = 'English';
		}
	}

	if (language === window.selectedLanguage) return;
	window.selectedLanguage = language;
	textbox.lang = subtitleLocales[language];
	const clip = currentTracks.at(-1);
	if (dialogBox && clip) textbox.textContent = getSubtitleText(clip.dialog, language, clip.index);
}

function init() {
	// Wallpaper Engine settings
	window.wallpaperPropertyListener = {
		applyGeneralProperties: (props) => {
			const language = props.language?.value ?? props.language;
			const steamLocale = props.steamlanguage?.value ?? props.steamlanguage;
			if (typeof language !== 'string' && typeof steamLocale !== 'string') return;
			if (typeof language === 'string') interfaceLanguage = language.toLowerCase();
			if (typeof steamLocale === 'string') steamLanguage = steamLocale.toLowerCase();
			updateSubtitleLanguage();
		},
		applyUserProperties: (props) => {
			if (props.idleanimation) idleAnimationEnabled = props.idleanimation.value;
			if (props.schemecolor) {
				bufferColor = props.schemecolor.value.split(" ");
			}
			if (props.alignmentfliph) flipped = props.alignmentfliph.value;
			if (props.scale) {
				customScale = props.scale.value;
				document.documentElement.style.setProperty('--wallpaper-scale', customScale);
			}
			if (props.positionx) {
				positionX = props.positionx.value / 100;
				document.documentElement.style.setProperty('--wallpaper-position-x', props.positionx.value + 'vw');
			}
			if (props.positiony) {
				positionY = props.positiony.value / 100;
				document.documentElement.style.setProperty('--wallpaper-position-y', props.positiony.value + 'vh');
			}
			if (props.scale || props.positionx || props.positiony) resize();
			if (props.targetfps) targetFps = props.targetfps.value;

			if (props.introanimation) introAnimation = props.introanimation.value;

			if (props.mousetracking) mouseOptions.mousetracking = props.mousetracking.value;
			if (props.headpatting) mouseOptions.headpatting = props.headpatting.value;
			if (props.voicelines) mouseOptions.voicelines = props.voicelines.value;
			if (props.voicevolume) volume = props.voicevolume.value / 100;
			if (props.showdialog) dialogBox = props.showdialog.value;
			if (props.dialogx) textbox.style.left = props.dialogx.value + '%';
			if (props.dialogy) textbox.style.top = props.dialogy.value + '%';
			if (props.drawHitboxes) mouseOptions.drawHitboxes = props.drawHitboxes.value;

			// 监听模型分辨率设置
			if (props.modelresolution) modelResolution = props.modelresolution.value;
			if (assetManager && typeof introAnimation !== 'undefined' && !modelFrame &&
				(props.modelresolution || loadingResolution !== modelResolution)) {
				reloadModel();
			}

			if (props.dialoglanguage) {
				const language = props.dialoglanguage.value;
				subtitleLanguagePreference = Object.hasOwn(subtitleLocales, language) ? language : 'auto';
				updateSubtitleLanguage();
			}

			if (props.bgmfile) {
				let newBgmFile = './assets/audio/' + props.bgmfile.value;
				if (bgmfile !== newBgmFile) {
					bgmfile = newBgmFile;
					// Restart BGM if file changed
					if (bgm) {
						bgm.pause();
						bgm = null;
					}
					// Play new BGM immediately
					if (!bgm) {
						bgm = new Audio(bgmfile);
						bgm.volume = bgmvolume;
						bgm.loop = true;
						bgm.play();
						bgm.addEventListener('ended', function () {
							this.currentTime = 0;
							this.play();
						}, false);
					}
				}
			}
			if (props.bgmvolume) {
				bgmvolume = props.bgmvolume.value / 100;
				if (bgm) bgm.volume = bgmvolume;
			}
		},
		setPaused: function (isPaused) {
			if (bgm) {
				if (isPaused) {
					setTimeout(() => { bgm.volume = 0; }, 200);
				} else {
					setTimeout(() => { bgm.volume = bgmvolume; }, 200);
				}
			}
		}
	};

	textbox = document.getElementById('textbox');
	textbox.lang = subtitleLocales[window.selectedLanguage];

	canvas = document.getElementById('canvas');
	canvas.width = window.innerWidth;
	canvas.height = window.innerHeight;

	canvas.addEventListener('mousedown', function (event) {
		if (event.button !== 0 || !spineData || isVoicelinePlaying || !acceptingClick || isIdleAnimationBlocking()) return;
		acceptingClick = false;
		let mouseData = setMouse(event);
		pressedMouse(mouseData.x, mouseData.y);
	});
	window.addEventListener('mouseup', function (event) {
		if (event.button === 0 && spineData) releasedMouse();
	});
	window.addEventListener('blur', function () {
		if ((mouseSelect === 1 || mouseSelect === 4) && spineData) releasedMouse();
	});
	document.documentElement.addEventListener('mouseleave', function () {
		if (mouseSelect === 1 && spineData) releasedMouse();
	});
	window.addEventListener('mousemove', function (event) {
		if (!spineData || (event.target !== canvas && mouseSelect !== 1 && mouseSelect !== 4)) return;
		let mouseData = setMouse(event);
		movedMouse(mouseData.x, mouseData.y);
	});

	overlay = document.getElementById('overlay');
	overlay.width = window.innerWidth;
	overlay.height = window.innerHeight;

	let config = { alpha: false, premultipliedAlpha: false, antialias: true };
	gl = canvas.getContext('webgl', config) || canvas.getContext('experimental-webgl', config);
	if (!gl) {
		alert('WebGL is unavailable.');
		return;
	}

	// Create a simple shader, mesh, model-view-projection matrix, SkeletonRenderer, and AssetManager.
	shader = spine.Shader.newTwoColoredTextured(gl);
	batcher = new spine.PolygonBatcher(gl);
	mvp.ortho2d(0, 0, canvas.width - 1, canvas.height - 1);
	skeletonRenderer = new spine.SkeletonRenderer(gl);
	assetManager = new spine.AssetManager(gl);

	initialLoadTimer = setTimeout(() => {
		if (typeof introAnimation === 'undefined') introAnimation = true;
		if (loadingResolution === undefined && !modelFrame) reloadModel();
	}, 350);

	window.addEventListener('resize', resize);
	window.addEventListener('pagehide', event => {
		if (event.persisted) return;
		canvas.style.visibility = 'hidden';
		clearTimeout(initialLoadTimer);
		cancelAnimationFrame(modelFrame);
		cancelAnimationFrame(renderFrame);
		clearTimeout(renderTimer);
		gl.getExtension('WEBGL_lose_context')?.loseContext();
	});
}

let introAudioIsPlaying = false;
let introAudioTracks = [];
let introTimeouts = [];

// Function to reload the model with a new resolution
function reloadModel() {
	if (!assetManager || modelFrame) return;
	if (mouseSelect === 1 || mouseSelect === 4) mouseSelect = -1;
	headpatOrigin = null;
	headpatTarget.set(0, 0);
	headpatOffset.set(0, 0);
	pinchTarget = null;
	pinchEnd = null;
	pinchOffset.set(0, 0);

	// Stop the current BGM if it's playing
	if (bgm) {
		bgm.pause();
		bgm = null;
	}


	// Stop all intro audio and clear related timeouts
	introAudioIsPlaying = false;

	// Stop and clear all intro audio tracks
	introAudioTracks.forEach(track => {
		if (track && !track.paused) {
			track.pause();
			track.currentTime = 0;
		}
	});
	introAudioTracks = [];

	// Stop and clear all voiceline audio tracks
	currentTracks.forEach(({ track }) => {
		if (track && !track.paused) {
			track.pause();
			track.currentTime = 0;
		}
	});
	currentTracks = [];

	// Clear all intro timeouts
	introTimeouts.forEach(timeout => clearTimeout(timeout));
	introTimeouts = [];

	isVoicelinePlaying = false;

	// Hide dialog box
	if (textbox) {
		textbox.style.opacity = 0;
	}

	canvas.style.visibility = 'hidden';
	cancelAnimationFrame(renderFrame);
	clearTimeout(renderTimer);
	spineData = null;
	assetManager.removeAll();
	loadingResolution = modelResolution;
	const binaryPath = new URL(`assets/${modelResolution}/${CHARACTER}_home.skel`, document.baseURI).href;
	const atlasPath = new URL(`assets/${modelResolution}/${CHARACTER}_home.atlas`, document.baseURI).href;
	assetManager.loadBinary(binaryPath);
	assetManager.loadTextureAtlas(atlasPath);
	function waitForAssets() {
		if (!assetManager.isLoadingComplete()) {
			modelFrame = requestAnimationFrame(waitForAssets);
			return;
		}
		modelFrame = 0;
		if (loadingResolution !== modelResolution) {
			reloadModel();
			return;
		}
		if (assetManager.get(binaryPath) && assetManager.get(atlasPath)) {
			load(binaryPath, atlasPath);
		} else {
			console.error('Model assets not found for resolution: ' + loadingResolution);
			loadingResolution = undefined;
		}
	}
	modelFrame = requestAnimationFrame(waitForAssets);
}

// CITATION: http://esotericsoftware.com/spine-api-reference#
// CITATION: http://en.esotericsoftware.com/forum/Spine-Unity-Making-the-arm-follow-the-mouse-7856
function interactionLoad() {
	// Touch_Point and Touch_Eye
	TPoint = spineData.skeleton.findBone('Touch_Point');
	TEye = spineData.skeleton.findBone('Touch_Eye');
	pinchBone = spineData.skeleton.findBone('L_chin_rot');
	EPointX = TEye.x;
	EPointY = TEye.y;

	if (!introAnimation) {
		acceptingClick = true;
	}
	else {
		setTimeout(function () {
			acceptingClick = true;
		}, INTRO_TIMEOUT);
	}

	return 1;
}

function load(dynamicBinaryPath, dynamicAtlasPath) {
	spineData = loadSpineData(dynamicBinaryPath, dynamicAtlasPath, false);

	// User Option to skip Intro Animation
	if (introAnimation) {
		spineData.state.addAnimation(0, 'Start_Idle_01', false);

		if (mouseOptions.voicelines) {
			let track = new Audio(`./assets/audio/${CHARACTER}_memoriallobby_0.ogg`);
			track.volume = volume;
			setTimeout(function () {
				track.play();
			}, 11500);
		}
	}

	spineData.state.addAnimation(0, 'Idle_01', true, 0);

	interactionLoad();
	resize();

	// Plays user-defined BGM (if set)
	if (!bgm) {
		bgm = new Audio(bgmfile);
		bgm.volume = bgmvolume;
		bgm.loop = true;
		bgm.play();
		bgm.addEventListener('ended', function () {
			this.currentTime = 0;
			this.play();
		}, false);
	}

	lastFrameTime = Date.now() / 1000;
	// Call render every frame.
	render();
	canvas.style.visibility = 'visible';
}

const GLARE_SLOTS = new Set([
	"BG_FX_Lensflare2", "BG_FX_SunFlare", "FX_SunFlare_03", "FX_SunFlare_02",
	"FX_SunFlare_01"
]);
const GLARE_OPACITY = 0.7;

// Scale attachment opacity once so animated slot colors still control the light.
function applyGlareOpacity(skeletonData) {
	for (const skin of skeletonData.skins) {
		for (const { slotIndex, attachment } of skin.getAttachments()) {
			const slot = skeletonData.slots[slotIndex];
			if (!GLARE_SLOTS.has(slot.name) || slot.blendMode !== 1 || !attachment.color) continue;
			attachment.color.a *= GLARE_OPACITY;
		}
	}
}

function loadSpineData(binaryPath, atlasPath, premultipliedAlpha) {
	// Load the texture atlas from the AssetManager.
	let atlas = assetManager.get(atlasPath);

	// Create a AtlasAttachmentLoader that resolves region, mesh, boundingbox and path attachments
	let atlasLoader = new spine.AtlasAttachmentLoader(atlas);

	// Create a SkeletonBinary instance for parsing the .skel file.
	let skeletonBinary = new spine.SkeletonBinary(atlasLoader);

	// Set the scale to apply during parsing, parse the file, and create a new skeleton.
	skeletonBinary.scale = 1;
	let skeletonData = skeletonBinary.readSkeletonData(assetManager.get(binaryPath));
	applyGlareOpacity(skeletonData);
	let skeleton = new spine.Skeleton(skeletonData);
	let bounds = calculateSetupPoseBounds(skeleton);

	// Create an AnimationState, and set the initial animation in looping mode.
	let animationStateData = new spine.AnimationStateData(skeleton.data);
	animationStateData.defaultMix = 0.5;
	let animationState = new spine.AnimationState(animationStateData);

	// Pack everything up and return to caller.
	return { skeleton: skeleton, state: animationState, bounds: bounds, premultipliedAlpha: premultipliedAlpha };
}

function calculateSetupPoseBounds(skeleton) {
	skeleton.setToSetupPose();
	skeleton.updateWorldTransform(spine.Physics.update);
	let offset = new spine.Vector2();
	let size = new spine.Vector2();
	skeleton.getBounds(offset, size, []);
	return { offset: offset, size: size };
}




function render() {
	let now = Date.now() / 1000;
	let delta = now - lastFrameTime;

	lastFrameTime = now;

	gl.clearColor(bufferColor[0], bufferColor[1], bufferColor[2], 1);
	gl.clear(gl.COLOR_BUFFER_BIT);

	// Only render if spineData is available
	if (spineData) {
		// Apply the animation state based on the delta time.
		let skeleton = spineData.skeleton;
		let state = spineData.state;
		let premultipliedAlpha = spineData.premultipliedAlpha;
		state.update(delta);
		updateIdleAnimation(state, skeleton, delta);
		state.apply(skeleton);

		const pointX = TPoint.x;
		const pointY = TPoint.y;
		const cheekX = pinchBone.x;
		const cheekY = pinchBone.y;
		applyHeadpat(delta);
		applyPinch(skeleton, delta);
		skeleton.updateWorldTransform(spine.Physics.update);
		TPoint.x = pointX;
		TPoint.y = pointY;
		pinchBone.x = cheekX;
		pinchBone.y = cheekY;

		// Bind the shader and set the texture and model-view-projection matrix.
		shader.bind();
		// 修改这两行，从 spine.webgl.Shader 改为 spine.Shader
		shader.setUniformi(spine.Shader.SAMPLER, 0);
		shader.setUniform4x4f(spine.Shader.MVP_MATRIX, mvp.values);

		// Start the batch and tell the SkeletonRenderer to render the active skeleton.
		batcher.begin(shader);
		skeletonRenderer.premultipliedAlpha = premultipliedAlpha;
		skeletonRenderer.draw(batcher, skeleton);
		batcher.end();

		shader.unbind();
	}

	// throttle fps
	let elapsed = Date.now() / 1000 - now;
	let targetFrameTime = 1 / targetFps;
	let delay = Math.max(targetFrameTime - elapsed, 0) * 1000;

	drawHitboxes();

	renderTimer = setTimeout(() => {
		renderFrame = requestAnimationFrame(render);
	}, delay);
}

function resize() {
	let w = canvas.clientWidth;
	let h = canvas.clientHeight;
	if (w === 0 || h === 0) return;
	if (canvas.width != w || canvas.height != h) {
		canvas.width = w;
		canvas.height = h;
		overlay.width = w;
		overlay.height = h;
	}

	// Set values to position skeleton to center of canvas.
	// Will always attempt to Fit to Fill while maintaining aspect ratio. As a result, a scale of [1] will mean different things across various device resolutions.
	let centerX = 0;
	let centerY = 900;
	let wr = canvas.width / 2560;
	let hr = canvas.height / 1600;
	let width = (2560 / customScale);
	let height = (1600 / customScale);

	if (wr < hr) {
		width = height * (canvas.width / canvas.height);

		transpose = 1600 / canvas.height;
	}
	else if (wr > hr) {
		height = width * (canvas.height / canvas.width);

		transpose = 2560 / canvas.width;
	}
	else {
		transpose = 1600 / canvas.height;
	}

	mvp.ortho2d(centerX - width / 2 - positionX * width, centerY - height / 2 + positionY * height, width, height);
	gl.viewport(0, 0, canvas.width, canvas.height);
}

init();
