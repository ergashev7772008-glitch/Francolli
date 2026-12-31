import * as T from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";

// One transparent drawing surface over the accessible native scroll container.
// An orthographic camera keeps hook and rail coordinates in CSS pixels.
export type RackLayer = ReturnType<typeof createRack>;

function hangerParts() {
  const path = new T.CatmullRomCurve3(
    [
      [-7, 0, 0],
      [-6, 4.5, 0],
      [-2, 7, 0],
      [3, 6.7, 0],
      [7, 3, 0],
      [6.8, -2, 0],
      [1, -9, 0],
      [0, -13, 0],
      [0, -22, 0],
    ].map((p) => new T.Vector3(...p)),
  );
  const hook = join([
    new T.TubeGeometry(path, 30, 1.24, 8, false),
    new T.SphereGeometry(1.65, 10, 8).translate(-7, 0, 0),
    new T.CylinderGeometry(2.55, 3, 4, 14).translate(0, -19, 0),
  ]);

  const yoke = new T.Shape();
  yoke.moveTo(-47, -39);
  yoke.quadraticCurveTo(-47, -34, -42, -33);
  yoke.lineTo(-7, -20);
  yoke.quadraticCurveTo(0, -17, 7, -20);
  yoke.lineTo(42, -33);
  yoke.quadraticCurveTo(47, -34, 47, -39);
  yoke.lineTo(45, -43);
  yoke.quadraticCurveTo(0, -23, -45, -43);
  yoke.closePath();
  const bevel = {
    depth: 6,
    bevelThickness: 1,
    bevelSize: 1,
    bevelSegments: 3,
    curveSegments: 8,
  };
  const wood = new T.ExtrudeGeometry(yoke, bevel).translate(0, 0, -3);
  const bar = new T.Shape();
  bar.moveTo(-38, -26);
  bar.lineTo(-38, -20);
  bar.lineTo(38, -20);
  bar.lineTo(38, -26);
  bar.closePath();
  const clamp = new T.ExtrudeGeometry(bar, bevel).translate(0, 0, -3);
  const clips = join(
    [-1, 1].flatMap((side) => [
      new T.BoxGeometry(7.6, 13, 3).translate(side * 23, -31, 5),
      new T.BoxGeometry(8.5, 3, 4).translate(side * 23, -36, 5),
      new T.CylinderGeometry(1.9, 1.9, 8.5, 10)
        .rotateZ(Math.PI / 2)
        .translate(side * 23, -27, 7),
    ]),
  );
  return { hook, wood, clamp, clips };
}

function join(parts: T.BufferGeometry[]) {
  const geometry = mergeGeometries(parts)!;
  parts.forEach((g) => g.dispose());
  return geometry;
}

// A curved body and two raised sleeves; pants get two separate rounded legs.
// Bend at the shoulder/waist is fixed. Deflection grows towards the hem.
function surface(slot: number) {
  const g = new T.PlaneGeometry(1, 1, 32, 26);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i),
      u = Math.abs(x),
      t = 0.5 - p.getY(i);
    const bulge = (x: number) => Math.sqrt(Math.max(0, 1 - x * x));
    let z: number;
    if (slot === 0) {
      const shoulder = 0.31 + 0.065 * Math.exp(-((t - 0.22) ** 2) * 21);
      const chest = 0.143 * bulge(x / shoulder);
      const sleeve = 0.1 * bulge((u - (0.31 + 0.1 * t)) / 0.11);
      z = Math.max(chest, sleeve) * (0.84 + 0.16 * Math.sin(Math.PI * t));
    } else if (slot === 1) {
      z = 0.15 * bulge((u - 0.245) / 0.26) + 0.04 * bulge(x / 0.5) * (1 - t);
    } else {
      z = 0.15 * bulge(x / 0.52) * bulge((t - 0.58) / 0.56);
    }
    p.setZ(i, z);
  }
  g.computeVertexNormals();
  return g;
}

function hardware(metal: boolean) {
  return new T.ShaderMaterial({
    uniforms: { metal: { value: metal } },
    vertexShader: `
      varying vec3 N;
      varying vec3 local;
      void main(){
        N=normalMatrix*normal;
        local=position;
        gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);
      }`,
    fragmentShader: `
      varying vec3 N;
      varying vec3 local;
      uniform bool metal;
      void main(){
        vec3 n=normalize(N);
        float key=dot(n,normalize(vec3(-.4,.8,.55)));
        float spec=pow(max(0.,dot(n,normalize(vec3(-.25,.44,.85)))),14.);
        if(metal){
          vec3 brass=mix(vec3(.23,.14,.065),vec3(.95,.78,.49),.48+.44*key);
          float glint=pow(abs(sin(5.*n.y+1.1*n.x)),8.);
          gl_FragColor=vec4(brass*(.72+.36*glint)+vec3(.55*spec+.24*glint),1.);
        } else {
          float grain=.022*sin(3.*local.y+sin(local.x*.19)+.7*abs(local.x))+.018*cos(8.*local.y);
          vec3 walnut=vec3(.50,.273,.131)+grain+local.y*.0015;
          gl_FragColor=vec4(walnut*(.7+.64*key)+vec3(.23*spec),1.);
        }
      }`,
  });
}

