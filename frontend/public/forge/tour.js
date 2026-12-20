const reduce = matchMedia('(prefers-reduced-motion: reduce)')
const portrait = matchMedia('(max-aspect-ratio:4/5)')
const sections = [...document.querySelectorAll('section')]
const signs = [...document.querySelectorAll('.gantry')]
const button = document.createElement('button')
const clamp = x => Math.min(1, Math.max(0,x))
const smooth = x => clamp(x)**2 * (3-2*clamp(x))
// Editorial seconds, camera seconds. Stretch the rack reveal before the crane.
const keys = [[0,0],[4.3,3.62],[6,3.95],[7,4.3],[7.6,4.45],[8.6,5.96],[9.8,6.12]]
// The scenes the flight stops on, on the editorial timeline. A hash names a scene: in the
// cinematic layout the fragment's document position is not that scene, because the sections
// are fixed on the screen and the page is one long scroll.
const stops=[0,4.65,6.55,9.8]
const scenes={'#strength':stops[1]}
const back=[...stops].reverse()
// The press that activates the button is the button's own, not a scroll: it must not pause the
// playback it is about to toggle. A wheel over the button, or a scroll key aimed at it, is the
// user scrolling, and does pause it.
const activating = e => e.target===button &&
  (e.type==='pointerdown' || e.type==='touchstart' ||
   (e.type==='keydown' && (e.key==='Enter' || e.key===' ' || e.key==='Spacebar')))
