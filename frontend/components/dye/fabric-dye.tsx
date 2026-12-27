'use client'

import { useEffect, useRef, useState } from 'react'
import { useLang } from '@/components/lang-provider'

const DURATION = 13000
const VERT = `
attribute vec2 g; uniform float time, asp, layer, scroll, page;
varying vec2 uv; varying vec3 nrm; varying float depth;
vec3 ribbon(float u, float v){
 float t=time+layer*4.+scroll*15.;
 float x=mix(-1.6,1.6,u)*asp;
 float y=.30*sin(u*5.-t*.8)+.11*sin(u*11.-t*1.3)-layer*.22;
 float z=.30*cos(u*4.-t*.6)-layer*.6;
 float a=1.25*sin(u*4.6-t*.55);
 float w=(.44-layer*.22)*(.86+.14*sin(u*7.-t));
 z+=.04*sin(u*24.-t*3.+v*3.5)*abs(v)+.28*sin(scroll*11.);
 w*=1.+.22*sin(scroll*13.);

 float r=.45*sin(scroll*9.4);
 vec2 q=mat2(cos(r),sin(r),-sin(r),cos(r))*vec2(x, y+v*w*cos(a));
 q.y+=page*(-.42*(1.-smoothstep(0.,.16,scroll))+.14*sin(scroll*7.)*step(.001,scroll));
 return vec3(q, z+v*w*sin(a));
}
void main(){
 uv=g;
 vec3 p=ribbon(g.x,g.y);
 nrm=cross(ribbon(g.x+.004,g.y)-p, ribbon(g.x,g.y+.02)-p);
 depth=p.z;
 float persp=1.-p.z*.22;
 gl_Position=vec4(p.x/asp, p.y, -p.z*.4, persp);
}`
const FRAG = `
precision highp float;
uniform float prog, time, layer, cut; uniform vec3 target, from;
varying vec2 uv; varying vec3 nrm; varying float depth;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
void main(){
 if(uv.x>cut) discard;
 vec3 n=normalize(nrm); if(n.z<0.) n=-n;
 vec3 L=normalize(vec3(-.4,.5,.76));

 float edge=uv.x+(noise(vec2(uv.x*7.,uv.y*2.5-time*.2))-.5)*.22+(noise(vec2(uv.x*3.,uv.y*14.))-.5)*.07;
 float level=mix(-.2,1.25,smoothstep(.02,.55,prog));
 float wet=1.-smoothstep(level-.2,level+.06,edge);

 float patchy=noise(vec2(uv.x*9.-time*.35,uv.y*2.));
 float up=wet*mix(.5+.5*patchy,1.,smoothstep(.5,.88,prog));
 vec3 col=pow(max(from,vec3(.012)),vec3(1.-up))*pow(max(target,vec3(.012)),vec3(up));
 float damp=wet*(1.-smoothstep(.82,.99,prog));
 col=pow(col,vec3(1.+.3*damp));
 vec2 k=uv*vec2(520.,34.);
 float fx=fract(k.x*.5+.0), leg=abs(sin(k.y*3.14159265));
 float knit=sqrt(leg)*(.6+.4*cos(6.2831853*(k.x*.5+abs(fract(k.y)-.5)*1.3)));
 float light=1.+(dot(n,L)-L.z)*.7+depth*.12;
 col*=light*(1.+(knit-.5)*.14+(noise(uv*vec2(900.,120.))-.5)*.08);
 float spec=pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),14.);
 col+=spec*(.09+.14*damp);

 col*=1.+.07*sin(uv.x*14.-time*1.4+uv.y*2.);
 col*=1.-.12*smoothstep(.94,1.,abs(uv.y));
 gl_FragColor=vec4(col*(1.-layer*.18),1.);
}`

const STAGES = [
  { at: 0, en: 'Raw cotton, ready for the bath', ar: 'قطن خام قبل الحمّام' },
  { at: 0.08, en: 'Fabric absorbing the dye liquor', ar: 'القماش يمتص محلول الصبغة' },
  { at: 0.45, en: 'Salt: levelling the shade', ar: 'الملح: تسوية اللون' },
  { at: 0.65, en: 'Alkali: fixing the dye to the fibre', ar: 'القلوي: تثبيت الصبغة على الألياف' },
  { at: 0.84, en: 'Washing off and drying', ar: 'الغسيل والتجفيف' },
  { at: 1, en: 'Dyed fabric', ar: 'القماش بعد الصباغة' },
]

const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

