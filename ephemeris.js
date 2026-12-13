/**
 * ASTRALIS — J2000 astronomical ephemeris & object database.
 *
 * Planetary positions use the JPL "Keplerian Elements for Approximate
 * Positions of the Major Planets" (J2000 epoch, rates per Julian century)
 * with Newton–Raphson solution of Kepler's equation. This is the same
 * approximation family used by JPL Horizons for 1800–2050 positions and is
 * accurate to well under one arcminute for the inner planets over that span.
 *
 * Coordinate convention here is the J2000 ecliptic with +Z toward ecliptic
 * north. Render-space conversion (Y-up) is performed by the renderer.
 * No dependencies, so this module can be checked with `node --check`.
 */

export const AU_KM = 149597870.7;
export const LY_KM = 9.4607304725808e12;
export const PC_KM = 3.0856775814913673e13;
export const SOLAR_MASS_KG = 1.98847e30;
export const J2000 = 2451545.0;
export const EARTH_RADIUS_KM = 6371.0;
export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export const SCALE_LAYERS = [
  { index: 0, id: 'solar', label: 'SOLAR SYSTEM', breadcrumb: '01 SOLAR SYSTEM' },
  { index: 1, id: 'stellar', label: 'STELLAR NEIGHBORHOOD', breadcrumb: '02 INTERSTELLAR' },
  { index: 2, id: 'galactic', label: 'MILKY WAY', breadcrumb: '03 GALACTIC' },
  { index: 3, id: 'cosmic', label: 'OBSERVABLE UNIVERSE', breadcrumb: '04 COSMIC WEB' }
];

/* ------------------------------------------------------------------ *
 *  JPL approximate Keplerian elements, epoch J2000 (2451545.0 TDB)
 *  a[AU], e, i[deg], L[deg], longPeri[deg], longNode[deg] and their
 *  centennial rates. Source: JPL/Caltech Solar System Dynamics.
 * ------------------------------------------------------------------ */
const ELEMENTS = {
  mercury: {
    a: [0.38709927, 0.00000037], e: [0.20563593, 0.00001906],
    i: [7.00497902, -0.00594749], L: [252.2503235, 149472.67411175],
    peri: [77.45779628, 0.16047689], node: [48.33076593, -0.12534081]
  },
  venus: {
    a: [0.72333566, 0.0000039], e: [0.00677672, -0.00004107],
    i: [3.39467605, -0.0007889], L: [181.9790995, 58517.81538729],
    peri: [131.60246718, 0.00268329], node: [76.67984255, -0.27769418]
  },
  earth: {
    a: [1.00000261, 0.00000562], e: [0.01671123, -0.00004392],
    i: [-0.00001531, -0.01294668], L: [100.46457166, 35999.37244981],
    peri: [102.93768193, 0.32327364], node: [0, 0]
  },
  mars: {
    a: [1.52371034, 0.00001847], e: [0.0933941, 0.00007882],
    i: [1.84969142, -0.00813131], L: [-4.55343205, 19140.30268499],
    peri: [-23.94362959, 0.44441088], node: [49.55953891, -0.29257343]
  },
  jupiter: {
    a: [5.202887, -0.00011607], e: [0.04838624, -0.00013253],
    i: [1.30439695, -0.00183714], L: [34.39644051, 3034.74612775],
    peri: [14.72847983, 0.21252668], node: [100.47390909, 0.20469106]
  },
  saturn: {
    a: [9.53667594, -0.0012506], e: [0.05386179, -0.00050991],
    i: [2.48599187, 0.00193609], L: [49.95424423, 1222.49362201],
    peri: [92.59887831, -0.41897216], node: [113.66242448, -0.28867794]
  },
  uranus: {
    a: [19.18916464, -0.00196176], e: [0.04725744, -0.00004397],
    i: [0.77263783, -0.00242939], L: [313.23810451, 428.48202785],
    peri: [170.9542763, 0.40805281], node: [74.01692503, 0.04240589]
  },
  neptune: {
    a: [30.06992276, 0.00026291], e: [0.00859048, 0.00005105],
    i: [1.77004347, 0.00035372], L: [-55.12002969, 218.45945325],
    peri: [44.96476227, -0.32241464], node: [131.78422574, -0.00508664]
  },
  pluto: {
    a: [39.48211675, -0.00031596], e: [0.2488273, 0.0000517],
    i: [17.14001206, 0.00004818], L: [238.92903833, 145.20780515],
    peri: [224.06891629, -0.04062942], node: [110.30393684, -0.01183482]
  },
  // 1P/Halley — JPL short-period solution at the J2000 epoch. Retrograde
  // inclination is real (162.26°); the current epoch places it near aphelion.
  'comet-halley': {
    a: [17.834, 0], e: [0.96714, 0], i: [162.26, 0],
    L: [177.75, 0], peri: [111.33, 0], node: [58.42, 0]
  }
};

/* ------------------------------------------------------------------ *
 *  Solar-system bodies
 * ------------------------------------------------------------------ */
export const SUN = {
  id: 'sun', name: 'Sun', type: 'star', parent: null, scaleLayer: 0,
  diameterKm: 1392700, massKg: 1.98847e30, gravityMs2: 274.0,
  meanTempK: 5772, coreTempK: 1.571e7, escapeVelocityKms: 617.7,
  orbitalVelocityKms: 220.0, axialTiltDeg: 7.25, rotationHours: 609.12,
  orbitalPeriodDays: 2.3e8, distanceLabel: '0 AU — G2V main sequence',
  spectralClass: 'G2V', luminositySun: 1,
  composition: [
    { name: 'Hydrogen', pct: 73.5 }, { name: 'Helium', pct: 24.9 },
    { name: 'Oxygen', pct: 0.8 }, { name: 'Carbon', pct: 0.3 },
    { name: 'Heavier elements', pct: 0.5 }
  ],
  notes: 'The G2V dwarf holding 99.86% of the Solar System’s mass. Core hydrogen fuses at 600 million tonnes per second, releasing the radiation that defines every habitable boundary in this system.'
};

