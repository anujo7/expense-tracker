import { useEffect, useRef, useState, type PointerEvent, type RefObject } from 'react'
import { AdditiveBlending, BufferAttribute, BufferGeometry, Color, OrthographicCamera, Points, Scene, ShaderMaterial, Vector2, WebGLRenderer } from 'three'
import outline from './friends.json'
import grid from './friendsGrid.json'
import palms from './friendsPalms.json'

// All traced from a photo, in its pixels. palms: one character per 3px cell, brightness only.
// outline: [person, x1, y1, x2, y2] per segment. grid: one character per 3px cell, person * 16 + brightness.
// Each friend's initial as a 5x7 pixel letter, left to right.
const INITIALS = [
  '#...##...#.#.#...#....#....#....#..',
  '.###.#...##...#######...##...##...#',
  '.#####....#....#....#....#.....####',
  '.#####....#.....###.....#....#####.',
]
const HEADS = [[357, 370], [505, 363], [611, 387], [702, 396]] // x, top
const CX = 524, FLOOR = 698, WIDTH = 590, HEIGHT = 380
const LEDGE = 4, WATER = 5, PALM = 6, SKY = 7, MOON = 8, METEOR = 9 // "person" numbers for the scenery
const HORIZON = 497

const ledgeY = (x: number) => 694 - (x - 240) * 0.135

// Each grain: x, y, person, strength, random.
function buildGrains() {
  let n = 0
  const rand = () => Math.abs(Math.sin(++n * 127.1) * 43758.5453) % 1
  const out: number[] = []
  const grain = (x: number, y: number, who: number, strength: number) => out.push(x, y, who, strength, rand())
  grid.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === ' ') return
    const code = ch.charCodeAt(0) - 35, light = (code % 16) / 15
    if (light > 0.08) grain(237 + c * 3, 360 + r * 3, code >> 4, light * 0.72)
  }))
  // Loose grains along the outline, never a continuous stroke: most hug it, some drift off.
  let next = 0
  for (const [who, x1, y1, x2, y2] of outline) {
    const length = Math.hypot(x2 - x1, y2 - y1)
    for (; next < length; next += 1.6 + rand() * 3) {
      const drift = rand() ** 4 * 11, angle = rand() * Math.PI * 2
      grain(
        x1 + ((x2 - x1) * next) / length + Math.cos(angle) * (drift + 0.9),
        y1 + ((y2 - y1) * next) / length + Math.sin(angle) * (drift + 0.9),
        who, drift > 2.5 ? 0.4 : 0.6 + 0.4 * rand(),
      )
    }
    next -= length
  }
  const light = (ch: string) => (ch.charCodeAt(0) - 35) / 15
  const behindSomeone = (x: number, y: number) => (grid[Math.round((y - 360) / 3)]?.[Math.round((x - 237) / 3)] ?? ' ') !== ' '
  for (let i = 0; i < 1500; i++) {
    const u = rand(), x = CX - 1400 + u * 2800
    grain(x, ledgeY(x) + rand() ** 3 * 16, LEDGE, Math.sin(u * Math.PI) * (0.3 + 0.4 * rand()))
  }
  // The palms, then a smaller flipped copy further off, so wide screens do not end where the photo does.
  palms.forEach((row, r) => [...row].forEach((ch, c) => {
    if (ch === ' ') return
    const y = 216 + r * 3
    grain(640 + c * 3, y, PALM, light(ch))
    if ((r + c) % 2) grain(1265 - c * 1.95, 548 - (561 - y) * 0.62, PALM, light(ch) * 0.75)
  }))
  // Sea from the horizon to the wall; rows spread out as they come closer.
  for (let i = 0; i < 5200; i++) {
    const x = CX - 1400 + rand() * 1700, depth = Math.floor(rand() ** 1.5 * 34) / 34, y = HORIZON + 4 + depth ** 1.4 * 330
    if (y < ledgeY(x) - 4 && !behindSomeone(x, y)) grain(x, y, WATER, 0.3 + 0.55 * rand())
  }
  // Far shore: a line of lights, each with a broken reflection under it.
  for (let i = 0; i < 46; i++) {
    const x = 250 - rand() ** 1.6 * 620, bright = rand() ** 2
    for (let j = 0; j < 4; j++) grain(x + rand() * 5, HORIZON - rand() * 5, LEDGE, 0.5 + bright * 0.5)
    for (let j = 0; j < 22 * bright; j++) {
      const y = HORIZON + 8 + rand() * 120
      if (!behindSomeone(x, y)) grain(x + (rand() - 0.5) * 9, y, WATER, 1)
    }
  }
  // Sky, in fractions of the visible area; denser towards the horizon.
  for (let i = 0; i < 3400; i++) grain(rand(), i % 3 ? rand() : 1 - rand() ** 2.2, SKY, 0.16 + 0.84 * rand() ** 7)
  // Milky Way: a loose diagonal band of finer grains.
  for (let i = 0; i < 2600; i++) {
    const x = rand(), y = 0.95 - 0.9 * x + (rand() + rand() + rand() - 1.5) * 0.3
    if (y > 0 && y < 1) grain(x, y, SKY, 0.14 + 0.5 * rand() ** 4)
  }
  // Moon, as offsets from its centre, lit from the left.
  for (let y = -33; y <= 33; y += 3) for (let x = -33; x <= 33; x += 3) {
    const d = Math.hypot(x, y) / 33
    if (d > 1) continue
    const lit = 0.75 - (x + y * 0.3) / 60 - 0.35 * Math.max(0, Math.sin(x * 0.21 + 1) * Math.cos(y * 0.17 + x * 0.05))
    grain(x, y, MOON, Math.min(1, Math.max(0.07, lit)))
  }
  for (let i = 0; i < 90; i++) grain(i / 90, rand() - 0.5, METEOR, (1 - i / 90) ** 1.5)
  return new Float32Array(out)
}

