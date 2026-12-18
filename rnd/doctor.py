"""Select a medical narrator and request only the two review lines."""
import json,os,urllib.request,subprocess
key=os.environ["ELEVENLABS_API_KEY"]
req=urllib.request.Request("https://api.elevenlabs.io/v1/shared-voices?search=doctor&language=en&gender=male&page_size=50",headers={"xi-api-key":key})
with urllib.request.urlopen(req) as resp:
    voices=json.load(resp)["voices"]
def score(v):
    text=(v["name"]+" "+(v.get("description") or "")).lower()
    return sum(w in text for w in ["medical","doctor","warm","professional","calm","authoritative","educational","american","trustworthy"])-10*sum(w in text for w in ["villain","impersonation","horror","character","mad scientist"])
v=max(voices,key=score)
print(v["name"],score(v),flush=True)
assert score(v)>=2
lines=[dict(voice=v["voice_id"],file=f"doctor-{i}.mp3",text=t) for i,t in enumerate(["Which contains more water, your brain or your lungs?","Your brain is about seventy-three percent water."])]
with open("rnd/doctor.json","w") as f:
    json.dump(dict(narrator=v["name"],voiceover=lines),f)
subprocess.run(["python","scripts/generate-race-vo.py","rnd/doctor.json"],check=True)