export const PLANETS = [
  {
    id: 'mercury', name: 'Mercury', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 4879.4, massKg: 3.3011e23, gravityMs2: 3.7, meanTempK: 440,
    escapeVelocityKms: 4.25, orbitalVelocityKms: 47.36, axialTiltDeg: 0.034,
    rotationHours: 1407.6, orbitalPeriodDays: 87.969, semiMajorAU: 0.38709927,
    eccentricity: 0.20563593, inclinationDeg: 7.00497902,
    distanceLabel: '0.39 AU — 5.79 light-minutes',
    composition: [
      { name: 'Iron core', pct: 69 }, { name: 'Silicate mantle', pct: 26 },
      { name: 'Crust', pct: 5 }
    ],
    notes: 'Airless, crater-locked and 3:2 spin–orbit resonant. Surface temperatures swing 610 K between the day side and the permanently shadowed polar craters where water ice survives.',
    visualRadius: 0.34, visualOrbit: 15,
    texture: '4k_mercury.jpg', tint: 0xa7a49e
  },
  {
    id: 'venus', name: 'Venus', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 12103.6, massKg: 4.8675e24, gravityMs2: 8.87, meanTempK: 737,
    escapeVelocityKms: 10.36, orbitalVelocityKms: 35.02, axialTiltDeg: 177.36,
    rotationHours: -5832.5, orbitalPeriodDays: 224.701, semiMajorAU: 0.72333566,
    eccentricity: 0.00677672, inclinationDeg: 3.39467605,
    distanceLabel: '0.72 AU — 6.01 light-minutes',
    composition: [
      { name: 'CO₂ atmosphere', pct: 96.5 }, { name: 'Nitrogen', pct: 3.5 },
      { name: 'Surface silicates', pct: 100 }
    ],
    notes: 'A runaway-greenhouse twin of Earth beneath a 92-bar CO₂ envelope. Sulfuric-acid clouds reflect 75% of sunlight; the surface is hot enough to melt lead and rotates retrograde.',
    visualRadius: 0.57, visualOrbit: 23,
    texture: '4k_venus_atmosphere.jpg', tint: 0xd8bd8c, atmosphere: 'venus'
  },
  {
    id: 'earth', name: 'Earth', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 12742, massKg: 5.97237e24, gravityMs2: 9.807, meanTempK: 288,
    escapeVelocityKms: 11.186, orbitalVelocityKms: 29.78, axialTiltDeg: 23.4393,
    rotationHours: 23.9345, orbitalPeriodDays: 365.256, semiMajorAU: 1.00000261,
    eccentricity: 0.01671123, inclinationDeg: 0.0,
    distanceLabel: '1.00 AU — 8.32 light-minutes',
    composition: [
      { name: 'Iron–nickel core', pct: 32 }, { name: 'Silicate mantle', pct: 67 },
      { name: 'Crust & oceans', pct: 1 }
    ],
    notes: 'The only known world with liquid-water surface oceans, plate tectonics and a biosphere. Its 23.44° obliquity stabilises seasons; the magnetosphere deflects the solar wind.',
    visualRadius: 0.6, visualOrbit: 32,
    texture: '4k_earth_daymap.jpg', tint: 0x6f9fd8, atmosphere: 'earth',
    habitable: true
  },
  {
    id: 'mars', name: 'Mars', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 6779.2, massKg: 6.4171e23, gravityMs2: 3.721, meanTempK: 210,
    escapeVelocityKms: 5.027, orbitalVelocityKms: 24.07, axialTiltDeg: 25.19,
    rotationHours: 24.6229, orbitalPeriodDays: 686.98, semiMajorAU: 1.52371034,
    eccentricity: 0.0933941, inclinationDeg: 1.84969142,
    distanceLabel: '1.52 AU — 12.7 light-minutes',
    composition: [
      { name: 'Iron-oxide regolith', pct: 45 }, { name: 'Silicate rock', pct: 38 },
      { name: 'Water ice', pct: 9 }, { name: 'CO₂ ice', pct: 8 }
    ],
    notes: 'Home to Olympus Mons (21.9 km) and Valles Marineris (4,000 km). Thin CO₂ atmosphere, ancient river deltas and seasonal polar caps make it the primary astrobiology target.',
    visualRadius: 0.44, visualOrbit: 43,
    texture: '4k_mars.jpg', tint: 0xb46a42, atmosphere: 'mars'
  },
  {
    id: 'jupiter', name: 'Jupiter', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 139820, massKg: 1.8982e27, gravityMs2: 24.79, meanTempK: 165,
    escapeVelocityKms: 59.5, orbitalVelocityKms: 13.06, axialTiltDeg: 3.13,
    rotationHours: 9.925, orbitalPeriodDays: 4332.59, semiMajorAU: 5.202887,
    eccentricity: 0.04838624, inclinationDeg: 1.30439695,
    distanceLabel: '5.20 AU — 43.3 light-minutes',
    composition: [
      { name: 'Hydrogen', pct: 90 }, { name: 'Helium', pct: 10 },
      { name: 'Methane / ammonia', pct: 0.3 }
    ],
    notes: 'A failed star with 318 Earth masses. The Great Red Spot is an anticyclone wider than Earth; its magnetosphere is the largest structure in the Solar System after the heliosphere.',
    visualRadius: 2.3, visualOrbit: 62,
    texture: '8k_jupiter.jpg', tint: 0xc9b29b
  },
  {
    id: 'saturn', name: 'Saturn', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 116460, massKg: 5.6834e26, gravityMs2: 10.44, meanTempK: 134,
    escapeVelocityKms: 35.5, orbitalVelocityKms: 9.68, axialTiltDeg: 26.73,
    rotationHours: 10.656, orbitalPeriodDays: 10759.22, semiMajorAU: 9.53667594,
    eccentricity: 0.05386179, inclinationDeg: 2.48599187,
    distanceLabel: '9.54 AU — 79.3 light-minutes',
    composition: [
      { name: 'Hydrogen', pct: 96 }, { name: 'Helium', pct: 3 },
      { name: 'Methane / ammonia', pct: 1 }
    ],
    notes: 'Its 282,000 km ring system spans 73,000 km but is only ~10 m thick. Mean density is 0.687 g/cm³ — less than water. Enceladus vents the E-ring from a subsurface ocean.',
    visualRadius: 1.95, visualOrbit: 82,
    texture: '8k_saturn.jpg', tint: 0xd6c4a1, rings: true
  },
  {
    id: 'uranus', name: 'Uranus', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 50724, massKg: 8.681e25, gravityMs2: 8.69, meanTempK: 76,
    escapeVelocityKms: 21.3, orbitalVelocityKms: 6.8, axialTiltDeg: 97.77,
    rotationHours: -17.24, orbitalPeriodDays: 30688.5, semiMajorAU: 19.18916464,
    eccentricity: 0.04725744, inclinationDeg: 0.77263783,
    distanceLabel: '19.19 AU — 2.66 light-hours',
    composition: [
      { name: 'Hydrogen', pct: 83 }, { name: 'Helium', pct: 15 },
      { name: 'Methane ice', pct: 2.3 }
    ],
    notes: 'An ice giant knocked onto its side, likely by a primordial impact. Methane absorption gives it the coldest measured planetary atmosphere: 49 K at the tropopause.',
    visualRadius: 1.2, visualOrbit: 100,
    texture: '2k_uranus.jpg', tint: 0x9fd6dd
  },
  {
    id: 'neptune', name: 'Neptune', type: 'planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 49244, massKg: 1.02413e26, gravityMs2: 11.15, meanTempK: 72,
    escapeVelocityKms: 23.5, orbitalVelocityKms: 5.43, axialTiltDeg: 28.32,
    rotationHours: 16.11, orbitalPeriodDays: 60182, semiMajorAU: 30.06992276,
    eccentricity: 0.00859048, inclinationDeg: 1.77004347,
    distanceLabel: '30.07 AU — 4.17 light-hours',
    composition: [
      { name: 'Hydrogen', pct: 80 }, { name: 'Helium', pct: 19 },
      { name: 'Methane ice', pct: 1.5 }
    ],
    notes: 'Discovered by mathematical prediction in 1846. Supersonic 2,100 km/h winds — the fastest in the Solar System — drive the Great Dark Spot and methane cirrus.',
    visualRadius: 1.15, visualOrbit: 116,
    texture: '2k_neptune.jpg', tint: 0x5a7fd4
  },
  {
    id: 'pluto', name: 'Pluto', type: 'dwarf planet', parent: 'sun', scaleLayer: 0,
    diameterKm: 2376.6, massKg: 1.303e22, gravityMs2: 0.62, meanTempK: 44,
    escapeVelocityKms: 1.21, orbitalVelocityKms: 4.74, axialTiltDeg: 122.53,
    rotationHours: 153.29, orbitalPeriodDays: 90560, semiMajorAU: 39.48211675,
    eccentricity: 0.2488273, inclinationDeg: 17.14001206,
    distanceLabel: '39.48 AU — 5.47 light-hours',
    composition: [
      { name: 'Rock', pct: 70 }, { name: 'Water ice', pct: 20 },
      { name: 'N₂ / CH₄ / CO ice', pct: 10 }
    ],
    notes: 'A Kuiper Belt dwarf with a 2:3 resonance with Neptune. New Horizons revealed the nitrogen-ice Sputnik Planitia and 3.5 km water-ice mountains in 2015.',
    visualRadius: 0.3, visualOrbit: 130,
    texture: null, tint: 0xb9a898
  }
];

