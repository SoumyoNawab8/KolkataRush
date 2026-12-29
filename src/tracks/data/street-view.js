// Heights, fronts and colours read off Google Street View (January and February 2026, viewed only), for the buildings that
// can be told apart from the road. OpenStreetMap has the footprints but hardly any heights here.
//
// Heights come from the angle of the roof line at a known camera position and the distance to the mapped footprint, so they are
// good to a storey or two. The key is the first corner of the footprint in tenths of a metre, which survives a rebuild of the map.
// Value: [storeys of 3.5 m, style index as in kit.js, tint, { top: [storeys, style, tint, size] for a tower on a podium, shop, net }].
export const SEEN = {
  '-35738,-2270': [19, 2, '#f3d3ab'],
  '1424,1345': [13, 1, '#e8bfae'],
  '-1019,1325': [13, 6, '#f7f6f2'],
  '974,1257': [15, 6, '#e2e4e2'],
  '-5843,-1888': [11, 6, '#f7f6f2'],
  '-7239,-1024': [15, 6, '#f5e6de'],
  '-5448,-667': [11, 6, '#f7f6f2'],
  '490,1173': [15, 2, '#dccbb8'],
  '-6815,-948': [15, 6, '#f5e6de'],
  '218,-3051': [8, 6, '#f7f6f2'],
  '156,-2808': [4, 6, '#f7f6f2'],
  '-6444,-832': [16, 6, '#f5e6de'],
  '-6027,-770': [13, 6, '#f7f6f2'],
  '750,-3878': [7, 7, '#f3ead6'],
  '-252,2469': [13, 6, '#f7f6f2'],
  '537,-3963': [7, 6, '#b9b3a6'],
  '1040,1057': [11, 1, '#e8b7a4'],
  '-7627,-1071': [14, 6, '#e2e4e2'],
  '-132,2190': [14, 6, '#e2e4e2'],
  '-12208,-6000': [7, 7, '#f3ead6'],
  '-16125,-3704': [5, 8, '#f7f6f2'],
  '-14784,-4087': [8, 6, '#f7f6f2'],
  '2219,-16534': [2, 7, '#f3ead6'],
  '1053,-1854': [4, 6, '#e2e4e2'],
  '-34541,-2350': [4, 6, '#eadcd2'],
  '1242,-478': [4, 6, '#f7f6f2'],
  '863,-352': [4, 7, '#f3ead6'],
  '1980,-42': [5, 6, '#f7f6f2'],
  '3235,-7724': [0, 0, ''], // nothing stands above the plantation here
  '-29174,-3255': [5, 6, '#f7f6f2'],
  '-29088,-3428': [4, 6, '#f7f6f2'],
  '-28933,-3650': [5, 7, '#f3ead6'],
  '-11201,-1887': [5, 5, '#d5dade', {top: [9, 8, '#f7f6f2', 0.5]}], // mall with an office tower
  '-11132,-1582': [6, 8, '#f7f6f2'],
  '-20336,-2320': [5, 6, '#f7f6f2'],
  '-20196,-1824': [6, 6, '#f7f6f2'],
  '-22286,-2767': [7, 7, '#e7e6d4'],
  '-25882,-3797': [7, 6, '#f7f6f2'],
  '-26422,-4001': [9, 6, '#f7f6f2'],
  '-26682,-3515': [5, 1, '#f0b48c'],
  '-26354,-3141': [5, 6, '#f7f6f2'],
  '-27177,-1452': [7, 6, '#f7f6f2'],
  '-27510,-1748': [5, 6, '#b9b3a6'],
  '-27027,-1616': [7, 6, '#f7f6f2'],
  '-27623,-1860': [6, 6, '#b9b3a6'],
  '-27447,-1986': [6, 6, '#b9b3a6'],
  '-27650,-1694': [7, 6, '#b9b3a6'],
  '-27545,-3198': [3, 6, '#7dbcab'],
  '-26316,-2344': [5, 6, '#f7f6f2'],
  '-26320,-1797': [6, 6, '#f7f6f2'],
  '-26941,-1576': [8, 6, '#f7f6f2'],
  '-26462,-868': [8, 6, '#f7f6f2'],
  '-27496,-3337': [4, 6, '#7dbcab'],
  '-34365,-1233': [9, 2, '#f2f0ea'],
  '-32426,-987': [11, 7, '#f3ead6'],
  '-35290,-1945': [8, 4, '#a9b0b3', {shop: false}],
  '-32336,-1146': [8, 6, '#f7f6f2'],
  '-32512,-827': [9, 7, '#f3ead6'],
  '-32036,-995': [7, 8, '#f7f6f2'],
  '-32148,-765': [7, 3, '#dfe6ea'],
  '-29589,-3921': [4, 6, '#f5e6de'],
  '-6239,-2258': [15, 6, '#f7f6f2'],
  '-5471,-1741': [14, 7, '#f3ead6'],
  '-6776,-2013': [16, 6, '#f7f6f2'],
  '-5815,-2198': [14, 6, '#f7f6f2'],
  '-8248,-863': [15, 6, '#f5e6de'],
  '-20475,-3928': [11, 6, '#f7f6f2'],
  '-20976,-3858': [11, 6, '#f7f6f2'],
  '-19492,-4539': [12, 6, '#e2e4e2'],
  '-20512,-4329': [13, 6, '#f7f6f2'],
  '-23819,-1629': [5, 6, '#f7f6f2'],
  '2479,786': [17, 6, '#e2e4e2'],
  '-7784,-2114': [16, 2, '#6f9c86', {net: true}], // towers going up behind green netting
  '-8241,-2610': [13, 2, '#6f9c86', {net: true}],
  '-7672,-2616': [16, 2, '#6f9c86', {net: true}],
  '2856,-15129': [38, 8, '#f7f6f2', {top: [3, 8, '#f7f6f2', 0.72]}], // The Westin, main tower: about 145 m
  '4162,-14598': [36, 8, '#f7f6f2', {top: [2, 8, '#f7f6f2', 0.7]}], // The Westin, second tower
  '4000,-14412': [4, 8, '#f7f6f2'],
  '-3566,-284': [6, 5, '#c3cbd2', {top: [10, 8, '#f7f6f2', 0.46], shop: false}], // glass podium with a white hotel tower
  '-4519,-528': [5, 3, '#dfe6ea'],
  '-15128,-2523': [15, 4, '#dfe4e4', {shop: false}], // slatted glass office
  '-13468,-1713': [3, 6, '#f7f6f2'],
  '-13669,-2027': [3, 6, '#e2e4e2'],
  '-13846,38': [7, 6, '#f7f6f2'],
  '-14165,-55': [7, 6, '#f7f6f2'],
  '353,-3362': [8, 6, '#f7f6f2'],
  '-12510,-6038': [7, 6, '#f7f6f2'],
};

/** Buildings that stand there but are missing from the map: [s, metres right of the player's line, length, depth, storeys, style, tint, options]. */
export const UNMAPPED = [
  [4668, -58, 32, 16, 7, 7, '#e7e6d4', { shop: false }],
  [4905, -58, 44, 16, 5, 6, '#f7f6f2', { shop: false }],
  [5206, -32, 20, 12, 4, 6, '#efc4ba', { shop: true }],
  // The shopping street beside the approach to the Sector V bridge.
  [5196, 44, 22, 14, 4, 6, '#f7f6f2', { shop: true }],
  [5221, 45, 20, 14, 4, 6, '#f2cfc4', { shop: true }],
  [5284, 47, 24, 14, 4, 7, '#f3ead6', { shop: true }],
  [5312, 47, 20, 14, 3, 6, '#f7f6f2', { shop: true }],
  [5612, 41, 13, 10, 3, 6, '#97d08c', { shop: true }], // the green house that carries a hoarding
];
