import * as THREE from "./vendor/three.module.js";

const PARTICLE_COUNT = 42000;
const RIBBON_COUNT = 0;
const WORLD_SCALE = 8.2;
const SHAPES_PER_PAGE = 5;
const PARTICLE_LOOK_PROMPT =
  "pure black background, real-time interactive 3D luminous stardust particle system, mythic Shan Hai Jing creature silhouette formed only by thousands of tiny neon dust points, dense bright speckles with white-hot highlights, sparse dissolving edge dust, no solid fill, image-color reconstruction from uploaded 2D picture, particles expand when both hands open and gather when both hands close, left-hand finger gesture 1-5 switches creature form, no mesh, no wireframe, cinematic high contrast";
const SHAPES = [
  { id: "dragon", name: "龙", color: "#00d8ff", image: "./assets/dragon.jpg", exclude: [[0, 0, 0.18, 0.18], [0.86, 0, 1, 0.5]], prompt: "龙形态：青蓝霓虹星尘，盘旋龙身、龙角、龙爪和尾端都由高亮尘点显形。" },
  { id: "phoenix", name: "凤凰", color: "#ff8a00", image: "./assets/phoenix.jpg", exclude: [[0, 0, 0.2, 0.2], [0.88, 0, 1, 0.5]], prompt: "凤凰形态：橙金火焰星尘，羽翼和长尾由粒子羽流构成，核心白热发光。" },
  { id: "qilin", name: "麒麟", color: "#39ff14", image: "./assets/qilin.jpg", exclude: [[0, 0, 0.2, 0.2], [0, 0.62, 0.13, 1], [0.88, 0, 1, 0.48]], prompt: "麒麟形态：荧绿色星尘兽身，鬃毛、角、腿部和尾焰用密集亮点勾勒。" },
  { id: "baize", name: "白泽", color: "#8c68ff", image: "./assets/baize.jpg", exclude: [[0, 0, 0.2, 0.2], [0.88, 0, 1, 0.54]], prompt: "白泽形态：紫白霓虹星尘，翼形鬃毛和卷尾呈高光粒子云，边缘轻微飘散。" },
  { id: "nineTailedFox", name: "九尾狐", color: "#ff1fc8", image: "./assets/nine-tailed-fox.jpg", scale: 1.14, exclude: [[0, 0, 1, 0.12], [0, 0.66, 0.23, 1], [0.93, 0, 1, 0.58]], prompt: "九尾狐形态：玫粉霓虹星尘，九尾呈扇形粒子云，狐身剪影由高密微光组成。" },
  { id: "agumon", name: "亚古兽", color: "#ff9a18", image: "./assets/agumon.png", scale: 1.04, prompt: "亚古兽形态：橙金星尘小恐龙，头部、利爪、张开的嘴和短尾用密集暖色粒子显形。" },
  { id: "gabumon", name: "加布兽", color: "#4aa3ff", image: "./assets/gabumon.png", scale: 1.04, prompt: "加布兽形态：蓝白星尘兽影，独角、长耳、条纹皮毛和爪部由冷蓝高光粒子勾勒。" },
  { id: "biyomon", name: "比丘兽", color: "#ff67b3", image: "./assets/biyomon.png", scale: 1.08, prompt: "比丘兽形态：粉色霓虹鸟形星尘，卷羽、尖喙、翅膀和爪尖形成明亮粒子轮廓。" },
  { id: "gatomon", name: "迪路兽", color: "#f4f7ff", image: "./assets/gatomon.png", scale: 1.08, prompt: "迪路兽形态：白紫月光星尘猫影，长耳、尾环、手套爪和面部高光以清冷粒子显形。" },
  { id: "tentomon", name: "甲虫兽", color: "#ff4038", image: "./assets/tentomon.png", scale: 1.1, prompt: "甲虫兽形态：红橙星尘甲虫，甲壳、触角、复眼和多足剪影用炽热粒子聚拢。" },
];

const canvas = document.querySelector("#stage");
const video = document.querySelector("#camera");
const handCanvas = document.querySelector("#handCanvas");
const handCtx = handCanvas.getContext("2d");
const shapeName = document.querySelector("#shapeName");
const gestureState = document.querySelector("#gestureState");
const spreadValue = document.querySelector("#spreadValue");
const particleCount = document.querySelector("#particleCount");
const cameraButton = document.querySelector("#cameraButton");
const imageInput = document.querySelector("#imageInput");
const shapeList = document.querySelector("#shapeList");
const promptText = document.querySelector("#promptText");
const bootStatus = document.querySelector("#bootStatus");
const pageIndicator = document.querySelector("#pageIndicator");
const pagePrev = document.querySelector("#pagePrev");
const pageNext = document.querySelector("#pageNext");

particleCount.textContent = PARTICLE_COUNT.toLocaleString("zh-CN");

let renderer;
let scene;
let camera;
let points;
let ribbonLines;
let clock;
let activeShape = 0;
let activePage = 0;
let targetSpread = 0;
let smoothSpread = 0;
let lastGestureSwitch = 0;
let pendingShapeGesture = 0;
let pendingShapeFrames = 0;
let leftSwipeStartX = null;
let leftSwipeStartTime = 0;
let lastPageSwitch = 0;
let cameraController = null;
let hands = null;
let shapeRequestId = 0;
let hasParticleTargets = false;
let morphStartTime = 0;
const MORPH_DURATION = 980;

const basePositions = new Float32Array(PARTICLE_COUNT * 3);
const morphStartPositions = new Float32Array(PARTICLE_COUNT * 3);
const targetPositions = new Float32Array(PARTICLE_COUNT * 3);
const scatterPositions = new Float32Array(PARTICLE_COUNT * 3);
const fromColors = new Float32Array(PARTICLE_COUNT * 3);
const colors = new Float32Array(PARTICLE_COUNT * 3);
const twinkles = new Float32Array(PARTICLE_COUNT);
const energies = new Float32Array(PARTICLE_COUNT);
const ribbonPositions = new Float32Array(RIBBON_COUNT * 2 * 3);
const ribbonColors = new Float32Array(RIBBON_COUNT * 2 * 3);
const templateCache = new Map();

const vertexShader = `
  attribute float aTwinkle;
  attribute float aEnergy;
  attribute vec3 aMorphStart;
  attribute vec3 aScatter;
  attribute vec3 aFromColor;
  uniform float uTime;
  uniform float uSpread;
  uniform float uMorph;
  varying vec3 vColor;
  varying float vPulse;
  varying float vEnergy;

  void main() {
    float dissolve = smoothstep(0.0, 0.34, uMorph);
    float reform = smoothstep(0.44, 1.0, uMorph);
    float burst = sin(uMorph * 3.1415926);
    vColor = mix(aFromColor, color, reform);
    vEnergy = aEnergy;
    vec3 dustCloud = mix(aMorphStart, aScatter, dissolve);
    vec3 formed = mix(dustCloud, position, reform);
    vec3 p = mix(formed, aScatter, uSpread);
    p.xy += normalize(aScatter.xy + vec2(0.001)) * burst * (0.22 + aEnergy * 0.28);
    p.z += sin(aTwinkle * 19.73 + uTime * 0.7) * burst * 0.42;
    float wave = sin(uTime * 2.25 + aTwinkle * 6.2831 + p.y * 2.1) * 0.5 + 0.5;
    vPulse = mix(0.52, 1.48, wave);
    p.xy += normalize(p.xy + vec2(0.001)) * sin(uTime * 1.15 + aTwinkle * 19.0) * (0.024 + aEnergy * 0.052 + uSpread * 0.08);
    p.z += sin(uTime * 0.9 + aTwinkle * 14.0) * (0.08 + aEnergy * 0.08 + uSpread * 0.12);
    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_PointSize = (0.72 + 1.18 * vPulse + aEnergy * 2.35 + uSpread * 1.4) * (20.0 / -mvPosition.z);
    gl_Position = projectionMatrix * mvPosition;
  }
`;