export const MOONS = [
  {
    id: 'moon', name: 'Moon', type: 'moon', parent: 'earth', scaleLayer: 0,
    diameterKm: 3474.8, massKg: 7.342e22, gravityMs2: 1.62, meanTempK: 250,
    escapeVelocityKms: 2.38, orbitalVelocityKms: 1.022, axialTiltDeg: 6.68,
    rotationHours: 655.72, orbitalPeriodDays: 27.321661,
    semiMajorKm: 384400, eccentricity: 0.0549, inclinationDeg: 5.145,
    distanceLabel: '384,400 km — 1.28 light-seconds',
    composition: [
      { name: 'Anorthosite highlands', pct: 60 }, { name: 'Basaltic maria', pct: 35 },
      { name: 'Regolith', pct: 5 }
    ],
    notes: 'Tidally locked and receding at 3.8 cm/yr. Its 18.6-year nodal cycle stabilises Earth’s obliquity, a key condition for long-term climate stability.',
    visualRadius: 0.16, visualOrbitFactor: 2.6, texture: '4k_moon.jpg', tint: 0xc8c4bc
  },
  {
    id: 'phobos', name: 'Phobos', type: 'moon', parent: 'mars', scaleLayer: 0,
    diameterKm: 22.5334, massKg: 1.0659e16, gravityMs2: 0.0057, meanTempK: 233,
    escapeVelocityKms: 0.011, orbitalVelocityKms: 2.138, axialTiltDeg: 0,
    rotationHours: 7.6538, orbitalPeriodDays: 0.31891, semiMajorKm: 9376,
    eccentricity: 0.0151, inclinationDeg: 1.08,
    distanceLabel: '9,376 km — 31.3 light-milliseconds',
    composition: [{ name: 'Carbonaceous rock', pct: 80 }, { name: 'Water ice', pct: 20 }],
    notes: 'An irregular 27×22×18 km captured body spiralling inward at 1.8 cm/yr; it will cross the Roche limit in 30–50 million years.',
    visualRadius: 0.055, visualOrbitFactor: 1.9, texture: null, tint: 0x8a7f72, irregular: true
  },
  {
    id: 'io', name: 'Io', type: 'moon', parent: 'jupiter', scaleLayer: 0,
    diameterKm: 3643.2, massKg: 8.9319e22, gravityMs2: 1.796, meanTempK: 110,
    escapeVelocityKms: 2.558, orbitalVelocityKms: 17.334, axialTiltDeg: 0,
    rotationHours: 42.459, orbitalPeriodDays: 1.769138, semiMajorKm: 421700,
    eccentricity: 0.0041, inclinationDeg: 0.05,
    distanceLabel: '421,700 km — 1.41 light-seconds',
    composition: [{ name: 'Sulfur', pct: 55 }, { name: 'Silicate rock', pct: 35 }, { name: 'SO₂ frost', pct: 10 }],
    notes: 'The most volcanically active body in the Solar System. Tidal flexing by Jupiter drives 400+ active volcanoes and a sodium cloud trailing the moon.',
    visualRadius: 0.18, visualOrbitFactor: 2.8, texture: null, tint: 0xe0c84a
  },
  {
    id: 'europa', name: 'Europa', type: 'moon', parent: 'jupiter', scaleLayer: 0,
    diameterKm: 3121.6, massKg: 4.7998e22, gravityMs2: 1.314, meanTempK: 102,
    escapeVelocityKms: 2.025, orbitalVelocityKms: 13.743, axialTiltDeg: 0,
    rotationHours: 85.228, orbitalPeriodDays: 3.551181, semiMajorKm: 671034,
    eccentricity: 0.009, inclinationDeg: 0.47,
    distanceLabel: '671,034 km — 2.24 light-seconds',
    composition: [{ name: 'Water-ice shell', pct: 55 }, { name: 'Silicate mantle', pct: 30 }, { name: 'Iron core', pct: 15 }],
    notes: 'A cracked ice shell over a global salt-water ocean holding roughly twice Earth’s ocean volume. Confirmable plumes and chaos terrain make it a prime Europa Clipper target.',
    visualRadius: 0.16, visualOrbitFactor: 3.5, texture: null, tint: 0xd9d3c4
  },
  {
    id: 'ganymede', name: 'Ganymede', type: 'moon', parent: 'jupiter', scaleLayer: 0,
    diameterKm: 5268.2, massKg: 1.4819e23, gravityMs2: 1.428, meanTempK: 110,
    escapeVelocityKms: 2.741, orbitalVelocityKms: 10.88, axialTiltDeg: 0.33,
    rotationHours: 171.709, orbitalPeriodDays: 7.154553, semiMajorKm: 1070412,
    eccentricity: 0.0013, inclinationDeg: 0.2,
    distanceLabel: '1.07 million km — 3.57 light-seconds',
    composition: [{ name: 'Water ice', pct: 50 }, { name: 'Silicate rock', pct: 35 }, { name: 'Iron core', pct: 15 }],
    notes: 'The largest moon in the Solar System — larger than Mercury — and the only moon with its own intrinsic magnetic field and auroral ovals.',
    visualRadius: 0.24, visualOrbitFactor: 4.5, texture: null, tint: 0xb7ab95
  },
  {
    id: 'titan', name: 'Titan', type: 'moon', parent: 'saturn', scaleLayer: 0,
    diameterKm: 5150, massKg: 1.3452e23, gravityMs2: 1.352, meanTempK: 94,
    escapeVelocityKms: 2.639, orbitalVelocityKms: 5.57, axialTiltDeg: 0,
    rotationHours: 382.68, orbitalPeriodDays: 15.945, semiMajorKm: 1221870,
    eccentricity: 0.0288, inclinationDeg: 0.35,
    distanceLabel: '1.22 million km — 4.07 light-seconds',
    composition: [{ name: 'Methane / ethane lakes', pct: 30 }, { name: 'Water-ice crust', pct: 60 }, { name: 'Silicate interior', pct: 10 }],
    notes: 'A moon with a thicker atmosphere than Earth’s and stable methane lakes, rain and river networks. Organic haze extends 600 km into its orange sky.',
    visualRadius: 0.2, visualOrbitFactor: 3.6, texture: null, tint: 0xc8a26a
  },
  {
    id: 'enceladus', name: 'Enceladus', type: 'moon', parent: 'saturn', scaleLayer: 0,
    diameterKm: 504.2, massKg: 1.08022e20, gravityMs2: 0.113, meanTempK: 75,
    escapeVelocityKms: 0.239, orbitalVelocityKms: 0.98, axialTiltDeg: 0,
    rotationHours: 32.885, orbitalPeriodDays: 1.370218, semiMajorKm: 237948,
    eccentricity: 0.0047, inclinationDeg: 0.009,
    distanceLabel: '237,948 km — 0.79 light-seconds',
    composition: [{ name: 'Water ice', pct: 92 }, { name: 'Silicate core', pct: 7 }, { name: 'Organics', pct: 1 }],
    notes: 'Its south polar tiger stripes launch 250 km plumes of ice and organics that feed Saturn’s E-ring. Cassini flew through and detected hydrothermal silica.',
    visualRadius: 0.08, visualOrbitFactor: 2.35, texture: null, tint: 0xe4eaf0
  }
];

