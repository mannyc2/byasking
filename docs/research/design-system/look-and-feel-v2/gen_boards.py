import json, os
OUT = "/mnt/project-files/research/design-system/look-and-feel-v2/project"
FONTS = ("https://fonts.googleapis.com/css2?family=Atkinson+Hyperlegible+Next:ital,wght@0,400;0,500;0,700;1,400"
 "&amp;family=Atkinson+Hyperlegible+Mono:wght@400;500&amp;family=Source+Serif+4:ital,opsz,wght@0,8..60,400;0,8..60,600;1,8..60,400"
 "&amp;family=Literata:ital,opsz,wght@0,7..72,400;0,7..72,600;1,7..72,400&amp;family=IBM+Plex+Sans:wght@400;500;600"
 "&amp;family=IBM+Plex+Mono:wght@400;500&amp;display=swap")
SANS = "'Atkinson Hyperlegible Next', system-ui, sans-serif"
SERIF = "'Source Serif 4', Georgia, serif"
MONO = "'Atkinson Hyperlegible Mono', ui-monospace, monospace"
S = dict(bg="#F4F5F7", surface="#FBFBFC", border="#DCE0E5", strong="#C5CBD3", text="#161B22", quiet="#3F4955", muted="#5E6875")
HUE = { # fill, line, text
 "blue": ("#D5E5F3", "#0072B2", "#005A8C"), "orange": ("#FBE6C2", "#B07A00", "#7F5500"),
 "purple": ("#F3DEEA", "#B85F92", "#8A3D69"), "green": ("#CFEDE3", "#009E73", "#00664A"),
 "vermillion": ("#F9DCCB", "#D55E00", "#993F00"), "yellow": ("#F6EFA6", "#C9BB00", "#6B6200")}
PASSAGE = "And how will you inquire, Socrates, into that which you do not know? What will you put forth as the subject of inquiry? And if you find what you want, how will you ever know that this is the thing which you did not know?"

def page(title, w, body, h, bg=S["bg"], color=S["text"]):
    return f"""<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>{title}</title>
<script src="./support.js"></script>
</head>
<body>
<x-dc>
<helmet>
<link rel="stylesheet" href="{FONTS}">
<style>
body{{margin:0}}
</style>
</helmet>
<div style="width: {w}px; box-sizing: border-box; padding: 56px 64px; background: {bg}; color: {color}; font-family: {SANS}; display: flex; flex-direction: column; gap: 36px">
{body}
</div>
</x-dc>
<script type="text/x-dc" data-dc-script data-props='{{"$preview":{{"width":{w},"height":{h}}}}}'>
class Component extends DCLogic {{
  renderVals() {{ return {{}}; }}
}}
</script>
</body>
</html>
"""

def head(title, lede):
    return f"""  <div style="display: flex; flex-direction: column; gap: 10px; max-width: 820px">
    <h1 style="margin: 0; font-family: {SERIF}; font-weight: 600; font-size: 40px; line-height: 1.1; letter-spacing: -0.01em">{title}</h1>
    <p style="margin: 0; font-size: 17px; line-height: 1.55; color: {S['quiet']}">{lede}</p>
  </div>"""

def button(label, primary, font, bg=S["text"], fg=S["surface"]):
    if primary:
        return f'<span style="font: 500 15px {font}; color: {fg}; background: {bg}; border-radius: 6px; padding: 9px 16px">{label}</span>'
    return f'<span style="font: 500 15px {font}; color: {S["text"]}; border: 1px solid {S["strong"]}; border-radius: 6px; padding: 8px 15px">{label}</span>'

# ---------------------------------------------------------------- Board 1: type
TYPE_OPTS = [
 ("A", "Source Serif 4 with Atkinson Hyperlegible Next", "'Source Serif 4', serif", "'Atkinson Hyperlegible Next', sans-serif", "'Atkinson Hyperlegible Mono', monospace",
  "A sober reading serif for the tutor's words. The sans and mono were drawn by the Braille Institute so that look-alike letters (I l 1, O 0, rn m) stay apart.", True),
 ("B", "Literata with IBM Plex Sans", "Literata, serif", "'IBM Plex Sans', sans-serif", "'IBM Plex Mono', monospace",
  "Literata was made for long reading on screens (Google Play Books). Plex is more mechanical and has more character than most UI sans.", False),
 ("C", "Atkinson Hyperlegible Next only", "'Atkinson Hyperlegible Next', sans-serif", "'Atkinson Hyperlegible Next', sans-serif", "'Atkinson Hyperlegible Mono', monospace",
  "One family everywhere, no serif. The plainest and most legible option, at the cost of less difference between the tutor's voice and the app.", False),
]
rows = []
for key, name, serif, sans, mono, why, pick in TYPE_OPTS:
    border = f"2px solid {S['text']}" if pick else f"1px solid {S['border']}"
    rows.append(f"""  <div style="display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 40px; background: {S['surface']}; border: {border}; border-radius: 10px; padding: 32px 36px">
    <div style="display: flex; flex-direction: column; gap: 10px">
      <div style="font: 700 18px {SANS}">{key}. {name}</div>
      {'<div style="font: 500 14px ' + SANS + '; color: ' + S['text'] + '">My pick</div>' if pick else ''}
      <div style="font: 400 14px/1.5 {SANS}; color: {S['quiet']}">{why}</div>
    </div>
    <div style="display: flex; flex-direction: column; gap: 22px">
      <p style="margin: 0; font-family: {serif}; font-size: 21px; line-height: 1.6; max-width: 38em">{PASSAGE}</p>
      <div style="display: flex; align-items: center; gap: 14px; padding: 12px 0; border-top: 1px solid {S['border']}; border-bottom: 1px solid {S['border']}; font-family: {sans}">
        <span style="flex: 1; font-size: 16px; font-weight: 500">Meno's paradox</span>
        <span style="font-size: 14px; color: {S['muted']}">Level 3 of 5</span>
        <span style="font-size: 14px; color: {S['muted']}">Due today</span>
        {button('Review', True, sans)}
      </div>
      <div style="font: 400 15px/1.5 {mono}; color: {S['quiet']}">const learner = yield* Learner<span style="color: {HUE['blue'][2]}">.current</span>  // Il1 O0 rn m</div>
    </div>
  </div>""")
