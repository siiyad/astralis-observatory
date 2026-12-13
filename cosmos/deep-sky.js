/**
 * ASTRALIS — deep-sky catalog.
 *
 * Stars, exoplanet systems, nebulae, the galactic centre, Local Group
 * galaxies and the largest structures in the observable universe. Positions
 * are J2000 equatorial (ra/dec) and distances in light-years; the layer
 * renderer decides how to compress that range into a walkable scene.
 */

export const STARS = [
  {
    id: 'alpha-centauri-a', name: 'Alpha Centauri A', type: 'star', scale: 'stellar',
    classification: 'STAR · G2V', designation: 'Rigil Kentaurus · HIP 71683',
    distanceLy: 4.365, ra: 219.9, dec: -60.83, magnitude: -0.01,
    spectralClass: 'G2V', luminositySun: 1.519, diameterKm: 1737000,
    massKg: 2.188e30, meanTempK: 5790,
    distanceLabel: '4.37 ly · 41.3 trillion km', lightTime: '4.37 years',
    notes: 'The solar-mass primary of the nearest stellar system. It orbits Alpha Centauri B every 79.9 years at a mean separation of 23.4 AU.',
    searchQuery: 'Alpha Centauri A'
  },
  {
    id: 'alpha-centauri-b', name: 'Alpha Centauri B', type: 'star', scale: 'stellar',
    classification: 'STAR · K1V', designation: 'Toliman · HIP 71681',
    distanceLy: 4.365, ra: 219.95, dec: -60.84, magnitude: 1.33,
    spectralClass: 'K1V', luminositySun: 0.5, diameterKm: 1223000,
    massKg: 1.804e30, meanTempK: 5260,
    distanceLabel: '4.37 ly · 41.3 trillion km', lightTime: '4.37 years',
    notes: 'An orange K-dwarf companion, 0.9 solar masses, with a 40-day activity cycle. The pair is moving toward the Sun and will become the brightest star in the sky in about 28,000 years.',
    searchQuery: 'Alpha Centauri B'
  },
  {
    id: 'proxima-centauri', name: 'Proxima Centauri', type: 'star', scale: 'stellar',
    classification: 'STAR · M5.5Ve', designation: 'V645 Centauri · HIP 70890',
    distanceLy: 4.2465, ra: 217.43, dec: -62.68, magnitude: 11.13,
    spectralClass: 'M5.5Ve', luminositySun: 0.0017, diameterKm: 201000,
    massKg: 2.43e29, meanTempK: 3042,
    distanceLabel: '4.25 ly · 40.2 trillion km', lightTime: '4.25 years',
    notes: 'The closest star to the Sun, a violent flare M-dwarf hosting Proxima b in its habitable zone. Stellar flares can raise ultraviolet flux by a factor of 100.',
    overview: 'Proxima Centauri is the closest star to the Solar System, a dim red dwarf locked in a slow gravitational dance with the Alpha Centauri pair. It is only 12% of the Sun\'s mass and emits 0.17% of its light.\n\nIn 2016 astronomers found Proxima b, an Earth-mass planet in the habitable zone. Because the star is so faint, that zone is a tight 11-day orbit — close enough that the planet is almost certainly tidally locked. Powerful flares make its atmosphere a live question for future direct-imaging missions.',
    searchQuery: 'Proxima Centauri'
  },
  {
    id: 'sirius', name: 'Sirius', type: 'star', scale: 'stellar',
    classification: 'STAR · A1V', designation: 'α Canis Majoris A · HIP 32349',
    distanceLy: 8.6, ra: 101.287, dec: -16.716, magnitude: -1.46,
    spectralClass: 'A1V', luminositySun: 25.4, diameterKm: 2380000,
    massKg: 4.03e30, meanTempK: 9940,
    distanceLabel: '8.60 ly · 81.3 trillion km', lightTime: '8.60 years',
    notes: 'The brightest night-sky star, an A1V white main-sequence star orbited by Sirius B, a 0.98 solar-mass white dwarf with a 50-year period. The pair will keep brightening for 60,000 years.',
    searchQuery: 'Sirius star'
  },
  {
    id: 'vega', name: 'Vega', type: 'star', scale: 'stellar',
    classification: 'STAR · A0V', designation: 'α Lyrae · HIP 91262',
    distanceLy: 25.04, ra: 279.234, dec: 38.784, magnitude: 0.03,
    spectralClass: 'A0V', luminositySun: 40.1, diameterKm: 4800000,
    massKg: 4.2e30, meanTempK: 9602,
    distanceLabel: '25.04 ly · 237 trillion km', lightTime: '25.0 years',
    notes: 'The photometric zero-point star and former north pole star. A rapid rotator with a dusty debris disk and prototype δ Scuti pulsations.',
    searchQuery: 'Vega star'
  },
  {
    id: 'betelgeuse', name: 'Betelgeuse', type: 'star', scale: 'stellar',
    classification: 'RED SUPERGIANT', designation: 'α Orionis · HIP 27989',
    distanceLy: 642.5, ra: 88.79, dec: 7.407, magnitude: 0.42,
    spectralClass: 'M1–2 Ia-ab', luminositySun: 126000, diameterKm: 1.12e9,
    massKg: 3.32e31, meanTempK: 3600,
    distanceLabel: '642.5 ly · 6.08 quadrillion km', lightTime: '642 years',
    notes: 'A red supergiant near the end of its life, roughly 764 times the Sun\'s radius. Its 2019–20 Great Dimming was caused by a dusty mass-ejection event. It will core-collapse within ~100,000 years.',
    overview: 'Betelgeuse is a red supergiant in Orion\'s shoulder, so large that if placed at the Sun\'s position it would engulf the orbit of Jupiter. It is losing mass at a prodigious rate and has only tens of thousands of years left.\n\nIn 2019 the star dimmed by a third, prompting speculation that a supernova was imminent. Hubble and ground-based data showed the cause was a cloud of dust ejected from the star, condensing in the cooling material. Its eventual supernova will be visible in daylight for weeks.',
    searchQuery: 'Betelgeuse'
  },
  {
    id: 'trappist-1', name: 'TRAPPIST-1', type: 'star', scale: 'stellar',
    classification: 'STAR · M8V', designation: '2MASS J23062928-0502285',
    distanceLy: 40.66, ra: 346.62, dec: -5.04, magnitude: 18.8,
    spectralClass: 'M8V', luminositySun: 0.00055, diameterKm: 166000,
    massKg: 1.78e29, meanTempK: 2566,
    distanceLabel: '40.66 ly · 384 trillion km', lightTime: '40.7 years',
    notes: 'An ultracool dwarf with seven Earth-sized planets, all packed inside a region smaller than Mercury\'s orbit. All seven are likely tidally locked.',
    overview: 'TRAPPIST-1 is an ultracool red dwarf hosting seven Earth-sized planets. The entire system would fit inside Mercury\'s orbit, making transits frequent and atmospheres observable.\n\nThree planets — e, f and g — orbit in the habitable zone, where liquid water could survive on a suitable surface. JWST is now measuring their atmospheres. The star\'s flares and the planets\' likely tidal locking make the system a natural laboratory for habitability beyond the Sun.',
    searchQuery: 'TRAPPIST-1 star planets'
  },
  {
    id: 'kepler-186', name: 'Kepler-186', type: 'star', scale: 'stellar',
    classification: 'STAR · M1V', designation: 'KOI-571 · KIC 8120608',
    distanceLy: 579.7, ra: 299.0, dec: 43.95, magnitude: 14.6,
    spectralClass: 'M1V', luminositySun: 0.04, diameterKm: 730000,
    massKg: 9.55e29, meanTempK: 3755,
    distanceLabel: '579.7 ly · 5.48 quadrillion km', lightTime: '580 years',
    notes: 'A red dwarf hosting Kepler-186f, the first Earth-size planet confirmed in another star\'s habitable zone.',
    searchQuery: 'Kepler-186'
  }
];