/* ------------------------------------------------------------------ *
 *  Deep-space catalog. ra/dec are J2000 degrees; dir is derived below.
 * ------------------------------------------------------------------ */
export const CATALOG = [
  {
    id: 'alpha-centauri-a', name: 'Alpha Centauri A', designation: 'Rigil Kentaurus · HIP 71683',
    type: 'star', scaleLayer: 1, distanceLy: 4.365, ra: 219.9, dec: -60.83,
    diameterKm: 1.737e6, massKg: 2.188e30, gravityMs2: 277.9, meanTempK: 5790,
    escapeVelocityKms: 655.0, orbitalVelocityKms: 22.0, axialTiltDeg: null, rotationHours: 528,
    orbitalPeriodDays: null, distanceLabel: '4.37 ly — 41.3 trillion km',
    spectralClass: 'G2V', luminositySun: 1.519,
    composition: [{ name: 'Hydrogen', pct: 73.5 }, { name: 'Helium', pct: 24.9 }, { name: 'Trace metals', pct: 1.6 }],
    notes: 'The solar-mass primary of the nearest stellar system. Orbits Alpha Centauri B every 79.9 years at a mean separation of 23.4 AU.'
  },
  {
    id: 'alpha-centauri-b', name: 'Alpha Centauri B', designation: 'Toliman · HIP 71681',
    type: 'star', scaleLayer: 1, distanceLy: 4.365, ra: 219.95, dec: -60.84,
    diameterKm: 1.223e6, massKg: 1.804e30, gravityMs2: 204.0, meanTempK: 5260,
    escapeVelocityKms: 531.0, orbitalVelocityKms: 18.0, axialTiltDeg: null, rotationHours: 456,
    orbitalPeriodDays: null, distanceLabel: '4.37 ly — 41.3 trillion km',
    spectralClass: 'K1V', luminositySun: 0.5,
    composition: [{ name: 'Hydrogen', pct: 72.0 }, { name: 'Helium', pct: 26.0 }, { name: 'Trace metals', pct: 2.0 }],
    notes: 'An orange K-dwarf companion, 0.9 solar masses, with a 40-day activity cycle. The pair is moving toward the Sun and will become the brightest star in ~28,000 years.'
  },
  {
    id: 'proxima-centauri', name: 'Proxima Centauri', designation: 'V645 Centauri · HIP 70890',
    type: 'star', scaleLayer: 1, distanceLy: 4.2465, ra: 217.43, dec: -62.68,
    diameterKm: 2.01e5, massKg: 2.43e29, gravityMs2: 1160, meanTempK: 3042,
    escapeVelocityKms: 500.0, orbitalVelocityKms: 3.0, axialTiltDeg: null, rotationHours: 2160,
    orbitalPeriodDays: null, distanceLabel: '4.25 ly — 40.2 trillion km',
    spectralClass: 'M5.5Ve', luminositySun: 0.0017,
    composition: [{ name: 'Hydrogen', pct: 76 }, { name: 'Helium', pct: 22 }, { name: 'Metals', pct: 2 }],
    notes: 'The closest star to the Sun, a violent flare M-dwarf hosting Proxima b (1.17 M⊕) in its habitable zone. Flares can raise UV flux 100×.'
  },
  {
    id: 'sirius', name: 'Sirius', designation: 'Projector · α Canis Majoris A',
    type: 'star', scaleLayer: 1, distanceLy: 8.6, ra: 101.287, dec: -16.716,
    diameterKm: 2.38e6, massKg: 4.03e30, gravityMs2: 364.0, meanTempK: 9940,
    escapeVelocityKms: 700.0, orbitalVelocityKms: 17.0, axialTiltDeg: null, rotationHours: 140,
    orbitalPeriodDays: null, distanceLabel: '8.60 ly — 81.3 trillion km',
    spectralClass: 'A1V', luminositySun: 25.4,
    composition: [{ name: 'Hydrogen', pct: 71 }, { name: 'Helium', pct: 26 }, { name: 'Metals', pct: 3 }],
    notes: 'The brightest night-sky star, an A1V white main-sequence star orbited by Sirius B, a 0.98 M☉ white dwarf with a 50-year period. The pair will brighten for 60,000 years.'
  },
  {
    id: 'vega', name: 'Vega', designation: 'α Lyrae · HIP 91262',
    type: 'star', scaleLayer: 1, distanceLy: 25.04, ra: 279.234, dec: 38.784,
    diameterKm: 4.8e6, massKg: 4.2e30, gravityMs2: 135.0, meanTempK: 9602,
    escapeVelocityKms: 610.0, orbitalVelocityKms: 14.0, axialTiltDeg: null, rotationHours: 301,
    orbitalPeriodDays: null, distanceLabel: '25.04 ly — 237 trillion km',
    spectralClass: 'A0V', luminositySun: 40.1,
    composition: [{ name: 'Hydrogen', pct: 70 }, { name: 'Helium', pct: 28 }, { name: 'Metals', pct: 2 }],
    notes: 'The photometric zero-point star and former north pole star. A rapid rotator (236 km/s at the equator) with a dusty debris disk and prototype δ Scuti pulsations.'
  },
  {
    id: 'betelgeuse', name: 'Betelgeuse', designation: 'α Orionis · HIP 27989',
    type: 'star', scaleLayer: 1, distanceLy: 642.5, ra: 88.79, dec: 7.407,
    diameterKm: 1.12e9, massKg: 3.32e31, gravityMs2: 0.005, meanTempK: 3600,
    escapeVelocityKms: 110.0, orbitalVelocityKms: 21.0, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: 4300, distanceLabel: '642.5 ly — 6.08 quadrillion km',
    spectralClass: 'M1–2 Ia-ab', luminositySun: 126000,
    composition: [{ name: 'Hydrogen', pct: 68 }, { name: 'Helium', pct: 28 }, { name: 'Heavy elements', pct: 4 }],
    notes: 'A red supergiant near the end of its life, 764× the Sun’s radius. Its 2019–20 Great Dimming was caused by a dusty mass-ejection event. It will core-collapse within ~100,000 years.'
  },
  {
    id: 'orion-nebula', name: 'Orion Nebula', designation: 'M42 · NGC 1976',
    type: 'nebula', scaleLayer: 1, distanceLy: 1344, ra: 83.822, dec: -5.391,
    diameterKm: 2.27e14, massKg: 3.98e33, gravityMs2: 0, meanTempK: 10,
    escapeVelocityKms: 0, orbitalVelocityKms: 0, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '1,344 ly — 1.27e16 km',
    spectralClass: 'H II emission nebula',
    composition: [{ name: 'Hydrogen', pct: 90 }, { name: 'Helium', pct: 9 }, { name: 'Oxygen / dust', pct: 1 }],
    notes: 'The nearest massive star-forming region, 24 ly across. Its Trapezium cluster of four O/B stars ionises the gas; the nebula hosts ~700 protostars in the Kleinmann–Low cluster.'
  },
  {
    id: 'carina-nebula', name: 'Carina Nebula', designation: 'NGC 3372 · Great Nebula in Carina',
    type: 'nebula', scaleLayer: 1, distanceLy: 8500, ra: 161.265, dec: -59.867,
    diameterKm: 2.84e15, massKg: 1.99e35, gravityMs2: 0, meanTempK: 10,
    escapeVelocityKms: 0, orbitalVelocityKms: 0, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '8,500 ly — 8.04e16 km',
    spectralClass: 'Giant H II region',
    composition: [{ name: 'Hydrogen', pct: 91 }, { name: 'Helium', pct: 8 }, { name: 'Dust / metals', pct: 1 }],
    notes: 'A 300-ly star factory containing η Carinae, a 100 M☉ luminous blue variable that erupted in 1843 and may explode as a supernova. Home to the Mystic Mountain pillars seen by Hubble.'
  },
  {
    id: 'sgr-a', name: 'Sagittarius A*', designation: 'Sgr A* · Galactic Centre',
    type: 'blackhole', scaleLayer: 2, distanceLy: 26670, ra: 266.417, dec: -29.008,
    diameterKm: 2.54e7, massKg: 8.26e36, gravityMs2: 0, meanTempK: 1.0e7,
    escapeVelocityKms: 299792.458, orbitalVelocityKms: 0, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: 16.0, distanceLabel: '26,670 ly — 2.52e17 km',
    spectralClass: 'Supermassive black hole', luminositySun: 0,
    composition: [{ name: 'Event horizon', pct: 100 }, { name: 'Plasma torus', pct: 0 }, { name: 'Jet / wind', pct: 0 }],
    notes: 'The 4.15-million-solar-mass black hole at the Milky Way’s centre. The Event Horizon Telescope imaged its shadow in 2022; flares occur as plasma orbits at 0.3c.'
  },
  {
    id: 'milky-way', name: 'Milky Way', designation: 'Barred spiral · SBbc',
    type: 'galaxy', scaleLayer: 2, distanceLy: 26670, ra: 266.417, dec: -29.008,
    diameterKm: 9.46e17, massKg: 2.2e42, gravityMs2: 0, meanTempK: 2.7,
    escapeVelocityKms: 550, orbitalVelocityKms: 220, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: 2.3e8, distanceLabel: '100,000 ly across — We are inside it',
    spectralClass: 'SB(s)bc barred spiral',
    composition: [{ name: 'Dark matter', pct: 85 }, { name: 'Stars', pct: 10 }, { name: 'Gas & dust', pct: 5 }],
    notes: 'A 100,000-ly barred spiral with 100–400 billion stars. The Sun sits 26,670 ly from the centre on the Orion Spur, orbiting once every 225–250 million years.'
  },
  {
    id: 'm31', name: 'Andromeda Galaxy', designation: 'M31 · NGC 224',
    type: 'galaxy', scaleLayer: 3, distanceLy: 2.537e6, ra: 10.685, dec: 41.269,
    diameterKm: 2.09e18, massKg: 2.0e42, gravityMs2: 0, meanTempK: 2.7,
    escapeVelocityKms: 550, orbitalVelocityKms: 110, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '2.537 Mly — 2.40e19 km',
    spectralClass: 'SA(s)b spiral', luminositySun: 2.6e10,
    composition: [{ name: 'Dark matter', pct: 85 }, { name: 'Stars', pct: 12 }, { name: 'Gas & dust', pct: 3 }],
    notes: 'The Local Group’s largest galaxy, 152,000 ly across and 1 trillion solar masses. It is approaching the Milky Way at 110 km/s and will merge in ~4.5 billion years.'
  },
  {
    id: 'm33', name: 'Triangulum Galaxy', designation: 'M33 · NGC 598',
    type: 'galaxy', scaleLayer: 3, distanceLy: 2.73e6, ra: 23.462, dec: 30.66,
    diameterKm: 1.04e18, massKg: 5.0e40, gravityMs2: 0, meanTempK: 2.7,
    escapeVelocityKms: 400, orbitalVelocityKms: 100, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '2.73 Mly — 2.58e19 km',
    spectralClass: 'SA(s)cd spiral', luminositySun: 4.0e9,
    composition: [{ name: 'Dark matter', pct: 80 }, { name: 'Stars', pct: 14 }, { name: 'Gas & dust', pct: 6 }],
    notes: 'The third-largest Local Group galaxy and a satellite of Andromeda. It hosts NGC 604, one of the largest known H II regions, spanning 1,500 ly.'
  },
  {
    id: 'virgo-supercluster', name: 'Virgo Supercluster', designation: 'Local Supercluster · Laniakea lobe',
    type: 'supercluster', scaleLayer: 3, distanceLy: 65.0e6, ra: 187.7, dec: 12.4,
    diameterKm: 1.23e21, massKg: 2.39e45, gravityMs2: 0, meanTempK: 2.7,
    escapeVelocityKms: 0, orbitalVelocityKms: 600, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '65 Mly — 6.15e20 km',
    spectralClass: 'Supercluster',
    composition: [{ name: 'Dark matter', pct: 83 }, { name: 'Dark energy framework', pct: 12 }, { name: 'Baryons', pct: 5 }],
    notes: 'A 110-Mly-wide concentration of ~100 galaxy groups centred on the Virgo Cluster (1,200 galaxies). The Local Group lies on its outer rim and is falling inward at 200 km/s.'
  },
  {
    id: 'laniakea', name: 'Laniakea Supercluster', designation: 'Local Supercluster complex',
    type: 'supercluster', scaleLayer: 3, distanceLy: 250.0e6, ra: 158.0, dec: -46.0,
    diameterKm: 4.9e21, massKg: 1.0e46, gravityMs2: 0, meanTempK: 2.7,
    escapeVelocityKms: 0, orbitalVelocityKms: 600, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '250 Mly — 2.37e21 km',
    spectralClass: 'Supercluster',
    composition: [{ name: 'Dark matter', pct: 84 }, { name: 'Intracluster gas', pct: 11 }, { name: 'Galaxies', pct: 5 }],
    notes: '“Immeasurable heaven” — a 520-Mly-wide basin of attraction containing 100,000 galaxies, including the Virgo Supercluster. Its flow field was mapped by Tully et al. in 2014.'
  },
  {
    id: 'coma-supercluster', name: 'Coma Supercluster', designation: 'Coma Cluster · Abell 1656',
    type: 'supercluster', scaleLayer: 3, distanceLy: 321.0e6, ra: 194.95, dec: 27.98,
    diameterKm: 1.6e22, massKg: 1.5e45, gravityMs2: 0, meanTempK: 100000000,
    escapeVelocityKms: 0, orbitalVelocityKms: 1000, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '321 Mly — 3.04e21 km',
    spectralClass: 'Abell richness class 2',
    composition: [{ name: 'Dark matter', pct: 80 }, { name: 'X-ray ICM', pct: 15 }, { name: 'Galaxies', pct: 5 }],
    notes: 'A dense cluster of 1,000+ galaxies whose hot intracluster medium glows at 100 million K. It anchors the Coma Supercluster and the Great Wall filament.'
  },
  {
    id: 'perseus-pisces', name: 'Perseus–Pisces Filament', designation: 'Pisces–Perseus Supercluster',
    type: 'supercluster', scaleLayer: 3, distanceLy: 250.0e6, ra: 49.0, dec: 44.0,
    diameterKm: 3.1e22, massKg: 3.0e45, gravityMs2: 0, meanTempK: 2.7,
    escapeVelocityKms: 0, orbitalVelocityKms: 900, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '250 Mly — 2.37e21 km',
    spectralClass: 'Galaxy filament',
    composition: [{ name: 'Dark matter', pct: 82 }, { name: 'Baryonic gas', pct: 12 }, { name: 'Galaxies', pct: 6 }],
    notes: 'One of the largest nearby structures: a 300-Mly wall of galaxies including the Perseus Cluster, strung along a dark-matter filament toward Pisces.'
  },
  {
    id: 'shapley', name: 'Shapley Supercluster', designation: 'Shapley Concentration',
    type: 'supercluster', scaleLayer: 3, distanceLy: 650.0e6, ra: 201.0, dec: -31.0,
    diameterKm: 6.2e22, massKg: 1.0e46, gravityMs2: 0, meanTempK: 2.7,
    escapeVelocityKms: 0, orbitalVelocityKms: 1200, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '650 Mly — 6.15e21 km',
    spectralClass: 'Massive supercluster',
    composition: [{ name: 'Dark matter', pct: 84 }, { name: 'ICM', pct: 11 }, { name: 'Galaxies', pct: 5 }],
    notes: 'The most massive structure within 1 Gly — 8,000 galaxies and a gravitational anomaly that pulls the Local Group at 600 km/s. It lies near the Great Attractor’s flow axis.'
  },
  {
    id: 'bootes-void', name: 'Boötes Void', designation: 'The Great Nothing',
    type: 'void', scaleLayer: 3, distanceLy: 700.0e6, ra: 218.0, dec: 34.0,
    diameterKm: 3.1e22, massKg: 0, gravityMs2: 0, meanTempK: 2.725,
    escapeVelocityKms: 0, orbitalVelocityKms: 0, axialTiltDeg: null, rotationHours: null,
    orbitalPeriodDays: null, distanceLabel: '700 Mly — 6.62e21 km',
    spectralClass: 'Cosmic void',
    composition: [{ name: 'Dark energy', pct: 68.3 }, { name: 'Dark matter', pct: 26.8 }, { name: 'Baryons', pct: 4.9 }],
    notes: 'A 330-Mly-wide underdensity containing only about 60 known galaxies instead of the expected 2,000. Its emptiness is a fossil of primordial density fluctuations.'
  }
];