function mapTime(t, axis=0) {
  const i = keys.findIndex((k,i)=>i && k[axis]>=t)
  if (i<0) return keys.at(-1)[1-axis]
  const a=keys[i-1], b=keys[i]
  return a[1-axis]+(b[1-axis]-a[1-axis])*clamp((t-a[axis])/(b[axis]-a[axis]))
}
function compose(t) {
  document.body.style.setProperty('--travel',t/9.8)
  signs.forEach((el,i)=>{
    const p=clamp((t-(i?1.3:.52))/(i?2.1:1.13))
    const z=1/(1-.91*p)
    el.style.opacity=smooth(p*4)*smooth((1-p)*5)
    el.style.transform='translate(-50%,-50%) translateY('+(-6*z)+'vh) scale('+(.44*z)+')'
  })
  const windows=[[0,1.2],[3.85,5.95],[5.95,7.75],[8.25,10.5]]
  sections.forEach((el,i)=>{
    const [start,end]=windows[i]
    const enter=i?smooth((t-start)/.45):1
    const exit=smooth((t-end+(i?.32:.95))/(i?.32:.95))
    const shown=enter*(1-exit)
    el.style.opacity=shown
    if(i) {
      const p=el.querySelector('p'), a=el.querySelector('a')
      p.style.transform='translateY('+((1-enter)**.5*32)+'px)'
      const link=smooth((enter-.5)*2)
      a.style.opacity=link
      // The link is interactive only once it can be seen. The section's own threshold and the
      // link's used to disagree, and a link that was still transparent stayed clickable.
      a.inert=link<1
    }
    el.inert=shown<.35
    el.style.transform='translateY('+((1-enter)*7-exit*(i?4:32))+'vh) scale('+(1-(1-enter)*.14+exit*(i?.12:1.6))+')'
  })
}
function motionDisabled() {
  try { return localStorage.getItem('iv_forge_static') === '1' } catch { return false }
}
let dispose=()=>{}
// The scene a hash asked for is applied once: a later reset must not pull the reader back.
let corrected=false
function reset() {
  dispose()
  if (reduce.matches || motionDisabled() || navigator.connection?.saveData ||
      !('inert' in HTMLElement.prototype) || !signs.length || getComputedStyle(signs[0]).position!=='fixed' ||
      !matchMedia('(min-height:340px)').matches) return
  const film=document.createElement('video')
  const events=new AbortController()
  const on=(el,type,fn)=>el.addEventListener(type,fn,{signal:events.signal})
  let id, last, drawn=-1, position=0, playing=false, ready=false
  const range=()=>Math.max(1,document.documentElement.scrollHeight-innerHeight)
  const duration=()=>film.duration-.045
  const update=()=>{cancelAnimationFrame(id); id=requestAnimationFrame(tick)}
  function pause(){
    playing=false
    film.pause()
    button.textContent='Play tour'
  }
  function tick(now){
    if (!ready || document.hidden) return
    const dt=Math.min(80,now-last || 16)
    last=now
    if(playing){
      position=mapTime(film.currentTime*6.12/duration(),1)
      const key=keys.findIndex(k=>k[0]>position)
      if(key>0){
        const a=keys[key-1], b=keys[key]
        const speed=Math.max(.25,(b[1]-a[1])/(b[0]-a[0])*duration()/6.12)
        if(Math.abs(film.playbackRate-speed)>.01) film.playbackRate=speed
      }
      scrollTo(0,range()*position/9.8)
      if(position>=9.8 || film.ended) pause()
      else update()
    }else{
      const target=9.8*clamp(scrollY/range())
      position+=(target-position)*(1-Math.exp(-dt/115))
      if(Math.abs(target-position)<.008) position=target
      const time=mapTime(position)*duration()/6.12
      if(!film.seeking && Math.abs(film.currentTime-time)>.018) film.currentTime=time
      if(position!==target || film.seeking) update()
    }
    if (position!==drawn) { compose(position); drawn=position }
  }
  button.onclick=()=>{
    if(playing){pause();return}
    if(position>9.7) { film.currentTime=0; position=0 }
    playing=true
    button.textContent='Pause'
    film.play().catch(()=>{if(!events.signal.aborted && playing) dispose()})
    update()
  }
  on(film,'loadeddata',()=>{
    ready=true
    document.body.classList.add('flight')
    button.textContent='Play tour'
    document.querySelector('header').insertBefore(button,document.querySelector('header a'))
    position=9.8*clamp(scrollY/range())
    // A hash that names a scene asks for that scene. The browser's fragment jump used the
    // section's document position, which the cinematic layout does not have, so the scroll is
    // put on the scene once, when the flight engages.
    const stop=scenes[location.hash]
    if(stop!==undefined && !corrected){
      corrected=true
      position=stop
      scrollTo(0,range()*stop/9.8)
    }
    update()
  })
  on(sections[0].querySelector('a'),'click',e=>{
    if(!ready || e.metaKey || e.ctrlKey || e.shiftKey)return
    e.preventDefault()
    pause()
    scrollTo(0,range()*scenes['#strength']/9.8)
  })
  on(window,'keydown',e=>{
    if (!ready || e.altKey || e.metaKey || e.ctrlKey || !['ArrowLeft','ArrowRight'].includes(e.key)) return
    e.preventDefault()
    pause()
    // The stops are searched from the scroll destination, not from the eased position that is
    // still catching up with it: a second press right after a step repeated the same stop or
    // fell back to the previous one.
    const target=9.8*clamp(scrollY/range())
    const next=e.key==='ArrowRight' ? stops.find(x=>x>target+.1) : back.find(x=>x<target-.1)
    if(next!==undefined) scrollTo(0,range()*next/9.8)
  })
  on(window,'scroll',()=>{if(!playing)update()})
  for(const type of ['wheel','touchstart','keydown','pointerdown']){
    on(window,type,e=>{if(playing && !activating(e))pause()})
  }
  on(document,'visibilitychange',()=>{pause();update()})
  on(window,'resize',update)
  dispose=()=>{
    events.abort()
    cancelAnimationFrame(id)
    pause()
    button.remove()
    document.body.classList.remove('flight')
    for(const el of [...sections,...signs]){el.inert=false; el.removeAttribute('style')}
    // The children go too: compose writes styles on the paragraphs and the links, and leaving
    // them behind kept the calls to action invisible on the ordinary page.
    for(const el of sections) for(const child of el.querySelectorAll('p,a')){
      child.inert=false
      child.style.opacity=''
      child.style.transform=''
    }
    film.remove()
    film.removeAttribute('src')
    film.load()
  }
  on(film,'error',dispose)
  film.muted=film.playsInline=true
  film.preload='auto'
  film.setAttribute('aria-hidden','true')
  film.src=portrait.matches?'tall.mp4':'wide.mp4'
  document.body.append(film)
}
reduce.addListener(reset)
portrait.addListener(reset)
matchMedia('(min-height:340px)').addListener(reset)
// The preferences are read live, not once at load: the motion switch is written to localStorage,
// which another tab can change (the storage event fires in the other tabs, not in this one), and
// the browser can turn the data saver on while this page is open. reset() takes the video out of
// the page when motion is off and puts it back when motion comes on.
window.addEventListener('storage', e => { if (e.key === null || e.key === 'iv_forge_static') reset() })
// The connection event also fires when the network quality changes, not only when the data saver
// does. reset() takes the video out of the page and puts it back, so a quality change must not
// restart it: only the data-saver preference is compared, and only a real change resets.
const connection = navigator.connection
let saveData = !!connection?.saveData
connection?.addEventListener?.('change', () => {
  const next = !!connection?.saveData
  if (next === saveData) return
  saveData = next
  reset()
})
reset()
