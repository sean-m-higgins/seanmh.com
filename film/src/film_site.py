"""Writes the film for the site: src/lib/film/one-prompt.js (the drawing) and one-prompt.json (the paths). Run after any change to the film.  python3 film_site.py"""
import json, shutil
from film_page import D, OUT, heart_js, lettering
to = D+"../../src/lib/film/"
s = "// Made by film/src/film_site.py from heart.js, film.js and emulsion.glsl. Change those, not this.\n// @ts-nocheck\n"+heart_js()+"\n"+open(D+"film.js").read()
s += f"\nconst B={json.dumps(open(D+'emulsion.glsl').read())},X={json.dumps(lettering())};\n/** Draws on a canvas: draw(frame). Null where WebGL 2 cannot do it. */\nexport async function start(canvas, J) {{ const h = await heart(canvas, J, B); return h && film(h, X); }}\n"
open(to+"one-prompt.js", "w").write(s); shutil.copyfile(OUT+"heart.json", to+"one-prompt.json"); print(len(s))
