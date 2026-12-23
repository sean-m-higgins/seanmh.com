"""Builds frames/film.html: the whole film on one page, drawn live, from heart.js (unchanged; its drawing kit is only handed out), film.js, heart.json and emulsion.glsl.  python3 film_page.py"""
import base64, json, os, zlib
import numpy as np
D = os.path.dirname(os.path.abspath(__file__))+"/"; OUT = D+"../frames/"
LINES = "show me the electrons it takes to answer this.", "i imagine it's a beautiful light show.", "watch."
def heart_js():
    s = open(D+"heart.js").read(); a = "return {draw, gl, memory, frames: J.n};"; assert s.count(a) == 1
    return s.replace(a, "return {draw, gl, memory, frames: J.n, kit: {get G() { return G; }, prog, full, UNIT, fit: () => { if (made !== canvas.width+'x'+canvas.height) grains(); }, develop: () => { full(G.near, G.fn, 320, 180); full(G.far, G.ff, 80, 45); full(G.show, null, canvas.width, canvas.height); }}};")
def lettering():
    """The three lines as a small picture, 16 steps of light, so no font file is needed."""
    from PIL import Image, ImageDraw, ImageFont
    im = Image.new("L", (3840, 480)); d = ImageDraw.Draw(im); f = ImageFont.truetype("/System/Library/Fonts/Supplemental/PTMono.ttc", 114)
    for r, t in enumerate(LINES):
        for i, c in enumerate(t): d.text(((155+(i+.5)*35)*2, (r*80+56)*2), c, 255, f, anchor="ms")
    a = np.asarray(im, np.float32).reshape(240, 2, 1920, 2).mean((1, 3)); a = np.round(a/17).astype(np.uint8); a = a[:, ::2] << 4 | a[:, 1::2]; c = zlib.compressobj(9, zlib.DEFLATED, -15); return base64.b64encode(c.compress(a.tobytes())+c.flush()).decode()
