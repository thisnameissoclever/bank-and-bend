import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import test from 'node:test';
import zlib from 'node:zlib';

const root = process.cwd();
const PNG_SIG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

function readPngHeader(relPath: string) {
  const buf = fs.readFileSync(path.join(root, relPath));
  assert.ok(buf.subarray(0, 8).equals(PNG_SIG), `${relPath} is not a valid PNG`);
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const bitDepth = buf[24];
  const colorType = buf[25];
  return { buf, width, height, bitDepth, colorType };
}

function readRgbaPixel(buf: Buffer, width: number, x: number, y: number) {
  let pos = 8;
  const chunks: Buffer[] = [];
  while (pos < buf.length) {
    const length = buf.readUInt32BE(pos);
    const type = buf.subarray(pos + 4, pos + 8).toString('ascii');
    if (type === 'IDAT') chunks.push(buf.subarray(pos + 8, pos + 8 + length));
    pos += 12 + length;
  }
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  let prev = Buffer.alloc(stride);
  let row = Buffer.alloc(stride);
  for (let rowIdx = 0; rowIdx <= y; rowIdx++) {
    const start = rowIdx * (stride + 1);
    const filter = raw[start];
    const next = Buffer.alloc(stride);
    for (let i = 0; i < stride; i++) {
      const xByte = raw[start + 1 + i];
      const a = i >= 4 ? next[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      if (filter === 0) next[i] = xByte;
      else if (filter === 1) next[i] = (xByte + a) & 0xff;
      else if (filter === 2) next[i] = (xByte + b) & 0xff;
      else if (filter === 3) next[i] = (xByte + ((a + b) >> 1)) & 0xff;
      else if (filter === 4) {
        const p = a + b - c;
        const pa = Math.abs(p - a);
        const pb = Math.abs(p - b);
        const pc = Math.abs(p - c);
        const pr = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
        next[i] = (xByte + pr) & 0xff;
      } else {
        throw new Error(`Unsupported PNG filter ${filter}`);
      }
    }
    prev = next;
    row = next;
  }
  const off = x * 4;
  return [row[off], row[off + 1], row[off + 2], row[off + 3]];
}

function collectFiles(relDir: string, out: string[] = []) {
  const full = path.join(root, relDir);
  if (!fs.existsSync(full)) return out;
  for (const entry of fs.readdirSync(full, { withFileTypes: true })) {
    if (['node_modules', '.next', 'android', 'ios', 'generated'].includes(entry.name)) continue;
    const rel = path.join(relDir, entry.name);
    if (entry.isDirectory()) collectFiles(rel, out);
    else out.push(rel);
  }
  return out;
}

test('official and rejected-alternative raster and ICO assets match specs', () => {
  const official = readPngHeader('brand/app-icon/bank-and-bend-app-icon.png');
  assert.equal(official.width, 1024);
  assert.equal(official.height, 1024);
  assert.equal(official.colorType, 2, 'official app icon PNG must be opaque RGB');

  const rejected = readPngHeader('brand/rejected-alternatives/rejected-close-alternative-saddle-pass-icon.png');
  assert.equal(rejected.width, 1024);
  assert.equal(rejected.height, 1024);
  assert.equal(rejected.colorType, 2, 'rejected alternative PNG must be opaque RGB');

  const mobileIcon = readPngHeader('mobile/assets/icon.png');
  assert.equal(mobileIcon.width, 1024);
  assert.equal(mobileIcon.height, 1024);
  assert.equal(mobileIcon.colorType, 2, 'mobile icon PNG must be opaque RGB');
  assert.ok(mobileIcon.buf.equals(official.buf), 'mobile/assets/icon.png must match brand/app-icon/bank-and-bend-app-icon.png');

  const adaptive = readPngHeader('mobile/assets/adaptive-icon-foreground.png');
  assert.equal(adaptive.width, 1024);
  assert.equal(adaptive.height, 1024);
  assert.equal(adaptive.colorType, 6, 'adaptive foreground PNG must be RGBA');
  for (const [x, y] of [
    [0, 0],
    [1023, 0],
    [0, 1023],
    [1023, 1023],
  ]) {
    assert.equal(readRgbaPixel(adaptive.buf, adaptive.width, x, y)[3], 0, `adaptive corner (${x},${y}) must be transparent`);
  }
  // Sample the solid fish upper body inside the adaptive safe zone.
  assert.equal(readRgbaPixel(adaptive.buf, adaptive.width, 512, 360)[3], 255, 'adaptive fish body must be opaque');

  const appleTouch = readPngHeader('public/apple-touch-icon.png');
  assert.equal(appleTouch.width, 180);
  assert.equal(appleTouch.height, 180);
  assert.equal(appleTouch.colorType, 2);

  const icon512 = readPngHeader('public/icon-512.png');
  assert.equal(icon512.width, 512);
  assert.equal(icon512.height, 512);
  assert.equal(icon512.colorType, 2);

  const ico = fs.readFileSync(path.join(root, 'public/favicon.ico'));
  assert.equal(ico.readUInt16LE(0), 0);
  assert.equal(ico.readUInt16LE(2), 1);
  const count = ico.readUInt16LE(4);
  const sizes = [];
  for (let i = 0; i < count; i++) {
    sizes.push(ico[6 + i * 16]);
  }
  assert.deepEqual(sizes.sort((a, b) => a - b), [16, 32]);
});

test('brand and favicon SVGs carry the expected palettes and structure', () => {
  const fullSvg = fs.readFileSync(path.join(root, 'brand/app-icon/bank-and-bend-app-icon.svg'), 'utf8');
  assert.match(fullSvg, /viewBox="0 0 1024 1024"/);
  assert.match(fullSvg, /<rect[^>]+fill="#0e2125"/i);
  for (const hex of ['#a86c47', '#c38b5c', '#78c4d2', '#f3efe4']) {
    assert.ok(fullSvg.toLowerCase().includes(hex), `official SVG missing ${hex}`);
  }

  const transparentSvg = fs.readFileSync(path.join(root, 'brand/app-icon/bank-and-bend-mark-transparent.svg'), 'utf8');
  assert.match(transparentSvg, /viewBox="0 0 1024 1024"/);
  assert.ok(!/<rect\b/i.test(transparentSvg), 'transparent mark SVG must not contain a background rect');
  for (const hex of ['#a86c47', '#c38b5c', '#78c4d2', '#f3efe4']) {
    assert.ok(transparentSvg.toLowerCase().includes(hex), `transparent SVG missing ${hex}`);
  }

  const rejectedSvg = fs.readFileSync(path.join(root, 'brand/rejected-alternatives/rejected-close-alternative-saddle-pass-icon.svg'), 'utf8');
  assert.match(rejectedSvg, /viewBox="0 0 1024 1024"/);
  assert.match(rejectedSvg, /<rect[^>]+fill="#122c29"/i);
  for (const hex of ['#c48c5c', '#6ac0b3', '#f3ecd9']) {
    assert.ok(rejectedSvg.toLowerCase().includes(hex), `rejected alternative SVG missing ${hex}`);
  }

  const faviconSvg = fs.readFileSync(path.join(root, 'public/favicon.svg'), 'utf8');
  assert.match(faviconSvg, /viewBox="0 0 64 64"/);
  assert.match(faviconSvg, /<rect[^>]+fill="#0e2125"/i);
  for (const hex of ['#a86c47', '#c38b5c', '#78c4d2', '#f3efe4']) {
    assert.ok(faviconSvg.toLowerCase().includes(hex), `favicon SVG missing ${hex}`);
  }
});

test('web and mobile surfaces wire the official icon with no legacy cartoon fish or rejected asset refs', () => {
  const layout = fs.readFileSync(path.join(root, 'app/layout.tsx'), 'utf8');
  assert.ok(layout.includes('/favicon.svg'));
  assert.ok(layout.includes('/favicon.ico'));
  assert.ok(layout.includes('/icon-512.png'));
  assert.ok(layout.includes('/apple-touch-icon.png'));

  const finder = fs.readFileSync(path.join(root, 'app/FishingFinder.tsx'), 'utf8');
  assert.ok(finder.includes('src="/favicon.svg"'));

  const signIn = fs.readFileSync(path.join(root, 'app/auth/sign-in/page.tsx'), 'utf8');
  assert.ok(signIn.includes('src="/favicon.svg"'));

  const privacy = fs.readFileSync(path.join(root, 'app/privacy/page.tsx'), 'utf8');
  assert.ok(privacy.includes('src="/favicon.svg"'));

  const appConfig = fs.readFileSync(path.join(root, 'mobile/app.config.js'), 'utf8');
  assert.ok(appConfig.includes("icon: './assets/icon.png'"));
  assert.ok(appConfig.includes("foregroundImage: './assets/adaptive-icon-foreground.png'"));
  assert.ok(appConfig.includes("backgroundColor: '#0E2125'"));

  const exploreIcons = fs.readFileSync(path.join(root, 'mobile/src/ExploreIcons.tsx'), 'utf8');
  for (const hex of ['#0e2125', '#a86c47', '#c38b5c', '#78c4d2', '#f3efe4']) {
    assert.ok(exploreIcons.toLowerCase().includes(hex), `ExploreIcons Logo missing ${hex}`);
  }
  assert.ok(!exploreIcons.includes('M12 35c8-17'));
  assert.ok(!exploreIcons.includes('#e7efb7'));

  const runtimeFiles = [
    ...collectFiles('app'),
    ...collectFiles('public'),
    ...collectFiles('lib'),
    ...collectFiles('mobile'),
  ].filter((rel) => /\.(?:ts|tsx|js|jsx|css|svg|json|md)$/.test(rel));

  for (const rel of runtimeFiles) {
    const text = fs.readFileSync(path.join(root, rel), 'utf8');
    assert.ok(!text.includes('M12 35c8-17'), `Legacy cartoon fish path left in ${rel}`);
    assert.ok(!/rejected-alternatives|saddle-pass/i.test(text), `Runtime file references rejected alternative: ${rel}`);
  }
});

type Point = [number, number];

function parsePathCommands(d: string) {
  const tokens = d.match(/[MLCZ]|-?\d+(?:\.\d+)?/g) ?? [];
  const lineSegments: Array<{ from: Point; to: Point }> = [];
  const cubicSegments: Array<{ from: Point; c1: Point; c2: Point; to: Point }> = [];
  const allY: number[] = [];
  let i = 0;
  let cur: Point = [0, 0];
  let start: Point = [0, 0];
  while (i < tokens.length) {
    const cmd = tokens[i];
    if (cmd === 'M') {
      cur = [Number(tokens[i + 1]), Number(tokens[i + 2])];
      start = cur;
      allY.push(cur[1]);
      i += 3;
    } else if (cmd === 'L') {
      const to: Point = [Number(tokens[i + 1]), Number(tokens[i + 2])];
      lineSegments.push({ from: cur, to });
      allY.push(to[1]);
      cur = to;
      i += 3;
    } else if (cmd === 'C') {
      const c1: Point = [Number(tokens[i + 1]), Number(tokens[i + 2])];
      const c2: Point = [Number(tokens[i + 3]), Number(tokens[i + 4])];
      const to: Point = [Number(tokens[i + 5]), Number(tokens[i + 6])];
      cubicSegments.push({ from: cur, c1, c2, to });
      allY.push(c1[1], c2[1], to[1]);
      cur = to;
      i += 7;
    } else if (cmd === 'Z') {
      if (Math.hypot(start[0] - cur[0], start[1] - cur[1]) > 1e-6) {
        lineSegments.push({ from: cur, to: start });
      }
      cur = start;
      i += 1;
    } else {
      throw new Error(`Unexpected SVG path token: ${cmd}`);
    }
  }
  return { lineSegments, cubicSegments, allY };
}

function extractSvgPaths(source: string, tagName: 'path' | 'Path') {
  const tagPattern = new RegExp(`<${tagName}\\b([^>]*)/?>`, 'g');
  const results: Array<{ d: string; fill: string }> = [];
  let match: RegExpExecArray | null;
  while ((match = tagPattern.exec(source)) !== null) {
    const attrs = match[1];
    const dMatch = attrs.match(/\bd="([^"]+)"/);
    const fillMatch = attrs.match(/\bfill="([^"]+)"/);
    if (!dMatch || !fillMatch) {
      throw new Error(`<${tagName}> element missing d or fill attribute: ${attrs}`);
    }
    results.push({ d: dMatch[1], fill: fillMatch[1].toLowerCase() });
  }
  return results;
}

