// Original mono one-shots, synthesized once on demand. Each voice gets its own
// position and pitch. No sample downloads and no oscillators left running.
import { WEAPONS } from './shared.js'

const RATE = 24000, TAU = Math.PI * 2
const clamp = (x, min, max) => Math.max(min, Math.min(max, x))
const random = (lo, hi) => lo + Math.random() * (hi - lo)
const cache = new Map()
let ctx, master, bus, voices = 0, level = .7, activeReload

function render(seconds, draw) {
  const buffer = ctx.createBuffer(1, Math.ceil(RATE * seconds), RATE)
  const data = buffer.getChannelData(0)
  // All layers use an exponential decay plus a short attack.
  function layer(at, duration, gain, attack, sample) {
    const start = Math.round(at * RATE)
    const length = Math.min(Math.floor(duration * RATE), data.length - start)
    const decay = Math.exp(-5.6 / length), rise = Math.max(1, attack * RATE)
    for (let j = 0; j < length; j++, gain *= decay) {
      data[start + j] += gain * Math.min(1, j / rise) * sample()
    }
  }
  function noise(at, duration, lo, hi, gain, attack = .0003) {
    const f = 1 - Math.exp(-TAU * hi / RATE), h = 1 - Math.exp(-TAU * lo / RATE)
    const norm = Math.sqrt((2 - f) / f)
    let a = 0, b = 0
    layer(at, duration, gain * norm, attack, () => {
      a += (Math.random() * 2 - 1 - a) * f
      b += (a - b) * h
      return a - b
    })
  }
  function tone(at, duration, hz, end, gain, attack = .0003) {
    const glide = Math.exp(-9 / (RATE * duration))
    let phase = 0
    layer(at, duration, gain, attack, () => {
      phase += hz * TAU / RATE
      hz += (end - hz) * (1 - glide)
      return Math.sin(phase)
    })
  }
  function metal(at, hz, gain) {
    noise(at,.028,900,9200,gain)
    tone(at,.052,hz,hz*.93,gain*.72)
    tone(at,.083,hz*2.73,hz*2.72,gain*.28)
    noise(at+.008,.042,160,950,gain*.7)
  }
  // Reflected copies of the dry sound with high frequencies absorbed.
  function echo(delay, amount, hz) {
    const step = Math.round(delay * RATE), damping = 1 - Math.exp(-TAU * hz / RATE)
    let low = 0
    for (let i = step; i < data.length; i++) {
      low += damping * (data[i-step] - low)
      data[i] += low * amount
    }
  }
  draw({noise,tone,metal,echo})
  let peak = .001, dc = 0
  for (let i = 0; i < data.length; i++) {
    dc += .007 * (data[i] - dc)
    data[i] -= dc
    peak = Math.max(peak,Math.abs(data[i]))
  }
  const k = 1.5 / peak
  for (let i = 0; i < data.length; i++) {
    data[i] = Math.tanh(data[i] * k) * Math.min(1, (data.length - i) / 96)
  }
  return buffer
}

// Fundamental, low-mid resonance, impulse duration, slide timing, mix level.
const guns = {
  pistol:[115, 880, .92, .041, .72],
  smg:   [133, 630, .72, .033, .56],
  rifle: [ 92, 510, 1.15,.055, .8],
  sniper:[ 64, 365, 1.95,.46, 1.0]
}
function gun(id) {
  const [hz,mid,d,slide] = guns[id]
  return render(d*.62+.14, ({noise,tone,metal,echo}) => {
    noise(0,.025*d,1900,10900,1.55,.00008)
    noise(.001,.105*d,240,5500,1.03)
    noise(.002,.154*d,110,mid,1.52)
    tone(.001,.145*d,hz*3.78,hz,.88)
    tone(.004,.163*d,hz*1.36,hz*.69,.57)
    noise(.017,.32*d,90,1680,.41,.005)
    noise(.052,.54*d,110,600,.24,.027)
    echo(.052*d,.24,2880)
    echo(.108*d,.17,1300)
    echo(.18*d,.08,740)
    metal(slide,mid*1.31,.41)
    metal(slide+.026,mid*.83,.29)
    if (id === 'sniper') {
      noise(.49,.22,240,2600,.38,.023)
      metal(.68,463,.67)
      metal(.73,710,.33)
    }
  })
}
function foot() {
  return render(.23, ({noise,tone}) => {
    tone(.005,.105,148,65,.58,.004)
    noise(0,.124,35,275,1,.003)
    noise(.024,.085,80,765,.52,.008)
    noise(.014,.17,1050,6450,.25,.012)
    for (let i=0; i<10; i++) noise(random(.003,.085),random(.008,.039),640,7600,.21)
  })
}
function magazine(id) {
  const d = WEAPONS[id].reload
  return render(d, ({noise,metal,tone}) => {
    const f = guns[id][1]
    metal(.04*d,f*1.84,.63)
    metal(.12*d,f*.7,.5)
    noise(.11*d,.21*d,360,3300,.31,.029)
    noise(.32*d,.38*d,480,3800,.22,.062)
    metal(.55*d,f,.45)
    metal(.60*d,f*.72,.84)
    tone(.60*d,.093,215,114,.48)
    noise(.79*d,.14*d,560,4700,.46,.016)
    metal(.81*d,f*1.3,.77)
    metal(.89*d,f,1.1)
    metal(.89*d+.019,f*.85,.48)
  })
}
function chime(notes, dt, decay, volume) {
  play('tone:'+notes.join(','), () => render(notes.length*dt+decay, ({tone,noise}) => {
    notes.forEach((hz,i) => {
      tone(i*dt,decay,hz,hz,1,.004)
      tone(i*dt,decay*.6,hz*2,hz*2,.27,.002)
      noise(i*dt,.034,940,8900,.23)
    })
  }),volume)
}

