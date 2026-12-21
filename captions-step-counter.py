import json
from pathlib import Path
def timecode(s):
 n=round(s*100)
 return f'0:{n//6000:02}:{n//100%60:02}.{n%100:02}'
def write(vo,dst):
 rows=['''[Script Info]
ScriptType: v4.00+
PlayResX: 1080
PlayResY: 1920
[V4+ Styles]
Format: Name, Fontname, Fontsize, PrimaryColour, SecondaryColour, OutlineColour, BackColour, Bold, Italic, Underline, StrikeOut, ScaleX, ScaleY, Spacing, Angle, BorderStyle, Outline, Shadow, Alignment, MarginL, MarginR, MarginV, Encoding
Style: Default,DejaVu Sans,54,&H00FFFBED,&H00FAE730,&H00130C01,&H00130C01,-1,0,0,0,100,100,0,0,1,3,0,5,85,85,0,1
[Events]
Format: Layer, Start, End, Style, Name, MarginL, MarginR, MarginV, Effect, Text''']
 for c in vo:
  w=c['words']
  assert w and ' '.join(x[0] for x in w).split()==c['text'].split()
  k=0
  while k<len(w):
   j=k+1
   while j<len(w) and j-k<4 and len(' '.join(x[0] for x in w[k:j+1]))<=23:j+=1
   end=c['at']+(w[j][1] if j<len(w) else c['dur'])
   label=' '.join(x[0] for x in w[k:j-1])+r' {\c&HFAE730&}'+w[j-1][0]
   rows.append('Dialogue: 0,'+timecode(c['at']+w[k][1])+','+timecode(end)+r',Default,,0,0,0,,{\pos(540,1660)}'+label.strip())
   k=j
 Path(dst).write_text('\n'.join(rows)+'\n')
if __name__=='__main__':
 write(json.loads(Path('episode-input/timed-fixture.json').read_text())['race']['voiceover'],'episode-input/steps.ass')
