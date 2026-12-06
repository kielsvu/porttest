'use client';

import { forwardRef, useEffect, useImperativeHandle, useRef } from 'react';

export type CoverLayout = 'window' | 'split' | 'tilted';
export type CoverTheme = 'dark' | 'light' | 'accent';
export type AccentStyle = 'stage' | 'frame' | 'word' | 'none';

export interface LaunchCoverProps {
  screenshot?: string;
  title: string;
  subtitle?: string;
  layout?: CoverLayout;
  accentStyle?: AccentStyle;
  theme?: CoverTheme;
  accent?: string;
  width?: number;
  height?: number;
  fontFamily?: string;
  className?: string;
}

export interface LaunchCoverHandle {
  toBlob: () => Promise<Blob | null>;
  download: (fileName?: string) => Promise<void>;
}

type Palette = { bg: string; bgEdge: string; text: string; sub: string; frame: string; rim: string; shadow: string };

const luminance = (hex: string) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const channel = (v: number) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
  };
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
};

const shade = (hex: string, amount: number) => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  const f = (v: number) =>
    Math.round(Math.min(255, Math.max(0, amount < 0 ? v * (1 + amount) : v + (255 - v) * amount)));
  return `rgb(${f((n >> 16) & 255)}, ${f((n >> 8) & 255)}, ${f(n & 255)})`;
};

const paletteOf = (theme: CoverTheme, accent: string): Palette => {
  if (theme === 'light') {
    return {
      bg: '#f4f4f6',
      bgEdge: '#ececf0',
      text: '#18181b',
      sub: 'rgba(24, 24, 27, 0.56)',
      frame: '#ffffff',
      rim: 'rgba(24, 24, 27, 0.08)',
      shadow: 'rgba(24, 24, 27, 0.16)'
    };
  }
  if (theme === 'accent') {
    const darkText = luminance(accent) > 0.45;
    return {
      bg: accent,
      bgEdge: shade(accent, -0.16),
      text: darkText ? '#141216' : '#ffffff',
      sub: darkText ? 'rgba(20, 18, 22, 0.62)' : 'rgba(255, 255, 255, 0.72)',
      frame: darkText ? '#ffffff' : shade(accent, -0.55),
      rim: darkText ? 'rgba(20, 18, 22, 0.1)' : 'rgba(255, 255, 255, 0.16)',
      shadow: 'rgba(0, 0, 0, 0.32)'
    };
  }
  return {
    bg: '#0e0c12',
    bgEdge: '#16131b',
    text: '#ffffff',
    sub: 'rgba(255, 255, 255, 0.56)',
    frame: '#1b1821',
    rim: 'rgba(255, 255, 255, 0.09)',
    shadow: 'rgba(0, 0, 0, 0.6)'
  };
};

const loadImage = (src: string) =>
  new Promise<HTMLImageElement | null>(resolve => {
    const image = new Image();
    image.crossOrigin = 'anonymous';
    image.onload = () => resolve(image);
    image.onerror = () => resolve(null);
    image.src = src;
  });

const wrap = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) => {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = '';
  words.forEach(word => {
    const next = line ? `${line} ${word}` : word;
    if (ctx.measureText(next).width > maxWidth && line) {
      lines.push(line);
      line = word;
    } else {
      line = next;
    }
  });
  if (line) lines.push(line);
  if (lines.length > maxLines) {
    const kept = lines.slice(0, maxLines);
    let last = kept[maxLines - 1];
    while (ctx.measureText(`${last}…`).width > maxWidth && last.length > 1) last = last.slice(0, -1);
    kept[maxLines - 1] = `${last.trimEnd()}…`;
    return kept;
  }
  return lines;
};

const balance = (ctx: CanvasRenderingContext2D, text: string, maxWidth: number, maxLines: number) => {
  const greedy = wrap(ctx, text, maxWidth, maxLines);
  if (greedy.length < 2 || greedy[greedy.length - 1].endsWith('…')) return greedy;
  let lo = maxWidth * 0.4;
  let hi = maxWidth;
  for (let i = 0; i < 18; i++) {
    const mid = (lo + hi) / 2;
    const lines = wrap(ctx, text, mid, 99);
    if (lines.length <= greedy.length) hi = mid;
    else lo = mid;
  }
  return wrap(ctx, text, hi, maxLines);
};

