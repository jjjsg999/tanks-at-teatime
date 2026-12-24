/** Tile codes: . open, B brick, S steel, W water, T trees, I ice. */
export const OPEN = 0, BRICK = 1, STEEL = 2, WATER = 3, TREES = 4, ICE = 5;
export const CODE: Record<string, number> = { ".": OPEN, B: BRICK, S: STEEL, W: WATER, T: TREES, I: ICE };

/** Each map is one quarter, turned four times round the middle tile, so every side is identical. */
export interface MapDef { mid: string; q: string[] }

/** 13 x 13 tiles: 7 wide, 6 deep. The first three are for player vs player and round 1 of the campaign. */
export const SMALL: MapDef[] = [
  { mid: "T", q: [".......", ".BB.B..", ".B..BT.", "...S.T.", ".BB..B.", "..T.BB."] },
  { mid: "S", q: [".......", ".B.BB..", ".BB..B.", "....WW.", ".B.BW..", ".B....T"] },
  { mid: "I", q: [".......", ".S.BB..", ".BB..I.", "....II.", ".BB.IB.", "...S..B"] },
  { mid: "S", q: [".......", ".BT.B..", ".TT.BB.", "..B..S.", ".BB.T..", "...BB.W"] },
  { mid: "T", q: [".......", ".WW.B..", ".WB..B.", "...BT..", ".B.TTB.", ".BS...B"] },
  { mid: "B", q: [".......", ".BBSB..", "....B..", ".BI.II.", ".BI.BB.", "...S..T"] },
  { mid: "W", q: [".......", ".SB.S..", ".B..BT.", "..WB.T.", ".BWB...", "...T.SB"] },
  { mid: "S", q: [".......", ".TB.TB.", "..BS.B.", ".B..W..", ".TB.WB.", "..S.B.I"] },
  { mid: "T", q: [".......", ".SS.B..", ".B..SB.", "..BW.B.", ".S.WIB.", ".B.BI.S"] },
];

/** 21 x 21 tiles: 11 wide, 10 deep. */
export const LARGE: MapDef[] = [
  { mid: "S", q: ["...........", ".BB.BB.B...", ".B...B.BT..", "...S...TT..", ".BB..WW..B.", ".B..BWW.BB.", "...T.....S.", ".BTT.BB....", "....S.B.TT.", ".BB.....TB."] },
  { mid: "T", q: ["...........", ".S.BBB.BB..", ".B.....B.I.", ".B.TT.B.II.", ".B.TT.B.II.", ".....S.....", ".BBB...BBT.", ".B...WW.BT.", "...S.WW....", ".BB....BS.."] },
  { mid: "I", q: ["...........", ".BBB.BBB...", ".B.....B.T.", "...TT...TT.", ".B.TT.SB...", ".B....BB.B.", "...WWW...B.", ".B.W.B.B...", "...W.B.BIIS", ".BB....BII."] },
  { mid: "S", q: ["...........", ".TT.BB.S...", ".TB..B.BB..", "..BB...T.B.", ".S...B.T.B.", ".BB.WW.B...", ".T..WW.BBS.", ".TB.B......", "...BB.TT.B.", ".SB...TB.BI"] },
  { mid: "T", q: ["...........", ".WW.BBB.B..", ".WW...B.B..", ".B..T...S..", ".BB.TT.BB..", "..S.TB..BT.", ".B...B.WWT.", ".BB.S..WW..", "....BB...B.", ".BT..B.I.BS"] },
  { mid: "B", q: ["...........", ".BBS.BB.B..", ".B...B...T.", "...II..BBT.", ".S.II.BB...", ".BB...S..B.", "..B.T...BB.", ".B..TT.W...", ".BB.B..W.S.", "...S.B.WTT."] },
  { mid: "W", q: ["...........", ".SB.SB.BT..", ".B...B..T..", "...WW.B.BB.", ".BBWW.B..S.", ".S...B..B..", ".BT.BB.WW..", "..T....WB..", ".B.SB.T..B.", ".BB..BT.SB."] },
  { mid: "S", q: ["...........", ".TB.TBS.B..", ".TB..B..BT.", "...S..WW.T.", ".BB.B.WW...", ".T..BB..BS.", ".TB....BB..", "...SB.T....", ".BB.B.TT.B.", ".S...B..SBI"] },
  { mid: "T", q: ["...........", ".SS.BB.S...", ".B..B..BB..", "..BW..T..B.", ".S.WW.TB.S.", ".BB.B..B...", "...BS.I.BB.", ".BT...II.S.", ".ST.BB.I...", ".B..S....BS"] },
];