const fragmentShader = `
  varying vec3 vColor;
  varying float vPulse;
  varying float vEnergy;

  void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    float core = smoothstep(0.075, 0.0, d);
    float halo = smoothstep(0.38, 0.0, d) * (0.16 + vEnergy * 0.18);
    float outer = smoothstep(0.5, 0.24, d) * (0.04 + vEnergy * 0.1);
    float alpha = (core + halo + outer) * (0.48 + vEnergy * 0.3);
    vec3 tintHot = min(vec3(1.0), vColor * 1.28);
    vec3 hot = mix(vColor, tintHot, core * (0.34 + vEnergy * 0.24));
    vec3 glow = hot * (0.96 + vPulse * 0.32 + vEnergy * 0.58) + vColor * (halo + outer) * 1.08;
    gl_FragColor = vec4(glow, alpha);
  }
`;

init();

function init() {
  scene = new THREE.Scene();
  camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.1, 80);
  camera.position.set(0, 0.15, 12.5);

  renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: true,
    alpha: false,
    powerPreference: "high-performance",
  });
  renderer.setClearColor(0x000000, 1);
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.5));
  renderer.setSize(window.innerWidth, window.innerHeight);
  renderer.outputColorSpace = THREE.SRGBColorSpace;

  clock = new THREE.Clock();
  buildShapeControls();
  resetScatter();
  buildParticles();
  buildRibbons();
  setShape(0);
  wireEvents();
  animate();
}

function buildShapeControls() {
  shapeList.innerHTML = "";
  const pageShapes = getPageShapes(activePage);
  pageIndicator.textContent = `第 ${activePage + 1} / ${getPageCount()} 页`;
  pagePrev.disabled = activePage === 0;
  pageNext.disabled = activePage >= getPageCount() - 1;
  pageShapes.forEach((shape, pageIndex) => {
    const index = activePage * SHAPES_PER_PAGE + pageIndex;
    const button = document.createElement("button");
    button.className = "shape-item";
    button.type = "button";
    button.style.setProperty("--shape-color", shape.color);
    button.innerHTML = `<span>${pageIndex + 1}</span><i aria-hidden="true"></i>${shape.name}`;
    button.addEventListener("click", () => setShape(index));
    shapeList.append(button);
  });
}

function getPageCount() {
  return Math.max(1, Math.ceil(SHAPES.length / SHAPES_PER_PAGE));
}

function getPageShapes(page) {
  const start = page * SHAPES_PER_PAGE;
  return SHAPES.slice(start, start + SHAPES_PER_PAGE);
}

function setPage(page) {
  const nextPage = THREE.MathUtils.clamp(page, 0, getPageCount() - 1);
  if (nextPage === activePage) return;
  activePage = nextPage;
  pendingShapeGesture = 0;
  pendingShapeFrames = 0;
  buildShapeControls();
  updateActiveShapeControl();
  gestureState.textContent = `第 ${activePage + 1} 页`;
}

function updateActiveShapeControl() {
  [...shapeList.children].forEach((child, pageIndex) => {
    const absoluteIndex = activePage * SHAPES_PER_PAGE + pageIndex;
    child.classList.toggle("active", absoluteIndex === activeShape);
  });
}

function buildParticles() {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(targetPositions, 3));
  geometry.setAttribute("aMorphStart", new THREE.BufferAttribute(morphStartPositions, 3));
  geometry.setAttribute("aScatter", new THREE.BufferAttribute(scatterPositions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geometry.setAttribute("aFromColor", new THREE.BufferAttribute(fromColors, 3));
  geometry.setAttribute("aTwinkle", new THREE.BufferAttribute(twinkles, 1));
  geometry.setAttribute("aEnergy", new THREE.BufferAttribute(energies, 1));

  const material = new THREE.ShaderMaterial({
    vertexShader,
    fragmentShader,
    transparent: true,
    depthWrite: false,
    blending: THREE.NormalBlending,
    vertexColors: true,
    uniforms: {
      uTime: { value: 0 },
      uSpread: { value: 0 },
      uMorph: { value: 1 },
    },
  });

  points = new THREE.Points(geometry, material);
  scene.add(points);
}

function buildRibbons() {
  if (RIBBON_COUNT === 0) {
    return;
  }

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(ribbonPositions, 3));
  geometry.setAttribute("color", new THREE.BufferAttribute(ribbonColors, 3));

  const material = new THREE.LineBasicMaterial({
    vertexColors: true,
    transparent: true,
    opacity: 0.12,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });

  ribbonLines = new THREE.LineSegments(geometry, material);
  scene.add(ribbonLines);
}

function wireEvents() {
  window.addEventListener("resize", resize);
  window.addEventListener("keydown", (event) => {
    const index = Number.parseInt(event.key, 10) - 1;
    if (index >= 0 && index < SHAPES_PER_PAGE) {
      const absoluteIndex = activePage * SHAPES_PER_PAGE + index;
      if (absoluteIndex < SHAPES.length) setShape(absoluteIndex);
    } else if (event.key === "ArrowLeft") {
      setPage(activePage - 1);
    } else if (event.key === "ArrowRight") {
      setPage(activePage + 1);
    }
  });
  cameraButton.addEventListener("click", startCamera);
  imageInput.addEventListener("change", handleImageUpload);
  pagePrev.addEventListener("click", () => setPage(activePage - 1));
  pageNext.addEventListener("click", () => setPage(activePage + 1));
}

function resize() {
  camera.aspect = window.innerWidth / window.innerHeight;
  camera.updateProjectionMatrix();
  renderer.setSize(window.innerWidth, window.innerHeight);
}

function resetScatter() {
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const r = 3.6 + Math.pow(Math.random(), 0.62) * 9.4;
    const theta = Math.random() * Math.PI * 2;
    const phi = Math.acos(Math.random() * 2 - 1);
    scatterPositions[i * 3] = Math.sin(phi) * Math.cos(theta) * r;
    scatterPositions[i * 3 + 1] = Math.sin(phi) * Math.sin(theta) * r;
    scatterPositions[i * 3 + 2] = Math.cos(phi) * r * 0.62;
    twinkles[i] = Math.random();
  }
}

