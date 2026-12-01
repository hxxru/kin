// Field data. Each species has notes that unlock when it is scanned under the
// right conditions (`when` is a tag the organism must be showing, or a sky
// state). Insights are hypotheses confirmed by combining notes.

export const SPECIES = [
  {
    id: 'spire', name: 'Spire', latin: 'Columna triplex', kind: 'sessile autotroph', color: '#b48cff',
    notes: [
      { id: 'spire.1', title: 'Structure', text: 'A sixty-metre column of silica-banded tissue carrying canopy shelves in whorls of three. Only possible here: at 0.62 g and 1.9 bar a shelf weighs little and the air half-carries it. The upper surfaces are close to black. The pigment absorbs nearly everything this orange star puts out, and wastes none of it on being green.' },
      { id: 'spire.2', when: 'night', hint: 'Scan after dark.', title: 'Root halo', text: 'After dark, faint light runs along the ground between trunks. The roots are sheathed in a second organism: a luminous filament mat. Sap sugars drop sharply along the lit paths. The tree is paying something for this.' },
      { id: 'spire.3', when: 'eclipse', hint: 'Scan during the eclipse.', title: 'Eclipse release', text: 'In the dark of the eclipse the amber pods under each shelf tear free and rise. They are not fruit. Each one has a gas bladder, a ring of nerve tissue and nine tendrils, and it is steering.' },
    ],
  },
  {
    id: 'drifter', name: 'Drifter', latin: 'Aerostat vagans', kind: 'aerial filter-feeder', color: '#ffb070',
    notes: [
      { id: 'drifter.1', title: 'Lift', text: 'A hydrogen bladder two to three metres across. In air this dense, lift is cheap. The hydrogen is a by-product of its own skin: the dark dorsal cap photosynthesises, and uses the same black pigment as the Spire shelves. Three ribs, three tendril clusters.' },
      { id: 'drifter.2', when: 'feeding', hint: 'Find one low over a Lantern grove at night.', title: 'Sieve', text: 'It has come down to trail its tendrils through a spore plume. Gut content is over 90% Mote. It is grazing the air, and it grows fast on it.' },
      { id: 'drifter.3', when: 'settling', hint: 'Watch for one sinking into a light gap.', title: 'Settling', text: 'A heavy, full-grown Drifter is venting gas and sinking into open ground. The tendrils are screwing into the soil. I do not think it intends to get up again.' },
    ],
  },
  {
    id: 'rootling', name: 'Rootling', latin: 'Columna triplex (juv.)', kind: 'sessile autotroph', color: '#c9a0ff',
    notes: [
      { id: 'rootling.1', title: 'Crown', text: 'A young stalk in a light gap with one whorl of three small shelves. At its tip is a wrinkled amber membrane with a dark cap: a collapsed gas bladder. Tissue sequence matches the Spire. It also matches the Drifter.' },
      { id: 'rootling.2', when: 'night', hint: 'Scan after dark.', title: 'First contract', text: 'Luminous filaments already thread the roots of a stalk that cannot be more than a few seasons old. The Weft finds a Rootling almost as soon as it lands.' },
    ],
  },
  {
    id: 'lantern', name: 'Lantern', latin: 'Lucerna texta', kind: 'Weft fruiting body', color: '#6affd9',
    notes: [
      { id: 'lantern.1', title: 'Fruiting body', text: 'Three pale lobes on three stalks. No pigment at all: this does not eat light. It is the visible part of the Weft, a filament network under the whole forest floor that lives on sugar drawn from Spire roots.' },
      { id: 'lantern.2', when: 'flare', hint: 'Scan one while it is flaring. They flare when touched.', title: 'Flare', text: 'Touch one and it flares, and the flash runs to its neighbours through the Weft at four or five metres a second. A signal that bright is expensive. It is not for me, so who is meant to see it?' },
      { id: 'lantern.3', when: 'night', hint: 'Scan after dark.', title: 'Spore breath', text: 'At night the lobes split along three seams and breathe out spores in a slow plume. Each spore carries a little of the same cold light.' },
    ],
  },
  {
    id: 'mote', name: 'Motes', latin: 'Lucerna texta (spore)', kind: 'aerial plankton', color: '#8dffe6',
    notes: [
      { id: 'mote.1', title: 'Aerial plankton', text: 'Airborne Weft spores, glowing by slow oxidation. Dense air and weak gravity keep them aloft for hours. By midnight the lower forest is a soup of them. Something this rich must have a grazer.' },
    ],
  },
  {
    id: 'trivet', name: 'Trivet', latin: 'Tripes pascens', kind: 'grazer', color: '#9fb4ff',
    notes: [
      { id: 'trivet.1', title: 'No front', text: 'Three legs, three eye pits, and no head, front or back. When it changes direction it does not turn, it simply leaves the other way. Radial body plan, like everything else I have seen here.' },
      { id: 'trivet.2', when: 'feeding', hint: 'Scan one while it feeds at a Lantern.', title: 'Grazing', text: 'It lowers a rasping proboscis into a Lantern lobe. The Lantern flares at the first bite, and the Trivet keeps eating with its eye pits turning outward. It knows what the light means.' },
      { id: 'trivet.3', when: 'basking', hint: 'Scan one standing still in sunlight with its back lobes open.', title: 'Basking', text: 'Motionless in full sun with three dorsal lobes spread flat. The lobes are packed with cells carrying the Spire pigment. This animal is topping itself up on light.' },
    ],
  },
  {
    id: 'lurcher', name: 'Lurcher', latin: 'Tripes insidians', kind: 'predator', color: '#ff7a6a',
    notes: [
      { id: 'lurcher.1', title: 'Tuned eyes', text: 'Three metres of leg around a body that hangs like a plumb weight. Its eye pits respond to one narrow band near 505 nm, the Lantern emission line, and to almost nothing else. By day it barely moves.' },
      { id: 'lurcher.2', when: 'hunting', hint: 'Scan one while it runs down prey.', title: 'Answering the alarm', text: 'It ran straight at a flaring Lantern from a hundred metres off and took the Trivet that was feeding there. It was never tracking the Trivet. It was tracking the light.' },
      { id: 'lurcher.3', when: 'inspecting', hint: 'Set off Lanterns yourself and see what comes.', title: 'Wrong-handed', text: 'It followed my Lantern flares, circled me for a quarter of a minute, tasted the air, and lost interest. My proteins are built from amino acids of the opposite handedness to everything here. I am not food. I am not even poison.' },
    ],
  },
  {
    id: 'colossus', name: 'Colossus', latin: 'Tripes gigas', kind: 'canopy browser', color: '#d8c9b0',
    notes: [
      { id: 'colossus.1', title: 'Scale', text: 'A fifty-metre tripod. Hollow strutted limbs, low gravity, and dense air to carry away the heat make it just possible. One stride takes three seconds. It crops Spire shelves and unreleased pods from above with three hanging trunks.' },
      { id: 'colossus.2', when: 'night', hint: 'Scan after dark.', title: 'The garden', text: 'There is light on its back. The dorsal hollow holds soil, and in the soil Lanterns and Rootlings. It carries a piece of the forest, Weft included, everywhere it walks.' },
      { id: 'colossus.3', when: 'near', hint: 'Get close. Within a stride or two.', title: 'Footprints', text: 'Each footfall leaves a pit of crushed, aerated soil under a hole it has just browsed in the canopy. Its whole trail is a corridor of light. Old footprints are where the Rootlings are thickest.' },
    ],
  },
  {
    id: 'sunbowl', name: 'Sunbowl', latin: 'Speculum sequax', kind: 'sessile autotroph', color: '#ffd27a',
    notes: [
      { id: 'sunbowl.1', when: 'open', hint: 'Scan one while it is open in sunlight.', title: 'Mirror', text: 'A parabolic bract with a mirror-smooth inner face that tracks the star across the sky. The focus runs 14 °C above ambient. Nothing that elaborate is built to warm an empty spot.' },
      { id: 'sunbowl.2', when: 'closed', hint: 'Scan one when the light is gone.', title: 'Shutter', text: 'It shuts within seconds of losing the light, eclipse included, and reopens slowly. The eclipse arrives at the same point of every orbit. This plant, and I suspect half the forest, sets its clock by it.' },
    ],
  },
  {
    id: 'flit', name: 'Flits', latin: 'Tripennis minor', kind: 'pollinator', color: '#fff0b0',
    notes: [
      { id: 'flit.1', title: 'Heat thieves', text: 'Thumbnail-sized fliers with three wings set at 120°. They crowd the focus of each Sunbowl to warm their flight muscles, and leave dusted with pollen.' },
    ],
  },
];

