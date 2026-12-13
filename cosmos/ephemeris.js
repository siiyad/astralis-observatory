/**
 * ASTRALIS — J2000 ephemeris engine.
 *
 * Planetary positions use the JPL "Keplerian Elements for Approximate
 * Positions of the Major Planets" (J2000 epoch, centennial rates) with a
 * Newton-Raphson solution of Kepler's equation. Earth's orientation follows
 * the real subsolar longitude, so the displayed day/night terminator is the
 * actual one for the instant on screen.
 *
 * The encyclopedia (satellites, Apollo sites, Moonwalkers, exoplanets,
 * nebulae, galaxies, superclusters) lives in ./encyclopedia.js and is
 * re-exported here, so every consumer imports from one stable module.
 */

import { SATELLITES, LUNAR_SITES, MOONWALKERS, CURIOSITY_QUESTIONS } from './encyclopedia.js';
import {
  STARS, NEBULAE, EXOPLANETS, DEEP_SPACE, COSMIC_STRUCTURES,
  OVERVIEWS as DEEP_OVERVIEWS, CURATED_LINKS
} from './deep-sky.js';

export {
  SATELLITES, LUNAR_SITES, MOONWALKERS, CURIOSITY_QUESTIONS,
  STARS, NEBULAE, EXOPLANETS, DEEP_SPACE, COSMIC_STRUCTURES, CURATED_LINKS
};

export const OVERVIEWS = { ...DEEP_OVERVIEWS };

export const AU_KM = 149597870.7;
export const LY_KM = 9.4607304725808e12;
export const PC_KM = 3.0856775814913673e13;
export const EARTH_RADIUS_KM = 6371.0;
export const SOLAR_MASS_KG = 1.98847e30;
export const J2000 = 2451545.0;
export const DEG = Math.PI / 180;
export const TAU = Math.PI * 2;

export const SCALES = [
  {
    id: 'orbital', index: 0, label: 'ORBITAL', kicker: 'SCALE 01',
    title: 'Earth · Moon · Fleet',
    subtitle: 'The human orbit — live ISS, deep-space telescopes and the Apollo archive.'
  },
  {
    id: 'solar', index: 1, label: 'SOLAR', kicker: 'SCALE 02',
    title: 'The Solar System',
    subtitle: 'Eight planets, Pluto, ten moons, two belts and a comet on a 76-year orbit.'
  },
  {
    id: 'stellar', index: 2, label: 'STELLAR', kicker: 'SCALE 03',
    title: 'Interstellar Neighborhood',
    subtitle: 'The Oort Cloud, nearby suns, the Orion and Carina nurseries, and known exoplanets.'
  },
  {
    id: 'galactic', index: 3, label: 'GALACTIC', kicker: 'SCALE 04',
    title: 'The Milky Way',
    subtitle: 'A barred spiral of 100 billion suns, turning once every 230 million years.'
  },
  {
    id: 'cosmic', index: 4, label: 'COSMIC', kicker: 'SCALE 05',
    title: 'Local Group & Cosmic Web',
    subtitle: 'Andromeda, the Local Group, dark-matter filaments and the Boötes Void.'
  }
];