function setShape(index) {
  const requestId = ++shapeRequestId;
  activeShape = index;
  activePage = Math.floor(index / SHAPES_PER_PAGE);
  shapeName.textContent = SHAPES[index].name;
  promptText.textContent = `${PARTICLE_LOOK_PROMPT} ${SHAPES[index].prompt}`;
  buildShapeControls();
  updateActiveShapeControl();

  if (hasParticleTargets) {
    showTransitionCloud(SHAPES[index].color);
  } else if (bootStatus) {
    bootStatus.classList.remove("hidden");
    bootStatus.textContent = "正在生成星尘...";
  }

  loadTemplateShape(SHAPES[index])
    .then((shape) => {
      if (requestId === shapeRequestId) {
        writeTargets(shape.points, shape.colors);
      }
    })
    .catch((error) => {
      console.error(error);
      if (requestId === shapeRequestId) {
        const fallbackShape = tintShape(createCreatureShape(SHAPES[index].id), SHAPES[index].color);
        writeTargets(fallbackShape.points, fallbackShape.colors);
        bootStatus?.classList.add("hidden");
      }
    });
}

function writeTargets(pointsData, colorData) {
  if (!pointsData.length || !colorData.length) {
    return;
  }

  if (hasParticleTargets) {
    resetScatter();
    morphStartPositions.set(scatterPositions);
    morphStartTime = performance.now();
    points.material.uniforms.uMorph.value = 0;
  }

  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const p = pointsData[i % pointsData.length];
    const jitter = 0.018 + (1 - (p.energy ?? 0.42)) * 0.032;
    targetPositions[i * 3] = p.x + (Math.random() - 0.5) * jitter;
    targetPositions[i * 3 + 1] = p.y + (Math.random() - 0.5) * jitter;
    targetPositions[i * 3 + 2] = p.z + (Math.random() - 0.5) * 0.22;

    const c = intensifyParticleColor(colorData[i % colorData.length]);
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;
    energies[i] = p.energy ?? 0.42;
  }

  if (!hasParticleTargets) {
    morphStartPositions.set(targetPositions);
    hasParticleTargets = true;
    points.material.uniforms.uMorph.value = 1;
  }

  fromColors.set(colors);

  if (points?.geometry) {
    points.geometry.attributes.position.needsUpdate = true;
    points.geometry.attributes.aMorphStart.needsUpdate = true;
    points.geometry.attributes.aScatter.needsUpdate = true;
    points.geometry.attributes.color.needsUpdate = true;
    points.geometry.attributes.aFromColor.needsUpdate = true;
    points.geometry.attributes.aEnergy.needsUpdate = true;
  }

  bootStatus?.classList.add("hidden");
}

function showTransitionCloud(tintHex) {
  resetScatter();
  targetPositions.set(scatterPositions);
  morphStartPositions.set(scatterPositions);
  const tint = intensifyParticleColor(toRgb(tintHex));
  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    colors[i * 3] = tint.r;
    colors[i * 3 + 1] = tint.g;
    colors[i * 3 + 2] = tint.b;
    fromColors[i * 3] = tint.r;
    fromColors[i * 3 + 1] = tint.g;
    fromColors[i * 3 + 2] = tint.b;
  }
  morphStartTime = performance.now() - MORPH_DURATION;
  points.material.uniforms.uMorph.value = 1;

  if (points?.geometry) {
    points.geometry.attributes.position.needsUpdate = true;
    points.geometry.attributes.aMorphStart.needsUpdate = true;
    points.geometry.attributes.aScatter.needsUpdate = true;
    points.geometry.attributes.color.needsUpdate = true;
    points.geometry.attributes.aFromColor.needsUpdate = true;
  }
}

async function loadTemplateShape(shape) {
  if (!shape.image) {
    return createCreatureShape(shape.id);
  }

  if (!templateCache.has(shape.id)) {
    templateCache.set(
      shape.id,
      loadImage(shape.image).then((img) => sampleTemplateImage(img, shape)),
    );
  }

  return templateCache.get(shape.id);
}

function loadImage(src) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = reject;
    img.src = src;
  });
}

function isTemplateExcluded(x, y, width, height, regions = []) {
  const nx = x / Math.max(width - 1, 1);
  const ny = y / Math.max(height - 1, 1);
  return regions.some(([x0, y0, x1, y1]) => nx >= x0 && nx <= x1 && ny >= y0 && ny <= y1);
}

function buildTemplateMask(pixels, width, height, excludeRegions) {
  const mask = new Uint8Array(width * height);
  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (isTemplateExcluded(x, y, width, height, excludeRegions)) continue;
      const idx = (y * width + x) * 4;
      const alpha = pixels[idx + 3] / 255;
      const brightness = luminance(pixels[idx], pixels[idx + 1], pixels[idx + 2]) / 255;
      const chroma = (Math.max(pixels[idx], pixels[idx + 1], pixels[idx + 2]) - Math.min(pixels[idx], pixels[idx + 1], pixels[idx + 2])) / 255;
      if (alpha > 0.25 && (brightness > 0.08 || chroma > 0.12) && pixels[idx] + pixels[idx + 1] + pixels[idx + 2] > 24) {
        mask[y * width + x] = 1;
      }
    }
  }
  return mask;
}

function keepMainTemplateComponents(mask, width, height) {
  const labels = new Int32Array(width * height);
  const components = [];
  const queue = new Int32Array(width * height);
  let label = 0;

  for (let start = 0; start < mask.length; start += 1) {
    if (!mask[start] || labels[start]) continue;
    label += 1;
    let head = 0;
    let tail = 0;
    let count = 0;
    let sumX = 0;
    let sumY = 0;
    queue[tail++] = start;
    labels[start] = label;

    while (head < tail) {
      const current = queue[head++];
      const x = current % width;
      const y = Math.floor(current / width);
      count += 1;
      sumX += x;
      sumY += y;

      const neighbors = [current - 1, current + 1, current - width, current + width];
      for (const next of neighbors) {
        if (next < 0 || next >= mask.length || labels[next] || !mask[next]) continue;
        const nx = next % width;
        if (Math.abs(nx - x) > 1) continue;
        labels[next] = label;
        queue[tail++] = next;
      }
    }

    components.push({ label, count, cx: sumX / count / width, cy: sumY / count / height });
  }

  const maxCount = components.reduce((max, component) => Math.max(max, component.count), 0);
  const centerComponents = components.filter((component) => component.cx > 0.18 && component.cx < 0.82 && component.cy > 0.12 && component.cy < 0.9);
  const centerX = centerComponents.length
    ? centerComponents.reduce((sum, component) => sum + component.cx * component.count, 0) / centerComponents.reduce((sum, component) => sum + component.count, 0)
    : 0.5;
  const centerY = centerComponents.length
    ? centerComponents.reduce((sum, component) => sum + component.cy * component.count, 0) / centerComponents.reduce((sum, component) => sum + component.count, 0)
    : 0.5;
  const keepLabels = new Set(
    components
      .filter((component) => {
        const dx = component.cx - centerX;
        const dy = component.cy - centerY;
        const nearCreature = Math.hypot(dx, dy) < 0.48;
        const notUiEdge = component.cx > 0.08 && component.cx < 0.92 && component.cy > 0.06 && component.cy < 0.94;
        return component.count >= Math.max(6, maxCount * 0.006) && nearCreature && notUiEdge;
      })
      .map((component) => component.label),
  );

  const keep = new Uint8Array(width * height);
  for (let i = 0; i < labels.length; i += 1) {
    if (keepLabels.has(labels[i])) keep[i] = 1;
  }
  return keep;
}