def sources(): return heart_js()+"\n"+open(D+"film.js").read()+f"\nconst J={open(OUT+'heart.json').read()},B={json.dumps(open(D+'emulsion.glsl').read())},X={json.dumps(lettering())};\n"
css = """:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#060d14;color:#dfe8ea;font:18px/1.6 ui-serif,Georgia,serif}.t{max-width:44rem;margin:0 auto;padding:0 20px}
header{padding-top:40px!important;padding-bottom:24px!important}h1{font-size:clamp(1.8rem,4vw,2.6rem);line-height:1.15;font-weight:500;margin:0 0 10px}h2{font-size:1.4rem;font-weight:500;margin:28px 0 4px}p{margin:0 0 12px}
#film canvas,#film img{display:block;width:100%;height:auto;aspect-ratio:16/9;background:#07101a}#film:fullscreen{display:grid;align-items:center;background:#060d14}.bar{display:flex;flex-wrap:wrap;gap:12px 16px;align-items:center;max-width:1100px;margin:0 auto;padding:12px 20px}
button{font:inherit;font-size:16px;color:#dfe8ea;background:#0b1720;border:1px solid #3c5664;border-radius:4px;padding:6px 16px;min-width:88px;min-height:44px;cursor:pointer}input[type=range]{flex:1;min-width:160px;height:44px;accent-color:#a5ced2;cursor:pointer}
input[type=number]{font:inherit;font-size:16px;width:5.4em;min-height:44px;color:#dfe8ea;background:#0b1720;border:1px solid #3c5664;border-radius:4px;padding:4px 8px}label{font-size:16px;color:#b3c3c9}output{font-size:16px;font-variant-numeric:tabular-nums;color:#b3c3c9;min-width:13em}:focus-visible{outline:2px solid #a5ced2;outline-offset:3px}footer{color:#b3c3c9;padding:28px 20px 72px!important}"""
body = """<header class="t"><h1>The electrons of one prompt</h1><p>Draft of the whole film: eleven scenes, 97 seconds, one move down and back up. It starts again where it ends.</p></header>
<div id="film"><canvas id="c" role="img" aria-label="A question is typed. It turns into marks for on and off, and the marks run along a circuit board into its one big chip. We go in after them and fall through copper wires to a crowd of electrons in a memory cell, follow one electron as a wave, and rise again past gates and a grid of multipliers to a whole chip at work. One word is left: watch."></canvas></div>
<div class="bar"><button id="b" type="button">Pause</button><input id="s" type="range" min="0" max="2327" value="0" step="1" aria-label="Place in the film"><label>Frame <input id="n" type="number" min="0" max="2327" value="0"></label><output id="o"></output></div>
<footer class="t"><h2>Where we bend the truth</h2><p>Electrons have no colour, and we draw them as points until we look closely at one. We draw far fewer than there are. The circuit board, the wiring, the chip plan, the model's numbers and the scores are invented, for no particular product. We go into the chip through its top, though most chips sit face down on their board, with the solder bumps hidden underneath. The shaft we fall through is opened up so that you can see down. Time and size change all the way: slowest at the wave, fastest at the chip.</p></footer>"""
js = """const $=i=>document.getElementById(i),c=$("c"),btn=$("b"),bar=$("s"),num=$("n"),out=$("o"),calm=matchMedia("(prefers-reduced-motion: reduce)").matches;let play=!calm,seen=true,at=calm?2160:0,last=0,shown=-1,show,cap=3840;window.info={draws:0};
const label=()=>{btn.textContent=play?"Pause":"Play"},name=n=>{let i=SCENES.length-1;while(SCENES[i][1]>n)i--;return(i+1)+". "+SCENES[i][0]},put=n=>{if(n===shown)return;shown=n;show(n);info.draws++;if(document.activeElement!==bar||play)bar.value=n;if(document.activeElement!==num)num.value=n;const t=(n/24).toFixed(1)+" s, "+name(n);out.textContent=t;bar.setAttribute("aria-valuetext",t)};
const tick=now=>{if(play&&seen)at=(at+Math.min(now-last,250)*.024)%N;last=now;put(Math.floor(at));requestAnimationFrame(tick)};
btn.onclick=()=>{play=!play;label()};bar.oninput=()=>{at=+bar.value};num.onchange=()=>{at=Math.max(0,Math.min(N-1,+num.value|0));play=false;label()};new IntersectionObserver(e=>{seen=e[0].isIntersecting}).observe($("film"));label();
(async()=>{let q=null;try{if(!new URLSearchParams(location.search).has("plain")){const h=await heart(c,J,B);q=h&&await film(h,X)}}catch(e){console.warn(e.message)}
if(!q){const i=new Image();i.src="film_poster.jpg";i.alt=c.getAttribute("aria-label");c.replaceWith(i);document.querySelector(".bar").remove();info.live=false;return}
show=q.draw;const fit=()=>{const w=Math.round(Math.min(cap,c.clientWidth*devicePixelRatio));if(w&&w!==c.width){c.width=w;c.height=Math.round(w*9/16);q.draw(shown<0?at|0:shown)}},px=new Uint8Array(4),cost=()=>{let m=0;for(const n of[180,262,882,1600,1950]){const go=()=>{q.draw(n);q.gl.readPixels(0,0,1,1,q.gl.RGBA,q.gl.UNSIGNED_BYTE,px)};go();let k=1e9;for(let i=0;i<3;i++){const a=performance.now();go();k=Math.min(k,performance.now()-a)}m=Math.max(m,k)}return m};
fit();let m=cost();while(m>28&&c.width>960){cap=Math.max(960,Math.round(c.width*.8));fit();m=cost()}Object.assign(info,{live:true,width:c.width,ms:m});new ResizeObserver(fit).observe(c);c.addEventListener("webglcontextrestored",()=>location.reload());
requestAnimationFrame(t=>{last=t;tick(t)})})()"""
if __name__ == "__main__":
    h = f'<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>The electrons of one prompt, draft</title><style>{css}</style>{body}<script>{sources()}{js}</script></html>'
    open(OUT+"film.html", "w").write(h); print("%.2f MiB" % (len(h.encode())/2**20))
