// Background: 3D toast cards that keep arriving around the hero like live notifications:
// spring in, buzz, ping, hold, then leave. Toasts fired in the playground arrive here too.
import * as THREE from "three";

const canvas = document.getElementById("scene");
const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
} catch {
  canvas.remove(); // No WebGL: the page still works without the backdrop.
  throw new Error("WebGL unavailable");
}
renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;

const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(35, 1, 0.1, 100);
camera.position.set(0, 0, 18);
scene.add(new THREE.HemisphereLight(0xffffff, 0xcfc6b4, 2));
const key = new THREE.DirectionalLight(0xffffff, 2.4);
key.position.set(-4, 6, 10);
scene.add(key);

// Same signal colours and icon paths as tastie itself.
const signal = { success: "#268157", error: "#be354a", warning: "#a8620a", info: "#3563c9", loading: "#696969" };
const iconPath = { success: "m5 12 4 4L19 6", error: "M12 6v6m0 4v1", warning: "M12 6v6m0 4v1", info: "M12 11v6m0-10v.5", loading: "M12 6v6l4 2M3 12a9 9 0 1 0 18 0a9 9 0 1 0-18 0" };
const messages = [
  ["success", "Saved"], ["error", "Declined"], ["info", "3 new"], ["warning", "Low space"],
  ["success", "Uploaded"], ["loading", "Syncing"], ["success", "Restored"], ["info", "Sent"],
];
// Spots beside the headline and above the browser, as fractions of the half-width/height.
const slots = [[-0.82, 0.62], [-0.64, 0.18], [-0.9, -0.2], [0.66, 0.5], [0.88, 0.08], [0.72, -0.28]];

const H = 0.62; // Card height in world units.
const ENTER = 0.6, HOLD = 3.6, LEAVE = 0.45;

function drawFace(kind, title) {
  const ch = 128, pad = 22, dot = 84;
  const font = "600 46px Geist, system-ui, sans-serif";
  const measure = document.createElement("canvas").getContext("2d");
  measure.font = font;
  const cw = Math.ceil(pad + dot + 22 + measure.measureText(title).width + 44);
  const c = document.createElement("canvas");
  c.width = cw; c.height = ch;
  const g = c.getContext("2d");
  g.fillStyle = "#1b1b1b";
  g.beginPath(); g.roundRect(0, 0, cw, ch, ch / 2); g.fill();
  g.fillStyle = signal[kind];
  g.beginPath(); g.arc(pad + dot / 2, ch / 2, dot / 2, 0, Math.PI * 2); g.fill();
  g.save();
  g.translate(pad + dot / 2 - 24, ch / 2 - 24); g.scale(2, 2);
  g.strokeStyle = "#fff"; g.lineWidth = 2; g.lineCap = g.lineJoin = "round";
  g.stroke(new Path2D(iconPath[kind]));
  g.restore();
  g.fillStyle = "#fff"; g.font = font; g.textBaseline = "middle";
  g.fillText(title, pad + dot + 22, ch / 2 + 2);
  const texture = new THREE.CanvasTexture(c);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.anisotropy = renderer.capabilities.getMaxAnisotropy();
  return { texture, width: (cw / ch) * H, iconX: (pad + dot / 2) / ch * H };
}

function pillShape(w, h) {
  const s = new THREE.Shape(), r = h / 2;
  s.moveTo(-w / 2 + r, -r);
  s.lineTo(w / 2 - r, -r);
  s.absarc(w / 2 - r, 0, r, -Math.PI / 2, Math.PI / 2);
  s.lineTo(-w / 2 + r, r);
  s.absarc(-w / 2 + r, 0, r, Math.PI / 2, Math.PI * 1.5);
  return s;
}

function makeCard([kind, title]) {
  const { texture, width, iconX } = drawFace(kind, title);
  const depth = 0.1;
  const body = new THREE.Mesh(
    new THREE.ExtrudeGeometry(pillShape(width, H), { depth, bevelEnabled: true, bevelThickness: 0.03, bevelSize: 0.03, bevelSegments: 4, curveSegments: 24 }),
    new THREE.MeshPhysicalMaterial({ color: 0x1b1b1b, roughness: 0.35, clearcoat: 0.8, clearcoatRoughness: 0.25, transparent: true }));
  body.position.z = -depth / 2;
  const face = new THREE.Mesh(new THREE.PlaneGeometry(width, H), new THREE.MeshBasicMaterial({ map: texture, transparent: true }));
  face.position.z = depth / 2 + 0.035;
  // The "ping": a ring that expands from the icon as the card arrives.
  const ring = new THREE.Mesh(new THREE.RingGeometry(0.25, 0.29, 48), new THREE.MeshBasicMaterial({ color: signal[kind], transparent: true, opacity: 0, depthWrite: false }));
  ring.position.set(-width / 2 + iconX, 0, depth / 2 + 0.04);
  const group = new THREE.Group();
  group.add(body, face, ring);
  group.visible = false;
  scene.add(group);
  return { kind, group, body, face, ring, born: -Infinity, slot: 0, phase: Math.random() * 6.28 };
}