function sampleTemplateImage(img, shape) {
  const size = 320;
  const ratio = img.width / img.height;
  const width = ratio >= 1 ? size : Math.max(1, Math.round(size * ratio));
  const height = ratio >= 1 ? Math.max(1, Math.round(size / ratio)) : size;
  const scratch = document.createElement("canvas");
  scratch.width = width;
  scratch.height = height;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  ctx.drawImage(img, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const candidates = [];
  const bounds = { minX: width, minY: height, maxX: 0, maxY: 0 };
  const tint = toRgb(shape.color);
  const keepMask = buildTemplateMask(pixels, width, height, shape.exclude);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (keepMask[y * width + x]) {
        bounds.minX = Math.min(bounds.minX, x);
        bounds.minY = Math.min(bounds.minY, y);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.maxY = Math.max(bounds.maxY, y);
      }
    }
  }

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      if (!keepMask[y * width + x]) continue;
      const brightness = luminance(pixels[idx], pixels[idx + 1], pixels[idx + 2]) / 255;
      const chroma = (Math.max(pixels[idx], pixels[idx + 1], pixels[idx + 2]) - Math.min(pixels[idx], pixels[idx + 1], pixels[idx + 2])) / 255;
      const edge = imageEdgeScore(pixels, width, height, x, y);

      const mapped = mapImagePointToWorld(x + Math.random() - 0.5, y + Math.random() - 0.5, bounds, width, height, shape.scale ?? 1);
      const pointWeight = 0.45 + brightness * brightness * 14 + edge * 10 + chroma * 3;
      const neon = amplifyTint(tint, brightness);

      candidates.push({
        x: mapped.x,
        y: mapped.y,
        z: (Math.random() - 0.5) * (0.18 + brightness * 0.34),
        r: neon.r,
        g: neon.g,
        b: neon.b,
        weight: pointWeight,
        energy: Math.min(1, 0.22 + brightness * 0.74 + edge * 0.34),
      });
    }
  }

  return buildWeightedParticleSet(candidates);
}

function countMaskPixels(mask) {
  let count = 0;
  for (let i = 0; i < mask.length; i += 1) {
    count += mask[i];
  }
  return count;
}

function buildWeightedParticleSet(candidates) {
  const points = [];
  const colorsOut = [];
  const cumulative = [];
  let totalWeight = 0;

  candidates.forEach((candidate) => {
    totalWeight += candidate.weight;
    cumulative.push(totalWeight);
  });

  if (candidates.length === 0 || totalWeight <= 0) {
    return { points, colors: colorsOut };
  }

  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const pick = Math.random() * totalWeight;
    const index = lowerBound(cumulative, pick);
    const p = candidates[index];
    points.push({
      x: p.x,
      y: p.y,
      z: p.z,
      energy: p.energy,
    });
    colorsOut.push({ r: p.r, g: p.g, b: p.b });
  }

  return { points, colors: colorsOut };
}

function blendColors(a, b, amount) {
  const t = THREE.MathUtils.clamp(amount, 0, 1);
  return {
    r: a.r * (1 - t) + b.r * t,
    g: a.g * (1 - t) + b.g * t,
    b: a.b * (1 - t) + b.b * t,
  };
}

function tintShape(shape, tintHex) {
  const tint = toRgb(tintHex);
  return {
    points: shape.points,
    colors: shape.colors.map((color) => {
      const brightness = Math.max(color.r, color.g, color.b, 0.2);
      return amplifyTint(tint, brightness);
    }),
  };
}

function amplifyTint(color, brightness) {
  const lift = 0.72 + brightness * 0.48;
  return {
    r: Math.min(1, color.r * lift),
    g: Math.min(1, color.g * lift),
    b: Math.min(1, color.b * lift),
  };
}

