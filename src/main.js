import './style.css';
import { Engine } from './engine/Engine.js';
import { Input } from './engine/Input.js';
import { AudioSys } from './engine/Audio.js';
import { Terrain } from './world/Terrain.js';
import { Sky } from './world/Sky.js';
import { Flora } from './world/Flora.js';
import { Fauna } from './world/Fauna.js';
import { Player } from './game/Player.js';
import { Scanner } from './game/Scanner.js';
import { Codex } from './game/Codex.js';
import { UI } from './game/UI.js';

const params = new URLSearchParams(location.search);
const canvas = document.getElementById('view');
const engine = new Engine(canvas, { lowfx: params.has('lowfx') });
const ctx = engine.ctx;
const input = new Input(canvas);

ctx.terrain = new Terrain(ctx);
ctx.sky = new Sky(ctx);
ctx.flora = new Flora(ctx);
ctx.fauna = new Fauna(ctx);
ctx.codex = new Codex(ctx);
ctx.player = new Player(ctx, input);
ctx.scanner = new Scanner(ctx, input);
ctx.audio = new AudioSys(ctx);
ctx.ui = new UI(ctx, input);

// Order matters: sky state first, then the things that read it.
engine.systems.push(ctx.sky, ctx.player, ctx.terrain, ctx.flora, ctx.fauna, ctx.scanner, ctx.audio, ctx.ui, { update: () => input.endFrame() });

if (params.has('u')) ctx.sky.u = parseFloat(params.get('u'));
window.kin = ctx;       // console access for tinkering
engine.start();
