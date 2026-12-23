"""Builds everything for frames/plate.html.  python3 plate_page.py media | page"""
import base64, json, os, subprocess, sys, numpy as np
import plate as p
D = p.HERE+"/../frames/"; T = os.environ.get("TMPDIR", "/tmp")+"/plate_"; run = lambda *a: subprocess.run(a, check=True)
if sys.argv[1] == "media":
    for n, i in ((5, 80), (4, 96), (6, 0)): run(sys.executable, "plate.py", "still", str(n), str(i), "3840", D+f"plate_beat{n}.png")
if sys.argv[1] == "film":                                                 # python3 plate_page.py film <scene> <crf>
    n, crf = sys.argv[2:]; run(sys.executable, "plate.py", "maps", n, "120", T+"m.mp4"); run(sys.executable, "plate.py", "grains", n, "120", "1920", "1.15", T+"g.mp4")
    run("ffmpeg", "-v", "error", "-y", "-i", T+"m.mp4", "-vf", "scale=1280:-2:flags=area", "-c:v", "libx264", "-preset", "slow", "-crf", crf, "-threads", "2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", D+f"plate_beat{n}_smooth.mp4")
    for q in "12": run("ffmpeg", "-v", "error", "-y", "-i", T+"g.mp4", "-c:v", "libx264", "-preset", "slow", "-b:v", "1740k", "-x264-params", "aq-mode=3:aq-strength=1.4", "-maxrate", "4000k", "-bufsize", "6000k", "-pass", q, "-passlogfile", T+"p", "-threads", "2", "-pix_fmt", "yuv420p", "-movflags", "+faststart", D+f"plate_beat{n}_fallback.mp4")
