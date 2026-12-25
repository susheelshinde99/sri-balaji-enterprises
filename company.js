/* Company details used across the site.
   Anything left empty stays hidden on the page, so nothing unconfirmed is ever shown. */
const COMPANY = {
  email: "sbepune2019@gmail.com",
  since: "2019",        // year started
  gst: "",              // GST number; when filled in, it replaces "GST registered"
  certifications: ["ISO 9001", "Udyam (MSME) registered"],
  gstRegistered: true,
  customers: []         // customer names you have permission to show
};

/* Machine list, exactly as in the company profile. Sizes in mm, load in kg.
   axes: which machine axis runs left-right (x), front-back (d) and up-down (v). */
const MACHINES = [
  { id: "mill-600", type: "mill", name: "Milling machine, 600 mm", make: "Cincinnati", travel: { X: 600, Y: 250, Z: 350 }, axes: { x: "X", d: "Y", v: "Z" }, ops: ["milling", "drilling"] },
  { id: "mill-800", type: "mill", name: "Milling machine, 800 mm", make: "Cincinnati", travel: { X: 800, Y: 350, Z: 450 }, axes: { x: "X", d: "Y", v: "Z" }, ops: ["milling", "drilling"] },
  { id: "radial", type: "radial", name: "Radial drilling machine", make: "", reach: 915, drill: 40, ops: ["drilling"] },
  { id: "hbm-monti", type: "hbm", name: "Horizontal boring machine", make: "Monti MCs 85", travel: { X: 1500, Y: 1200, Z: 1200, W: 600 }, axes: { x: "X", d: "Z", v: "Y" }, spindle: "ISO 40 taper", bed: [1200, 1000], load: 2000, ops: ["milling", "drilling", "boring"] },
  { id: "hbm-ceruti", type: "hbm", name: "Horizontal boring machine", make: "Ceruti", travel: { X: 1500, Y: 1200, Z: 1200, W: 600 }, axes: { x: "X", d: "Z", v: "Y" }, spindle: "ISO 40 taper", bed: [1000, 800], load: 2000, ops: ["milling", "drilling", "boring"] },
  { id: "hmc", type: "hmc", name: "Horizontal machining centre (manual)", make: "Sanco", travel: { X: 1200, Y: 1000, Z: 1200 }, axes: { x: "X", d: "Z", v: "Y" }, spindle: "130 mm diameter", bed: [1200, 1000], load: 2000, index: true, ops: ["milling", "drilling", "boring"] },
  { id: "vmc-1000", type: "vmc", name: "VMC, 1000 mm", make: "Yang, Taiwan", travel: { X: 1000, Y: 450, Z: 450 }, axes: { x: "X", d: "Y", v: "Z" }, spindle: "BT 40", bed: [1000, 500], ops: ["milling", "drilling", "boring"] },
  { id: "vmc-800", type: "vmc", name: "VMC, 800 mm", make: "Yang, Taiwan", travel: { X: 800, Y: 450, Z: 450 }, axes: { x: "X", d: "Y", v: "Z" }, spindle: "BT 40", bed: [800, 500], ops: ["milling", "drilling", "boring"] }
];