b1 = head("Type: one face for reading, one for the app",
  "The research is plain here: legibility helps and hard-to-read fonts add effort without improving memory. So the choice is about which readable faces you like. Same passage, row and code line in each.") + "\n" + "\n".join(rows) + f"""
  <p style="margin: 0; font-size: 14px; line-height: 1.5; color: {S['muted']}; max-width: 820px">Sources: a hard-to-read font raised extraneous load with no learning gain (Beege et al., 2021, Cognitive Processing). Sans Forgetica, a font built to be hard to read, gave no memory benefit across 731 people (Taylor et al., 2020, Memory).</p>"""

# ---------------------------------------------------------------- Board 2: colour
PALS = [
 ("A", "Slate", dict(bg="#F4F5F7", surface="#FBFBFC", border="#DCE0E5", text="#161B22", quiet="#3F4955", muted="#5E6875", action="#161B22", on="#FBFBFC"),
  "Cool, nearly grey ground. Buttons are ink, so colour only ever means content.", True),
 ("B", "Linen", dict(bg="#F3F2EF", surface="#FBFAF8", border="#DEDBD4", text="#1C1B19", quiet="#47443F", muted="#68645D", action="#1C1B19", on="#FBFAF8"),
  "The same idea on a warmer grey. Softer, but closer to a printed page.", False),
 ("C", "Lake", dict(bg="#F2F5F8", surface="#FAFCFD", border="#D6DEE7", text="#13202E", quiet="#3B4B5C", muted="#586878", action="#1D4ED8", on="#FAFCFD"),
  "A blue-tinted ground with a blue action colour. More familiar, but the buttons now compete with the blue signal.", False),
]
def swatch(c, label, b):
    return f'<div style="display: flex; flex-direction: column; gap: 5px"><div style="height: 44px; border-radius: 6px; background: {c}; border: 1px solid {b}"></div><span style="font-size: 12px; color: inherit">{label}</span><span style="font: 12px {MONO}; opacity: .75">{c}</span></div>'
cols = []
for key, name, p, why, pick in PALS:
    border = f"2px solid {p['text']}" if pick else f"1px solid {p['border']}"
    sw = "".join(swatch(p[k], l, p['border']) for k, l in [("bg","Ground"),("surface","Surface"),("border","Line"),("text","Text"),("quiet","Quiet"),("muted","Muted")])
    hues = "".join(f'<span title="{n}" style="width: 22px; height: 22px; border-radius: 50%; background: {HUE[n][1]}"></span>' for n in ["blue","orange","purple","green","vermillion","yellow"])
    cols.append(f"""    <div style="background: {p['bg']}; color: {p['text']}; border: {border}; border-radius: 10px; padding: 26px; display: flex; flex-direction: column; gap: 20px">
      <div style="display: flex; flex-direction: column; gap: 6px">
        <div style="font: 700 18px {SANS}">{key}. {name}{'<span style="font-weight: 500; font-size: 14px">, the one you kept</span>' if pick else ''}</div>
        <div style="font-size: 14px; line-height: 1.5; color: {p['quiet']}">{why}</div>
      </div>
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 10px">{sw}</div>
      <div style="display: flex; gap: 8px; align-items: center"><span style="font-size: 13px; color: {p['muted']}; margin-right: 4px">Signals</span>{hues}</div>
      <div style="background: {p['surface']}; border: 1px solid {p['border']}; border-radius: 8px; padding: 6px 16px">
        <div style="display: flex; align-items: center; gap: 10px; padding: 11px 0; border-bottom: 1px solid {p['border']}"><span style="flex: 1; font-weight: 500">Meno's paradox</span><span style="font-size: 13px; color: {p['muted']}">Due today</span>{button('Review', True, SANS, p['action'], p['on'])}</div>
        <div style="display: flex; align-items: center; gap: 10px; padding: 11px 0"><span style="flex: 1; font-weight: 500">Recollection</span><span style="font-size: 13px; color: {p['muted']}">Friday</span>{button('Open', False, SANS)}</div>
      </div>
      <p style="margin: 0; font: 18px/1.6 {SERIF}">And if you find what you want, how will you ever know that <span style="background: {HUE['yellow'][0]}; border-radius: 2px; padding: 0 2px">this is the thing</span> which you <span style="text-decoration: underline; text-decoration-color: {HUE['blue'][1]}; text-decoration-thickness: 2px; text-underline-offset: 4px">did not know</span>?</p>
    </div>""")