export const EXOPLANETS = [
  {
    id: 'proxima-b', name: 'Proxima Centauri b', type: 'exoplanet', scale: 'stellar',
    classification: 'EXOPLANET · SUPER-EARTH', designation: 'Proxima b · GJ 551 b',
    host: 'proxima-centauri', ra: 217.43, dec: -62.68, distanceLy: 4.2465,
    radiusEarth: 1.08, massEarth: 1.07, orbitalPeriodDays: 11.186, eqTempK: 234,
    discoveryYear: 2016, discoveryMethod: 'Radial velocity', semiMajorAU: 0.0485,
    distanceLabel: '4.25 ly · 40.2 trillion km', lightTime: '4.25 years',
    notes: 'The nearest known exoplanet, orbiting in the habitable zone of Proxima Centauri. Its 11.2-day year keeps one face toward the star, and flare activity may have stripped its atmosphere.',
    overview: 'Proxima Centauri b is the closest known exoplanet, just 4.25 light-years away. It has at least 1.07 Earth masses and completes an orbit in 11.2 days, placing it inside the red dwarf\'s narrow habitable zone.\n\nWith current telescopes the planet is not directly imaged; it was found through the tiny wobble its gravity induces in Proxima\'s spectrum. Whether it has an atmosphere, oceans, or a magnetosphere is unknown. The star\'s violent flares make it a harsh environment, and future missions may search for auroral radio emission or reflected starlight.',
    searchQuery: 'Proxima Centauri b exoplanet'
  },
  {
    id: 'trappist-1e', name: 'TRAPPIST-1e', type: 'exoplanet', scale: 'stellar',
    classification: 'EXOPLANET · ROCKY HABITABLE-ZONE', designation: 'TRAPPIST-1 e',
    host: 'trappist-1', ra: 346.62, dec: -5.04, distanceLy: 40.66,
    radiusEarth: 0.92, massEarth: 0.69, orbitalPeriodDays: 6.1, eqTempK: 251,
    discoveryYear: 2017, discoveryMethod: 'Transit photometry', semiMajorAU: 0.029,
    distanceLabel: '40.66 ly · 384 trillion km', lightTime: '40.7 years',
    notes: 'One of three Earth-sized planets in the TRAPPIST-1 habitable zone. Its size, mass and incident flux make it one of the most promising targets in the search for a temperate rocky world.',
    overview: 'TRAPPIST-1e is one of seven Earth-sized planets around an ultracool red dwarf 40.7 light-years away. It receives about 65% of the sunlight Earth does and sits in the middle of the habitable zone.\n\nIts radius and mass are both close to Earth\'s, making it one of the most Earth-like planets known in terms of bulk density. JWST has already observed transits to test for an atmosphere. With a 6.1-day orbit, the planet is likely tidally locked, which would create a permanent day side and night side.',
    searchQuery: 'TRAPPIST-1e exoplanet'
  },
  {
    id: 'kepler-186f', name: 'Kepler-186f', type: 'exoplanet', scale: 'stellar',
    classification: 'EXOPLANET · EARTH-SIZE', designation: 'KOI-571.05 · Kepler-186 f',
    host: 'kepler-186', ra: 299.0, dec: 43.95, distanceLy: 579.7,
    radiusEarth: 1.17, massEarth: 1.5, orbitalPeriodDays: 129.94, eqTempK: 188,
    discoveryYear: 2014, discoveryMethod: 'Transit photometry', semiMajorAU: 0.432,
    distanceLabel: '579.7 ly · 5.48 quadrillion km', lightTime: '580 years',
    notes: 'The first Earth-size planet confirmed in another star\'s habitable zone. It receives about a third of the sunlight Earth does, placing it near the outer edge of the zone.',
    overview: 'Kepler-186f was the first Earth-size planet found in the habitable zone of another star, announced in 2014. It orbits a red dwarf 580 light-years away every 130 days.\n\nIts 1.17 Earth radii place it firmly in the rocky-planet regime. Because its star is much cooler than the Sun, the habitable zone is far closer in, and Kepler-186f receives only about 32% of Earth\'s sunlight. Any water would be colder, and the planet\'s atmosphere — if it has one — would need to provide significant greenhouse warming.',
    searchQuery: 'Kepler-186f exoplanet'
  }
];

