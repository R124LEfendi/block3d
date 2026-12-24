"""Build non-destructive CapCut review timelines from aligned project narration."""
import json, shutil, wave, math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
studio=root/'blocky-studio'
out=root/'portrait/episode-05'
tracks=[]
for name,slug,lang,markers in [
 ('Rocky','loker-ketujuh-indonesia','ID',{1:'Suara dari dalam',3:'Senter Pak Damar',7:'Semenit sebelumnya',10:'Bayu',13:'Kode raket',18:'Taruhan es teh',22:'Loker ketujuh',25:'Pintu membanting',27:'Suara tertukar',31:'Pak Damar ragu',35:'Sorot senter',36:'Tali sepatu',39:'Uji ketukan',43:'Balasan Bayu',45:'Bayu keluar',48:'Dugaan Rocky',52:'Pintu kedua kali',54:'Rocky?',57:'Pintu keluar',59:'Minta ditungguin?',61:'Loker terbuka'}),
 ('Pubed','last-train-global','EN',{1:'Six or thirteen?',5:'Yellow sleeve',8:'The rule',11:'Counting pairs',15:'The flower lady',19:'Last station',22:'The blind',24:'The boy',27:'The fog',29:'The search',31:'Tickets',35:'Maple Street',37:'Memory',41:'Platform light',42:'Missing triangle',44:'The coat',46:'A test',51:'The attendant',54:'Through the glass',57:'Leaving',60:'Zero',62:'Speaker',63:'One passenger'})]:
 p=studio/'projects'/slug
 script=(p/'script.txt').read_text()
 assert script==(root/f'CapCut-05-{name}-{lang}.txt').read_text()
 data=json.loads((p/'words.json').read_text())
 w=data['words']
 assert [x['w'] for x in w]==script.split()
 with wave.open(str(p/'audio/narration.wav')) as a:
  frames=math.ceil(a.getnframes()*30/a.getframerate())
 assert frames>3000 and data['speech_end']>100
 audio=f'{name}-05.wav'
 dst=studio/'public/audio'/audio
 dst.parent.mkdir(exist_ok=True)
 shutil.copyfile(p/'audio/narration.wav',dst)
 shutil.copyfile(p/'audio/capcut/voice.m4a',out/f'{name}.m4a')
 shutil.copyfile(dst,out/f'{name}.wav')
 flagged=set(json.loads((p/'words.json.review').read_text())['missing'])
 lines=[]; beats=[]; i=0
 for j,line in enumerate(filter(str.strip,script.splitlines()),1):
  start=round(w[i]['t']*30) if i else 0
  if j in markers: beats.append(dict(label=markers[j],start=start,word=i))
  tokens=w[i:i+len(line.split())]
  lines.append(dict(start=start,text=line,words=[dict(text=x['w'],f=round(x['t']*30),estimated=i+k in flagged) for k,x in enumerate(tokens)]))
  i+=len(tokens)
 for group in [lines,beats]:
  for a,b in zip(group,group[1:]+[dict(start=frames)]):
   a['duration']=b['start']-a['start']
   assert a['duration']>0,a
 track=dict(name=name,frames=frames,beats=beats,lines=lines,audio='audio/'+audio)
 tracks.append(track)
 (p/'timing.json').write_text(json.dumps(track,ensure_ascii=False,indent=2))
 (out/f'{name}-timing.tsv').write_text('frame_in\tframe_out_exclusive\tseconds\tbeat\n'+''.join(f"{b['start']}\t{b['start']+b['duration']}\t{b['start']/30:.3f}\t{b['label']}\n" for b in beats))
 print(name,frames,len(lines),len(beats),data['speech_end'],w[-1])
(out/'timing.html').write_text((root/'scripts/episode04-review.html').read_text().replace('EP 04','EP 05').replace('Block3D · 04','Block3D · 05').replace('/*TRACKS*/',json.dumps(tracks,ensure_ascii=False)))
(root/'Tempo-05.html').write_text('<!doctype html><meta charset="utf-8"><meta http-equiv="refresh" content="0;url=portrait/episode-05/timing.html"><a href="portrait/episode-05/timing.html">Tempo episode 5</a>')
