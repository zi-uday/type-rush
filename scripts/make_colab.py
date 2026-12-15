"""Rebuild colab/TYPE_RUSH_COLAB.ipynb from dist-single/index.html (run `npm run build:single` first)."""
import base64, gzip, os, sys
import nbformat as nbf  # pip install nbformat

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, 'colab', 'TYPE_RUSH_COLAB.ipynb')
html = open(os.path.join(ROOT, 'dist-single', 'index.html'),'rb').read()
b64 = base64.b64encode(gzip.compress(html, 9)).decode()
chunks = [b64[i:i+100] for i in range(0, len(b64), 100)]
nb = nbf.v4.new_notebook()
md = lambda s: nbf.v4.new_markdown_cell(s)
code = lambda s: nbf.v4.new_code_cell(s)
nb.cells = [
md("""# TYPE RUSH — Colab edition

A keyboard racing game: your real typing speed drives your car against AI opponents.

> Just want to play? The permanent website is **https://type-rush.vercel.app**. This notebook is an independent way to run the same game from Google Colab.

**How to play in Colab**
1. **Runtime → Run all** (or run the cells one by one, top to bottom).
2. The last setup cell starts a **Gradio** server and prints a **public `https://….gradio.live` link**. Open it in a new browser tab for the best experience (full screen, sound, keyboard focus). The game also appears inline below that cell.
3. Pick a difficulty, track and mode, press **PLAY NOW**, wait for 3‑2‑1‑GO and type the highlighted word, then **space**. Red letters must be fixed with **Backspace**. **Esc** quits a race.
4. After every race you get the full analytics dashboard (WPM and accuracy charts, you vs every AI, skill analysis, tips).

**Modes:** Quick Race · Practice · Time Trial (30/60/120 s) · Championship (4 races, points) · Challenge (5 levels).

*Notes:* everything (racing engine, AI, typing engine, analytics, sounds) runs in your browser, so typing is instant even though Colab is a remote machine. Stats are saved in the browser's localStorage for the page you play on; a new Gradio link is a new site, so it starts a fresh profile. The public link lasts up to 72 hours or until you stop the runtime.
"""),
md("## 1 · Install dependencies"),
code("%pip install -q \"gradio>=4.44\""),
md("## 2 · Unpack the game assets\nThe complete game (React + Canvas + Recharts build, all sounds synthesised in code) is embedded below as one compressed HTML file, so nothing else has to be downloaded."),
code("import base64, gzip, os, pathlib\n\nGAME_B64 = (\n" + "\n".join(f'    "{c}"' for c in chunks) + "\n)\n\nGAME_DIR = pathlib.Path(os.getcwd()) / 'typerush'\nGAME_DIR.mkdir(exist_ok=True)\nGAME_FILE = GAME_DIR / 'index.html'\nGAME_FILE.write_bytes(gzip.decompress(base64.b64decode(GAME_B64)))\nGAME_HTML = GAME_FILE.read_text(encoding='utf-8')\nassert '<div id=\"root\">' in GAME_HTML and 'TYPE RUSH' in GAME_HTML, 'game file is corrupted'\nprint(f'✅ Game unpacked to {GAME_FILE} ({len(GAME_HTML)/1024:.0f} KB)')"),
md("## 3 · Launch the game with Gradio (public link)\nRun this cell, then click the `https://….gradio.live` URL it prints. Set `SHARE = False` if you only want the inline view."),
code('''import html, gradio as gr

SHARE = True          # public temporary URL (*.gradio.live)
HEIGHT = 1050         # height of the game frame in pixels

def game_frame(height=HEIGHT):
    # srcdoc keeps the whole game in one self-contained frame; scripts, canvas,
    # Web Audio and localStorage all work inside it.
    return (f'<iframe title="TYPE RUSH" srcdoc="{html.escape(GAME_HTML, quote=True)}" '
            f'style="width:100%;height:{height}px;border:0;border-radius:14px;background:#0b0d10" '
            'allow="autoplay; fullscreen"></iframe>')

with gr.Blocks(title="TYPE RUSH") as demo:
    gr.Markdown("## TYPE RUSH\\nClick inside the game, press **PLAY NOW**, pick a mode and type. Your typing speed is your engine.")
    gr.HTML(game_frame())

try:
    demo.close()
except Exception:
    pass
demo.launch(share=SHARE, inline=True, height=HEIGHT + 120, prevent_thread_lock=True)'''),
md("## 4 · (Optional) Play directly in this notebook, no Gradio\nIf the Gradio link is blocked on your network, this cell renders the same game straight into Colab's output area."),
code('''import warnings
warnings.filterwarnings('ignore', message='Consider using IPython.display.IFrame')
from IPython.display import HTML, display
display(HTML(game_frame(1000)))'''),
md("""## 5 · Stop / troubleshoot
* **Keys don't register:** click once inside the typing box (or press any letter key; the game refocuses itself).
* **No sound:** browsers only allow audio after a click; use the speaker or sound-settings buttons at the top of the game. Music is off by default.
* **Link expired:** re-run cell 3 for a new link.
* **Stop the server:** run the cell below."""),
code("demo.close()"),
]
nb.metadata = {"colab": {"provenance": [], "name": "TYPE_RUSH_COLAB.ipynb"}, "kernelspec": {"name": "python3", "display_name": "Python 3"}, "language_info": {"name": "python"}}
nbf.write(nb, OUT)
print('written', len(b64)//1024, 'KB b64')