export const NEBULAE = [
  {
    id: 'orion-nebula', name: 'Orion Nebula', type: 'nebula', scale: 'stellar',
    classification: 'EMISSION NEBULA · M42', designation: 'M42 · NGC 1976',
    distanceLy: 1344, ra: 83.822, dec: -5.391, diameterLy: 24,
    diameterKm: 227000000000000, massKg: 3.98e33, meanTempK: 10,
    distanceLabel: '1,344 ly · 1.27 × 10¹⁶ km', lightTime: '1,344 years',
    spectralClass: 'H II emission region',
    notes: 'The nearest massive star-forming region, 24 ly across. Its Trapezium cluster of four O/B stars ionises the gas, and the nebula hosts roughly 700 protostars in the Kleinmann-Low cluster.',
    overview: 'The Orion Nebula is the nearest large stellar nursery, visible to the naked eye as the fuzzy middle star of Orion\'s sword. It is a cavity carved into a molecular cloud by the ultraviolet radiation of the Trapezium cluster.\n\nInside the glowing hydrogen, more than 2,000 young stars are forming. Hubble has imaged protoplanetary disks, jets and pillars of gas being eroded by the Trapezium\'s wind. The nebula is a snapshot of the environment in which the Sun and planets formed 4.6 billion years ago.',
    searchQuery: 'Orion Nebula M42'
  },
  {
    id: 'carina-nebula', name: 'Carina Nebula', type: 'nebula', scale: 'stellar',
    classification: 'H II REGION · NGC 3372', designation: 'NGC 3372 · Great Nebula in Carina',
    distanceLy: 8500, ra: 161.265, dec: -59.867, diameterLy: 300,
    diameterKm: 2840000000000000, massKg: 1.99e35, meanTempK: 10,
    distanceLabel: '8,500 ly · 8.04 × 10¹⁶ km', lightTime: '8,500 years',
    spectralClass: 'Giant H II region',
    notes: 'A 300-ly star factory containing Eta Carinae, a 100 solar-mass luminous blue variable that erupted in 1843 and may explode as a supernova. Home to the Mystic Mountain pillars imaged by Hubble.',
    overview: 'The Carina Nebula is one of the largest and brightest star-forming regions in the Milky Way, 8,500 light-years away. It spans 300 light-years and contains some of the most massive stars known.\n\nAt its heart lies Eta Carinae, a volatile binary that erupted in 1843 and briefly became the second-brightest star in the sky. JWST\'s infrared view has revealed dozens of jets and protostars hidden behind the dust, while Hubble\'s visible-light images captured the towering "Mystic Mountain" pillars being sculpted by stellar winds.',
    searchQuery: 'Carina Nebula NGC 3372'
  }
];