function createCreatureShape(kind) {
  const partsByKind = {
    dragon: [
      stroke([[-2.65, -0.82], [-2.0, -0.24], [-1.22, 0.5], [-0.24, 0.74], [0.64, 0.34], [1.22, -0.28], [1.98, 0.24]], 0.34, "#53dcff", 3.8),
      stroke([[-2.34, -0.62], [-1.48, 0.06], [-0.48, 0.34], [0.4, 0.08], [1.1, -0.38]], 0.14, "#d9fff5", 0.82),
      ellipse(2.1, 0.38, 0.48, 0.3, "#effcff", 0.72, 0.12),
      ellipse(2.34, 0.72, 0.06, 0.38, "#ffffff", 0.18, -0.5),
      ellipse(2.45, 0.12, 0.06, 0.34, "#ffffff", 0.18, 0.48),
      stroke([[1.9, 0.56], [2.38, 1.02], [2.78, 0.92]], 0.045, "#fff4b5", 0.16),
      stroke([[1.78, 0.12], [2.18, -0.3], [2.58, -0.22]], 0.045, "#fff4b5", 0.16),
      stroke([[-0.58, 0.68], [-0.24, 1.12], [0.02, 1.56]], 0.07, "#d8fff7", 0.22),
      stroke([[0.55, 0.24], [0.98, 0.66], [1.22, 1.08]], 0.06, "#d8fff7", 0.2),
      stroke([[-2.42, -0.76], [-3.08, -1.18], [-2.34, -1.2]], 0.08, "#79ffe5", 0.26),
    ],
    phoenix: [
      ellipse(0, -0.32, 0.42, 1.0, "#ffb24c", 1.28),
      ellipse(0, 0.82, 0.34, 0.38, "#ffe27a", 0.48),
      stroke([[0, 0.16], [-0.72, 0.72], [-1.66, 1.16], [-2.66, 1.26]], 0.22, "#ff7043", 1.1),
      stroke([[0, 0.16], [0.72, 0.72], [1.66, 1.16], [2.66, 1.26]], 0.22, "#ff7043", 1.1),
      stroke([[-0.22, 0.0], [-1.08, 0.26], [-2.1, 0.3]], 0.12, "#ffd35f", 0.46),
      stroke([[0.22, 0.0], [1.08, 0.26], [2.1, 0.3]], 0.12, "#ffd35f", 0.46),
      stroke([[-0.1, -1.02], [-0.64, -1.72], [-1.18, -2.38]], 0.15, "#ff4e7a", 0.5),
      stroke([[0.1, -1.02], [0.64, -1.72], [1.18, -2.38]], 0.15, "#ff4e7a", 0.5),
      stroke([[0, -1.02], [0, -1.86], [0.1, -2.72]], 0.14, "#ffe16b", 0.44),
      stroke([[-0.22, 1.02], [-0.46, 1.34], [-0.18, 1.52]], 0.045, "#fff1a8", 0.12),
      stroke([[0.22, 1.02], [0.46, 1.34], [0.18, 1.52]], 0.045, "#fff1a8", 0.12),
    ],
    qilin: [
      stroke([[-1.2, 0.08], [-0.54, 0.26], [0.34, 0.2], [1.06, 0.02]], 0.45, "#d9ff8b", 2.3),
      ellipse(1.34, 0.48, 0.4, 0.34, "#f7ffd1", 0.7, -0.08),
      stroke([[1.36, 0.76], [1.12, 1.26], [1.2, 1.72]], 0.055, "#ffe37d", 0.18),
      stroke([[1.1, 0.7], [0.78, 1.1], [0.42, 1.18]], 0.06, "#fff5cf", 0.18),
      stroke([[-1.12, 0.14], [-1.72, 0.54], [-2.08, 1.02]], 0.13, "#89ddff", 0.46),
      stroke([[-0.72, -0.24], [-0.86, -0.88], [-0.78, -1.56]], 0.13, "#dbff96", 0.36),
      stroke([[0.06, -0.26], [0.0, -0.98], [0.14, -1.72]], 0.13, "#dbff96", 0.38),
      stroke([[0.74, -0.18], [0.88, -0.86], [1.04, -1.48]], 0.12, "#dbff96", 0.32),
      stroke([[-0.58, 0.48], [-0.24, 0.92], [0.24, 1.08]], 0.1, "#a8f579", 0.32),
      polygon([[1.38, 0.74], [1.92, 1.06], [1.52, 0.38]], "#f4fff0", 0.2),
    ],
    baize: [
      stroke([[-1.28, -0.08], [-0.54, 0.1], [0.38, 0.02], [1.0, -0.16]], 0.5, "#eef8ff", 2.2),
      ellipse(1.16, 0.48, 0.48, 0.42, "#ffffff", 0.8),
      stroke([[1.18, 0.78], [0.86, 1.18], [0.62, 1.42]], 0.07, "#d9eeff", 0.2),
      stroke([[1.34, 0.78], [1.68, 1.16], [1.94, 1.34]], 0.07, "#d9eeff", 0.2),
      stroke([[-1.06, 0.0], [-1.66, 0.38], [-2.06, 0.84]], 0.12, "#d7f4ff", 0.42),
      stroke([[-0.78, -0.42], [-0.86, -1.02], [-0.78, -1.6]], 0.13, "#f4fbff", 0.34),
      stroke([[0.04, -0.42], [0.02, -1.0], [0.12, -1.62]], 0.13, "#f4fbff", 0.34),
      stroke([[0.78, -0.38], [0.86, -0.9], [1.02, -1.42]], 0.12, "#f4fbff", 0.28),
      ellipse(0.74, 0.62, 0.06, 0.08, "#72ddff", 0.06),
      ellipse(1.12, 0.66, 0.06, 0.08, "#72ddff", 0.06),
      ellipse(1.46, 0.44, 0.06, 0.08, "#72ddff", 0.06),
    ],
    nineTailedFox: [
      stroke([[-0.42, -0.16], [0.28, 0.02], [0.94, -0.08]], 0.42, "#ffb7df", 1.4),
      ellipse(1.22, 0.42, 0.42, 0.36, "#ffd7ee", 0.58),
      polygon([[0.78, 0.72], [0.56, 1.36], [1.02, 0.92]], "#ffd7ee", 0.22),
      polygon([[1.28, 0.72], [1.58, 1.3], [1.12, 0.9]], "#ffd7ee", 0.22),
      stroke([[-0.54, 0.0], [-1.26, 0.58], [-1.66, 1.34]], 0.13, "#ff91cc", 0.34),
      stroke([[-0.58, 0.05], [-1.34, 0.28], [-2.08, 0.82]], 0.12, "#ffb7df", 0.32),
      stroke([[-0.6, 0.0], [-1.42, -0.1], [-2.2, 0.18]], 0.12, "#ffd2eb", 0.3),
      stroke([[-0.62, -0.06], [-1.34, -0.44], [-1.98, -0.78]], 0.12, "#ff9fd1", 0.3),
      stroke([[-0.5, 0.08], [-1.02, 0.84], [-1.12, 1.66]], 0.12, "#ffb7df", 0.28),
      stroke([[-0.46, 0.06], [-0.82, 0.98], [-0.68, 1.74]], 0.11, "#ffd2eb", 0.26),
      stroke([[-0.52, -0.08], [-1.1, -0.74], [-1.3, -1.44]], 0.11, "#ff91cc", 0.26),
      stroke([[-0.34, -0.1], [-0.66, -0.92], [-0.5, -1.62]], 0.1, "#ffd2eb", 0.24),
      stroke([[0.02, -0.36], [-0.1, -0.94], [-0.04, -1.48]], 0.11, "#ffd7ee", 0.2),
      stroke([[0.78, -0.32], [0.82, -0.82], [0.98, -1.28]], 0.1, "#ffd7ee", 0.18),
    ],
  };

  return sampleParts(partsByKind[kind]);
}

function ellipse(cx, cy, rx, ry, color, weight, rotation = 0) {
  return { type: "ellipse", cx, cy, rx, ry, color, weight, rotation };
}

function polygon(points, color, weight) {
  return { type: "polygon", points, color, weight };
}

function stroke(points, thickness, color, weight) {
  return { type: "stroke", points, thickness, color, weight };
}

function sampleParts(parts) {
  const points = [];
  const colorsOut = [];
  const total = parts.reduce((sum, part) => sum + part.weight, 0);

  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    let pick = Math.random() * total;
    let part = parts[0];
    for (const candidate of parts) {
      pick -= candidate.weight;
      if (pick <= 0) {
        part = candidate;
        break;
      }
    }

    const p = samplePart(part);
    const energy = part.type === "stroke" ? 0.72 + Math.random() * 0.24 : 0.34 + Math.random() * 0.28;
    points.push({
      x: p.x * WORLD_SCALE * 0.36,
      y: p.y * WORLD_SCALE * 0.36,
      z: (Math.random() - 0.5) * 0.42,
      energy,
    });
    colorsOut.push(toRgb(part.color));
  }

  return { points, colors: colorsOut };
}

function samplePart(part) {
  if (part.type === "ellipse") return sampleEllipse(part);
  if (part.type === "stroke") return sampleStroke(part);
  return samplePolygon(part);
}

function sampleEllipse(part) {
  const a = Math.random() * Math.PI * 2;
  const r = Math.sqrt(Math.random());
  const x = Math.cos(a) * part.rx * r;
  const y = Math.sin(a) * part.ry * r;
  const cos = Math.cos(part.rotation);
  const sin = Math.sin(part.rotation);
  return {
    x: part.cx + x * cos - y * sin,
    y: part.cy + x * sin + y * cos,
  };
}

function samplePolygon(part) {
  const [a, b, c] = part.points;
  const r1 = Math.sqrt(Math.random());
  const r2 = Math.random();
  return {
    x: (1 - r1) * a[0] + r1 * (1 - r2) * b[0] + r1 * r2 * c[0],
    y: (1 - r1) * a[1] + r1 * (1 - r2) * b[1] + r1 * r2 * c[1],
  };
}

