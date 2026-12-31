/* global console */
import { Buffer } from "node:buffer";
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { deflateSync } from "node:zlib";

function crc32(buf) {
  let c = 0xffffffff;
  for (let i = 0; i < buf.length; i++) {
    c ^= buf[i];
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
  }
  return (c ^ 0xffffffff) >>> 0;
}

function makeChunk(type, data) {
  const typeBuf = Buffer.from(type, "ascii");
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length, 0);
  const body = Buffer.concat([typeBuf, data]);
  const crcBuf = Buffer.alloc(4);
  crcBuf.writeUInt32BE(crc32(body), 0);
  return Buffer.concat([len, body, crcBuf]);
}

function encodePng(width, height, rgba) {
  const raw = Buffer.alloc(height * (1 + width * 4));
  for (let y = 0; y < height; y++) {
    const rowStart = y * (1 + width * 4);
    raw[rowStart] = 0;
    rgba.copy(raw, rowStart + 1, y * width * 4, (y + 1) * width * 4);
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(width, 0);
  ihdr.writeUInt32BE(height, 4);
  ihdr[8] = 8;
  ihdr[9] = 6;
  const compressed = deflateSync(raw, { level: 9 });
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    makeChunk("IHDR", ihdr),
    makeChunk("IDAT", compressed),
    makeChunk("IEND", Buffer.alloc(0)),
  ]);
}

function wrapMultiPngIco(entries) {
  const header = Buffer.alloc(6);
  header.writeUInt16LE(0, 0);
  header.writeUInt16LE(1, 2);
  header.writeUInt16LE(entries.length, 4);

  const dirList = [];
  let offset = 6 + entries.length * 16;
  for (const { size, png } of entries) {
    const dir = Buffer.alloc(16);
    dir[0] = size >= 256 ? 0 : size;
    dir[1] = size >= 256 ? 0 : size;
    dir[2] = 0;
    dir[3] = 0;
    dir.writeUInt16LE(1, 4);
    dir.writeUInt16LE(32, 6);
    dir.writeUInt32LE(png.length, 8);
    dir.writeUInt32LE(offset, 12);
    dirList.push(dir);
    offset += png.length;
  }

  return Buffer.concat([header, ...dirList, ...entries.map((e) => e.png)]);
}

