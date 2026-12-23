"""Builds frames/looks.html with the stills and tests inside it.  python3 page.py"""
import base64, os, subprocess
D = os.path.dirname(os.path.abspath(__file__))+"/../frames/"
b = lambda p: base64.b64encode(open(p, "rb").read()).decode()
L = [("plate", "The plate",
      "The light is a mark left behind. Picture a photographic plate held up to a single electron. Each silver grain shows one place the electron could be found, and where grains crowd together it is more likely to be.",
      "The film would feel like very old, very precise photographs that have learned to move. Quiet, grainy, a little like looking at the night sky.",
      "Weak point: this one is not yet as strong as the other two. It can look like a familiar picture of a nebula, and at the size a website allows, the fine grain visibly breaks up."),
     ("engraving", "The engraving",
      "The light is a line. Each line joins points where the wave is at the same step of its swing, the way a map line joins points of one height. It swells where the electron is more likely to be, and the small beads along it are the mark the atoms leave on the wave.",
      "The film would feel drawn by hand with a needle of light: calm, exact, closest to a print on a wall.",
      "Weak point: it is flat, and a crowd of electrons or a whole chip has no single wave to draw. Those scenes would need lines with a different meaning. Shown very small, the fine lines blend into false rings."),
     ("mist", "The mist",
      "The light is a place you are inside. The electron is a glowing mist in the crystal, and the atoms are the small dark shapes it passes. The star is not an explosion. It is the spot where you look straight down the rows of atoms.",
      "The film would feel like a dive: depth, scale, and something large moving slowly in the dark.",
      "Weak point: the ripples are softer here than in the other two, and it takes by far the longest to make.")]
css = """:root{color-scheme:dark}*{box-sizing:border-box}body{margin:0;background:#0b1017;color:#dfe8ea;font:18px/1.55 ui-serif,Georgia,serif}
header,article>div,footer{max-width:46rem;margin:0 auto;padding:0 20px}header{padding-top:64px;padding-bottom:32px}
h1{font-size:clamp(2rem,5vw,3.2rem);line-height:1.1;font-weight:500;margin:0 0 16px}h2{font-size:2rem;font-weight:500;margin:28px 0 8px}p{margin:0 0 14px}
.row{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:0 10px}.row a{color:inherit;text-decoration:none}.row span{display:block;padding:8px 2px}
video,img{display:block;width:100%;height:auto;background:#0b1017}article{margin:96px 0 0}article img{margin-top:10px}.weak{color:#a9bac0}
a:focus-visible,video:focus-visible{outline:2px solid #9fd0d2;outline-offset:3px}footer{padding-top:80px;padding-bottom:96px;color:#a9bac0}
@media(max-width:700px){.row{grid-template-columns:1fr}}"""
L.reverse()
h = f"""<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Three looks for the electron film</title><style>{css}</style>
<header><h1>Three looks for one moment</h1><p>This is scene 5. One electron, spread out as a wide wave, glides through the crystal and meets one atom that does not belong. All three pictures come from the same calculation. Only the idea of what the light is changes.</p><p>Pick the one the whole film should live in.</p></header>
<main><div class="row">"""
for k, n, *_ in L: h += f'<a href="#{k}"><img src="data:image/jpeg;base64,@{k}@" alt="{n}: small still"><span>{n}</span></a>'
h += "</div>"
for k, n, a, f, w in L:
    h += f'<article id="{k}"><video preload="auto" poster="data:image/jpeg;base64,@{k}@" src="data:video/mp4;base64,{b(D+k+".mp4")}" muted loop playsinline controls aria-label="{n}: three-second test"></video><div><h2>{n}</h2><p>{a}</p><p>{f}</p><p class="weak">{w}</p></div><img src="data:image/jpeg;base64,#{k}#" alt="{n}: the electron as it meets the atom, large still"></article>'
h += """</main><footer><p>The clips last three seconds and show 12 millionths of a billionth of a second. The view is about 30 nanometres wide. Colour is a translation, because an electron has none. In the engraving, the lines are real in the calculation, but no camera could ever see them. In the plate and the mist, contrast is raised so the ripples can be seen. The odd atom is not marked: you only notice it by what the wave does around it.</p></footer>
<script>if(!matchMedia("(prefers-reduced-motion: reduce)").matches){const o=new IntersectionObserver(e=>e.forEach(x=>x.isIntersecting?x.target.play().catch(()=>{}):x.target.pause()),{threshold:.3});document.querySelectorAll("video").forEach(v=>o.observe(v))}</script></html>"""
jpg = lambda k, w, q: base64.b64encode(subprocess.run(["magick", D+k+".png", "-resize", f"{w}x", "-quality", str(q), "jpg:-"], capture_output=True, check=True).stdout).decode()
for k, *_ in L: h = h.replace(f"@{k}@", jpg(k, 1100, 86)).replace(f"#{k}#", jpg(k, 2880, 88))
open(D+"looks.html", "w").write(h); print(len(h)/2**20, "MiB")
