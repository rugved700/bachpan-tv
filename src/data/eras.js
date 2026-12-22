const STAGE_WIDTH = 1920;
const STAGE_HEIGHT = 1080;

function rectPct(x1, y1, x2, y2) {
  return {
    left: `${((x1 / STAGE_WIDTH) * 100).toFixed(4)}%`,
    top: `${((y1 / STAGE_HEIGHT) * 100).toFixed(4)}%`,
    width: `${(((x2 - x1) / STAGE_WIDTH) * 100).toFixed(4)}%`,
    height: `${(((y2 - y1) / STAGE_HEIGHT) * 100).toFixed(4)}%`
  };
}

function btn(id, label, x1, y1, x2, y2, shape = 'pill', tilt = 0) {
  return {
    id,
    label,
    shape,
    tilt,
    rect: rectPct(x1, y1, x2, y2)
  };
}

export const ERAS = {
  '2010s': {
    id: '2010s',
    label: '2010s',
    description: '2010s Indian living room with flat-screen TV',
    bgImage: '/assets/backgrounds/room-bg-v2.jpg',
    bgVideo: '/assets/backgrounds/room-loop-v2.mp4',
    tvType: 'lcd',
    screenRect: rectPct(774, 423, 1203, 635),
    ledPos: { left: '60.85%', top: '59.65%' },
    doilyOverlay: null,
    remoteButtons: [
      btn('power', 'Power TV on or off', 638, 770, 675, 797, 'oval', -2),
      btn('mute', 'Mute or unmute audio', 738, 766, 782, 793, 'oval', -2),

      btn('1', 'Channel digit 1', 634, 801, 678, 821, 'pill', -2),
      btn('2', 'Channel digit 2', 685, 799, 729, 819, 'pill', -2),
      btn('3', 'Channel digit 3', 736, 797, 780, 817, 'pill', -2),

      btn('4', 'Channel digit 4', 631, 824, 676, 845, 'pill', -2),
      btn('5', 'Channel digit 5', 683, 822, 728, 843, 'pill', -2),
      btn('6', 'Channel digit 6', 736, 821, 781, 842, 'pill', -2),

      btn('7', 'Channel digit 7', 628, 849, 674, 871, 'pill', -2),
      btn('8', 'Channel digit 8', 682, 847, 728, 869, 'pill', -2),
      btn('9', 'Channel digit 9', 737, 845, 783, 867, 'pill', -2),

      btn('menu', 'Open or close channel list', 622, 875, 674, 899, 'pill', -2),
      btn('0', 'Channel digit 0', 682, 873, 730, 897, 'pill', -2),
      btn('exit', 'Exit overlay', 738, 871, 788, 895, 'pill', -2),

      btn('vol-up', 'Volume up', 626, 909, 668, 944, 'rocker-top', -1.5),
      btn('vol-down', 'Volume down', 623, 945, 667, 981, 'rocker-bottom', -1.5),

      btn('up', 'Navigate up / Next channel', 691, 913, 724, 932, 'dpad', -1),
      btn('left', 'Navigate left / Volume down', 670, 934, 692, 958, 'dpad', -1),
      btn('ok', 'OK / Confirm / Open channel list', 693, 934, 724, 957, 'oval', -1),
      btn('right', 'Navigate right / Volume up', 725, 933, 746, 957, 'dpad', -1),
      btn('down', 'Navigate down / Previous channel', 691, 958, 725, 978, 'dpad', -1),

      btn('ch-up', 'Next channel', 752, 905, 795, 941, 'rocker-top', -1.5),
      btn('ch-down', 'Previous channel', 753, 942, 797, 978, 'rocker-bottom', -1.5),

      btn('red', 'Red button: Power toggle', 617, 993, 649, 1020, 'oval', -1.5),
      btn('green', 'Green button: Channel list', 666, 990, 698, 1017, 'oval', -1.5),
      btn('yellow', 'Yellow button: Cycle picture mode', 715, 988, 747, 1015, 'oval', -1.5),
      btn('blue', 'Blue button: Toggle ambient room motion', 763, 986, 795, 1013, 'oval', -1.5),

      btn('av', 'AV1: Retro demo broadcast', 610, 1029, 651, 1054, 'pill', -1.5),
      btn('input', 'INPUT: Open local video file', 660, 1027, 701, 1052, 'pill', -1.5),
      btn('info', 'Show channel info', 710, 1025, 751, 1050, 'pill', -1.5),
      btn('sleep', 'Cycle sleep timer', 759, 1022, 800, 1048, 'pill', -1.5)
    ]
  },
  '1990s': {
    id: '1990s',
    label: '1990s',
    description: '1990s Indian living room with CRT TV and crochet doily',
    bgImage: '/assets/backgrounds/room-bg-90s.jpg',
    bgVideo: '/assets/backgrounds/room-loop-90s.mp4',
    tvType: 'crt',
    screenRect: rectPct(800, 432, 1124, 645),
    ledPos: { left: '50.1%', top: '61.5%' },
    doilyOverlay: {
      src: '/assets/overlays/doily-90s.png',
      rect: rectPct(882, 430, 1036, 490)
    },
    remoteButtons: [
      btn('power', 'Power TV on or off', 755, 773, 792, 799, 'oval', -1),

      btn('1', 'Channel digit 1', 753, 805, 791, 829, 'oval', -1),
      btn('2', 'Channel digit 2', 802, 803, 841, 828, 'oval', -1),
      btn('3', 'Channel digit 3', 853, 802, 892, 826, 'oval', -1),

      btn('4', 'Channel digit 4', 751, 835, 790, 859, 'oval', -1),
      btn('5', 'Channel digit 5', 802, 834, 842, 858, 'oval', -1),
      btn('6', 'Channel digit 6', 854, 832, 894, 857, 'oval', -1),

      btn('7', 'Channel digit 7', 748, 866, 789, 891, 'oval', -1),
      btn('8', 'Channel digit 8', 801, 864, 843, 890, 'oval', -1),
      btn('9', 'Channel digit 9', 854, 863, 896, 889, 'oval', -1),

      btn('0', 'Channel digit 0', 801, 895, 843, 921, 'oval', -1),

      btn('vol-up', 'Volume up', 756, 929, 800, 964, 'rocker-top', -0.5),
      btn('vol-down', 'Volume down', 755, 965, 800, 1001, 'rocker-bottom', -0.5),

      btn('ch-up', 'Next channel', 846, 924, 889, 960, 'rocker-top', -0.5),
      btn('ch-down', 'Previous channel', 846, 961, 890, 998, 'rocker-bottom', -0.5),

      btn('mute', 'Mute or unmute audio', 802, 1007, 841, 1034, 'oval', -0.5)
    ]
  }
};

export const ERA_LIST = [ERAS['2010s'], ERAS['1990s']];