function sampleStroke(part) {
  const lengths = [];
  let total = 0;
  for (let i = 0; i < part.points.length - 1; i += 1) {
    const a = part.points[i];
    const b = part.points[i + 1];
    const length = Math.hypot(b[0] - a[0], b[1] - a[1]);
    lengths.push(length);
    total += length;
  }

  let pick = Math.random() * total;
  let segment = 0;
  for (; segment < lengths.length - 1; segment += 1) {
    pick -= lengths[segment];
    if (pick <= 0) break;
  }

  const a = part.points[segment];
  const b = part.points[segment + 1];
  const t = Math.random();
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.max(Math.hypot(dx, dy), 0.001);
  const taper = 0.34 + Math.sin(t * Math.PI) * 0.66;
  const radius = Math.sqrt(Math.random()) * part.thickness * taper;
  const angle = Math.random() * Math.PI * 2;
  return {
    x: a[0] + dx * t + (-dy / len) * Math.cos(angle) * radius + (dx / len) * Math.sin(angle) * radius * 0.28,
    y: a[1] + dy * t + (dx / len) * Math.cos(angle) * radius + (dy / len) * Math.sin(angle) * radius * 0.28,
  };
}

function toRgb(hex) {
  const value = Number.parseInt(hex.replace("#", ""), 16);
  return {
    r: ((value >> 16) & 255) / 255,
    g: ((value >> 8) & 255) / 255,
    b: (value & 255) / 255,
  };
}

function intensifyParticleColor(color) {
  const maxChannel = Math.max(color.r, color.g, color.b, 0.001);
  const normalize = 1 / maxChannel;
  const boost = 1.08;
  return {
    r: Math.min(1, color.r * normalize * boost),
    g: Math.min(1, color.g * normalize * boost),
    b: Math.min(1, color.b * normalize * boost),
  };
}

function animate() {
  requestAnimationFrame(animate);
  const time = clock.getElapsedTime();
  const spreadEase = targetSpread < smoothSpread ? 0.26 : 0.075;
  smoothSpread += (targetSpread - smoothSpread) * spreadEase;
  const morphElapsed = performance.now() - morphStartTime;
  const morphProgress = hasParticleTargets
    ? THREE.MathUtils.clamp(morphElapsed / MORPH_DURATION, 0, 1)
    : 1;
  const easedMorph = morphProgress * morphProgress * (3 - 2 * morphProgress);

  updateRibbons(time);
  points.material.uniforms.uTime.value = time;
  points.material.uniforms.uSpread.value = smoothSpread;
  points.material.uniforms.uMorph.value = easedMorph;
  if (ribbonLines) {
    ribbonLines.geometry.attributes.position.needsUpdate = true;
    ribbonLines.geometry.attributes.color.needsUpdate = true;
  }
  points.rotation.y = Math.sin(time * 0.18) * 0.17;
  points.rotation.x = Math.sin(time * 0.13) * 0.07;
  if (ribbonLines) {
    ribbonLines.rotation.copy(points.rotation);
  }

  spreadValue.textContent = `${Math.round(smoothSpread * 100)}%`;
  renderer.render(scene, camera);
}

function updateRibbons(time) {
  for (let i = 0; i < RIBBON_COUNT; i += 1) {
    const source = ((i * 233) % PARTICLE_COUNT) * 3;
    const write = i * 6;
    const drift = Math.sin(time * 1.2 + i * 0.37) * 0.1;
    ribbonPositions[write] = basePositions[source];
    ribbonPositions[write + 1] = basePositions[source + 1];
    ribbonPositions[write + 2] = basePositions[source + 2];
    ribbonPositions[write + 3] = basePositions[source] + Math.sin(i * 0.73) * 0.14 + drift;
    ribbonPositions[write + 4] = basePositions[source + 1] + Math.cos(i * 0.51) * 0.12;
    ribbonPositions[write + 5] = basePositions[source + 2] + 0.2 + drift;

    const c = ((i * 233) % PARTICLE_COUNT) * 3;
    ribbonColors[write] = colors[c];
    ribbonColors[write + 1] = colors[c + 1];
    ribbonColors[write + 2] = colors[c + 2];
    ribbonColors[write + 3] = colors[c] * 0.12;
    ribbonColors[write + 4] = colors[c + 1] * 0.12;
    ribbonColors[write + 5] = colors[c + 2] * 0.12;
  }
}

async function startCamera() {
  try {
    await ensureHandLibraries();
  } catch (error) {
    gestureState.textContent = "手势库加载失败";
    console.error(error);
    return;
  }

  if (!window.Hands || !window.Camera) {
    gestureState.textContent = "手势库加载失败";
    return;
  }

  cameraButton.disabled = true;
  cameraButton.textContent = "摄像头运行中";
  gestureState.textContent = "正在启动";

  hands = new Hands({
    locateFile: (file) => `https://cdn.jsdelivr.net/npm/@mediapipe/hands/${file}`,
  });
  hands.setOptions({
    maxNumHands: 2,
    modelComplexity: 1,
    minDetectionConfidence: 0.68,
    minTrackingConfidence: 0.62,
  });
  hands.onResults(onHandResults);

  cameraController = new Camera(video, {
    onFrame: async () => {
      await hands.send({ image: video });
    },
    width: 640,
    height: 480,
  });

  try {
    await cameraController.start();
    gestureState.textContent = "张开扩散";
  } catch (error) {
    cameraButton.disabled = false;
    cameraButton.textContent = "重新启用摄像头";
    gestureState.textContent = "摄像头被拒绝";
    console.error(error);
  }
}

async function ensureHandLibraries() {
  if (window.Hands && window.Camera) {
    return;
  }

  gestureState.textContent = "加载手势库";
  await loadScript("https://cdn.jsdelivr.net/npm/@mediapipe/camera_utils/camera_utils.js");
  await loadScript("https://cdn.jsdelivr.net/npm/@mediapipe/hands/hands.js");
}

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const existing = [...document.scripts].find((script) => script.src === src);
    if (existing) {
      existing.addEventListener("load", resolve, { once: true });
      existing.addEventListener("error", reject, { once: true });
      return;
    }

    const script = document.createElement("script");
    script.src = src;
    script.async = true;
    script.onload = resolve;
    script.onerror = () => reject(new Error(`无法加载 ${src}`));
    document.head.append(script);
  });
}