export function FabricDye({ hex, children, quiet = false }: { hex: string; children?: React.ReactNode; quiet?: boolean }) {
  const { t } = useLang()
  const canvas = useRef<HTMLCanvasElement>(null)
  const bar = useRef<HTMLDivElement>(null)
  const restart = useRef<() => void>(() => {})
  const raw = [0.95, 0.945, 0.93]
  const color = useRef({ target: raw, from: raw })
  const [stage, setStage] = useState(0)
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = canvas.current
    const gl = el?.getContext('webgl', { antialias: true })
    if (!el || !gl) return setFailed(true)
    const program = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, 'precision highp float;\n' + src)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return setFailed(true)
    gl.useProgram(program)

    const cols = 260
    const rows = 24
    const points: number[] = []
    const index: number[] = []
    for (let y = 0; y <= rows; y++) for (let x = 0; x <= cols; x++) points.push(x / cols, (y / rows) * 2 - 1)
    for (let y = 0; y < rows; y++)
      for (let x = 0; x < cols; x++) {
        const i = y * (cols + 1) + x
        index.push(i, i + 1, i + cols + 1, i + 1, i + cols + 2, i + cols + 1)
      }
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(points), gl.STATIC_DRAW)
    gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, new Uint16Array(index), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'g')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    gl.enable(gl.DEPTH_TEST)
    const u = (name: string) => gl.getUniformLocation(program, name)
    const [asp, layer, prog, time, target, from] = ['asp', 'layer', 'prog', 'time', 'target', 'from'].map(u)
    const [scroll, page, cut] = ['scroll', 'page', 'cut'].map(u)
    let along = 0
    const scrolled = () => {
      const room = document.documentElement.scrollHeight - window.innerHeight
      return room > 0 ? Math.min(Math.max(window.scrollY / room, 0), 1) : 0
    }

    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
    let frame = 0
    let elapsed = DURATION
    let clock = 0
    let last = 0
    let visible = true

    const draw = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5)
      const w = Math.round(el.clientWidth * dpr)
      const h = Math.round(el.clientHeight * dpr)
      if (el.width !== w || el.height !== h) {
        el.width = w
        el.height = h
      }
      const p = Math.min(elapsed / DURATION, 1)
      gl.viewport(0, 0, w, h)
      gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
      gl.uniform1f(asp, w / Math.max(h, 1))
      gl.uniform1f(prog, p)
      along = still ? scrolled() : along + (scrolled() - along) * 0.07
      const end = Math.min(Math.max((along - 0.82) / 0.17, 0), 1)
      gl.uniform1f(scroll, along)
      gl.uniform1f(page, 1)
      gl.uniform1f(cut, 1.05 - end * end * (3 - 2 * end) * 0.75)
      gl.uniform1f(time, clock / 1000)
      gl.uniform3fv(target, color.current.target)
      gl.uniform3fv(from, color.current.from)
      for (const l of [1, 0]) {
        gl.uniform1f(layer, l)
        gl.drawElements(gl.TRIANGLES, index.length, gl.UNSIGNED_SHORT, 0)
      }
      if (bar.current) bar.current.style.width = `${p * 100}%`
      setStage(STAGES.reduce((found, s, i) => (p >= s.at ? i : found), 0))
    }
    const tick = (now: number) => {
      const step = last ? Math.min(now - last, 60) : 0
      last = now
      elapsed += step
      clock += step
      draw()
      frame = visible && !still ? requestAnimationFrame(tick) : 0
    }
    const play = () => {
      cancelAnimationFrame(frame)
      last = 0
      frame = requestAnimationFrame(tick)
    }
    restart.current = () => {
      elapsed = still ? DURATION : 0
      play()
    }
    const seen = new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting
      if (visible) play()
    })
    const sized = new ResizeObserver(() => draw())
    seen.observe(el)
    const onScroll = () => { if (still) play() }
    window.addEventListener('scroll', onScroll, { passive: true })
    sized.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      seen.disconnect()
      window.removeEventListener('scroll', onScroll)
      sized.disconnect()
    }
  }, [])

  useEffect(() => {
    if (!/^#[0-9a-f]{6}$/i.test(hex)) return
    const id = setTimeout(() => {
      color.current = { target: rgb(hex), from: color.current.target }
      restart.current()
    }, 350)
    return () => clearTimeout(id)
  }, [hex])

  if (quiet)
    return (
      <div className="pointer-events-none fixed inset-0 -z-10 opacity-25" aria-hidden="true">
        <canvas ref={canvas} className={'block size-full ' + (failed ? 'hidden' : '')} />
      </div>
    )

  return (
    <figure className="contents">
      <div className="pointer-events-none fixed inset-0 z-0">
        <canvas ref={canvas} className={'block size-full ' + (failed ? 'hidden' : '')} role="img" aria-label={t('Cotton fabric being dyed', 'قماش قطن أثناء الصباغة')} />
      </div>
      <div className="relative z-20 flex w-full max-w-sm flex-col gap-2 max-lg:[&>figcaption]:order-last lg:fixed lg:bottom-4 lg:left-4">
      {!failed && /^#[0-9a-f]{6}$/i.test(hex) && (
        <figcaption className={'rounded-2xl bg-popover/85 px-4 py-3 backdrop-blur-xl'}>
          <div className="flex items-center justify-between gap-3 text-[12.5px]">
            <span aria-live="polite">{t(STAGES[stage].en, STAGES[stage].ar)}</span>
            <button type="button" className="shrink-0 underline" onClick={() => restart.current()}>
              {t('Dye again', 'أعد الصباغة')}
            </button>
          </div>
          <div className="mt-1.5 h-0.5 rounded-full bg-border" dir="ltr">
            <div ref={bar} className="h-full rounded-full" style={{ background: hex }} />
          </div>
          <p className="mt-1.5 text-[11px] text-muted-foreground">
            {t('Illustration only. Screens differ, so approve shades on a lab dip.', 'محاكاة توضيحية. الشاشات تختلف، فاعتمد اللون على عيّنة معملية.')}
          </p>
        </figcaption>
      )}
        {children}
      </div>
    </figure>
  )
}
