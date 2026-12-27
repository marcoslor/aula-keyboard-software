/** The 3D keyboard. Owns its canvas and render loop; the app only sets state. */

import * as THREE from 'three';
import { RoomEnvironment } from 'three/examples/jsm/environments/RoomEnvironment.js';
import type { Colorway } from '@/lib/colorways';
import { GhostTyper, STRIP_LEDS, StripSim, effectInfo, stripMoves, type Lighting, type StripShow } from '@/lib/effects';
import type { StripId } from '@/lib/hid/protocol';
import { MODELS, stripsOf, type Model, type ModelId } from '@/lib/models';
import type { Playing } from '@/lib/shows';
import { light, lightOnScreen, type Tone } from '@/lib/tone';
import { Body, SLOTS, hasBars, type Pose, type Rect } from './body';
import { HOP, MOVE, REPRINT, SWAP, capAt, capGone, closed, coming, fading, going, mix, reshaped, rising, type CapAt, type Plan } from './flight';
import { PLATE_Y, capHeight } from './geometry';
import { BADGE, SHEET, badgeCanvas, paintBadge, paintFronts, paintLegends, pxOf, type CapLabel } from './legends';
import { Pace } from './pace';
import { between, resample, rimOf, setMorph, type Rim } from './rim';
import { CAP_Y, KEY, SMOKE, boardUniforms, groundShadowMaterial, lit, poolMaterial, shadowOf, spillMaterial, type CapUniforms } from './shading';

export { slotSide } from './body';

/** What the board turns to show. */
export type View = 'light' | 'color' | 'work' | 'badge' | 'edge' | 'board';

const whole = (yaw: number, pitch: number): Pose => ({ yaw, pitch, x: 0, z: 0, near: 1 });

const POSES: Record<Exclude<View, StripId>, Pose> = {
  // Mostly from above, where an effect's pattern is easiest to follow.
  light: whole(0, 1.08),
  // Where the LEDs shine through: legends on the tops, or on the fronts (below).
  color: whole(0, 1.24),
  work: whole(0, 1.12),
  board: whole(0, 0.8),
};

/** Lower, to face legends printed on the fronts of the caps. */
const FRONT_POSES: Partial<Record<View, Pose>> = {
  color: whole(0, 0.98),
  work: whole(0, 0.98),
};

const AXES = ['yaw', 'pitch', 'x', 'z', 'near', 'aside', 'drop'] as const;
const STILL = { aside: 0, drop: 0 };
/** How far to either side of a strip counts as near it, in keys. */
const NEARBY = 4;
/** With no more than this to the right of a strip, all of that is in view, clear of what's beside the board. */
const BESIDE = 8;
/** Whether more is to the right of its strip than fits up close. */
export const runsOn = ({ slot, badge, width }: Model): boolean => !badge && !!slot && width - slot.x >= BESIDE;
/** How far the board may turn its side to show the lights in it. */
const SIDEWAYS = [0.95, 1.02, 1.08, 1.15, 1.22, 1.3];

/** The board turns about this point. */
const MIDDLE = new THREE.Vector3(0, -0.2, 0);

export interface SceneState {
  model: Model;
  colorway: Colorway;
  /** True when the room is dark and the LEDs are the main light. */
  dim: boolean;
  view: View;
  lighting: Lighting;
  /** An animation from the computer, in place of the keyboard's own lighting. */
  show: Playing | null;
  /** What the LEDs' levels look like. */
  tone: Tone;
  strips: Record<StripId, StripShow>;
  /** How much of a save is done, 0–1, or null when nothing is being saved. */
  saving: number | null;
  /** The last one didn't work out. */
  failed: boolean;
  /** Goes up when there's something to celebrate, and a wave goes over the board. */
  cheers: number;
  selection: ReadonlySet<number>;
  /** Shown as if pointed at. */
  hinted: ReadonlySet<number>;
  labels: ReadonlyMap<number, CapLabel> | null;
  /** Keys are being edited, so legends are drawn to be read and dragging works on keys. */
  editing: boolean;
  /** Dragging never moves the board, so it can't get in the way of a brush stroke. */
  fixed: boolean;
  /** 0–1: how strongly each LED also tints its own cap, for reading colours. */
  tint: number;
  /** Space to leave around the board, in CSS pixels. */
  insets: Insets;
  /** Up close to a strip it has all of this. Without it, the insets hold there too. */
  free?: Insets;
}

interface Insets {
  top: number;
  right: number;
  bottom: number;
  left: number;
}

export interface SceneEvents {
  /** Pointer went down on a key; `add` when a modifier is held. */
  onKeyDown(index: number, add: boolean): void;
  /** Pointer dragged onto another key. */
  onKeyEnter(index: number): void;
  onKeyUp(): void;
  /** With where to hang a label over the key, in CSS pixels from the canvas corner. */
  onHover(index: number | null, at: [number, number]): void;
  /** While nothing is edited: the pointer is on another light, in CSS pixels from the canvas corner. */
  onPartHover(part: Part | null, at: [number, number]): void;
  onPart(part: Part): void;
  /** Where the strip in view is now, each time the picture changes. */
  onAnchor(at: [number, number]): void;
}

/** What lights up on its own. */
export type Part = 'keys' | StripId;

const TRAVEL = 0.2;
const LIFT = 0.16;
/** The furthest a hand can lean the board from its view, in radians. */
const LEAN = { yaw: 0.5, pitch: 0.26 };
/** Pixels of pull that get it halfway there. More pull gives less and less. */
const STIFF = 260;
/**
 * The wave that goes over the board during a save, in board widths: how wide it
 * is, how fast it may go, and how much light is left where it hasn't been.
 */
const WAVE = { width: 0.065, speed: 1.3, rush: 2.1, dusk: 0.08 };
/** The spring that holds the board to its view and snaps it back. */
const ANCHOR = 190;
const DAMPING = 17;
/** Pixels before pressing a key becomes dragging the board. */
const SLIP = 5;
const DUSK = new THREE.Color('#a9c4ff');
const TOP = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
const FLOOR = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0.9);
/**
 * Milliseconds a change in the light strips alone can wait. Their steps are too
 * small to see, so while the keys play too, both are drawn together.
 */
const STRIPS_WAIT = { alone: 30, along: 70 };
const ON_TOP = 0.003;
/** As much of the desk as the widest keyboard throws its shadow on. */
const DESK = { w: 29, h: 13 };

/** The caps of one keyboard, each at its own place. A few of these take turns, as some can still be leaving when the next arrive. */
class Caps {
  readonly data = new Float32Array(SLOTS * 4 * 4);
  readonly texture = new THREE.DataTexture(this.data, SLOTS, 4, THREE.RGBAFormat, THREE.FloatType);
  readonly own: CapUniforms;
  readonly mesh: THREE.Mesh;
  body: Body | null = null;

