import sys, pathlib
d = pathlib.Path(__file__).parent
core = (d/'core.js').read_text().replace("if (typeof module !== 'undefined')", "if (typeof module !== 'undefined' && module.exports)")
html = (d/'shell.html').read_text().replace('/*CORE*/', core).replace('/*GAME*/', (d/'game.js').read_text())
out = d.parent/'index.html'
out.write_text(html)
print(out, len(html))