let cards = [];
let hw = 1, hh = 1;
function layout() {
  renderer.setSize(innerWidth, innerHeight, false);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  hh = camera.position.z * Math.tan(THREE.MathUtils.degToRad(camera.fov / 2));
  hw = hh * camera.aspect;
}
layout();
addEventListener("resize", layout);

const clock = new THREE.Clock();
const live = c => clock.elapsedTime - c.born < ENTER + HOLD + LEAVE;
const pick = list => list[Math.floor(Math.random() * list.length)];

// A live card notifies again in place; an idle one takes a free slot.
function spawn(card = pick(cards.filter(c => !live(c)))) {
  if (!card) return;
  if (!live(card)) {
    const free = slots.map((_, i) => i).filter(i => !cards.some(c => live(c) && c.slot === i));
    if (!free.length) return;
    card.slot = pick(free);
  }
  card.born = clock.elapsedTime;
}

addEventListener("tastie:fire", e => {
  const match = pick(cards.filter(c => signal[c.kind] === e.detail.color));
  if (match) spawn(match);
});

const pointer = { x: 0, y: 0 };
addEventListener("pointermove", e => {
  pointer.x = e.clientX / innerWidth - 0.5;
  pointer.y = e.clientY / innerHeight - 0.5;
}, { passive: true });

let visible = true;
new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; }).observe(document.querySelector(".hero"));

// Damped spring from 0 to 1 with a small overshoot.
const spring = a => 1 - Math.exp(-7 * a) * Math.cos(11 * a);
let nextSpawn = 0.4;

function frame() {
  requestAnimationFrame(frame);
  clock.getDelta();
  if (!visible || document.hidden || !canvas.offsetWidth) return; // offsetWidth 0: hidden on small screens.
  const t = clock.elapsedTime;
  if (t > nextSpawn) {
    spawn();
    nextSpawn = t + 0.9 + Math.random() * 1.1;
  }
  for (const c of cards) {
    const a = t - c.born;
    c.group.visible = live(c);
    if (!c.group.visible) continue;
    const [fx, fy] = slots[c.slot];
    const s = reduced ? 1 : spring(Math.min(a / ENTER, 1) * 1.6);
    const out = Math.max(0, (a - ENTER - HOLD) / LEAVE);
    const opacity = Math.min(1, a / 0.18) * (1 - out);
    // Drops in from slightly above, like a toast, and lifts away when it leaves.
    c.group.position.set(fx * hw, fy * hh + (1 - s) * 0.5 + out * 0.35 + Math.sin(t * 0.8 + c.phase) * 0.06, -1.5);
    c.group.scale.setScalar((0.72 + 0.28 * s) * (1 - out * 0.08));
    // A short buzz right after it lands, then it settles.
    const buzz = reduced ? 0 : Math.sin(a * 60) * 0.07 * Math.max(0, 1 - Math.abs(a - 0.35) / 0.2);
    c.group.rotation.set(0.05, -Math.sign(fx) * 0.3 + pointer.x * 0.2, buzz);
    c.body.material.opacity = c.face.material.opacity = opacity;
    const ping = reduced ? 1 : Math.min(1, Math.max(0, (a - 0.15) / 0.9));
    c.ring.scale.setScalar(1 + ping * 1.8);
    c.ring.material.opacity = ping < 1 ? 0.6 * (1 - ping) : 0;
  }
  camera.position.x += (pointer.x * 1.2 - camera.position.x) * 0.04;
  camera.position.y += (-pointer.y * 0.8 - camera.position.y) * 0.04;
  camera.lookAt(0, 0, -3);
  renderer.render(scene, camera);
}

// Card text uses Geist, so wait for it before drawing the faces.
document.fonts.load("600 46px Geist").catch(() => {}).then(() => {
  cards = messages.map(makeCard);
  frame();
  canvas.classList.add("is-ready");
});