NIGHT = dict(bg="#15181D", surface="#1C2026", border="#2E343D", text="#E6E9ED", quiet="#B4BCC6", muted="#8F99A5")
NHUE = {"blue": ("#17324A", "#4FA3DB"), "yellow": ("#4A4515", "#E8DA5A")}
b2 = head("Colour: a quiet ground, so colour can teach",
  "Learners look where colour points, and cues help most when they're rare and mark what matters. So the ground and the chrome stay nearly colourless, buttons are ink, and colour is kept for six signals.") + f"""
  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px">
{chr(10).join(cols)}
  </div>
  <div style="display: grid; grid-template-columns: 280px minmax(0, 1fr); gap: 40px; background: {NIGHT['bg']}; color: {NIGHT['text']}; border-radius: 10px; padding: 30px 36px">
    <div style="display: flex; flex-direction: column; gap: 8px"><div style="font: 700 18px {SANS}">Slate at night</div><div style="font-size: 14px; line-height: 1.5; color: {NIGHT['quiet']}">An option, not the default. Dark text on a light ground reads faster for most people, so the stage is light too.</div></div>
    <div style="display: flex; flex-direction: column; gap: 16px">
      <p style="margin: 0; font: 19px/1.6 {SERIF}">And if you find what you want, how will you ever know that <span style="background: {NHUE['yellow'][0]}; border-radius: 2px; padding: 0 2px">this is the thing</span> which you <span style="text-decoration: underline; text-decoration-color: {NHUE['blue'][1]}; text-decoration-thickness: 2px; text-underline-offset: 4px">did not know</span>?</p>
      <div style="display: flex; align-items: center; gap: 10px; padding: 11px 16px; background: {NIGHT['surface']}; border: 1px solid {NIGHT['border']}; border-radius: 8px"><span style="flex: 1; font-weight: 500">Meno's paradox</span><span style="font-size: 13px; color: {NIGHT['muted']}">Due today</span>{button('Review', True, SANS, NIGHT['text'], NIGHT['bg'])}</div>
    </div>
  </div>
  <p style="margin: 0; font-size: 14px; line-height: 1.5; color: {S['muted']}; max-width: 900px">Sources: cues improve retention (g = 0.53) and transfer (g = 0.33) across 103 studies, most when they mark structure or what matters (Schneider et al., 2018). Light mode beat dark for reading and proofreading in both younger and older adults (Piepenbrock et al., 2013). Pleasant, well-made visuals give small gains too (retention g = 0.35, Wong &amp; Adesope, 2021), so beauty is allowed; decoration that carries no meaning is not.</p>"""

# ---------------------------------------------------------------- Board 3: colour that teaches
def node(label, kind=None, hue=None):
    st = f"background: {S['surface']}; border: 1px solid {S['strong']};"
    deco = ""
    if hue:
        f, l, t = HUE[hue]; st = f"background: {f}; border: 2px solid {l};"
    if kind == "struck":
        deco = f"text-decoration: line-through; text-decoration-color: {HUE['vermillion'][1]}; text-decoration-thickness: 2px;"
    if kind == "agreed":
        st = f"background: {S['surface']}; border: 2px solid {HUE['green'][1]}; box-shadow: 0 0 0 3px {HUE['green'][0]};"
    return f'<div style="{st} border-radius: 8px; padding: 14px 16px; font: 16px/1.4 {SANS}; {deco}">{label}</div>'
SIMS = {"blue": ("#0072B2","#3B67B1","#5375B5","#6D6D6D"), "orange": ("#B07A00","#9B8A0B","#8E7C00","#848484"),
 "purple": ("#B85F92","#7E8290","#677494","#7D7D7D"), "green": ("#009E73","#8A8676","#9A9271","#8B8B8B"),
 "vermillion": ("#D55E00","#9E8C00","#817100","#828282")}
FORMS = {"blue": "Links words to a part of the picture: underline in text, outline on the stage",
 "orange": "Second linked thing in the same scene", "purple": "Third, and the last a scene may use",
 "green": "Agreement: a solid ring", "vermillion": "Conflict: struck through"}
sim_rows = "".join(f"""<div style="display: grid; grid-template-columns: 110px repeat(4, 56px) minmax(0, 1fr); gap: 12px; align-items: center; padding: 8px 0; border-top: 1px solid {S['border']}">
  <span style="font-size: 14px; font-weight: 500">{n.capitalize()}</span>{''.join(f'<span style="height: 26px; border-radius: 5px; background: {c}"></span>' for c in SIMS[n])}<span style="font-size: 14px; color: {S['quiet']}">{FORMS[n]}</span></div>""" for n in SIMS)