function clamp01(v) {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function lerp(a, b, t) {
  return a + (b - a) * clamp01(t);
}

function smoothstep(edge0, edge1, x) {
  const t = clamp01((x - edge0) / (edge1 - edge0));
  return t * t * (3 - 2 * t);
}

function distSegment(px, py, ax, ay, bx, by) {
  const vx = bx - ax;
  const vy = by - ay;
  const wx = px - ax;
  const wy = py - ay;
  const lenSq = vx * vx + vy * vy;
  const t = lenSq > 0 ? clamp01((wx * vx + wy * vy) / lenSq) : 0;
  return Math.hypot(px - (ax + t * vx), py - (ay + t * vy));
}

/**
 * Exact SDF distance to a circular arc with rounded caps.
 * Arc runs from startAngle -> startAngle + sweepAngle (0..2PI).
 */
function distCircularArc(px, py, cx, cy, radius, startAngle, sweepAngle) {
  const dx = px - cx;
  const dy = py - cy;
  let rel = Math.atan2(dy, dx) - startAngle;
  while (rel < 0) rel += Math.PI * 2;
  while (rel >= Math.PI * 2) rel -= Math.PI * 2;

  if (rel <= sweepAngle) {
    return Math.abs(Math.hypot(dx, dy) - radius);
  }
  const ax = cx + radius * Math.cos(startAngle);
  const ay = cy + radius * Math.sin(startAngle);
  const bx = cx + radius * Math.cos(startAngle + sweepAngle);
  const by = cy + radius * Math.sin(startAngle + sweepAngle);
  return Math.min(Math.hypot(px - ax, py - ay), Math.hypot(px - bx, py - by));
}

function drawIcon(size) {
  const rgba = Buffer.alloc(size * size * 4);
  const half = size / 2;
  const margin = size * 0.035;
  const rCorner = size * 0.25;
  const pxScale = 1 / size;

  const cx = 30 / 64;
  const cy = 30 / 64;
  const qRadius = 14.5 / 64;
  const strokeHalf = 2.7 / 64;
  const aStart = 0.3;
  const aEnd = Math.PI * 2 - 0.82;
  const sweep = aEnd - aStart;

  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const idx = (y * size + x) * 4;
      const sx = x + 0.5;
      const sy = y + 0.5;

      const qx = Math.abs(sx - half) - (half - margin - rCorner);
      const qy = Math.abs(sy - half) - (half - margin - rCorner);
      const outside =
        Math.hypot(Math.max(qx, 0), Math.max(qy, 0)) + Math.min(Math.max(qx, qy), 0) - rCorner;

      const tileAlpha = smoothstep(0.9, -0.9, outside);
      if (tileAlpha <= 0) {
        rgba[idx + 3] = 0;
        continue;
      }

      const u = sx / size;
      const v = sy / size;

      const rad = Math.hypot(u - 0.35, v - 0.28) / 0.78;
      let r = lerp(22, 9, rad);
      let g = lerp(32, 13, rad);
      let b = lerp(51, 22, rad);

      const rimFactor =
        smoothstep(-size * 0.035, -size * 0.015, outside) * smoothstep(0.9, -0.4, outside);
      const diagT = (u + v) * 0.5;
      const rimR = diagT < 0.5 ? lerp(56, 30, diagT * 2) : lerp(30, 16, (diagT - 0.5) * 2);
      const rimG = diagT < 0.5 ? lerp(189, 41, diagT * 2) : lerp(41, 185, (diagT - 0.5) * 2);
      const rimB = diagT < 0.5 ? lerp(248, 59, diagT * 2) : lerp(59, 129, (diagT - 0.5) * 2);
      r = lerp(r, rimR, rimFactor * 0.75);
      g = lerp(g, rimG, rimFactor * 0.75);
      b = lerp(b, rimB, rimFactor * 0.75);

      const glow = Math.exp(-Math.pow(Math.hypot(u - 0.47, v - 0.47) * 2.6, 2));
      r = lerp(r, 20, glow * 0.26);
      g = lerp(g, 92, glow * 0.26);
      b = lerp(b, 108, glow * 0.26);

      const distArc = distCircularArc(u, v, cx, cy, qRadius, aStart, sweep);
      const distTail = distSegment(u, v, 36.2 / 64, 36.2 / 64, 48.5 / 64, 48.5 / 64);
      const distQ = Math.min(distArc, distTail) - strokeHalf;
      const qAlpha = smoothstep(pxScale * 1.1, -pxScale * 1.1, distQ);

      const qGradT = clamp01((u - 0.15 + (v - 0.15)) / 1.3);
      r = lerp(r, lerp(34, 52, qGradT), qAlpha);
      g = lerp(g, lerp(211, 211, qGradT), qAlpha);
      b = lerp(b, lerp(238, 153, qGradT), qAlpha);

      const distDot = Math.hypot(u - cx, v - cy) - 4.0 / 64;
      const dotAlpha = smoothstep(pxScale * 1.1, -pxScale * 1.1, distDot) * 0.92;
      r = lerp(r, 145, dotAlpha);
      g = lerp(g, 242, dotAlpha);
      b = lerp(b, 224, dotAlpha);

      const sxStar = Math.abs(u - 46.8 / 64);
      const syStar = Math.abs(v - 17.6 / 64);
      const starRadius = 5.8 / 64;
      const starVal = Math.pow(sxStar / starRadius, 0.56) + Math.pow(syStar / starRadius, 0.56) - 1;
      const starAlpha = smoothstep(0.14, -0.14, starVal);
      r = lerp(r, 165, starAlpha);
      g = lerp(g, 243, starAlpha);
      b = lerp(b, 252, starAlpha);

      rgba[idx] = Math.round(clamp01(r / 255) * 255);
      rgba[idx + 1] = Math.round(clamp01(g / 255) * 255);
      rgba[idx + 2] = Math.round(clamp01(b / 255) * 255);
      rgba[idx + 3] = Math.round(tileAlpha * 255);
    }
  }
  return encodePng(size, size, rgba);
}

const png256 = drawIcon(256);
const icoMulti = wrapMultiPngIco([
  { size: 256, png: png256 },
  { size: 64, png: drawIcon(64) },
  { size: 48, png: drawIcon(48) },
  { size: 32, png: drawIcon(32) },
  { size: 16, png: drawIcon(16) },
]);

const REPO_ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "..");

for (const outPath of ["apps/desktop/build/icon.png", "apps/desktop/build/icon.ico"]) {
  const fullOut = join(REPO_ROOT, outPath);
  mkdirSync(dirname(fullOut), { recursive: true });
  writeFileSync(fullOut, outPath.endsWith(".ico") ? icoMulti : png256);
  console.log("Generated", outPath);
}
