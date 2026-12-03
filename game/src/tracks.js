const hookTheme = {
  ground: '#3f7a34', noise: [63, 122, 52], asphalt: '#35373b',
  kerbs: ['#e53238', '#f2f2f2'], barriers: ['#a32024', '#deded6'],
  runoff: '#c39b56', edge: '#eeeae0', word: 'KESTREL', scenery: 'trees',
};

export const TRACK_ORDER = ['hook', 'saltfin'];

export const TRACKS = {
  hook: {
    id: 'hook', name: 'Kestrel Hook', blurb: 'Hairpin and esses. Brake early.',
    grip: 1, runoffGrip: 0.55, runoffSpeed: 0.7, theme: hookTheme,
    pads: [[520, -28], [4700, 28]],
    boards: [[0.12, 'STOOP'], [0.48, 'THE HOOK'], [0.72, 'TALON']],
  },
  saltfin: {
    id: 'saltfin', name: 'The Saltfin', blurb: 'Flat-out fin, slick salt. Mind the Gill.',
    points: [
      [700,1750], [1500,1765], [2400,1745], [2950,1650], [3150,1400],
      [3050,1080], [2750,780], [2350,500], [2000,280], [1780,230],
      [1600,330], [1380,560], [1180,800], [880,820], [1120,1050],
      [900,1140], [650,1300], [430,1500], [450,1680],
    ],
    grip: 0.93, runoffGrip: 0.45, runoffSpeed: 0.85,
    pads: [[700, -28], [3500, 28]],
    boards: [[0.34, 'PECTORAL'], [0.59, 'DORSAL'], [0.76, 'GILL'], [0.92, 'TAILSWEEP']],
    theme: {
      ground: '#e7e1d1', noise: [231, 225, 209], asphalt: '#323c49',
      kerbs: ['#3979ca', '#f3f0e6'], barriers: ['#24272d', '#dab33d'],
      runoff: '#c69453', edge: '#f7f3e4', word: 'SALTFIN', scenery: 'mesas',
    },
  },
};
