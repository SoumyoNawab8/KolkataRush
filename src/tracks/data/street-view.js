// Heights, fronts and colours read off Google Street View (January and February 2026, viewed only), for the buildings that
// can be told apart from the road. OpenStreetMap has the footprints but hardly any heights here.
//
// Heights come from the angle of the roof line at a known camera position and the distance to the mapped footprint, so they are
// good to a storey or two. The key is the first corner of the footprint in tenths of a metre, which survives a rebuild of the map.
// Value: [storeys of 3.5 m, style index as in kit.js, tint, options]. Options:
//   top    [storeys, style, tint, size] for a tower on a podium
//   on     [[x, z, width, depth, degrees, storeys, style, tint, options], ...] for towers that fill only part of the plot, placed where
//          two camera positions agree; their own options may give `base`, the storey they start on
//   wide   [metres, style, tint] for walls longer than that
//   crown  colour of battlements, circuit colour of the lines on the glass, roof colour, shop, net
export const SEEN = {
  '-2140,-1874': [3, 6, '#eef1f3', { shop: false }], // white hall with blue trim behind the garden after the gate
  '-1858,-1997': [3, 6, '#eef1f3', { shop: false }],
  '-35738,-2270': [19, 2, '#f3d3ab'],
  '1424,1345': [13, 6, '#e3b9b0', { shop: false }],
  '-1019,1325': [10, 6, '#e6dcc6', { shop: false }],
  '974,1257': [15, 6, '#e2e4e2'],
  '-5843,-1888': [11, 6, '#f7f6f2', { shop: false }],
  '-7239,-1024': [15, 6, '#f5e6de'],
  '-5448,-667': [11, 6, '#f7f6f2'],
  '490,1173': [0, 0, '', { on: [[33, 126, 21, 17.5, 28, 17, 6, '#c3c1ba'], [14, 119, 14, 17.5, 28, 10, 6, '#b7b4ab']] }], // weathered grey tower and its lower wing across from the gate
  '-6815,-948': [15, 6, '#f5e6de'],
  '218,-3051': [8, 6, '#f7f6f2'],
  '156,-2808': [4, 6, '#f7f6f2'],
  '-6444,-832': [16, 6, '#f5e6de'],
  '-6027,-770': [13, 6, '#f7f6f2'],
  '750,-3878': [7, 7, '#f3ead6'],
  '-252,2469': [9, 6, '#cfdfc2', { shop: false }], // the pale green and yellow blocks down the avenue
  '-132,2190': [9, 6, '#ecd99a', { shop: false }],
  '-476,3201': [10, 6, '#f1f2f0', { shop: false }],
  '-1184,1781': [10, 6, '#d8d1c3', { shop: false }],
  '-1199,1855': [10, 6, '#e6dfcb', { shop: false }],
  '-1377,2395': [10, 6, '#efe9dc', { shop: false }],
  '537,-3963': [7, 6, '#b9b3a6'],
  '1040,1057': [11, 6, '#d3c3a6', { shop: false }],
  '-7627,-1071': [14, 6, '#e2e4e2'],
  '-12208,-6000': [7, 7, '#f3ead6'],
  '-16125,-3704': [0, 0, ''], // the canopy of the filling station, see townPlaces.js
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
  '-2023,537': [5, 7, '#ecd08a', { shop: false }],
  '-1988,854': [4, 7, '#f3ead6', { shop: false }],
  '-1250,512': [5, 6, '#f1efe9', { shop: false }],
  '-15845,-1138': [11, 6, '#f3ecec', { shop: false }],
  '-34626,-2656': [7, 7, '#e3e6bd'], // the narrow cream and green block opposite Technopolis
  '-34365,-1233': [2, 6, '#e9ece8', { shop: false }], // Webel's low white offices behind the palms
  '-34982,710': [21, 2, '#e4e6e3'], // pale tower far behind them
  '-37236,-1751': [19, 8, '#f4f5f4'], // white lattice front beyond Technopolis
  '-32426,-987': [11, 7, '#f3ead6'],
  '-35290,-1945': [8, 4, '#a9b0b3', {shop: false}],
  '-32336,-1146': [8, 6, '#f7f6f2'],
  '-32512,-827': [9, 7, '#f3ead6'],
  '-32036,-995': [7, 8, '#f7f6f2'],
  '-32148,-765': [7, 3, '#dfe6ea'],
  '-29589,-3921': [4, 6, '#f5e6de'],
  '-6239,-2258': [15, 6, '#f7f6f2'],
  '-5471,-1741': [14, 6, '#f7f6f2', { shop: false }],
  '-6776,-2013': [16, 6, '#f7f6f2'],
  '-5815,-2198': [14, 6, '#f7f6f2', { shop: false }],
  '-8248,-863': [15, 6, '#f5e6de'],
  '-20475,-3928': [11, 6, '#f7f6f2'],
  '-20976,-3858': [11, 6, '#f7f6f2', { shop: false }],
  '-19492,-4539': [12, 6, '#e2e4e2'],
  '-20512,-4329': [13, 6, '#f7f6f2', { shop: false }],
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

  // Beside the start: Synthesis Business Park, white ends and green glass along the long sides.
  '692,-23531': [15, 8, '#f7f6f2', { wide: [30, 4, '#a9cdbd'], shop: false }],
  '237,-23397': [10, 8, '#f7f6f2', { shop: false }],
  '-1862,-17041': [0, 0, ''], // only the park's trees
  // Flats still going up opposite the ribbon office, bare concrete.
  '2534,-11465': [5, 6, '#b9b3a6', { shop: false }],
  '2482,-11284': [6, 6, '#aea89c', { shop: false }],
  '1880,-11258': [5, 6, '#b3aea4', { shop: false }],
  '1808,-11121': [5, 6, '#b3aea4', { shop: false }],
  '1777,-11536': [8, 7, '#eadccf'],
  '2404,-9375': [3, 1, '#c9a58c', { shop: false, on: [[274, -919, 22, 22, 80, 9, 3, '#3d6fcf', { circuit: '#eef3f4' }]] }], // blue glass with white circuit lines, missing from the map
  '1049,-5183': [3, 6, '#efe6d8'],
  '1141,-5449': [8, 7, '#ead9c4', { shop: false }],
  '573,-5298': [7, 6, '#f7f6f2'],
  '648,-4977': [5, 6, '#f7f6f2'],
  '-1403,505': [6, 1, '#d08d78', { shop: false }], // the brick-red and beige houses of CB Block behind the green mound
  '-1569,495': [6, 6, '#e6d5ae', { shop: false }],
  '-1878,587': [6, 6, '#e3d2b2', { shop: false }],
  '-2303,-1915': [5, 6, '#f7f6f2', { shop: false }],
  '-2550,-1960': [4, 6, '#f7f6f2', { shop: false, roof: '#b5483c' }], // white gables under a red roof
  '236,-2074': [1, 1, '#d9b79a', { shop: false }],
  '1026,-1024': [3, 6, '#f7f6f2', { shop: false }],
  // Action Area I.
  '-8587,-919': [5, 6, '#d8c3a5', { shop: false }],
  '-8945,-711': [19, 6, '#e4dccd'],
  // The Lemon Tree hotel and the two white towers that share its plot.
  '-10252,-3074': [0, 0, '', { on: [[-1080, -278, 18, 32, 0, 16, 8, '#f7f6f2'], [-1028, -277, 40, 22, 0, 23, 6, '#f7f5ef'], [-990, -324, 36, 22, 0, 25, 6, '#f7f5ef']] }],
  '-11266,-3882': [0, 0, '', { on: [[-1168, -333, 42, 34, 0, 13, 2, '#fbeedb']] }], // Pride Plaza
  '-12287,-1495': [3, 8, '#f7f6f2', { shop: false }],
  '-12511,-3931': [9, 6, '#edc6a4'],
  '-14551,-1074': [5, 6, '#dcdcd6', { shop: false }],
  '-17073,-5072': [6, 6, '#f7f6f2'],
  '-14280,-4744': [5, 8, '#eadcd2', { shop: false }], // City Centre 2
  // Nazrul Tirtha and the housing before it.
  '-20189,-4964': [10, 6, '#f7f6f2'],
  '-21776,-3901': [2, 6, '#f7f6f2', { shop: false, on: [[-2170.6, -387.7, 13.6, 13, 0, 3, 6, '#f7f6f2', { base: 2 }]] }],
  '-21250,-3890': [2, 6, '#f7f6f2', { shop: false, on: [[-2118, -387, 13.6, 13, 0, 3, 6, '#f7f6f2', { base: 2 }]] }],
  '-21354,-4165': [5, 6, '#f7f6f2'],
  '-21337,-4384': [5, 6, '#f7f6f2'],
  '-21500,-3878': [2, 6, '#f7f6f2', { shop: false, on: [[-2143, -385.8, 13.6, 13, 0, 3, 6, '#f7f6f2', { base: 2 }]] }],
  '-23329,-4263': [7, 4, '#ffffff', { shop: false, on: [[-2256, -415, 34, 26, -7, 14, 4, '#cfe3dc', { base: 7 }]] }], // white decks with a curved glass tower
  '-25185,-4486': [4, 6, '#dfe0d8', { shop: false }],
  // Mahishbathan.
  '-26688,-3261': [5, 1, '#f3c3a4', { shop: false }],
  '-26840,-3329': [5, 7, '#eea56c', { shop: false }],
  '-26888,-3586': [5, 6, '#f3dcc8'],
  '-26915,-3388': [4, 7, '#eea56c'],
  '-26991,-3138': [5, 7, '#f3e7c9', { shop: true }],
  '-27139,-3118': [4, 7, '#f1ead9', { shop: true }],
  '-27121,-2294': [4, 6, '#e7e6d4', { on: [[-2688, -230, 22, 14, 0, 6, 1, '#e6a99b'], [-2660, -227, 14, 13, 0, 5, 3, '#d2404c']] }], // with the pink flats and the red bank next to it
  '-27648,-3247': [6, 6, '#f7f6f2'],
  '-27738,-3265': [3, 6, '#b9a491', { shop: false }],
  '-27896,-3243': [3, 1, '#b58f7a', { shop: false }],
  '-27944,-3127': [3, 1, '#b58f7a', { shop: false }],
  '-27992,-2976': [2, 7, '#e7a24c'],
  // Technopolis and AN Block.
  '-30703,-2228': [6, 3, '#2f62cf', { shop: false, crown: '#f7f6f2' }], // King's Crown
  '-31682,-1365': [3, 6, '#e9eef2', { shop: true }],
  '-32229,-3087': [3, 6, '#efe7da'],
  '-32314,-3113': [5, 6, '#efe7da'],
  '-32593,-3044': [5, 6, '#f4f2ea'],
  '-36016,-3076': [5, 7, '#e4dfcb', { shop: false }],
  '-36115,-3183': [5, 6, '#dfe0cc', { shop: false }],
  '-36629,-2733': [5, 4, '#e3efe9', { shop: false, roof: '#4f8f74' }], // white bands and green-framed glass behind the mural
  '-36241,-3250': [2, 6, '#a9aba6', { shop: false }],
  '-36401,-3318': [3, 7, '#e9e4d2', { shop: false }],
  '-36535,-2180': [0, 0, '', { on: [[-3672, -192, 30, 30, 25, 17, 5, '#f2cc55']] }], // the gold glass tower behind Webel
  '-36685,-3398': [3, 6, '#ece6d6', { shop: false }],
  '-37171,-3903': [5, 6, '#f0eee4', { shop: false }],
  '-37267,-3799': [5, 6, '#f0f1ee', { shop: false }],
  '-37366,-4222': [6, 6, '#f0eee4', { shop: false }],
  '-37444,-2977': [3, 6, '#d3d4cf', { shop: false, roof: '#b9bdbd' }], // Schneider Electric's works
  '-37498,-3921': [5, 7, '#f1ecdb', { shop: false }],
  '-37506,-2958': [3, 6, '#dfe2df', { shop: false, roof: '#b9bdbd' }],
  // Read off in a third round, with every mapped footprint laid over the picture. Where trees or the viaduct hide the front, the sky
  // that shows above them still gives the most storeys the building can have.
  // Around the gate.
  '2234,-702': [2, 7, '#f1e4c8', { shop: false, roof: '#b5483c' }], // the red-roofed hall in the garden
  '-94,2107': [10, 6, '#ebe4d0', { shop: false }],
  '-3684,-2490': [5, 6, '#f7f6f2', { shop: false }],
  '-2151,-2607': [5, 6, '#f7f6f2', { shop: false }],
  '-2504,-3271': [5, 6, '#f7f6f2', { shop: false }],
  '-1891,-1871': [5, 6, '#f7f6f2', { shop: false }],
  '-1621,-1938': [5, 6, '#f7f6f2', { shop: false }],
  '-1566,-2188': [5, 6, '#f7f6f2', { shop: false }],
  '-2695,-2001': [5, 7, '#d9cbb4', { shop: false }],
  '-2882,-2015': [5, 7, '#ecdcb8', { shop: false }],
  '-3179,-2073': [5, 6, '#f7f6f2', { shop: false }],
  '-3323,-2084': [5, 6, '#f2dcd2', { shop: false }],
  '-4097,-2273': [5, 6, '#f7f6f2', { shop: false }],
  '-4682,-2520': [5, 6, '#f7f6f2', { shop: false }],
  '-2504,460': [5, 7, '#e8cf9c', { shop: false }],
  '957,-4364': [3, 1, '#e3a48c', { shop: false }], // behind the metro station
  '3437,-8308': [0, 0, ''], // plantation, no building
  '3293,-7903': [0, 0, ''],
  // Action Area I to City Centre 2.
  '-9843,-4675': [4, 1, '#c98572', { shop: false }],
  '-17005,-3794': [1, 6, '#f7f6f2', { shop: false }], // gatehouse
  '-17011,-5692': [8, 6, '#f7f6f2', { shop: false }],
  '-18000,-5862': [11, 6, '#f7f6f2', { shop: false }],
  '-17313,-5090': [6, 6, '#f7f6f2', { shop: false }],
  '-17395,-5064': [6, 6, '#f7f6f2', { shop: false }],
  '-17821,-5149': [10, 6, '#f7f6f2', { shop: false }],
  '-18068,-4989': [6, 6, '#f7f6f2', { shop: false }],
  '-18478,-5104': [14, 6, '#f7f6f2', { shop: false }],
  '-19561,-5506': [13, 6, '#f7f6f2', { shop: false }],
  '-19791,-5377': [13, 6, '#f7f6f2', { shop: false }],
  '-19335,-5358': [5, 6, '#eceae4', { shop: false }],
  // Mahishbathan and the canal bridge.
  '-25907,-2157': [4, 7, '#ecd6b0', { shop: false }],
  '-25853,-2008': [4, 7, '#ecd6b0', { shop: false }],
  '-27947,-1754': [4, 6, '#b9b3a6', { shop: false }], // bare concrete
  '-28164,-2246': [2, 6, '#8fa9b5', { shop: false }],
  '-28934,-2815': [3, 1, '#e0a183', { shop: false }],
  '-29354,-3086': [5, 1, '#e8ab8e', { shop: false }],
  '-29591,-2334': [2, 6, '#cbbfae', { shop: false }],
  '-29876,-2617': [3, 6, '#cbbfae', { shop: false }],
  '-30040,-2741': [3, 6, '#cbbfae', { shop: false }],
  '-30620,-2464': [3, 6, '#cbbfae', { shop: false }],
  '-30676,-2525': [3, 6, '#cbbfae', { shop: false }],
  '-30684,-2393': [3, 6, '#cbbfae', { shop: false }],
  '-30908,-2411': [4, 6, '#e9e7df', { shop: false }],
  // Technopolis and the housing opposite.
  '-32827,-160': [9, 2, '#c9d2da', { shop: false }],
  '-34833,124': [17, 2, '#cfd3d6', { shop: false }], // the tall grey grid down the road from Technopolis
  '-33108,-3240': [4, 6, '#e6e2d6', { shop: false }],
  '-33155,-2986': [4, 6, '#e6e2d6', { shop: false }],
  '-33211,-2863': [3, 6, '#b9b3a6', { shop: false }],
  '-33331,-3773': [5, 6, '#e6e2d6', { shop: false }],
  '-34879,-2580': [1, 7, '#b9a48c', { shop: true }],
  '-34979,-3097': [3, 7, '#cdb9a0', { shop: true }],
  '-35238,-3198': [2, 6, '#d9b45a', { shop: true }],
  '-35535,-3280': [4, 6, '#e6dcc4', { shop: false }],
  '-35691,-3326': [4, 6, '#e6dcc4', { shop: false }],
  '-35803,-3360': [4, 6, '#e6dcc4', { shop: false }],
  '-35927,-3387': [5, 6, '#e6dcc4', { shop: false }],
  '-37844,-3140': [2, 6, '#d8d2bf', { shop: false, roof: '#3f78b4' }],
  '-37880,-3388': [1, 7, '#c9b99a', { shop: false }],
  '-38318,-3571': [5, 7, '#e9dcc0', { shop: false }],
  '-38379,-4102': [3, 6, '#dfe0cc', { shop: false }],
  '-38479,-4434': [5, 6, '#e6dcc4', { shop: false }],
  '-38506,-4789': [5, 6, '#e6dcc4', { shop: false }],
  '-38624,-4789': [5, 6, '#e6dcc4', { shop: false }],
  '-22011,-3941': [2, 6, '#f7f6f2', { shop: false, on: [[-2194.1, -391.6, 13.6, 13, 0, 3, 6, '#f7f6f2', { base: 2 }]] }],
  '2171,-12234': [6, 6, '#eef0f0', { shop: false }],
  '2079,-11601': [5, 7, '#e6d8bf', { shop: false }],
  '-38888,-4453': [5, 6, '#dfe0cc', { shop: false }],
  // Beyond Technopolis: the old brown block at the switchyard, curved cream offices beside the flyover, and what stands by the park.
  '-41548,-3089': [3, 6, '#9a7458', { shop: false, roof: '#6f5a4a' }],
  '-44235,-579': [7, 7, '#efe3c6', { shop: false, base: '#8b6b52' }],
  '-44733,-1365': [8, 7, '#f1e6cb', { shop: false }],
  '-45092,-310': [9, 7, '#efe3c6', { shop: false }],
  '-45599,-701': [6, 7, '#f1e6cb', { shop: false }],
  '-46104,-292': [11, 4, '#8fc0bd', { shop: false }], // teal glass between brown bands
  '-46985,32': [6, 7, '#eadcbc', { shop: false }],
  '-48940,1553': [2, 6, '#e9e7df', { shop: false, roof: '#9aa3a6' }],
  '-51928,6810': [3, 6, '#e6ecef', { shop: false, roof: '#4f7fa8' }],
};

