/**
 * ASTRALIS — mission archive and orbital fleet.
 *
 * Every entry is written as a primary-source mini dossier: purpose, builder,
 * launch, orbit, and the numbers a mission scientist would actually quote.
 * This module is intentionally dependency-free so the same data can be used
 * by the client, the serverless prompt builder, or a future test harness.
 */

export const SATELLITES = [
  {
    id: 'iss', name: 'International Space Station', type: 'satellite', scale: 'orbital',
    classification: 'ARTIFICIAL SATELLITE · CREWED',
    designation: 'ISS · NORAD 25544', searchQuery: 'International Space Station',
    operator: 'NASA · Roscosmos · ESA · JAXA · CSA',
    launch: '20 November 1998', orbit: 'Low Earth orbit · 51.64° inclination',
    altitudeKm: 418, periodMin: 92.68, velocityKms: 7.66, massKg: 419725,
    powerKw: 120, dimensions: '109 m × 73 m', crew: 7,
    distanceLabel: '418 km above Earth · 1.4 light-milliseconds',
    diameterKm: 109000, gravityMs2: 0,
    telemetry: [
      { label: 'Operator', value: 'NASA · Roscosmos · ESA · JAXA · CSA' },
      { label: 'First element launched', value: '20 November 1998 (Zarya)' },
      { label: 'Orbit', value: 'Low Earth orbit · 418 km · 51.64°' },
      { label: 'Orbital period', value: '92.68 minutes' },
      { label: 'Speed', value: '7.66 km/s · 27,580 km/h' },
      { label: 'Mass', value: '419,725 kg' },
      { label: 'Pressurised volume', value: '388 m³' },
      { label: 'Solar power', value: '120 kW' },
      { label: 'Continuous human presence', value: 'Since 2 November 2000' },
      { label: 'Light travel from Earth', value: '1.4 milliseconds' }
    ],
    notes: 'The largest modular structure humans have assembled in orbit, continuously inhabited since November 2000. It circles Earth 15.5 times a day and serves as a microgravity laboratory for biology, materials and long-duration human health.',
    searchQuery: 'International Space Station ISS'
  },
  {
    id: 'hubble', name: 'Hubble Space Telescope', type: 'satellite', scale: 'orbital',
    classification: 'ARTIFICIAL SATELLITE · OBSERVATORY',
    designation: 'HST · NORAD 20580', searchQuery: 'Hubble Space Telescope',
    operator: 'NASA / ESA', launch: '24 April 1990', orbit: 'Low Earth orbit · 28.5° inclination',
    altitudeKm: 535, periodMin: 95.4, velocityKms: 7.59, massKg: 11110,
    mirrorM: 2.4, distanceLabel: '535 km above Earth · 1.8 light-milliseconds',
    diameterKm: 13.2, gravityMs2: 0,
    telemetry: [
      { label: 'Operator', value: 'NASA / ESA' },
      { label: 'Launched', value: '24 April 1990 · Discovery STS-31' },
      { label: 'Orbit', value: 'Low Earth orbit · 535 km · 28.5°' },
      { label: 'Primary mirror', value: '2.4 m Ritchey-Chrétien' },
      { label: 'Mass', value: '11,110 kg' },
      { label: 'Wavelengths', value: 'Ultraviolet · visible · near-infrared' },
      { label: 'Orbital period', value: '95.4 minutes' },
      { label: 'Light travel from Earth', value: '1.8 milliseconds' }
    ],
    notes: 'Hubble resolved the first galaxies in the Deep Field and measured the expansion of the universe. Five servicing missions replaced instruments in orbit; its archive holds more than 1.6 million observations.',
    searchQuery: 'Hubble Space Telescope'
  },
  {
    id: 'jwst', name: 'James Webb Space Telescope', type: 'satellite', scale: 'orbital',
    classification: 'ARTIFICIAL SATELLITE · INFRARED OBSERVATORY',
    designation: 'JWST · Sun-Earth L2', searchQuery: 'James Webb Space Telescope',
    operator: 'NASA / ESA / CSA', launch: '25 December 2021', orbit: 'Sun-Earth L2 halo orbit',
    distanceKm: 1500000, mirrorM: 6.5, massKg: 6500,
    distanceLabel: '1.5 million km from Earth · 5.0 light-seconds',
    diameterKm: 6500, gravityMs2: 0,
    telemetry: [
      { label: 'Operator', value: 'NASA / ESA / CSA' },
      { label: 'Launched', value: '25 December 2021 · Ariane 5' },
      { label: 'Location', value: 'Sun-Earth L2 halo orbit · 1.5 million km' },
      { label: 'Primary mirror', value: '6.5 m · 18 beryllium segments' },
      { label: 'Sunshield', value: '21.2 m × 14.2 m · 5 layers' },
      { label: 'Mass', value: '6,500 kg' },
      { label: 'Operating temperature', value: '≈ 40 K (-233 °C)' },
      { label: 'Infrared range', value: '0.6 – 28.8 μm' },
      { label: 'Light travel from Earth', value: '5.0 seconds' }
    ],
    notes: 'The largest infrared telescope ever flown. Its gold-coated segmented mirror and five-layer sunshield peer through dust at the first galaxies and characterise exoplanet atmospheres.',
    searchQuery: 'James Webb Space Telescope'
  },
  {
    id: 'gps', name: 'GPS Constellation', type: 'satellite', scale: 'orbital',
    classification: 'ARTIFICIAL SATELLITE · NAVIGATION',
    designation: 'Global Positioning System · 31 operational satellites',
    operator: 'US Space Force', launch: 'First satellite 22 February 1978',
    orbit: 'Medium Earth orbit · 20,200 km · 6 planes', altitudeKm: 20200,
    periodMin: 718, velocityKms: 3.87, massKg: 1900,
    distanceLabel: '20,200 km above Earth · 67 light-milliseconds',
    diameterKm: 20200, gravityMs2: 0,
    telemetry: [
      { label: 'Operator', value: 'US Space Force' },
      { label: 'Constellation', value: '31 operational satellites · 6 orbital planes' },
      { label: 'Altitude', value: '20,200 km' },
      { label: 'Orbital period', value: '11 h 58 min (half a sidereal day)' },
      { label: 'Speed', value: '3.87 km/s' },
      { label: 'Signal', value: 'L-band radio · 3.4 – 4.2 GHz' },
      { label: 'Timing accuracy', value: 'nanoseconds · atomic clocks' },
      { label: 'Light travel from Earth', value: '67 milliseconds' }
    ],
    notes: 'A constellation of atomic-clock navigation beacons in half-geosynchronous orbits. Each satellite broadcasts its position and time; a receiver solves four unknowns to fix your location to metre precision.',
    searchQuery: 'GPS satellite constellation'
  },
  {
    id: 'starlink', name: 'Starlink Shell', type: 'satellite', scale: 'orbital',
    classification: 'ARTIFICIAL SATELLITE · BROADBAND',
    designation: 'Starlink · SpaceX LEO constellation',
    operator: 'SpaceX', launch: 'First operational batch 2019', orbit: 'Low Earth orbit · 540–570 km',
    altitudeKm: 550, periodMin: 95, velocityKms: 7.6, massKg: 2600000,
    distanceLabel: '550 km above Earth · 1.8 light-milliseconds',
    diameterKm: 550, gravityMs2: 0,
    telemetry: [
      { label: 'Operator', value: 'SpaceX' },
      { label: 'Constellation', value: '7,000+ active satellites (2026)' },
      { label: 'Altitude', value: '540–570 km' },
      { label: 'Orbital period', value: '≈ 95 minutes' },
      { label: 'User terminal', value: 'Phased-array flat dish' },
      { label: 'Latency', value: '25–60 ms' },
      { label: 'Deorbit design', value: 'Atmospheric re-entry within ~5 years' },
      { label: 'Light travel from Earth', value: '1.8 milliseconds' }
    ],
    notes: 'The largest satellite constellation ever deployed, designed to deliver low-latency internet from low Earth orbit. The shell is visible here as a faint rotating ring of points, never a wall of labels.',
    searchQuery: 'Starlink satellite constellation'
  },
  {
    id: 'voyager-1', name: 'Voyager 1', type: 'satellite', scale: 'orbital',
    classification: 'ARTIFICIAL SATELLITE · INTERSTELLAR PROBE',
    designation: 'Voyager 1 · NASA JPL', searchQuery: 'Voyager 1 spacecraft',
    operator: 'NASA / JPL', launch: '5 September 1977', orbit: 'Escape trajectory · interstellar space',
    distanceKm: 25100000000, velocityKms: 16.9, massKg: 825,
    distanceLabel: '≈ 25.1 billion km · 168 AU · 23.3 light-hours',
    diameterKm: 3.7, gravityMs2: 0,
    telemetry: [
      { label: 'Operator', value: 'NASA / JPL' },
      { label: 'Launched', value: '5 September 1977 · Titan IIIE' },
      { label: 'Distance from Sun', value: '≈ 25.1 billion km · 168 AU' },
      { label: 'Distance from Earth', value: '≈ 23.3 light-hours' },
      { label: 'Speed', value: '16.9 km/s relative to the Sun' },
      { label: 'Crossed heliopause', value: '25 August 2012' },
      { label: 'Power', value: 'RTGs · ~3 W lost per year' },
      { label: 'Golden Record', value: '115 images, 55 languages, 90 minutes of music' }
    ],
    notes: 'The farthest human-made object. Voyager 1 crossed the heliopause in 2012 and is now in the interstellar medium, still transmitting with a radio signal that takes more than 23 hours to reach Earth.',
    searchQuery: 'Voyager 1'
  },
  {
    id: 'voyager-2', name: 'Voyager 2', type: 'satellite', scale: 'orbital',
    classification: 'ARTIFICIAL SATELLITE · INTERSTELLAR PROBE',
    designation: 'Voyager 2 · NASA JPL', searchQuery: 'Voyager 2 spacecraft',
    operator: 'NASA / JPL', launch: '20 August 1977', orbit: 'Escape trajectory · interstellar space',
    distanceKm: 21300000000, velocityKms: 15.4, massKg: 825,
    distanceLabel: '≈ 21.3 billion km · 142 AU · 19.7 light-hours',
    diameterKm: 3.7, gravityMs2: 0,
    telemetry: [
      { label: 'Operator', value: 'NASA / JPL' },
      { label: 'Launched', value: '20 August 1977 · Titan IIIE' },
      { label: 'Distance from Sun', value: '≈ 21.3 billion km · 142 AU' },
      { label: 'Distance from Earth', value: '≈ 19.7 light-hours' },
      { label: 'Speed', value: '15.4 km/s relative to the Sun' },
      { label: 'Crossed heliopause', value: '5 November 2018' },
      { label: 'Grand Tour', value: 'Only probe to visit Uranus and Neptune' },
      { label: 'Golden Record', value: 'Twin of the Voyager 1 record' }
    ],
    notes: 'The only spacecraft to visit all four giant planets. Voyager 2 crossed the heliopause in 2018 and continues to return plasma and magnetic-field data from the interstellar medium.',
    searchQuery: 'Voyager 2'
  }
];

