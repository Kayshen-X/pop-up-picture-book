import * as T from "three";
import { OrbitControls } from "./vendor/OrbitControls.js";
import { makeBook, makeStar, makeTurnSheet } from "./paper-world.js";
import { loadReliefTextures, makeChapter } from "./art-relief.js";

function haloTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 128;
  const context = canvas.getContext("2d");
  const gradient = context.createRadialGradient(64, 64, 0, 64, 64, 63);
  gradient.addColorStop(0, "rgba(255,255,255,1)");
  gradient.addColorStop(.18, "rgba(255,255,255,.77)");
  gradient.addColorStop(.43, "rgba(255,255,255,.28)");
  gradient.addColorStop(.78, "rgba(255,255,255,.055)");
  gradient.addColorStop(1, "rgba(255,255,255,0)");
  context.fillStyle = gradient;
  context.fillRect(0, 0, 128, 128);
  return new T.CanvasTexture(canvas);
}

function orbit(parent, radius, tint, opacity, start, end, flatness = 1) {
  const pts = Array.from({ length: 101 }, (_, index) => {
    const angle = start + (end - start) * index / 100;
    return new T.Vector3(radius * Math.cos(angle), -.42, radius * Math.sin(angle) * flatness);
  });
  const guide = new T.Line(
    new T.BufferGeometry().setFromPoints(pts),
    new T.LineBasicMaterial({ color: tint, transparent: true, opacity }),
  );
  parent.add(guide);
}

function makeMotes(parent, map) {
  const count = 92;
  const initial = [];
  const coords = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const violet = new T.Color(0xe0a4ff);
  const gold = new T.Color(0xffc071);

  for (let i = 0; i < count; i++) {
    const angle = i * 2.39996;
    const radius = 3.1 + ((i * 37) % 97) / 97 * 5.4;
    initial.push([Math.cos(angle) * radius, -.12 + ((i * 71) % 97) / 97 * 5.85, Math.sin(angle) * radius * .66]);
    (i % 3 === 0 ? violet : gold).toArray(colors, i * 3);
  }

  const geometry = new T.BufferGeometry();
  const position = new T.BufferAttribute(coords, 3);
  position.setUsage(T.DynamicDrawUsage);
  geometry.setAttribute("position", position);
  geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
  const dust = new T.Points(geometry, new T.PointsMaterial({
    size: .092, map, vertexColors: true, transparent: true, opacity: .76,
    blending: T.AdditiveBlending, depthWrite: false,
  }));
  dust.frustumCulled = false;
  parent.add(dust);

  return time => {
    initial.forEach(([x,y,z], i) => {
      coords[3*i] = x + Math.sin(time*.29 + i)*.27;
      coords[3*i+1] = y + Math.sin(time*.71 + i*.9)*.14;
      coords[3*i+2] = z + Math.cos(time*.27 + i)*.24;
    });
    position.needsUpdate = true;
  };
}