const vertexShader = `
  attribute vec2 grain; // strength, random
  attribute float who;
  uniform float time, dpr, scale, still, lift[4];
  uniform vec2 pointer;
  uniform vec3 ink, accent;
  uniform vec4 view; // left, top, right, bottom of the visible area
  uniform float formBottom;
  varying vec3 tint;
  float hash(float n) { return fract(sin(n) * 43758.5453); }
  float ledge(float x) { return 694.0 - (x - 240.0) * 0.135; }
  void main() {
    vec2 p = position.xy;
    float strength = grain.x, r = grain.y, alive = 1.0 - still;
    float mine = 0.0, focus = 0.0, rise = 0.0;
    float heads[4]; heads[0] = 357.0; heads[1] = 505.0; heads[2] = 611.0; heads[3] = 702.0;
    for (int i = 0; i < 4; i++) {
      if (abs(who - float(i)) < 0.5) mine = lift[i];
      focus = max(focus, lift[i]);
      rise += lift[i] * exp(-pow((p.x - heads[i]) / 60.0, 2.0));
    }
    vec3 color = ink;
    float glow, size = 1.0;

    if (who < 3.5) {
      // Assemble: grains drop out of noise behind a scan that climbs the group.
      float turn = clamp((time - (690.0 - p.y) / 330.0 * 1.7 - r * 0.7) / 0.9, 0.0, 1.0);
      float settle = 1.0 - pow(1.0 - turn, 3.0);
      p += (1.0 - settle) * vec2((hash(r * 91.0) - 0.5) * 150.0, -60.0 * hash(r * 37.0));

      // One smooth field over x, so arms across shoulders never come apart.
      float up = max(0.0, ledge(p.x) - p.y) / 320.0;
      p.y -= up * (alive * 2.6 * sin(time * 1.3 - p.x * 0.007) + 9.0 * rise);

      // Glitch: rows slip sideways while a hover eases in, and rarely on their own.
      float row = floor(position.y / 9.0), beat = floor(time * 14.0);
      float slip = 4.0 * mine * (1.0 - mine) + step(0.985, hash(floor(time * 1.1) * 7.3)) * 0.5;
      p.x += alive * slip * step(0.62, hash(row * 3.1 + beat)) * (hash(row + beat * 1.7) - 0.5) * 34.0;

      // The cursor pushes grains aside.
      vec2 away = p - pointer;
      float d = length(away);
      p += alive * away / max(d, 1.0) * 9.0 * exp(-d * d / 500.0);

      float scan = alive * exp(-pow((p.y - (720.0 - mod(time * 70.0, 560.0))) / 7.0, 2.0));
      float flicker = 1.0 - alive * 0.45 * step(0.9, hash(r * 57.0 + floor(time * 5.0 + r * 9.0)));
      float hot = clamp(mine + 0.75 * scan * (1.0 - focus) + (1.0 - settle), 0.0, 1.0);
      color = mix(ink, accent, hot);
      glow = strength * flicker * (1.0 - 0.72 * (focus - mine)) * (1.0 + 0.5 * scan + 0.35 * mine) * smoothstep(0.0, 0.25, turn);
      size = mix(1.15, 2.35, strength);
    } else {
      vec2 span = view.zw - view.xy;
      float fade = smoothstep(0.0, 1.0, time * 0.6 - r);
      if (who < 4.5) {
        glow = strength * 0.8;
        size = 1.5;
      } else if (who < 5.5) {
        color = mix(accent, ink, step(0.95, strength) * 0.6);
        p.x += alive * 4.0 * sin(time * 0.5 + p.y);
        glow = strength * (0.14 + 0.75 * pow(0.5 + 0.5 * sin(time * 0.9 * alive + r * 40.0 + p.x * 0.02), 4.0));
        glow *= 1.0 - smoothstep(560.0, 800.0, p.x);
        size = 1.8;
      } else if (who < 6.5) {
        float sway = max(0.0, 560.0 - p.y) / 340.0;
        p.x += alive * sway * sway * 5.0 * sin(time * 0.8 + p.x * 0.01);
        color = mix(ink, accent, 0.55);
        glow = strength * 0.75 * (1.0 - 0.3 * alive * step(0.88, hash(r * 31.0 + floor(time * 3.0 + r * 5.0))));
        size = mix(1.2, 2.1, strength);
      } else if (who < 7.5) {
        // Stars drift slowly and wrap; phones get fewer.
        p = view.xy + vec2(fract(p.x + alive * time * 0.0012), p.y) * vec2(span.x, 497.0 - view.y);
        color = mix(accent, ink, step(0.45, r));
        glow = strength * (0.55 + 0.45 * sin(time * (0.6 + r * 1.6) * alive + r * 50.0));
        glow *= step(hash(r * 13.0), clamp(span.x * span.y / 1800000.0, 0.3, 1.0));
        size = mix(1.4, 2.8, strength);
        // Not through the friends or the trees.
        glow *= 1.0 - step(300.0, p.x) * smoothstep(0.0, 25.0, p.y - mix(345.0, 225.0, smoothstep(700.0, 860.0, p.x)));
      } else if (who < 8.5) {
        p += vec2(mix(view.x, view.z, 0.87), view.y + mix(46.0 * scale, span.y * 0.14, step(800.0, span.x)));
        glow = strength * 0.8;
        size = 2.1;
      } else {
        // A meteor of grains crosses every 9 seconds, to one side of the form.
        float trip = mod(time, 9.0) / 1.1 - p.x * 0.28;
        vec2 from = view.xy + span * vec2(mix(0.03, 0.64, step(0.5, hash(floor(time / 9.0) + 1.0))), 0.05 + 0.2 * hash(floor(time / 9.0)));
        glow = alive * strength * step(0.0, trip) * (1.0 - smoothstep(0.55, 1.0, trip));
        p = from + trip * vec2(420.0, 170.0) + vec2(0.0, p.y * 7.0 * grain.y);
        color = mix(accent, ink, strength);
        size = 2.0;
      }
      // Stay quiet behind the form.
      float beside = smoothstep(190.0, 330.0, abs(p.x - (view.x + view.z) * 0.5) / scale);
      if (who > 5.5 && abs(who - 8.0) > 0.5) glow *= mix(0.4, 1.0, max(beside, smoothstep(formBottom - 20.0, formBottom + 10.0, p.y)));
      glow *= fade;
      vec2 away = p - pointer;
      float d = length(away);
      p += alive * away / max(d, 1.0) * 14.0 * exp(-d * d / 1600.0);
    }
    tint = color * glow;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(p, 0.0, 1.0);
    gl_PointSize = max(1.0, size / scale * dpr * 1.12);
  }
`
const fragmentShader = `
  varying vec3 tint;
  void main() { gl_FragColor = vec4(tint, 1.0); }
`

