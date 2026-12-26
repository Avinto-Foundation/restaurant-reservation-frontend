// Each letter is one pixel. A dot is see-through.
export const PALETTE: Record<string, string> = {
  k: '#3b3e1f',
  g: '#7fa35a',
  d: '#567a38',
  p: '#f4a9be',
  r: '#d9628a',
  y: '#f9db7a',
  b: '#a9d3e6',
  w: '#fffef8',
  o: '#d9a86c',
  t: '#d9573b',
  s: '#9a9c84',
}

export const PIXEL_ART = {
  free: ['..rr..rr..', '.rppr.pprr', 'rpwpprpppr', 'rppppppppr', 'rppppppppr', '.rppppppr.', '..rppppr..', '...rppr...', '....rr....'],
  star: ['....kk....', '....yy....', '...kyyk...', 'kkkyyyykkk', 'kyyyyyyyyk', '.kyyyyyyk.', '..kyyyyk..', '..kyyyyk..', '.kyykkyyk.', '.kkk..kkk.'],
  held: ['kkkkkkkk', '.kbbbbk.', '.kbyybk.', '..kyyk..', '...kk...', '..kbyk..', '.kbbybk.', '.kyyyyk.', 'kkkkkkkk'],
  booked: ['kk....kk', 'ktk..ktk', '.ktkktk.', '..kttk..', '..kttk..', '.ktkktk.', 'ktk..ktk', 'kk....kk'],
  blocked: ['..kkkk..', '.kk..kk.', '.k....k.', 'kkkkkkkk', 'ksssssss', 'ksskkskk', 'kssskssk', 'kkkkkkkk'],
  small: ['.kk.....', 'kook....', '.kk.....', 'kppk.k..', 'kppk.kk.', 'kppkkkkk', '.kk..kk.', '.kk..k..'],
  window: ['kkkkkkkkkk', 'kwwwwwwwwk', 'kwbbwbbbwk', 'kwbbwbbbwk', 'kwwwwwwwwk', 'kwbgwbgbwk', 'kwggwgggwk', 'kwwwwwwwwk', 'kkkkkkkkkk'],
  plant: ['...gg.g...', '.ggdggdg..', 'gdggggggg.', '.ggdggdgg.', '..gggggg..', '...gddg...', '..rrrrrr..', '..rppppr..', '...rppr...', '...rrrr...'],
  mic: ['..kkk...', '.ksssk..', '.kswsk..', '.ksssk..', '..kkk...', '...k....', '...k....', '...k....', '.kkkkk..'],
  umbrella: ['.....k.....', '...pppww...', '..ppwwppw..', '.ppwwwpppw.', 'pppwwwpppww', '.....o.....', '.....o.....', '.....o.....', '...ooooo...'],
  cup: ['..w..w....', '...w..w...', '..w..w....', 'kkkkkkkk..', 'krrrrrrkkk', 'krpprrrk.k', 'krprrrrkkk', '.krrrrk...', '..kkkk....'],
}

export type StickerName = keyof typeof PIXEL_ART
