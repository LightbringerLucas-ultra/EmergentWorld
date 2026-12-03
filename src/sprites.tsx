// Original pixel icons. Each character is one square on the sprite grid.
const art = {
  globe: [
    '        gggggg',
    '     gggGGyyGGggg',
    '   bbbgGyyyyGGGggbb',
    '  bBBBgGGyGGgggBBBbb',
    ' bBBWWBggGggBBWWBBggb',
    ' bBWWBBBBggBBBBBggGgb',
    'bBBBBBBBgGGgggBggGGggb',
    'bBBBggGyyyyGGgBBggggbb',
    'bBBgGyyyyyGGgggBBBBbbb',
    'bBBgGGyyyGGgggBBBBBbbb',
    'bBBBggGGGggggBBBbbBbbb',
    'bBBBBBggGgggBBBbbbBbbd',
    ' bbWWBBgGGgBBbbbbggbd',
    ' bbBBBBgGggBbbbbgggbd',
    '  dbBBggggbbbbbbggbd',
    '   dbbbggbbbbbbbbdd',
    '    ddbbbbbbbbbddd',
    '      dddddddddd',
  ],
  tree: [
    '      g',
    '     gGg',
    '    gyyGg',
    '   gyGyGGg',
    '    gGGgg',
    '  gyyGGGGgg',
    ' gGGGGgggggg',
    '    ggGgg',
    '  ggGGGGggg',
    ' gGGggGggggg',
    'ggggggggggggg',
    '     tTt',
    '     tTt',
  ],
  house: [
    '    s    dd',
    '   sss   Tt',
    '  szsss  Tt',
    ' szzsssssss',
    'szzzzsssssss',
    'ddddddddddddd',
    ' tYYYttttttt',
    ' tYdYtTWdTTt',
    ' tYdYtTTTTTt',
    ' ttdtttttttt',
  ],
  people: [
    '     tttt    ttt',
    '    tTTTTt  tTTTt',
    '    tYYYYt  tYYYt',
    '     YddY    YdY',
    '     YYYY    YYY',
    '      TT    sTTss',
    '   ggGTTGggsssssss',
    '  gGGGGGGGGgszzsss',
    '  gGGGggGGGgYzzssY',
    '  YggggggggYdddddd',
    '   dddddddd',
  ],
  grain: [
    '             Y',
    '          Y yy',
    '        Y yyTT',
    '        yyTyYYY',
    '      Y TyTyyy',
    '      yyTyYY',
    '    Y TyTyyy',
    '    yyTyYY',
    '  G TyyTyy  g',
    '  GG yT   gGg',
    '  gGGy ggGGg',
    '   gTyGGgg',
    '   yygg',
    '  Ty',
  ],
  flower: [
    '   sss   sss',
    '  sWWss ssWWs',
    '  sWWWsssWWWs',
    '   ssWWsWWss',
    ' ssssWyyyWssss',
    'sWWWWWyTyWWWWWs',
    ' sssssysys sss',
    '    sWWsWWs',
    '    sWWsWWs',
    ' gg  ssGss  GG',
    '  GGg  G  GGg',
    '   gGGgGgGGg',
    '      gGg',
    '       g',
  ],
}
type Kind = keyof typeof art
export function Sprite({
  kind,
  size = 32,
  color = '#ff8e9b',
}: {
  kind: Kind
  size?: number
  color?: string
}) {
  const rows = art[kind]
  const palette: Record<string, string> = {
    b: '#2c89a0',
    B: '#61d9da',
    W: '#fff1df',
    g: '#3c9765',
    G: '#92da73',
    y: kind === 'globe' || kind === 'tree' ? '#dfed87' : '#ffcb59',
    Y: '#ffe1a3',
    t: '#784737',
    T: '#ca8143',
    d: '#29384c',
    s: color,
    z: '#fff2bb',
  }
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox={'0 0 ' + Math.max(...rows.map((r) => r.length)) + ' ' + rows.length}
      shapeRendering="crispEdges"
      className="sprite"
    >
      {Object.entries(palette).map(([k, fill]) => (
        <path
          key={k}
          fill={fill}
          d={rows
            .flatMap((row, y) => [...row].map((c, x) => (c === k ? 'M' + x + ' ' + y + 'h1v1h-1z' : '')))
            .join('')}
        />
      ))}
    </svg>
  )
}
