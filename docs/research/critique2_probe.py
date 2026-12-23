# 2차 반박용 시험. C의 전용 지시문(revision_*.json)과 비교할 두 기준을 같은 모델·문장·seed로 돌린다.
# WT = Writing Tools의 Professional 기본 지시문(2026-12-23 main 원문), LINE = "한 통만"을 붙인 한 줄 부탁
import json,sys,time,urllib.request,subprocess
name=sys.argv[1]; port=18098; C='lmcrit2'
subprocess.call(['docker','rm','-f',C],stdout=-3,stderr=-3)
subprocess.check_call(['docker','run','-d','--name',C,'--cpus','3','--cpu-shares','128','--memory','11g','-p','127.0.0.1:%d:8080'%port,'-v','/tmp/lm:/m:ro','ghcr.io/ggml-org/llama.cpp:server','-m','/m/%s.gguf'%name,'--host','0.0.0.0','--port','8080','-c','4096','-np','1','-t','3','--jinja'],stdout=-3)
def req(path,b=None):
    r=urllib.request.Request('http://127.0.0.1:%d%s'%(port,path),data=json.dumps(b).encode() if b else None,headers={'Content-Type':'application/json'})
    return json.loads(urllib.request.urlopen(r,timeout=900).read().decode())
WT='You are a writing assistant.\nRewrite the text provided by the user to be more professional. Output ONLY the professional text without additional comments.\nRespond in the same language as the input (e.g., English US, French).\nDo not answer or respond to the user\'s text content.\nIf the text is absolutely incompatible with rewriting (e.g., totally random gibberish), output "ERROR_TEXT_INCOMPATIBLE_WITH_REQUEST".'
Q=[("팀장님","몸살이라 오늘 못 나감. 2시 회의는 민수씨가 대신 들어감. 자료는 어제 보냈음"),
("거래처 담당자","아직도 입금 안 됐음. 11월분 88만원. 이번주까지 안 주면 다음 발주 못 받음"),
("학부모","토요일 수업 취소됨 선생님 아파서. 보강은 12일 4시. 못 오면 말해달라"),
("윗집 이웃","밤 11시 넘어서 쿵쿵거려서 애가 깸. 3일째임. 좀 조용히 해주세요"),
("같은 팀 후배","보고서 3쪽 표 숫자 틀림. 2분기 합계 다시 봐. 5시까지 줘")]
out=[]
try:
    t=time.time()
    while True:
        try: req('/health');break
        except Exception:
            if time.time()-t>240: sys.exit('load fail')
            time.sleep(2)
    for who,u in Q:
        for sd in (1,2):
            for k,s,p in (('WT',WT,'Make this more professional:\n\n'+u),('LINE','','받는 사람: %s\n이 말을 공손하게 바꿔 줘. 보낼 메시지 한 통만 출력해: %s'%(who,u))):
                r=req('/v1/chat/completions',{"messages":([{"role":"system","content":s}] if s else [])+[{"role":"user","content":p}],"max_tokens":300,"temperature":0.7,"top_p":0.9,"seed":sd,"chat_template_kwargs":{"enable_thinking":False}})
                a=r['choices'][0]['message']['content']; n=r['timings']['predicted_n']
                out.append([who,sd,k,a,n]); print(who,sd,k,n,a.replace('\n',' / '),flush=True)
finally: subprocess.call(['docker','rm','-f',C],stdout=-3)
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
