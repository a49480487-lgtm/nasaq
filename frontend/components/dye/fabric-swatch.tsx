'use client'

import { useEffect, useRef, useState } from 'react'
import { useLang } from '@/components/lang-provider'

const VERT = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'
const FRAG = `
precision highp float;
uniform vec2 res; uniform float prog; uniform vec3 target, from;
float hash(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float noise(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
 return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+1.),f.x),f.y);}
float cloth(vec2 p){float x=p.x+.07*sin(p.y*2.6)+.04*noise(p*2.);
 return .05*sin(x*9.)+.024*sin(x*17.-p.y*3.)+.015*sin((p.x+p.y)*7.);}
void main(){
 vec2 uv=gl_FragCoord.xy/res, p=vec2(uv.x*res.x/res.y,uv.y);
 float h=cloth(p), e=.004;
 vec3 n=normalize(vec3(-(cloth(p+vec2(e,0.))-h)/e*.7,-(cloth(p+vec2(0,e))-h)/e*.7,1.));
 vec3 L=normalize(vec3(-.45,.45,.78));
 vec2 k=gl_FragCoord.xy/7.+n.xy*1.5;
 float fx=fract(k.x);
 float knit=sqrt(abs(sin(fx*6.2831853)))*(.55+.45*(.5+.5*cos(6.2831853*(k.y+abs(fx-.5)*1.3))));
 float edge=uv.y+(noise(p*5.)-.5)*.28+(noise(vec2(floor(k.x)*.7,p.y*3.))-.5)*.08;
 float level=mix(-.25,1.3,smoothstep(.02,.55,prog));
 float wet=1.-smoothstep(level-.18,level+.05,edge);
 float up=wet*mix(.5+.5*noise(p*3.5),1.,smoothstep(.5,.88,prog));
 vec3 col=pow(from,vec3(1.-up))*pow(max(target,vec3(.012)),vec3(up));
 float damp=wet*(1.-smoothstep(.82,.99,prog));
 col=pow(col,vec3(1.+.35*damp));
 col*=(1.+(dot(n,L)-L.z)*.7+h*.6)*(1.+(knit-.55)*.18+(noise(gl_FragCoord.xy*vec2(.9,.35))-.5)*.07);
 col+=damp*pow(max(dot(reflect(-L,n),vec3(0,0,1)),0.),18.)*.14;
 gl_FragColor=vec4(col,1.);
}`

const WHITE = [0.95, 0.945, 0.93]
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)

export function FabricSwatch({ hex, batch = 0, className = 'h-72' }: { hex: string; batch?: number; className?: string }) {
  const { t } = useLang()
  const canvas = useRef<HTMLCanvasElement>(null)
  const dye = useRef<(hex: string) => void>(() => {})
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = canvas.current
    const gl = el?.getContext('webgl')
    if (!el || !gl) return setFailed(true)
    const program = gl.createProgram()!
    for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]] as const) {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, src)
      gl.compileShader(shader)
      gl.attachShader(program, shader)
    }
    gl.linkProgram(program)
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return setFailed(true)
    gl.useProgram(program)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const loc = gl.getAttribLocation(program, 'p')
    gl.enableVertexAttribArray(loc)
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
    const [res, prog, target, from] = ['res', 'prog', 'target', 'from'].map((n) => gl.getUniformLocation(program, n))

    let shade = WHITE
    let before = WHITE
    let progress = 1
    let frame = 0
    const draw = () => {
      el.width = el.clientWidth
      el.height = el.clientHeight
      gl.viewport(0, 0, el.width, el.height)
      gl.uniform2f(res, el.width, el.height)
      gl.uniform1f(prog, progress)
      gl.uniform3fv(target, shade)
      gl.uniform3fv(from, before)
      gl.drawArrays(gl.TRIANGLES, 0, 3)
    }
    dye.current = (next) => {
      cancelAnimationFrame(frame)
      if (!next) {
        shade = before = WHITE
        progress = 1
        draw()
        return
      }
      before = WHITE
      shade = rgb(next)
      const start = performance.now()
      const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches
      const tick = (now: number) => {
        progress = still ? 1 : Math.min(Math.max(now - start, 0) / 5000, 1)
        draw()
        if (progress < 1) frame = requestAnimationFrame(tick)
      }
      frame = requestAnimationFrame(tick)
    }
    const sized = new ResizeObserver(draw)
    sized.observe(el)
    return () => {
      cancelAnimationFrame(frame)
      sized.disconnect()
    }
  }, [])

  useEffect(() => {
    dye.current(/^#[0-9a-f]{6}$/i.test(hex) ? hex : '')
  }, [hex, batch])

  return (
    <figure>
      <div className={'overflow-hidden rounded-2xl ring-1 ring-border ' + className} style={failed ? { background: hex || '#F2F1ED' } : undefined}>
        <canvas ref={canvas} className={'block size-full ' + (failed ? 'hidden' : '')} role="img" aria-label={t('Cotton fabric in the chosen color', 'قماش قطن باللون المختار')} />
      </div>
      {!hex && <figcaption className="mt-2 text-xs text-muted-foreground">{t('The fabric is dyed after you run the model.', 'القماشة بتتصبغ بعد تشغيل الموديل.')}</figcaption>}
    </figure>
  )
}