function onHandResults(results) {
  handCanvas.width = video.videoWidth || 248;
  handCanvas.height = video.videoHeight || 186;
  handCtx.clearRect(0, 0, handCanvas.width, handCanvas.height);

  const handsData = [];
  const landmarks = results.multiHandLandmarks || [];
  const handedness = results.multiHandedness || [];

  landmarks.forEach((pointsForHand, index) => {
    const label = handedness[index]?.label || "Unknown";
    const gesture = readHandGesture(pointsForHand, label);
    handsData.push({ label, gesture, points: pointsForHand });
    drawHand(pointsForHand, gesture.display);
  });

  const userLeft = handsData.find((hand) => hand.gesture.role === "left") || null;
  const userRight = handsData.find((hand) => hand.gesture.role === "right") || null;
  const rightOpen = Boolean(userRight?.gesture.open);
  const rightClosed = Boolean(userRight?.gesture.closed);

  if (rightOpen) {
    targetSpread = 1;
    gestureState.textContent = "右手张开";
  } else if (rightClosed) {
    targetSpread = 0;
    gestureState.textContent = "右手闭合";
  } else if (handsData.length > 0) {
    gestureState.textContent = userLeft ? `${userLeft.gesture.switchGesture || 0} 手势` : `${handsData.length} 手追踪`;
  } else {
    gestureState.textContent = "寻找双手";
  }

  handleLeftPageSwipe(userLeft);

  const shapeGesture = userLeft?.gesture.switchGesture || 0;
  if (shapeGesture >= 1 && shapeGesture <= 5) {
    if (shapeGesture === pendingShapeGesture) {
      pendingShapeFrames += 1;
    } else {
      pendingShapeGesture = shapeGesture;
      pendingShapeFrames = 1;
    }

    const now = performance.now();
    const nextShape = activePage * SHAPES_PER_PAGE + shapeGesture - 1;
    if (pendingShapeFrames >= 4 && now - lastGestureSwitch > 700 && nextShape < SHAPES.length && nextShape !== activeShape) {
      setShape(nextShape);
      lastGestureSwitch = now;
    }
  } else {
    pendingShapeGesture = 0;
    pendingShapeFrames = 0;
  }
}

function handleLeftPageSwipe(userLeft) {
  if (userLeft?.gesture.switchGesture !== 5 || getPageCount() <= 1) {
    leftSwipeStartX = null;
    return;
  }

  const now = performance.now();
  const visualX = 1 - userLeft.points[0].x;
  if (leftSwipeStartX === null) {
    leftSwipeStartX = visualX;
    leftSwipeStartTime = now;
    return;
  }

  const dx = visualX - leftSwipeStartX;
  const elapsed = now - leftSwipeStartTime;
  if (elapsed > 1200) {
    leftSwipeStartX = visualX;
    leftSwipeStartTime = now;
    return;
  }

  if (Math.abs(dx) > 0.12 && now - lastPageSwitch > 650) {
    setPage(activePage + (dx < 0 ? 1 : -1));
    lastPageSwitch = now;
    leftSwipeStartX = null;
  }
}

function readHandGesture(pointsForHand, label) {
  const tips = [8, 12, 16, 20];
  const pips = [6, 10, 14, 18];
  let nonThumb = 0;

  tips.forEach((tip, index) => {
    if (pointsForHand[tip].y < pointsForHand[pips[index]].y - 0.018) {
      nonThumb += 1;
    }
  });

  const role = label === "Right" ? "left" : label === "Left" ? "right" : "unknown";
  const thumbTip = pointsForHand[4];
  const thumbMcp = pointsForHand[2];
  const wrist = pointsForHand[0];
  const thumbAwayFromPalm = Math.hypot(thumbTip.x - wrist.x, thumbTip.y - wrist.y) > Math.hypot(thumbMcp.x - wrist.x, thumbMcp.y - wrist.y) * 1.18;
  const thumbSideways = Math.abs(thumbTip.x - thumbMcp.x) > 0.055;
  const thumbExtended = thumbAwayFromPalm && thumbSideways;
  const totalFingers = nonThumb + (thumbExtended ? 1 : 0);
  const open = totalFingers >= 5;
  const closed = totalFingers === 0;
  const switchGesture = totalFingers >= 1 && totalFingers <= 5 ? totalFingers : 0;

  return {
    role,
    nonThumb,
    thumbExtended,
    totalFingers,
    open,
    closed,
    switchGesture,
    display: switchGesture,
  };
}

function drawHand(pointsForHand, fingers) {
  handCtx.save();
  handCtx.scale(-1, 1);
  handCtx.translate(-handCanvas.width, 0);
  handCtx.strokeStyle = "rgba(118, 232, 255, 0.78)";
  handCtx.fillStyle = "rgba(255, 230, 120, 0.9)";
  handCtx.lineWidth = 3;

  const pairs = [
    [0, 1], [1, 2], [2, 3], [3, 4],
    [0, 5], [5, 6], [6, 7], [7, 8],
    [5, 9], [9, 10], [10, 11], [11, 12],
    [9, 13], [13, 14], [14, 15], [15, 16],
    [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
  ];

  handCtx.beginPath();
  pairs.forEach(([a, b]) => {
    handCtx.moveTo(pointsForHand[a].x * handCanvas.width, pointsForHand[a].y * handCanvas.height);
    handCtx.lineTo(pointsForHand[b].x * handCanvas.width, pointsForHand[b].y * handCanvas.height);
  });
  handCtx.stroke();

  pointsForHand.forEach((point) => {
    handCtx.beginPath();
    handCtx.arc(point.x * handCanvas.width, point.y * handCanvas.height, 3.2, 0, Math.PI * 2);
    handCtx.fill();
  });

  handCtx.font = "bold 42px system-ui";
  handCtx.fillText(String(fingers), 18, 52);
  handCtx.restore();
}

function handleImageUpload(event) {
  const file = event.target.files?.[0];
  if (!file) return;

  const img = new Image();
  img.onload = () => {
    const sampled = sampleImage(img);
    if (sampled.points.length > 180) {
      shapeName.textContent = "上传图片";
      promptText.textContent = `${PARTICLE_LOOK_PROMPT} 上传 2D 图片模式：自动识别前景轮廓与像素颜色，使用发光星尘点云还原图片形状，边缘粒子更亮，保留原图主色。`;
      writeTargets(sampled.points, sampled.colors);
      gestureState.textContent = "图片已粒子化";
    } else {
      gestureState.textContent = "图片轮廓不足";
    }
    URL.revokeObjectURL(img.src);
  };
  img.src = URL.createObjectURL(file);
}

function sampleImage(img) {
  const size = 260;
  const ratio = img.width / img.height;
  const width = ratio >= 1 ? size : Math.max(1, Math.round(size * ratio));
  const height = ratio >= 1 ? Math.max(1, Math.round(size / ratio)) : size;
  const scratch = document.createElement("canvas");
  scratch.width = width;
  scratch.height = height;
  const ctx = scratch.getContext("2d", { willReadFrequently: true });
  ctx.clearRect(0, 0, width, height);
  ctx.drawImage(img, 0, 0, width, height);
  const pixels = ctx.getImageData(0, 0, width, height).data;
  const background = estimateBackgroundColor(pixels, width, height);
  const strongMask = new Uint8Array(width * height);
  const softMask = new Uint8Array(width * height);
  const candidates = [];
  const bounds = { minX: width, minY: height, maxX: 0, maxY: 0 };

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const alpha = pixels[idx + 3] / 255;
      const brightness = (pixels[idx] + pixels[idx + 1] + pixels[idx + 2]) / 765;
      const chroma = (Math.max(pixels[idx], pixels[idx + 1], pixels[idx + 2]) - Math.min(pixels[idx], pixels[idx + 1], pixels[idx + 2])) / 255;
      const bgDistance = colorDistance(pixels[idx], pixels[idx + 1], pixels[idx + 2], background.r, background.g, background.b);
      const edge = imageEdgeScore(pixels, width, height, x, y);
      const backgroundBrightness = (background.r + background.g + background.b) / 765;
      const brightnessDelta = Math.abs(brightness - backgroundBrightness);
      const foreground =
        alpha > 0.18 &&
        (bgDistance > 0.11 || chroma > 0.08 || brightnessDelta > 0.13 || edge > 0.12);

      if (foreground) {
        strongMask[y * width + x] = 1;
        bounds.minX = Math.min(bounds.minX, x);
        bounds.minY = Math.min(bounds.minY, y);
        bounds.maxX = Math.max(bounds.maxX, x);
        bounds.maxY = Math.max(bounds.maxY, y);
      }
    }
  }

  softMask.set(strongMask);
  dilateMask(softMask, width, height, 2);

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      const idx = (y * width + x) * 4;
      const maskIndex = y * width + x;
      const alpha = pixels[idx + 3] / 255;
      const brightness = (pixels[idx] + pixels[idx + 1] + pixels[idx + 2]) / 765;
      const chroma = (Math.max(pixels[idx], pixels[idx + 1], pixels[idx + 2]) - Math.min(pixels[idx], pixels[idx + 1], pixels[idx + 2])) / 255;
      const bgDistance = colorDistance(pixels[idx], pixels[idx + 1], pixels[idx + 2], background.r, background.g, background.b);
      const edge = imageEdgeScore(pixels, width, height, x, y);
      const backgroundBrightness = (background.r + background.g + background.b) / 765;
      const brightnessDelta = Math.abs(brightness - backgroundBrightness);
      const plainBackground = bgDistance < 0.075 && chroma < 0.055 && brightnessDelta < 0.08 && edge < 0.055;

      if (alpha > 0.18 && softMask[maskIndex] && !plainBackground) {
        const detailWeight = 1 + edge * 13 + chroma * 3.2 + (strongMask[maskIndex] ? 1.8 : 0);
        const energy = Math.min(1, 0.28 + edge * 2.8 + chroma * 0.78 + (strongMask[maskIndex] ? 0.22 : 0));
        const mapped = mapImagePointToWorld(x, y, bounds, width, height);
        candidates.push({
          x: mapped.x,
          y: mapped.y,
          z: (Math.random() - 0.5) * 0.32,
          r: pixels[idx] / 255,
          g: pixels[idx + 1] / 255,
          b: pixels[idx + 2] / 255,
          weight: detailWeight,
          energy,
        });
      }
    }
  }

  const points = [];
  const colorsOut = [];
  const cumulative = [];
  let totalWeight = 0;
  candidates.forEach((candidate) => {
    totalWeight += candidate.weight;
    cumulative.push(totalWeight);
  });

  if (candidates.length === 0 || totalWeight <= 0) {
    return { points, colors: colorsOut };
  }

  for (let i = 0; i < PARTICLE_COUNT; i += 1) {
    const pick = Math.random() * totalWeight;
    const index = lowerBound(cumulative, pick);
    const p = candidates[index];
    if (!p) break;
    points.push({ x: p.x, y: p.y, z: p.z, energy: p.energy });
    colorsOut.push({ r: p.r, g: p.g, b: p.b });
  }

  return { points, colors: colorsOut };
}