/* ------------------------------------------------------------------ *
 *  JPL approximate Keplerian elements at J2000 (2451545.0 TDB)
 *  a[AU], e, i[deg], L[deg], longPeri[deg], longNode[deg] + rates per
 *  Julian century. Source: JPL Solar System Dynamics.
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
  'comet-halley': {
    a: [17.834, 0], e: [0.96714, 0], i: [162.26, 0],
    L: [177.75, 0], peri: [111.33, 0], node: [58.42, 0]
  }
};

export const SUN = {
  id: 'sun', name: 'Sun', type: 'star', scale: 'solar', classification: 'STAR · G2V',
  parent: null, diameterKm: 1392700, massKg: 1.98847e30, gravityMs2: 274.0,
  meanTempK: 5772, coreTempK: 1.571e7, escapeVelocityKms: 617.7,
  axialTiltDeg: 7.25, rotationHours: 609.12, orbitalPeriodDays: null,
  distanceLabel: '0 AU · 8.32 light-minutes to Earth', lightTime: '8 min 20 s',
  spectralClass: 'G2V', luminositySun: 1,
  composition: [
    { name: 'Hydrogen', pct: 73.5 }, { name: 'Helium', pct: 24.9 },
    { name: 'Oxygen', pct: 0.8 }, { name: 'Carbon', pct: 0.3 }
  ],
  notes: 'A 4.6-billion-year-old G2V dwarf holding 99.86% of the Solar System\'s mass. Its core fuses 600 million tonnes of hydrogen every second and will keep doing so for another five billion years.'
};

export const PLANETS = [
  {
    id: 'mercury', name: 'Mercury', type: 'planet', scale: 'solar',
    classification: 'TERRESTRIAL PLANET', parent: 'sun',
    diameterKm: 4879.4, massKg: 3.3011e23, gravityMs2: 3.7, meanTempK: 440,
    escapeVelocityKms: 4.25, orbitalVelocityKms: 47.36, axialTiltDeg: 0.034,
    rotationHours: 1407.6, orbitalPeriodDays: 87.969, semiMajorAU: 0.38709927,
    eccentricity: 0.20563593, inclinationDeg: 7.00497902,
    distanceLabel: '0.39 AU · 5.79 light-minutes from the Sun', lightTime: '5 min 47 s',
    composition: [
      { name: 'Iron core', pct: 69 }, { name: 'Silicate mantle', pct: 26 },
      { name: 'Crust', pct: 5 }
    ],
    notes: 'Airless, crater-locked and trapped in a 3:2 spin-orbit resonance. Surface temperatures swing 610 K between the day side and permanently shadowed polar craters where water ice survives.',
    visualRadius: 0.55, texture: 'mercury', tint: 0xa7a49e
  },
  {
    id: 'venus', name: 'Venus', type: 'planet', scale: 'solar',
    classification: 'TERRESTRIAL PLANET', parent: 'sun',
    diameterKm: 12103.6, massKg: 4.8675e24, gravityMs2: 8.87, meanTempK: 737,
    escapeVelocityKms: 10.36, orbitalVelocityKms: 35.02, axialTiltDeg: 177.36,
    rotationHours: -5832.5, orbitalPeriodDays: 224.701, semiMajorAU: 0.72333566,
    eccentricity: 0.00677672, inclinationDeg: 3.39467605,
    distanceLabel: '0.72 AU · 6.01 light-minutes from the Sun', lightTime: '6 min 0 s',
    composition: [
      { name: 'CO₂ atmosphere', pct: 96.5 }, { name: 'Nitrogen', pct: 3.5 },
      { name: 'Surface silicates', pct: 100 }
    ],
    notes: 'A runaway-greenhouse twin of Earth beneath a 92-bar CO₂ envelope. Sulfuric-acid clouds reflect 75% of sunlight; the surface is hot enough to melt lead and rotates retrograde.',
    visualRadius: 0.86, texture: 'venus', tint: 0xd8bd8c, atmosphere: 'venus'
  },
  {
    id: 'earth', name: 'Earth', type: 'planet', scale: 'orbital',
    classification: 'TERRESTRIAL PLANET', parent: 'sun',
    diameterKm: 12742, massKg: 5.97237e24, gravityMs2: 9.807, meanTempK: 288,
    escapeVelocityKms: 11.186, orbitalVelocityKms: 29.78, axialTiltDeg: 23.4393,
    rotationHours: 23.9345, orbitalPeriodDays: 365.256, semiMajorAU: 1.00000261,
    eccentricity: 0.01671123, inclinationDeg: 0.0,
    distanceLabel: '1.00 AU · 8.32 light-minutes from the Sun', lightTime: '8 min 20 s',
    composition: [
      { name: 'Iron-nickel core', pct: 32 }, { name: 'Silicate mantle', pct: 67 },
      { name: 'Crust & oceans', pct: 1 }
    ],
    notes: 'The only known world with liquid-water surface oceans, plate tectonics and a biosphere. Its 23.44° obliquity stabilises seasons; the magnetosphere deflects the solar wind.',
    overview: 'Earth is the only place in the known universe where life is confirmed. Liquid water covers 71% of its surface, a nitrogen-oxygen atmosphere protects it from radiation, and a 23.44° axial tilt drives the seasons without which the biosphere could not persist.\n\nThe planet is not static. Its plates drift, its magnetic field reverses, and its Moon stabilises the obliquity over millions of years. The day-night line you see here is computed from the real subsolar longitude for this exact UTC instant, so the lights of the night side sit where dawn has not yet arrived.',
    visualRadius: 0.9, texture: 'earth', tint: 0x6f9fd8, habitable: true, searchQuery: 'Earth planet'
  },
  {
    id: 'mars', name: 'Mars', type: 'planet', scale: 'solar',
    classification: 'TERRESTRIAL PLANET', parent: 'sun',
    diameterKm: 6779.2, massKg: 6.4171e23, gravityMs2: 3.721, meanTempK: 210,
    escapeVelocityKms: 5.027, orbitalVelocityKms: 24.07, axialTiltDeg: 25.19,
    rotationHours: 24.6229, orbitalPeriodDays: 686.98, semiMajorAU: 1.52371034,
    eccentricity: 0.0933941, inclinationDeg: 1.84969142,
    distanceLabel: '1.52 AU · 12.7 light-minutes from the Sun', lightTime: '12 min 40 s',
    composition: [
      { name: 'Iron-oxide regolith', pct: 45 }, { name: 'Silicate rock', pct: 38 },
      { name: 'Water ice', pct: 9 }, { name: 'CO₂ ice', pct: 8 }
    ],
    notes: 'Home to Olympus Mons (21.9 km) and Valles Marineris (4,000 km). Thin CO₂ atmosphere, ancient river deltas and seasonal polar caps make it the primary astrobiology target.',
    visualRadius: 0.68, texture: 'mars', tint: 0xb46a42, atmosphere: 'mars'
  },
  {
    id: 'jupiter', name: 'Jupiter', type: 'planet', scale: 'solar',
    classification: 'GAS GIANT', parent: 'sun',
    diameterKm: 139820, massKg: 1.8982e27, gravityMs2: 24.79, meanTempK: 165,
    escapeVelocityKms: 59.5, orbitalVelocityKms: 13.06, axialTiltDeg: 3.13,
    rotationHours: 9.925, orbitalPeriodDays: 4332.59, semiMajorAU: 5.202887,
    eccentricity: 0.04838624, inclinationDeg: 1.30439695,
    distanceLabel: '5.20 AU · 43.3 light-minutes from the Sun', lightTime: '43 min 17 s',
    composition: [
      { name: 'Hydrogen', pct: 90 }, { name: 'Helium', pct: 10 },
      { name: 'Methane / ammonia', pct: 0.3 }
    ],
    notes: 'A failed star with 318 Earth masses. The Great Red Spot is an anticyclone wider than Earth; its magnetosphere is the largest structure in the Solar System after the heliosphere.',
    visualRadius: 2.25, texture: 'jupiter', tint: 0xc9b29b
  },
  {
    id: 'saturn', name: 'Saturn', type: 'planet', scale: 'solar',
    classification: 'GAS GIANT', parent: 'sun',
    diameterKm: 116460, massKg: 5.6834e26, gravityMs2: 10.44, meanTempK: 134,
    escapeVelocityKms: 35.5, orbitalVelocityKms: 9.68, axialTiltDeg: 26.73,
    rotationHours: 10.656, orbitalPeriodDays: 10759.22, semiMajorAU: 9.53667594,
    eccentricity: 0.05386179, inclinationDeg: 2.48599187,
    distanceLabel: '9.54 AU · 79.3 light-minutes from the Sun', lightTime: '1 h 19 m',
    composition: [
      { name: 'Hydrogen', pct: 96 }, { name: 'Helium', pct: 3 },
      { name: 'Methane / ammonia', pct: 1 }
    ],
    notes: 'Its 282,000 km ring system spans 73,000 km but is only tens of metres thick. Mean density is 0.687 g/cm³, less than water. Enceladus vents the E-ring from a subsurface ocean.',
    visualRadius: 1.95, texture: 'saturn', tint: 0xd6c4a1, rings: true, searchQuery: 'Saturn rings'
  },
  {
    id: 'uranus', name: 'Uranus', type: 'planet', scale: 'solar',
    classification: 'ICE GIANT', parent: 'sun',
    diameterKm: 50724, massKg: 8.681e25, gravityMs2: 8.69, meanTempK: 76,
    escapeVelocityKms: 21.3, orbitalVelocityKms: 6.8, axialTiltDeg: 97.77,
    rotationHours: -17.24, orbitalPeriodDays: 30688.5, semiMajorAU: 19.18916464,
    eccentricity: 0.04725744, inclinationDeg: 0.77263783,
    distanceLabel: '19.19 AU · 2.66 light-hours from the Sun', lightTime: '2 h 40 m',
    composition: [
      { name: 'Hydrogen', pct: 83 }, { name: 'Helium', pct: 15 },
      { name: 'Methane ice', pct: 2.3 }
    ],
    notes: 'An ice giant knocked onto its side, likely by a primordial impact. Methane absorption gives it the coldest measured planetary atmosphere at the tropopause: 49 K.',
    visualRadius: 1.35, texture: 'uranus', tint: 0x9fd6dd
  },
  {
    id: 'neptune', name: 'Neptune', type: 'planet', scale: 'solar',
    classification: 'ICE GIANT', parent: 'sun',
    diameterKm: 49244, massKg: 1.02413e26, gravityMs2: 11.15, meanTempK: 72,
    escapeVelocityKms: 23.5, orbitalVelocityKms: 5.43, axialTiltDeg: 28.32,
    rotationHours: 16.11, orbitalPeriodDays: 60182, semiMajorAU: 30.06992276,
    eccentricity: 0.00859048, inclinationDeg: 1.77004347,
    distanceLabel: '30.07 AU · 4.17 light-hours from the Sun', lightTime: '4 h 10 m',
    composition: [
      { name: 'Hydrogen', pct: 80 }, { name: 'Helium', pct: 19 },
      { name: 'Methane ice', pct: 1.5 }
    ],
    notes: 'Discovered by mathematical prediction in 1846. Supersonic 2,100 km/h winds, the fastest in the Solar System, drive the Great Dark Spot and methane cirrus.',
    visualRadius: 1.32, texture: 'neptune', tint: 0x5a7fd4
  },
  {
    id: 'pluto', name: 'Pluto', type: 'dwarf planet', scale: 'solar',
    classification: 'DWARF PLANET', parent: 'sun',
    diameterKm: 2376.6, massKg: 1.303e22, gravityMs2: 0.62, meanTempK: 44,
    escapeVelocityKms: 1.21, orbitalVelocityKms: 4.74, axialTiltDeg: 122.53,
    rotationHours: 153.29, orbitalPeriodDays: 90560, semiMajorAU: 39.48211675,
    eccentricity: 0.2488273, inclinationDeg: 17.14001206,
    distanceLabel: '39.48 AU · 5.47 light-hours from the Sun', lightTime: '5 h 28 m',
    composition: [
      { name: 'Rock', pct: 70 }, { name: 'Water ice', pct: 20 },
      { name: 'N₂ / CH₄ / CO ice', pct: 10 }
    ],
    notes: 'A Kuiper Belt dwarf in a 2:3 resonance with Neptune. New Horizons revealed the nitrogen-ice Sputnik Planitia and 3.5 km water-ice mountains in 2015.',
    visualRadius: 0.36, texture: null, tint: 0xb9a898
  }
];

export const MOONS = [
  {
    id: 'moon', name: 'Moon', type: 'moon', scale: 'orbital',
    classification: 'NATURAL SATELLITE', parent: 'earth',
    diameterKm: 3474.8, massKg: 7.342e22, gravityMs2: 1.62, meanTempK: 250,
    escapeVelocityKms: 2.38, orbitalVelocityKms: 1.022, axialTiltDeg: 6.68,
    rotationHours: 655.72, orbitalPeriodDays: 27.321661,
    semiMajorKm: 384400, eccentricity: 0.0549, inclinationDeg: 5.145,
    distanceLabel: '384,400 km · 1.28 light-seconds from Earth', lightTime: '1.28 s',
    composition: [
      { name: 'Anorthosite highlands', pct: 60 }, { name: 'Basaltic maria', pct: 35 },
      { name: 'Regolith', pct: 5 }
    ],
    notes: 'Tidally locked and receding at 3.8 cm per year. Its 18.6-year nodal cycle stabilises Earth\'s obliquity, a key condition for long-term climate stability.',
    overview: 'The Moon is the only other world humans have walked on, and the only one whose surface we can see with the naked eye in detail. It formed ~4.5 billion years ago from debris of a Mars-sized impact with the young Earth.\n\nIts surface preserves a 4-billion-year record of impacts that Earth has erased. Six Apollo crews and India\'s Chandrayaan-3 have touched down at the sites marked in amber on this globe. Click any pin to open the mission archive, including all twelve Moonwalkers.',
    visualRadius: 0.273, texture: 'moon', tint: 0xc8c4bc, searchQuery: 'Moon Apollo'
  },
  {
    id: 'phobos', name: 'Phobos', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'mars', diameterKm: 22.5334, massKg: 1.0659e16, gravityMs2: 0.0057,
    meanTempK: 233, escapeVelocityKms: 0.011, orbitalVelocityKms: 2.138,
    axialTiltDeg: 0, rotationHours: 7.6538, orbitalPeriodDays: 0.31891,
    semiMajorKm: 9376, eccentricity: 0.0151, inclinationDeg: 1.08,
    distanceLabel: '9,376 km from Mars', lightTime: '31 ms',
    composition: [{ name: 'Carbonaceous rock', pct: 80 }, { name: 'Water ice', pct: 20 }],
    notes: 'An irregular 27×22×18 km body spiralling inward at 1.8 cm per year. It will cross the Roche limit and break into a ring in 30–50 million years.',
    visualRadius: 0.05, orbitFactor: 2.2, tint: 0x8a7f72, irregular: true
  },
  {
    id: 'deimos', name: 'Deimos', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'mars', diameterKm: 12.4, massKg: 1.4762e15, gravityMs2: 0.003,
    meanTempK: 233, escapeVelocityKms: 0.0056, orbitalVelocityKms: 1.351,
    axialTiltDeg: 0, rotationHours: 30.312, orbitalPeriodDays: 1.263,
    semiMajorKm: 23463, eccentricity: 0.00033, inclinationDeg: 0.93,
    distanceLabel: '23,463 km from Mars', lightTime: '78 ms',
    composition: [{ name: 'Carbonaceous rock', pct: 85 }, { name: 'Ice', pct: 15 }],
    notes: 'The smaller, smoother Martian moon. It is drifting outward and may escape Mars entirely before the Sun becomes a red giant.',
    visualRadius: 0.038, orbitFactor: 2.8, tint: 0x8f8578, irregular: true
  },
  {
    id: 'io', name: 'Io', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'jupiter', diameterKm: 3643.2, massKg: 8.9319e22, gravityMs2: 1.796,
    meanTempK: 110, escapeVelocityKms: 2.558, orbitalVelocityKms: 17.334,
    axialTiltDeg: 0, rotationHours: 42.459, orbitalPeriodDays: 1.769138,
    semiMajorKm: 421700, eccentricity: 0.0041, inclinationDeg: 0.05,
    distanceLabel: '421,700 km from Jupiter', lightTime: '1.41 s',
    composition: [{ name: 'Sulfur', pct: 55 }, { name: 'Silicate rock', pct: 35 }, { name: 'SO₂ frost', pct: 10 }],
    notes: 'The most volcanically active body in the Solar System. Tidal flexing by Jupiter drives 400+ active volcanoes and a sodium cloud trailing the moon.',
    visualRadius: 0.11, orbitFactor: 2.6, tint: 0xe0c84a
  },
  {
    id: 'europa', name: 'Europa', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'jupiter', diameterKm: 3121.6, massKg: 4.7998e22, gravityMs2: 1.314,
    meanTempK: 102, escapeVelocityKms: 2.025, orbitalVelocityKms: 13.743,
    axialTiltDeg: 0, rotationHours: 85.228, orbitalPeriodDays: 3.551181,
    semiMajorKm: 671034, eccentricity: 0.009, inclinationDeg: 0.47,
    distanceLabel: '671,034 km from Jupiter', lightTime: '2.24 s',
    composition: [{ name: 'Water-ice shell', pct: 55 }, { name: 'Silicate mantle', pct: 30 }, { name: 'Iron core', pct: 15 }],
    notes: 'A cracked ice shell over a global salt-water ocean holding roughly twice Earth\'s ocean volume. Confirmed plumes and chaos terrain make it the prime Europa Clipper target.',
    visualRadius: 0.1, orbitFactor: 3.3, tint: 0xd9d3c4
  },
  {
    id: 'ganymede', name: 'Ganymede', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'jupiter', diameterKm: 5268.2, massKg: 1.4819e23, gravityMs2: 1.428,
    meanTempK: 110, escapeVelocityKms: 2.741, orbitalVelocityKms: 10.88,
    axialTiltDeg: 0.33, rotationHours: 171.709, orbitalPeriodDays: 7.154553,
    semiMajorKm: 1070412, eccentricity: 0.0013, inclinationDeg: 0.2,
    distanceLabel: '1.07 million km from Jupiter', lightTime: '3.57 s',
    composition: [{ name: 'Water ice', pct: 50 }, { name: 'Silicate rock', pct: 35 }, { name: 'Iron core', pct: 15 }],
    notes: 'The largest moon in the Solar System, larger than Mercury, and the only moon with its own intrinsic magnetic field and auroral ovals.',
    visualRadius: 0.15, orbitFactor: 4.1, tint: 0xb7ab95
  },
  {
    id: 'callisto', name: 'Callisto', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'jupiter', diameterKm: 4820.6, massKg: 1.0759e23, gravityMs2: 1.235,
    meanTempK: 134, escapeVelocityKms: 2.44, orbitalVelocityKms: 8.204,
    axialTiltDeg: 0, rotationHours: 400.536, orbitalPeriodDays: 16.689,
    semiMajorKm: 1882700, eccentricity: 0.0074, inclinationDeg: 0.192,
    distanceLabel: '1.88 million km from Jupiter', lightTime: '6.28 s',
    composition: [{ name: 'Water ice', pct: 49 }, { name: 'Rock / iron', pct: 51 }],
    notes: 'One of the most heavily cratered objects known, with a 4-billion-year-old surface and a possible subsurface ocean. It lies outside Jupiter\'s harshest radiation belts.',
    visualRadius: 0.14, orbitFactor: 4.9, tint: 0x8f877b
  },
  {
    id: 'titan', name: 'Titan', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'saturn', diameterKm: 5150, massKg: 1.3452e23, gravityMs2: 1.352,
    meanTempK: 94, escapeVelocityKms: 2.639, orbitalVelocityKms: 5.57,
    axialTiltDeg: 0, rotationHours: 382.68, orbitalPeriodDays: 15.945,
    semiMajorKm: 1221870, eccentricity: 0.0288, inclinationDeg: 0.35,
    distanceLabel: '1.22 million km from Saturn', lightTime: '4.07 s',
    composition: [{ name: 'Methane / ethane lakes', pct: 30 }, { name: 'Water-ice crust', pct: 60 }, { name: 'Silicate interior', pct: 10 }],
    notes: 'A moon with a thicker atmosphere than Earth\'s and stable methane lakes, rain and river networks. Organic haze extends 600 km into its orange sky.',
    visualRadius: 0.14, orbitFactor: 3.5, tint: 0xc8a26a
  },
  {
    id: 'enceladus', name: 'Enceladus', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'saturn', diameterKm: 504.2, massKg: 1.08022e20, gravityMs2: 0.113,
    meanTempK: 75, escapeVelocityKms: 0.239, orbitalVelocityKms: 0.98,
    axialTiltDeg: 0, rotationHours: 32.885, orbitalPeriodDays: 1.370218,
    semiMajorKm: 237948, eccentricity: 0.0047, inclinationDeg: 0.009,
    distanceLabel: '237,948 km from Saturn', lightTime: '0.79 s',
    composition: [{ name: 'Water ice', pct: 92 }, { name: 'Silicate core', pct: 7 }, { name: 'Organics', pct: 1 }],
    notes: 'Its south polar tiger stripes launch 250 km plumes of ice and organics that feed Saturn\'s E-ring. Cassini flew through and detected hydrothermal silica.',
    visualRadius: 0.06, orbitFactor: 2.3, tint: 0xe4eaf0
  },
  {
    id: 'triton', name: 'Triton', type: 'moon', scale: 'solar', classification: 'NATURAL SATELLITE',
    parent: 'neptune', diameterKm: 2706.8, massKg: 2.139e22, gravityMs2: 0.779,
    meanTempK: 38, escapeVelocityKms: 1.455, orbitalVelocityKms: 4.39,
    axialTiltDeg: 0, rotationHours: -141.27, orbitalPeriodDays: -5.877,
    semiMajorKm: 354759, eccentricity: 0.000016, inclinationDeg: 156.885,
    distanceLabel: '354,759 km from Neptune', lightTime: '1.18 s',
    composition: [{ name: 'Nitrogen ice', pct: 55 }, { name: 'Water ice', pct: 30 }, { name: 'Rock', pct: 15 }],
    notes: 'A captured Kuiper Belt object orbiting Neptune backwards. Its cantaloupe terrain and nitrogen geysers were imaged by Voyager 2 in 1989.',
    visualRadius: 0.09, orbitFactor: 3.0, tint: 0xd0cbc4
  }
];

export const HALLEY = {
  id: 'comet-halley', name: '1P/Halley', type: 'comet', scale: 'solar', classification: 'SHORT-PERIOD COMET',
  diameterKm: 11, massKg: 2.2e14, gravityMs2: 0.00022, meanTempK: 210,
  orbitalPeriodDays: 27510, distanceLabel: 'Aphelion 35.1 AU · Perihelion 0.586 AU',
  spectralClass: 'Halley-type short-period comet',
  composition: [{ name: 'Water ice', pct: 70 }, { name: 'Dust / organics', pct: 25 }, { name: 'CO₂ / CO', pct: 5 }],
  notes: 'The most famous periodic comet, on a retrograde 75.3-year orbit. Its ion tail points directly anti-sunward while the dust tail curves along the orbit. Last perihelion 1986; next in 2061.'
};

/* ------------------------------------------------------------------ *
 *  Combined catalog
 * ------------------------------------------------------------------ */