if sys.argv[1] != "page": sys.exit()
b = lambda x: base64.b64encode(x).decode(); f = lambda n: b(open(D+n, "rb").read())
def jpg(n, *a, q=88): return "data:image/jpeg;base64,"+b(subprocess.run(["magick", D+n, *a, "-quality", str(q), "-sampling-factor", "4:4:4", "jpg:-"], capture_output=True, check=True).stdout)
lut = (np.concatenate([p.LUT, np.ones((768, 1), np.float32)], 1)**(1/2.2)*255+.5).astype(np.uint8)
par = json.dumps(dict(glsl=open("emulsion.glsl").read(), lut=b(lut.tobytes()), m0=p.M0, seed=p.SEED))
css = """:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#060d14;color:#dfe8ea;font:18px/1.6 ui-serif,Georgia,serif}
.t{max-width:44rem;margin:0 auto;padding:0 20px}header{padding-top:64px!important;padding-bottom:32px!important}h1{font-size:clamp(2rem,5vw,3.2rem);line-height:1.1;font-weight:500;margin:0 0 16px}
h2{font-size:1.9rem;font-weight:500;margin:28px 0 8px}p{margin:0 0 14px}section{margin:0 0 88px}img,canvas,video{display:block;width:100%;height:auto;aspect-ratio:16/9}.film{position:relative}.film .under{position:absolute;inset:0;height:100%;opacity:.004;pointer-events:none}
.film button{position:absolute;right:28px;bottom:36px;font:inherit;font-size:15px;color:#dfe8ea;background:#0b1720;border:1px solid #3c5664;border-radius:4px;padding:6px 14px;min-height:44px;cursor:pointer}
button:focus-visible{outline:2px solid #a5ced2;outline-offset:3px}.two{display:grid;grid-template-columns:1fr 1fr;gap:12px;max-width:1200px;margin:32px auto 0;padding:0 12px}.two img{aspect-ratio:1}.two img.wide{aspect-ratio:16/9}figure{margin:0}figcaption{padding:10px 2px;color:#b3c3c9}
footer{color:#b3c3c9;padding-bottom:88px!important}@media(max-width:640px){.two{grid-template-columns:1fr}}"""
film = lambda i, label: f'<div class="film"><canvas id="c{i}" role="img" aria-label="{label}"></canvas><button id="b{i}" type="button">Pause</button></div>'
crop = lambda n, at: jpg(n, "-crop", f"900x900+{at}", "+repage", q=90)
body = f"""<header class="t"><h1>The first plate is back, and now it moves</h1><p>You liked the first plate best, for its depth and texture. So we went back to it. The grains are soft again, in many sizes, piled over a darker blue, with loose sparks drifting out into the dark.</p></header>
<section>{film(5, "One electron's wave meets an odd atom and ripples, in soft photographic grain")}
<div class="t"><h2>The wave</h2><p>One electron, spread wide. It meets one atom that does not belong, and ripples.</p></div>
<div class="two"><figure><img class="wide" src="{jpg('plate.png', '-resize', '1920x')}" alt="The first plate, whole picture"><figcaption>The first plate, the one you picked.</figcaption></figure><figure><img class="wide" src="{jpg('plate_beat5.png', '-resize', '1920x')}" alt="The new plate at the same moment, whole picture"><figcaption>The new one, at the same moment. This one can move without flickering.</figcaption></figure>
<figure><img src="{crop('plate.png', '1700+700')}" alt="Close view of the first plate"><figcaption>The first plate, up close.</figcaption></figure><figure><img src="{crop('plate_beat5.png', '1700+700')}" alt="Close view of the new plate"><figcaption>The new one, up close.</figcaption></figure></div></section>
<section>{film(4, "Hundreds of short bright trails crowd left and right; some cross the dark gap between them, over a warm glow on the right")}<div class="t"><h2>The gate</h2><p>A short test of the crowd in motion. We look down through three thin sheets of silicon, so some electrons are near and sharp and others lie deeper and softer. Each trail is one electron. At one moment in this clip, exactly 120 of them are in the gap.</p><p>The warm grains are heat.</p></div></section>
<section><img src="{jpg('plate_beat6.png', '-resize', '2880x')}" alt="A large warm field of trails fills the foreground, with one white-gold spark; behind it a small dense blue field is draining"><div class="t"><h2>The flip</h2><p>A new view. Before, this was two boxes side by side. Now we stand low over the side that is filling up. The side that is emptying lies behind it, small and crowded.</p><p>This one is still a single picture. The white-gold spark is the only one in these three scenes.</p></div></section>
<footer class="t"><p>Where we bend the truth: colours are a translation, and contrast is raised. In the crowds each electron is drawn as a small point, although each is really a small wave. In the flip, only the electrons that make the difference are shown, on a simple flat shape, and we chose where the two sides lie. The numbers are careful estimates for a typical modern chip.</p></footer>"""
js = open("plate.js").read()+"\nconst P="+par+""",plain=new URLSearchParams(location.search).has("plain"),calm=matchMedia("(prefers-reduced-motion: reduce)").matches;window.films={};
function film(n,at,S,F){
const c=document.getElementById("c"+n),btn=document.getElementById("b"+n),v=document.createElement("video"),I=films[n]={v};v.muted=v.loop=v.playsInline=true;v.preload="auto";
let q=null;try{q=plain?null:plate(v,c,P)}catch(e){q=null}
let want=!calm,seen=false,cap=3840;
const label=()=>btn.textContent=v.paused?"Play":"Pause";v.onplay=v.onpause=label;const go=()=>{want&&seen?v.play().catch(()=>{}):v.pause()};
btn.onclick=()=>{want=v.paused;go()};new IntersectionObserver(e=>{seen=e[0].isIntersecting;go()}).observe(c.parentNode);
if(q){v.setAttribute("aria-hidden","true");v.className="under";c.after(v);                 // inside the page: Chrome skips frames of a video that is not, or that is covered
 const fit=()=>{const w=Math.round(Math.min(cap,c.clientWidth*devicePixelRatio));if(w&&w!==c.width){c.width=w;c.height=Math.round(w*9/16);q.draw()}};
 const cost=()=>{const x=new Uint8Array(4),g=q.gl;q.draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,x);const a=performance.now();for(let i=0;i<3;i++){q.draw();g.readPixels(0,0,1,1,g.RGBA,g.UNSIGNED_BYTE,x)}return(performance.now()-a)/3};
 v.addEventListener("seeked",()=>{fit();let m=cost();while(m>25&&c.width>1280){cap=Math.max(1280,Math.round(c.width*.8));fit();m=cost()}I.info=[c.width,m];q.draw();go();
  let k=-1;const step=()=>{const n=Math.floor(v.currentTime*24);if(n!==k&&seen){k=n;q.draw();I.n=(I.n||0)+1}requestAnimationFrame(step)};step();new ResizeObserver(fit).observe(c)},{once:true});
 v.addEventListener("loadeddata",()=>{v.currentTime=at},{once:true});v.src=S}
else{v.src=F;v.setAttribute("aria-label",c.getAttribute("aria-label"));c.replaceWith(v);v.addEventListener("loadeddata",()=>{v.currentTime=at;go()},{once:true})}label();I.gl=!!q}
"""+"".join(f'film({n},{t},"data:video/mp4;base64,{f(f"plate_beat{n}_smooth.mp4")}","data:video/mp4;base64,{f(f"plate_beat{n}_fallback.mp4")}");\n' for n, t in ((5, 80.5/24), (4, 96.5/24)))
h = f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The first plate, moving</title><style>{css}</style>{body}<script>{js}</script></html>'
open(D+"plate.html", "w").write(h); print(len(h)/2**20, "MiB")