function mapImagePointToWorld(x, y, bounds, width, height, shapeScale = 1) {
  const hasBounds = bounds.maxX > bounds.minX && bounds.maxY > bounds.minY;
  const minX = hasBounds ? bounds.minX : 0;
  const minY = hasBounds ? bounds.minY : 0;
  const boxWidth = hasBounds ? bounds.maxX - bounds.minX + 1 : width;
  const boxHeight = hasBounds ? bounds.maxY - bounds.minY + 1 : height;
  const maxWorldSize = WORLD_SCALE * 0.78 * shapeScale;
  const aspect = boxWidth / Math.max(boxHeight, 1);
  const drawWidth = aspect >= 1 ? maxWorldSize : maxWorldSize * aspect;
  const drawHeight = aspect >= 1 ? maxWorldSize / aspect : maxWorldSize;

  return {
    x: ((x - minX) / boxWidth - 0.5) * drawWidth,
    y: (0.5 - (y - minY) / boxHeight) * drawHeight,
  };
}

function estimateBackgroundColor(pixels, width, height) {
  const samples = [];
  const inset = Math.max(4, Math.floor(Math.min(width, height) * 0.045));
  const areas = [
    [0, 0, inset, inset],
    [width - inset, 0, width, inset],
    [0, height - inset, inset, height],
    [width - inset, height - inset, width, height],
  ];

  areas.forEach(([x0, y0, x1, y1]) => {
    for (let y = y0; y < y1; y += 1) {
      for (let x = x0; x < x1; x += 1) {
        const idx = (y * width + x) * 4;
        samples.push([pixels[idx], pixels[idx + 1], pixels[idx + 2]]);
      }
    }
  });

  return {
    r: median(samples.map((sample) => sample[0])),
    g: median(samples.map((sample) => sample[1])),
    b: median(samples.map((sample) => sample[2])),
  };
}

function median(values) {
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)] || 255;
}

function colorDistance(r, g, b, bgR, bgG, bgB) {
  return Math.hypot(r - bgR, g - bgG, b - bgB) / 441.67295593;
}

function imageEdgeScore(pixels, width, height, x, y) {
  const left = Math.max(0, x - 1);
  const right = Math.min(width - 1, x + 1);
  const top = Math.max(0, y - 1);
  const bottom = Math.min(height - 1, y + 1);
  const idxL = (y * width + left) * 4;
  const idxR = (y * width + right) * 4;
  const idxT = (top * width + x) * 4;
  const idxB = (bottom * width + x) * 4;
  const lumL = luminance(pixels[idxL], pixels[idxL + 1], pixels[idxL + 2]);
  const lumR = luminance(pixels[idxR], pixels[idxR + 1], pixels[idxR + 2]);
  const lumT = luminance(pixels[idxT], pixels[idxT + 1], pixels[idxT + 2]);
  const lumB = luminance(pixels[idxB], pixels[idxB + 1], pixels[idxB + 2]);
  return Math.min(1, Math.hypot(lumR - lumL, lumB - lumT) / 255);
}

function luminance(r, g, b) {
  return r * 0.2126 + g * 0.7152 + b * 0.0722;
}

function dilateMask(mask, width, height, passes) {
  for (let pass = 0; pass < passes; pass += 1) {
    const next = new Uint8Array(mask);
    for (let y = 1; y < height - 1; y += 1) {
      for (let x = 1; x < width - 1; x += 1) {
        const idx = y * width + x;
        if (
          mask[idx] ||
          mask[idx - 1] ||
          mask[idx + 1] ||
          mask[idx - width] ||
          mask[idx + width]
        ) {
          next[idx] = 1;
        }
      }
    }
    mask.set(next);
  }
}

function lowerBound(values, target) {
  let low = 0;
  let high = values.length - 1;
  while (low < high) {
    const mid = Math.floor((low + high) / 2);
    if (values[mid] < target) {
      low = mid + 1;
    } else {
      high = mid;
    }
  }
  return low;
}
