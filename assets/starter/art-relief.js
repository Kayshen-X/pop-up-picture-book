import * as T from "three";
import { makePrintedSpread, pageRise } from "./paper-world.js";
import { reliefs } from "./reliefs.js";

const sourceSize = [450, 300];

export function loadReliefTextures(names) {
  const loader = new T.TextureLoader();
  return Promise.all(names.map(async (name) => {
    const texture = await loader.loadAsync(`assets/${name}.webp`);
    texture.colorSpace = T.SRGBColorSpace;
    texture.anisotropy = 4;
    return texture;
  }));
}

function parsePath(path) {
  return path.split(" ").map(point => point.split(",").map(Number));
}

function cutout(root, texture, { z, y, edge, path, baseline, holes = [], angle = 0 }) {
  const pixels = parsePath(path);
  const bottom = baseline ?? Math.max(...pixels.map(([,v]) => v));
  const worldScale = .0217;
  const toWorld = ([u,v]) => new T.Vector2((u - 225) * worldScale, (bottom - v) * worldScale);
  const points = pixels.map(toWorld);
  const left = Math.min(...points.map(p => p.x));
  const right = Math.max(...points.map(p => p.x));
  const center = (left + right) / 2;
  const panel = new T.Group();
  panel.position.set(center, 0, z);
  panel.rotation.y = angle;
  root.add(panel);
  const shape = new T.Shape(points);
  shape.holes = holes.map(hole => new T.Path(parsePath(hole).map(toWorld)));
  const depth = .115 + (z + 2.5) * .009;
  const base = new T.ExtrudeGeometry(shape, {
    depth, bevelEnabled: true, bevelThickness: .014, bevelSize: .012, bevelSegments: 1,
    steps: 1, curveSegments: 1,
  });
  const position = base.attributes.position;
  const uv = base.attributes.uv;
  for (let i = 0; i < position.count; i++) {
    uv.setXY(i, (position.getX(i) / worldScale + 225) / sourceSize[0],
      1 - (bottom - position.getY(i) / worldScale) / sourceSize[1]);
  }
  const front = new T.MeshBasicMaterial({ map: texture, side: T.FrontSide, toneMapped: false });
  const reverse = new T.MeshBasicMaterial({ map: texture, color: 0xb49eb4, side: T.BackSide, toneMapped: false });
  // The cut faces keep the original print. A separately lit edge shows the paper thickness.
  const edgeMaterial = new T.MeshStandardMaterial({ color: edge, roughness: .94 });
  const print = new T.Mesh(base, [front, edgeMaterial]);
  print.position.set(-center, y, 0);
  print.castShadow = true;
  panel.add(print);

  const backside = new T.ShapeGeometry(shape);
  const rearUV = backside.attributes.uv;
  const rearPosition = backside.attributes.position;
  for (let i = 0; i < rearPosition.count; i++) {
    rearUV.setXY(i, (rearPosition.getX(i) / worldScale + 225) / sourceSize[0],
      1 - (bottom - rearPosition.getY(i) / worldScale) / sourceSize[1]);
  }
  const back = new T.Mesh(backside, reverse);
  back.position.set(-center, y, -.006);
  panel.add(back);

  const baseHeight = .40 + pageRise(center);
  const tab = new T.Shape();
  const rise = Math.min(.44, Math.max(.20, bottom * .002));
  tab.moveTo(0, 0);
  tab.lineTo(-.32, 0);
  tab.lineTo(0, rise);
  tab.lineTo(0, 0);

  if (y - baseHeight < .5) {
    const stand = new T.Mesh(new T.ExtrudeGeometry(tab, { depth: .065, bevelEnabled: false }), edgeMaterial);
    stand.position.set(0, Math.min(baseHeight, y), .085);
    stand.rotation.y = -Math.PI / 2;
    stand.castShadow = true;
    panel.add(stand);
  } else {
    const prop = new T.Mesh(new T.CylinderGeometry(.010, .010, y-baseHeight, 6),
      new T.MeshStandardMaterial({ color: 0xeab7a8, transparent: true, opacity: .30, roughness: .8 }));
    prop.position.set(0, (y + baseHeight) / 2, 0);
    panel.add(prop);
  }
}

export function makeChapter(parent, name, texture) {
  const root = new T.Group();
  parent.add(root);
  const stage = reliefs[name];
  if (!stage) throw new Error(`Missing paper scene for ${name}`);
  if (stage.paper) makePrintedSpread(root, stage.paper);
  for (const piece of stage.pieces) cutout(root, texture, piece);
  return { root, target: stage.target };
}