L = lambda txt, hue: f'<span style="text-decoration: underline; text-decoration-color: {HUE[hue][1]}; text-decoration-thickness: 2px; text-underline-offset: 4px">{txt}</span>'
b3 = head("Colour that links words to the picture",
  "Matching colours between the text and the diagram helped people find the right part faster and remember more. So when the tutor names a premise, that premise lights in the same hue on the stage. Each colour also has a form, because two of them blur for colour-blind learners.") + f"""
  <div style="display: grid; grid-template-columns: minmax(0, 0.9fr) minmax(0, 1.1fr); gap: 40px; background: {S['surface']}; border: 1px solid {S['border']}; border-radius: 10px; padding: 36px">
    <div style="display: flex; flex-direction: column; gap: 18px">
      <p style="margin: 0; font: 20px/1.6 {SERIF}">Meno's trap rests on {L('the first premise', 'blue')}: you either know a thing or you don't. Your tip-of-the-tongue example is a case of {L('half knowing', 'orange')}.</p>
      <p style="margin: 0; font: 20px/1.6 {SERIF}; color: {S['quiet']}">If half knowing is possible, the first premise is false, and the conclusion no longer follows.</p>
    </div>
    <div style="display: flex; flex-direction: column; gap: 14px">
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">
        {node('You either know what you seek or you don’t.', 'struck', 'blue')}
        {node('If you know it, you needn’t inquire.', 'agreed')}
        {node('If you don’t, you can’t recognise it when found.')}
      </div>
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px">
        {node('Half knowing: the word on the tip of your tongue.', None, 'orange')}
        <div></div><div></div>
      </div>
      <div style="height: 1px; background: {S['strong']}; margin: 4px 0"></div>
      {node('So inquiry is impossible.')}
    </div>
  </div>
  <div style="display: grid; grid-template-columns: minmax(0, 1.3fr) minmax(0, 0.7fr); gap: 40px">
    <div>
      <div style="display: grid; grid-template-columns: 110px repeat(4, 56px) minmax(0, 1fr); gap: 12px; font-size: 13px; color: {S['muted']}; padding-bottom: 8px"><span></span><span>Normal</span><span>Deutan</span><span>Protan</span><span>Grey</span><span>Its form</span></div>
      {sim_rows}
    </div>
    <div style="display: flex; flex-direction: column; gap: 12px; font-size: 15px; line-height: 1.5; color: {S['quiet']}">
      <div style="font: 700 16px {SANS}; color: {S['text']}">Rules</div>
      <div>Colour always means something. Nothing is coloured for decoration.</div>
      <div>At most three linked hues in one scene, so each still stands out.</div>
      <div>Every signal also has a form, so it survives colour blindness and greyscale.</div>
      <div>Buttons, borders and navigation stay ink and grey.</div>
    </div>
  </div>
  <p style="margin: 0; font-size: 14px; line-height: 1.5; color: {S['muted']}; max-width: 900px">Sources: colour-coding text to the matching parts of an illustration improved retention and transfer, and eye tracking showed faster search for the matching part (Ozcelik et al., 2009, Computers &amp; Education). Hues start from the Okabe and Ito palette, which was chosen to stay apart for colour-blind viewers; the strip simulates the two common types (Machado et al., 2009).</p>"""


# ---------------------------------------------------------------- Boards 4-7: the session
A = S["text"]; LINE = S["border"]; STRONG = "#A6AEB8"; WAIT = "#B3BAC3"
def u(txt, hue): return f'<span style="text-decoration: underline; text-decoration-color: {HUE[hue][1]}; text-decoration-thickness: 2px; text-underline-offset: 5px">{txt}</span>'
def strike_u(txt):
    return f'<span style="text-decoration: underline line-through; text-decoration-color: {HUE["blue"][1]}; text-decoration-thickness: 2px; text-underline-offset: 5px">{txt}</span>'
def hl(txt): return f'<span style="background: {HUE["yellow"][0]}; border-radius: 2px; padding: 0 3px">{txt}</span>'
def cite(ref): return f'<span style="font: 500 13px {SANS}; color: {S["quiet"]}; border: 1px solid {STRONG}; border-radius: 3px; padding: 2px 6px; white-space: nowrap; vertical-align: 2px">{ref}</span>'
def small_btn(label, kind="plain"):
    if kind == "primary": return f'<span style="font: 500 14px {SANS}; color: {S["surface"]}; background: {A}; border-radius: 6px; padding: 8px 14px; white-space: nowrap">{label}</span>'
    if kind == "bare": return f'<span style="font: 500 14px {SANS}; color: {S["quiet"]}; padding: 8px 6px; white-space: nowrap">{label}</span>'
    return f'<span style="font: 500 14px {SANS}; color: {A}; border: 1px solid {STRONG}; border-radius: 6px; padding: 7px 13px; white-space: nowrap">{label}</span>'

def pnode(label, mode=None, size=16):
    base = f"border-radius: 8px; padding: 14px 16px; font: {size}px/1.4 {SANS};"
    if mode == "conflict":
        f_, l_, t_ = HUE["blue"]
        return f'<div style="{base} background: {f_}; border: 2px solid {l_}; text-decoration: line-through; text-decoration-color: {HUE["vermillion"][1]}; text-decoration-thickness: 2px">{label}</div>'
    if mode == "orange":
        f_, l_, t_ = HUE["orange"]
        return f'<div style="{base} background: {f_}; border: 2px solid {l_}">{label}</div>'
    if mode == "attention":
        return f'<div style="{base} background: {HUE["yellow"][0]}; border: 1px solid {HUE["yellow"][1]}">{label}</div>'
    return f'<div style="{base} background: {S["surface"]}; border: 1px solid {STRONG}">{label}</div>'

def argument(size=16, gap=14):
    return f"""<div style="display: flex; flex-direction: column; gap: {gap}px; width: 100%; max-width: 820px">
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: {gap}px">
        {pnode("You either know what you seek or you don’t.", "conflict", size)}
        {pnode("If you know it, you needn’t inquire.", None, size)}
        {pnode("If you don’t, you can’t recognise it when you find it.", None, size)}
      </div>
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: {gap}px">
        {pnode("Half knowing: the word on the tip of your tongue.", "orange", size)}<div></div><div></div>
      </div>
      <div style="position: relative; height: 22px; margin: 2px 16.6%"><div style="position: absolute; inset: 0 0 auto 0; height: 11px; border: 1.5px solid {STRONG}; border-top: 0; border-radius: 0 0 6px 6px"></div><div style="position: absolute; left: 50%; top: 11px; height: 11px; border-left: 1.5px solid {STRONG}"></div></div>
      <div style="display: flex; justify-content: center"><div style="width: 34%">{pnode("So inquiry is impossible.", "attention", size)}</div></div>
    </div>"""