export const DEEP_OBJECTS = [...DEEP_SPACE, ...COSMIC_STRUCTURES];

export const ALL_OBJECTS = [
  SUN, ...PLANETS, ...MOONS, HALLEY, ...SATELLITES, ...LUNAR_SITES,
  ...STARS, ...EXOPLANETS, ...NEBULAE, ...DEEP_SPACE, ...COSMIC_STRUCTURES
];

export const OBJECT_MAP = new Map(ALL_OBJECTS.map((o) => [o.id, o]));

const SEARCH_ALIASES = new Map([
  ['sol', 'sun'], ['terra', 'earth'], ['luna', 'moon'], ['moon', 'moon'],
  ['iss', 'iss'], ['space station', 'iss'], ['hubble', 'hubble'], ['hst', 'hubble'],
  ['webb', 'jwst'], ['jwst', 'jwst'], ['gps', 'gps'], ['starlink', 'starlink'],
  ['voyager', 'voyager-1'], ['voyager 1', 'voyager-1'], ['voyager 2', 'voyager-2'],
  ['apollo', 'apollo-11'], ['apollo 11', 'apollo-11'], ['tranquility', 'apollo-11'],
  ['chandrayaan', 'chandrayaan-3'], ['shiv shakti', 'chandrayaan-3'],
  ['alpha centauri', 'alpha-centauri-a'], ['alpha cen', 'alpha-centauri-a'],
  ['proxima', 'proxima-centauri'], ['proxima b', 'proxima-b'],
  ['trappist', 'trappist-1e'], ['trappist-1', 'trappist-1e'],
  ['kepler', 'kepler-186f'], ['kepler-186', 'kepler-186f'],
  ['orion', 'orion-nebula'], ['m42', 'orion-nebula'], ['carina', 'carina-nebula'],
  ['milky way', 'milky-way'], ['sgr a', 'sgr-a'], ['sagittarius', 'sgr-a'],
  ['black hole', 'sgr-a'], ['andromeda', 'm31'], ['m31', 'm31'],
  ['triangulum', 'm33'], ['m33', 'm33'], ['laniakea', 'laniakea'],
  ['virgo', 'virgo-supercluster'], ['coma', 'coma-supercluster'],
  ['shapley', 'shapley'], ['bootes', 'bootes-void'], ['void', 'bootes-void'],
  ['halley', 'comet-halley'], ['comet', 'comet-halley'], ['oort', 'oort-cloud']
]);