export async function createBookStage(container, {
  book: volume, artwork, index, reduceMotion, onStar, onAutoChange, onArtworkChange, onUnavailable,
}) {
  const canvas = document.createElement("canvas");
  canvas.className = "book-canvas";
  canvas.setAttribute("aria-label", "可环绕缩放的立体绘本");
  const context = canvas.getContext("webgl2", { alpha: true, antialias: true });
  if (!context) return null;
  const textures = await loadReliefTextures(artwork);

  const renderer = new T.WebGLRenderer({ canvas, context, alpha: true, antialias: true });
  renderer.setClearColor(0x000000, 0);
  renderer.setPixelRatio(Math.min(devicePixelRatio || 1, 1.6));
  renderer.toneMapping = T.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.06;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = T.PCFSoftShadowMap;
  renderer.shadowMap.autoUpdate = false;
  container.append(canvas);

  const scene = new T.Scene();
  const camera = new T.PerspectiveCamera(34, 1, .15, 54);
  camera.position.set(3.2, 6.1, 12.0);

  const controls = new OrbitControls(camera, canvas);
  controls.target.set(0, 1.95, 0);
  controls.enableDamping = !reduceMotion.matches;
  controls.dampingFactor = .09;
  controls.enablePan = false;
  controls.minDistance = 6.1;
  controls.maxDistance = 25;
  controls.minPolarAngle = .012;
  controls.maxPolarAngle = Math.PI - .012;
  controls.autoRotateSpeed = 2.5;
  controls.update();
  controls.saveState();

  const book = new T.Group();
  scene.add(book);
  makeBook(book);
  const sheet = makeTurnSheet(book);
  const chapters = new Map();
  const scenery = new T.Group();
  book.add(scenery);

  const hemisphere = new T.HemisphereLight(0xf0d1ff, 0x7f5b81, 1.36);
  scene.add(hemisphere);
  const key = new T.DirectionalLight(0xffdbb2, 1.75);
  key.position.set(-4, 8, 7);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -7, right: 7, top: 7, bottom: -7, near: 1, far: 24 });
  key.shadow.bias = -.00035;
  key.shadow.normalBias = .033;
  scene.add(key);
  const rim = new T.DirectionalLight(0xbab2ff, 2.08);
  rim.position.set(3, 6, -6);
  scene.add(rim);
  const coverLight = new T.DirectionalLight(0xc094cf, 1.21);
  coverLight.position.set(1, -6, 3);
  scene.add(coverLight);

  const haloMap = haloTexture();
  const star = makeStar(book);
  const sculptedStar = volume === "star";
  star.children[0].visible = sculptedStar;
  const starLight = new T.PointLight(0xff913b, 10, 6.1, 1.6);
  star.add(starLight);
  const glow = new T.Sprite(new T.SpriteMaterial({
    map: haloMap, color: 0xffae57, transparent: true, opacity: .26,
    depthWrite: false, blending: T.AdditiveBlending,
  }));
  book.add(glow);
  const secondGlow = glow.clone();
  secondGlow.material = glow.material.clone();
  secondGlow.material.color.set(0xffdb74);
  secondGlow.material.opacity = .14;
  book.add(secondGlow);

  const motes = makeMotes(scene, haloMap);
  orbit(scene, 5.85, 0xffb677, .19, .15, 2.97, .70);
  orbit(scene, 6.10, 0xce9fff, .23, 3.15, 6.06, .73);
  orbit(scene, 6.44, 0xb477dd, .15, .0, Math.PI*2, .76);

  const flashSprites = [];
  for (let i = 0; i < 20; i++) {
    const sprite = new T.Sprite(new T.SpriteMaterial({
      map: haloMap, color: i % 3 === 0 ? 0xfccaee : 0xffc867, transparent: true,
      opacity: 0, depthWrite: false, blending: T.AdditiveBlending,
    }));
    sprite.visible = false;
    scene.add(sprite);
    flashSprites.push(sprite);
  }

  let flashingAt = -Infinity;
  let visibleIndex = -1;
  let transition;
  let artworkVisible = true;
  let frameId;
  let lastTime = performance.now();
  let lost = false;
  let resize;
  const ray = new T.Raycaster();

  function chapter(page) {
    if (!chapters.has(page)) {
      const result = makeChapter(scenery, artwork[page], textures[page]);
      result.root.visible = false;
      chapters.set(page, result);
    }
    return chapters.get(page);
  }

  function show(page) {
    chapters.forEach(({ root }) => { root.visible = false; });
    const { root } = chapter(page);
    root.visible = true;
    root.scale.y = 1;
    root.position.y = 0;
    visibleIndex = page;
    renderer.shadowMap.needsUpdate = true;
  }

  function select(page, { animate, backwards }) {
    if (transition) show(transition.page);
    transition = null;
    sheet.hide();
    if (page === visibleIndex) return;
    if (animate && !reduceMotion.matches) {
      chapter(page);
      transition = { page, backwards, start: performance.now() };
    } else {
      show(page);
    }
  }

  function adjustSize() {
    const width = container.clientWidth;
    const height = container.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    camera.aspect = aspect;
    camera.fov = aspect < 1.3 ? 37 : 34;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height, false);
  }

  function setAuto(enabled) {
    controls.autoRotate = enabled;
    if (enabled) setArtwork(false);
    onAutoChange(enabled);
  }

  function setArtwork(visible) {
    artworkVisible = visible;
    onArtworkChange(visible);
  }

  function flash() {
    flashingAt = performance.now();
    onStar();
  }

  function animateFlash(now) {
    const elapsed = (now - flashingAt) / 1000;
    const active = elapsed < .98 && !reduceMotion.matches;
    flashSprites.forEach((sprite, i) => {
      sprite.visible = active;
      if (!active) return;
      const angle = i * 2.39996;
      const direction = (((i*11)%19)/19-.5)*2;
      const distance = elapsed * (1.15 + i%5 * .42);
      sprite.position.copy(star.position);
      sprite.position.x += Math.cos(angle)*distance;
      sprite.position.z += Math.sin(angle)*distance;
      sprite.position.y += direction * distance + elapsed*.48;
      sprite.scale.setScalar(.16 + i%4 * .048);
      sprite.material.opacity = Math.max(0, 1 - elapsed);
    });
    return Math.max(0, 1 - elapsed * 2.2);
  }

  function tick(now) {
    if (lost) return;
    const dt = Math.min((now - lastTime) / 1000, .05);
    lastTime = now;
    const time = reduceMotion.matches ? 0 : now / 1000;
    controls.update(dt);
    motes(time);

    let open = 1;
    if (transition) {
      const { page, start, backwards } = transition;
      const progress = Math.min(1, (now - start) / 940);
      const swing = progress * progress * (3 - 2 * progress);
      sheet.set(swing * Math.PI * (backwards ? -1 : 1), backwards);
      if (progress >= .52 && visibleIndex !== page) show(page);
      open = progress < .52
        ? Math.max(.025, (1 - progress/.52) ** 1.16)
        : Math.min(1, ((progress-.52)/.48) ** .58);
      const root = chapter(visibleIndex).root;
      root.scale.y = open;
      root.position.y = .41 * (1 - open);
      renderer.shadowMap.needsUpdate = true;
      if (progress === 1) {
        transition = null;
        sheet.hide();
      }
    }

    const [x,y,z,scale] = chapter(visibleIndex).target;
    const flashAmount = animateFlash(now);
    star.position.set(x, .43 + (y - .43 + Math.sin(time*1.76)*.14) * open, z);
    star.rotation.set(.06 + Math.sin(time*.59)*.13, time*.57, Math.sin(time*.66)*.23);
    star.scale.setScalar(scale*(.22+.78*open));
    starLight.intensity = (sculptedStar ? 10 : 2.6) + 16*flashAmount;
    glow.position.copy(star.position);
    glow.scale.setScalar(scale*((sculptedStar ? 3.82 : 2.10) + .20*Math.sin(time*2.1) + flashAmount*1.75)*open);
    secondGlow.position.copy(star.position);
    secondGlow.scale.setScalar(scale*(1.95 + flashAmount*.92)*open);
    if (!artworkVisible) renderer.render(scene, camera);
    frameId = requestAnimationFrame(tick);
  }

  let pressed;
  canvas.addEventListener("pointerdown", event => {
    if (event.button === 0 && event.isPrimary) pressed = [event.clientX, event.clientY];
  });
  canvas.addEventListener("pointercancel", () => { pressed = null; });
  canvas.addEventListener("pointerup", event => {
    const start = pressed;
    pressed = null;
    if (!start || Math.hypot(start[0] - event.clientX, start[1] - event.clientY) > 7) return;
    const bounds = canvas.getBoundingClientRect();
    const hit = new T.Vector2(
      (event.clientX - bounds.left) / bounds.width * 2 - 1,
      -(event.clientY - bounds.top) / bounds.height * 2 + 1,
    );
    ray.setFromCamera(hit, camera);
    if (ray.ray.intersectSphere(new T.Sphere(star.position, star.scale.x * .84), new T.Vector3())) flash();
  });
  controls.addEventListener("start", () => {
    if (controls.autoRotate) setAuto(false);
  });
  controls.addEventListener("change", () => {
    if (artworkVisible) setArtwork(false);
  });
  const motionToggle = () => { controls.enableDamping = !reduceMotion.matches; };
  reduceMotion.addEventListener("change", motionToggle);

  function destroy(releaseContext = true) {
    if (lost) return;
    lost = true;
    cancelAnimationFrame(frameId);
    resize.disconnect();
    controls.dispose();
    reduceMotion.removeEventListener("change", motionToggle);
    scene.traverse(object => {
      object.geometry?.dispose();
      for (const material of [object.material].flat()) material?.dispose();
    });
    textures.forEach(texture => texture.dispose());
    haloMap.dispose();
    renderer.dispose();
    if (releaseContext) renderer.forceContextLoss();
    canvas.remove();
  }

  canvas.addEventListener("webglcontextlost", event => {
    if (lost) return;
    event.preventDefault();
    destroy(false);
    onUnavailable();
  }, { once: true });

  show(index);
  adjustSize();
  resize = new ResizeObserver(adjustSize);
  resize.observe(container);
  tick(performance.now());
  setArtwork(true);

  return {
    select,
    setAuto,
    align(view) {
      setAuto(false);
      const damping = controls.enableDamping;
      controls.enableDamping = false;
      controls.update();
      controls.reset();
      const positions = {
        front: [0, 6.93, 12.75],
        back: [0, 6.93, -12.75],
        top: [0, 15.5, .175],
        bottom: [0, -13.6, .195],
      };
      if (positions[view]) {
        camera.position.set(...positions[view]);
        controls.update();
      }
      controls.enableDamping = damping;
      setArtwork(view === "home");
    },
    flash,
    destroy,
  };
}
