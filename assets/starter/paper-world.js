import * as T from "three";

export const pageWidth = 4.55;
export const pageDepth = 5.85;

const box = new T.BoxGeometry(1, 1, 1);

function fiberTexture() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 256;
  const context = canvas.getContext("2d");
  const pixels = context.createImageData(256, 256);
  let seed = 143;
  for (let index = 0; index < pixels.data.length; index += 4) {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    const tone = 220 + (seed >>> 27);
    pixels.data.set([tone, tone, tone, 255], index);
  }
  context.putImageData(pixels, 0, 0);
  const texture = new T.CanvasTexture(canvas);
  texture.wrapS = texture.wrapT = T.RepeatWrapping;
  texture.repeat.set(3, 3);
  return texture;
}

const fiber = fiberTexture();

function paper(color, extra = {}) {
  return new T.MeshStandardMaterial({
    color, roughness: .88, bumpMap: fiber, bumpScale: .028, ...extra,
  });
}

const mats = {
  board: paper(0x331b44),
  boardEdge: paper(0x6a3b67),
  emboss: paper(0xc68d57, { metalness: .29 }),
  cream: paper(0xe6c794, { side: T.DoubleSide }),
  edge: paper(0xc99a70, { side: T.DoubleSide }),
  scarf: paper(0x423a72),
};

const vector = values => new T.Vector3(...values);

function group(parent, x = 0, y = 0, z = 0) {
  const obj = new T.Group();
  obj.position.set(x, y, z);
  parent.add(obj);
  return obj;
}

function mesh(parent, geo, material, x = 0, y = 0, z = 0) {
  const obj = new T.Mesh(geo, material);
  obj.position.set(x, y, z);
  obj.castShadow = true;
  obj.receiveShadow = true;
  parent.add(obj);
  return obj;
}

function block(parent, material, at, size) {
  const obj = mesh(parent, box, material, ...at);
  obj.scale.set(...size);
  return obj;
}

function line(parent, points, color, opacity = 1) {
  const geo = new T.BufferGeometry().setFromPoints(points.map(vector));
  const obj = new T.Line(geo, new T.LineBasicMaterial({ color, opacity, transparent: opacity < 1 }));
  parent.add(obj);
  return obj;
}

function roundedShape(width, height, radius) {
  const s = new T.Shape();
  const x = -width / 2, y = -height / 2;
  s.moveTo(x + radius, y);
  s.lineTo(x + width - radius, y);
  s.quadraticCurveTo(x + width, y, x + width, y + radius);
  s.lineTo(x + width, y + height - radius);
  s.quadraticCurveTo(x + width, y + height, x + width - radius, y + height);
  s.lineTo(x + radius, y + height);
  s.quadraticCurveTo(x, y + height, x, y + height - radius);
  s.lineTo(x, y + radius);
  s.quadraticCurveTo(x, y, x + radius, y);
  return s;
}

function extrusion(parent, shape, material, x, y, z, depth, bevel = .026) {
  const geo = new T.ExtrudeGeometry(shape, {
    depth, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 2, curveSegments: 18, steps: 1,
  });
  geo.translate(0, 0, -depth / 2);
  return mesh(parent, geo, material, x, y, z);
}

export function pageRise(x) {
  const t = Math.min(Math.abs(x) / pageWidth, 1);
  return .21 * Math.sin(t * Math.PI * .92) + .17 * t;
}

function pageSurface(side, depth, width, trim) {
  const geometry = new T.PlaneGeometry(width, depth, 40, 10);
  geometry.rotateX(-Math.PI / 2);
  geometry.translate(side * width / 2, 0, 0);
  const points = geometry.attributes.position;
  for (let i = 0; i < points.count; i++) {
    const x = points.getX(i);
    const z = points.getZ(i);
    const ripple = Math.sin(x * 2.4 + z * 2.1) * trim * Math.abs(x) / width;
    points.setY(i, pageRise(x) + ripple);
  }
  geometry.computeVertexNormals();
  return geometry;
}

function pageBlock(side) {
  const points = [];
  for (const z of [-pageDepth / 2, pageDepth / 2]) {
    for (let i = 0; i < 30; i++) {
      const x = side * i / 30 * pageWidth;
      const nextX = side * (i + 1) / 30 * pageWidth;
      points.push(x, -.055, z, nextX, -.055, z, x, .37 + pageRise(x), z);
      points.push(nextX, -.055, z, nextX, .37 + pageRise(nextX), z, x, .37 + pageRise(x), z);
    }
  }
  const edge = side * pageWidth;
  const half = pageDepth / 2;
  const top = .365 + pageRise(edge);
  points.push(edge, -.055, -half, edge, -.055, half, edge, top, half);
  points.push(edge, -.055, -half, edge, top, half, edge, top, -half);
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position", new T.Float32BufferAttribute(points, 3));
  geometry.computeVertexNormals();
  return geometry;
}