export const INSIGHTS = [
  {
    id: 'pollination', title: 'Heat for pollen', needs: ['sunbowl.1', 'flit.1'],
    text: 'The Sunbowl does not offer nectar. It offers warmth. Flits pay for a heated perch by carrying pollen between mirrors. A pollination market run on heat.',
    edges: [['sunbowl', 'flit', 'heat'], ['flit', 'sunbowl', 'pollen']],
  },
  {
    id: 'larvae', title: 'The forest has larvae', needs: ['drifter.1', 'rootling.1'], any: ['spire.3', 'drifter.3'],
    text: 'Spire, Drifter and Rootling are one organism. The tree is the sessile adult. Its young bud off as free-flying larvae, feed and grow in the air, then sink into a light gap, root, and never move again. A barnacle does the same in water. Here a forest does it in air.',
    edges: [['spire', 'drifter', 'buds'], ['drifter', 'rootling', 'settles'], ['rootling', 'spire', 'grows']],
  },
  {
    id: 'alarm', title: 'Burglar alarm', needs: ['lantern.2', 'trivet.2', 'lurcher.2'],
    text: 'The flare is not a warning to the grazer. It is a summons. A Lantern that is being eaten lights up, and the light brings the one animal whose eyes see nothing else. The Weft cannot run or bite, so it hires a predator.',
    edges: [['trivet', 'lantern', 'grazes'], ['lantern', 'lurcher', 'summons'], ['lurcher', 'trivet', 'hunts']],
  },
  {
    id: 'debt', title: 'A debt paid upward', needs: ['spire.2', 'lantern.3', 'mote.1', 'drifter.2'],
    text: 'The Weft takes sugar from Spire roots and returns it as spores, and the spores feed the Spire\'s own larvae. The tree is not being robbed. It is routing food to its young through another organism, and the fee is what the Weft keeps.',
    edges: [['spire', 'lantern', 'sugar'], ['lantern', 'mote', 'spores'], ['mote', 'drifter', 'feeds']],
  },
  {
    id: 'clock', title: 'The eclipse clock', needs: ['sunbowl.2', 'spire.3'],
    text: 'Every orbit, at the same hour, the star goes behind Oro. Every Spire in the forest releases its pods in that same dark half-minute. Synchronised release swamps anything that eats pods, and puts the young of thousands of trees in the air together. No seasons are needed when the sky keeps time this precisely.',
    edges: [],
  },
  {
    id: 'gardens', title: 'Walking gardens', needs: ['colossus.2', 'colossus.3', 'rootling.2'],
    text: 'The Colossus opens the canopy, breaks the soil, and seeds its own footprints with Weft from the garden on its back. Drifters settle where the light comes in. It is not farming on purpose. But the forest it eats is a forest it planted.',
    edges: [['colossus', 'spire', 'browses'], ['colossus', 'rootling', 'clears for'], ['colossus', 'lantern', 'carries']],
  },
  {
    id: 'pigment', title: 'Borrowed light', needs: ['spire.1', 'drifter.1', 'trivet.3'],
    text: 'The same black pigment sits in a tree\'s canopy, a larva\'s skin and a grazer\'s back. On Earth an animal that photosynthesises is a curiosity. Here the line between things that eat light and things that eat each other was apparently never drawn.',
    edges: [['spire', 'trivet', 'shares pigment']],
  },
];

export const FINAL = {
  id: 'kin', title: 'Kin',
  text: 'Three-fold symmetry in a trunk, a balloon, a grazer and a fifty-metre walker. One pigment. One handedness. There are no kingdoms here. A single lineage spread into every role a forest has, tree and plankton-sieve and hunter alike, and it keeps exactly one outsider in its confidence: the Weft, which feeds its young, guards itself with borrowed teeth, and rides the giants. Everything in this forest is kin, and all of it is under contract.',
};

// Layout for the ecosystem diagram (viewBox 0 0 640 430).
export const WEB_POS = {
  spire: [320, 60], drifter: [520, 120], rootling: [560, 270], mote: [420, 215], lantern: [300, 300],
  lurcher: [110, 215], trivet: [150, 370], colossus: [110, 80], sunbowl: [430, 385], flit: [570, 385],
};