/* ------------------------------------------------------------------ *
 *  Lunar landing sites — six Apollo + Chandrayaan-3
 * ------------------------------------------------------------------ */
export const LUNAR_SITES = [
  {
    id: 'apollo-11', name: 'Tranquility Base', type: 'apollo-site', scale: 'orbital',
    classification: 'APOLLO LANDING SITE · 1969', mission: 'Apollo 11', missionNo: 11,
    lat: 0.67408, lon: 23.47297, date: '20 July 1969', landingUtc: '1969-07-20T20:17:40Z',
    commander: 'Neil Armstrong', crew: ['Neil Armstrong', 'Buzz Aldrin', 'Michael Collins'],
    lunarModule: 'Eagle', commandModule: 'Columbia',
    evaHours: 2.53, stayHours: 21.6, samplesKg: 21.55,
    highlights: 'First crewed lunar landing · first human steps on another world · 21.55 kg of samples',
    distanceLabel: 'Sea of Tranquility · 0.67°N 23.47°E',
    notes: 'Armstrong and Aldrin touched down in the Sea of Tranquility with 25 seconds of fuel margin. They deployed the Early Apollo Scientific Experiments Package, a laser retroreflector still used today, and collected the first samples from another world.',
    overview: 'Tranquility Base is the site where humans first walked on another world. On 20 July 1969, Eagle landed in the Sea of Tranquility with less than 30 seconds of descent fuel remaining. Neil Armstrong stepped onto the surface six and a half hours later.\n\nThe crew spent 21 hours 36 minutes on the Moon, including 2 hours 31 minutes outside the lander. They deployed a seismometer, a solar-wind collector and a laser retroreflector that lunar observatories still bounce pulses off today. A plaque left behind reads: "We came in peace for all mankind."',
    searchQuery: 'Apollo 11 Moon landing Tranquility Base'
  },
  {
    id: 'apollo-12', name: 'Ocean of Storms', type: 'apollo-site', scale: 'orbital',
    classification: 'APOLLO LANDING SITE · 1969', mission: 'Apollo 12', missionNo: 12,
    lat: -3.01239, lon: -23.42157, date: '19 November 1969', landingUtc: '1969-11-19T06:54:35Z',
    commander: 'Charles Conrad', crew: ['Charles Conrad', 'Alan Bean', 'Richard Gordon'],
    lunarModule: 'Intrepid', commandModule: 'Yankee Clipper',
    evaHours: 7.75, stayHours: 31.5, samplesKg: 34.35,
    highlights: 'Pinpoint landing beside Surveyor 3 · retrieved hardware exposed to lunar conditions for 31 months',
    distanceLabel: 'Oceanus Procellarum · 3.01°S 23.42°W',
    notes: 'Conrad and Bean landed within 180 metres of the robotic Surveyor 3 probe, proving precision navigation. They returned parts of Surveyor to Earth, where engineers found microbes had survived the lunar environment inside the camera housing.',
    overview: 'Apollo 12 demonstrated that NASA could land precisely where it intended. Intrepid touched down within walking distance of Surveyor 3, which had been sitting on the Moon since 1967.\n\nConrad and Bean spent 31 hours on the surface and conducted two moonwalks totalling 7 hours 45 minutes. They brought back 34.35 kg of rock and the Surveyor camera, a key data point for understanding how lunar dust and radiation affect hardware.',
    searchQuery: 'Apollo 12 landing Surveyor 3'
  },
  {
    id: 'apollo-14', name: 'Fra Mauro', type: 'apollo-site', scale: 'orbital',
    classification: 'APOLLO LANDING SITE · 1971', mission: 'Apollo 14', missionNo: 14,
    lat: -3.6453, lon: -17.47136, date: '5 February 1971', landingUtc: '1971-02-05T09:18:11Z',
    commander: 'Alan Shepard', crew: ['Alan Shepard', 'Edgar Mitchell', 'Stuart Roosa'],
    lunarModule: 'Antares', commandModule: 'Kitty Hawk',
    evaHours: 9.37, stayHours: 33.5, samplesKg: 42.28,
    highlights: 'First landing in the lunar highlands · Cone Crater hike · famous lunar golf swing',
    distanceLabel: 'Fra Mauro formation · 3.65°S 17.47°W',
    notes: 'Shepard and Mitchell explored the Fra Mauro formation, ejecta from the Imbrium impact. Their 9-hour 22-minute EVA included the famous golf swing and brought back the "Big Bertha" rock, a 9 kg breccia.',
    overview: 'Apollo 14 landed in the Fra Mauro highlands, a blanket of debris thrown out by the colossal Imbrium impact 3.9 billion years ago. It was the first mission to use a Modular Equipment Transporter, a hand-pulled cart nicknamed the lunar rickshaw.\n\nAlan Shepard, the first American in space, commanded the mission at age 47. He and Edgar Mitchell spent 33 hours on the Moon, collected 42.28 kg of samples, and climbed toward Cone Crater before losing their bearings. Their rock samples helped establish the timeline of the early Solar System.',
    searchQuery: 'Apollo 14 Fra Mauro lunar surface'
  },
  {
    id: 'apollo-15', name: 'Hadley–Apennine', type: 'apollo-site', scale: 'orbital',
    classification: 'APOLLO LANDING SITE · 1971', mission: 'Apollo 15', missionNo: 15,
    lat: 26.13222, lon: 3.63386, date: '30 July 1971', landingUtc: '1971-07-30T22:16:29Z',
    commander: 'David Scott', crew: ['David Scott', 'James Irwin', 'Alfred Worden'],
    lunarModule: 'Falcon', commandModule: 'Endeavour',
    evaHours: 18.58, stayHours: 66.9, samplesKg: 77.31,
    highlights: 'First Lunar Roving Vehicle · Genesis Rock · Hadley Rille exploration',
    distanceLabel: 'Hadley–Apennine mountains · 26.13°N 3.63°E',
    notes: 'The first J-class mission with a three-day stay and the Lunar Roving Vehicle. Scott and Irwin drove 27.9 km along Hadley Rille and returned the 4.1-billion-year-old anorthosite Genesis Rock.',
    overview: 'Apollo 15 was the first mission built for science rather than engineering. Falcon landed beside Hadley Rille at the foot of the Apennine mountains, giving Scott and Irwin access to the lunar highlands and the edge of a 400 m deep ancient lava channel.\n\nThe Lunar Roving Vehicle let them travel 27.9 km in three EVAs. They returned 77.31 kg of samples, including the Genesis Rock, an anorthosite that crystallised from the Moon\'s primordial magma ocean. Worden, orbiting above in Endeavour, deployed a subsatellite that mapped the Moon\'s gravity and solar wind.',
    searchQuery: 'Apollo 15 Hadley Apennine Lunar Roving Vehicle'
  },
  {
    id: 'apollo-16', name: 'Descartes Highlands', type: 'apollo-site', scale: 'orbital',
    classification: 'APOLLO LANDING SITE · 1972', mission: 'Apollo 16', missionNo: 16,
    lat: -8.97301, lon: 15.50019, date: '21 April 1972', landingUtc: '1972-04-21T02:23:35Z',
    commander: 'John Young', crew: ['John Young', 'Charles Duke', 'Ken Mattingly'],
    lunarModule: 'Orion', commandModule: 'Casper',
    evaHours: 20.23, stayHours: 71.0, samplesKg: 95.71,
    highlights: 'First highlands landing · longest lunar surface stay of the program · 95.71 kg returned',
    distanceLabel: 'Descartes Highlands · 8.97°S 15.50°E',
    notes: 'Young and Duke explored the Descartes region expecting volcanic rocks and found impact breccias instead, rewriting the geological history of the highlands. They drove 26.7 km and set a lunar speed record of 18 km/h.',
    overview: 'Apollo 16 landed in the Descartes Highlands, chosen because orbital images suggested volcanic terrain. The rocks told a different story: the highlands are impact breccias, built by repeated collisions rather than volcanism.\n\nJohn Young and Charlie Duke spent 71 hours on the lunar surface and 20 hours 14 minutes outside, driving 26.7 km in the Lunar Roving Vehicle. They returned 95.71 kg of samples and set up a far-ultraviolet camera that observed Earth\'s atmosphere and the Large Magellanic Cloud from the Moon.',
    searchQuery: 'Apollo 16 Descartes Highlands'
  },
  {
    id: 'apollo-17', name: 'Taurus–Littrow', type: 'apollo-site', scale: 'orbital',
    classification: 'APOLLO LANDING SITE · 1972', mission: 'Apollo 17', missionNo: 17,
    lat: 20.1908, lon: 30.77168, date: '11 December 1972', landingUtc: '1972-12-11T19:54:57Z',
    commander: 'Eugene Cernan', crew: ['Eugene Cernan', 'Harrison Schmitt', 'Ronald Evans'],
    lunarModule: 'Challenger', commandModule: 'America',
    evaHours: 22.07, stayHours: 75.0, samplesKg: 110.52,
    highlights: 'Last crewed lunar landing · first geologist on the Moon · orange soil discovered · 110.52 kg of samples',
    distanceLabel: 'Taurus–Littrow valley · 20.19°N 30.77°E',
    notes: 'The final Apollo landing, and the most scientifically productive. Cernan and Schmitt, a geologist, explored the Taurus–Littrow valley and discovered orange pyroclastic glass from an ancient volcanic eruption.',
    overview: 'Apollo 17 is the last time humans walked on the Moon. Challenger landed in the Taurus–Littrow valley, a deep canyon cut between the Taurus mountains, where Schmitt — the only trained geologist to visit the Moon — could read the landscape directly.\n\nAcross three EVAs totalling 22 hours 4 minutes, the crew drove 30.5 km, deployed eight experiments, and returned 110.52 kg of rock and soil. The orange soil they found at Shorty Crater turned out to be titanium-rich volcanic glass erupted 3.6 billion years ago. Cernan\'s last bootprint remains the most recent human trace on another world.',
    searchQuery: 'Apollo 17 Taurus Littrow orange soil'
  },
  {
    id: 'chandrayaan-3', name: 'Shiv Shakti Point', type: 'chandrayaan-site', scale: 'orbital',
    classification: 'LUNAR LANDING SITE · 2023', mission: 'Chandrayaan-3', missionNo: 3,
    lat: -69.373, lon: 32.319, date: '23 August 2023', landingUtc: '2023-08-23T12:33:00Z',
    commander: 'ISRO Vikram lander', crew: [],
    lunarModule: 'Vikram', commandModule: 'Chandrayaan-3 propulsion module',
    evaHours: 0, stayHours: 336, samplesKg: 0,
    highlights: 'First soft landing near the lunar south pole · first Indian lunar surface mission · sulfur and temperature measurements',
    distanceLabel: 'Lunar south pole region · 69.37°S 32.32°E',
    notes: 'India\'s Vikram lander touched down near the lunar south pole, making India the fourth nation to soft-land on the Moon and the first to reach this high-latitude region. The Pragyan rover measured sulfur, aluminium, iron and temperature in the polar regolith.',
    overview: 'On 23 August 2023, India\'s Chandrayaan-3 mission landed the Vikram spacecraft near the Moon\'s south pole, the first controlled landing in this rugged, permanently shadowed region. The site was named Shiv Shakti Point.\n\nThe Pragyan rover drove across the regolith for one lunar daylight period, measuring elemental composition and soil temperature. The south polar region matters because its shadowed craters hold water ice — a resource for future long-duration missions and a record of the early Solar System.',
    searchQuery: 'Chandrayaan-3 Vikram Pragyan Moon south pole'
  }
];

