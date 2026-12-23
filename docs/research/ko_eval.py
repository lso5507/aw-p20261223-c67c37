import json,sys,time,urllib.request,subprocess,re,os
P=[("위로","오늘 회사에서 큰 실수를 해서 하루 종일 기분이 안 좋아. 뭐라고 말 좀 해 줘."),
("업무메일","거래처에 납기를 일주일 미뤄 달라고 부탁하는 이메일을 정중한 존댓말로 써 줘. 이유는 부품 수급 지연이야."),
("반말","지금부터 친한 친구처럼 반말로만 대답해. 이번 주말에 서울에서 비 오면 뭐 하고 놀까?"),
("속담","'가는 말이 고와야 오는 말이 곱다'의 뜻을 설명하고, 이 속담이 어울리는 상황을 하나 들어 줘."),
("맞춤법","다음 문장의 맞춤법을 고치고 이유를 짧게 설명해 줘: '내일 뵈요. 그렇게 하면 안되요. 금새 끝날 꺼에요.'"),
("역사","조선 후기 실학 사상이 등장한 배경과 대표 학자 세 명을 설명해 줘."),
("기술","반도체 8대 공정을 순서대로 짧게 설명해 줘."),
("추론","한 상자에 귤이 12개 들어 있어. 5상자를 사서 이웃 7명에게 6개씩 나눠 주고 4개를 먹었어. 몇 개 남았는지 풀이와 함께 알려 줘.")]
name=sys.argv[1]; port=18099
subprocess.call(['docker','rm','-f','lmeval'],stdout=subprocess.DEVNULL,stderr=subprocess.DEVNULL)
subprocess.check_call(['docker','run','-d','--name','lmeval','--cpus','3','--cpu-shares','128','--memory','11g','-p','127.0.0.1:%d:8080'%port,'-v','/tmp/lm:/m:ro','ghcr.io/ggml-org/llama.cpp:server','-m','/m/%s.gguf'%name,'--host','0.0.0.0','--port','8080','-c','4096','-np','1','-t','3','--jinja'],stdout=subprocess.DEVNULL)
t0=time.time()
def req(path,b=None):
    r=urllib.request.Request('http://127.0.0.1:%d%s'%(port,path),data=json.dumps(b).encode() if b else None,headers={'Content-Type':'application/json'})
    return json.loads(urllib.request.urlopen(r,timeout=900).read().decode())
while True:
    try: req('/health');break
    except Exception:
        if time.time()-t0>240: print(name,'LOAD FAIL');subprocess.call('docker logs lmeval 2>&1 | tail -15',shell=True);subprocess.call(['docker','rm','-f','lmeval']);sys.exit(1)
        time.sleep(2)
load=time.time()-t0; out=[]
for k,q in P:
    b={"messages":[{"role":"user","content":q}],"max_tokens":350,"temperature":0.7,"top_p":0.9,"seed":42,"chat_template_kwargs":{"enable_thinking":False}}
    try:
        r=req('/v1/chat/completions',b)
    except Exception as e: out.append({"k":k,"err":str(e)});continue
    m=r['choices'][0]['message'];a=m.get('content') or '';t=r.get('timings',{})
    out.append({"k":k,"a":a,"think":len(m.get('reasoning_content') or ''),"fin":r['choices'][0]['finish_reason'],"tps":t.get('predicted_per_second'),"pps":t.get('prompt_per_second'),"n":t.get('predicted_n'),
     "han":re.findall(r'[\u4e00-\u9fff]+',a),"kana":len(re.findall(r'[\u3040-\u30ff]',a)),"other":re.findall(r'[\u0400-\u04ff\u0600-\u06ff\u0e00-\u0e7f\u0900-\u097f]+',a),"ko":len(re.findall(r'[가-힣]',a))})
mem=subprocess.check_output(['docker','stats','--no-stream','--format','{{.MemUsage}}','lmeval']).decode().strip()
subprocess.call(['docker','rm','-f','lmeval'],stdout=subprocess.DEVNULL)
json.dump({"model":name,"load":load,"mem":mem,"out":out},open('/tmp/lm/res_%s.json'%name,'w'),ensure_ascii=False,indent=1)
print(name,'load %.0fs'%load,mem,'tps',[round(o.get('tps') or 0,1) for o in out],'han',[len(''.join(o.get('han',[]))) for o in out],flush=True)