/** Buildings that stand there but are missing from the map: [s, metres right of the player's line, length, depth, storeys, style, tint, options]. */
export const UNMAPPED = [
  [2689, -46, 33, 18, 6, 7, '#e9d9ae', { shop: false, frame: '#dcd8cc' }], // the cream hall with a frame on its roof, before the hotel
  [4668, -58, 32, 16, 7, 7, '#e7e6d4', { shop: false }],
  [4905, -58, 44, 16, 5, 8, '#f7f6f2', { shop: false }], // white floors with wide panes behind the palms
  [5206, -32, 20, 12, 4, 6, '#efc4ba', { shop: true }],
  // The shopping street beside the approach to the Sector V bridge.
  [5196, 44, 22, 14, 4, 6, '#f7f6f2', { shop: true }],
  [5221, 45, 20, 14, 4, 6, '#f2cfc4', { shop: true }],
  [5284, 47, 24, 14, 4, 7, '#f3ead6', { shop: true }],
  [5312, 47, 20, 14, 3, 6, '#f7f6f2', { shop: true }],
  [5612, 41, 13, 10, 3, 6, '#97d08c', { shop: true }], // the green house that carries a hoarding
];

/** The same for buildings whose place was read off satellite pictures: [x, z, length, depth, degrees, storeys, style, tint, options], in metres. */
export const UNMAPPED_AT = [
  // The housing societies on both sides of the avenue that leaves the gate to the south.
  [-78, 88, 28, 21, 14, 10, 6, '#e4dcc4'],
  [-77, 118, 28, 24.5, 14, 9, 6, '#e6b9b0'],
  [-109, 224, 28, 21, 14, 10, 6, '#e6dfcb'],
  [45, 102, 38.5, 21, 28, 10, 6, '#eceeec'],
  [30, 151, 38.5, 21, 14, 10, 6, '#ebe4d0'],
  [16, 179, 31.5, 21, 14, 10, 6, '#ebe4d0'],
  [-12, 288, 28, 21, 14, 9, 6, '#f1f2f0'],
  [213, -1205, 13, 14, 32, 6, 6, '#a9685a', { shop: false }], // red-brown block beside the hoarding on the cleared ground
  [-3555, -291, 20, 12, 21, 5, 7, '#cfa794', { shop: false }], // brown and cream block behind the police post
  [321, -645, 88, 20, 106.3, 9, 2, '#eef1f4'], // the two wings of the round-cornered office by the canal
  [392, -682, 92, 20, 16.3, 9, 2, '#eef1f4'],
  [392, -789, 92, 78, 106.3, 5, 6, '#cbb9a4'], // green building behind the plantation
  [572, -935, 66, 26, 20, 23, 2, '#b9c0c6'], // tall grey offices on the skyline
  [610, -900, 34, 26, 20, 17, 2, '#c4c9cd'],
  [-3206, 25, 95, 20, 116.6, 6, 6, '#f7f6f2'], // long white block behind the lake in Sector V
];