/* ------------------------------------------------------------------ *
 *  Local Group helpers / scale-layer extras
 * ------------------------------------------------------------------ */
export const SCALE_OBJECTS = [
  {
    id: 'solar-system', name: 'Solar System', type: 'structure', scaleLayer: 0,
    notes: 'The heliosphere and its gravitationally bound worlds, 0–120 AU.'
  },
  {
    id: 'comet-halley', name: '1P/Halley', designation: 'Halley · Comet 1P', type: 'comet', scaleLayer: 0,
    diameterKm: 11, massKg: 2.2e14, gravityMs2: 0.00022, meanTempK: 210,
    escapeVelocityKms: 0.0022, orbitalVelocityKms: 0, axialTiltDeg: null, rotationHours: 52.8,
    orbitalPeriodDays: 27510, distanceLabel: 'APHELION 35.1 AU · PERIHELION 0.586 AU',
    spectralClass: 'Halley-type short-period comet',
    composition: [
      { name: 'Water ice', pct: 70 }, { name: 'Dust / organics', pct: 25 }, { name: 'CO₂ / CO', pct: 5 }
    ],
    notes: 'The most famous periodic comet, on a retrograde 75.3-year orbit. Its ion tail points directly anti-sunward while the dust tail curves along the orbit. Last perihelion 1986; next 2061.'
  },
  {
    id: 'oort-cloud', name: 'Oort Cloud', type: 'structure', scaleLayer: 1,
    notes: 'A 35,000-particle representation of the isotropic cometary reservoir, 2,000–100,000 AU (0.03–1.6 ly) from the Sun.'
  },
  {
    id: 'local-group', name: 'Local Group', type: 'structure', scaleLayer: 3,
    notes: 'The gravitationally bound group of 80+ galaxies dominated by the Milky Way, Andromeda and Triangulum.'
  },
  {
    id: 'observable-universe', name: 'Observable Universe', type: 'structure', scaleLayer: 3,
    notes: 'The particle horizon, 46.5 Gly in radius — the limit of causal contact since recombination.'
  }
];

