import { useLayoutEffect, useRef, type RefObject } from 'react'

type Position = 'early' | 'late' | 'moving'
const unit = (x: number) => Math.max(0, Math.min(1, x))
const ramp = (x: number, a: number, b: number) => unit((x - a) / (b - a))
const smooth = (x: number) => x * x * (3 - 2 * x)
// The rail spans 16:30–22:00 IST. Minutes and luggage share the same scale.
export const atMinute = (minutesAfter1630: number) => minutesAfter1630 / 330
const marks = [30, 65, 90, 300].map(atMinute)
const mix = (a: number, b: number, t: number) => a + (b - a) * t

// Map scroll distance to the existing animation cues. Give the text time to
// settle without slowing the fades or changing how the linked artwork moves.
const storyPacing = [
  [0, 0],
  [0.2, 0.246], // plane climbs
  [0.26, 0.308], // +20 minutes fully visible
  [0.36, 0.335],
  [0.42, 0.404], // read the original arrival before the marker moves
  [0.495, 0.417],
  [0.615, 0.572], // read the delayed arrival
  [0.71, 0.61],
  [0.77, 0.679], // pickup deadline appears
  [0.88, 0.834], // taxi stops, deadline stays visible
  [1, 1],
] as const

function storyProgress(distance: number) {
  for (let i = 1; i < storyPacing.length; i++) {
    const [end, to] = storyPacing[i]
    if (distance <= end) {
      const [start, from] = storyPacing[i - 1]
      return mix(from, to, ramp(distance, start, end))
    }
  }
  return 1
}