  constructor(board: object) {
    this.own = { uKeys: { value: this.texture }, uLeds: { value: this.texture }, uSet: { value: 0 } };
    this.mesh = new THREE.Mesh(new THREE.BufferGeometry(), lit(new THREE.MeshStandardMaterial({ roughness: 0.62 }), 'cap', { ...board, ...this.own }));
    this.mesh.customDepthMaterial = shadowOf('cap', this.own);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  take(body: Body): void {
    this.body = body;
    this.mesh.geometry = body.caps;
    this.mesh.visible = true;
    this.own.uLeds.value = body.ledTexture;
    this.data.fill(0);
    body.model.keys.forEach((_, slot) => this.put(slot, rest(body, slot)));
  }

  /** Caps have no bottom. In the air, their tops have to throw the shadow too. */
  fly(up: boolean): void {
    (this.mesh.material as THREE.Material).shadowSide = up ? THREE.DoubleSide : null;
  }

  get(slot: number, what: number): number {
    return this.data[(what >> 2) * SLOTS * 4 + slot * 4 + (what & 3)];
  }

  set(slot: number, what: number, value: number): void {
    this.data[(what >> 2) * SLOTS * 4 + slot * 4 + (what & 3)] = value;
    this.texture.needsUpdate = true;
  }

  at(slot: number): CapAt {
    const [x, z, y, wide, tall, size] = [KEY.x, KEY.z, KEY.y, KEY.wide, KEY.tall, KEY.size].map((k) => this.get(slot, k));
    return { x, z, y, wide, tall, size };
  }

  put(slot: number, at: CapAt): void {
    for (const k of ['x', 'z', 'y', 'wide', 'tall', 'size'] as const) this.set(slot, KEY[k], at[k]);
  }

  /** Where a set of legends has the ones for these caps. */
  reads(set: number, slot: number, x: number, z: number, back: number, stretch: number): void {
    this.set(slot, KEY.legend[set], x);
    this.set(slot, KEY.legend[set] + 1, z);
    this.set(slot, KEY.back[set], back);
    this.set(slot, KEY.stretch[set], stretch);
  }

  dispose(): void {
    this.texture.dispose();
    (this.mesh.material as THREE.Material).dispose();
    this.mesh.customDepthMaterial!.dispose();
  }
}

/** A cap at rest in its place. */
const rest = ({ felt }: Body, slot: number): CapAt => ({ x: felt[slot].position.x, z: felt[slot].position.z, y: CAP_Y, wide: 1, tall: 1, size: 1 });
const across = (x: number) => Math.min(1, Math.max(0, x / 22 + 0.5));

/** A colourway, as what the scene is made of. */
interface Dress {
  colors: Record<'top' | 'bottom' | 'plate' | 'badge' | 'logo' | 'bar' | 'ring' | 'disc' | 'field', THREE.Color>;
  leak: number;
  translucency: number;
  /** More light, for a dark case. */
  boost: number;
}

function dressOf({ case: c, knob, lit, leak, translucency, dark }: Pick<Colorway, 'knob' | 'lit' | 'translucency' | 'dark' | 'case'> & { leak?: number }): Dress {
  const of = { top: c.top, bottom: c.bottom, plate: c.plate, badge: c.badge, logo: c.logo, bar: c.bar, ring: knob?.ring ?? c.bottom, disc: knob?.cap ?? c.top, field: lit.field };
  return {
    colors: Object.fromEntries(Object.entries(of).map(([k, v]) => [k, new THREE.Color(v)])) as Dress['colors'],
    leak: leak ?? c.leak,
    translucency,
    boost: dark ? 2.3 : 1,
  };
}

function mixDress(a: Dress, b: Dress, p: number): Dress {
  const colors = Object.fromEntries(Object.entries(a.colors).map(([k, v]) => [k, v.clone().lerp(b.colors[k as keyof Dress['colors']], p)])) as Dress['colors'];
  return { colors, leak: mix(a.leak, b.leak, p), translucency: mix(a.translucency, b.translucency, p), boost: mix(a.boost, b.boost, p) };
}

const mixRect = (a: Rect, b: Rect, p: number): Rect => ({ x0: mix(a.x0, b.x0, p), x1: mix(a.x1, b.x1, p), z0: mix(a.z0, b.z0, p), z1: mix(a.z1, b.z1, p) });

/** What the case's shape and size follow, on the way from one to another. */
interface Stance {
  slab: Rect;
  /** Under the case, for its shadow. */
  foot: Rect;
  desk: { y: number; slope: number };
  /** How far back to stand. */
  far: number;
}

interface Leaving {
  caps: Caps;
  at: CapAt[];
  t: number;
}

/** One keyboard turning into another. */
interface Flight {
  plan: Plan;
  t: number;
  from: Body;
  /** Per key of the new one: where its cap comes from, and the light it had. */
  caps: (CapAt | null)[];
  lamps: Float32Array;
  /** Lights that go out. */
  dying: { body: Body; data: Float32Array }[];
  /** Caps without a place on the new one, each lot since it had to go. */
  leaving: Leaving[];
  dress: Dress;
  stance: Stance;
  lid: number;
  fittings: number;
  /** The outside of the case, as it was and as it will be. Null if it stays as it is. */
  rims: { from: Rim; to: Rim } | null;
  /** The case hadn't changed hands yet, and now it needn't. */
  back: boolean;
  strips: Record<StripId, Uint8Array>;
  reprinted: boolean;
}

/** The lens over the LED of a lock key. */
const lockLight = () => new THREE.MeshStandardMaterial({ roughness: 0.3, emissive: '#ffffff', emissiveIntensity: 0 });

/** How far the canvas goes on below its stage, in CSS pixels, so that nothing cuts off the shadow. globals.css has it too. */
export const UNDER = 160;
const FOV = 20;

export class BoardScene {
  private readonly renderer: THREE.WebGLRenderer;
  private readonly scene = new THREE.Scene();
  private readonly camera = new THREE.PerspectiveCamera(FOV, 1, 1, 300);
  private readonly desk = new THREE.Group();
  private readonly raycaster = new THREE.Raycaster();
  private readonly typist = new GhostTyper();

  private readonly uniforms = boardUniforms();
  // Two sets of legends, to fade from one to the other.
  private readonly tops = [0, 1].map(() => new THREE.Texture());
  private readonly fronts = [0, 1].map(() => new THREE.Texture());
  /** Where they are painted. Each goes to the graphics card at once, as they are too large to have around twice. */
  private readonly sheet = document.createElement('canvas');
  private printing = 0;
  /** What each set was last painted with. */
  private readonly printed = ['', ''];
  private readonly badgeTexture = new THREE.CanvasTexture(badgeCanvas());
  private badgeInk = '';