export const DEEP_SPACE = [
  {
    id: 'sgr-a', name: 'Sagittarius A*', type: 'blackhole', scale: 'galactic',
    classification: 'SUPERMASSIVE BLACK HOLE', designation: 'Sgr A* · Galactic Centre',
    distanceLy: 26670, ra: 266.417, dec: -29.008, massSolar: 4.15e6,
    massKg: 8.26e36, diameterKm: 25400000, meanTempK: 1.0e7,
    distanceLabel: '26,670 ly · 2.52 × 10¹⁷ km', lightTime: '26,670 years',
    notes: 'The 4.15-million-solar-mass black hole at the Milky Way\'s centre. The Event Horizon Telescope imaged its shadow in 2022; flares occur as plasma orbits at 0.3c.',
    overview: 'Sagittarius A* is the 4.15-million-solar-mass black hole at the centre of the Milky Way. Its event horizon is about 24 million kilometres across, small enough to fit inside Mercury\'s orbit.\n\nThe Event Horizon Telescope released the first image of its shadow in 2022, using radio dishes across the planet as one Earth-sized telescope. Gas orbiting close to the horizon flares in X-rays and infrared, and stars near the centre whip around at thousands of kilometres per second, providing the most direct evidence that a black hole is there.',
    searchQuery: 'Sagittarius A black hole'
  },
  {
    id: 'milky-way', name: 'Milky Way', type: 'galaxy', scale: 'galactic',
    classification: 'BARRED SPIRAL GALAXY', designation: 'SB(s)bc · The Galaxy',
    distanceLy: 26670, ra: 266.417, dec: -29.008, diameterLy: 100000,
    starCount: '100–400 billion', massKg: 2.2e42, meanTempK: 2.7,
    distanceLabel: '100,000 ly across · we are inside it', lightTime: '26,670 yr to centre',
    notes: 'A 100,000-ly barred spiral with 100–400 billion stars. The Sun sits 26,670 ly from the centre on the Orion Spur, orbiting once every 225–250 million years.',
    overview: 'The Milky Way is a barred spiral galaxy of 100–400 billion stars. Its disk is 100,000 light-years across and about 1,000 light-years thick; the Sun sits on the Orion Spur, roughly two-thirds of the way out from the centre.\n\nThe galaxy rotates differentially: the inner disk turns faster than the outer. The Sun completes one orbit every 230 million years at 220 km/s. Around the bright disk lie a thicker stellar halo, globular clusters, and a vast dark-matter halo that holds everything together.',
    searchQuery: 'Milky Way galaxy'
  },
  {
    id: 'm31', name: 'Andromeda Galaxy', type: 'galaxy', scale: 'cosmic',
    classification: 'SPIRAL GALAXY · M31', designation: 'M31 · NGC 224',
    distanceLy: 2537000, ra: 10.685, dec: 41.269, diameterLy: 152000,
    massKg: 2.0e42, meanTempK: 2.7, luminositySun: 2.6e10,
    distanceLabel: '2.537 Mly · 2.40 × 10¹⁹ km', lightTime: '2.54 million years',
    notes: 'The Local Group\'s largest galaxy, 152,000 ly across and about 1 trillion solar masses. It is approaching the Milky Way at 110 km/s and will merge with us in about 4.5 billion years.',
    overview: 'Andromeda is the nearest large spiral galaxy and the most distant object visible to the unaided eye. It is roughly twice as wide as the Milky Way and contains about a trillion stars.\n\nAndromeda is approaching us at 110 km/s. In about 4.5 billion years the two galaxies will merge, forming an elliptical galaxy sometimes called "Milkomeda". The collision will throw stars into new orbits, but the vast distances between stars mean individual systems rarely collide.',
    searchQuery: 'Andromeda Galaxy M31'
  },
  {
    id: 'm33', name: 'Triangulum Galaxy', type: 'galaxy', scale: 'cosmic',
    classification: 'SPIRAL GALAXY · M33', designation: 'M33 · NGC 598',
    distanceLy: 2730000, ra: 23.462, dec: 30.66, diameterLy: 60000,
    massKg: 5.0e40, meanTempK: 2.7, luminositySun: 4.0e9,
    distanceLabel: '2.73 Mly · 2.58 × 10¹⁹ km', lightTime: '2.73 million years',
    notes: 'The third-largest Local Group galaxy and a satellite of Andromeda. It hosts NGC 604, one of the largest known H II regions, spanning 1,500 light-years.',
    searchQuery: 'Triangulum Galaxy M33'
  }
];