export const ALL_OBJECTS = [
  SUN, ...PLANETS, ...MOONS, ...CATALOG, ...SCALE_OBJECTS
];

export const OBJECT_MAP = new Map(ALL_OBJECTS.map((o) => [o.id, o]));

const SEARCH_ALIASES = new Map([
  ['sol', 'sun'], ['terra', 'earth'], ['luna', 'moon'], ['mars', 'mars'],
  ['jupiter', 'jupiter'], ['saturn', 'saturn'], ['uranus', 'uranus'],
  ['neptune', 'neptune'], ['pluto', 'pluto'], ['proxima', 'proxima-centauri'],
  ['alpha cen', 'alpha-centauri-a'], ['alpha centauri', 'alpha-centauri-a'],
  ['andromeda', 'm31'], ['m31', 'm31'], ['triangulum', 'm33'], ['m33', 'm33'],
  ['sgr a', 'sgr-a'], ['sagittarius', 'sgr-a'], ['black hole', 'sgr-a'],
  ['milky way', 'milky-way'], ['orion', 'orion-nebula'], ['carina', 'carina-nebula'],
  ['virgo', 'virgo-supercluster'], ['laniakea', 'laniakea'], ['shapley', 'shapley'],
  ['bootes', 'bootes-void'], ['void', 'bootes-void'], ['coma', 'coma-supercluster'],
  ['halley', 'comet-halley'], ['comet', 'comet-halley'], ['1p', 'comet-halley']
]);