/* ------------------------------------------------------------------ *
 *  Time & orbital mechanics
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

export function solveKepler(M, e, maxIter = 12, tol = 1e-12) {
  let m = M % TAU;
  if (m > Math.PI) m -= TAU;
  if (m < -Math.PI) m += TAU;
  let E = e < 0.8 ? m : Math.PI;
  for (let k = 0; k < maxIter; k++) {
    const f = E - e * Math.sin(E) - m;
    const fp = 1 - e * Math.cos(E);
    if (Math.abs(fp) < 1e-9) break;
    const d = f / fp;
    E -= d;
    if (Math.abs(d) < tol) break;
  }
  return Number.isFinite(E) ? E : m;
}

/** Heliocentric J2000 ecliptic position in AU. */
export function planetPositionAU(id, jd = julianDate()) {
  const el = ELEMENTS[id];
  if (!el) return null;
  const T = centuriesSinceJ2000(jd);
  const a = el.a[0] + el.a[1] * T;
  const e = Math.min(0.999, Math.max(0, el.e[0] + el.e[1] * T));
  const inc = (el.i[0] + el.i[1] * T) * DEG;
  const L = (el.L[0] + el.L[1] * T) * DEG;
  const longPeri = (el.peri[0] + el.peri[1] * T) * DEG;
  const node = (el.node[0] + el.node[1] * T) * DEG;
  const argPeri = longPeri - node;
  const M = L - longPeri;
  const E = solveKepler(M, e);
  const nu = 2 * Math.atan2(
    Math.sqrt(Math.max(0, 1 + e)) * Math.sin(E / 2),
    Math.sqrt(Math.max(1e-9, 1 - e)) * Math.cos(E / 2)
  );
  const r = a * (1 - e * Math.cos(E));
  const u = argPeri + nu;
  const cosU = Math.cos(u), sinU = Math.sin(u);
  const cosN = Math.cos(node), sinN = Math.sin(node);
  const cosI = Math.cos(inc), sinI = Math.sin(inc);
  const x = r * (cosN * cosU - sinN * sinU * cosI);
  const y = r * (sinN * cosU + cosN * sinU * cosI);
  const z = r * sinU * sinI;
  return { x, y, z, r: Math.hypot(x, y, z), trueAnomaly: nu };
}