export const COSMIC_STRUCTURES = [
  {
    id: 'virgo-supercluster', name: 'Virgo Supercluster', type: 'supercluster', scale: 'cosmic',
    classification: 'GALAXY SUPERCLUSTER', designation: 'Local Supercluster · Laniakea lobe',
    distanceLy: 65000000, ra: 187.7, dec: 12.4, diameterLy: 110000000,
    massKg: 2.39e45, meanTempK: 2.7,
    distanceLabel: '65 Mly · 6.15 × 10²⁰ km', lightTime: '65 million years',
    notes: 'A 110-Mly-wide concentration of about 100 galaxy groups centred on the Virgo Cluster. The Local Group lies on its outer rim and is falling inward at roughly 200 km/s.',
    searchQuery: 'Virgo Supercluster'
  },
  {
    id: 'laniakea', name: 'Laniakea Supercluster', type: 'supercluster', scale: 'cosmic',
    classification: 'SUPERCLUSTER · 100,000 GALAXIES', designation: 'Local Supercluster complex',
    distanceLy: 250000000, ra: 158.0, dec: -46.0, diameterLy: 520000000,
    massKg: 1.0e46, meanTempK: 2.7,
    distanceLabel: '250 Mly · 2.37 × 10²¹ km', lightTime: '250 million years',
    notes: '"Immeasurable heaven" — a 520-Mly-wide basin of attraction containing 100,000 galaxies, including the Virgo Supercluster. Its flow field was mapped by Tully et al. in 2014.',
    overview: 'Laniakea is the supercluster we live in: a basin of gravitational attraction 520 million light-years across, containing about 100,000 galaxies. Its name means "immeasurable heaven" in Hawaiian.\n\nAstronomers mapped it by measuring the peculiar velocities of galaxies, not just their expansion with the universe. Those motions reveal a vast watershed of dark-matter gravity, with the Great Attractor and the Shapley Concentration pulling our Local Group toward it.',
    searchQuery: 'Laniakea Supercluster'
  },
  {
    id: 'coma-supercluster', name: 'Coma Supercluster', type: 'supercluster', scale: 'cosmic',
    classification: 'GALAXY CLUSTER COMPLEX', designation: 'Coma Cluster · Abell 1656',
    distanceLy: 321000000, ra: 194.95, dec: 27.98, diameterLy: 100000000,
    massKg: 1.5e45, meanTempK: 1.0e8,
    distanceLabel: '321 Mly · 3.04 × 10²¹ km', lightTime: '321 million years',
    notes: 'A dense cluster of more than 1,000 galaxies whose hot intracluster medium glows at 100 million K. It anchors the Coma Supercluster and the Great Wall filament.',
    searchQuery: 'Coma Cluster'
  },
  {
    id: 'shapley', name: 'Shapley Supercluster', type: 'supercluster', scale: 'cosmic',
    classification: 'MASSIVE SUPERCLUSTER', designation: 'Shapley Concentration',
    distanceLy: 650000000, ra: 201.0, dec: -31.0, diameterLy: 400000000,
    massKg: 1.0e46, meanTempK: 2.7,
    distanceLabel: '650 Mly · 6.15 × 10²¹ km', lightTime: '650 million years',
    notes: 'The most massive structure within a billion light-years: 8,000 galaxies and a gravitational anomaly that pulls the Local Group at 600 km/s. It lies near the Great Attractor flow axis.',
    searchQuery: 'Shapley Supercluster'
  },
  {
    id: 'perseus-pisces', name: 'Perseus–Pisces Filament', type: 'supercluster', scale: 'cosmic',
    classification: 'GALAXY FILAMENT', designation: 'Pisces–Perseus Supercluster',
    distanceLy: 250000000, ra: 49.0, dec: 44.0, diameterLy: 300000000,
    massKg: 3.0e45, meanTempK: 2.7,
    distanceLabel: '250 Mly · 2.37 × 10²¹ km', lightTime: '250 million years',
    notes: 'One of the largest nearby structures: a 300-Mly wall of galaxies including the Perseus Cluster, strung along a dark-matter filament toward Pisces.',
    searchQuery: 'Perseus-Pisces Supercluster'
  },
  {
    id: 'bootes-void', name: 'Boötes Void', type: 'void', scale: 'cosmic',
    classification: 'COSMIC VOID · THE GREAT NOTHING', designation: 'Boötes Void',
    distanceLy: 700000000, ra: 218.0, dec: 34.0, diameterLy: 330000000,
    massKg: 0, meanTempK: 2.725,
    distanceLabel: '700 Mly · 6.62 × 10²¹ km', lightTime: '700 million years',
    notes: 'A 330-Mly-wide underdensity containing only about 60 known galaxies instead of the expected 2,000. Its emptiness is a fossil of primordial density fluctuations.',
    overview: 'The Boötes Void is one of the largest known empty regions of the universe: a roughly spherical volume 330 million light-years across, containing only a few dozen galaxies where thousands would be expected.\n\nVoids are not truly empty. They are underdense regions where gravity has pulled matter toward the surrounding filaments, leaving behind a cosmic bubble. The Boötes Void is a fossil of the quantum fluctuations present in the first moments after the Big Bang.',
    searchQuery: 'Bootes Void'
  },
  {
    id: 'local-group', name: 'Local Group', type: 'structure', scale: 'cosmic',
    classification: 'GALAXY GROUP', designation: 'Local Group · 80+ galaxies',
    distanceLy: 0, ra: 0, dec: 0, diameterLy: 10000000, massKg: 5e42,
    distanceLabel: '10 Mly across · 80+ galaxies', lightTime: '0 (we are inside it)',
    notes: 'The gravitationally bound group of 80+ galaxies dominated by the Milky Way, Andromeda and Triangulum. It is falling toward the Virgo Cluster and Laniakea.',
    searchQuery: 'Local Group galaxies'
  },
  {
    id: 'observable-universe', name: 'Observable Universe', type: 'structure', scale: 'cosmic',
    classification: 'PARTICLE HORIZON', designation: 'Observable Universe · 46.5 Gly radius',
    distanceLy: 46500000000, ra: 0, dec: 0, diameterLy: 93000000000,
    massKg: 1e53, meanTempK: 2.725,
    distanceLabel: '93 Gly across · 13.8 billion years old', lightTime: '13.8 billion years',
    notes: 'The particle horizon: the limit of causal contact since recombination. It contains an estimated two trillion galaxies. Expansion makes the observable radius 46.5 billion light-years even though the light has travelled 13.8 billion years.',
    searchQuery: 'Observable universe'
  }
];