function play(id, make, gain, rate=1, dist=0, pan=0) {
  if (!bus || ctx.state !== 'running' || level === 0 || voices >= 64 ||
      (dist > 0 && voices >= 46)) return
  if (!cache.has(id)) cache.set(id,make())
  const source = ctx.createBufferSource(), volume = ctx.createGain()
  source.buffer = cache.get(id)
  source.playbackRate.value = rate
  volume.gain.value = gain
  let out = source
  if (dist > 2) {
    const filter = ctx.createBiquadFilter()
    filter.type = 'lowpass'
    filter.frequency.value = 10800 / (1 + dist * .079)
    filter.Q.value = -.9
    out = out.connect(filter)
  }
  if (pan && ctx.createStereoPanner) {
    const panner = ctx.createStereoPanner()
    panner.pan.value = clamp(pan,-1,1)
    out = out.connect(panner)
  }
  out.connect(volume).connect(bus)
  source.onended = () => {
    source.disconnect()
    volume.disconnect()
    voices--
    if (activeReload === source) activeReload = null
  }
  source.start()
  voices++
  return source
}

export const sound = {
  unlock() {
    try {
      if (!ctx || ctx.state === 'closed') {
        const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
        if (!Audio) return
        ctx = new Audio({latencyHint:'interactive'})
        master = ctx.createGain()
        master.gain.value = level
        const comp = ctx.createDynamicsCompressor()
        comp.threshold.value = -12
        comp.knee.value = 9
        comp.ratio.value = 7
        comp.attack.value = .002
        comp.release.value = .15
        comp.connect(master).connect(ctx.destination)
        bus = comp
      }
      if (ctx.state !== 'running') ctx.resume().catch(()=>{})
    } catch { bus = null }
  },
  volume(n) {
    if (Number.isFinite(n)) level = clamp(n,0,1)
    if (master) master.gain.setTargetAtTime(level,ctx.currentTime,.016)
    return level
  },
  shot(weapon,dist=0,pan=0) {
    const far = dist > 0
    if (!far && activeReload) activeReload.stop()
    const mix = far ? .65 / (1 + dist*.064) : 1
    if (weapon === 'knife') {
      play('slash', () => render(.29, ({noise,metal}) => {
        noise(0,.23,290,1240,.64,.052)
        noise(.024,.18,740,6300,.72,.036)
        metal(.109,1360,.12)
      }),.44*mix,random(.92,1.13),dist,pan)
    } else if (Object.hasOwn(guns,weapon)) {
      play(weapon, () => gun(weapon),guns[weapon][4]*mix,random(.959,1.048),dist,pan)
    }
  },
  step(dist=0,pan=0) {
    if (dist > 22) return
    play('step'+Math.floor(Math.random()*4),foot,.20/(1+dist*.23),random(.9,1.12),dist,pan)
  },
  reload(weapon) {
    if (!Object.hasOwn(guns,weapon)) return
    if (activeReload) activeReload.stop()
    activeReload = play('reload:'+weapon,()=>magazine(weapon),.41)
  },
  hit(head=false) {
    play(head?'crit':'hit',()=>render(.16,({noise,metal,tone}) => {
      noise(0,.06,360,4900,1.18)
      noise(.002,.079,100,460,.8)
      tone(.001,.076,318,109,.65)
      if (head) {
        metal(.008,1350,.86)
        tone(.008,.142,2230,2100,.52)
      }
    }),head?.52:.42,random(.95,1.08))
  },
  kill() { chime([880,1320],.062,.18,.23) },
  beep() { chime([1568],.04,.16,.28) },
  explode() {
    play('blast',()=>render(2.7,({tone,noise,echo}) => {
      noise(0,.162,250,9650,1.43)
      noise(.006,.72,110,2040,1.32)
      tone(.003,.74,157,42,1.32)
      noise(.007,1.63,31,206,1.85,.037)
      noise(.24,2.41,52,460,.88,.061)
      echo(.117,.27,1010)
      echo(.261,.18,690)
    }),1.12)
  },
  buy() { chime([988,1480],.055,.12,.18) },
  click() { play('tap',()=>render(.057,({metal})=>metal(0,878,1)),.13,random(.92,1.04)) },
  round(win) { chime(win?[330,494,659,988]:[392,330,247,196],.128,.58,.26) },
  start() { chime([440,660],.12,.33,.22) }
}