export function moonRelativePositionAU(id, jd = julianDate()) {
  const m = MOONS.find((b) => b.id === id);
  if (!m) return null;
  const period = m.orbitalPeriodDays;
  const angle = TAU * ((jd - J2000) / period) + (m.id.charCodeAt(0) * 0.618);
  const inc = (m.inclinationDeg || 0) * DEG;
  const a = m.semiMajorKm / AU_KM;
  const r = a * (1 - (m.eccentricity || 0) * Math.cos(angle));
  return {
    x: r * Math.cos(angle),
    y: r * Math.sin(angle) * Math.cos(inc),
    z: r * Math.sin(angle) * Math.sin(inc),
    r
  };
}

/** J2000 ecliptic AU for any Solar System body; null for deep-space objects. */
export function solarPositionAU(id, jd = julianDate()) {
  if (id === 'sun') return { x: 0, y: 0, z: 0, r: 0 };
  if (id === 'comet-halley' || ELEMENTS[id]) return planetPositionAU(id, jd);
  const moon = MOONS.find((m) => m.id === id);
  if (moon) {
    const rel = moonRelativePositionAU(id, jd);
    const parent = solarPositionAU(moon.parent, jd);
    if (!rel || !parent) return null;
    return { x: parent.x + rel.x, y: parent.y + rel.y, z: parent.z + rel.z, r: Math.hypot(parent.x + rel.x, parent.y + rel.y, parent.z + rel.z) };
  }
  return null;
}