test('SVG paths have chord-bounded Bezier handles, forward tangents, flat crop edges, and web-mobile parity', () => {
  const svgSpecs: Array<{
    label: string;
    viewBox: number;
    expectedCount: number;
    riverFill: string;
    paths: Array<{ d: string; fill: string }>;
  }> = [
    {
      label: 'brand/app-icon/bank-and-bend-app-icon.svg',
      viewBox: 1024,
      expectedCount: 4,
      riverFill: '#78c4d2',
      paths: extractSvgPaths(
        fs.readFileSync(path.join(root, 'brand/app-icon/bank-and-bend-app-icon.svg'), 'utf8'),
        'path',
      ),
    },
    {
      label: 'brand/app-icon/bank-and-bend-mark-transparent.svg',
      viewBox: 1024,
      expectedCount: 4,
      riverFill: '#78c4d2',
      paths: extractSvgPaths(
        fs.readFileSync(path.join(root, 'brand/app-icon/bank-and-bend-mark-transparent.svg'), 'utf8'),
        'path',
      ),
    },
    {
      label: 'brand/rejected-alternatives/rejected-close-alternative-saddle-pass-icon.svg',
      viewBox: 1024,
      expectedCount: 3,
      riverFill: '#6ac0b3',
      paths: extractSvgPaths(
        fs.readFileSync(path.join(root, 'brand/rejected-alternatives/rejected-close-alternative-saddle-pass-icon.svg'), 'utf8'),
        'path',
      ),
    },
    {
      label: 'public/favicon.svg',
      viewBox: 64,
      expectedCount: 4,
      riverFill: '#78c4d2',
      paths: extractSvgPaths(
        fs.readFileSync(path.join(root, 'public/favicon.svg'), 'utf8'),
        'path',
      ),
    },
  ];

  const exploreIcons = fs.readFileSync(path.join(root, 'mobile/src/ExploreIcons.tsx'), 'utf8');
  const logoMatch = exploreIcons.match(/export function Logo\([\s\S]*?<Svg[^>]*>([\s\S]*?)<\/Svg>/);
  assert.ok(logoMatch, 'Could not locate Logo() SVG inside mobile/src/ExploreIcons.tsx');
  const mobilePaths = extractSvgPaths(logoMatch[1], 'Path');
  svgSpecs.push({
    label: 'mobile/src/ExploreIcons.tsx Logo()',
    viewBox: 64,
    expectedCount: 4,
    riverFill: '#78c4d2',
    paths: mobilePaths,
  });

  const faviconSpec = svgSpecs.find((s) => s.label === 'public/favicon.svg')!;
  assert.deepEqual(
    mobilePaths,
    faviconSpec.paths,
    'mobile/src/ExploreIcons.tsx Logo() paths must match public/favicon.svg identically',
  );

  for (const spec of svgSpecs) {
    assert.equal(spec.paths.length, spec.expectedCount, `${spec.label} path count mismatch`);
    let checkedRiver = false;
    for (const p of spec.paths) {
      const parsed = parsePathCommands(p.d);
      assert.ok(parsed.cubicSegments.length > 0, `${spec.label} (${p.fill}) has no cubic segments`);
      for (const seg of parsed.cubicSegments) {
        const dx = seg.to[0] - seg.from[0];
        const dy = seg.to[1] - seg.from[1];
        const chord = Math.hypot(dx, dy);
        assert.ok(chord > 0, `${spec.label} (${p.fill}) contains a zero-length cubic chord`);
        const h1 = Math.hypot(seg.c1[0] - seg.from[0], seg.c1[1] - seg.from[1]);
        const h2 = Math.hypot(seg.to[0] - seg.c2[0], seg.to[1] - seg.c2[1]);
        assert.ok(
          h1 <= 0.45 * chord,
          `${spec.label} (${p.fill}) outgoing handle ${h1.toFixed(3)} exceeds 0.45 * chord ${chord.toFixed(3)}`,
        );
        assert.ok(
          h2 <= 0.45 * chord,
          `${spec.label} (${p.fill}) incoming handle ${h2.toFixed(3)} exceeds 0.45 * chord ${chord.toFixed(3)}`,
        );
        const dot1 = (seg.c1[0] - seg.from[0]) * dx + (seg.c1[1] - seg.from[1]) * dy;
        const dot2 = (seg.to[0] - seg.c2[0]) * dx + (seg.to[1] - seg.c2[1]) * dy;
        assert.ok(dot1 > 0, `${spec.label} (${p.fill}) outgoing handle reverses tangent`);
        assert.ok(dot2 > 0, `${spec.label} (${p.fill}) incoming handle reverses tangent`);
      }

      if (p.fill === spec.riverFill) {
        checkedRiver = true;
        const maxY = Math.max(...parsed.allY);
        const flatBottom = parsed.lineSegments.find(
          (seg) =>
            Math.abs(seg.to[1] - seg.from[1]) <= 0.02 &&
            Math.abs(seg.to[0] - seg.from[0]) > spec.viewBox * 0.25 &&
            Math.abs(seg.from[1] - maxY) <= 0.02,
        );
        assert.ok(
          flatBottom,
          `${spec.label} river path (${p.fill}) is missing a horizontal straight baseline at maxY=${maxY}`,
        );
        for (const y of parsed.allY) {
          assert.ok(y <= flatBottom.from[1] + 0.02, `${spec.label} river path dips below its flat baseline`);
        }
      }

      if (p.fill === '#a86c47' || p.fill === '#c38b5c') {
        const allX = [
          ...parsed.lineSegments.flatMap((s) => [s.from[0], s.to[0]]),
          ...parsed.cubicSegments.flatMap((s) => [s.from[0], s.c1[0], s.c2[0], s.to[0]]),
        ];
        const edgeX = p.fill === '#a86c47' ? Math.min(...allX) : Math.max(...allX);
        const verticalCut = parsed.lineSegments.find(
          (seg) =>
            Math.abs(seg.to[0] - seg.from[0]) <= 0.02 &&
            Math.abs(seg.to[1] - seg.from[1]) > spec.viewBox * 0.2 &&
            Math.abs(seg.from[0] - edgeX) <= 0.02,
        );
        assert.ok(
          verticalCut,
          `${spec.label} (${p.fill}) is missing a straight vertical crop edge at x=${edgeX}`,
        );
      }
    }
    assert.ok(checkedRiver, `${spec.label} is missing river path ${spec.riverFill}`);
  }
});
