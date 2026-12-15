// A predictable, always-visible route for children who are not fluent readers yet.
export const guideSteps=[
 {icon:'👀',text:'先看',zh:'ㄒㄧㄢ ㄎㄢˋ',cue:'看注音',cueZh:'ㄎㄢˋ ㄓㄨˋ ㄧㄣ'},
 {icon:'✏️',text:'再寫',zh:'ㄗㄞˋ ㄒㄧㄝˇ',cue:'一格一個字',cueZh:'ㄧˋ ㄍㄜˊ ㄧˊ ㄍㄜ˙ ㄗˋ'},
 {icon:'🔍',text:'對一對',zh:'ㄉㄨㄟˋ ㄧˊ ㄉㄨㄟˋ',cue:'找一個不一樣',cueZh:'ㄓㄠˇ ㄧˊ ㄍㄜ˙ ㄅㄨˋ ㄧˊ ㄧㄤˋ'}
];
export const guideVoice={
 home:'嗨！跟阿哺一起練。先看注音，念念看。再用手指或筆，一格寫一個字。寫完按打勾的按鈕，看看你寫的字跟字樣哪裡一樣。現在，按自己練吧！',
 learn:'先看上面的注音。用手指或筆，在每一格寫一個字。寫好了，就按打勾的按鈕。想不起來，可以按燈泡看字，也可以先跳過。',
 compare:'左邊是你寫的，右邊是字樣。找一個不一樣的地方。想再試試，可以按鉛筆。想下次再練，也可以先往下走。'
};
export const ruby=(text,zh)=>`<ruby>${text}<rt>${zh}</rt></ruby>`;
export function guideStrip(stage){
 return `<ol class="solo-steps" aria-label="自己練的步驟">${guideSteps.map((s,i)=>`<li${stage===i?' aria-current="step"':''}><span aria-hidden="true">${s.icon}</span>${ruby(s.text,s.zh)}</li>`).join('')}</ol>`;
}
