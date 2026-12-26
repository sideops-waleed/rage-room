/** What each thing is called on the bill, and what it costs. */
export const CATALOG: Record<string, [label: string, price: number]> = {
  vase: ['Ceramic vase', 85], tv: ['Portable TV, 1978', 140], chair: ['Farmhouse chair', 95], 'bottle-red': ['Bordeaux, unopened', 60], mirror: ['Gilt mirror', 320], table: ['Oak table', 380], 'side-table': ['Side table', 120],
  sofa: ['Leather chesterfield', 2400], armchair: ['Lounge chair', 850], bookshelf: ['Bookcase', 540], chandelier: ['Glass chandelier', 1250], extinguisher: ['Fire extinguisher', 110], 'picture-tall': ['Framed print', 90], 'picture-wide': ['Framed print', 90],
  plant: ['House plant', 45], 'vase-round': ['Studio vase', 130], 'vase-slim': ['Modern vase', 75], 'vase-brass': ['Brass ewer', 210], 'tv-flat': ['55-inch 4K TV', 1300], 'coffee-table': ['Coffee table', 280], 'glass-top': ['Tempered glass top', 260],
  'robot-vacuum': ['Robot vacuum', 450], 'fuse-box': ['Fuse box', 390], 'fuse-door': ['Fuse box door', 40], 'tv-cabinet': ['Walnut sideboard', 980], 'cabinet-drawer': ['Drawer', 60], 'cabinet-door': ['Cabinet door', 70], 'book-row': ['Shelf of books', 110],
  'floor-lamp': ['Tripod lamp', 190], cushion: ['Down cushion', 55], door: ['Walnut door', 420], 'office-door': ['Office door', 350], desk: ['Steel desk', 460], 'desk-drawer': ['Desk drawer', 45], laptop: ['Laptop with your files', 900], stapler: ['Stapler', 18],
  'wall-clock': ['Wall clock', 65], 'desk-lamp': ['Desk lamp', 80], binder: ['Meeting notes', 12], 'pencil-cup': ['Pencil cup', 9], monitor: ['Office monitor', 310], keyboard: ['Keyboard', 75], mug: ['World\'s okayest boss mug', 14], printer: ['Printer (PC LOAD LETTER)', 680],
  'water-cooler': ['Water cooler', 240], 'water-bottle': ['19 l water bottle', 25], 'server-rack': ['Server rack', 5200], partition: ['Cubicle wall', 270], 'office-chair': ['Swivel chair', 230], 'filing-cabinet': ['Filing cabinet', 310], 'filing-drawer': ['Drawer of paperwork', 55],
  bin: ['Waste bin', 15], 'paper-stack': ['Reports in triplicate', 20], 'light-panel': ['Office light', 85], 'grandfather-clock': ['Longcase clock, 1780', 6800], bust: ['Marble bust', 9200], 'horse-head': ['Bronze horse', 3900], 'horse-statue': ['Porcelain stallion', 1450],
  'vase-antique': ['Blue-and-white vase', 12500], 'vase-tall': ['Temple vase', 880], 'chandelier-carved': ['Palace lantern', 4300], painting: ['Oil painting', 15800], 'mantel-clock': ['Mantel clock', 960], console: ['Carved console', 3400], commode: ['Gothic commode', 4100],
  'commode-drawer': ['Commode drawer', 280], 'commode-drawer-top': ['Commode drawer', 320], plate: ['Carved plate', 240], plinth: ['Marble plinth', 1100], 'display-case': ['Museum glass', 750], stanchion: ['Brass post', 180],
  'sheet-mirror': ['Wall mirror', 280], 'sheet-board': ['Glass whiteboard', 420], window: ['Window pane', 230], wall: ['Plasterwork', 35], switch: ['Light switch', 12],
};
export const priceOf = (id: string) => CATALOG[id]?.[1] ?? 20;
export const labelOf = (id: string) => CATALOG[id]?.[0] ?? id;

/** Glass and china: pays double on some days. */
export const FRAGILE = new Set(['vase', 'bottle-red', 'chandelier', 'plant', 'vase-round', 'vase-slim', 'glass-top', 'wall-clock', 'mug', 'light-panel', 'vase-antique', 'chandelier-carved', 'display-case', 'sheet-mirror', 'sheet-board', 'window', 'horse-statue']);
export const SCREENS = new Set(['tv', 'tv-flat', 'monitor', 'laptop']);
