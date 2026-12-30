// Um robozinho feito de caixas e cilindros, em STL binário: o modelo 3D dos dados de exemplo.
type Point = [number, number, number];
type Triangle = [Point, Point, Point];

function box([x, y, z]: Point, [w, d, h]: Point): Triangle[] {
  const p = (i: number): Point => [x + (i & 1 ? w : 0), y + (i & 2 ? d : 0), z + (i & 4 ? h : 0)];
  const faces = [[0, 2, 3, 1], [4, 5, 7, 6], [0, 1, 5, 4], [2, 6, 7, 3], [0, 4, 6, 2], [1, 3, 7, 5]] as const;
  return faces.flatMap(([a, b, c, d2]): Triangle[] => [[p(a), p(b), p(c)], [p(a), p(c), p(d2)]]);
}

/** Cilindro deitado no eixo X: roda ou eixo */
function wheel([x, y, z]: Point, radius: number, width: number, sides = 36): Triangle[] {
  const at = (i: number, dx: number): Point => {
    const angle = (i / sides) * 2 * Math.PI;
    return [x + dx, y + radius * Math.cos(angle), z + radius * Math.sin(angle)];
  };
  return Array.from({ length: sides }, (_, i): Triangle[] => [
    [at(i, 0), at(i + 1, width), at(i + 1, 0)],
    [at(i, 0), at(i, width), at(i + 1, width)],
    [[x, y, z], at(i, 0), at(i + 1, 0)],
    [[x + width, y, z], at(i + 1, width), at(i, width)],
  ]).flat();
}

export function demoRobotStl(): Uint8Array<ArrayBuffer> {
  const triangles = [
    ...box([-45, -48, 6], [90, 92, 4]),
    ...box([-45, 40, 6], [90, 4, 26]),
    ...box([-45, -48, 10], [4, 88, 18]),
    ...box([41, -48, 10], [4, 88, 18]),
    ...box([-28, -36, 10], [56, 30, 16]),
    ...box([-26, 2, 10], [52, 28, 13]),
    ...box([-12, 8, 23], [24, 16, 3]),
    ...[-34, 34].flatMap((y) => box([-40, y * 0.6 - 6, 10], [26, 12, 10])),
    ...[-24, 20].flatMap((y) => [...wheel([-62, y, 17], 17, 15), ...wheel([47, y, 17], 17, 15)]),
    ...[-24, 20].flatMap((y) => [...wheel([-66, y, 17], 5, 5), ...wheel([61, y, 17], 5, 5)]),
    // Rampa da frente
    ...([[[-45, 44, 30], [-45, 62, 2], [45, 62, 2]], [[-45, 44, 30], [45, 62, 2], [45, 44, 30]], [[-45, 44, 2], [45, 62, 2], [-45, 62, 2]], [[-45, 44, 2], [45, 44, 2], [45, 62, 2]], [[-45, 44, 2], [-45, 62, 2], [-45, 44, 30]], [[45, 44, 2], [45, 44, 30], [45, 62, 2]]] as Triangle[]),
  ];
  const bytes = new Uint8Array(84 + triangles.length * 50);
  const view = new DataView(bytes.buffer);
  view.setUint32(80, triangles.length, true);
  triangles.forEach((triangle, index) => {
    // A normal fica zerada: quem lê o STL calcula pela ordem dos pontos
    triangle.flat().forEach((value, i) => view.setFloat32(84 + index * 50 + 12 + i * 4, value, true));
  });
  return bytes;
}