  /** Each strip's LEDs as a small texture, smoothed along its length. */
  private readonly strips = { badge: stripLight(), edge: stripLight() };
  private readonly materials = {
    deck: lit(new THREE.MeshStandardMaterial({ roughness: 0.4 }), 'case', { ...this.uniforms, uMorph: { value: -1 } }),
    top: lit(new THREE.MeshStandardMaterial({ roughness: 0.4 }), 'case', this.uniforms),
    bottom: lit(new THREE.MeshStandardMaterial({ roughness: 0.55 }), 'base', this.uniforms),
    back: lit(new THREE.MeshStandardMaterial({ roughness: 0.55 }), 'base', { ...this.uniforms, uMorph: { value: -1 } }),
    caseShadow: shadowOf('case', this.uniforms),
    plate: lit(new THREE.MeshStandardMaterial({ roughness: 0.6, metalness: 0.25 }), 'plate', this.uniforms),
    badge: new THREE.MeshPhysicalMaterial({ roughness: 0.25, clearcoat: 0.6, map: this.badgeTexture }),
    badgeStrip: new THREE.MeshBasicMaterial({ map: this.strips.badge.texture }),
    edgeStrip: new THREE.MeshBasicMaterial({ map: this.strips.edge.texture }),
    ring: new THREE.MeshStandardMaterial({ roughness: 0.42, metalness: 0.55 }),
    disc: new THREE.MeshStandardMaterial({ roughness: 0.5 }),
    lens: new THREE.MeshStandardMaterial({ roughness: 0.4 }),
    capsLock: lockLight(),
    numLock: lockLight(),
    spill: spillMaterial(this.strips.edge.texture),
    pool: poolMaterial(),
    ground: groundShadowMaterial(),
  };
  private readonly plate = new THREE.Mesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), this.materials.plate);
  private readonly pool = new THREE.Mesh(new THREE.PlaneGeometry(1, 1), this.materials.pool);

  private readonly sets = [0, 1, 2, 3].map(() => new Caps(this.uniforms));
  private caps = this.sets[0];
  private readonly bodies = new Map<ModelId, Body>();
  /** The keyboard in use, and the one whose case is seen, which is the old one until the case has changed hands. */
  private body!: Body;
  private seen!: Body;
  private worn!: Dress;
  private stance!: Stance;
  private flight: Flight | null = null;
  private spare = 0;

  private readonly key = new THREE.DirectionalLight('#ffffff', 2.4);
  private readonly fill = new THREE.HemisphereLight('#ffffff', '#ffffff', 0.6);

  private state: SceneState | null = null;
  private font = 'sans-serif';
  private pose: Required<Pose> = { ...STILL, ...POSES.light };
  private velocity: Required<Pose> = { yaw: 0, pitch: 0, x: 0, z: 0, near: 0, aside: 0, drop: 0 };
  /** The last view that was made to fit, and what for. */
  private framing: { key: string; pose: Required<Pose> } | null = null;
  private toward: { view: View; part: number } | null = null;
  /** How far a hand has leaned the board from its view, and how fast it moves. */
  private lean = { yaw: 0, pitch: 0 };
  private swing = { yaw: 0, pitch: 0 };
  /** Where the hand is pulling it to. Zero once let go. */
  private pull = { yaw: 0, pitch: 0 };
  private insets = { top: 0, right: 0, bottom: 0, left: 0 };
  private room = 0;
  private hovered: number | null = null;
  private readonly held = new Set<number>();
  private readonly ghosts = new Map<number, number>();
  private readonly lamp = new Float32Array(SLOTS * 3);
  /** Where the wave of a save is, across the board, and how dark it is ahead of it. */
  private wave: { at: number; dusk: number; t: number; leaving: boolean; glad: boolean } | null = null;
  private pointer: { mode: 'key' | 'lean'; x: number; y: number; last: number | null } | null = null;
  /** Where the pointer went down, until it moves: then it's a drag, not a click. */
  private click: { x: number; y: number } | null = null;
  private part: Part | null = null;

  private frame = 0;
  private previous = 0;
  private dirty = true;
  /** Keys may still be on their way. */
  private keysBusy = true;
  /** The light last drawn: which picture of the simulation, on which switches. */
  private shown = { version: -1, tone: null as Tone | null, by: null as Playing | null };
  /** The strips changed since the last picture, and when that was. */
  private stripsDue = false;
  private drawnAt = 0;
  /** Nobody is looking, and what takes the most memory is gone. */
  private resting = false;
  /** What changed in the meantime. */
  private missed: SceneState | null = null;
  private readonly pace = new Pace();
  private readonly resize: ResizeObserver;

  constructor(
    private readonly canvas: HTMLCanvasElement,
    private readonly events: SceneEvents,
    private readonly calm: boolean,
  ) {
    this.renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'high-performance' });
    this.renderer.toneMapping = THREE.NeutralToneMapping;
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.shadowMap.autoUpdate = false;

    const pmrem = new THREE.PMREMGenerator(this.renderer);
    const room = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(room, 0.05).texture;
    room.dispose();
    pmrem.dispose();

    for (const t of [this.badgeTexture, ...this.tops, ...this.fronts]) {
      t.colorSpace = THREE.SRGBColorSpace;
      // The board is never seen from low enough to need more.
      t.anisotropy = Math.min(4, this.renderer.capabilities.getMaxAnisotropy());
    }
    this.sheet.width = 0;
    const u = this.uniforms;
    [u.uTop0.value, u.uTop1.value] = this.tops;
    [u.uFront0.value, u.uFront1.value] = this.fronts;
    u.uEdge.value = this.strips.edge.texture;

    this.key.castShadow = true;
    this.key.shadow.mapSize.set(1024, 1024);
    this.key.shadow.radius = 1.5;
    this.key.shadow.bias = -0.0012;
    this.key.shadow.normalBias = 0.05;
    Object.assign(this.key.shadow.camera, { left: -12.5, right: 12.5, top: 7, bottom: -7, near: 1, far: 50 });
    this.key.position.set(-7, 15, -6);

    this.plate.receiveShadow = true;
    this.scene.add(this.plate, ...this.sets.map((s) => s.mesh), this.fill, this.key, this.key.target, this.desk);
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(DESK.w, DESK.h), this.materials.ground);
    this.pool.position.y = 0.005;
    this.pool.renderOrder = 1;
    for (const flat of [ground, this.pool]) flat.rotation.x = -Math.PI / 2;
    this.desk.add(ground, this.pool);

    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('webglcontextrestored', this.restore);

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(canvas);
  }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    clearTimeout(this.spare);
    // Nothing wakes it after this.
    this.frame = -1;
    this.resize.disconnect();
    const c = this.canvas;
    c.removeEventListener('pointerdown', this.onPointerDown);
    c.removeEventListener('pointermove', this.onPointerMove);
    c.removeEventListener('pointerup', this.onPointerUp);
    c.removeEventListener('pointercancel', this.onPointerUp);
    c.removeEventListener('pointerleave', this.onPointerLeave);
    c.removeEventListener('webglcontextrestored', this.restore);
    this.scene.traverse((o) => o instanceof THREE.Mesh && o.geometry.dispose());
    const { badge, edge } = this.strips;
    for (const x of [...this.bodies.values(), ...this.sets, ...Object.values(this.materials), badge.texture, edge.texture, this.badgeTexture, ...this.tops, ...this.fronts]) x.dispose();
    this.scene.environment?.dispose();
    this.renderer.dispose();
    this.sheet.width = 0;
  }

  /** Gives back most of its memory while nobody is looking. Everything else stays, so that it's back in an instant. */
  rest(): void {
    // Two keyboards at once would take more to put back, and that's rare.
    if (this.resting || this.flight || !this.drawnAt) return;
    this.resting = true;
    cancelAnimationFrame(this.frame);
    clearTimeout(this.spare);
    // Nothing wakes it until it's back.
    this.frame = -1;
    for (const t of [...this.tops, ...this.fronts]) t.dispose();
    this.printed.fill('');
    this.sheet.width = 0;
    this.renderer.setSize(1, 1, false);
  }

  /** Somebody looks again. */
  back(): void {
    if (!this.resting) return this.redraw();
    this.resting = false;
    this.frame = 0;
    this.restore();
    this.fit();
    this.prepare();
    const { missed } = this;
    this.missed = null;
    if (missed) this.update(missed);
  }

  /** Paints the legends that the graphics card lost. */
  private restore = (): void => {
    if (this.resting || !this.state) return;
    this.printed.fill('');
    this.paint();
  };

  setFont(font: string): void {
    this.font = font;
    if (this.state) this.paint();
  }

  update(next: SceneState): void {
    if (this.resting) {
      this.missed = next;
      return;
    }
    const prev = this.state;
    this.state = next;
    if (prev && prev.cheers !== next.cheers) this.wave ??= { at: -0.15, dusk: 0, t: 0, leaving: true, glad: true };
    // Saved settings arrive just after the first ones. Until something is drawn, nothing has to move.
    if (!prev || !this.drawnAt) {
      this.begin(this.bodyOf(next.model.id));
      this.pose = { ...this.poseOf(next) };
      this.insets = { ...next.insets };
      this.room = next.dim ? 1 : 0;
      this.paint();
      this.fit();
      this.prepare();
    } else if (prev.model !== next.model) this.change(this.bodyOf(next.model.id));
    // On the way to another keyboard, legends are painted when it's their turn.
    else if (!this.flight || this.flight.reprinted) {
      if (prev.colorway !== next.colorway || prev.editing !== next.editing) this.paint();
      else if (prev.labels !== next.labels) this.fadeLegends();
    }
    this.point();
    this.redraw();
  }

  /** Something changed: draws it, and goes on for as long as anything moves. */
  private redraw(): void {
    this.dirty = this.keysBusy = true;
    this.wake();
  }

  private wake(): void {
    // A browser stops the frames of a hidden page, but not while it has a small window open.
    if (this.frame || document.hidden) return;
    this.previous = performance.now();
    this.frame = requestAnimationFrame(this.tick);
  }

  /** Goes part of the way to another view, following a hand. Null goes back. */
  lead(view: View | null, part = 0): void {
    this.toward = view && { view, part };
    this.redraw();
  }

  private poseOf({ view, colorway, free }: Pick<SceneState, 'view' | 'colorway' | 'free'>): Required<Pose> {
    if (view === 'badge' || view === 'edge') return { ...(free ? this.framed(view, free) : { ...STILL, ...this.body.places[view].pose }) };
    return { ...STILL, ...((colorway.frontPrint && FRONT_POSES[view]) || POSES[view]) };
  }

  /**
   * Up close to a strip, as large as the free space allows and in the middle of
   * it. Side lights have the whole board in view, turned until they are longest.
   * Around another strip it's what's near, and the rest goes on out of view.
   */
  private framed(id: StripId, free: Insets): Required<Pose> {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const { body, stance } = this;
    const { insets } = this.state!;
    const key = [id, body.model.id, w, h, stance.far, ...Object.values(free), ...Object.values(insets)].join();
    if (this.framing?.key === key) return this.framing.pose;

    const { pose, at } = body.places[id];
    const base = { ...STILL, ...pose };
    const [roomW, roomH] = [w - free.left - free.right, h - free.top - free.bottom];
    if (!w || roomW < 60 || roomH < 60) return base;
    const { x0, x1, z0, z1 } = stance.foot;
    const sides = id === 'edge' && hasBars(body.model);
    const [from, to] = sides ? [x0, x1] : [Math.max(x0, at.x - NEARBY), x1 - at.x < BESIDE ? x1 : at.x + NEARBY];
    const focal = (h - UNDER) / 2 / Math.tan(THREE.MathUtils.degToRad(FOV / 2));
    const middle = new THREE.Vector3(pose.x, 0, pose.z).add(MIDDLE);
    const c = new THREE.Vector3();

    const spread = (yaw: number, near: number, points: readonly (readonly [number, number, number])[]) => {
      const { toward, sideways, upward } = view(yaw, pose.pitch);
      const box = { l: Infinity, r: -Infinity, t: Infinity, b: -Infinity };
      for (const [x, y, z] of points) {
        c.set(x, y, z).sub(middle);
        const size = focal / Math.max(0.5, stance.far * near - c.dot(toward));
        const [px, py] = [c.dot(sideways) * size, -c.dot(upward) * size];
        Object.assign(box, { l: Math.min(box.l, px), r: Math.max(box.r, px), t: Math.min(box.t, py), b: Math.max(box.b, py) });
      }
      return box;
    };
    const corners = [from, to].flatMap((x) => [-1.1, 0.5].flatMap((y) => [z0, z1].map((z) => [x, y, z] as const)));
    const strip = [z0, z1].map((z) => [x1, -0.7, z] as const);

    let best = { long: -1, yaw: base.yaw, near: base.near };
    for (const yaw of sides ? SIDEWAYS : [base.yaw]) {
      // Closer and closer, for as long as it fits.
      let [close, far] = [0.12, 1.6];
      for (let i = 0; i < 18; i++) {
        const near = (close + far) / 2;
        const { l, r, t, b } = spread(yaw, near, corners);
        if (r - l > roomW * 0.96 || b - t > roomH * 0.9) close = near;
        else far = near;
      }
      const { l, r } = spread(yaw, far, strip);
      if (r - l > best.long) best = { long: r - l, yaw, near: far };
    }
    const { l, r, t, b } = spread(best.yaw, best.near, corners);
    // From where the insets put it to the middle of the free space.
    const aside = (free.left - free.right - insets.left + insets.right) / 2 - (l + r) / 2;
    const drop = (free.top - free.bottom - insets.top + insets.bottom) / 2 - (t + b) / 2;
    const found = { ...base, yaw: best.yaw, near: best.near, aside: aside / h, drop: drop / h };
    this.framing = { key, pose: found };
    return found;
  }

  /** A point just over the back edge of a key, in CSS pixels. */
  private above(index: number): [number, number] {
    const { byIndex, width, height } = this.body.model;
    const k = byIndex.get(index)!;
    return this.onScreen(new THREE.Vector3(k.x + k.w / 2 - width / 2, 0.62, k.y - height / 2));
  }

  private onScreen(at: THREE.Vector3): [number, number] {
    const p = at.clone().project(this.camera);
    return [((p.x + 1) / 2) * this.canvas.clientWidth, ((1 - p.y) / 2) * this.canvas.clientHeight];
  }

  /** A key on a real keyboard went down or up. */
  press(index: number, down: boolean): void {
    if (down) {
      if (this.held.has(index)) return;
      this.held.add(index);
      (this.state?.show ?? this.body.sim).press(index);
      this.typist.hush();
    } else {
      this.held.delete(index);
    }
    this.redraw();
  }

  /** Turns the light of a lock key on or off. */
  lock(key: 'capsLock' | 'numLock', on: boolean): void {
    const m = this.materials[key];
    if (m.emissiveIntensity === Number(on)) return;
    m.emissiveIntensity = Number(on);
    this.redraw();
  }

  releaseAll(): void {
    this.held.clear();
    this.redraw();
  }

  // ── Keyboards ─────────────────────────────────────────────────────────────

  private bodyOf(id: ModelId): Body {
    let body = this.bodies.get(id);
    if (!body) this.bodies.set(id, (body = new Body(MODELS[id], this.materials)));
    return body;
  }

  /** Builds the other keyboards while nothing else is going on, one at a time, so that switching is instant. */
  private prepare(): void {
    clearTimeout(this.spare);
    this.spare = window.setTimeout(() => {
      const next = (Object.keys(MODELS) as ModelId[]).find((id) => !this.bodies.has(id));
      if (!next) return;
      if (this.flight || this.pointer) return this.prepare();
      const { group } = this.bodyOf(next);
      // Its materials may need programs of their own.
      void this.renderer.compileAsync(group, this.camera, this.scene).catch(() => {});
      this.prepare();
    }, 700);
  }

  /** Puts a keyboard there, at rest. */
  private begin(body: Body): void {
    this.body = body;
    this.caps.take(body);
    this.show(body);
    this.stand(this.stanceOf(body));
    this.cover(0);
    body.setFittings(1);
    this.wear(dressOf(this.state!.colorway));
  }

  /** Whose case is seen. */
  private show(body: Body): void {
    if (this.seen) {
      this.scene.remove(this.seen.group);
      this.desk.remove(this.seen.pools);
    }
    this.seen = body;
    this.scene.add(body.group);
    this.desk.add(body.pools);
    const { model, shape, bar, glow, bounce } = body;
    const u = this.uniforms;
    u.uHalf.value.set(model.width / 2, model.height / 2);
    u.uCase.value.set(shape.x1 - model.width / 2, shape.z1 - model.height / 2);
    u.uBars.value = hasBars(model) ? 1 : 0;
    u.uBarAt.value.set(bar.back - model.height / 2, bar.front - bar.back, bar.at - bar.h / 2 + (bar.slope * model.height) / 2, bar.slope);
    u.uGlow.value = glow.texture;
    u.uGlowAt.value = glow.rect;
    u.uBounce.value = this.materials.pool.uniforms.uBounce.value = bounce.texture;
    u.uBounceAt.value = bounce.rect;
    this.pool.scale.set(bounce.rect.z, bounce.rect.w, 1);
  }

  private stanceOf(body: Body): Stance {
    const { shape, model, slab } = body;
    const foot = { x0: shape.x0 - model.width / 2, x1: shape.x1 - model.width / 2, z0: shape.z0 - model.height / 2, z1: shape.z1 - model.height / 2 };
    return { slab, foot, desk: shape.desk, far: this.distance(foot) };
  }

  private stand(stance: Stance): void {
    this.stance = stance;
    const { slab, foot, desk } = stance;
    this.seen.setSlab(slab);
    this.uniforms.uDesk.value.set(desk.y, desk.slope);
    // The desk slopes away from the plane the keys are in.
    this.desk.position.y = desk.y;
    this.desk.rotation.x = -Math.atan(desk.slope);
    // The plane is laid flat, so its y points away from the typist.
    const { uCenter, uSize } = this.materials.ground.uniforms;
    uCenter.value.set((foot.x0 + foot.x1) / 2, -(foot.z0 + foot.z1) / 2);
    uSize.value.set((foot.x1 - foot.x0) / 2 - 0.145, (foot.z1 - foot.z0) / 2 - 0.11);
  }

  /** Raises the plate until it closes the openings for the keys, and looks like the rest of the top. */
  private cover(share: number): void {
    const { slab, foot } = this.stance;
    const { plate } = this.materials;
    const inset = (r: Rect, by: number): Rect => ({ x0: r.x0 + by, x1: r.x1 - by, z0: r.z0 + by, z1: r.z1 - by });
    const { x0, x1, z0, z1 } = mixRect(inset(foot, 0.15), inset(slab, 0.12), Math.min(1, share * 8));
    this.plate.scale.set(x1 - x0, 1, z1 - z0);
    this.plate.position.set((x0 + x1) / 2, mix(PLATE_Y, ON_TOP, share), (z0 + z1) / 2);
    this.uniforms.uLid.value = share;
    plate.color.lerpColors(this.worn?.colors.plate ?? WHITE, this.worn?.colors.top ?? WHITE, share);
    plate.roughness = mix(0.6, this.materials.deck.roughness, share);
    plate.metalness = mix(0.25, 0, share);
  }

  private wear(dress: Dress): void {
    this.worn = dress;
    const { colors } = dress;
    const { deck, top, bottom, back, lens, ring, disc } = this.materials;
    for (const m of [deck, top]) m.color.copy(colors.top);
    for (const m of [bottom, back]) m.color.copy(colors.bottom);
    for (const m of [lens, this.materials.capsLock, this.materials.numLock]) m.color.copy(colors.bar);
    ring.color.copy(colors.ring);
    disc.color.copy(colors.disc);
    this.cover(this.uniforms.uLid.value);
    const ink = { badge: `#${colors.badge.getHexString()}`, logo: `#${colors.logo.getHexString()}`, bar: `#${colors.bar.getHexString()}` };
    const key = Object.values(ink).join();
    if (key === this.badgeInk) return;
    this.badgeInk = key;
    paintBadge(this.badgeTexture.image, ink);
    this.badgeTexture.needsUpdate = true;
  }

  // ── From one keyboard to another ──────────────────────────────────────────

  private change(to: Body): void {
    const from = this.body;
    const old = this.caps;
    this.setHover(null);
    this.setPart(null);
    this.held.clear();
    this.ghosts.clear();
    if (this.pointer?.mode === 'key') this.pointer = null;
    this.shown.version = -1;
    if (this.calm) {
      this.settle();
      old.mesh.visible = false;
      this.begin(to);
      return this.paint();
    }

    const was = this.flight;
    const hop = from.model.keys === to.model.keys;
    const leaving = was?.leaving ?? [];
    // Whoever changes their mind that often won't miss the first ones.
    if (leaving.length > this.sets.length - 2) leaving.shift()!.caps.mesh.visible = false;
    this.caps = this.sets.find((s) => s !== old && !leaving.some((l) => l.caps === s))!;
    this.caps.take(to);
    for (const c of [old, this.caps]) c.fly(true);
    this.caps.own.uSet.value = old.own.uSet.value;

    // Each cap comes from the one with the same name, even one that was going, and keeps its legend for now.
    leaving.push({ caps: old, at: from.model.keys.map((_, slot) => old.at(slot)), t: 0 });
    const there = new Map<string, { lot: Leaving; slot: number }>();
    for (const lot of leaving) lot.caps.body!.model.keys.forEach((k, slot) => lot.caps.get(slot, KEY.size) > 0 && there.set(k.code, { lot, slot }));
    const lamps = new Float32Array(SLOTS * 4);
    const caps = to.model.keys.map((key, slot): CapAt | null => {
      const before = there.get(key.code);
      if (!before) return null;
      const { caps, at } = before.lot;
      const body = caps.body!;
      const then = body.model.keys[before.slot];
      const now = caps.at(before.slot);
      at[before.slot] = { ...now, size: 0 };
      caps.set(before.slot, KEY.size, 0);
      for (const set of [0, 1]) {
        const read = (what: number) => caps.get(before.slot, what);
        this.caps.reads(set, slot, read(KEY.legend[set]), read(KEY.legend[set] + 1), read(KEY.back[set]), (read(KEY.stretch[set]) * then.w) / key.w);
      }
      lamps.set(body.ledData.subarray(before.slot * 4, before.slot * 4 + 4), slot * 4);
      return { ...now, wide: (now.wide * then.w) / key.w, tall: (now.tall * capHeight(then)) / capHeight(key) };
    });
    old.own.uSet.value = this.printing;

    let rims: Flight['rims'] = null;
    if (!hop || this.seen !== from || was?.rims) {
      const now = was?.rims ? between(was.rims.from, was.rims.to, this.uniforms.uMorph.value) : rimOf(this.seen.shape, this.worn.colors);
      rims = this.morph(this.seen, now, rimOf(to.shape, dressOf(this.state!.colorway).colors));
    }

    this.flight = {
      plan: hop && !rims ? HOP : MOVE,
      t: 0,
      from,
      caps,
      lamps,
      dying: [...new Set([from, this.seen])].filter((b) => b !== to).map((body) => ({ body, data: body.ledData.slice() })),
      leaving,
      dress: this.worn,
      stance: this.stance,
      lid: this.uniforms.uLid.value,
      fittings: was ? this.fitted(was) : 1,
      rims,
      back: this.seen === to,
      strips: { badge: this.strips.badge.data.slice(), edge: this.strips.edge.data.slice() },
      reprinted: false,
    };
    this.body = to;
    // Nothing has to turn into the same case.
    if (!rims && this.seen !== to) {
      this.show(to);
      to.setFittings(1);
      this.stand(this.stance);
    }
    // In place before anything draws.
    this.stepFlight(0);
  }

  /** Lets a case take its outside from two others. */
  private morph({ shape }: Body, from: Rim, to: Rim): { from: Rim; to: Rim } {
    const { at } = rimOf(shape, this.worn.colors);
    const rims = { from: resample(from, at), to: resample(to, at) };
    setMorph(shape, rims.from, rims.to);
    return rims;
  }

  /** How much of what's set into the case in view is there. */
  private fitted({ t, fittings, rims, back }: Flight): number {
    if (!rims) return 1;
    if (back) return mix(fittings, 1, coming(t));
    return this.seen === this.body ? coming(t) : fittings * going(t);
  }

  private stepFlight(dt: number): boolean {
    const f = this.flight;
    if (!f) return false;
    f.t += dt;
    const { plan, t } = f;
    const { body, caps } = this;
    const last = t >= plan.over;

    body.model.keys.forEach((_, slot) => {
      const to = rest(body, slot);
      caps.put(slot, last ? to : capAt(plan, t, across(to.x), f.caps[slot], to));
    });
    f.leaving = f.leaving.filter((lot) => {
      lot.t += dt;
      lot.at.forEach((at, slot) => lot.caps.put(slot, capGone(lot.t, across(at.x), at, CAP_Y)));
      return (lot.caps.mesh.visible = lot.t < SWAP && lot.at.some((at) => at.size > 0));
    });

    const goal = this.stanceOf(body);
    const p = last ? 1 : reshaped(t);
    if (f.rims) {
      if (t >= SWAP && this.seen !== body) {
        // Closed and halfway in shape, so nobody can tell.
        this.show(body);
        f.rims = this.morph(body, f.rims.from, rimOf(body.shape, dressOf(this.state!.colorway).colors));
      }
      this.uniforms.uMorph.value = last ? -1 : p;
      this.seen.setFittings(last ? 1 : this.fitted(f));
    }
    const s = f.stance;
    this.stand({
      slab: mixRect(s.slab, goal.slab, p),
      foot: mixRect(s.foot, goal.foot, p),
      desk: { y: mix(s.desk.y, goal.desk.y, p), slope: mix(s.desk.slope, goal.desk.slope, p) },
      far: mix(s.far, goal.far, p),
    });
    this.wear(mixDress(f.dress, dressOf(this.state!.colorway), p));
    this.cover(last || !f.rims ? 0 : f.back ? mix(f.lid, 0, p) : closed(t, f.lid));

    if (!f.reprinted && t >= REPRINT) {
      f.reprinted = true;
      // Whatever was still fading has all but got there.
      this.printing = 1 - this.printing;
      this.print(this.printing);
    }
    this.renderer.shadowMap.needsUpdate = true;
    if (last) this.settle();
    return true;
  }

  /** Whatever was on its way is there. */
  private settle(): void {
    const f = this.flight;
    if (!f) return;
    for (const lot of f.leaving) lot.caps.mesh.visible = false;
    this.uniforms.uMorph.value = -1;
    this.seen.setFittings(1);
    this.caps.fly(false);
    this.flight = null;
    // The lights and the keys take it from here.
    this.shown.version = -1;
    this.keysBusy = true;
  }

  // ── Legends ───────────────────────────────────────────────────────────────

  /** Repaints everything at once. */
  private paint(): void {
    // The other set may have them already, from before.
    if (this.printed[1 - this.printing] === this.wording()) this.printing = 1 - this.printing;
    this.print(this.printing);
    this.caps.own.uSet.value = this.printing;
    if (!this.flight) this.wear(dressOf(this.state!.colorway));
    this.redraw();
  }

  /** What a set of legends has to be painted again for. */
  private wording(): string {
    const { labels, editing, colorway, model } = this.state!;
    return JSON.stringify([model.id, colorway.id, this.font, (colorway.frontPrint || colorway.clearTops) && editing, labels?.size ? [...labels] : []]);
  }

  private print(set: number): void {
    const { labels, editing, colorway, model } = this.state!;
    model.keys.forEach((key, slot) => this.caps.reads(set, slot, key.x + key.w / 2, key.y + key.h / 2, key.y, 1));
    const wording = this.wording();
    if (this.printed[set] === wording) return;
    this.printed[set] = wording;
    this.uniforms.uPx.value.setComponent(set, pxOf(model));
    this.uniforms.uPrint.value.setComponent(set, colorway.frontPrint ? 1 : 0);
    this.uniforms.uClear.value.setComponent(set, colorway.clearTops && !editing ? 1 : 0);
    const { sheet } = this;
    if (!sheet.width) Object.assign(sheet, { width: SHEET.w, height: SHEET.h });
    paintLegends(sheet, model, colorway, this.font, labels, editing);
    this.upload(this.tops[set]);
    if (!colorway.frontPrint) return;
    paintFronts(sheet, model, this.font, labels, editing);
    this.upload(this.fronts[set]);
  }

  private upload(t: THREE.Texture): void {
    t.image = this.sheet;
    t.needsUpdate = true;
    this.renderer.initTexture(t);
  }

  /** Shows new legends in place of the old ones. */
  private fadeLegends(): void {
    if (this.printed[this.printing] === this.wording()) return;
    if (this.calm) return this.paint();
    this.printing = 1 - this.printing;
    this.print(this.printing);
  }

  // ── Frame ─────────────────────────────────────────────────────────────────

  private tick = (now: number) => {
    this.frame = 0;
    // A frame can be stamped earlier than the clock was read, and time must not run backwards.
    const gap = Math.max(0, now - this.previous);
    const dt = Math.min(0.05, gap / 1000);
    this.previous = now;
    if (!this.state || document.hidden) return;
    if (this.pace.frame(gap)) this.fit();

    let moving = this.stepFlight(dt);
    const waving = this.stepWave(dt);
    const lights = this.stepLights(dt);
    moving = this.stepKeys(dt) || moving;
    moving = this.stepCamera(dt) || moving;
    moving = this.stepRoom(dt) || moving;
    if (moving || lights || this.dirty || (this.stripsDue && now - this.drawnAt >= (this.body.sim.still && !this.state.show ? STRIPS_WAIT.alone : STRIPS_WAIT.along))) this.draw(now);
    if (moving || waving || this.stripsDue || this.playing()) this.frame = requestAnimationFrame(this.tick);
  };

  private draw(now: number): void {
    this.dirty = this.stripsDue = false;
    this.drawnAt = now;
    this.renderer.render(this.scene, this.camera);
    const { view: at } = this.state!;
    if (at === 'badge' || at === 'edge') this.events.onAnchor(this.onScreen(this.body.places[at].end));
  }

  /** Whether the lights go on changing by themselves. */
  private playing(): boolean {
    const { strips, model, show } = this.state!;
    return show !== null || !this.body.sim.still || stripsOf(model).some((id) => stripMoves(strips[id]));
  }

  /** Follows a save from left to right. Its lead is the progress, but it never jumps, and it always gets to the end. */
  private stepWave(dt: number): boolean {
    const { saving, failed } = this.state!;
    if (saving !== null && (!this.wave || this.wave.leaving)) this.wave = { at: -0.15, dusk: 0, t: 0, leaving: false, glad: false };
    const w = this.wave;
    if (!w) return false;
    w.t += dt;
    this.keysBusy = true;
    // One last picture without it.
    this.shown.version = -1;
    w.leaving = saving === null;
    if (saving !== null) {
      w.dusk = approach(w.dusk, 1, dt, 9);
      w.at += Math.min(WAVE.speed, Math.max(0, mix(-0.02, 0.94, saving) - w.at) * 7) * dt;
    } else if (failed) {
      w.dusk = approach(w.dusk, 0, dt, 7, 0.02);
      if (!w.dusk) this.wave = null;
    } else {
      if (!w.glad) w.dusk = approach(w.dusk, 1, dt, 9);
      w.at += WAVE.rush * dt * (w.glad ? 0.6 : 1);
      if (w.at > 1.2) this.wave = null;
    }
    return true;
  }

  /** How high the wave is at a place across the board, 0–1. It breathes, so waiting doesn't look like being stuck. */
  private crest(x: number): number {
    const w = this.wave;
    if (!w || (w.leaving && this.state!.failed)) return 0;
    const off = (across(x) - w.at) / WAVE.width;
    return Math.exp(-off * off) * (w.leaving ? 1 : 0.8 + 0.2 * Math.sin(w.t * 7));
  }

  /** The share of its own light a place keeps: all of it once the wave has been there. */
  private kept(x: number): number {
    const w = this.wave;
    if (!w) return 1;
    const ahead = Math.min(1, Math.max(0, (across(x) - w.at) / WAVE.width + 0.5));
    return 1 - ahead * w.dusk * (1 - WAVE.dusk);
  }

  private stepLights(dt: number): boolean {
    const { body, flight, lamp } = this;
    const { lighting, tone, show } = this.state!;
    const { sim, ledData } = body;
    if (!show && effectInfo(lighting.effect).reactive && !this.calm && !flight) {
      const ghost = this.typist.step(dt, lighting.effect);
      if (ghost !== null) {
        this.ghosts.set(ghost, 0.11);
        this.keysBusy = true;
        sim.press(ghost);
      }
    }
    const pace = this.calm ? dt * 0.3 : dt;
    // The animation is laid out for the board that is coming, and both of them have it.
    if (show) show.step(pace);
    else sim.step(pace, lighting);
    const { out: rgb, version } = show ?? sim;
    if (this.stepStrips(dt)) this.stripsDue = true;
    if (!flight && this.shown.version === version && this.shown.tone === tone && this.shown.by === show) return false;
    this.shown = { version, tone, by: show };

    let changed = false;
    for (let i = 0; i < body.model.keys.length; i++) {
      light(tone, rgb, lamp, i * 3);
      // Landing on their switches, they come on one after the other.
      const { x } = body.felt[i].position;
      const on = (flight ? rising(flight.plan, flight.t, across(x)) : 1) * this.kept(x);
      const crest = this.crest(x) * 0.85;
      for (let c = 0; c < 3; c++) {
        const v = lamp[i * 3 + c] * on * (1 - crest) + crest + (flight ? flight.lamps[i * 4 + c] * fading(flight.t) : 0);
        if (Math.abs(ledData[i * 4 + c] - v) > 0.0015) changed = true;
        ledData[i * 4 + c] = v;
      }
    }
    for (const { body: old, data } of flight?.dying ?? []) {
      if (flight!.t > SWAP) break;
      for (let i = 0; i < data.length; i++) old.ledData[i] = data[i] * fading(flight!.t);
      this.cast(old);
    }
    if (!changed) return false;
    this.cast(body);
    return true;
  }

  private cast({ ledTexture, glow, bounce }: Body): void {
    ledTexture.needsUpdate = true;
    glow.cast(this.renderer, this.camera);
    bounce.cast(this.renderer, this.camera);
  }

  private stepStrips(dt: number): boolean {
    const { flight, lamp } = this;
    const { strips, tone, lighting, model } = this.state!;
    let any = false;
    for (const id of stripsOf(model)) {
      let changed = false;
      const { sim, data, texture } = this.strips[id];
      const rgb = sim.step(this.calm ? dt * 0.3 : dt, strips[id], lighting);
      // An unlit strip is a piece of plastic: grey in the badge or its slot, smoked in the sides.
      const flat = id === 'badge' || !hasBars(model);
      if (flat) OFF.copy(this.worn.colors.bar);
      else OFF.set(SMOKE);
      const lights = flat ? 1 : 0.35 + 0.65 * (1 - this.room);
      // Those of a keyboard that goes fade out, and then the new ones come up.
      const old = flight && flight.t < SWAP ? flight.strips[id] : null;
      const share = !flight ? 1 : old ? fading(flight.t) : rising(flight.plan, flight.t, 0.8);
      for (let i = 0; i < STRIP_LEDS; i++) {
        const on = Math.min(1, Math.max(rgb[i * 3], rgb[i * 3 + 1], rgb[i * 3 + 2]) * 1.6);
        lightOnScreen(tone, rgb, lamp, i * 3);
        PLASTIC.forEach((c, n) => {
          const plastic = linear(OFF[c]) * lights;
          const now = Math.min(1, plastic * (1 - on) + lamp[i * 3 + n]);
          const v = Math.round(255 * mix(plastic, old ? old[i * 4 + n] / 255 : now, share));
          if (data[i * 4 + n] !== v) changed = true;
          data[i * 4 + n] = v;
        });
        data[i * 4 + 3] = Math.round((old ? old[i * 4 + 3] : 255 * on) * share);
      }
      if (changed) texture.needsUpdate = any = true;
    }
    return any;
  }

  /** These steps say whether there's more to come. */
  private stepKeys(dt: number): boolean {
    const { caps, body } = this;
    const { uSet } = caps.own;
    const fading = uSet.value !== this.printing;
    if (fading) uSet.value = approach(uSet.value, this.printing, dt, 14, 0.004);
    if (!this.keysBusy || this.flight) return fading;

    let moved = false;
    let busy = this.ghosts.size > 0;
    for (const [k, left] of this.ghosts) {
      if (left <= dt) this.ghosts.delete(k);
      else this.ghosts.set(k, left - dt);
    }
    const { selection, hinted } = this.state!;
    body.model.keys.forEach((key, slot) => {
      const down = this.held.has(key.index) || this.ghosts.has(key.index);
      const selected = selection.has(key.index);
      const step = (what: number, target: number, rate: number) => {
        const from = caps.get(slot, what);
        if (from === target) return false;
        const to = this.calm && what === KEY.y ? target : approach(from, target, dt, rate);
        caps.set(slot, what, to);
        if (Math.abs(to - target) > 1e-6) busy = true;
        return true;
      };
      step(KEY.hover, this.hovered === key.index || hinted.has(key.index) ? 1 : 0, 20);
      step(KEY.mark, selected ? 1 : 0, 16);
      if (!step(KEY.y, Math.fround(CAP_Y + (selected ? LIFT : 0) - TRAVEL * Math.max(down ? 1 : 0, this.calm ? 0 : this.crest(body.felt[slot].position.x))), down ? 40 : 18)) return;
      moved = true;
    });
    if (moved) this.renderer.shadowMap.needsUpdate = true;
    this.keysBusy = busy;
    return busy || fading;
  }

  private stepRoom(dt: number): boolean {
    const { dim, tint, editing, fixed, colorway } = this.state!;
    const { uTint, uGain, uTrans, uMark, uInk, uIdle, uLeak } = this.uniforms;
    if (!this.dirty && !this.flight && this.room === Number(dim) && uTint.value === tint) return false;
    const { boost, leak, translucency, colors } = this.worn;
    const room = this.calm ? Number(dim) : approach(this.room, Number(dim), dt, 5, 0.002);
    this.room = room;
    const lit = 1 - room;
    this.key.intensity = 0.1 * boost + lit * 1.75;
    this.fill.intensity = 0.08 * boost + lit * 0.3;
    this.fill.color.lerpColors(WHITE, DUSK, room);
    this.key.color.lerpColors(WHITE, DUSK, room);
    this.fill.groundColor.copy(colors.field);
    this.scene.environmentIntensity = 0.07 * boost + lit * 0.34;
    this.materials.ground.uniforms.uOpacity.value = 0.62 - lit * 0.3;
    uGain.value = 0.22 + room * 1.25;
    uTrans.value = translucency * (0.6 + 0.6 * room);
    uTint.value = approach(uTint.value, tint, dt, 6, 0.002);
    uMark.value.set(dim || colorway.dark ? '#ffffff' : '#062a5c');
    // 0: lit by the LEDs. 1: dark ink, in daylight. 2: white or dark, whichever shows.
    // Painting shows colours, so there the legends stay lit, with a floor for the unlit ones.
    const glowing = fixed && colorway.frontPrint;
    uInk.value = !editing ? 0 : !dim ? 1 : glowing ? 0 : 2;
    uIdle.value = glowing && dim ? 0.3 : 0;
    uLeak.value = leak;
    this.materials.pool.uniforms.uGain.value = (0.05 + 0.42 * room) * leak;
    this.materials.spill.uniforms.uGain.value = 0.25 + 0.6 * room;
    return room !== Number(dim) || uTint.value !== tint;
  }

  private stepCamera(dt: number): boolean {
    const state = this.state!;
    const target = this.poseOf(state);
    if (this.toward) {
      const next = this.poseOf({ ...state, view: this.toward.view });
      for (const axis of AXES) target[axis] = mix(target[axis], next[axis], this.toward.part);
    }
    let moving = false;

    // Sprung, so the board arrives with a little weight behind it.
    for (const axis of AXES) {
      const off = target[axis] - this.pose[axis];
      if (this.calm || rested(off, this.velocity[axis])) {
        this.pose[axis] = target[axis];
        this.velocity[axis] = 0;
        continue;
      }
      moving = true;
      this.velocity[axis] += (off * 34 - this.velocity[axis] * 9) * dt;
      this.pose[axis] += this.velocity[axis] * dt;
    }
    moving = this.stepLean(dt) || moving;
    for (const side of ['top', 'right', 'bottom', 'left'] as const) {
      const to = state.insets[side];
      this.insets[side] = this.calm ? to : approach(this.insets[side], to, dt, 5, 0.05);
      if (this.insets[side] !== to) moving = true;
    }
    if (moving || this.dirty) this.aim();
    return moving;
  }

  /** Pulls against the spring, and snaps back with a little give. */
  private stepLean(dt: number): boolean {
    let moving = false;
    for (const axis of ['yaw', 'pitch'] as const) {
      if (this.calm || rested(this.pull[axis] - this.lean[axis], this.swing[axis])) {
        this.lean[axis] = this.pull[axis];
        this.swing[axis] = 0;
        continue;
      }
      moving = true;
      // Two short steps, because a stiff spring overshoots at low frame rates.
      for (let i = 0; i < 2; i++) {
        this.swing[axis] += ((this.pull[axis] - this.lean[axis]) * ANCHOR - this.swing[axis] * DAMPING) * (dt / 2);
        this.lean[axis] += this.swing[axis] * (dt / 2);
      }
    }
    return moving;
  }

  /** Turns the camera around the middle of the board. */
  private aim(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h || !this.state) return;
    const { top, right, bottom, left } = this.insets;
    const cam = this.camera;
    if (!this.flight) this.stance = this.stanceOf(this.body);
    const facing = view(this.pose.yaw + this.lean.yaw, THREE.MathUtils.clamp(this.pose.pitch + this.lean.pitch, 0.1, 1.54));
    const at = new THREE.Vector3(this.pose.x, 0, this.pose.z).add(MIDDLE);
    cam.position.copy(at).addScaledVector(facing.toward, this.stance.far * this.pose.near);
    cam.lookAt(at);
    // Slides the picture, not the camera, so the board stays centred in the free space.
    cam.setViewOffset(w, h, (right - left) / 2 - this.pose.aside * h, (bottom - top) / 2 - this.pose.drop * h, w, h);
    cam.updateMatrixWorld();
  }

  /** As close as every view of a whole board that size allows. It depends on the window, never on the view. */
  private distance({ x0, x1, z0, z1 }: Rect): number {
    const { clientWidth: w, clientHeight: h } = this.canvas;
    const { top, right, bottom, left } = this.insets;
    const halfW = Math.max(30, (w - left - right) / 2);
    const halfH = Math.max(30, (h - top - bottom) / 2);
    const focal = h / 2 / Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const c = new THREE.Vector3();
    let far = 0;
    for (const { toward, sideways, upward } of WHOLE) {
      for (const x of [x0, x1]) {
        for (const y of [-1.1, 0.5]) {
          for (const z of [z0 - 0.25, z1 + 0.25]) {
            c.set(x, y, z).sub(MIDDLE);
            const off = Math.max(Math.abs(c.dot(sideways)) / halfW, Math.abs(c.dot(upward)) / halfH);
            far = Math.max(far, off * focal + c.dot(toward));
          }
        }
      }
    }
    return far;
  }

  private fit(): void {
    const w = this.canvas.clientWidth;
    const h = this.canvas.clientHeight;
    if (!w || !h || !this.state || this.resting) return;
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2) * this.pace.share);
    this.renderer.setSize(w, h, false);
    // The same view as if the canvas ended with its stage.
    this.camera.fov = THREE.MathUtils.radToDeg(2 * Math.atan((Math.tan(THREE.MathUtils.degToRad(FOV / 2)) * h) / Math.max(1, h - UNDER)));
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.shadowMap.needsUpdate = true;
    this.aim();
    // A resized canvas is empty until it's drawn.
    if (this.drawnAt) this.renderer.render(this.scene, this.camera);
    this.redraw();
  }

  // ── Pointer ───────────────────────────────────────────────────────────────

  private pick(e: PointerEvent | MouseEvent): number | null {
    if (this.flight || !this.state) return null;
    const { felt } = this.body;
    felt.forEach((mesh, slot) => {
      const y = this.caps.get(slot, KEY.y);
      if (mesh.position.y === y) return;
      mesh.position.y = y;
      mesh.updateMatrixWorld();
    });
    const r = this.canvas.getBoundingClientRect();
    const at = new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2);
    this.raycaster.setFromCamera(at, this.camera);
    const hit = this.raycaster.intersectObjects(felt, false)[0];
    return hit ? (hit.object.userData.index as number) : null;
  }

  /** Which light is there. The side bars hide under the case, so the desk they shine on counts too. */
  private partAt(e: PointerEvent): Part | null {
    if (this.flight) return null;
    if (this.pick(e) !== null) return 'keys';
    const at = new THREE.Vector3();
    const { ray } = this.raycaster;
    const { places, shape, model, meshes } = this.body;
    const [flat, reach] = model.slot
      ? [stripsOf(model)[0], { x: 0.3, z: model.slot.h / 2 + 0.15 }]
      : model.badge
        ? (['badge', { x: BADGE.w / 2, z: 0.32 }] as const)
        : [null, { x: 0, z: 0 }];
    if (flat) {
      const near = places[flat].at;
      if (ray.intersectPlane(TOP, at) && Math.abs(at.x - near.x) < reach.x && Math.abs(at.z - near.z) < reach.z) return flat;
    }
    if (!hasBars(model)) return null;
    // Most of the way it's plain that nothing out there is hit, whatever the height.
    const side = shape.x1 - model.width / 2;
    const out = (y: number) => Math.abs(ray.origin.x + (ray.direction.x * (y - ray.origin.y)) / ray.direction.y);
    if (Math.max(out(0.6), out(-3)) < side - 0.1) return null;
    const hit = this.raycaster.intersectObjects([...meshes, this.plate], false)[0]?.point ?? ray.intersectPlane(FLOOR, at);
    const outside = hit ? Math.abs(hit.x) - side : -1;
    return hit && outside > -0.1 && outside < 2.4 && Math.abs(hit.z - places.edge.at.z) < 3 ? 'edge' : null;
  }

  private setPart(part: Part | null, e?: PointerEvent): void {
    if (part === null && this.part === null) return;
    this.part = part;
    const r = this.canvas.getBoundingClientRect();
    this.events.onPartHover(part, e ? [e.clientX - r.left, e.clientY - r.top] : [0, 0]);
  }

  private onPointerDown = (e: PointerEvent) => {
    if (e.button !== 0) return;
    this.click = { x: e.clientX, y: e.clientY };
    this.setPart(null);
    this.canvas.setPointerCapture(e.pointerId);
    const key = this.pick(e);
    this.pointer = { mode: 'key', x: e.clientX, y: e.clientY, last: key };
    if (key === null) return this.state!.fixed ? undefined : this.grab(e);
    this.press(key, true);
    this.events.onKeyDown(key, e.shiftKey || e.metaKey || e.ctrlKey);
  };

  private onPointerMove = (e: PointerEvent) => {
    const held = this.pointer;
    if (this.click && Math.hypot(e.clientX - this.click.x, e.clientY - this.click.y) > SLIP) this.click = null;
    if (held?.mode === 'lean') return this.drag(e);
    if (held && !this.state!.editing) {
      // Keys do nothing here when dragged over, so the whole board is a handle.
      if (Math.hypot(e.clientX - held.x, e.clientY - held.y) > SLIP) this.grab(e);
      return;
    }
    if (!held && !this.state!.editing && e.pointerType === 'mouse') this.setPart(this.partAt(e), e);
    const key = this.pick(e);
    this.setHover(e.pointerType === 'mouse' ? key : null);
    if (held && key !== null && key !== held.last) {
      if (held.last !== null) this.press(held.last, false);
      held.last = key;
      this.press(key, true);
      this.events.onKeyEnter(key);
    }
  };

  private onPointerUp = (e: PointerEvent) => {
    const part = this.click && e.type === 'pointerup' && !this.state!.editing ? this.partAt(e) : null;
    this.click = null;
    if (part) this.events.onPart(part);
    if (this.pointer?.mode === 'key') this.letGoOfKey();
    this.pull = { yaw: 0, pitch: 0 };
    this.pointer = null;
    this.redraw();
  };

  private letGoOfKey(): void {
    if (this.pointer?.last == null) return;
    this.press(this.pointer.last, false);
    this.events.onKeyUp();
  }

  private grab(e: PointerEvent): void {
    this.letGoOfKey();
    this.setHover(null);
    this.pointer = { mode: 'lean', x: e.clientX, y: e.clientY, last: null };
  }

  private drag(e: PointerEvent): void {
    const { x, y } = this.pointer!;
    const give = (pixels: number, most: number) => (most * pixels) / (STIFF + Math.abs(pixels));
    this.pull = { yaw: give(x - e.clientX, LEAN.yaw), pitch: give(e.clientY - y, LEAN.pitch) };
    this.redraw();
  }

  private onPointerLeave = () => {
    this.setHover(null);
    this.setPart(null);
  };

  /** The hand only shows where the board can be taken hold of. */
  private point(): void {
    const { fixed, editing } = this.state!;
    this.canvas.style.cursor = this.hovered !== null && editing ? (fixed ? 'crosshair' : 'pointer') : fixed ? 'default' : '';
  }

  private setHover(key: number | null): void {
    if (key === this.hovered) return;
    this.hovered = key;
    this.point();
    this.events.onHover(key, key === null ? [0, 0] : this.above(key));
    this.redraw();
  }
}