/* ------------------------------------------------------------------ *
 *  Time helpers
 * ------------------------------------------------------------------ */
export function julianDate(date = new Date()) {
  return date.getTime() / 86400000 + 2440587.5;
}

export function dateFromJulian(jd) {
  return new Date((jd - 2440587.5) * 86400000);
}

export function centuriesSinceJ2000(jd) {
  return (jd - J2000) / 36525.0;
}

/** Solve Kepler's equation M = E − e·sin E by Newton–Raphson. */
export function solveKepler(M, e, maxIter = 12, tol = 1e-12) {
  let m = M % TAU;
  if (m > Math.PI) m -= TAU;
  if (m < -Math.PI) m += TAU;
  let E = e < 0.8 ? m : Math.PI;
  for (let k = 0; k < maxIter; k++) {
    const f = E - e * Math.sin(E) - m;
    const fp = 1 - e * Math.cos(E);
    const d = f / fp;
    E -= d;
    if (Math.abs(d) < tol) break;
  }
  return E;
}

/**
 * Heliocentric J2000 ecliptic position of a major planet/dwarf in AU.
 * @returns {{x:number,y:number,z:number,r:number,trueAnomaly:number}}
 */
export function planetPositionAU(id, jd = julianDate()) {
  const el = ELEMENTS[id];
  if (!el) throw new Error(`No Keplerian elements for "${id}"`);
  const T = centuriesSinceJ2000(jd);
  const a = el.a[0] + el.a[1] * T;
  const e = el.e[0] + el.e[1] * T;
  const inc = (el.i[0] + el.i[1] * T) * DEG;
  const L = (el.L[0] + el.L[1] * T) * DEG;
  const longPeri = (el.peri[0] + el.peri[1] * T) * DEG;
  const node = (el.node[0] + el.node[1] * T) * DEG;
  const argPeri = longPeri - node;
  const M = L - longPeri;
  const E = solveKepler(M, e);
  const nu = 2 * Math.atan2(Math.sqrt(1 + e) * Math.sin(E / 2), Math.sqrt(1 - e) * Math.cos(E / 2));
  const r = a * (1 - e * Math.cos(E));
  const u = argPeri + nu;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosN = Math.cos(node), sinN = Math.sin(node);
  const cosI = Math.cos(inc), sinI = Math.sin(inc);
  return {
    x: r * (cosN * cosU - sinN * sinU * cosI),
    y: r * (sinN * cosU + cosN * sinU * cosI),
    z: r * (sinU * sinI),
    r,
    trueAnomaly: nu
  };
}