def stage(height, pad=28, size=16):
    return f"""<section style="background: {S['surface']}; border: 1px solid {LINE}; border-radius: 10px; height: {height}px; box-sizing: border-box; padding: {pad}px; display: flex; flex-direction: column; gap: 20px">
      <div style="display: flex; align-items: baseline; gap: 12px; font: 14px {SANS}; color: {S['muted']}"><span style="flex: 1">Meno 80d–e</span><span>Step 5 of 5</span></div>
      <div style="flex: 1; display: flex; align-items: center; justify-content: center">{argument(size)}</div>
    </section>"""

def topbar(right):
    return f"""<header style="height: 60px; box-sizing: border-box; padding: 0 28px; display: flex; align-items: center; gap: 16px; border-bottom: 1px solid {LINE}">
      <span style="font: 400 15px {SANS}; color: {S['muted']}">Plato’s Meno</span><span style="color: {WAIT}">/</span><span style="font: 500 15px {SANS}">Meno’s paradox</span>
      <span style="flex: 1"></span>{right}
    </header>"""

SAID = f"So if half knowing is possible, {strike_u('the first premise is false')}, and {hl('the conclusion')} no longer follows. {cite('Meno 80e')}"
ASK = "Which premise would Meno try to defend now?"
def ask_input(hint="Type, or press a premise", w="100%"):
    return f"""<div style="display: flex; gap: 10px; align-items: center; width: {w}">
        <div style="flex: 1; height: 44px; box-sizing: border-box; border: 1px solid {STRONG}; border-radius: 6px; background: {S['surface']}; padding: 0 14px; display: flex; align-items: center; font: 16px {SANS}; color: {S['muted']}">{hint}</div>
        {small_btn('Send', 'primary').replace('padding: 8px 14px', 'padding: 12px 18px')}
      </div>"""
def controls():
    return f"""<div style="display: flex; align-items: center; gap: 4px">{small_btn('Back','bare')}{small_btn('Replay','bare')}<span style="flex: 1"></span><span style="font: 13px {SANS}; color: {S['muted']}">Space replays, arrow keys step</span></div>"""

def screen(inner, w=1440, h=900):
    return f'<div style="width: {w}px; height: {h}px; background: {S["bg"]}; border: 1px solid {LINE}; border-radius: 12px; overflow: hidden; display: flex; flex-direction: column; box-shadow: 0 1px 2px rgba(22,27,34,.06)">{inner}</div>'

# A: captions under the stage
sA = screen(topbar(small_btn('Transcript') + small_btn('Sources') + small_btn('End','bare')) + f"""
  <div style="flex: 1; display: flex; flex-direction: column; gap: 26px; padding: 24px 28px 28px">
    {stage(430)}
    <div style="width: 780px; align-self: center; display: flex; flex-direction: column; gap: 16px">
      <p style="margin: 0; font: 15px/1.5 {SANS}; color: {S['muted']}">You: sometimes a word is on the tip of my tongue. I know it and I don’t.</p>
      <p style="margin: 0; font: 22px/1.55 {SERIF}">{SAID}</p>
      <p style="margin: 0; font: 600 22px/1.4 {SERIF}">{ASK}</p>
      {ask_input()}
      {controls()}
    </div>
  </div>""")
bA = head("Session A: the words sit under the picture",
  "No side panel. The tutor’s current words, the question and your answer sit right under the stage, like captions, so the eye never travels far between a phrase and the premise it lights. Earlier beats open as a transcript.") + "\n  " + sA + f"""
  <p style="margin: 0; font-size: 14px; line-height: 1.5; color: {S['muted']}; max-width: 900px">My pick. Words placed next to the picture they describe, and shown as it changes, help people learn more than the same words set apart (contiguity, d = 0.89 across studies, Ginns 2006; also Schroeder &amp; Cenkci 2018). The stage gets the full width, and the design doc’s “collapses to captions” becomes the default.</p>"""

# B: a quiet column
sB = screen(topbar(small_btn('Sources') + small_btn('End','bare')) + f"""
  <div style="flex: 1; display: grid; grid-template-columns: minmax(0, 1fr) 440px; min-height: 0">
    <div style="padding: 24px 28px; display: flex; flex-direction: column; gap: 14px">{stage(700)}{controls()}</div>
    <aside style="border-left: 1px solid {LINE}; padding: 28px 32px; display: flex; flex-direction: column; gap: 22px">
      <div style="display: flex; flex-direction: column; gap: 14px; font: 16px/1.55 {SERIF}; color: {S['muted']}">
        <p style="margin: 0">Meno says inquiry is impossible. Here is his argument.</p>
        <p style="margin: 0">It rests on the first premise: you either know a thing or you don’t.</p>
        <p style="margin: 0; font: 15px/1.5 {SANS}; padding-left: 20px">Sometimes a word is on the tip of my tongue. I know it and I don’t.</p>
        <p style="margin: 0">That is a case of half knowing.</p>
      </div>
      <div style="height: 1px; background: {LINE}"></div>
      <p style="margin: 0; font: 20px/1.55 {SERIF}">{SAID}</p>
      <p style="margin: 0; font: 600 20px/1.4 {SERIF}">{ASK}</p>
      <span style="flex: 1"></span>
      {ask_input()}
    </aside>
  </div>""")