export function makeBook(parent) {
  const book = group(parent);
  for (const side of [-1, 1]) {
    const panel = extrusion(book, roundedShape(4.8, 6.25, .18), [mats.board, mats.boardEdge],
      side * 2.41, -.13, 0, .19, .04);
    panel.rotation.x = -Math.PI / 2;
    mesh(book, pageBlock(side), mats.edge);

    for (let layer = 0; layer < 13; layer++) {
      const width = pageWidth - Math.sin(layer * 1.6) * .032;
      const y = -.018 + layer * .033;
      const sheet = mesh(book, pageSurface(side, pageDepth + .021 * Math.sin(layer), width, .014),
        layer === 12 ? mats.cream : mats.edge, 0, y, 0);
      sheet.castShadow = layer === 12;
      sheet.receiveShadow = layer === 12;
    }
    for (const edgeZ of [-pageDepth / 2, pageDepth / 2]) {
      for (let layer = 1; layer < 12; layer++) {
        const path = Array.from({ length: 31 }, (_, i) => {
          const x = side * (i / 30) * pageWidth;
          return [x, -.01 + layer * .033 + pageRise(x) - .004, edgeZ + Math.sign(edgeZ) * .009];
        });
        line(book, path, layer % 3 === 0 ? 0x68464b : 0x97716b, .52);
      }
    }
    const trim = roundedShape(4.55, 6.01, .15).getPoints(16).map(p =>
      [p.x + side * 2.42, -.277, p.y]);
    line(book, [...trim, trim[0]], 0xb9835d, .74);
  }

  const spine = mesh(book, new T.CylinderGeometry(.23, .23, 6.3, 32), mats.boardEdge, 0, -.14, 0);
  spine.rotation.x = Math.PI / 2;
  const ribbon = extrusion(book, roundedShape(.33, 1.43, .028), mats.scarf, .33, -.04, 3.14, .032);
  ribbon.rotation.x = -Math.PI / 2 + .14;
  for (const x of [-4.78, 4.78]) {
    for (const z of [-3.05, 3.05]) {
      block(book, mats.emboss, [x * .973, -.12, z], [.27, .21, .083]);
      block(book, mats.emboss, [x, -.12, z * .95], [.083, .21, .27]);
    }
  }
  return book;
}

export function makeTurnSheet(parent) {
  const hinge = group(parent, 0, .403, 0);
  const right = mesh(hinge, pageSurface(1, pageDepth - .015, pageWidth, .04), mats.cream);
  const left = mesh(hinge, pageSurface(-1, pageDepth - .015, pageWidth, .04), mats.cream);
  hinge.visible = false;
  return {
    set(angle, back) {
      hinge.visible = true;
      hinge.rotation.z = angle;
      right.visible = !back;
      left.visible = back;
    },
    hide() { hinge.visible = false; },
  };
}

export function makePrintedSpread(parent, tint) {
  const depth = pageDepth - .23;
  const width = pageWidth - .12;
  const ink = paper(0xffffff, {
    vertexColors: true, opacity: .70,
    transparent: true, depthWrite: false,
  });
  const cream = new T.Color(0xe9c69a);
  const pigment = new T.Color(tint);
  const pigmentMix = new T.Color();
  for (const side of [-1, 1]) {
    const geometry = pageSurface(side, depth, width, .012);
    const position = geometry.attributes.position;
    const colors = new Float32Array(position.count * 3);
    for (let i = 0; i < position.count; i++) {
      const along = position.getZ(i) / depth + .5;
      const across = Math.abs(position.getX(i)) / width;
      const wash = .17 + .29 * Math.sin(Math.PI * along) * Math.sin(Math.PI * across);
      pigmentMix.copy(cream).lerp(pigment, wash).toArray(colors, i * 3);
    }
    geometry.setAttribute("color", new T.BufferAttribute(colors, 3));
    const impression = mesh(parent, geometry, ink, 0, .405, 0);
    impression.castShadow = false;
  }
}

export function makeStar(parent) {
  const holder = group(parent);
  const points = [];
  for (let n = 0; n < 10; n++) {
    const angle = Math.PI / 2 + n * Math.PI / 5;
    const radius = n % 2 === 0 ? 1 : .445;
    points.push([Math.cos(angle)*radius,Math.sin(angle)*radius,0]);
  }
  const positions = [], colors = [];
  const palette = [0xffd269,0xffb44a,0xffeea0,0xf39741,0xffdf87].map(color => new T.Color(color));
  for (const side of [-1,1]) {
    for (let n = 0; n < 10; n++) {
      const next = points[(n+1)%10];
      positions.push(0,0,side*.39,...(side<0?next:points[n]),...(side<0?points[n]:next));
      const color = palette[n % palette.length];
      for (let i = 0; i < 3; i++) colors.push(color.r,color.g,color.b);
    }
  }
  const geometry = new T.BufferGeometry();
  geometry.setAttribute("position",new T.Float32BufferAttribute(positions,3));
  geometry.setAttribute("color",new T.Float32BufferAttribute(colors,3));
  geometry.computeVertexNormals();
  const shape = mesh(holder,geometry,paper(0xffffff,{
    vertexColors:true, emissive:0xf69335, emissiveIntensity:.49, roughness:.49,
  }));
  shape.castShadow = false;
  return holder;
}