/** Its LEDs, and room for them. */
function stripLight() {
  const data = new Uint8Array(STRIP_LEDS * 4);
  const texture = new THREE.DataTexture(data, STRIP_LEDS, 1);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.minFilter = texture.magFilter = THREE.LinearFilter;
  return { sim: new StripSim(), data, texture };
}

const OFF = new THREE.Color();
const PLASTIC = ['r', 'g', 'b'] as const;
const WHITE = new THREE.Color('#ffffff');
const linear = (v: number) => Math.pow(v, 1 / 2.2);

/** The directions of a camera looking at the board from an angle. */
function view(yaw: number, pitch: number) {
  const toward = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
  const sideways = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
  return { toward, sideways, upward: new THREE.Vector3().crossVectors(toward, sideways) };
}

/** Eases toward `to`, and lands on it once it's `near` enough. */
function approach(from: number, to: number, dt: number, rate: number, near = 0.0004): number {
  const v = from + (to - from) * (1 - Math.exp(-rate * dt));
  return Math.abs(v - to) < near ? to : v;
}

/** Whether a spring is so close to its end, and so slow, that nobody sees it move. */
const rested = (off: number, speed: number) => Math.abs(off) < 0.0002 && Math.abs(speed) < 0.002;

/** Every view that shows the whole board. */
const WHOLE = [...Object.values(POSES), ...Object.values(FRONT_POSES)].map(({ yaw, pitch }) => view(yaw, pitch));