bB = head("Session B: a quiet column",
  "The doc’s layout, redone. The column is the same grey as the page with one hairline, no boxes or bubbles. Earlier beats fade above, your own words are set in the app face and indented, the current beat and question are in the reading face.") + "\n  " + sB + f"""
  <p style="margin: 0; font-size: 14px; line-height: 1.5; color: {S['muted']}; max-width: 900px">Familiar and keeps the whole conversation in view. The cost is distance: the linked phrase sits up to 900 px from the premise it lights.</p>"""

# C: a script
def line(who, text, current=False):
    face = SERIF if who == "Tutor" else SANS
    size = "20px/1.55" if current else ("16px/1.55" if who == "Tutor" else "15px/1.5")
    col = S['text'] if current else S['muted']
    return f'<div style="display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 16px; align-items: baseline"><span style="font: 13px {SANS}; color: {S["muted"]}">{who}</span><p style="margin: 0; font: {size} {face}; color: {col}">{text}</p></div>'
sC = screen(topbar(small_btn('Sources') + small_btn('End','bare')) + f"""
  <div style="flex: 1; display: grid; grid-template-columns: 480px minmax(0, 1fr); min-height: 0">
    <aside style="border-right: 1px solid {LINE}; padding: 28px 32px; display: flex; flex-direction: column; gap: 18px; background: {S['surface']}">
      {line('Tutor', 'Meno says inquiry is impossible. Here is his argument.')}
      {line('Tutor', 'It rests on the first premise: you either know a thing or you don’t.')}
      {line('You', 'Sometimes a word is on the tip of my tongue. I know it and I don’t.')}
      {line('Tutor', 'That is a case of half knowing.')}
      {line('Tutor', SAID, True)}
      <div style="display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 16px"><span></span><p style="margin: 0; font: 600 20px/1.4 {SERIF}">{ASK}</p></div>
      <span style="flex: 1"></span>
      <div style="display: grid; grid-template-columns: 56px minmax(0, 1fr); gap: 16px; align-items: center"><span style="font: 13px {SANS}; color: {S['muted']}">You</span>{ask_input('Type, or press a premise')}</div>
    </aside>
    <div style="padding: 24px 28px; display: flex; flex-direction: column; gap: 14px">{stage(700)}{controls()}</div>
  </div>""")
bC = head("Session C: a script",
  "The conversation reads like a play: who speaks sits in a narrow margin, what they said beside it. It reads top to bottom on the left, then the eye goes right to the picture, the way a page of notes sits beside a figure.") + "\n  " + sC + f"""
  <p style="margin: 0; font-size: 14px; line-height: 1.5; color: {S['muted']}; max-width: 900px">The clearest record of who said what, and the transcript is never hidden. It shares B’s distance problem, mirrored.</p>"""

# Phone: A on a phone
def phone(inner):
    return f'<div style="width: 390px; height: 844px; background: {S["bg"]}; border: 1px solid {LINE}; border-radius: 28px; overflow: hidden; display: flex; flex-direction: column">{inner}</div>'
mini_bar = f'<header style="height: 52px; padding: 0 18px; display: flex; align-items: center; gap: 10px; border-bottom: 1px solid {LINE}"><span style="font: 500 15px {SANS}; flex: 1">Meno’s paradox</span>{small_btn("Transcript")}</header>'
def mini_stage():
    return f"""<section style="margin: 14px; background: {S['surface']}; border: 1px solid {LINE}; border-radius: 10px; padding: 14px; display: flex; flex-direction: column; gap: 10px">
      <div style="display: flex; font: 13px {SANS}; color: {S['muted']}"><span style="flex: 1">Meno 80d–e</span><span>5 of 5</span></div>
      <div style="display: flex; flex-direction: column; gap: 8px">
        {pnode("You either know what you seek or you don’t.", "conflict", 14)}
        {pnode("Half knowing: the word on the tip of your tongue.", "orange", 14)}
        {pnode("If you know it, you needn’t inquire.", None, 14)}
        {pnode("If you don’t, you can’t recognise it when you find it.", None, 14)}
        {pnode("So inquiry is impossible.", "attention", 14)}
      </div>
    </section>"""
p1 = phone(mini_bar + mini_stage() + f"""
  <div style="padding: 4px 18px 18px; display: flex; flex-direction: column; gap: 12px">
    <p style="margin: 0; font: 18px/1.5 {SERIF}">{SAID}</p>
    <p style="margin: 0; font: 600 18px/1.4 {SERIF}">{ASK}</p>
    {ask_input('Type, or tap a premise')}
  </div>""")
tline = lambda who, t: f'<div style="display: flex; flex-direction: column; gap: 4px"><span style="font: 13px {SANS}; color: {S["muted"]}">{who}</span><p style="margin: 0; font: {"16px/1.5 " + SERIF if who == "Tutor" else "15px/1.5 " + SANS}">{t}</p></div>'
p2 = phone(f'<header style="height: 52px; padding: 0 18px; display: flex; align-items: center; border-bottom: 1px solid {LINE}"><span style="font: 500 15px {SANS}; flex: 1">Transcript</span>{small_btn("Close","bare")}</header>' + f"""
  <div style="padding: 20px 18px; display: flex; flex-direction: column; gap: 18px; background: {S['surface']}; flex: 1">
    {tline('Tutor', 'Meno says inquiry is impossible. Here is his argument.')}
    {tline('Tutor', 'It rests on the first premise: you either know a thing or you don’t.')}
    {tline('You', 'Sometimes a word is on the tip of my tongue. I know it and I don’t.')}
    {tline('Tutor', 'That is a case of half knowing.')}
    {tline('Tutor', SAID)}
    <p style="margin: 0; font: 14px/1.5 {SANS}; color: {S['muted']}">Tap a line to replay that beat on the stage.</p>
  </div>""")
