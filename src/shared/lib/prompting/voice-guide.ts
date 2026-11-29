// GDG 부산 SNS 글의 기본 문체 기준. 프롬프트·검사·설정 화면이 이 파일 하나를 본다. 기준은 PR로만 고친다.
// 예문은 가상 문장으로 쓴다(공개 저장소).

/** 절 제목 → 본문. 순서대로 `VOICE_GUIDE`가 된다. */
export const VOICE_SECTIONS = {
  원칙: `- 첫 문장부터 본론을 씁니다. 「요즘 ~가 화제입니다」, 「~에 대해 알아볼까요?」 같은 서론을 쓰지 않습니다.
- 한 문장에는 판단 하나만 담습니다.
- 같은 개념은 끝까지 같은 말로 부릅니다.
- 꾸밈말보다 현장에서 무엇을 하는지, 어떤 코드와 도구를 다루는지를 구체적으로 씁니다.
- 재료에 없는 사실은 쓰지 않습니다. 확실하지 않으면 뺍니다.`,
  말투: `- GDG 부산 운영진이 동료 개발자에게 말하듯 씁니다. 담백한 존댓말(해요체)을 씁니다.
- 짧은 평서문과 권유형(「~해 보세요」, 「같이 ~해요」)으로 씁니다.
- 한 글 안에서 합니다체와 해요체를 섞지 않습니다.
- 예: 「이번 모임에서는 Gemini API로 작은 챗봇을 만들어요. 노트북만 챙겨 오세요.」`,
  '피할 표현': `- 비유·과장 수식어: 「혁신적인」, 「놀라운」, 「게임 체인저」. 대신 무엇을 할 수 있는지 씁니다.
- 번역투: 「~에 대해」 반복, 「~에 있어서」, 「~를 가지고 있다」, 이중 피동 「~되어진다」, 피동 「~에 의해」, 이중 조사 「~에서의」·「~으로의」.
- 결산 상투구: 「결론적으로」, 「이를 통해」, 「정리하자면」, 「시사하는 바가 크다」로 끝맺지 않습니다.
- 분열문: 「중요한 것은 ~이다」, 「핵심은 ~라는 점이다」 대신 주어와 서술어를 바로 잇습니다.
- 문장마다 「또한」, 「따라서」 같은 접속사를 붙이지 않습니다.
- 이모지·해시태그를 문장마다 붙이지 않습니다.`,
  표기: `- 띄어쓰기·맞춤법·외래어 표기는 국립국어원 한국어 어문 규범을 따릅니다.
- 제품·서비스 이름은 공식 표기를 씁니다(예: Android, Firebase, Gemini).`,
  '채널 형식': `- 인스타그램은 카드 3~5장과 캡션입니다. 카드 제목은 40자 이하, 본문은 180자 이하로 두 문단(빈 줄로 구분)까지 씁니다. 제한을 넘으면 카드에 글이 다 들어가지 않습니다.
- 해시태그는 캡션 끝에 3개까지 씁니다. 이모지는 문체 샘플보다 많이 쓰지 않고, 샘플이 없으면 3개까지 씁니다.
- 스레드는 인스타 글보다 짧은 본문 하나입니다.`,
  '참고 출처': `- 국립국어원 한국어 어문 규범, 외래어 표기법
- epoko77-ai/im-not-ai의 AI 티 분류: 번역투, 구조적 AI 패턴, AI 특유 관용구, 리듬 균일성, 수식·중복, 접속사 남발`,
} as const;

export const VOICE_GUIDE = Object.entries(VOICE_SECTIONS)
  .map(([title, body]) => `## ${title}\n${body}`)
  .join('\n\n');

export type VoiceCategory = 'translationese' | 'cliche';

// 거짓 경고를 줄이려 번역투 틀만 찾는다: 장소의 「에 있어서」·「먼 데 있어서」, 실제 소유의 「를 가지고 있다」, 「아이를 통해」, 「중요한 것은 아니다·아닙니다」는 넘긴다.
/** 검사가 찾는 확정 패턴. `label`은 검사 문구에 그대로 들어간다. `re`는 `g` 없이 둔다. */
export const VOICE_PATTERNS: readonly {
  id: string;
  label: string;
  re: RegExp;
  category: VoiceCategory;
}[] = [
  {
    id: 'e-isseoseo',
    label: '~에 있어서',
    // 맨 「에 있어서」는 뒤에 평가하는 말이 올 때만 번역투로 본다(「2층에 있어서 찾기 쉬워요」는 넘긴다).
    re: /에\s?있어서(?:는|도|의|\s?(?:중요|필요|가장|핵심|어려))|는\s?데\s?있어서/,
    category: 'translationese',
  },
  {
    id: 'gajigo-itda',
    label: '~를 가지고 있다',
    re: /(?:경험|기능|특징|장점|단점|의미|역할|가치|능력|강점)[을를]\s?가지고\s?있/,
    category: 'translationese',
  },
  { id: 'doeeojinda', label: '~되어진다', re: /되어[지진졌집져]/, category: 'translationese' },
  { id: 'e-uihae', label: '~에 의해', re: /에\s?의[해한]/, category: 'translationese' },
  { id: 'eseoui', label: '~에서의', re: /에서의/, category: 'translationese' },
  // 「앞으로의」는 굳은 말이라 넘긴다.
  { id: 'euroui', label: '~으로의', re: /(?<!앞)으로의/, category: 'translationese' },
  { id: 'gyeollonjeogeuro', label: '결론적으로', re: /결론적으로/, category: 'cliche' },
  { id: 'ireul-tonghae', label: '이를 통해', re: /(?<![가-힣])이를\s?통해/, category: 'cliche' },
  { id: 'jeongrihajamyeon', label: '정리하자면', re: /정리하자면/, category: 'cliche' },
  {
    id: 'jungyohan-geoseun',
    label: '중요한 것은',
    re: /중요한\s?(?:것|점)은(?!\s*아[니닙닌])/,
    category: 'cliche',
  },
  { id: 'haeksimeun', label: '핵심은', re: /핵심은/, category: 'cliche' },
];