function fabric() {
  return new T.ShaderMaterial({
    uniforms: {
      print: { value: null },
      sway: { value: 0 },
      softness: { value: 0 },
    },
    vertexShader: `
      varying vec2 st;
      varying float light;
      uniform float sway;
      uniform float softness;
      void main(){
        st=uv;
        float t=1.-uv.y;
        vec3 p=position;
        float ripple=sin(uv.x*32.+t*1.9);
        p.x+=sway*t*t*.66;
        p.z+=abs(sway)*t*(.12+.12*ripple);
        p.z+=.003*softness*sin(uv.x*39.+t*4.)*t;
        vec3 n=normalize(normalMatrix*normal);
        light=clamp(.91+.13*dot(n,normalize(vec3(-.65,.44,.82)))+.022*ripple*t*softness,.78,1.06);
        gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
      }`,
    fragmentShader: `
      varying vec2 st;
      varying float light;
      uniform sampler2D print;
      void main(){
        vec4 c=texture2D(print,st);
        if(c.a<.42) discard;
        gl_FragColor=vec4(c.rgb*light,1.);
      }`,
  });
}

export function createRack(canvas: HTMLCanvasElement) {
  const renderer = new T.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const camera = new T.OrthographicCamera(0, 1, 1, 0, 1, 2000);
  camera.position.z = 900;
  const scene = new T.Scene();
  const shapes = hangerParts();
  const shells = [0, 1, 2].map(surface);
  const brass = hardware(true),
    walnut = hardware(false);
  const textures = new Map<string, T.Texture>();
  function textureFor(image: HTMLImageElement) {
    let map = textures.get(image.src);
    if (!map) {
      if (textures.size >= 10) {
        const oldest = textures.keys().next().value!;
        textures.get(oldest)!.dispose();
        textures.delete(oldest);
      }
      map = new T.Texture(image);
      map.needsUpdate = true;
    } else textures.delete(image.src);
    textures.set(image.src, map);
    return map;
  }
  function assemble() {
    const pivot = new T.Group();
    const hook = new T.Mesh(shapes.hook, brass);
    const bar = new T.Mesh(shapes.wood, walnut);
    const clips = new T.Mesh(shapes.clips, brass);
    const garment = new T.Mesh(shells[0], fabric());
    pivot.add(hook, bar, clips, garment);
    scene.add(pivot);
    return { pivot, hook, bar, clips, garment };
  }
  const pool: ReturnType<typeof assemble>[] = [];
  let height = 0,
    width = 0,
    used = 0;
  let resolution = Math.min(window.devicePixelRatio || 1, 2);
  renderer.setPixelRatio(resolution);
  return {
    lowerResolution() {
      if (resolution <= 1) return false;
      resolution = 1;
      renderer.setPixelRatio(resolution);
      return true;
    },
    begin(w: number, h: number) {
      if (w !== width || h !== height) {
        width = w;
        height = h;
        renderer.setSize(w, h, false);
        camera.right = w;
        camera.top = h;
        camera.updateProjectionMatrix();
      }
      used = 0;
    },
    draw(
      image: HTMLImageElement,
      slot: number,
      x: number,
      pitch: number,
      angle: number,
      yaw: number,
      scale: number,
      hem: number,
    ) {
      if (!height || !width || !image.naturalHeight) return false;
      const rig = pool[used] ?? (pool[used] = assemble());
      used++;
      const { pivot, hook, bar, clips, garment } = rig;
      const shelf = slot >= 2,
        pants = slot === 1;
      const unit = height / 200;
      const top = shelf ? 46 : pants ? 31 : 24;
      const ratio = image.naturalWidth / image.naturalHeight;
      const w = Math.min((pitch / unit) * 0.9, ratio * (170 - top));
      const h = w / ratio;
      pivot.visible = true;
      pivot.position.set(x, height * (shelf ? 0.14 : 0.92), scale * 18);
      pivot.rotation.set(0, yaw, angle, "ZXY");
      pivot.scale.setScalar(unit * scale);
      hook.visible = bar.visible = !shelf;
      clips.visible = pants;
      bar.geometry = pants ? shapes.clamp : shapes.wood;
      bar.scale.x = pants ? w / 60 : w / 105;
      clips.scale.x = bar.scale.x;
      clips.position.z = 13;
      garment.geometry = shells[shelf ? 2 : slot];
      garment.scale.set(w, h, w);
      garment.position.set(0, shelf ? h / 2 : -top - h / 2, 5);
      garment.material.uniforms.print.value = textureFor(image);
      garment.material.uniforms.sway.value = shelf
        ? 0
        : hem * (pants ? 1.5 : 1);
      garment.material.uniforms.softness.value = shelf ? 0 : 1;
      return true;
    },
    end() {
      for (let i = used; i < pool.length; i++) pool[i].pivot.visible = false;
      if (width && height) renderer.render(scene, camera);
    },
    dispose() {
      textures.forEach((t) => t.dispose());
      pool.forEach((r) => r.garment.material.dispose());
      [...Object.values(shapes), ...shells, brass, walnut].forEach((g) =>
        g.dispose(),
      );
      renderer.dispose();
    },
  };
}