bP = head("Session A on a phone",
  "The stage stacks its premises, the words and the question sit under it, and the transcript opens over everything.") + f"""
  <div style="display: flex; gap: 48px; align-items: flex-start">{p1}{p2}</div>"""


# ---------------------------------------------------------------- Board 4-5: the session (agreed content, 2026-12-15)
def own_node(label, size=17):
    return f'<div style="border-radius: 8px; padding: 14px 16px; font: {size}px/1.4 {SANS}; background: {S["surface"]}; border: 2px dashed {A}">{label}</div>'
def guess_line(text, size=14):
    return f'<div style="display: flex; gap: 10px; align-items: baseline; font: {size}px/1.4 {SANS}; color: {S["quiet"]}; padding: 6px 2px 0"><span>{text}</span><span style="font-weight: 500; color: {A}; text-decoration: underline; text-underline-offset: 3px">Change</span></div>'
def menu():
    item = lambda t, last=False: f'<div style="padding: 9px 14px; font: 15px {SANS}; {"" if last else "border-bottom: 1px solid " + LINE}">{t}</div>'
    return f'<div style="position: absolute; left: calc(100% + 10px); top: 0; width: 230px; background: {S["surface"]}; border: 1px solid {STRONG}; border-radius: 8px; box-shadow: 0 6px 20px rgba(22,27,34,.10); z-index: 2">{item("Why the tutor thinks this")}{item("Not what I meant")}{item("Remove", True)}</div>'
def more_btn():
    return f'<span style="position: absolute; right: 8px; top: 8px; width: 28px; height: 28px; border-radius: 6px; border: 1px solid {STRONG}; background: {S["surface"]}; display: grid; place-items: center; font: 700 16px/1 {SANS}; color: {S["quiet"]}">···</span>'
def track(n=5, cur=4, w="100%"):
    dots = "".join(f'<span style="width: {14 if i == cur else 10}px; height: {14 if i == cur else 10}px; border-radius: 50%; background: {A if i <= cur else S["surface"]}; border: 1.5px solid {A if i <= cur else STRONG}; position: relative; z-index: 1"></span>' for i in range(n))
    return f'<div style="position: relative; display: flex; justify-content: space-between; align-items: center; width: {w}"><div style="position: absolute; left: 6px; right: 6px; top: 50%; height: 1.5px; background: {STRONG}"></div>{dots}</div>'

def session_map(size=17, gap=16):
    hover = f'<div style="position: relative">{pnode("If you know it, you needn’t inquire.", None, size).replace("border: 1px solid " + STRONG, "border: 1.5px solid " + A)}</div>'
    half = f'<div style="position: relative">{own_node("Half knowing: the word on the tip of your tongue.", size)}{more_btn()}{menu()}{guess_line("I read your example as half knowing.")}</div>'
    return f"""<div style="display: flex; flex-direction: column; gap: {gap}px; width: 100%; max-width: 900px">
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: {gap}px">
        {pnode("You either know what you seek or you don’t.", "conflict", size)}
        {hover}
        {pnode("If you don’t, you can’t recognise it when you find it.", None, size)}
      </div>
      <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: {gap}px">{half}<div></div><div></div></div>
      <div style="position: relative; height: 22px; margin: 0 16.6%"><div style="position: absolute; inset: 0 0 auto 0; height: 11px; border: 1.5px solid {STRONG}; border-top: 0; border-radius: 0 0 6px 6px"></div><div style="position: absolute; left: 50%; top: 11px; height: 11px; border-left: 1.5px solid {STRONG}"></div></div>
      <div style="display: flex; justify-content: center"><div style="width: 34%">{pnode("So inquiry is impossible.", "attention", size)}</div></div>
    </div>"""

ASKBAR = lambda hint, w: f"""<div style="display: flex; gap: 10px; align-items: center; width: {w}">
      <div style="flex: 1; height: 44px; box-sizing: border-box; border: 1px solid {STRONG}; border-radius: 6px; background: {S['surface']}; padding: 0 14px; display: flex; align-items: center; font: 16px {SANS}; color: {S['muted']}">{hint}</div>
      {small_btn('Send').replace('padding: 7px 13px', 'padding: 11px 17px')}
    </div>"""

sS = screen(f"""<header style="height: 56px; box-sizing: border-box; padding: 0 28px; display: flex; align-items: center; gap: 14px">
      <span style="font: 500 15px {SANS}">Meno’s paradox <span style="font-weight: 400; color: {S['muted']}">from Plato’s Meno</span></span>
      <span style="flex: 1"></span>{small_btn('End session','bare')}
    </header>
    <div style="flex: 1; display: flex; flex-direction: column; gap: 16px; padding: 0 20px 20px; min-height: 0">
      <section style="flex: 1; background: {S['surface']}; border: 1px solid {LINE}; border-radius: 12px; padding: 22px 32px 20px; display: flex; flex-direction: column; gap: 20px">
        <div style="display: flex; font: 14px {SANS}; color: {S['muted']}"><span style="flex: 1">Meno 80d–e</span></div>
        <div style="display: flex; justify-content: center; padding-top: 4px">{session_map()}</div>
        <span style="flex: 1"></span>
        <div style="width: 760px; align-self: center; display: flex; flex-direction: column; gap: 10px; text-align: center">
          <p style="margin: 0; font: 22px/1.55 {SERIF}">So if half knowing is possible, {strike_u('the first premise is false')}, and {hl('the conclusion')} no longer follows.</p>
          <p style="margin: 0; font: 600 22px/1.45 {SERIF}">Which premise would Meno try to defend now?</p>
        </div>
        <div style="display: flex; align-items: center; gap: 20px; margin-top: 6px">
          <span style="font: 13px {SANS}; color: {S['muted']}; width: 160px">Step 5 of 5</span>
          <div style="flex: 1; display: flex; justify-content: center">{track(5, 4, "360px")}</div>
          <span style="font: 13px {SANS}; color: {S['muted']}; width: 160px; text-align: right">Space replays, arrow keys step</span>
        </div>
      </section>
      <div style="align-self: center">{ASKBAR('Press a premise, or type your answer', '760px')}</div>
    </div>""")

