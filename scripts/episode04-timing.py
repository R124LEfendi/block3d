"""Build non-destructive CapCut review timelines from aligned project narration."""
import json, shutil, wave, math
from pathlib import Path
root=Path(__file__).resolve().parents[1]
studio=root/'blocky-studio'
out=root/'portrait/episode-4'
tracks=[]
for name,slug,lang,markers in [
 ('Rocky','hujan-terbalik-indonesia','ID',{1:'Hujan terbalik',3:'Bak Pak Udin',5:'Kebun kelas',9:'Tutorial Bimo',13:'Ember terbuka',16:'Payung terbalik',19:'Cabai layu',22:'Foto Nenek',25:'Benih terakhir',27:'Payung Ibu',30:'Aturan sirene',32:'Air di atap',34:'Buka jalan',36:'Sirene kedua',39:'Gelas pertama',43:'Hasil lomba',44:'Dua bulan kemudian',47:'Antrean'}),
 ('Pubed','glass-tears-global','EN',{1:'One tear',3:'Glass town',5:'The lost sock',6:'The sprinkler',8:'Secret lenses',11:'The wave',14:'Distress signal',17:'The tower',19:'The lunch box',22:'First beam',26:'The staircase',28:'Eleven lenses',30:'Empty socket',31:'No tears',34:'The sock story',36:'Finn’s fear',38:'The hug',41:'The channel',44:'Breakfast',48:'Third bowl'})]:
 p=studio/'projects'/slug
 script=(p/'script.txt').read_text()
 assert script==(root/f'CapCut-04-{name}-{lang}.txt').read_text()
 data=json.loads((p/'words.json').read_text())
 w=data['words']
 assert [x['w'] for x in w]==script.split()
 with wave.open(str(p/'audio/narration.wav')) as a:
  frames=math.ceil(a.getnframes()*30/a.getframerate())
 assert frames>3000 and data['speech_end']>100
 audio=f'{name}-04.wav'
 dst=studio/'public/audio'/audio
 dst.parent.mkdir(exist_ok=True)
 shutil.copyfile(p/'audio/narration.wav',dst)
 shutil.copyfile(p/'audio/capcut/voice.m4a',out/f'{name}.m4a')
 shutil.copyfile(dst,out/f'{name}.wav')
 missing=(p/'voice-check.txt').read_text().splitlines()[0].split('interpolated')[1].split(';')[0].removeprefix(': ')
 flagged=set()
 for phrase in (['buru-buru','anak-anak','antarkelas. Hadiahnya jalan-jalan','tiga puluh','ujung gang. Di sana, tiga puluh','Ky.','atap seng warung Bu Tini,','di bawahnya,','buru-buru','Kukira','Gara-gara'] if lang=='ID' else ['lunch box','lunch box.',"twelve o'clock,"]):
  seq=phrase.split()
  idx=next(i for i in range(max(flagged,default=-1)+1,len(w)) if [x['w'] for x in w[i:i+len(seq)]]==seq)
  flagged.update(range(idx,idx+len(seq)))
 assert ', '.join(w[k]['w'] for k in sorted(flagged))==missing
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
(out/'timing.html').write_text((root/'scripts/episode04-review.html').read_text().replace('/*TRACKS*/',json.dumps(tracks,ensure_ascii=False)))
