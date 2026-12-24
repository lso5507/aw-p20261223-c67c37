// 파일·웹 글이 자료 구분 표시나 모델의 대화 표식을 흉내 내지 못하게 한다. 지우면 남은 조각이 다시 표시가 될 수 있어
// 다른 글자로 바꾼다(바꾼 결과에서는 새 표시가 생기지 않는다).
// 흉내 낸 </파일>·<자료>는 통째로 바꾼다. 꺾쇠만 바꾸면 작은 모델이 여전히 구분 표시로 읽는다.
const TAG = /[<＜][\s\u200b]*[/／]?[\s\u200b]*(?:파일|자료)[\s\u200b]*[>＞]?/g
// <|turn>, <turn|>, <|im_start|>, <end_of_turn> 등. llama-server는 본문 속 대화 표식도 특수 토큰으로 읽는다.
const TOKEN = /<\|[A-Za-z0-9_]*(?:\|?>)?|<\/?[A-Za-z0-9_]*\|>|<\/?(?:start_of_turn|end_of_turn|bos|eos|think)>/g

export const defang = (text) => String(text).replace(TAG, '(표시)').replace(TOKEN, '(표시)')