export const OVERVIEWS = {
  'iss': 'The International Space Station is a permanently crewed laboratory orbiting 418 km above Earth. It was assembled in orbit between 1998 and 2011 from modules built by the United States, Russia, Europe, Japan and Canada.\n\nThe station is a microgravity research platform: crews study protein crystals, plant growth, fluid physics and the physiological effects of long-duration spaceflight. Solar arrays supply up to 120 kW. Its orbit crosses 90% of Earth\'s populated surface and completes 15.5 laps every day.',
  'hubble': 'The Hubble Space Telescope launched in 1990 with a mirror polished to the wrong shape. A servicing mission in 1993 installed corrective optics, and Hubble went on to become one of the most productive observatories in history.\n\nIts Deep Fields revealed thousands of galaxies in a patch of apparently empty sky, and its measurements of Cepheid variables and distant supernovae helped establish the expansion rate and acceleration of the universe. Five Space Shuttle missions serviced it in orbit.',
  'jwst': 'The James Webb Space Telescope is the largest infrared observatory ever flown. Its 6.5 m segmented mirror is made of 18 gold-coated beryllium hexagons that unfold after launch, and a tennis-court-sized sunshield keeps the optics near 40 K.\n\nWebb orbits the Sun-Earth L2 point 1.5 million km from Earth, where gravity and orbital motion keep it in the same direction as the Sun. It has imaged galaxies less than 300 million years after the Big Bang, measured exoplanet atmospheres, and revealed star formation hidden behind dust.',
  'voyager-1': 'Voyager 1 launched in 1977 on a grand tour of the outer planets, using a rare alignment of Jupiter and Saturn to slingshot itself out of the Solar System. It crossed the heliopause on 25 August 2012.\n\nThe spacecraft now travels through the interstellar medium at 16.9 km/s. Its radio signal takes more than 23 hours to reach Earth and grows weaker each year as its plutonium power source decays. On board is the Golden Record, a portrait of Earth in images, sounds and 55 languages.',
  'voyager-2': 'Voyager 2 is the only spacecraft to visit Uranus and Neptune, completing a grand tour of all four giant planets between 1979 and 1989. It crossed the heliopause on 5 November 2018.\n\nUnlike Voyager 1, it flew past Neptune\'s moon Triton and photographed its nitrogen geysers. Voyager 2 remains in contact with the Deep Space Network and continues to measure the plasma and magnetic fields of interstellar space.',
  'orion-nebula': 'The Orion Nebula is a glowing cavern in a molecular cloud 1,344 light-years away. Ultraviolet light from the young Trapezium cluster ionises the hydrogen, making the gas shine, while dust grains scatter blue starlight.\n\nHubble and JWST have found protoplanetary disks, jets from newborn stars, and brown dwarfs floating freely inside the nebula. It is the closest site where we can watch planetary systems form.',
  'carina-nebula': 'The Carina Nebula is a 300-light-year-wide star factory 8,500 light-years away. It contains some of the hottest and most massive stars in the Milky Way, including Eta Carinae, a binary that erupted in the 19th century and may be near the end of its life.\n\nJWST\'s infrared images of the "Cosmic Cliffs" reveal hundreds of newly formed stars and jets that visible light cannot penetrate. Hubble\'s Mystic Mountain images show the same region being sculpted by radiation and winds.',
  'sgr-a': 'Sagittarius A* is the supermassive black hole at the centre of the Milky Way. It has 4.15 million times the mass of the Sun, but its event horizon is only about 24 million km across.\n\nStars near the centre orbit it at speeds up to 8,000 km/s, and gas clouds flare as they fall inward. In 2022 the Event Horizon Telescope published an image of the black hole\'s shadow, using a network of radio observatories across the planet.',
  'milky-way': 'The Milky Way is a barred spiral galaxy containing 100–400 billion stars. Its disk spans 100,000 light-years; the Sun lies 26,670 light-years from the centre on the Orion Spur.\n\nThe galaxy is surrounded by a dark-matter halo and a sparse stellar halo of ancient stars and globular clusters. It is moving through the Local Group and will merge with Andromeda in about 4.5 billion years.',
  'm31': 'Andromeda is the largest galaxy in the Local Group, 152,000 light-years across and hosting about a trillion stars. It is visible to the naked eye from dark sites as a faint smudge.\n\nAndromeda is approaching the Milky Way at 110 km/s. The two galaxies will begin to merge in about 4.5 billion years, eventually forming a giant elliptical galaxy. Despite the collision, the distance between individual stars is so large that direct stellar collisions will be rare.',
  'laniakea': 'Laniakea is the supercluster of galaxies that contains the Milky Way. It is 520 million light-years across and includes the Virgo and Hydra-Centaurus superclusters.\n\nIts boundaries were mapped from the motions of galaxies rather than their positions alone. Those velocities trace a gravitational basin centered near the Great Attractor, toward which the Local Group is falling at several hundred kilometres per second.',
  'bootes-void': 'The Boötes Void is a vast underdensity in the cosmic web, roughly 330 million light-years across. Only a few dozen galaxies are known inside it, compared with thousands in an average volume of the same size.\n\nVoids form because gravity pulls matter out of low-density regions and into filaments and clusters. The Boötes Void is therefore a fossil of the primordial density field and a natural laboratory for dark energy and cosmic expansion.',
  'proxima-b': 'Proxima b is the closest known exoplanet, orbiting the nearest star 4.25 light-years away. It is at least 1.07 times Earth\'s mass and completes an orbit every 11.2 days.\n\nThe planet lies in Proxima\'s habitable zone, where liquid water could exist on a suitable surface, but the star is an active flare M-dwarf. Whether Proxima b has an atmosphere or magnetosphere is one of the biggest open questions in exoplanet science.',
  'trappist-1e': 'TRAPPIST-1e is one of seven Earth-sized planets around an ultracool red dwarf 40.7 light-years away. It orbits in the habitable zone every 6.1 days and is likely tidally locked.\n\nIts density is close to Earth\'s, suggesting a rocky composition. JWST has observed transits to test for an atmosphere, making it one of the most studied temperate exoplanets.',
  'kepler-186f': 'Kepler-186f was the first Earth-size planet confirmed in the habitable zone of another star. It orbits a red dwarf 580 light-years away every 130 days.\n\nThe planet receives about a third of the sunlight Earth does, placing it near the outer edge of the habitable zone. Its mass is not precisely known, but its radius suggests a rocky world with a possible thin atmosphere.'
};