// Keep scrolling native. This hook writes only presentation values. The two
// endpoints are calculated independently by the same rules as the Delhi example.
export function useStoryMotion(root: RefObject<HTMLDivElement | null>, setMarker: (s: Position) => void) {
  const override = useRef<'early' | 'late' | null>(null)
  const repaint = useRef<() => void>(() => {})
  useLayoutEffect(() => {
    const el = root.current!
    const one = <T extends Element = HTMLElement>(name: string) => el.querySelector<T>(name)!
    const header = document.querySelector<HTMLElement>('.story-nav')!
    const hero = one('.story-hero'),
      track = one('.story-track'),
      stage = one('.story-stage'),
      scenes = one('.story-scenes')
    const plane = one('.runway-aircraft'),
      photo = one('.runway-photo'),
      fog = one('.runway-haze')
    const [flight, axis, deadline] = [...el.querySelectorAll<HTMLElement>('.story-layer')]
    const number = one('.giant-time'),
      transfer = one('.story-transfer')
    const rail = one('.axis-line')
    const bridge = one<SVGSVGElement>('.story-bridge'),
      path = one<SVGPathElement>('.story-bridge path')
    const lights = [...bridge.querySelectorAll('circle')]
    const car = one('.story-car'),
      ticket = one('.car-pass'),
      carry = one('.car-case')
    const rows = [...el.querySelectorAll<HTMLElement>('.result-row')]
    const draft = one('.draft-form')
    const media = matchMedia('(prefers-reduced-motion: reduce)')
    const desktop = matchMedia('(min-width:1024px) and (min-height:621px)')
    let frame = 0,
      pinned = false,
      previous: Position = 'late',
      headerHeight = 81
    const put = (node: HTMLElement, key: string, value: number) =>
      node.style.setProperty('--' + key, value.toFixed(4))
    const show = (node: HTMLElement, a: number, y: number, visible: boolean) => {
      node.style.opacity = String(a)
      node.style.transform = `translate3d(0,${y}px,0)`
      if (node.inert === visible) node.inert = !visible
    }
    function marker(t: number) {
      const mode = t === 0 ? 'early' : t === 1 ? 'late' : 'moving'
      const x = 100 * mix(marks[1], atMinute(170), t)
      const past = x > 100 * marks[2]
      rail.style.setProperty('--pos', x + '%')
      axis.dataset.timing = past ? 'past' : 'fits'
      axis.dataset.moving = String(mode === 'moving')
      axis.dataset.manual = String(!!override.current)
      if (mode !== previous) {
        previous = mode
        setMarker(mode)
      }
    }
    // Project four real runway lamp positions into the timeline's coordinate
    // system. Arc height varies with each light so the rail opens like a fan.
    function connect(p: number) {
      const lamps = p > 0.245 && p < 0.397
      const extend = p > 0.544 && p < 0.738
      if (!lamps && !extend) {
        bridge.style.opacity = '0'
        return
      }
      const canvas = bridge.getBoundingClientRect(),
        axisBox = rail.getBoundingClientRect()
      const X = axisBox.left - canvas.left,
        Y = axisBox.top + axisBox.height / 2 - canvas.top
      const w = axisBox.width
      const setPath = (d: string, stroke: string, size: number) => {
        path.setAttribute('d', d)
        path.setAttribute('stroke', stroke)
        path.setAttribute('stroke-width', String(size))
      }
      if (lamps) {
        const t = smooth(ramp(p, 0.254, 0.382))
        const rect = photo.getBoundingClientRect()
        const k = Math.max(rect.width / 1376, rect.height / 768)
        const color = `rgb(${mix(255, 160, t)} ${mix(198, 171, t)} ${mix(116, 164, t)})`
        const points = [
          [0.457, 0.701, marks[0]],
          [0.486, 0.715, marks[1]],
          [0.519, 0.713, marks[2]],
          [0.545, 0.701, marks[3]],
        ].map(([u, v, q], i) => {
          const cx = rect.left + rect.width / 2 - canvas.left + (u - 0.5) * 1376 * k
          const cy = rect.top + rect.height / 2 - canvas.top + (v - 0.5) * 768 * k
          const x = mix(cx, X + q * w, t)
          const y = mix(cy, Y, t) - Math.sin(t * Math.PI) * (21 + i * 11)
          const dot = lights[i]
          dot.setAttribute('cx', String(x))
          dot.setAttribute('cy', String(y))
          dot.setAttribute('r', String(mix(2.5, 5, t)))
          dot.setAttribute('fill', i === 0 && t > 0.55 ? '#b12d04' : color)
          return [x, y]
        })
        setPath(
          `M${mix(points[0][0], X, t)} ${points[0][1]} L${points.map((v) => v.join(' ')).join(' L')} L${mix(points[3][0], X + w, t)} ${points[3][1]}`,
          color,
          mix(1.4, 3.8, t),
        )
        bridge.style.opacity = String(ramp(p, 0.245, 0.268) * (1 - ramp(p, 0.378, 0.397)))
      } else {
        const t = smooth(ramp(p, 0.61, 0.7))
        const rect = number.getBoundingClientRect()
        const x = mix(X + marks[0] * w, rect.left - canvas.left + 6, t)
        const y = mix(Y, rect.top - canvas.top + 12, t) - Math.sin(t * Math.PI) * 30
        lights.forEach((dot, i) => {
          dot.setAttribute('r', i ? '0' : '4')
          dot.setAttribute('cx', String(x))
          dot.setAttribute('cy', String(y))
          dot.setAttribute('fill', '#b12d04')
        })
        setPath(`M${x} ${y} q${t * 15} -4 ${t * 40} -4`, '#b12d04', 4 - t * 2)
        bridge.style.opacity = String(ramp(p, 0.544, 0.57) * (1 - ramp(p, 0.68, 0.738)))
      }
    }
    function render() {
      frame = 0
      const reduced = media.matches
      const viewport = window.innerHeight
      const start = track.getBoundingClientRect().top
      const available = track.offsetHeight - stage.offsetHeight
      const p = pinned ? storyProgress((headerHeight - start) / Math.max(1, available)) : 1
      const shift = reduced ? 0 : unit((headerHeight - hero.getBoundingClientRect().top) / hero.offsetHeight)
      put(hero, 'depart', shift)
      put(hero, 'lift', smooth(ramp(shift, 0.035, 0.58)))
      put(hero, 'drift', smooth(ramp(shift, 0.12, 0.82)))
      const a = smooth(ramp(p, 0.246, 0.297)),
        enter = smooth(ramp(p, 0.35, 0.397))
      const b = smooth(ramp(p, 0.616, 0.656)),
        c = smooth(ramp(p, 0.639, 0.679))
      const hop = smooth(ramp(p, 0.271, 0.308)),
        done = smooth(ramp(p, 0.335, 0.37))
      put(transfer, 'hop', hop)
      put(transfer, 'done', done)
      put(transfer, 'drift', ramp(p, 0.268, 0.38))
      transfer.style.opacity = String(hop * (1 - done))
      if (!pinned) {
        show(flight, 1, 0, true)
        show(axis, 1, 0, true)
        show(deadline, 1, 0, true)
        bridge.style.opacity = '0'
      } else {
        show(flight, 1 - a, -a * 18, p < 0.297)
        show(axis, enter * (1 - b), 16 * (1 - enter - b), p >= 0.35 && p < 0.658)
        show(deadline, c, 18 * (1 - c), p >= 0.658)
        if (p < 0.25 || p > 0.75) override.current = null
      }
      const climb = pinned
        ? ramp(p, 0, 0.255)
        : reduced
          ? 0.6
          : unit((viewport - photo.getBoundingClientRect().top) / (viewport * 0.86))
      const travel = 0.35 * climb + 0.65 * climb * climb
      const depth = ramp(climb, 0.7, 1)
      plane.style.top = `${(mix(64, 34, travel) * photo.offsetHeight) / 100}px`
      plane.style.transform = `translate(-50%,-50%) scale(${mix(1, 0.42, travel)})`
      plane.style.opacity = String(mix(0.95, 0.45, depth))
      plane.style.filter = depth ? `blur(${depth * 0.8}px)` : 'none'
      fog.style.opacity = String(mix(0.16, 0.025, unit(climb * 1.8)))
      const v = override.current
      marker(v ? (v === 'early' ? 0 : 1) : pinned ? ramp(p, 0.417, 0.572) : 1)
      put(axis, 'land', pinned ? smooth(ramp(p, 0.31, 0.404)) : 1)
      put(axis, 'leave', pinned ? smooth(ramp(p, 0.575, 0.676)) : 0)
      const giant = pinned ? smooth(ramp(p, 0.645, 0.743)) : 1
      number.style.transform = `perspective(900px) rotateX(${(1 - giant) * -63}deg) translateY(${(1 - giant) * -14}px)`
      const park = pinned
        ? ramp(p, 0.609, 0.834)
        : reduced
          ? 1
          : unit((viewport - number.getBoundingClientRect().top) / (viewport * 0.6))
      const ease = 1 - Math.pow(1 - park, 3)
      put(car, 'park', ease)
      put(car, 'bounce', Math.sin(park * Math.PI) * Math.sin(park * 2 * Math.PI))
      put(carry, 'rise', smooth(ramp(park, 0.15, 0.95)))
      put(ticket, 'fly', smooth(ramp(park, 0.32, 1)))
      if (pinned) connect(p)
      for (const [i, row] of rows.entries()) {
        const t = reduced ? 1 : unit((viewport - row.getBoundingClientRect().top) / (viewport * 0.38))
        put(row, 'reveal', smooth(t))
        put(row, 'tilt', i === 1 ? -1 : 1)
      }
      put(
        draft,
        'send',
        reduced ? 1 : smooth(unit((viewport - draft.getBoundingClientRect().top) / (viewport * 0.55))),
      )
    }
    const queue = () => {
      if (!frame) frame = requestAnimationFrame(render)
    }
    repaint.current = queue
    function layout() {
      headerHeight = header.offsetHeight
      track.style.setProperty('--header-height', headerHeight + 'px')
      pinned = desktop.matches && !media.matches
      track.dataset.pinned = String(pinned)
      // Animated, absolutely positioned art can extend beyond its container
      // while entering. Measure only the text and controls that must fit.
      const contentHeight = (layer: HTMLElement) => {
        const children = [...layer.children].filter(
          (node): node is HTMLElement =>
            node instanceof HTMLElement && getComputedStyle(node).position !== 'absolute',
        )
        const last = children.at(-1)!
        return last.offsetTop + last.offsetHeight - children[0].offsetTop
      }
      if (pinned && [flight, axis, deadline].some((node) => contentHeight(node) > scenes.clientHeight - 8)) {
        pinned = false
        track.dataset.pinned = 'false'
      }
      queue()
    }
    const resize = new ResizeObserver(layout)
    resize.observe(header)
    const disclosure = new MutationObserver(layout)
    disclosure.observe(deadline, { subtree: true, childList: true })
    document.fonts.ready.then(layout)
    media.addEventListener('change', layout)
    window.addEventListener('resize', layout)
    window.addEventListener('scroll', queue, { passive: true })
    window.addEventListener('pageshow', layout)
    layout()
    return () => {
      cancelAnimationFrame(frame)
      resize.disconnect()
      disclosure.disconnect()
      media.removeEventListener('change', layout)
      window.removeEventListener('resize', layout)
      window.removeEventListener('scroll', queue)
      window.removeEventListener('pageshow', layout)
    }
  }, [root, setMarker])
  return (value: 'early' | 'late') => {
    override.current = value
    repaint.current()
  }
}