export function planetVelocityKms(id) {
  const p = PLANETS.find((b) => b.id === id);
  return p ? p.orbitalVelocityKms : 0;
}

/** Circularised but real-period moon positions relative to the parent, AU. */
export function moonRelativePositionAU(id, jd = julianDate()) {
  const m = MOONS.find((b) => b.id === id);
  if (!m) throw new Error(`No moon "${id}"`);
  const angle = TAU * ((jd - J2000) / m.orbitalPeriodDays) + (m.id.charCodeAt(0) * 0.618);
  const inc = (m.inclinationDeg || 0) * DEG;
  const a = m.semiMajorKm / AU_KM;
  // Inclined ellipse with small eccentricity applied to radius.
  const r = a * (1 - m.eccentricity * Math.cos(angle));
  return {
    x: r * Math.cos(angle),
    y: r * Math.sin(angle) * Math.cos(inc),
    z: r * Math.sin(angle) * Math.sin(inc),
    r
  };
}

/** Position in J2000 ecliptic AU for solar-system objects; null for catalog objects. */
export function solarPositionAU(id, jd = julianDate()) {
  if (id === 'sun') return { x: 0, y: 0, z: 0, r: 0 };
  if (ELEMENTS[id]) return planetPositionAU(id, jd);
  const moon = MOONS.find((m) => m.id === id);
  if (moon) {
    const rel = moonRelativePositionAU(id, jd);
    const parent = solarPositionAU(moon.parent, jd);
    return { x: parent.x + rel.x, y: parent.y + rel.y, z: parent.z + rel.z, r: Math.hypot(parent.x + rel.x, parent.y + rel.y, parent.z + rel.z) };
  }
  return null;
}

/** Unit direction from J2000 RA/Dec (degrees). */
export function raDecToUnit(ra, dec) {
  const a = ra * DEG, d = dec * DEG;
  return { x: Math.cos(d) * Math.cos(a), y: Math.cos(d) * Math.sin(a), z: Math.sin(d) };
}

/** Catalog position from the Sun, in light-years. */
export function catalogPositionLy(id) {
  const o = OBJECT_MAP.get(id);
  if (!o || typeof o.distanceLy !== 'number') return null;
  const d = raDecToUnit(o.ra ?? 0, o.dec ?? 0);
  return { x: d.x * o.distanceLy, y: d.y * o.distanceLy, z: d.z * o.distanceLy, r: o.distanceLy };
}

/** Any object's position in km in a common heliocentric frame. */
export function bodyPositionKm(id, jd = julianDate()) {
  const o = OBJECT_MAP.get(id);
  if (!o) return null;
  if (o.scaleLayer === 0 || id === 'sun') {
    const p = solarPositionAU(id, jd);
    if (!p) return null;
    return { x: p.x * AU_KM, y: p.y * AU_KM, z: p.z * AU_KM, r: p.r * AU_KM, frame: 'ecliptic-J2000' };
  }
  const p = catalogPositionLy(id);
  if (!p) return null;
  return { x: p.x * LY_KM, y: p.y * LY_KM, z: p.z * LY_KM, r: p.r * LY_KM, frame: 'equatorial-J2000' };
}

/** Straight-line distance between two catalog bodies, km. */
export function distanceKm(a, b, jd = julianDate()) {
  const pa = bodyPositionKm(a, jd);
  const pb = bodyPositionKm(b, jd);
  if (!pa || !pb) return null;
  return Math.hypot(pa.x - pb.x, pa.y - pb.y, pa.z - pb.z);
}

export function distanceAU(a, b, jd = julianDate()) {
  const d = distanceKm(a, b, jd);
  return d == null ? null : d / AU_KM;
}

export function getObject(id) {
  return OBJECT_MAP.get(id) || null;
}

export function searchObjects(query, limit = 40) {
  const q = String(query || '').trim().toLowerCase();
  if (!q) return ALL_OBJECTS.slice(0, limit);
  const aliasId = SEARCH_ALIASES.get(q);
  return ALL_OBJECTS
    .map((o) => {
      let score = 0;
      const name = o.name.toLowerCase();
      const designation = (o.designation || '').toLowerCase();
      if (o.id === q || aliasId === o.id) score = 100;
      else if (name === q) score = 90;
      else if (name.startsWith(q)) score = 70;
      else if (name.includes(q)) score = 45;
      else if (designation.includes(q)) score = 30;
      else if ((o.spectralClass || '').toLowerCase().includes(q)) score = 20;
      else if ((o.notes || '').toLowerCase().includes(q)) score = 10;
      return { o, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.o.name.localeCompare(b.o.name))
    .slice(0, limit)
    .map((r) => r.o);
}

export function scaleLayerFor(id) {
  const o = OBJECT_MAP.get(id);
  return o ? o.scaleLayer : 0;
}

export function formatJulian(jd, decimals = 5) {
  return jd.toFixed(decimals);
}

export function ageLabelForJD(jd) {
  const d = dateFromJulian(jd);
  return d.toISOString().replace('T', ' ').replace('.000Z', ' UTC');
}