/* ------------------------------------------------------------------ *
 *  The twelve Moonwalkers
 * ------------------------------------------------------------------ */
export const MOONWALKERS = [
  {
    id: 'neil-armstrong', name: 'Neil Armstrong', mission: 'Apollo 11', siteId: 'apollo-11',
    eva: '21 July 1969', evaHours: 2.53, order: 1,
    note: 'First human on the Moon. Commanded Eagle after a manual descent and a low-fuel landing. Navy test pilot, Gemini 8 veteran.',
    quote: 'That\'s one small step for man, one giant leap for mankind.'
  },
  {
    id: 'buzz-aldrin', name: 'Buzz Aldrin', mission: 'Apollo 11', siteId: 'apollo-11',
    eva: '21 July 1969', evaHours: 2.53, order: 2,
    note: 'Second human on the Moon. PhD in astronautics; made the first orbital rendezvous on Gemini 12. Deployed the EASEP experiments.',
    quote: 'Magnificent desolation.'
  },
  {
    id: 'pete-conrad', name: 'Charles "Pete" Conrad', mission: 'Apollo 12', siteId: 'apollo-12',
    eva: '19 November 1969', evaHours: 7.75, order: 3,
    note: 'Third human on the Moon. Landed beside Surveyor 3 and retrieved its camera. Gemini 5 and Gemini 11 veteran; later commanded Skylab 2.',
    quote: 'Whoopee! Man, that may have been a small one for Neil, but that\'s a long one for me.'
  },
  {
    id: 'alan-bean', name: 'Alan Bean', mission: 'Apollo 12', siteId: 'apollo-12',
    eva: '19–20 November 1969', evaHours: 7.75, order: 4,
    note: 'Fourth human on the Moon. Later commanded Skylab 3 and became a painter whose lunar canvases recorded the astronauts\' experience.',
    quote: 'We came all this way to explore the Moon, and the most important thing is that we discovered the Earth.'
  },
  {
    id: 'alan-shepard', name: 'Alan Shepard', mission: 'Apollo 14', siteId: 'apollo-14',
    eva: '5–6 February 1971', evaHours: 9.37, order: 5,
    note: 'First American in space (1961) and, at 47, the oldest Moonwalker. Commanded Apollo 14 and hit two golf balls at Fra Mauro.',
    quote: 'That\'s got to be the greatest thing that has ever happened to me!'
  },
  {
    id: 'edgar-mitchell', name: 'Edgar Mitchell', mission: 'Apollo 14', siteId: 'apollo-14',
    eva: '5–6 February 1971', evaHours: 9.37, order: 6,
    note: 'Sixth human on the Moon. Performed ESP experiments from lunar orbit and co-founded the Institute of Noetic Sciences.',
    quote: 'The Moon is a test bed for our future.'
  },
  {
    id: 'david-scott', name: 'David Scott', mission: 'Apollo 15', siteId: 'apollo-15',
    eva: '30 July – 2 August 1971', evaHours: 18.58, order: 7,
    note: 'Seventh human on the Moon. Commander of Apollo 15; tested Galileo\'s gravity principle by dropping a hammer and feather together.',
    quote: 'How about that! That proves Mr. Galileo was correct.'
  },
  {
    id: 'james-irwin', name: 'James Irwin', mission: 'Apollo 15', siteId: 'apollo-15',
    eva: '30 July – 2 August 1971', evaHours: 18.58, order: 8,
    note: 'Eighth human on the Moon. Explored Hadley Rille and the Apennines; later founded the High Flight Foundation.',
    quote: 'The Earth reminds me of a spaceship, a very fragile one.'
  },
  {
    id: 'john-young', name: 'John Young', mission: 'Apollo 16', siteId: 'apollo-16',
    eva: '21–23 April 1972', evaHours: 20.23, order: 9,
    note: 'Ninth human on the Moon. Flew six missions including Gemini 3, Apollo 10, Apollo 16 and the first Space Shuttle flight.',
    quote: 'Anyone who sits in a spacecraft should have a healthy respect for it.'
  },
  {
    id: 'charles-duke', name: 'Charles Duke', mission: 'Apollo 16', siteId: 'apollo-16',
    eva: '21–23 April 1972', evaHours: 20.23, order: 10,
    note: 'Tenth human on the Moon. At 36, the youngest person to walk on the lunar surface. Later a Christian minister and author.',
    quote: 'The Moon is a very harsh place, but it\'s also very beautiful.'
  },
  {
    id: 'eugene-cernan', name: 'Eugene Cernan', mission: 'Apollo 17', siteId: 'apollo-17',
    eva: '11–14 December 1972', evaHours: 22.07, order: 11,
    note: 'Eleventh human and final person to walk on the Moon. Commander of Apollo 17 and veteran of Gemini 9A, Apollo 10.',
    quote: 'We leave as we came, and, God willing, we shall return, with peace and hope for all mankind.'
  },
  {
    id: 'harrison-schmitt', name: 'Harrison Schmitt', mission: 'Apollo 17', siteId: 'apollo-17',
    eva: '11–14 December 1972', evaHours: 22.07, order: 12,
    note: 'Twelfth human on the Moon and the only geologist to visit it. Discovered the orange pyroclastic soil at Shorty Crater; later a US Senator.',
    quote: 'The Moon is a museum of the early Solar System.'
  }
];

/* Re-export a FAQ the documentation drawer uses for quick curiosity prompts. */
export const CURIOSITY_QUESTIONS = {
  earth: ['What time is it in New York right now, and is it day or night?', 'Where is the ISS right now?', 'How fast is Earth moving through space?'],
  moon: ['How many humans have walked on the Moon?', 'Where did Apollo 11 land?', 'How long does light take to reach the Moon?'],
  jwst: ['What did JWST discover recently?', 'Why does JWST orbit L2?', 'How cold is JWST?'],
  saturn: ['What are Saturn\'s rings made of?', 'Could you stand on Saturn?', 'How many moons does Saturn have?'],
  mars: ['Is there water on Mars today?', 'How long would it take to reach Mars?', 'What is Olympus Mons?'],
  'sgr-a': ['What happens at the edge of a black hole?', 'How did astronomers image Sgr A*?', 'How heavy is the Milky Way\'s black hole?'],
  laniakea: ['What is a supercluster?', 'How big is the observable universe?', 'What is the Boötes Void?']
};
