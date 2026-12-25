/* The three live 3D views: the bracket being made, the machines, and the parts.
   Everything is modelled in code. One unit is 100 mm. */
const SCENES = (() => {
  if (!window.THREE) return null;
  const T = THREE, PI = Math.PI;
  const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = u => u * u * (3 - 2 * u);
  const mix = (a, b, u) => a + (b - a) * u;
  const still = matchMedia("(prefers-reduced-motion:reduce)").matches;

  /* ---------- materials and small builders ---------- */
  const mat = (hex, roughness, metalness, more) => {
    const m = new T.MeshStandardMaterial({ roughness, metalness, ...more });
    m.color.set(hex).convertSRGBToLinear();
    return m;
  };
  const palette = () => {
    const hot = mat(0x2450e0, .4, .1, { side: T.DoubleSide });
    hot.emissive.set(0x1d3fc4).convertSRGBToLinear(); hot.emissiveIntensity = .55;
    const glow = new T.MeshBasicMaterial({ color: 0xffffff });
    return {
      raw: mat(0x4a5157, .55, .5), bright: mat(0xf4f6f7, .3, .7, { side: T.DoubleSide }), hot, glow,
      weld: mat(0xb9bec1, .32, .9), tool: mat(0x8d9499, .25, .95), insert: mat(0x2450e0, .35, .2),
      paint: mat(0xe99d06, .48, .05), body: mat(0xf0f1ec, .5, .06), dark: mat(0x2c3236, .6, .25),
      steel: mat(0xc6cbcd, .3, .85), slot: mat(0x4b5257, .6, .5), bad: mat(0xd33a22, .5, .05),
      screen: mat(0x2f62f0, .4, .1), glass: mat(0x9fc0cc, .1, .1, { transparent: true, opacity: .28, depthWrite: false })
    };
  };
  const mesh = (g, m, parent, x = 0, y = 0, z = 0) => {
    const o = new T.Mesh(g, m);
    o.castShadow = o.receiveShadow = true;
    o.position.set(x, y, z);
    if (parent) parent.add(o);
    return o;
  };
  const edgeLine = new T.LineBasicMaterial({ color: 0x15181a, transparent: true, opacity: .28 });
  /* box standing on y */
  const box = (w, h, d, m, parent, x = 0, y = 0, z = 0) => {
    const g = new T.BoxGeometry(w, h, d), o = mesh(g, m, parent, x, y + h / 2, z);
    o.add(new T.LineSegments(new T.EdgesGeometry(g), edgeLine));
    return o;
  };
  const cyl = (r, h, m, parent, x = 0, y = 0, z = 0, axis = "y", open = false, r2 = r) => {
    const g = new T.CylinderGeometry(r, r2, h, 44, 1, open);
    if (axis === "z") g.rotateX(PI / 2);
    if (axis === "x") g.rotateZ(PI / 2);
    return mesh(g, m, parent, x, y, z);
  };
  const plate = (shape, t, m, parent, b = .03) => {
    const g = new T.ExtrudeGeometry(shape, { depth: t - 2 * b, bevelThickness: b, bevelSize: b, bevelOffset: -b, bevelSegments: 1, curveSegments: 30 });
    g.translate(0, 0, b);
    return mesh(g, m, parent);
  };
  const hole = (shape, x, y, r) => { const p = new T.Path(); p.absarc(x, y, r, 0, PI * 2, true); shape.holes.push(p); return shape; };
  const roundRect = (w, h, r) => {
    const s = new T.Shape(), x = w / 2, y = h / 2;
    s.moveTo(-x + r, -y); s.lineTo(x - r, -y); s.absarc(x - r, -y + r, r, -PI / 2, 0);
    s.lineTo(x, y - r); s.absarc(x - r, y - r, r, 0, PI / 2);
    s.lineTo(-x + r, y); s.absarc(-x + r, y - r, r, PI / 2, PI);
    s.lineTo(-x, -y + r); s.absarc(-x + r, -y + r, r, PI, PI * 1.5);
    return s;
  };
  const disc = (ri, ro, m, parent, x, y, z, back) => {
    const o = mesh(new T.RingGeometry(ri, ro, 48), m, parent, x, y, z);
    if (back) o.rotation.y = PI;
    o.castShadow = false;
    return o;
  };
  const op = (o, name) => { o.userData.op = name; return o; };

  /* ---------- a view: renderer, light, camera you can drag ---------- */
  function studio(renderer) {
    const s = new T.Scene(), lamp = (v, x, y, z, w, h, d) => {
      const m = new T.Mesh(new T.BoxGeometry(w, h, d), new T.MeshBasicMaterial());
      m.material.color.setScalar(v); m.position.set(x, y, z); s.add(m);
    };
    const room = new T.Mesh(new T.BoxGeometry(40, 24, 40), new T.MeshBasicMaterial({ side: T.BackSide }));
    room.material.color.setScalar(.42); s.add(room);
    lamp(.16, 0, -11, 0, 38, 1, 38);
    lamp(7, -4, 11, 2, 16, .5, 5); lamp(5, 6, 11, -8, 12, .5, 4);
    lamp(4, -18, 3, 4, .5, 10, 8); lamp(2.4, 18, 4, 2, .5, 12, 5); lamp(.05, 6, 2, 19, 7, 14, .5);
    const p = new T.PMREMGenerator(renderer), tex = p.fromScene(s, .03).texture;
    p.dispose();
    return tex;
  }

  function view(canvas, { yaw = .6, pitch = .35, minPitch = .05, sunAt = [-1.1, 2.4, 1.3], sunlight = 1.15 } = {}) {
    let r;
    try { r = new T.WebGLRenderer({ canvas, antialias: true, alpha: true }); } catch (e) { return null; }
    r.setPixelRatio(Math.min(devicePixelRatio || 1, 2));
    r.outputEncoding = T.sRGBEncoding;
    r.toneMapping = T.LinearToneMapping;
    r.toneMappingExposure = .8;
    r.shadowMap.enabled = true;
    r.shadowMap.type = T.PCFSoftShadowMap;
    const scene = new T.Scene(), cam = new T.PerspectiveCamera(26, 1, .5, 600);
    scene.environment = studio(r);
    const sun = new T.DirectionalLight(0xffffff, sunlight);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -.0006; sun.shadow.normalBias = .03;
    scene.add(sun, sun.target);
    const floor = new T.Mesh(new T.PlaneGeometry(400, 400), new T.ShadowMaterial({ opacity: .3 }));
    floor.rotation.x = -PI / 2; floor.receiveShadow = true; scene.add(floor);

    const v = { scene, canvas, yaw, pitch, dirty: true, tick: null, touched: false, centre: new T.Vector3(), radius: 6 };
    const right = new T.Vector3(), up = new T.Vector3(), back = new T.Vector3(), aim = new T.Vector3(), corner = new T.Vector3();
    /* with a box set, centre it on screen and step back until all eight corners are in view */
    const fitBox = (th, tv) => {
      back.set(Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch));
      right.set(Math.cos(v.yaw), 0, -Math.sin(v.yaw)); up.crossVectors(back, right);
      const { min, max } = v.box, all = [];
      v.box.getCenter(aim);
      for (let i = 0; i < 8; i++) { corner.set(i & 1 ? max.x : min.x, i & 2 ? max.y : min.y, i & 4 ? max.z : min.z).sub(aim); all.push([corner.dot(right), corner.dot(up), corner.dot(back)]); }
      let sx = 0, sy = 0, dist = 0;
      for (let pass = 0; pass < 4; pass++) {
        dist = Math.max(...all.map(([a, b, c]) => Math.max(Math.abs(a - sx) / th, Math.abs(b - sy) / tv) + c));
        const mid = (k, s) => { const p = all.map(q => (q[k] - s) / (dist - q[2])); return (Math.max(...p) + Math.min(...p)) / 2 * dist; };
        sx += mid(0, sx); sy += mid(1, sy);
      }
      aim.addScaledVector(right, sx).addScaledVector(up, sy);
      cam.position.copy(aim).addScaledVector(back, dist * 1.07); cam.lookAt(aim);
    };
    const place = () => {
      const half = cam.fov * PI / 360, side = Math.atan(Math.tan(half) * cam.aspect);
      if (v.box) return fitBox(Math.tan(side), Math.tan(half));
      const dist = v.radius / Math.sin(Math.min(half, side));
      cam.position.set(Math.sin(v.yaw) * Math.cos(v.pitch), Math.sin(v.pitch), Math.cos(v.yaw) * Math.cos(v.pitch)).multiplyScalar(dist).add(v.centre);
      cam.lookAt(v.centre);
    };
    v.frame = (x, y, z, radius) => {
      v.centre.set(x, y, z); v.radius = radius;
      sun.target.position.copy(v.centre);
      sun.position.set(x + radius * sunAt[0], y + radius * sunAt[1], z + radius * sunAt[2]);
      const c = sun.shadow.camera, s = radius * 1.5;
      c.left = c.bottom = -s; c.right = c.top = s; c.near = .1; c.far = radius * 7; c.updateProjectionMatrix();
      v.dirty = true;
    };
    const resize = () => {
      const w = canvas.parentElement.clientWidth, h = canvas.parentElement.clientHeight;
      if (!w || !h) return;
      r.setSize(w, h, false); cam.aspect = w / h; cam.updateProjectionMatrix(); v.dirty = true;
    };
    const sizeWatch = new ResizeObserver(resize);
    sizeWatch.observe(canvas.parentElement); resize();

    let last = null;
    canvas.addEventListener("pointerdown", e => { last = [e.clientX, e.clientY]; v.touched = true; canvas.setPointerCapture(e.pointerId); canvas.classList.add("held"); });
    canvas.addEventListener("pointermove", e => {
      if (!last) return;
      v.yaw -= (e.clientX - last[0]) * .009;
      v.pitch = clamp(v.pitch + (e.clientY - last[1]) * .006, minPitch, 1.35);
      last = [e.clientX, e.clientY]; v.dirty = true;
    });
    const drop = () => { last = null; canvas.classList.remove("held"); };
    canvas.addEventListener("pointerup", drop); canvas.addEventListener("pointercancel", drop);
    canvas.addEventListener("keydown", e => {
      const k = { ArrowLeft: [-.15, 0], ArrowRight: [.15, 0], ArrowUp: [0, .1], ArrowDown: [0, -.1] }[e.key];
      if (!k) return;
      e.preventDefault(); v.touched = true; v.yaw += k[0]; v.pitch = clamp(v.pitch + k[1], minPitch, 1.35); v.dirty = true;
    });

    let seen = true, before = 0;
    const seenWatch = new IntersectionObserver(e => { seen = e[e.length - 1].isIntersecting; });
    seenWatch.observe(canvas);
    const loop = now => {
      requestAnimationFrame(loop);
      const dt = Math.min(.05, (now - before) / 1000); before = now;
      if (!seen) return;
      if (v.tick) v.tick(dt);
      if (v.dirty) { v.dirty = false; place(); r.render(scene, cam); }
    };
    requestAnimationFrame(loop);
    v.snap = () => { place(); r.render(scene, cam); return canvas.toDataURL("image/webp", .9); };
    return v;
  }

  /* ---------- bucket top bracket, with every stage of making it ----------
     fillet: draw the welds as rippled fillets in the corners instead of rows of beads */
  function bracket(M, skin = M.raw, fillet = false) {
    const faced = M.faced || M.bright;
    const g = new T.Group(), t = .36, earZ = 1.2, earT = .36, bossL = .42, R = .66, r = .37, px = 2.15, py = 1.8;
    const spots = [];
    for (const z of [2.1, -2.1]) for (const x of [-2.75, -.92, .92, 2.75]) spots.push([z > 0 ? x : -x, z]);

    const baseShape = roundRect(6.8, 5, .28);
    spots.forEach(([x, z]) => hole(baseShape, x, -z, .19));
    const base = plate(baseShape, t, skin, g); base.rotation.x = -PI / 2;
    const drilled = spots.map(([x, z]) => ({
      plug: cyl(.2, t - .01, skin, g, x, t / 2, z),
      skin: op(cyl(.186, t, M.bright, g, x, t / 2, z, "y", true), "drill"),
      rim: op((() => { const o = disc(.18, .27, faced, g, x, t + .006, z); o.rotation.x = -PI / 2; return o; })(), "drill")
    }));

    const ear = new T.Shape();
    ear.moveTo(-2.75, 0); ear.lineTo(2.75, 0);
    ear.absarc(px, py, .86, -.25, 2.3, false);
    ear.quadraticCurveTo(0, .35, -px - .86 * Math.cos(2.3), py + .86 * Math.sin(2.3));
    ear.absarc(-px, py, .86, PI - 2.3, PI + .25, false);
    ear.lineTo(-2.75, 0);
    hole(ear, px, py, r); hole(ear, -px, py, r);

    const sides = [1, -1].map(s => {
      const e = new T.Group(); g.add(e);
      plate(ear, earT, skin, e).position.set(0, t, s * earZ - earT / 2);
      const face = s * (earZ + earT / 2 + bossL);
      const bosses = new T.Group(); e.add(bosses);
      const milled = [], bored = [], plugs = [];
      for (const x of [-px, px]) {
        const ring = new T.Shape(); ring.absarc(0, 0, R, 0, PI * 2); hole(ring, 0, 0, r);
        plate(ring, bossL, skin, bosses).position.set(x, py + t, s > 0 ? earZ + earT / 2 : -earZ - earT / 2 - bossL);
        const len = earT + bossL, mid = s * (earZ + bossL / 2);
        plugs.push(cyl(r + .01, len - .01, skin, bosses, x, py + t, mid, "z"));
        milled.push(op(disc(r, R - .03, faced, bosses, x, py + t, face + s * .006, s < 0), "mill"));
        const cap = disc(0, r + .01, faced, bosses, x, py + t, face + s * .008, s < 0);
        milled.push(cap); plugs.push(cap); cap.userData.cap = true;
        bored.push(op(cyl(r - .006, len, M.bright, bosses, x, py + t, mid, "z", true), "bore"));
      }
      return { e, bosses, milled, bored, plugs, s, face };
    });
    const rib = box(.34, 1.05, earZ * 2 - earT, skin, g, 0, t, 0);

    /* weld beads: a row of small overlapping drops, or flattened ones set into the corner for a fillet */
    const beads = [], along = [], off = fillet ? 0 : .03, lift = fillet ? 0 : .04, count = (len, n) => fillet ? Math.round(len / .055) : n;
    const run = (a, b, n) => {
      const way = new T.Vector3(...b).sub(new T.Vector3(...a)); n = count(way.length(), n); way.normalize();
      for (let i = 0; i <= n; i++) { beads.push(a.map((v, k) => mix(v, b[k], i / n))); along.push(way); }
    };
    const w = earZ + earT / 2 + off;
    const around = (x, z) => {
      const n = count(PI * 2 * R, 44);
      for (let i = 0; i <= n; i++) { const a = i / n * PI * 2; beads.push([x + Math.cos(a) * (R + off), py + t + Math.sin(a) * (R + off), z]); along.push(new T.Vector3(-Math.sin(a), Math.cos(a), 0)); }
    };
    run([-2.6, t + lift, w], [2.6, t + lift, w], 62);
    for (const x of [-px, px]) around(x, w);
    run([2.6, t + lift, -w], [-2.6, t + lift, -w], 62);
    for (const x of [px, -px]) around(x, -w);
    for (const x of [.2, -.2]) { run([x, t + .04, earZ - earT / 2 - .02], [x, t + .04, -earZ + earT / 2 + .02], 26); run([x, t + 1, earZ - earT / 2 - .02], [x, t + .05, earZ - earT / 2 - .02], 14); }
    const weld = new T.InstancedMesh(new T.SphereGeometry(fillet ? .125 : .085, fillet ? 16 : 10, fillet ? 12 : 8), M.weld, beads.length);
    const at = new T.Matrix4(), turn = new T.Quaternion(), spot = new T.Vector3(), xAxis = new T.Vector3(1, 0, 0), squash = new T.Vector3(fillet ? .8 : 1, 1, 1);
    beads.forEach((b, i) => weld.setMatrixAt(i, at.compose(spot.set(...b), fillet ? turn.setFromUnitVectors(xAxis, along[i]) : turn, squash)));
    weld.castShadow = true; weld.frustumCulled = false; g.add(weld);
    const spark = new T.Mesh(new T.SphereGeometry(.13, 16, 12), M.glow), flash = new T.PointLight(0xbfd4ff, 0, 7, 2);
    spark.add(flash); g.add(spark);

    const pins = [-px, px].map(x => {
      const p = new T.Group(); g.add(p);
      cyl(r - .02, 3.7, M.steel, p, 0, 0, 0, "z"); cyl(r - .09, 3.8, M.steel, p, 0, 0, 0, "z");
      p.position.set(x, py + t, 0); return p;
    });

    /* cutting tools */
    const cutter = new T.Group(); g.add(cutter);
    cyl(.82, .3, M.tool, cutter, 0, 0, .2, "z"); cyl(.42, 1.5, M.dark, cutter, 0, 0, 1.1, "z");
    for (let i = 0; i < 8; i++) { const a = i / 8 * PI * 2; mesh(new T.BoxGeometry(.18, .18, .16), M.insert, cutter, Math.cos(a) * .74, Math.sin(a) * .74, .06); }
    const drill = new T.Group(); g.add(drill);
    cyl(.18, 1.9, M.tool, drill, 0, 1.15, 0); cyl(.18, .2, M.tool, drill, 0, .1, 0, "y", false, .01); cyl(.4, .8, M.dark, drill, 0, 2.4, 0);
    const flute = new T.Mesh(new T.TorusGeometry(.17, .025, 6, 18), M.dark);
    for (let i = 0; i < 7; i++) { const f = flute.clone(); f.rotation.set(PI / 2 - .5, 0, 0); f.position.y = .35 + i * .25; drill.add(f); }
    const bar = new T.Group(); g.add(bar);
    cyl(.24, 5, M.tool, bar, 0, 0, 2.5, "z"); cyl(.6, 1, M.dark, bar, 0, 0, 5.2, "z"); mesh(new T.BoxGeometry(.16, .3, .16), M.insert, bar, 0, .24, .1);

    /* t: 0 cut, 1 welded, 2 milled, 3 drilled, 4 bored */
    const set = T4 => {
      const u = clamp(T4), apart = 1 - ease(clamp(u / .42)), arc = clamp((u - .46) / .5);
      sides.forEach(({ e, bosses, s }) => { e.position.set(0, apart * .5, s * apart * 1.7); bosses.position.z = s * apart * 1.25; });
      rib.position.y = t + 1.05 / 2 + apart * 2.7;
      base.position.y = 0;
      const n = Math.floor(arc * beads.length); weld.count = n;
      const lit = arc > 0 && arc < 1; spark.visible = lit; flash.intensity = lit ? 3 + Math.random() * 3 : 0;
      if (lit) spark.position.set(...beads[Math.min(n, beads.length - 1)]);

      const m = clamp(T4 - 1), dr = clamp(T4 - 2), bo = clamp(T4 - 3);
      const visit = (p, N) => { const k = Math.min(N - 1, Math.floor(p * N)), q = p * N - k; return [k, q, q < .4 ? ease(q / .4) : q > .62 ? 1 - ease((q - .62) / .38) : 1]; };
      { const [k, q, deep] = visit(m, 4), s = k < 2 ? 1 : -1, x = [-px, px, px, -px][k], sd = sides[k < 2 ? 0 : 1];
        const live = m > 0 && m < 1; cutter.visible = live;
        if (live) { const slide = q < .4 ? 0 : (q - .4) * .5; cutter.position.set(x + slide, py + t, sd.face + s * (1 - deep) * 2.2); cutter.rotation.set(0, s > 0 ? 0 : PI, m * 90 * s); }
        const done = j => m >= 1 || m * 4 > j + .5, order = [0, 1, 3, 2];
        sides.forEach((sd, si) => sd.milled.forEach((f, i) => { const j = order.indexOf(si * 2 + (i >> 1)); f.userData.cut = done(j); })); }
      { const [k, , deep] = visit(dr, 8), live = dr > 0 && dr < 1; drill.visible = live;
        if (live) { drill.position.set(spots[k][0], t + 1.1 - deep * 1.5, spots[k][1]); drill.rotation.y = dr * 160; }
        drilled.forEach((d, i) => { const ok = dr >= 1 || dr * 8 > i + .45; d.plug.visible = !ok; d.skin.visible = d.rim.visible = ok; }); }
      { const p = clamp(bo / .78), [k, q] = visit(p, 2), live = bo > 0 && p < 1; bar.visible = live;
        const depth = q < .6 ? q / .6 : 1 - (q - .6) / .4;
        if (live) { bar.position.set([-px, px][k], py + t, mix(3.6, -2.3, ease(depth))); bar.rotation.z = p * 120; }
        const tip = mix(3.6, -2.3, ease(clamp(q / .6)));
        sides.forEach(sd => [0, 1].forEach(i => {
          const ok = p >= 1 || k > i || (k === i && live && tip < sd.s * 1.2);
          sd.bored[i].visible = ok; sd.plugs[i * 2].visible = !ok;
          sd.milled[i * 2].visible = sd.milled[i * 2].userData.cut; sd.milled[i * 2 + 1].visible = sd.milled[i * 2 + 1].userData.cut && !ok;
        }));
        const slide = ease(clamp((bo - .8) / .2)); pins.forEach((p, i) => { p.visible = bo > .8; p.position.z = mix(4.4, 0, slide); }); }
      return apart;
    };
    return { group: g, set, pins };
  }

  /* ---------- hero ---------- */
  /* freshly faced steel: fine turning marks, and the light and dark fan they give */
  function facedSteel() {
    const c = document.createElement("canvas"), n = c.width = c.height = 512, x = c.getContext("2d");
    x.fillStyle = "#c3c8ca"; x.fillRect(0, 0, n, n);
    if (x.createConicGradient) {
      const fan = x.createConicGradient(.6, n / 2, n / 2);
      [0, .13, .27, .4, .5, .63, .77, .9, 1].forEach((p, i) => fan.addColorStop(p, i % 2 ? "rgba(70,76,80,.42)" : "rgba(255,255,255,.55)"));
      x.fillStyle = fan; x.fillRect(0, 0, n, n);
    }
    for (let r = 4; r < n * .72; r += 5) { x.strokeStyle = r % 2 ? "rgba(40,46,50,.16)" : "rgba(255,255,255,.2)"; x.lineWidth = 1.6; x.beginPath(); x.arc(n / 2, n / 2, r, 0, PI * 2); x.stroke(); }
    const map = new T.CanvasTexture(c); map.encoding = T.sRGBEncoding; map.anisotropy = 8;
    return mat(0xffffff, .42, .45, { side: T.DoubleSide, map });
  }

  function hero(canvas, onStage) {
    const v = view(canvas, { yaw: -.62, pitch: .42, sunAt: [-1.9, 1.8, 1.3], sunlight: 1.7 });
    if (!v) return null;
    const M = Object.assign(palette(), { raw: mat(0x4d545a, .58, .42), weld: mat(0x6f7579, .5, .6), bright: mat(0xd3d7d9, .36, .7, { side: T.DoubleSide }), faced: facedSteel() });
    const b = bracket(M, M.raw, true);
    v.scene.add(b.group); v.frame(0, 1.25, 0, 4.25);
    let t = 4, playing = false;
    const api = {
      get t() { return t; }, get playing() { return playing; }, v,
      set(n) { t = clamp(n, 0, 4); v.radius = mix(4.1, 5.5, b.set(t)); if (!v.touched) v.yaw = mix(-.42, -.72, t / 4); v.dirty = true; onStage(t, playing); },
      play() { if (t >= 3.99) t = 0; playing = true; api.set(t); },
      stop() { playing = false; onStage(t, playing); }
    };
    v.tick = dt => {
      if (playing) {
        const whole = Math.floor(t);
        t += dt * [.42, .3, .26, .34][Math.min(3, whole)];
        if (t >= 4) { t = 4; playing = false; }
        api.set(t);
      }
    };
    api.set(4);
    return api;
  }

  /* ---------- parts ---------- */
  const lay = o => { o.rotation.x = -PI / 2; return o; };
  const PARTS = {
    bracket(M) { const b = bracket(M, M.paint); b.set(4); b.group.userData.frame = [0, 1.25, 0, 4.4]; b.pins.forEach(p => { p.visible = false; }); return b.group; },
    link(M) {
      const g = new T.Group(), s = new T.Shape(), a = 3.4;
      s.absarc(a, 0, 1.05, -2.4, 2.4, false);
      s.bezierCurveTo(1.8, .42, 1.2, .52, 0, .52); s.bezierCurveTo(-1.2, .52, -1.8, .42, -a - 1.05 * Math.cos(2.4), 1.05 * Math.sin(2.4));
      s.absarc(-a, 0, 1.05, PI - 2.4, PI + 2.4, false);
      s.bezierCurveTo(-1.8, -.42, -1.2, -.52, 0, -.52); s.bezierCurveTo(1.2, -.52, 1.8, -.42, a + 1.05 * Math.cos(2.4), -1.05 * Math.sin(2.4));
      hole(s, a, 0, .5); hole(s, -a, 0, .5);
      const arm = new T.Group(); g.add(arm);
      plate(s, .55, M.paint, arm).position.z = -.275;
      for (const x of [-a, a]) {
        for (const k of [1, -1]) {
          const ring = new T.Shape(); ring.absarc(0, 0, .82, 0, PI * 2); hole(ring, 0, 0, .5);
          plate(ring, .24, M.paint, arm).position.set(x, 0, k > 0 ? .275 : -.515);
          op(disc(.5, .79, M.bright, arm, x, 0, k * .522, k < 0), "mill");
        }
        op(cyl(.492, 1.03, M.bright, arm, x, 0, 0, "z", true), "bore");
      }
      arm.rotation.set(-PI / 2 + .0, 0, 0); arm.position.y = .53;
      g.userData.frame = [0, .4, 0, 4.1];
      return g;
    },
    guard(M) {
      const g = new T.Group();
      for (const x of [-2.35, 2.35]) {
        const f = roundRect(1.15, 5, .12); hole(f, 0, 2.1, .2); hole(f, 0, -2.1, .2);
        lay(plate(f, .24, M.paint, g)).position.x = x;
        for (const z of [-2.1, 2.1]) { op(cyl(.194, .25, M.bright, g, x, .12, z, "y", true), "drill"); op(lay(disc(.19, .3, M.bright, g, x, .247, z)), "drill"); }
      }
      const s = new T.Shape();
      s.moveTo(-2.6, .2); s.lineTo(-2.2, 2.1); s.lineTo(-1.75, 2.35); s.quadraticCurveTo(0, 1.2, 1.75, 2.35); s.lineTo(2.2, 2.1); s.lineTo(2.6, .2);
      s.lineTo(1.95, .2); s.lineTo(1.45, 1.15); s.quadraticCurveTo(0, .75, -1.45, 1.15); s.lineTo(-1.95, .2); s.lineTo(-2.6, .2);
      for (const z of [-1.35, 1.35]) {
        const o = plate(s, .34, M.paint, g); o.position.z = z - .17;
        op(box(.42, .02, .3, M.bright, g, -1.98, 2.2, z), "mill").rotation.z = .5; op(box(.42, .02, .3, M.bright, g, 1.98, 2.2, z), "mill").rotation.z = -.5;
      }
      for (const x of [-1.6, 1.6]) cyl(.13, 2.5, M.raw, g, x, 1.45, 0, "z");
      g.userData.frame = [0, .95, 0, 3.6];
      return g;
    },
    side(M) {
      const g = new T.Group(), s = new T.Shape();
      s.moveTo(-4.5, -1.25); s.bezierCurveTo(-3.2, .5, -1.8, 1.95, -.3, 2.05); s.bezierCurveTo(1.3, 2.1, 3.1, 1.15, 4.35, .45);
      s.quadraticCurveTo(4.95, 0, 4.4, -.45); s.bezierCurveTo(3, -.15, 1.4, .3, .1, .15); s.bezierCurveTo(-1.3, -.05, -2.4, -.95, -3.5, -1.95); s.quadraticCurveTo(-4.6, -2.2, -4.5, -1.25);
      hole(s, -3.85, -1.4, .3); hole(s, -.25, 1.25, .34); hole(s, 4.15, 0, .27);
      const o = plate(s, .42, [M.paint, M.bright], g, .02); o.userData.edge = "mill"; lay(o);
      for (const [x, y, r] of [[-3.85, -1.4, .3], [-.25, 1.25, .34], [4.15, 0, .27]]) cyl(r - .012, .4, M.bright, g, x, .21, -y, "y", true);
      g.userData.frame = [0, .1, .1, 4.2];
      return g;
    },
    cover(M) {
      const g = new T.Group(), s = roundRect(6.4, 4.4, .45), at = [];
      for (const y of [-1.75, 1.75]) for (const x of [-2.75, -.92, .92, 2.75]) at.push([x, y]);
      at.push([-2.75, 0], [2.75, 0]);
      at.forEach(([x, y]) => hole(s, x, y, .33));
      lay(plate(s, .34, M.paint, g, .015));
      at.forEach(([x, y]) => {
        op(cyl(.322, .17, M.bright, g, x, .25, -y, "y", true, .17), "drill"); op(cyl(.17, .2, M.bright, g, x, .1, -y, "y", true), "drill");
        const pit = lay(disc(0, .17, M.dark, g, x, .012, -y)); pit.receiveShadow = false;
      });
      g.userData.frame = [0, .1, 0, 3.75];
      return g;
    },
    toe(M) {
      const g = new T.Group(), s = roundRect(8, 2, .04), xs = [-3.2, -1.6, 0, 1.6, 3.2];
      xs.forEach(x => hole(s, x, 0, .36));
      lay(plate(s, .6, M.paint, g, .01)).position.z = -.6;
      const w = new T.Shape(); w.moveTo(0, 0); w.lineTo(1.25, 0); w.lineTo(1.25, .06); w.lineTo(0, .6);
      const wedge = plate(w, 7.98, M.paint, g, .005); wedge.rotation.y = -PI / 2; wedge.position.set(3.99, 0, .4);
      const slope = op(mesh(new T.PlaneGeometry(7.96, Math.hypot(1.25, .54)), M.bright, g, 0, .337, 1.028), "mill"); slope.rotation.x = -PI / 2 + Math.atan(.54 / 1.25);
      xs.forEach(x => {
        op(cyl(.35, .2, M.bright, g, x, .495, -.6, "y", true), "drill"); op(lay(disc(.2, .36, M.bright, g, x, .4, -.6)), "drill"); op(cyl(.2, .4, M.bright, g, x, .2, -.6, "y", true), "drill");
        lay(disc(0, .2, M.dark, g, x, .012, -.6));
      });
      g.userData.frame = [0, .2, 0, 4.1];
      return g;
    }
  };
  function parts(canvas) {
    const v = view(canvas, { yaw: -.5, pitch: .62, sunAt: [-1.5, 2.1, .35] });
    if (!v) return null;
    const M = palette(), made = {};
    let now = null, name = null;
    return {
      v,
      show(id) {
        if (now) v.scene.remove(now);
        now = made[id] || (made[id] = PARTS[id](M)); v.scene.add(now); v.frame(...now.userData.frame);
        if (name !== id) { v.touched = false; name = id; }
      },
      light(what) {
        now.traverse(o => {
          if (o.userData.op) o.material = o.userData.op === what ? M.hot : M.bright;
          if (o.userData.edge) o.material = [M.paint, o.userData.edge === what ? M.hot : M.bright];
        });
        v.dirty = true;
      },
      spin() { v.tick = still ? null : dt => { if (!v.touched) { v.yaw += dt * .18; v.dirty = true; } }; }
    };
  }

  /* ---------- machines: each returns the moving table and a set(position) ---------- */
  const slots = (w, d, M, parent) => { const n = d > 6 ? 5 : 3; for (let i = 0; i < n; i++) box(w, .04, .16, M.slot, parent, 0, -.02, (i - (n - 1) / 2) * d / n); };
  const wheel = (r, M, parent, x, y, z, axis) => { const o = mesh(new T.TorusGeometry(r, .1, 8, 30), M.dark, parent, x, y, z); if (axis === "x") o.rotation.y = PI / 2; cyl(.12, r * 1.9, M.steel, parent, x, y, z, "y"); return o; };
  const BUILD = {
    mill(m, M) {
      const g = new T.Group(), { x: tx, d: td, v: tv } = m.size, top = 7.2, tip = top + tv, back = td / 2 + 1.5;
      box(tx * .7 + 3.6, .9, td + 9.5, M.dark, g, 0, 0, -1.7);
      box(4.4, tip + 3.6, 4, M.body, g, 0, .9, -back - 2);
      box(3.4, 2.5, back + 4.6, M.body, g, 0, tip + 2.4, -back / 2 - 1);
      box(2.7, 2.6, 2.8, M.paint, g, 0, tip + 1.7, 0);
      cyl(.95, 1.8, M.dark, g, 0, tip + 5.2, 0); cyl(.78, 1, M.steel, g, 0, tip + 1.4, 0); cyl(.36, 1, M.tool, g, 0, tip + .5, 0);
      box(.5, .5, 3.4, M.body, g, 2.6, tip + 2.5, -.6); box(2, 1.7, .5, M.dark, g, 3.1, tip + 1.8, 1.2); box(1.1, .7, .06, M.screen, g, 2.9, tip + 2.5, 1.46);
      const screw = cyl(.35, 6, M.steel, g, 0, 1, 0);
      const knee = new T.Group(), saddle = new T.Group(), table = new T.Group(); g.add(knee); knee.add(saddle); saddle.add(table);
      box(3.5, 3, back + td / 2 + 1.7, M.body, knee, 0, -4.8, (td / 2 + 1.7 - back) / 2); wheel(.75, M, knee, 0, -3.3, td / 2 + 2, "z");
      box(4.2, .95, td + 1.4, M.dark, saddle, 0, -1.8, 0);
      const len = tx + 4.6, dep = Math.max(2.7, td * .95);
      box(len, .85, dep, M.steel, table, 0, -.85, 0); slots(len, dep, M, table);
      wheel(.6, M, table, -len / 2 - .5, -.45, 0, "x"); wheel(.6, M, table, len / 2 + .5, -.45, 0, "x");
      return { g, table, tilt: [-.62, .3], set(j) { knee.position.y = top + j.v; saddle.position.z = td / 2 - j.d; table.position.x = tx / 2 - j.x; screw.scale.y = (top + j.v - 4) / 6; screw.position.y = (top + j.v - 4) / 2; } };
    },
    vmc(m, M) {
      const g = new T.Group(), { x: tx, d: td, v: tv } = m.size, top = 8.2, tip = top + tv, W = tx + 9, D = td + 9, H = tv + 9;
      box(W, 2.4, D, M.dark, g, 0, 0, 0); box(W, 2.6, D, M.body, g, 0, 2.4, 0);
      box(4.6, H + 2.4, 3.4, M.body, g, 0, 5, -D / 2 + 1.7); box(W, H - 1, .4, M.body, g, 0, 5, -D / 2 + .2);
      box(3.4, H + .8, D, M.body, g, W / 2 + 1.7, 0 + 5, 0); box(3.4, 5, D, M.dark, g, W / 2 + 1.7, 0, 0);
      box(2.5, 4.2, .4, M.dark, g, W / 2 + 1.7, 9.6, D / 2 + .2); box(1.9, 1.5, .06, M.screen, g, W / 2 + 1.7, 11.8, D / 2 + .43);
      for (let i = 0; i < 8; i++) box(.32, .24, .08, i === 0 ? M.bad : M.body, g, W / 2 + 1 + (i % 4) * .46, 10.9 - (i >> 2) * .5, D / 2 + .43);
      [M.bad, M.paint, M.steel].forEach((c, i) => cyl(.28, .6, c, g, W / 2 + 1.7, 5 + H + 2.4 - i * .62, -D / 2 + 2));
      const dw = W * .34, dx = -W / 2 + dw / 2;
      box(dw - .8, H - 2.6, .1, M.glass, g, dx, 6, D / 2 - .2).castShadow = false;
      box(dw, .5, .4, M.dark, g, dx, 5.4, D / 2 - .2); box(dw, .5, .4, M.dark, g, dx, 3.4 + H, D / 2 - .2);
      box(.45, H - 1.6, .4, M.dark, g, dx - dw / 2 + .22, 5.5, D / 2 - .2); box(.45, H - 1.6, .4, M.dark, g, dx + dw / 2 - .22, 5.5, D / 2 - .2);
      const head = new T.Group(); g.add(head);
      box(3, 5, D / 2 - .4, M.paint, head, 0, 2, -D / 4 + 1.7); cyl(1, 1.8, M.dark, head, 0, 7.8, 0); cyl(.85, 1, M.steel, head, 0, 1.5, 0); cyl(.36, 1, M.tool, head, 0, .5, 0);
      const saddle = new T.Group(), table = new T.Group(); g.add(saddle); saddle.add(table);
      box(tx * .7, 1.8, td + 1.6, M.dark, saddle, 0, 5.4 - top, 0);
      const len = m.bed[0] / 100, dep = m.bed[1] / 100;
      box(len, 1, dep, M.steel, table, 0, -1, 0); slots(len, dep, M, table);
      return { g, table, tilt: [-.42, .4], set(j) { head.position.y = tip - j.v; saddle.position.set(0, top, td / 2 - j.d); table.position.x = tx / 2 - j.x; } };
    },
    hbm(m, M) {
      const g = new T.Group(), { x: tx, d: td, v: tv } = m.size, top = 7.4, zt = -td / 2, col = zt - 5.6, [bl, bd] = m.bed.map(n => n / 100);
      box(7.4, 3, td + 13, M.dark, g, 0, 0, col / 2 + 1.2); box(6.6, .3, td + 5, M.steel, g, 0, 3, -.8);
      box(6.2, top + tv + 4.4, 5.6, M.body, g, 0, 3, col - 2.8); box(1, top + tv + 1.6, .3, M.steel, g, -2.2, 3.4, col + .1); box(1, top + tv + 1.6, .3, M.steel, g, 2.2, 3.4, col + .1);
      const hy = 3 + top + tv + 4.4; box(.45, .45, 9.4, M.dark, g, 2.4, hy, col + 1.4); box(9, .45, .45, M.dark, g, 6.6, hy, col + 6); const px = 10.9;
      box(.35, hy - 11, .35, M.dark, g, px, 11, col + 6); box(3, 3.6, .7, M.dark, g, px, 8.2, col + 6.2); box(2.3, 1.4, .06, M.screen, g, px, 10, col + 6.58);
      const head = new T.Group(), quill = new T.Group(); g.add(head); head.add(quill);
      box(5, 5, 3.6, M.paint, head, 0, -2.5, col + 2.1); cyl(1.5, .7, M.steel, head, 0, 0, col + 4.2, "z"); wheel(.8, M, head, 2.9, -.6, col + 2.4, "x");
      cyl(.65, 7.6, M.steel, quill, 0, 0, zt - 4.6, "z"); cyl(1.15, .5, M.tool, quill, 0, 0, zt - .25, "z");
      for (let i = 0; i < 6; i++) { const a = i / 6 * PI * 2; mesh(new T.BoxGeometry(.26, .26, .2), M.insert, quill, Math.cos(a) * 1, Math.sin(a) * 1, zt - .02); }
      const saddle = new T.Group(), table = new T.Group(); g.add(saddle); saddle.add(table);
      box(tx * .62 + bl * .55, 1.9, 6, M.body, saddle, 0, 3.3 - top, 0); box(tx * .62 + bl * .55, .2, 4.4, M.steel, saddle, 0, 5.2 - top, 0);
      box(bl, 2, bd, M.steel, table, 0, -2 - (m.index ? .9 : 0), 0);
      const turn = new T.Group(); table.add(turn);
      if (m.index) { cyl(3.6, .25, M.dark, turn, 0, -.78, 0); box(8, .65, 8, M.steel, turn, 0, -.65, 0); slots(8, 8, M, turn); for (let i = 0; i < 72; i++) { const a = i / 72 * PI * 2; const k = box(.05, .1, i % 6 ? .2 : .42, M.slot, turn, Math.sin(a) * 3.55, -.7, Math.cos(a) * 3.55); k.rotation.y = a; } }
      else slots(bl, bd, M, turn);
      return { g, table: turn, still: table, tilt: [.95, .34], set(j) { head.position.y = top + j.v; quill.position.z = j.w || 0; saddle.position.set(0, top, -j.d); table.position.x = tx / 2 - j.x; turn.rotation.y = (j.b || 0) * PI / 180; } };
    },
    radial(m, M) {
      const g = new T.Group(), top = 1.4, at = 6.1;
      box(17, 1.4, 10.5, M.dark, g, 4.4, 0, 0); box(10.4, .06, 9, M.steel, g, 6.7, top - .03, 0);
      const bed = new T.Group(); bed.position.set(at, top, 0); g.add(bed);
      cyl(1.9, 1.6, M.body, g, 0, top + .8, 0); cyl(1.15, 19, M.steel, g, 0, top + 9.5, 0); cyl(1.35, .5, M.dark, g, 0, top + 19, 0);
      const arm = new T.Group(), head = new T.Group(), quill = new T.Group(); g.add(arm); arm.add(head); head.add(quill);
      cyl(1.85, 3.4, M.body, arm, 0, .2, 0); box(12.4, 2.1, 1.7, M.body, arm, 5.6, -.9, 0); box(10.4, .3, .3, M.steel, arm, 6, .75, 1); box(10.4, .3, .3, M.steel, arm, 6, -.75, 1);
      box(2.7, 3.6, 2.6, M.paint, head, 0, -1.9, .6); cyl(.85, 2.2, M.dark, head, 0, 2.8, .4); wheel(.7, M, head, 0, -.3, 2.1, "z");
      cyl(.5, 3.4, M.steel, quill, 0, -2.2, 0); cyl(.2, 1.5, M.tool, quill, 0, -4.6, 0); cyl(.2, .22, M.tool, quill, 0, -5.45, 0, "y", false, .01);
      const pts = []; for (let i = 0; i <= 50; i++) { const a = mix(-1.05, 1.05, i / 50); pts.push(new T.Vector3(Math.cos(a) * m.reach / 100, top + .08, Math.sin(a) * m.reach / 100)); }
      g.add(new T.Line(new T.BufferGeometry().setFromPoints(pts), new T.LineBasicMaterial({ color: 0x2450e0 })));
      return { g, table: bed, tilt: [.42, .42], set(j) { const y = Math.min(top + 16.6, top + (j.h || 0) + 7); arm.position.y = y; arm.rotation.y = -(j.a || 0) * PI / 180; head.position.x = j.r / 100; quill.position.y = -j.f * Math.max(0, y - 5.56 - top - (j.h || 0) + .4); } };
    }
  };
  BUILD.hmc = BUILD.hbm;

  function machines(canvas) {
    const v = view(canvas, { yaw: .9, pitch: .34 });
    if (!v) return null;
    const M = palette(), made = {}, blue = new T.LineBasicMaterial({ color: 0x2450e0 });
    const haze = new T.MeshBasicMaterial({ color: 0x2450e0, transparent: true, opacity: .08, depthWrite: false });
    const job = new T.Mesh(new T.BoxGeometry(1, 1, 1), M.paint); job.castShadow = job.receiveShadow = true;
    job.add(new T.LineSegments(new T.EdgesGeometry(job.geometry), new T.LineBasicMaterial({ color: 0x15181a })));
    let now = null, is = {}, goal = {}, tour = null;
    const near = () => Object.keys(goal).every(k => Math.abs(is[k] - goal[k]) < (k === "f" ? .02 : k.length && now.unit(k)));
    v.tick = dt => {
      if (!now) return;
      let moved = false;
      for (const k in goal) {
        const gap = goal[k] - is[k]; if (Math.abs(gap) < 1e-4) continue;
        is[k] = still && !tour ? goal[k] : is[k] + gap * Math.min(1, dt * 7); moved = true;
        if (Math.abs(goal[k] - is[k]) < 1e-3) is[k] = goal[k];
      }
      if (tour && near()) { const n = tour.steps.shift(); if (n) { Object.assign(goal, n); tour.on(goal); } else { const end = tour.end; tour = null; end(); } }
      if (moved) { now.set(is); v.dirty = true; }
    };
    return {
      v,
      show(m, position) {
        if (now) v.scene.remove(now.g);
        if (!made[m.id]) {
          const s = m.travel ? { x: m.travel[m.axes.x] / 100, d: m.travel[m.axes.d] / 100, v: m.travel[m.axes.v] / 100 } : null;
          const o = BUILD[m.type]({ ...m, size: s }, M);
          o.unit = k => k === "f" ? .02 : m.type === "radial" ? 6 : .12;
          if (s) {
            const b = new T.BoxGeometry(s.x, s.v, s.d), e = new T.LineSegments(new T.EdgesGeometry(b), blue); e.position.y = s.v / 2 + .02;
            e.add(new T.Mesh(b, haze)); (o.still || o.table).add(e);
          }
          o.set(position);
          const bb = new T.Box3().setFromObject(o.g), c = bb.getCenter(new T.Vector3()), z = bb.getSize(new T.Vector3());
          o.frame = [c.x, c.y, c.z, z.length() * .42]; o.bounds = bb; made[m.id] = o;
        }
        now = made[m.id]; v.scene.add(now.g); now.table.add(job);
        is = { ...position }; goal = { ...position }; tour = null; now.set(is);
        [v.yaw, v.pitch] = now.tilt; v.frame(...now.frame); v.box = now.bounds;
      },
      job(l, w, h, turned, ok) {
        job.scale.set(l / 100, h / 100, w / 100); job.position.y = h / 200 + .02; job.rotation.y = turned ? PI / 2 : 0;
        job.material = ok ? M.paint : M.bad; v.dirty = true;
        now.table.updateWorldMatrix(true, true); v.box = now.bounds.clone().union(new T.Box3().setFromObject(job));
      },
      move(position) { tour = null; goal = { ...goal, ...position }; if (still) { is = { ...goal }; now.set(is); v.dirty = true; } },
      run(steps, on, end) { tour = { steps: [...steps], on, end }; }
    };
  }

  return { hero, parts, machines, still };
})();
