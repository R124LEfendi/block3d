"""Run from the studio. Exercise frame boundaries without rendering or TTS."""
import json
from pathlib import Path
import subprocess
import sys
from tempfile import TemporaryDirectory

def run(*args, reject=False):
    result = subprocess.run(args, text=True, capture_output=True)
    if reject:
        assert result.returncode and "Drama requires" in result.stderr, result.stderr
    elif result.returncode:
        raise RuntimeError(result.stderr + result.stdout)

with TemporaryDirectory() as tmp:
    p = Path(tmp)
    shot = dict(id="one", set="fireStreet", look="DUSK_MAGENTA", actors=[], sound="hit",
                camera={"keys":[dict(f=0,pos=[0,4,10],target=[0,2,0])]})
    for frames in (3000,3001,599,901,600,900):
        silent = frames < 2000
        story = dict(format="slapstick" if silent else "drama", audio="audio/test.wav",
                     shots=[shot], endHoldFrames=0)
        if silent:
            (p/"words.json").unlink(missing_ok=True)
            story.update(durationFrames=frames, shots=[shot,dict(shot,id="two",startFrame=300)])
        else:
            (p/"words.json").write_text(json.dumps(dict(speech_end=frames/30,words=[dict(w="Go",t=0,end=frames/30)])))
        (p/"story.json").write_text(json.dumps(story))
        reject = frames in (3000,599,901)
        run("node_modules/.bin/tsx","scripts/build-video.ts",p,reject=reject)
        if not reject:
            final = json.loads((p/"final.json").read_text())
            assert sum(s["frames"] for s in final["shots"]["shots"]) == frames
            assert bool(final["captions"]) != silent
            run(sys.executable,Path(__file__).with_name("check-story.py"),p)
            if silent:
                run("node_modules/.bin/tsx","scripts/storyboard.ts",p)
                run(sys.executable,"scripts/mix_audio.py","-",p/"story.json",p/"test.wav","--sounds",p/"sounds.json")
                import wave
                with wave.open(str(p/"test.wav")) as wav:
                    assert wav.getnframes()*30 == frames*wav.getframerate()
        print("OK",frames,"rejected" if reject else "accepted")