const setFont = (ctx: CanvasRenderingContext2D, size: number, family: string, tracking: number) => {
  ctx.font = `500 ${size}px ${family}`;
  if ('letterSpacing' in ctx)
    (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${(size * tracking).toFixed(2)}px`;
};

const drawShot = (
  ctx: CanvasRenderingContext2D,
  image: HTMLImageElement | null,
  x: number,
  y: number,
  w: number,
  h: number,
  radius: number,
  palette: Palette,
  scale: number
) => {
  const pad = Math.max(4, 7 * scale);
  ctx.save();
  ctx.shadowColor = palette.shadow;
  ctx.shadowBlur = 60 * scale;
  ctx.shadowOffsetY = 24 * scale;
  ctx.fillStyle = palette.frame;
  ctx.beginPath();
  ctx.roundRect(x, y, w, h, radius);
  ctx.fill();
  ctx.restore();
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, radius);
  ctx.strokeStyle = palette.rim;
  ctx.lineWidth = 1;
  ctx.stroke();
  ctx.restore();
  const ix = x + pad;
  const iy = y + pad;
  const iw = w - pad * 2;
  const ih = h - pad * 2;
  ctx.save();
  ctx.beginPath();
  ctx.roundRect(ix, iy, iw, ih, Math.max(2, radius - pad));
  ctx.clip();
  if (image) {
    const s = iw / image.naturalWidth;
    ctx.drawImage(image, ix, iy, iw, image.naturalHeight * s);
  } else {
    ctx.fillStyle = palette.bgEdge;
    ctx.fillRect(ix, iy, iw, ih);
  }
  ctx.restore();
};

const STAGE_FRAG = `
precision highp float;
uniform vec2 uRes;
uniform vec3 uBase;
uniform vec3 uMid;
uniform vec3 uHigh;
uniform float uGrain;
float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
}
float fbm(vec2 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise(p);
    p = p * 2.03 + vec2(1.7, 9.2);
    a *= 0.5;
  }
  return v;
}
void main() {
  vec2 uv = gl_FragCoord.xy / uRes;
  vec2 p = (gl_FragCoord.xy - 0.5 * uRes) / max(uRes.x, uRes.y) * 1.6;
  vec2 q = vec2(fbm(p * 1.2 + 3.1), fbm(p * 1.2 + vec2(5.2, 1.3)));
  float r = fbm(p * 0.9 + q * 1.7);
  float wave = p.x * 0.85 - p.y * 0.6 + r * 1.5;
  float band = sin(wave * 4.6);
  float fold = smoothstep(-0.35, 1.0, band);
  float crest = pow(max(0.0, sin(wave * 4.6 + 0.55)), 7.0);
  float light = smoothstep(-0.35, 0.95, uv.y * 0.55 + uv.x * 0.25 + (r - 0.5) * 0.8);
  vec3 col = mix(uBase, uMid, fold * (0.25 + 0.75 * light));
  col = mix(col, uHigh, crest * light * 0.75);
  col += (hash(gl_FragCoord.xy + 0.37) - 0.5) * uGrain;
  gl_FragColor = vec4(col, 1.0);
}
`;

let stageGl: { canvas: HTMLCanvasElement; gl: WebGLRenderingContext; program: WebGLProgram } | null = null;
const stageCache = new Map<string, HTMLCanvasElement>();

const hexRgb = (hex: string): [number, number, number] => {
  const n = parseInt(hex.replace('#', '').slice(0, 6), 16);
  return [((n >> 16) & 255) / 255, ((n >> 8) & 255) / 255, (n & 255) / 255];
};

const mixRgb = (a: [number, number, number], b: [number, number, number], t: number): [number, number, number] => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
];

const stageTexture = (w: number, h: number, accent: string, theme: CoverTheme) => {
  const width = Math.max(2, Math.round(w));
  const height = Math.max(2, Math.round(h));
  const key = `${width}x${height}|${accent}|${theme}`;
  const cached = stageCache.get(key);
  if (cached) return cached;
  if (!stageGl) {
    const canvas = document.createElement('canvas');
    const gl = canvas.getContext('webgl', { preserveDrawingBuffer: true, antialias: false });
    if (!gl) return null;
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return shader;
    };
    const program = gl.createProgram()!;
    gl.attachShader(
      program,
      compile(gl.VERTEX_SHADER, 'attribute vec2 a; void main() { gl_Position = vec4(a, 0.0, 1.0); }')
    );
    gl.attachShader(program, compile(gl.FRAGMENT_SHADER, STAGE_FRAG));
    gl.linkProgram(program);
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
    gl.useProgram(program);
    const buffer = gl.createBuffer();
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(program, 'a');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    stageGl = { canvas, gl, program };
  }
  const { canvas, gl, program } = stageGl;
  canvas.width = width;
  canvas.height = height;
  gl.viewport(0, 0, width, height);
  const a = hexRgb(accent);
  const dark: [number, number, number] = [0.055, 0.047, 0.07];
  const white: [number, number, number] = [1, 1, 1];
  let base = mixRgb(dark, a, 0.16);
  let mid = mixRgb(dark, a, 0.72);
  let high = mixRgb(a, white, 0.45);
  if (theme === 'light') {
    base = mixRgb(white, a, 0.14);
    mid = mixRgb(white, a, 0.55);
    high = mixRgb(white, a, 0.08);
  } else if (theme === 'accent') {
    base = mixRgb(a, [0, 0, 0], 0.42);
    mid = mixRgb(a, [0, 0, 0], 0.12);
    high = mixRgb(a, white, 0.4);
  }
  gl.uniform2f(gl.getUniformLocation(program, 'uRes'), width, height);
  gl.uniform3fv(gl.getUniformLocation(program, 'uBase'), base);
  gl.uniform3fv(gl.getUniformLocation(program, 'uMid'), mid);
  gl.uniform3fv(gl.getUniformLocation(program, 'uHigh'), high);
  gl.uniform1f(gl.getUniformLocation(program, 'uGrain'), theme === 'light' ? 0.03 : 0.045);
  gl.drawArrays(gl.TRIANGLES, 0, 3);
  const out = document.createElement('canvas');
  out.width = width;
  out.height = height;
  out.getContext('2d')?.drawImage(canvas, 0, 0);
  if (stageCache.size > 12) stageCache.delete(stageCache.keys().next().value as string);
  stageCache.set(key, out);
  return out;
};

const render = (
  canvas: HTMLCanvasElement,
  image: HTMLImageElement | null,
  props: Required<Omit<LaunchCoverProps, 'screenshot' | 'className'>>
) => {
  const { width: W, height: H, layout, theme, accent, title, subtitle, fontFamily, accentStyle } = props;
  canvas.width = W;
  canvas.height = H;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
  const base = paletteOf(theme, accent);
  const palette =
    accentStyle === 'frame' && theme !== 'accent'
      ? {
          ...base,
          frame: theme === 'light' ? shade(accent, 0.55) : shade(accent, -0.45),
          rim: theme === 'light' ? shade(accent, 0.2) : shade(accent, -0.1)
        }
      : base;
  const stage = (x: number, y: number, w: number, h: number, r: number, clamp = true) => {
    if (accentStyle !== 'stage') return;
    const vw = clamp ? Math.min(W, x + w) - x : w;
    const vh = clamp ? Math.min(H, y + h) - y : h;
    const texture = stageTexture(vw, vh, accent, theme);
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x, y, w, h, r);
    ctx.clip();
    if (texture) ctx.drawImage(texture, x, y, vw, vh);
    else {
      ctx.fillStyle = accent;
      ctx.fillRect(x, y, vw, vh);
    }
    ctx.restore();
    ctx.save();
    ctx.beginPath();
    ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, r);
    ctx.strokeStyle = theme === 'light' ? 'rgba(24, 24, 27, 0.06)' : 'rgba(255, 255, 255, 0.07)';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();
  };
  const unit = Math.min(W / 1280, H / 640);
  const bg = ctx.createLinearGradient(0, 0, 0, H);
  bg.addColorStop(0, palette.bg);
  bg.addColorStop(1, palette.bgEdge);
  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, W, H);
  const ratio = image ? image.naturalHeight / image.naturalWidth : 0.625;

  const fitTitle = (size: number, maxWidth: number, maxLines: number) => {
    let current = size;
    while (current > size * 0.8) {
      setFont(ctx, current, fontFamily, -0.035);
      if (wrap(ctx, title, maxWidth, 99).length <= maxLines) break;
      current -= size * 0.04;
    }
    return current;
  };

  const measureText = (maxWidth: number, baseSize: number, maxLines: number) => {
    const titleSize = fitTitle(baseSize, maxWidth, maxLines);
    setFont(ctx, titleSize, fontFamily, -0.035);
    const lines = balance(ctx, title, maxWidth, maxLines);
    const subSize = Math.max(14 * unit, titleSize * 0.36);
    let subLines: string[] = [];
    if (subtitle) {
      setFont(ctx, subSize, fontFamily, -0.01);
      subLines = balance(ctx, subtitle, Math.min(maxWidth, subSize * 34), 2);
    }
    const lead = titleSize * 1.04;
    const subLead = subSize * 1.42;
    const cap = titleSize * 0.72;
    const titleBlock = cap + (lines.length - 1) * lead;
    const gap = subLines.length ? titleSize * 0.42 : 0;
    const subBlock = subLines.length ? subSize * 0.74 + (subLines.length - 1) * subLead : 0;
    return { titleSize, lines, subSize, subLines, cap, gap, lead, subLead, height: titleBlock + gap + subBlock };
  };

  const drawText = (
    x: number,
    centerY: number,
    maxWidth: number,
    align: CanvasTextAlign,
    baseSize: number,
    maxLines = 2
  ) => {
    const block = measureText(maxWidth, baseSize, maxLines);
    let baseline = centerY - block.height / 2 + block.cap;
    ctx.textAlign = align;
    ctx.textBaseline = 'alphabetic';
    setFont(ctx, block.titleSize, fontFamily, -0.035);
    ctx.fillStyle = palette.text;
    const wordColor = accentStyle === 'word' && theme !== 'accent' ? accent : null;
    block.lines.forEach((line, i) => {
      const y = baseline + i * block.lead;
      if (!wordColor || i !== block.lines.length - 1 || !line.includes(' ')) {
        if (wordColor && i === block.lines.length - 1) ctx.fillStyle = wordColor;
        ctx.fillText(line, x, y);
        ctx.fillStyle = palette.text;
        return;
      }
      const cut = line.lastIndexOf(' ');
      const head = line.slice(0, cut + 1);
      const tail = line.slice(cut + 1);
      const headWidth = ctx.measureText(head).width;
      const full = ctx.measureText(line).width;
      const startX = align === 'center' ? x - full / 2 : x;
      ctx.textAlign = 'left';
      ctx.fillText(head, startX, y);
      ctx.fillStyle = wordColor;
      ctx.fillText(tail, startX + headWidth, y);
      ctx.fillStyle = palette.text;
      ctx.textAlign = align;
    });
    baseline += (block.lines.length - 1) * block.lead;
    if (block.subLines.length) {
      baseline += block.gap + block.subSize * 0.74;
      setFont(ctx, block.subSize, fontFamily, -0.01);
      ctx.fillStyle = palette.sub;
      block.subLines.forEach((line, i) => ctx.fillText(line, x, baseline + i * block.subLead));
    }
    return block;
  };

  const staged = accentStyle === 'stage';
  const gap = 26 * unit;
  if (layout === 'window') {
    const titleSize = 60 * unit;
    const block = measureText(W * 0.8, titleSize, 2);
    const pad = 52 * unit;
    const top = Math.max(pad * 2 + block.height, H * 0.42);
    drawText(W / 2, (staged ? top - gap : top) / 2, W * 0.8, 'center', titleSize);
    const w = staged ? W * 0.76 : W * 0.78;
    const r = 18 * unit;
    const h = Math.max(w * ratio, H - top + 40 * unit);
    stage((W - w) / 2 - gap, top - gap, w + gap * 2, h + gap * 2, r + gap);
    drawShot(ctx, image, (W - w) / 2, top, w, h, r, palette, unit);
  } else if (layout === 'split') {
    const column = W * (staged ? 0.37 : 0.4);
    const twoLines = !measureText(column, 50 * unit, 2).lines.some(line => line.endsWith('…'));
    drawText(W * 0.07, H / 2, column, 'left', 50 * unit, twoLines ? 2 : 3);
    const r = 18 * unit;
    const h = staged ? H * 0.74 : H * 0.78;
    const w = Math.max(h / ratio, W * 0.6);
    const x = staged ? W * 0.5 : W * 0.52;
    const y = (H - h) / 2;
    stage(x - gap, y - gap, w + gap * 2, h + gap * 2, r + gap);
    drawShot(ctx, image, x, y, w, h, r, palette, unit);
  } else {
    const titleSize = 50 * unit;
    const block = measureText(W * 0.46, titleSize, 2);
    const textCenter = Math.max(H * 0.28, 60 * unit + block.height / 2);
    drawText(W * 0.07, textCenter, W * 0.46, 'left', titleSize);
    ctx.save();
    ctx.translate(W * 0.58, H * 0.66);
    ctx.rotate((-8 * Math.PI) / 180);
    const w = W * 0.82;
    const r = 20 * unit;
    const x = -w * 0.32;
    const y = -H * 0.2;
    stage(x - gap, y - gap, w + gap * 2, w * ratio + gap * 2, r + gap, false);
    drawShot(ctx, image, x, y, w, w * ratio, r, palette, unit);
    ctx.restore();
  }
};

const LaunchCover = forwardRef<LaunchCoverHandle, LaunchCoverProps>(
  (
    {
      screenshot,
      title,
      subtitle = '',
      layout = 'window',
      accentStyle = 'stage',
      theme = 'dark',
      accent = '#a855f7',
      width = 1280,
      height = 640,
      fontFamily = "Geist, 'Inter', system-ui, sans-serif",
      className = ''
    },
    ref
  ) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const imageRef = useRef<{ src?: string; image: HTMLImageElement | null }>({ image: null });
    const paint = useRef<() => void>(() => {});

    paint.current = () => {
      const canvas = canvasRef.current;
      if (!canvas) return;
      render(canvas, imageRef.current.image, {
        title,
        subtitle,
        layout,
        accentStyle,
        theme,
        accent,
        width,
        height,
        fontFamily
      });
    };

    useEffect(() => {
      let active = true;
      const run = async () => {
        if (screenshot !== imageRef.current.src) {
          const image = screenshot ? await loadImage(screenshot) : null;
          if (!active) return;
          imageRef.current = { src: screenshot, image };
        }
        if (document.fonts?.ready) await document.fonts.ready;
        if (active) paint.current();
      };
      run();
      return () => {
        active = false;
      };
    }, [screenshot, title, subtitle, layout, accentStyle, theme, accent, width, height, fontFamily]);

    useImperativeHandle(ref, () => ({
      toBlob: () =>
        new Promise(resolve => {
          paint.current();
          canvasRef.current?.toBlob(resolve, 'image/png');
        }),
      download: async (fileName = 'launch-cover.png') => {
        paint.current();
        const blob = await new Promise<Blob | null>(resolve => canvasRef.current?.toBlob(resolve, 'image/png'));
        if (!blob) return;
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = fileName;
        link.click();
        window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      }
    }));

    return (
      <canvas
        ref={canvasRef}
        className={`block h-auto w-full ${className}`.trim()}
        style={{ aspectRatio: `${width} / ${height}` }}
        role="img"
        aria-label={title}
      />
    );
  }
);

LaunchCover.displayName = 'LaunchCover';

export default LaunchCover;
