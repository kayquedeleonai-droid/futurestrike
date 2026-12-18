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
  rifle: [ 92, 510, 1.02,.052, .82],
  carbine:[141,760,.77,.039,.47],
  shotgun:[75,405,1.47,.36,.96],
  sniper:[ 64, 365, 1.95,.46, 1.0]
}

function pump({noise,metal,tone}, at, duration) {
  const end = at+duration*.68
  noise(at,duration*.53,290,4300,.69,.012)
  metal(at+.025,620,.77)
  metal(at+.063,1170,.35)
  noise(end-.045,.12,510,5700,.58,.034)
  metal(end,411,1.1)
  tone(end,.08,210,115,.57)
  metal(end+.019,810,.76)
}

function gun(id) {
  const [hz,mid,d,slide] = guns[id]
  if (id === 'carbine') {
    // A short air puff, resonant knock and distinct moving action.
    return render(.35, ({noise,tone,metal,echo}) => {
      noise(0,.072,430,2800,.78)
      noise(.003,.112,170,mid,1.06,.003)
      tone(.002,.083,542,hz,.89)
      tone(.015,.092,221,108,.68)
      noise(.016,.184,160,1140,.26,.005)
      echo(.054,.14,1170)
      metal(slide,928,.57)
      metal(slide+.022,545,.4)
    })
  }
  if (id === 'shotgun') {
    const cycle = WEAPONS.shotgun.interval
    return render(Math.max(1.05,cycle), layers => {
      const {noise,tone,echo} = layers
      noise(0,.068,760,9650,1.64)
      noise(.001,.197,190,2200,1.41)
      noise(.004,.27,73,mid,1.9)
      tone(.001,.213,288,hz,1.16)
      tone(.009,.235,117,57,.73)
      noise(.031,.68,60,1250,.61,.011)
      echo(.069,.31,2400)
      echo(.135,.19,1560)
      echo(.213,.12,650)
      pump(layers,cycle*.41,cycle*.43)
    })
  }
  if (id === 'rifle') {
    // Strong, close midrange bark and a hard, short slap off the yard walls.
    return render(.56, ({noise,tone,metal,echo}) => {
      noise(0,.022,1450,8000,1.72,.0001)
      noise(.001,.095,490,4240,1.44)
      noise(.005,.122,125,940,1.42)
      tone(0,.051,790,324,.79)
      tone(.003,.138,298,hz,1.08)
      tone(.006,.15,183,72,.56)
      noise(.014,.29,130,1830,.52,.009)
      noise(.055,.46,90,620,.25,.016)
      echo(.038,.31,3400)
      echo(.096,.16,1440)
      echo(.149,.11,840)
      metal(slide,681,.52)
      metal(slide+.021,420,.35)
    })
  }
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

const grenadeSounds = {
  he: () => render(1.55, ({tone,noise,echo,metal}) => {
    noise(0,.089,420,9360,1.96)
    noise(.004,.34,90,1850,1.56)
    tone(.001,.38,229,56,1.44)
    noise(.015,.82,36,302,1.87,.018)
    noise(.097,1.32,76,1120,.58,.02)
    echo(.076,.3,1950)
    echo(.173,.19,950)
    for (let i=0;i<13;i++) metal(random(.13,.81),random(610,2400),random(.03,.18))
  }),
  flash: () => render(1.43, ({noise,tone,echo}) => {
    noise(0,.027,1800,10300,1.71)
    noise(.001,.097,370,6100,1.26)
    tone(.001,.066,712,238,1.02)
    echo(.048,.2,2710)
    echo(.106,.12,1860)
    // Keep the high ringing tail quiet and short.
    tone(.041,1.36,2690,2610,.088,.03)
    noise(.054,1.21,810,3100,.215,.049)
  }),
  smoke: () => render(3.08, ({noise,metal}) => {
    metal(0,690,.82)
    noise(.004,.205,220,1310,.75)
    noise(.025,.68,850,8400,.5,.026)
    noise(.047,2.97,1050,6900,.8,.26)
    noise(.113,2.93,160,1420,.49,.31)
    noise(.68,2.38,550,4790,.32,.22)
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
  return render(d, layers => {
    const {noise,metal,tone} = layers
    if (id==='shotgun') {
      const count = WEAPONS.shotgun.mag
      for (let i=0;i<count;i++) {
        const at = d*(.04+i*.69/count)
        noise(at,.128,380,3500,.47,.014)
        metal(at+.046,random(720,820),.56)
        tone(at+.073,.098,273,116,.43)
        metal(at+.098,random(380,441),.47)
      }
      pump(layers,d*.773,d*.216)
      return
    }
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
    if (Object.hasOwn(grenadeSounds,weapon)) {
      const volume = weapon==='he' ? 1.02 : weapon==='flash' ? .67 : .47
      play('grenade:'+weapon,grenadeSounds[weapon],volume/(1+dist*.061),random(.98,1.025),dist,pan)
      return
    }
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
  draw(weapon) {
    if (activeReload) activeReload.stop()
    const grenade = Object.hasOwn(grenadeSounds,weapon)
    if (!grenade && weapon!=='knife' && weapon!=='c4' && !Object.hasOwn(guns,weapon)) return
    play('draw:'+(grenade?'pin':weapon),()=>render(.39,({noise,tone,metal})=>{
      noise(0,.235,275,2100,.47,.019)
      if (grenade) {
        metal(.035,1670,.45)
        noise(.069,.128,1510,7880,.36,.012)
        metal(.123,2320,.69)
        metal(.186,1850,.24)
      } else if (weapon==='c4') {
        metal(.09,367,.58)
        tone(.153,.13,958,958,.48)
      } else if (weapon==='knife') {
        noise(.018,.286,960,7850,.74,.048)
        tone(.071,.21,1850,2180,.27,.019)
        tone(.08,.26,2950,2890,.16,.027)
      } else {
        const hz = guns[weapon][1]
        metal(.051,hz*1.43,.58)
        noise(.073,.102,540,4380,.49,.023)
        metal(.147,hz,.87)
        tone(.15,.1,250,115,.47)
        metal(.169,hz*.84,.46)
      }
    }),.29,random(.96,1.04))
  },
  plant() {
    play('keypad',()=>render(1.33,({noise,tone,metal})=>{
      metal(.012,454,.7)
      const keys = [853,974,1144,853,974,1320]
      keys.forEach((hz,i)=>{
        const at=.168+i*.184
        noise(at,.034,350,3100,.43)
        tone(at+.009,.148,hz,hz,.63,.003)
        tone(at+.009,.139,696,696,.28,.003)
      })
    }),.27)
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
  hover() { play('hover',()=>render(.045,({metal,tone})=>{metal(0,1275,.48);tone(.002,.04,800,500,.3)}),.105) },
  radio() {
    play('radio',()=>render(.29,({noise,tone})=>{
      noise(0,.12,480,4200,.31)
      tone(.026,.085,1150,1120,.46)
      noise(.094,.19,380,5500,.27)
    }),.32)
  },
  casing() {
    play('casing',()=>render(.78,({metal})=>{
      metal(.32,3030,.58);metal(.47,2560,.28);metal(.55,3080,.11)
    }),.19,random(.78,1.2))
  },
  click() { play('tap',()=>render(.057,({metal})=>metal(0,878,1)),.13,random(.92,1.04)) },
  round(win) { chime(win?[330,494,659,988]:[392,330,247,196],.128,.58,.26) },
  start() { chime([440,660],.12,.33,.22) }
}