function personAt(x: number, y: number) {
  if (y < 430) return HEADS.findIndex(([hx, top]) => Math.abs(x - hx) < 42 && y > top - 12)
  if (x < 238 || x > 812 || y > ledgeY(x)) return -1
  return x < 440 ? 0 : x < 582 ? 1 : x < 671 + Math.min(56, (y - 430) * 0.45) ? 2 : 3
}

// Fills its parent. `stage` is the empty box under the form where the friends sit.
export default function FriendsScene({ stage }: { stage: RefObject<HTMLDivElement | null> }) {
  const ref = useRef<HTMLDivElement>(null)
  const hovered = useRef(-1)
  const pointer = useRef(new Vector2(-999, -999))
  const redraw = useRef(() => {})
  const [active, setActive] = useState(-1)
  const [view, setView] = useState({ k: 1, w: 0, h: 0 })

  useEffect(() => {
    const el = ref.current!
    const still = matchMedia('(prefers-reduced-motion: reduce)').matches
    let renderer: WebGLRenderer
    try {
      renderer = new WebGLRenderer({ antialias: true })
    } catch {
      return // no WebGL: the form works without the drawing
    }
    renderer.setClearColor('#09090b')
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2))
    el.prepend(renderer.domElement)
    const scene = new Scene(), cam = new OrthographicCamera()
    const grains = buildGrains(), count = grains.length / 5
    const pick = (size: number, get: (i: number) => number[]) =>
      new BufferAttribute(new Float32Array(Array.from({ length: count }, (_, i) => get(i * 5)).flat()), size)
    const geometry = new BufferGeometry()
      .setAttribute('position', pick(3, i => [grains[i], grains[i + 1], 0]))
      .setAttribute('who', pick(1, i => [grains[i + 2]]))
      .setAttribute('grain', pick(2, i => [grains[i + 3], grains[i + 4]]))
    const lift = [0, 0, 0, 0] // how far each person's hover has eased in
    const uniforms = {
      time: { value: 0 }, dpr: { value: renderer.getPixelRatio() }, scale: { value: 1 }, still: { value: still ? 1 : 0 },
      lift: { value: lift }, pointer: { value: pointer.current },
      ink: { value: new Color('#e4e4e7').convertLinearToSRGB() }, accent: { value: new Color('#38bdf8').convertLinearToSRGB() },
      view: { value: [0, 0, 0, 0] }, formBottom: { value: 0 },
    }
    const material = new ShaderMaterial({ vertexShader, fragmentShader, uniforms, blending: AdditiveBlending, transparent: true, depthTest: false })
    const points = new Points(geometry, material)
    points.frustumCulled = false
    scene.add(points)

    let last = 0
    const draw = (ms: number) => {
      const ease = still ? 1 : 1 - Math.exp(-(ms - last) / 130)
      last = ms
      lift.forEach((v, i) => { lift[i] = v + ((hovered.current === i ? 1 : 0) - v) * ease })
      uniforms.time.value = ms / 1000
      renderer.render(scene, cam)
    }

    const fit = () => {
      const w = el.clientWidth, h = el.clientHeight, room = stage.current!.clientHeight, k = Math.max(WIDTH / w, HEIGHT / room)
      renderer.setSize(w, h)
      Object.assign(cam, { left: CX - (w * k) / 2, right: CX + (w * k) / 2, top: FLOOR - h * k, bottom: FLOOR, near: -1, far: 1 })
      cam.updateProjectionMatrix()
      uniforms.scale.value = k
      uniforms.view.value = [cam.left, cam.top, cam.right, cam.bottom]
      uniforms.formBottom.value = FLOOR - room * k
      setView({ k, w, h })
      if (still) draw(1e4)
    }
    const size = new ResizeObserver(fit)
    size.observe(el)
    if (still) redraw.current = () => draw(1e4)
    else {
      let start = 0
      renderer.setAnimationLoop(now => { start ||= now; draw(now - start) })
    }
    return () => {
      renderer.setAnimationLoop(null)
      size.disconnect()
      geometry.dispose()
      material.dispose()
      renderer.dispose()
      renderer.domElement.remove()
    }
  }, [stage])

  const point = (i: number) => {
    if (i === hovered.current) return
    hovered.current = i
    setActive(i)
    redraw.current()
  }
  const track = (e: PointerEvent) => {
    const box = e.currentTarget.getBoundingClientRect()
    const x = CX + (e.clientX - box.left - view.w / 2) * view.k, y = FLOOR - (box.bottom - e.clientY) * view.k
    if (e.pointerType === 'mouse') pointer.current.set(x, y)
    point(personAt(x, y))
  }

  return (
    <div
      ref={ref}
      role="img"
      aria-label="Four friends sitting by the sea, drawn in grains"
      className="absolute inset-0 select-none"
      onPointerMove={track}
      onPointerDown={track}
      // A tap also "leaves" when the finger lifts; keep the name up until the next tap.
      onPointerLeave={e => {
        if (e.pointerType === 'touch') return
        pointer.current.set(-999, -999)
        point(-1)
      }}
    >
      {view.w > 0 && INITIALS.map((pixels, i) => (
        <span
          key={i}
          className="absolute -translate-x-1/2 -translate-y-full grid grid-cols-5 gap-px pointer-events-none"
          style={{ left: view.w / 2 + (HEADS[i][0] - CX) / view.k, top: view.h - (FLOOR - HEADS[i][1] + 20) / view.k }}
        >
          {[...pixels].map((pixel, j) => (
            // Pixels slide in from alternating sides, row by row from the bottom, like the grains do.
            <span
              key={j}
              className={`size-1 transition-[translate,opacity] ease-[cubic-bezier(0.2,0.8,0.2,1)] ${pixel === '#' ? 'bg-ink' : ''} ${active === i ? 'duration-300' : 'opacity-0 duration-150'}`}
              style={{
                translate: active === i ? '0 0' : `${((j * 7) % 5 - 2) * 7}px 0`,
                transitionDelay: active === i ? `${(6 - Math.floor(j / 5)) * 35 + ((j * 3) % 5) * 12}ms` : '0ms',
              }}
            />
          ))}
        </span>
      ))}
    </div>
  )
}