KEY = [("Stage", "The argument map fills the screen. It is the thing being worked on."),
       ("Tutor’s words", "Captions on the stage. Underlined and highlighted phrases light the same part of the map."),
       ("Answering", "Press a premise first. The box below only waits, for when typing is easier."),
       ("Your work", "Your example became a node in the map, dashed because it’s yours. It stays in the skill."),
       ("A stated guess", "“I read your example as half knowing.” Change it right there."),
       ("Why", "On any item’s menu, beside Not what I meant and Remove. Never a label on every tile.")]
key = "".join(f'<div style="display: flex; flex-direction: column; gap: 4px"><span style="font: 700 15px {SANS}">{i+1}. {t}</span><span style="font: 14px/1.5 {SANS}; color: {S["quiet"]}">{d}</span></div>' for i, (t, d) in enumerate(KEY))
bS = head("Session: the stage is the conversation",
  "Drawn from the list we agreed. No chat panel and no transcript: the tutor’s words sit on the stage, the answer happens on the stage, and what the learner says becomes part of the map. Earlier steps replay from the dots.") + "\n  " + sS + f"""
  <div style="display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 22px 40px; max-width: 1440px">{key}</div>"""

# phone
def pmini(label, mode=None): return pnode(label, mode, 14).replace("padding: 14px 16px", "padding: 10px 12px")
pS = phone(f"""<header style="height: 52px; padding: 0 18px; display: flex; align-items: center; gap: 10px"><span style="font: 500 15px {SANS}; flex: 1">Meno’s paradox</span>{small_btn('End','bare')}</header>
  <section style="flex: 1; margin: 0 12px; background: {S['surface']}; border: 1px solid {LINE}; border-radius: 12px; padding: 14px; display: flex; flex-direction: column; gap: 8px">
    <div style="font: 13px {SANS}; color: {S['muted']}">Meno 80d–e</div>
    {pmini("You either know what you seek or you don’t.", "conflict")}
    <div>{own_node("Half knowing: the word on the tip of your tongue.", 14).replace("padding: 14px 16px", "padding: 10px 12px")}{guess_line("I read your example as half knowing.", 13)}</div>
    {pmini("If you know it, you needn’t inquire.")}
    {pmini("If you don’t, you can’t recognise it when you find it.")}
    {pmini("So inquiry is impossible.", "attention")}
    <span style="flex: 1"></span>
    <p style="margin: 0; font: 17px/1.5 {SERIF}">So if half knowing is possible, {strike_u('the first premise is false')}, and {hl('the conclusion')} no longer follows.</p>
    <p style="margin: 0; font: 600 17px/1.4 {SERIF}">Which premise would Meno try to defend now?</p>
    <div style="padding: 6px 4px 0">{track(5, 4)}</div>
  </section>
  <div style="padding: 12px">{ASKBAR('Tap a premise, or type', '100%')}</div>""")
bSP = head("Session on a phone", "The map stacks, the captions sit at the foot of the stage, and the step dots replay.") + f"\n  {pS}"
boards = [("Main.dc.html", "Type", b1, 1280, 1400), ("Colour.dc.html", "Colour", b2, 1280, 1420), ("Linking.dc.html", "Colour that links", b3, 1280, 1240),
 ("Session.dc.html", "Session", bS, 1568, 1380), ("SessionPhone.dc.html", "Session on a phone", bSP, 520, 1220)]
for f, t, b, w, h in boards:
    open(os.path.join(OUT, f), "w").write(page(t, w, b, h))
canvas = {"v": 3, "createdOnFiles": {"v": 1, "at": "2026-12-04T12:58:00Z"}, "title": "Socratic tutor: look and feel options", "launch": {"view": "canvas"}, "pages": [],
 "boards": {"Main.dc.html": {"x": 0, "y": 0, "w": 1280, "h": 1400, "title": "Type"},
            "Colour.dc.html": {"x": 1360, "y": 0, "w": 1280, "h": 1420, "title": "Colour"},
            "Linking.dc.html": {"x": 2720, "y": 0, "w": 1280, "h": 1240, "title": "Colour that links words to the picture"},
            "Session.dc.html": {"x": 0, "y": 1560, "w": 1568, "h": 1380, "title": "Session"},
            "SessionPhone.dc.html": {"x": 1648, "y": 1560, "w": 520, "h": 1220, "title": "Session on a phone"}},
 "order": ["Main.dc.html", "Colour.dc.html", "Linking.dc.html", "Session.dc.html", "SessionPhone.dc.html"], "notes": {}, "designSystems": []}
open(os.path.join(OUT, "canvas.json"), "w").write(json.dumps(canvas, ensure_ascii=False))
print("ok")