/** Unit direction from J2000 RA/Dec degrees (equatorial, z to pole). */
export function raDecToUnit(ra, dec) {
  const a = Number(ra || 0) * DEG;
  const d = Number(dec || 0) * DEG;
  return { x: Math.cos(d) * Math.cos(a), y: Math.cos(d) * Math.sin(a), z: Math.sin(d) };
}

/** Position in light-years from the Sun for catalog objects. */
export function catalogPositionLy(id) {
  const o = OBJECT_MAP.get(id);
  if (!o) return null;
  const distanceLy = o.distanceLy ?? (o.host ? OBJECT_MAP.get(o.host)?.distanceLy : null);
  if (typeof distanceLy !== 'number') return null;
  const d = raDecToUnit(o.ra ?? 0, o.dec ?? 0);
  return { x: d.x * distanceLy, y: d.y * distanceLy, z: d.z * distanceLy, r: distanceLy };
}

/* ------------------------------------------------------------------ *
 *  Real-time Earth orientation
 * ------------------------------------------------------------------ */

/**
 * Solar declination and equation of time (NOAA approximation). Accurate to
 * well under 0.1° for the era this observatory will be open.
 */
export function solarEphemeris(date = new Date()) {
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const day = (date.getTime() - start) / 86400000 + 1;
  const hour = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  const g = (TAU / 365.24) * (day - 1 + (hour - 12) / 24);
  const eqTime = 229.18 * (
    0.000075 + 0.001868 * Math.cos(g) - 0.032077 * Math.sin(g)
    - 0.014615 * Math.cos(2 * g) - 0.040849 * Math.sin(2 * g)
  );
  const decl = 0.006918 - 0.399912 * Math.cos(g) + 0.070257 * Math.sin(g)
    - 0.006758 * Math.cos(2 * g) + 0.000907 * Math.sin(2 * g)
    - 0.002697 * Math.cos(3 * g) + 0.00148 * Math.sin(3 * g);
  const utcMinutes = hour * 60;
  let lon = -(utcMinutes - 720) / 4 - eqTime / 4;
  lon = ((lon + 540) % 360) - 180;
  const lat = decl / DEG;
  return { lat, lon, declinationDeg: lat, equationOfTimeMin: eqTime };
}

