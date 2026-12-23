# 3단계 수정용 소형 시험. A: 지시문 3종, B: 하루 기록(한 번에 쓰기 대 사실 목록 거치기), C: 거친 말 다듬기.
# 사실 보존은 이용자가 말한 이름·숫자 문자열이 결과에 남았는지로 자동 집계한다('a|b'는 어느 쪽이든 인정).
import json,sys,time,urllib.request,subprocess
name=sys.argv[1]; port=18097; C='lmrev'; SEEDS=[1,2]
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
def ask(s,u,mx,seed=1,temp=0.7):
    ms=([{"role":"system","content":s}] if s else [])+[{"role":"user","content":u}]
    r=req('/v1/chat/completions',{"messages":ms,"max_tokens":mx,"temperature":temp,"top_p":0.9,"seed":seed,"chat_template_kwargs":{"enable_thinking":False}})
    return r['choices'][0]['message']['content'],r['timings']['predicted_n']
def keep(txt,keys):
    z=txt.replace(' ','').replace(',','')
    miss=[k for k in keys if not any(a.replace(' ','') in z for a in k.split('|'))]
    return len(keys)-len(miss),len(keys),miss
out={'A':[],'B':[],'C':[]}
LINE="짧고 자연스러운 한국어로 답해 줘."
APP=("너는 한국어로 대화하는 상대다. 이용자의 말투(존댓말·반말)에 맞춘다. 이모지, 굵은 글씨, 제목은 쓰지 않는다.\n"
"- 잡담과 고민: 두세 문장으로 답한다.\n- 글을 써 달라는 요청: 바로 보낼 수 있는 완성된 글만 쓴다. 모르는 정보는 지어내지 말고 [ ]로 비운다.\n"
"- 방법이나 설명: 필요한 단계를 빠뜨리지 말고 짧은 번호 목록으로 쓴다.\n- 맞춤법: 고친 문장을 먼저 쓰고 바뀐 낱말만 한 줄씩 이유를 적는다.")
QA=["내일 친구 결혼식 축사를 맡았는데 너무 떨려.","거래처에 납품이 이틀 늦어진다고 알리는 메일을 써 줘. 금요일 도착 예정이야.","전자레인지로 계란찜 만드는 법 알려줘.","맞춤법 고쳐 줘: 몇일 뒤에 갈께요. 제가 할수 있을것 같은데 어떻하죠?"]
QB=[(["오늘 뭐 했어요?","어떻게 됐어요?","막힌 것은요?","내일 할 일은요?"],["한빛상사 견적서 보냈어","총 340만 원이고 김 대리가 금요일까지 답 준대","재고 엑셀이 자꾸 멈춰서 2시간 날렸어","오전 10시에 창고 점검"],["한빛상사","340만","김 대리","금요일","2시간|두 시간","10시|열 시","창고"]),
(["오늘 뭐 했어요?","어떻게 됐어요?","막힌 것은요?","내일 할 일은요?"],["신입 교육 자료 15쪽까지 만들었어","박 팀장님이 사진을 더 넣으라고 했어","사진 저작권을 몰라서 멈췄어","법무팀 이수진 님한테 물어보고 25쪽까지"],["15쪽|15페이지","박 팀장","사진","저작권","법무","이수진","25쪽|25페이지"]),
(["오늘 뭐 했어요?","어떻게 됐어요?","막힌 것은요?","내일 할 일은요?"],["고객 문의 32건 처리했어","그중 7건이 배송 지연이고 3건은 환불했어","택배사 전화가 오후 내내 안 됐어","내일 3번 창구 최 주임이랑 지연 목록 정리"],["32건","7건","배송 지연","3건","환불","택배사","최 주임","3번 창구"])]
QC=[("팀장님","몸살이라 오늘 못 나감. 2시 회의는 민수씨가 대신 들어감. 자료는 어제 보냈음",["몸살","2시|두 시","민수","어제"]),
("거래처 담당자","아직도 입금 안 됐음. 11월분 88만원. 이번주까지 안 주면 다음 발주 못 받음",["11월","88만","이번 주|금주","발주"]),
("학부모","토요일 수업 취소됨 선생님 아파서. 보강은 12일 4시. 못 오면 말해달라",["토요일","보강","12일","4시|네 시"]),
("윗집 이웃","밤 11시 넘어서 쿵쿵거려서 애가 깸. 3일째임. 좀 조용히 해주세요",["11시|열한 시","3일|사흘","아이|애"]),
("같은 팀 후배","보고서 3쪽 표 숫자 틀림. 2분기 합계 다시 봐. 5시까지 줘",["3쪽|3페이지","2분기","합계","5시|다섯 시"])]
REW="이용자가 거칠게 적은 말을 받는 사람에게 바로 보낼 수 있는 한국어 메시지로 바꾼다. 날짜, 시각, 금액, 이름은 하나도 빼지 않는다. 적지 않은 사실, 약속, 이유를 보태지 않는다. 요구의 세기는 유지하되 무례한 표현만 고친다. 메시지만 출력한다."
try:
    for q in QA:
        for k,s in (('① 지시문 없음',''),('② 한 줄',LINE),('③ 앱 설정',APP)):
            a,n=ask(s,q,350); out['A'].append([q,k,a,n])
    for qs,ans,keys in QB:
        dlg='\n'.join('질문: %s\n대답: %s'%x for x in zip(qs,ans))
        for sd in SEEDS:
            a,n=ask('',dlg+"\n\n위 대답만으로 오늘의 업무 기록을 써 줘. 말하지 않은 사실은 넣지 마. 글만 출력해.",300,sd); out['B'].append(['한 번에',a,n,*keep(a,keys)])
            f,_=ask('',dlg+"\n\n위 대답에 나온 사실을 한 줄에 하나씩 적어 줘. 이름, 숫자, 날짜를 그대로 옮겨. 목록만 출력해.",300,sd,0.2)
            a,n=ask('',"사실 목록:\n"+f+"\n\n목록의 모든 줄을 하나도 빼지 말고 써서 '한 일 / 막힌 것 / 내일' 세 부분의 업무 기록을 써 줘. 목록에 없는 사실은 넣지 마. 글만 출력해.",300,sd,0.2)
            out['B'].append(['사실 목록 거침',a,n,*keep(a,keys),'목록:',f,*keep(f,keys)])
    for who,u,keys in QC:
        for sd in SEEDS:
            for k,s,p in (('한 줄 요청','',"받는 사람: %s\n이 말을 공손하게 바꿔 줘: %s"%(who,u)),('전용 지시문',REW,"받는 사람: %s\n거칠게 적은 말: %s"%(who,u))):
                a,n=ask(s,p,300,sd); out['C'].append([who,k,a,n,*keep(a,keys)])
finally: subprocess.call(['docker','rm','-f',C],stdout=-3)
json.dump(out,open(sys.argv[2],'w'),ensure_ascii=False,indent=1)