export const CURATED_LINKS = {
  'iss': [
    { label: 'NASA · International Space Station', url: 'https://www.nasa.gov/international-space-station/' },
    { label: 'ESA · ISS research', url: 'https://www.esa.int/Science_Exploration/Human_and_Robotic_Exploration/International_Space_Station' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/International_Space_Station' }
  ],
  'hubble': [
    { label: 'NASA · Hubble', url: 'https://science.nasa.gov/mission/hubble/' },
    { label: 'ESA · Hubble', url: 'https://esahubble.org/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Hubble_Space_Telescope' }
  ],
  'jwst': [
    { label: 'NASA · Webb', url: 'https://science.nasa.gov/mission/webb/' },
    { label: 'ESA · Webb', url: 'https://esawebb.org/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/James_Webb_Space_Telescope' }
  ],
  'voyager-1': [
    { label: 'NASA · Voyager', url: 'https://science.nasa.gov/mission/voyager/' },
    { label: 'JPL · Voyager mission status', url: 'https://voyager.jpl.nasa.gov/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Voyager_1' }
  ],
  'voyager-2': [
    { label: 'NASA · Voyager', url: 'https://science.nasa.gov/mission/voyager/' },
    { label: 'JPL · Voyager mission status', url: 'https://voyager.jpl.nasa.gov/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Voyager_2' }
  ],
  'gps': [
    { label: 'US Space Force · GPS', url: 'https://www.gps.gov/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Global_Positioning_System' }
  ],
  'starlink': [
    { label: 'SpaceX · Starlink', url: 'https://www.starlink.com/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Starlink' }
  ],
  'apollo-11': [
    { label: 'NASA · Apollo 11', url: 'https://www.nasa.gov/mission/apollo-11/' },
    { label: 'Smithsonian · Apollo 11', url: 'https://airandspace.si.edu/explore/stories/apollo-11-mission' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Apollo_11' }
  ],
  'apollo-12': [
    { label: 'NASA · Apollo 12', url: 'https://www.nasa.gov/mission/apollo-12/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Apollo_12' }
  ],
  'apollo-14': [
    { label: 'NASA · Apollo 14', url: 'https://www.nasa.gov/mission/apollo-14/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Apollo_14' }
  ],
  'apollo-15': [
    { label: 'NASA · Apollo 15', url: 'https://www.nasa.gov/mission/apollo-15/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Apollo_15' }
  ],
  'apollo-16': [
    { label: 'NASA · Apollo 16', url: 'https://www.nasa.gov/mission/apollo-16/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Apollo_16' }
  ],
  'apollo-17': [
    { label: 'NASA · Apollo 17', url: 'https://www.nasa.gov/mission/apollo-17/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Apollo_17' }
  ],
  'chandrayaan-3': [
    { label: 'ISRO · Chandrayaan-3', url: 'https://www.isro.gov.in/Chandrayaan3_Details.html' },
    { label: 'NASA · Moon', url: 'https://science.nasa.gov/moon/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Chandrayaan-3' }
  ],
  'moon': [
    { label: 'NASA · Moon', url: 'https://science.nasa.gov/moon/' },
    { label: 'NASA · Apollo program', url: 'https://www.nasa.gov/the-apollo-program/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Moon' }
  ],
  'earth': [
    { label: 'NASA · Earth', url: 'https://science.nasa.gov/earth/' },
    { label: 'NASA · Earth Observatory', url: 'https://earthobservatory.nasa.gov/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Earth' }
  ],
  'mars': [
    { label: 'NASA · Mars', url: 'https://science.nasa.gov/mars/' },
    { label: 'NASA · Mars Exploration Program', url: 'https://mars.nasa.gov/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Mars' }
  ],
  'saturn': [
    { label: 'NASA · Saturn', url: 'https://science.nasa.gov/saturn/' },
    { label: 'NASA · Cassini', url: 'https://science.nasa.gov/mission/cassini/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Saturn' }
  ],
  'jupiter': [
    { label: 'NASA · Jupiter', url: 'https://science.nasa.gov/jupiter/' },
    { label: 'NASA · Juno', url: 'https://science.nasa.gov/mission/juno/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Jupiter' }
  ],
  'orion-nebula': [
    { label: 'NASA · Orion Nebula', url: 'https://science.nasa.gov/universe/nebulae/' },
    { label: 'Hubble · M42', url: 'https://esahubble.org/images/opo0601a/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Orion_Nebula' }
  ],
  'carina-nebula': [
    { label: 'NASA · Carina Nebula', url: 'https://science.nasa.gov/universe/nebulae/' },
    { label: 'JWST · Carina', url: 'https://esawebb.org/images/carina/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Carina_Nebula' }
  ],
  'proxima-centauri': [
    { label: 'NASA · Nearest stars', url: 'https://science.nasa.gov/universe/stars/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Proxima_Centauri' }
  ],
  'proxima-b': [
    { label: 'NASA · Exoplanets', url: 'https://science.nasa.gov/exoplanets/' },
    { label: 'NASA Exoplanet Archive', url: 'https://exoplanetarchive.ipac.caltech.edu/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Proxima_Centauri_b' }
  ],
  'trappist-1e': [
    { label: 'NASA · TRAPPIST-1', url: 'https://science.nasa.gov/universe/exoplanets/trappist-1/' },
    { label: 'NASA Exoplanet Archive', url: 'https://exoplanetarchive.ipac.caltech.edu/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/TRAPPIST-1e' }
  ],
  'kepler-186f': [
    { label: 'NASA · Kepler-186f', url: 'https://science.nasa.gov/universe/exoplanets/' },
    { label: 'NASA Exoplanet Archive', url: 'https://exoplanetarchive.ipac.caltech.edu/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Kepler-186f' }
  ],
  'sgr-a': [
    { label: 'NASA · Black holes', url: 'https://science.nasa.gov/universe/black-holes/' },
    { label: 'Event Horizon Telescope', url: 'https://eventhorizontelescope.org/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Sagittarius_A*' }
  ],
  'milky-way': [
    { label: 'NASA · Milky Way', url: 'https://science.nasa.gov/universe/galaxies/milky-way/' },
    { label: 'ESA · Gaia', url: 'https://www.cosmos.esa.int/web/gaia' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Milky_Way' }
  ],
  'm31': [
    { label: 'NASA · Andromeda', url: 'https://science.nasa.gov/universe/galaxies/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Andromeda_Galaxy' }
  ],
  'laniakea': [
    { label: 'NASA · Large-scale structure', url: 'https://science.nasa.gov/universe/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Laniakea_Supercluster' }
  ],
  'bootes-void': [
    { label: 'NASA · Cosmic web', url: 'https://science.nasa.gov/universe/' },
    { label: 'Wikipedia', url: 'https://en.wikipedia.org/wiki/Bootes_void' }
  ]
};