/**
 * Greenwich Mean Sidereal Time in degrees. Used for the satellite positions
 * and available to any UI that wants the real sidereal angle of Earth.
 */
export function gmstDegrees(date = new Date()) {
  const jd = julianDate(date);
  const T = (jd - J2000) / 36525;
  let gmst = 280.46061837 + 360.98564736629 * (jd - J2000) + 0.000387933 * T * T - (T * T * T) / 38710000;
  gmst = ((gmst % 360) + 360) % 360;
  return gmst;
}

/** Local apparent solar time in decimal hours at a longitude. */
export function localSolarTime(date, longitudeDeg) {
  const sp = solarEphemeris(date);
  const utcHours = date.getUTCHours() + date.getUTCMinutes() / 60 + date.getUTCSeconds() / 3600;
  let t = utcHours + (longitudeDeg - sp.lon) / 15;
  t = ((t % 24) + 24) % 24;
  return t;
}

/** Day or night at a geographic point right now, from the true subsolar point. */
export function dayNightAt(latitudeDeg, longitudeDeg, date = new Date()) {
  const sp = solarEphemeris(date);
  const lat = latitudeDeg * DEG;
  const lon = longitudeDeg * DEG;
  const sLat = sp.lat * DEG;
  const sLon = sp.lon * DEG;
  const cosZenith = Math.sin(lat) * Math.sin(sLat)
    + Math.cos(lat) * Math.cos(sLat) * Math.cos(lon - sLon);
  const sunAltitudeDeg = Math.asin(Math.max(-1, Math.min(1, cosZenith))) / DEG;
  return {
    isDay: sunAltitudeDeg > -0.833,
    sunAltitudeDeg,
    subsolar: sp,
    solarTime: localSolarTime(date, longitudeDeg)
  };
}

/* ------------------------------------------------------------------ *
 *  Moon phase and light-travel helpers
 * ------------------------------------------------------------------ */
export function moonPhase(date = new Date()) {
  const synodic = 29.530588853;
  const knownNew = Date.UTC(2000, 0, 6, 18, 14);
  const age = (((date.getTime() - knownNew) / 86400000) % synodic + synodic) % synodic;
  const illumination = 0.5 * (1 - Math.cos(TAU * (age / synodic)));
  return { ageDays: age, illumination, phase: illumination < 0.06 ? 'New Moon' : illumination > 0.94 ? 'Full Moon' : 'Partial' };
}

export function lightTravelLabel(km) {
  const seconds = km / 299792.458;
  if (seconds < 1) return `${(seconds * 1000).toFixed(0)} ms`;
  if (seconds < 90) return `${seconds.toFixed(1)} s`;
  const minutes = seconds / 60;
  if (minutes < 90) return `${minutes.toFixed(1)} min`;
  const hours = minutes / 60;
  if (hours < 48) return `${hours.toFixed(1)} h`;
  const days = hours / 24;
  if (days < 800) return `${days.toFixed(1)} d`;
  return `${(days / 365.25).toFixed(2)} yr`;
}

/* ------------------------------------------------------------------ *
 *  Approximate ISS orbit when the live feed is unavailable
 * ------------------------------------------------------------------ */
export function issFallbackGeo(date = new Date()) {
  const periodMin = 92.68;
  const epoch = Date.UTC(2025, 0, 1, 0, 0, 0);
  const minutes = (date.getTime() - epoch) / 60000;
  const u = (TAU * minutes) / periodMin + 0.75;
  const inc = 51.64 * DEG;
  const lat = Math.asin(Math.sin(inc) * Math.sin(u)) / DEG;
  const inertial = Math.atan2(Math.cos(inc) * Math.sin(u), Math.cos(u)) / DEG;
  const lon = ((inertial - gmstDegrees(date) + 540) % 360) - 180;
  return {
    latitude: lat,
    longitude: lon,
    altitudeKm: 418 + 8 * Math.sin(minutes / 33),
    velocityKmh: 27580,
    source: 'propagated'
  };
}

/* ------------------------------------------------------------------ *
 *  Object lookup, search, classification
 * ------------------------------------------------------------------ */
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
      else if ((o.classification || '').toLowerCase().includes(q)) score = 22;
      else if ((o.notes || '').toLowerCase().includes(q)) score = 10;
      return { o, score };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score || a.o.name.localeCompare(b.o.name))
    .slice(0, limit)
    .map((r) => r.o);
}

export function scaleFor(id) {
  const o = OBJECT_MAP.get(id);
  return o ? o.scale || 'solar' : 'solar';
}

