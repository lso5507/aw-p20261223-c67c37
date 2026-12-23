# 3단계 방향 가정 확인용 소형 시험. 이용자 답은 미리 정한 고정 문장이다.
import json,sys,time,urllib.request,subprocess,re
name=sys.argv[1]; port=18098; C='lmprobe'
subprocess.call(['docker','rm','-f',C],stdout=-3,stderr=-3)
subprocess.check_call(['docker','run','-d','--name',C,'--cpus','3','--cpu-shares','128','--memory','11g','-p','127.0.0.1:%d:8080'%port,'-v','/tmp/lm:/m:ro','ghcr.io/ggml-org/llama.cpp:server','-m','/m/%s.gguf'%name,'--host','0.0.0.0','--port','8080','-c','4096','-np','1','-t','3','--jinja'],stdout=-3)
def req(path,b=None):
    r=urllib.request.Request('http://127.0.0.1:%d%s'%(port,path),data=json.dumps(b).encode() if b else None,headers={'Content-Type':'application/json'})
    return json.loads(urllib.request.urlopen(r,timeout=900).read().decode())
t=time.time()
while True:
    try: req('/health');break
    except Exception:
        if time.time()-t>240: subprocess.call(['docker','rm','-f',C]);sys.exit('load fail')
        time.sleep(2)
def ask(ms,mx):
    r=req('/v1/chat/completions',{"messages":ms,"max_tokens":mx,"temperature":0.7,"top_p":0.9,"seed":42,"chat_template_kwargs":{"enable_thinking":False}})
    return r['choices'][0]['message']['content'],round(r['timings']['predicted_per_second'],1),r['timings']['predicted_n']
out=[]
try:
    S="너는 글감을 끌어내는 인터뷰어다. 한 번에 질문 하나만, 한 문장으로, 상대의 직전 답에서 덜 구체적인 부분을 묻는다. 칭찬, 설명, 목록은 쓰지 않는다. 존댓말을 쓴다."
    W="이제 인터뷰를 끝내고, 내가 답한 내용만으로 글을 완성해 줘. 내가 말하지 않은 사실, 숫자, 이름은 절대 넣지 마. 글만 출력해."
    for k,a in {"경위서":["어제 물류창고 출고 실수에 대해 경위서를 써야 해.","A사에 갈 상자 20개가 B사로 나갔어.","송장 두 장을 같은 책상에 두고 붙이다가 바뀌었어.","오후 4시에 B사 전화를 받고 알았고, 오늘 아침에 전부 회수했어."],
                "자기소개서":["카페 아르바이트 경험으로 지원 동기를 쓰고 싶은데 쓸 말이 없어.","2년 동안 일했고 주로 마감을 맡았어.","우유가 자꾸 남아서 버리길래 요일별로 남은 양을 적어 봤어.","사장님이 그 기록을 보고 주문량을 줄여서 버리는 게 거의 없어졌어."]}.items():
        ms=[{"role":"system","content":S}]
        for u in a:
            ms.append({"role":"user","content":u}); q=ask(ms,120); ms.append({"role":"assistant","content":q[0]}); out.append([k,'질문',u,*q])
        ms[-1:]=[]; ms[-1]={"role":"user","content":a[-1]+"\n\n"+W}
        out.append([k,'글','',*ask(ms,450)])
        out.append([k,'바로 요청한 글',a[0],*ask([{"role":"user","content":a[0]+" 글을 써 줘."}],450)])
    T="너는 한국어로 대화하는 상대다. 메신저로 말하듯 두세 문장으로 답한다. 제목, 목록, 굵은 글씨, 이모지를 쓰지 않는다."
    for u in ["오늘 회사에서 큰 실수를 해서 하루 종일 기분이 안 좋아. 뭐라고 말 좀 해 줘.","요즘 잠을 잘 못 자. 뭐부터 바꿔 볼까?","엄마 생신 선물로 뭐가 좋을까? 예산은 5만 원이야."]:
        out.append(['말투','지시문 있음',u,*ask([{"role":"system","content":T},{"role":"user","content":u}],300)])
        out.append(['말투','지시문 없음',u,*ask([{"role":"user","content":u}],300)])
finally: subprocess.call(['docker','rm','-f',C],stdout=-3)
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
for o in out: print(o,'\n')
