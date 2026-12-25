{
  const $ = id => document.getElementById(id);
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const html = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const fill = r => r.style.setProperty("--p", (r.value - r.min) / ((r.max - r.min) || 1) * 100 + "%");
  const noGL = canvas => { canvas.hidden = true; canvas.parentElement.querySelector(".nogl").hidden = false; };
  const saved = window.claude?.hot?.data || {};

  /* ---------- menu ---------- */
  const menu = open => { $("nav").classList.toggle("open", open); $("menu").setAttribute("aria-expanded", open); $("menu").textContent = open ? "Close" : "Menu"; };
  $("menu").onclick = () => menu(!$("nav").classList.contains("open"));
  $("nav").onclick = e => { if (e.target.closest("a")) menu(false); };
  addEventListener("keydown", e => { if (e.key === "Escape") menu(false); });

  /* ---------- hero: slide through the making of the bracket ---------- */
  const STAGES = [
    ["Cut", "Plates and bosses, cut to profile and laid out on the bench."],
    ["Weld", "Fitted up and welded, ready for the crane."],
    ["Mill", "Boss faces milled. The table turns to bring the second side round."],
    ["Drill", "Eight mounting holes drilled through the base."],
    ["Bore", "Pin holes bored through both walls, then the pins go in."]
  ];
  /* marked like a steel rule: a long line at each step, shorter ones between */
  const marks = Array.from({ length: 41 }, (_, i) => `<line x1="${i * 2.5}%" x2="${i * 2.5}%" y1="16" y2="${i % 10 ? i % 5 ? 10 : 6 : 0}"${i % 10 ? "" : ' class="long"'}/>`).join("");
  $("ticks").innerHTML = `<svg aria-hidden="true">${marks}</svg>` + STAGES.map((s, i) => `<button type="button" data-i="${i}" style="--i:${i}">${s[0]}</button>`).join("");
  const steps = [...$("ticks").querySelectorAll("button")];
  let stageNow = -1;
  const showStage = (t, playing) => {
    $("stage").value = t; fill($("stage"));
    const i = t >= 4 ? 4 : Math.min(4, Math.ceil(t - .02));
    if (i !== stageNow) {
      stageNow = i;
      steps.forEach((b, k) => b.setAttribute("aria-pressed", k === i));
      $("stage").setAttribute("aria-valuetext", STAGES[i][0]);
    }
    const say = t > 1.02 && t < 1.24 ? "The crane lifts it across to the machine table." : STAGES[i][1];
    if ($("stagesay").textContent !== say) $("stagesay").textContent = say;
    $("play").classList.toggle("on", !!playing); $("play").setAttribute("aria-label", playing ? "Pause" : "Play the steps");
  };
  const hero = SCENES && SCENES.hero($("hero"), $("slot"), showStage);
  if (hero) {
    if (saved.stage != null) hero.set(saved.stage);
    let asked = saved.stage != null;
    $("stage").oninput = e => { const t = +e.target.value; asked = true; hero.stop(); hero.set(t); };
    $("ticks").onclick = e => { const b = e.target.closest("button"); if (b) { asked = true; hero.stop(); hero.set(+b.dataset.i); } };
    $("play").onclick = () => { asked = true; hero.playing ? hero.stop() : hero.play(); };
    if (!SCENES.still) setTimeout(() => { if (!asked && scrollY < 300) hero.play(); }, 2200);
  } else { noGL($("hero")); document.querySelector(".process").hidden = true; }

  /* ---------- service drawings move on hover, focus, or when in view on touch ---------- */
  const cards = [...document.querySelectorAll(".ops article")];
  if (matchMedia("(hover:none)").matches) {
    const cardWatch = new IntersectionObserver(es => es.forEach(e => e.target.classList.toggle("run", e.isIntersecting)), { threshold: .6 });
    cards.forEach(c => cardWatch.observe(c));
  } else cards.forEach(c => {
    for (const on of ["mouseenter", "focus"]) c.addEventListener(on, () => c.classList.add("run"));
    for (const off of ["mouseleave", "blur"]) c.addEventListener(off, () => c.classList.remove("run"));
  });

  /* ---------- machines: does the job fit? ---------- */
  const WORK = { milling: "Milling", drilling: "Drilling", boring: "Boring" };
  const job = () => {
    const n = (id, d) => { const v = parseFloat($(id).value); return v > 0 ? v : d; };
    return { l: n("len", 10), w: n("wid", 10), h: n("hei", 5), kg: n("wt", 0), op: $("opn").value };
  };
  function check(m, j) {
    const s = size(m, j);
    return m.ops.includes(j.op) ? s : { ...s, ok: false, why: `Not used for ${j.op}` };
  }
  /* room = the part is within travel and bed load, whatever the work is */
  function size(m, j) {
    const yes = (turned, why) => ({ ok: true, room: true, turned, why }), no = (turned, why) => ({ ok: false, room: false, turned, why });
    if (m.type === "radial") {
      const need = Math.min(j.l, j.w);
      return need <= m.reach ? yes(j.w > j.l, `Fits, holes up to ${m.drill} mm`) : no(j.w > j.l, `Reach is ${need - m.reach} mm short`);
    }
    const T = m.travel, A = m.axes;
    const tries = [false, true].map(turned => {
      const need = { x: turned ? j.w : j.l, d: turned ? j.l : j.w, v: j.h };
      const over = Object.keys(need).map(k => [A[k], Math.ceil(need[k] - T[A[k]])]).filter(o => o[1] > 0);
      return { turned, over, sum: over.reduce((s, o) => s + o[1], 0) };
    });
    const best = tries[1].sum < tries[0].sum ? tries[1] : tries[0];
    const heavy = m.load && j.kg > m.load;
    if (best.over.length) return no(best.turned, best.over.map(o => `${o[0]} is ${o[1]} mm short`).join(", "));
    if (heavy) return no(best.turned, `Over the ${m.load / 1000} ton bed load`);
    return yes(best.turned, best.turned ? "Fits, turned 90°" : "Fits");
  }

  const travel = m => m.travel ? ["X", "Y", "Z", "W"].filter(k => m.travel[k]).map(k => `${k}\u00a0${m.travel[k]}`).join(", ") : `Radius ${m.reach}, capacity ${m.drill}`;
  $("mtable").innerHTML = MACHINES.map(m => [
    m.name.replace(/, \d+ mm$/, ""), m.make, travel(m), m.spindle || "",
    m.bed ? m.bed.join(" × ") + (m.index ? "; optional 800 × 800 indexing table, 5° steps" : "") : "", m.load ? m.load / 1000 + " ton" : ""
  ]).map(r => "<tr>" + r.map((c, i) => `<td data-l="${["Machine", "Make", "Travel, mm", "Spindle", "Bed, mm", "Bed load"][i]}">${html(c)}</td>`).join("") + "</tr>").join("");

  let picked = MACHINES.find(m => m.id === saved.machine) || MACHINES.find(m => m.id === "hbm-ceruti"), at = {}, axes = [];
  const shop = SCENES && SCENES.machines($("shop"));
  if (!shop) { noGL($("shop")); $("key").hidden = $("pass").hidden = true; }

  /* the axes you can move, in scene units (100 mm). The feed axis stops at the face of the part. */
  function axisList(m, j, f) {
    if (m.type === "radial") return [
      { k: "a", label: "Arm swing", min: -40, max: 40, step: 1, show: v => `${Math.round(v)}<small>°</small>` },
      { k: "r", label: "Reach", min: 300, max: m.reach, step: 5, show: v => `${Math.round(v)} <small>mm</small>` },
      { k: "f", label: "Drill feed", min: 0, max: 1, step: .01, show: v => `${Math.round(v * 100)}<small>%</small>` }];
    const mm = v => `${Math.round(v * 100)} <small>mm</small>`, S = k => m.travel[m.axes[k]] / 100, flat = m.type === "hbm" || m.type === "hmc";
    const list = [
      { k: "x", label: m.axes.x, min: 0, max: S("x"), step: .05, show: mm },
      { k: "d", label: m.axes.d, min: 0, max: S("d"), step: .05, show: mm },
      { k: "v", label: m.axes.v, min: 0, max: S("v"), step: .05, show: mm }];
    if (m.travel.W) list.push({ k: "w", label: "W", min: 0, max: m.travel.W / 100, step: .05, show: mm });
    if (m.index) list.push({ k: "b", label: "Index", min: 0, max: 355, step: 5, show: v => `${Math.round(v)}<small>°</small>` });
    const order = { X: 0, Y: 1, Z: 2, W: 3, Index: 4 };
    list.sort((a, b) => order[a.label] - order[b.label]);
    if (f.room && !flat) list.find(a => a.k === "v").stop = S("v") - j.h / 100;
    return list;
  }
  /* on the horizontal machines Z and W together may not push past the face of the part */
  const faceStop = () => {
    const j = job(), f = check(picked, j), L = (f.turned ? j.w : j.l) / 100, W = (f.turned ? j.l : j.w) / 100, a = (at.b || 0) * Math.PI / 180;
    return (picked.travel[picked.axes.d] / 100 - (Math.abs(L * Math.sin(a)) + Math.abs(W * Math.cos(a)))) / 2;
  };
  const isFlat = () => picked.type === "hbm" || picked.type === "hmc";
  function limit(k) {
    const a = axes.find(x => x.k === k); if (a && a.stop != null) at[k] = Math.min(at[k], a.stop);
    if (isFlat() && check(picked, job()).room) {
      const s = Math.max(0, faceStop());
      if (k === "w") at.w = clamp(at.w, 0, Math.max(0, s - at.d)); else { at.d = Math.min(at.d, s); if (at.w) at.w = Math.min(at.w, Math.max(0, s - at.d)); }
    }
  }
  function home(m, j, f) {
    if (m.type === "radial") return { a: 0, r: 610, f: 0, h: j.h / 100 };
    const S = k => m.travel[m.axes[k]] / 100, p = { x: S("x") / 2, d: S("d") / 2, v: 0 };
    if (isFlat()) { p.v = Math.min(S("v"), j.h / 200); p.d = f.room ? Math.max(0, (S("d") - (f.turned ? j.l : j.w) / 100) / 2 - 1.2) : 0; } else p.v = f.room ? Math.max(0, S("v") - j.h / 100 - .6) : 0;
    if (m.travel.W) p.w = 0; if (m.index) p.b = 0;
    return p;
  }
  const readout = () => axes.forEach(a => { const r = $("jog-" + a.k); if (!r) return; r.value = at[a.k]; fill(r); $("out-" + a.k).innerHTML = a.show(at[a.k]); });
  function drawJog() {
    $("jog").innerHTML = axes.map(a => `<div class="ax"><label for="jog-${a.k}">${a.label}</label><output id="out-${a.k}" for="jog-${a.k}"></output><input id="jog-${a.k}" data-k="${a.k}" type="range" min="${a.min}" max="${a.max}" step="${a.step}"></div>`).join("");
    readout();
  }
  $("jog").oninput = e => {
    const k = e.target.dataset.k; if (!k) return;
    at[k] = +e.target.value; limit(k); readout(); if (shop) shop.move(at); passing(false);
  };

  const passing = on => { $("pass").disabled = on; $("pass").textContent = on ? "Running" : "Run a pass"; };
  $("pass").onclick = () => {
    const j = job(), f = check(picked, j), L = (f.turned ? j.w : j.l) / 100, W = (f.turned ? j.l : j.w) / 100, H = j.h / 100;
    let steps;
    if (picked.type === "radial") {
      const spread = Math.min(14, Math.atan2(W / 2 - .4, 6.1) * 57 * .8), out = clamp(610 + (L / 2 - .5) * 100, 300, picked.reach), inn = clamp(610 - (L / 2 - .5) * 100, 300, picked.reach);
      steps = [[-spread, inn], [spread, inn], [spread, out], [-spread, out]].flatMap(([a, r]) => [{ a, r, f: 0 }, { f: 1 }, { f: 0 }]);
    } else {
      const S = k => picked.travel[picked.axes[k]] / 100, X = S("x") / 2, side = Math.min(X, L / 2);
      if (isFlat()) {
        const deep = Math.max(0, faceStop()), back = Math.max(0, deep - 1.5), rows = [.25, .75].map(u => Math.min(S("v"), H * u));
        steps = [{ d: back, w: 0, x: X - side, v: rows[0] }, { d: deep }, { x: X + side }, { v: rows[1] }, { x: X - side }, { d: back }, { x: X }];
        if (!picked.travel.W) steps.forEach(s => delete s.w);
      } else {
        const top = Math.max(0, S("v") - H), up = Math.max(0, top - 1.2), D = S("d") / 2, q = Math.min(D, W / 4);
        steps = [{ v: up, x: X - side, d: D - q }, { v: top }, { x: X + side }, { d: D + q }, { x: X - side }, { v: up }, { x: X, d: D }];
      }
    }
    passing(true);
    shop.run(steps, g => { Object.assign(at, g); readout(); }, () => passing(false));
  };

  const sizeText = j => `${j.l} × ${j.w} × ${j.h} mm`;
  let shown = "";
  function machines() {
    const j = job(), all = MACHINES.map(m => [m, check(m, j)]), n = all.filter(a => a[1].ok).length, f = check(picked, j);
    $("count").textContent = n ? `${n} of ${MACHINES.length} machines fit this job` : "No machine fits this job as entered. Ask us about doing it in more than one setup.";
    const focus = document.activeElement?.dataset?.m;
    $("mlist").innerHTML = all.map(([m, c]) => `<button type="button" data-m="${m.id}" class="${c.ok ? "yes" : "no"}" aria-pressed="${m === picked}"><b>${html(m.name)}</b><small>${html([m.make, c.why].filter(Boolean).join(": "))}</small></button>`).join("");
    if (focus) $("mlist").querySelector(`[data-m="${focus}"]`)?.focus();
    $("mname").textContent = [picked.make.split(",")[0].replace(/ /g, "\u00a0"), picked.name.toLowerCase().replace("vmc", "VMC")].filter(Boolean).join(" ").replace(/^./, c => c.toUpperCase());
    const say = f.ok ? [`Your ${sizeText(j)} part fits${f.turned ? " when turned 90°" : ""}.`] : [`${sizeText(j)}: ${f.why.replace(/^(Not|Over|Reach)/, w => w.toLowerCase())}.`];
    if (f.ok && picked.type === "radial") say.push(`Holes up to ${picked.drill} mm.`);
    if (f.ok && !picked.load && j.kg) say.push("We confirm the weight for this machine.");
    if (j.kg > 1000) say.push("Heavier than one 1 ton crane can lift, so tell us how it will arrive.");
    $("mfit").textContent = say.join(" "); $("mfit").className = f.ok ? "" : "no";
    $("pass").disabled = !f.ok; if (f.ok) passing(false);
    axes = axisList(picked, j, f); at = home(picked, j, f); drawJog();
    if (shop) {
      if (shown !== picked.id) { shop.show(picked, at); shown = picked.id; } else { shop.move(at); }
      shop.job(j.l, j.w, j.h, f.turned, f.room);
      $("key").textContent = (picked.type === "radial" ? "Blue line: drill reach. " : "Blue box: machine travel. ") + (f.room ? "Yellow block: your part." : "Red block: your part, too big or too heavy here.");
    }
  }
  $("mlist").onclick = e => { const b = e.target.closest("button"); if (b) { picked = MACHINES.find(m => m.id === b.dataset.m); machines(); } };
  $("job").oninput = machines; $("job").onsubmit = e => e.preventDefault();

  /* ---------- parts ---------- */
  const PART_LIST = [
    { id: "bracket", name: "Bucket top bracket", say: "The bracket that joins an excavator bucket to its arm. Bosses are faced and the pin bores finished through both walls.", ops: { mill: "Mill faces", bore: "Bore pin holes", drill: "Drill base" } },
    { id: "link", name: "Link arm", say: "Carries the bucket linkage. Both ends are faced and bored for the pins.", ops: { bore: "Bore ends", mill: "Mill faces" } },
    { id: "guard", name: "Track guard", say: "Keeps the track chain in line. We mill the guard plates and drill the mounting feet.", ops: { drill: "Drill feet", mill: "Mill plates" } },
    { id: "side", name: "Boom and arm side plate", say: "Long cut profiles for the excavator boom and arm, with the edges milled after cutting.", ops: { mill: "Mill edges" } },
    { id: "cover", name: "Cover plate", say: "Drilled with counter holes so the bolt heads sit below the surface.", ops: { drill: "Drill and counter" } },
    { id: "toe", name: "Bucket toe plate", say: "The front lip of the bucket. We mill the angle and drill the counter holes.", ops: { mill: "Mill the angle", drill: "Drill and counter" } }
  ];
  let part = PART_LIST.find(p => p.id === saved.part) || PART_LIST[0], lit = null;
  const bench = SCENES && SCENES.parts($("partview"));
  if (!bench) noGL($("partview")); else bench.spin();
  $("pnames").innerHTML = PART_LIST.map(p => `<button type="button" data-p="${p.id}">${p.name}</button>`).join("");
  function showPart(op) {
    lit = op;
    [...$("pnames").children].forEach(b => b.setAttribute("aria-pressed", b.dataset.p === part.id));
    $("pname").textContent = part.name; $("psay").textContent = part.say;
    $("popsel").innerHTML = Object.entries(part.ops).map(([k, t]) => `<button type="button" data-o="${k}" aria-pressed="${k === lit}">${t}</button>`).join("");
    if (bench) { bench.show(part.id); bench.light(lit); }
  }
  $("pnames").onclick = e => { const b = e.target.closest("button"); if (b) { part = PART_LIST.find(p => p.id === b.dataset.p); showPart(Object.keys(part.ops)[0]); } };
  $("popsel").onclick = e => { const b = e.target.closest("button"); if (!b) return; const o = b.dataset.o; showPart(lit === o ? null : o); $("popsel").querySelector(`[data-o="${o}"]`).focus(); };

  /* ---------- quote: the page writes the email ---------- */
  const FIELDS = ["qname", "qco", "qreach", "qpart", "qqty", "qmat", "qsize", "qdate", "qmore"], BOXES = ["w1", "w2", "w3", "w4"];
  const val = id => $(id).value.trim();
  const letter = () => {
    const work = BOXES.filter(b => $(b).checked).map(b => $(b).value).join(", ");
    const day = val("qdate") ? new Date(val("qdate") + "T12:00").toLocaleDateString("en-IN", { day: "numeric", month: "long", year: "numeric" }) : "";
    const rows = [["Part", val("qpart")], ["Work needed", work], ["Quantity", val("qqty")], ["Material", val("qmat")], ["Size and weight", val("qsize")], ["Needed by", day]].filter(r => r[1]);
    return {
      subject: "Quote request" + (val("qpart") ? ": " + val("qpart") : "") + (val("qco") ? ", " + val("qco") : ""),
      body: ["Hello SBE,", "", "Please quote for this job.", "", ...rows.map(r => r.join(": ")), ...(rows.length ? [""] : []), ...(val("qmore") ? [val("qmore"), ""] : []), "Drawing attached.", "", val("qname") || "Your name", ...(val("qco") ? [val("qco")] : []), val("qreach") || "Your phone or email"].join("\n")
    };
  };
  const write = () => {
    const m = letter();
    $("msub").textContent = m.subject; $("mbody").textContent = m.body;
    $("send").href = `mailto:${COMPANY.email}?subject=${encodeURIComponent(m.subject)}&body=${encodeURIComponent(m.body.replace(/\n/g, "\r\n"))}`;
  };
  const missing = () => {
    const gaps = ["qname", "qreach", "qpart"].filter(id => { const no = !val(id); $(id).classList.toggle("miss", no); $(id).setAttribute("aria-invalid", no); return no; });
    if (gaps.length) { $("mnote").textContent = "Please add " + gaps.map(g => ({ qname: "your name", qreach: "a phone or email", qpart: "the part" })[g]).join(", ").replace(/, ([^,]*)$/, " and $1") + " first."; $(gaps[0]).focus(); }
    return gaps.length;
  };
  $("rfq").oninput = e => { if (e.target.value) e.target.classList.remove("miss"); $("mnote").textContent = ""; write(); };
  $("rfq").onsubmit = e => e.preventDefault();
  $("send").onclick = e => { if (missing()) return e.preventDefault(); $("mnote").textContent = `Your email app should open with this message. Attach the drawing and press send. If nothing opens, copy the message and send it to ${COMPANY.email}.`; };
  $("copy").onclick = async () => {
    if (missing()) return;
    const m = letter();
    try { await navigator.clipboard.writeText(`To: ${COMPANY.email}\nSubject: ${m.subject}\n\n${m.body}`); $("mnote").textContent = `Copied. Paste it into an email to ${COMPANY.email} and attach the drawing.`; }
    catch (e) { const s = getSelection(); s.removeAllRanges(); const r = document.createRange(); r.selectNodeContents($("mbody")); s.addRange(r); $("mnote").textContent = "Copying is blocked here. The message is selected, so copy it by hand."; }
  };
  const toQuote = () => { write(); $("quote").scrollIntoView(); $(val("qpart") ? "qname" : "qpart").focus({ preventScroll: true }); };
  $("usejob").onclick = () => {
    const j = job(); $("qsize").value = sizeText(j) + (j.kg ? `, about ${j.kg} kg` : "");
    BOXES.forEach(b => { if ($(b).value === WORK[j.op]) $(b).checked = true; }); toQuote();
  };
  $("usepart").onclick = () => {
    $("qpart").value = part.name;
    BOXES.forEach(b => { const k = { Milling: "mill", Drilling: "drill", Boring: "bore" }[$(b).value]; if (k) $(b).checked = k in part.ops; }); toQuote();
  };

  /* ---------- company facts: shown only once filled in company.js ---------- */
  $("mto").textContent = $("mailtext").textContent = COMPANY.email; $("mailtext").href = "mailto:" + COMPANY.email;
  const facts = [COMPANY.since && "Working since " + COMPANY.since, ...COMPANY.certifications, COMPANY.gst ? "GST " + COMPANY.gst : COMPANY.gstRegistered && "GST registered"].filter(Boolean);
  $("trust").innerHTML = facts.map(f => `<li>${html(f)}</li>`).join(""); $("trust").hidden = !facts.length;
  $("clist").innerHTML = COMPANY.customers.map(c => `<li>${html(c)}</li>`).join(""); $("customers").hidden = !COMPANY.customers.length;
  $("year").textContent = new Date().getFullYear();

  /* ---------- keep what was typed if the page updates while open ---------- */
  const KEEP = [...FIELDS, "len", "wid", "hei", "wt", "opn"];
  for (const id of KEEP) if (saved.f && saved.f[id] != null) $(id).value = saved.f[id];
  for (const id of BOXES) if (saved.f && saved.f[id]) $(id).checked = true;
  window.claude?.hot?.snapshot?.(() => ({ f: Object.fromEntries([...KEEP.map(i => [i, $(i).value]), ...BOXES.map(i => [i, $(i).checked])]), machine: picked.id, part: part.id, stage: hero ? hero.t : null }));

  machines(); showPart(saved.part ? null : "bore"); write();
}