export function scaleIndexFor(id) {
  const idScale = scaleFor(id);
  return SCALES.find((s) => s.id === idScale)?.index ?? 0;
}

export function scalesFor(id) {
  if (id === 'earth' || id === 'moon') return ['orbital', 'solar'];
  if (id === 'sun') return ['solar', 'orbital'];
  return [scaleFor(id)];
}

export function classificationFor(o) {
  if (!o) return 'OBJECT';
  return o.classification || String(o.type || 'object').toUpperCase();
}

/* ------------------------------------------------------------------ *
 *  Documentation content
 * ------------------------------------------------------------------ */
function compositionLine(o) {
  if (!Array.isArray(o.composition) || !o.composition.length) return '';
  return o.composition.map((c) => `${c.name} ${c.pct}%`).join(' · ');
}

export function overviewFor(o) {
  if (!o) return [];
  const curated = OVERVIEWS[o.id] || o.overview;
  const paragraphs = [];
  if (curated) {
    paragraphs.push(...String(curated).split(/\n\n+/));
  } else if (o.notes) {
    paragraphs.push(o.notes);
  }
  if (paragraphs.length < 2) {
    const facts = [];
    if (o.designation) facts.push(`Catalogued as ${o.designation}.`);
    if (o.distanceLabel) facts.push(`Distance and scale: ${o.distanceLabel}.`);
    if (o.orbitalPeriodDays) facts.push(`One orbit takes ${formatDuration(o.orbitalPeriodDays)}.`);
    if (o.composition) facts.push(`Composition is dominated by ${compositionLine(o)}.`);
    if (facts.length) {
      paragraphs.push(`${o.name} is a ${classificationFor(o).toLowerCase()}. ${facts.join(' ')} The figures in the telemetry tab are sourced from NASA/JPL mission data and are shown in the units researchers use.`);
    }
  }
  return paragraphs;
}

export function linksFor(o) {
  if (!o) return [];
  if (CURATED_LINKS[o.id]) return CURATED_LINKS[o.id].map((l) => ({ ...l }));
  const q = encodeURIComponent(o.searchQuery || o.name);
  return [
    { label: 'NASA Science', url: `https://science.nasa.gov/search/?q=${q}` },
    { label: 'Wikipedia', url: `https://en.wikipedia.org/wiki/Special:Search?search=${q}` }
  ];
}

export function telemetryRows(o) {
  if (!o) return [];
  if (Array.isArray(o.telemetry)) return o.telemetry;
  const rows = [];
  const add = (label, value) => {
    if (value !== undefined && value !== null && value !== '') rows.push({ label, value });
  };
  if (o.designation) add('Designation', o.designation);
  add('Classification', classificationFor(o));
  if (o.diameterKm) add('Diameter', `${formatNumber(o.diameterKm)} km`);
  if (o.massKg) add('Mass', `${formatScientific(o.massKg)} kg`);
  if (o.gravityMs2) add('Surface gravity', `${o.gravityMs2} m/s²`);
  if (o.meanTempK) add('Mean temperature', `${o.meanTempK} K · ${(o.meanTempK - 273.15).toFixed(0)} °C`);
  if (o.escapeVelocityKms) add('Escape velocity', `${o.escapeVelocityKms} km/s`);
  if (o.orbitalVelocityKms) add('Orbital velocity', `${o.orbitalVelocityKms} km/s`);
  if (o.rotationHours) add('Rotation period', formatDuration(Math.abs(o.rotationHours) / 24, true) + (o.rotationHours < 0 ? ' (retrograde)' : ''));
  if (o.axialTiltDeg !== undefined && o.axialTiltDeg !== null) add('Axial tilt', `${o.axialTiltDeg}°`);
  if (o.orbitalPeriodDays) add('Orbital period', formatDuration(o.orbitalPeriodDays));
  if (o.semiMajorKm) add('Orbit radius', `${formatNumber(o.semiMajorKm)} km`);
  if (o.distanceLabel) add('Distance', o.distanceLabel);
  if (o.lightTime) add('Light travel', o.lightTime);
  if (o.spectralClass) add('Spectral class', o.spectralClass);
  if (o.composition) add('Composition', compositionLine(o));
  return rows;
}

export function formatNumber(n) {
  if (!Number.isFinite(Number(n))) return '—';
  return Number(n).toLocaleString('en-US', { maximumFractionDigits: 2 });
}

export function formatScientific(n) {
  const value = Number(n);
  if (!Number.isFinite(value) || value === 0) return '—';
  if (value < 0.01 || value > 1e7) return value.toExponential(2).replace('e+', ' × 10^');
  return value.toLocaleString('en-US', { maximumFractionDigits: 0 });
}

export function formatDuration(days, isDays = false) {
  if (isDays) return `${days.toFixed(2)} d`;
  if (!Number.isFinite(days)) return '—';
  if (Math.abs(days) < 2) return `${(days * 24).toFixed(1)} h`;
  if (Math.abs(days) < 800) return `${days.toFixed(2)} d`;
  return `${(days / 365.25).toFixed(2)} yr`;
}

/** Real-world sub-solar coordinates for the AI system prompt. */
export function worldContextString(date = new Date()) {
  const sp = solarEphemeris(date);
  const phase = moonPhase(date);
  return [
    `UTC now: ${date.toISOString()}`,
    `Subsolar point: ${sp.lat.toFixed(3)}°, ${sp.lon.toFixed(3)}° (the Sun is directly overhead there)`,
    `Solar declination: ${sp.declinationDeg.toFixed(3)}°`,
    `Equation of time: ${sp.equationOfTimeMin.toFixed(2)} minutes`,
    `Moon illumination: ${(phase.illumination * 100).toFixed(1)}% · ${phase.phase}`
  ].join('\n');
}
