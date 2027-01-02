/* Languages, tones and words for Speak Forge's "Tones & melody" tab.
 *
 * Every tone is a line on the usual 1–5 scale (1 = bottom of the voice, 3 = normal, 5 = top).
 * A word is [text, how it sounds, meaning, tone id]. kind:
 *   'tone'    one syllable, one tone              (Thai, Mandarin, Cantonese, Vietnamese, Yoruba)
 *   'word'    the melody of a whole word          (Igbo, Swedish, Norwegian, Japanese)
 *   'melody'  statement or question, same words   (every other language here)
 * per: what differs in one word set (its own tones, kind, level or note). guide: true marks a tone whose line is shown without a score.
 * same: true marks words that are spelled alike, so the device's voice cannot show the difference. */
(function (root) {
'use strict';
const T = (name, shape, how, more) => Object.assign({ name, shape, how }, more);
const ASK = { fall: T('Statement ↘', [3.3, 3.6, 3.2, 2.4, 1.3], 'Let your voice drop at the end.'), rise: T('Question ↗', [3, 3, 2.8, 3.6, 5], 'Let your voice climb at the end.') };
const ask = (name, speech, pairs) => ({ name, speech, kind: 'melody', level: 0.05, tones: ASK, sets: { 'Statement or question?': pairs.flatMap(([a, b, m]) => [[a, '', m + '.', 'fall'], [b, '', m + '?', 'rise']]) } });

const JA_NOTE = 'The lines follow standard (Tokyo) Japanese. Some words change melody in other regions, for example in Osaka.';

const TONES = {
  th: { name: 'Thai', speech: 'th-TH', kind: 'tone', tones: {
    mid: T('Mid', [3, 3, 2.7], 'Stay level at your normal height.'),
    low: T('Low', [2.4, 1.7, 1.3], 'Start a little low and sink gently.'),
    falling: T('Falling', [4, 4.8, 4.2, 2.6, 1.3], 'Start high, then drop.'),
    high: T('High', [3.4, 3.5, 3.9, 4.6], 'Stay high and climb a little at the end.'),
    rising: T('Rising', [2, 1.4, 1.5, 2.7, 4.3], 'Dip low first, then climb.')
  }, sets: {
    'The five tones': [['มา', 'maa', 'come', 'mid'], ['ใหม่', 'mài', 'new', 'low'], ['ไม่', 'mâi', 'not', 'falling'], ['ม้า', 'máa', 'horse', 'high'], ['หมา', 'mǎa', 'dog', 'rising']],
    'Sound-alikes': [['ข่าว', 'khàao', 'news', 'low'], ['ข้าว', 'khâao', 'rice', 'falling'], ['ขาว', 'khǎao', 'white', 'rising'], ['ไมล์', 'mai', 'mile', 'mid'], ['ไม้', 'mái', 'wood', 'high'], ['ไหม', 'mǎi', 'silk; also makes a question', 'rising']],
    'Everyday words': [['ไก่', 'kài', 'chicken', 'low'], ['ไข่', 'khài', 'egg', 'low'], ['น้ำ', 'náam', 'water', 'high'], ['กิน', 'kin', 'eat', 'mid'], ['บ้าน', 'bâan', 'house', 'falling'], ['ผม', 'phǒm', 'I (said by a man); hair', 'rising'], ['ดี', 'dii', 'good', 'mid'], ['รัก', 'rák', 'love', 'high'], ['สวย', 'sǔai', 'beautiful', 'rising'], ['ใช่', 'châi', 'yes, that is right', 'falling'], ['สี่', 'sìi', 'four', 'low'], ['ห้า', 'hâa', 'five', 'falling'], ['ไป', 'pai', 'go', 'mid'], ['ร้อน', 'rón', 'hot', 'high'], ['สาม', 'sǎam', 'three', 'rising']]
  } },
  zh: { name: 'Chinese (Mandarin)', speech: 'zh-CN', kind: 'tone', tones: {
    t1: T('1st: high and flat', [4.8, 4.9, 4.9], 'Sing one high note and hold it.'),
    t2: T('2nd: rising', [2.9, 2.7, 3.3, 4.7], 'Climb, as if you ask “What?”'),
    t3: T('3rd: low dip', [2.4, 1.4, 1, 1.5, 2.7], 'Go down low, then up a little.'),
    t4: T('4th: falling', [5, 4.6, 3, 1.3], 'Drop fast, like a firm “No!”')
  }, sets: {
    'The four tones': [['妈', 'mā', 'mother', 't1'], ['麻', 'má', 'hemp', 't2'], ['马', 'mǎ', 'horse', 't3'], ['骂', 'mà', 'to scold', 't4']],
    'Sound-alikes': [['汤', 'tāng', 'soup', 't1'], ['糖', 'táng', 'sugar', 't2'], ['躺', 'tǎng', 'to lie down', 't3'], ['烫', 'tàng', 'very hot', 't4'], ['书', 'shū', 'book', 't1'], ['熟', 'shú', 'ripe', 't2'], ['鼠', 'shǔ', 'mouse', 't3'], ['树', 'shù', 'tree', 't4'], ['买', 'mǎi', 'to buy', 't3'], ['卖', 'mài', 'to sell', 't4']],
    'Everyday words': [['猫', 'māo', 'cat', 't1'], ['人', 'rén', 'person', 't2'], ['我', 'wǒ', 'I', 't3'], ['是', 'shì', 'to be', 't4'], ['三', 'sān', 'three', 't1'], ['茶', 'chá', 'tea', 't2'], ['水', 'shuǐ', 'water', 't3'], ['饭', 'fàn', 'meal; cooked rice', 't4']]
  } },
  yue: { name: 'Chinese (Cantonese)', speech: 'zh-HK', kind: 'tone', level: 0.7, tones: {
    c1: T('1: high', [5, 5, 4.9], 'One high note, held.'),
    c2: T('2: high rising', [2.3, 2.3, 3.3, 4.8], 'Start low and climb to the top.'),
    c3: T('3: middle', [3.3, 3.2, 3.1], 'Level at your normal height.'),
    c4: T('4: low falling', [2.2, 1.5, 0.9], 'Start low and sink to the bottom.'),
    c5: T('5: low rising', [2.1, 2, 2.4, 3.2], 'Start low and climb only a little.'),
    c6: T('6: low level', [2.4, 2.2, 2.1], 'Level, just under your normal height.')
  }, sets: {
    'The six tones': [['詩', 'si1', 'poem', 'c1'], ['史', 'si2', 'history', 'c2'], ['試', 'si3', 'to try', 'c3'], ['時', 'si4', 'time', 'c4'], ['市', 'si5', 'market', 'c5'], ['事', 'si6', 'matter', 'c6']],
    'Sound-alikes': [['分', 'fan1', 'minute', 'c1'], ['粉', 'fan2', 'powder', 'c2'], ['訓', 'fan3', 'to train', 'c3'], ['墳', 'fan4', 'grave', 'c4'], ['憤', 'fan5', 'angry', 'c5'], ['份', 'fan6', 'portion', 'c6']],
    'Everyday words': [['三', 'saam1', 'three', 'c1'], ['九', 'gau2', 'nine', 'c2'], ['四', 'sei3', 'four', 'c3'], ['零', 'ling4', 'zero', 'c4'], ['五', 'ng5', 'five', 'c5'], ['二', 'ji6', 'two', 'c6']]
  } },
  vi: { name: 'Vietnamese (northern)', speech: 'vi-VN', kind: 'tone', note: 'The ngã and nặng tones also have a catch in the throat. This page measures pitch only, so listen for the catch yourself. In the south, hỏi and ngã sound the same.', tones: {
    ngang: T('ngang: level', [3.5, 3.5, 3.4], 'Level, at your normal height or just above.'),
    huyen: T('huyền: low falling', [2.4, 2, 1.4], 'Start low and sink gently.', { twin: 'nang' }),
    sac: T('sắc: rising', [3.1, 3.1, 3.7, 5], 'Climb to the top of your voice.', { twin: 'nga' }),
    hoi: T('hỏi: dipping', [2.8, 1.9, 1.3, 1.6, 2.5], 'Sink, then come back up. In quick speech it only sinks.', { also: [[3.4, 3.1, 2.4, 1.5, 0.6]] }),
    nga: T('ngã: broken rise', [3.1, 2.7, 2.3, 4, 5.2], 'Catch your voice in the middle, then jump up.', { twin: 'sac' }),
    nang: T('nặng: heavy', [2.6, 2.3, 1.1], 'Short and low, cut off at the end.', { twin: 'huyen' })
  }, sets: {
    'The six tones': [['ma', 'ngang', 'ghost', 'ngang'], ['mà', 'huyền', 'but', 'huyen'], ['má', 'sắc', 'cheek; mother (south)', 'sac'], ['mả', 'hỏi', 'grave', 'hoi'], ['mã', 'ngã', 'code', 'nga'], ['mạ', 'nặng', 'rice seedling', 'nang']],
    'Everyday words': [['không', 'ngang', 'no, not', 'ngang'], ['nhà', 'huyền', 'house', 'huyen'], ['cá', 'sắc', 'fish', 'sac'], ['phở', 'hỏi', 'noodle soup', 'hoi'], ['sữa', 'ngã', 'milk', 'nga'], ['mẹ', 'nặng', 'mother', 'nang'], ['ba', 'ngang', 'three', 'ngang'], ['mèo', 'huyền', 'cat', 'huyen'], ['nước', 'sắc', 'water', 'sac'], ['đỏ', 'hỏi', 'red', 'hoi'], ['mũ', 'ngã', 'hat', 'nga'], ['đẹp', 'nặng', 'beautiful', 'nang']]
  } },
  yo: { name: 'Yoruba', speech: 'yo-NG', kind: 'tone', level: 0.7, tones: {
    high: T('High ´', [4.3, 4.7, 4.7], 'One high note.'), mid: T('Mid (no mark)', [3.1, 3, 2.9], 'Your normal height.'), low: T('Low `', [2, 1.5, 1.1], 'Low, sinking a little.')
  }, sets: {
    'The three tones': [['rá', 'high', 'to vanish', 'high'], ['ra', 'mid', 'to rub', 'mid'], ['rà', 'low', 'to buy', 'low'], ['kọ́', 'high', 'to build; to teach', 'high'], ['kọ', 'mid', 'to write', 'mid'], ['kọ̀', 'low', 'to refuse', 'low']],
    'Everyday words': [['wá', 'high', 'to come', 'high'], ['lọ', 'mid', 'to go', 'mid'], ['sùn', 'low', 'to sleep', 'low'], ['dé', 'high', 'to arrive', 'high'], ['jẹ', 'mid', 'to eat', 'mid'], ['tà', 'low', 'to sell', 'low']]
  } },
  ig: { name: 'Igbo', speech: 'ig-NG', kind: 'word', level: 0.6, tones: {
    hh: T('High–high', [4.2, 4.2, 4.1, 4], 'Both parts high.'), hl: T('High–low', [4.3, 4.2, 1.8, 1.4], 'High, then low.'), lh: T('Low–high', [1.9, 1.9, 4, 4.1], 'Low, then high.'), ll: T('Low–low', [2, 1.9, 1.6, 1.3], 'Both parts low.')
  }, sets: { 'One spelling, four words': [['ákwá', 'high–high', 'crying', 'hh'], ['ákwà', 'high–low', 'cloth', 'hl'], ['àkwá', 'low–high', 'egg', 'lh'], ['àkwà', 'low–low', 'bed', 'll']] } },
  sv: { name: 'Swedish word melody', speech: 'sv-SE', kind: 'word', level: 0.1, note: 'The lines follow central Swedish (Stockholm). Other regions place the peaks elsewhere, and Finland Swedish does not use the two accents.', tones: {
    a1: T('Accent 1: one peak', [2.6, 2.3, 3.4, 4.6, 3, 1.5], 'One peak, late in the word.'), a2: T('Accent 2: two peaks', [3.9, 3.4, 2.1, 3.3, 4.2, 1.9], 'Fall in the first part, then a second peak.')
  }, sets: {
    'Same spelling, two words': [['anden', 'and + en', 'the duck', 'a1'], ['anden', 'ande + n', 'the spirit', 'a2'], ['tomten', 'tomt + en', 'the plot of land', 'a1'], ['tomten', 'tomte + n', 'Santa', 'a2'], ['stegen', 'steg + en', 'the steps', 'a1'], ['stegen', 'stege + n', 'the ladder', 'a2'], ['buren', 'bur + en', 'the cage', 'a1'], ['buren', 'bära → buren', 'carried', 'a2']].map(w => Object.assign(w, { same: true })),
    'Everyday words': [['bilen', '', 'the car', 'a1'], ['flicka', '', 'girl', 'a2'], ['huset', '', 'the house', 'a1'], ['gata', '', 'street', 'a2'], ['boken', '', 'the book', 'a1'], ['sjunga', '', 'to sing', 'a2']]
  } },
  no: { name: 'Norwegian word melody', speech: 'nb-NO', kind: 'word', level: 0.1, note: 'The lines follow eastern Norwegian (Oslo). Western dialects sound quite different.', tones: {
    n1: T('Tone 1: low, then up', [2.2, 1.5, 2.3, 4.4], 'Start low and climb.'), n2: T('Tone 2: down, then up', [4, 3.3, 1.5, 2.3, 4.4], 'Start high, dip, then climb.')
  }, sets: { 'Pairs': [['bønder', '', 'farmers', 'n1'], ['bønner', '', 'beans; prayers', 'n2'], ['været', '', 'the weather', 'n1'], ['være', '', 'to be', 'n2'], ['loven', '', 'the law', 'n1'], ['låven', '', 'the barn', 'n2']] } },
  /* The Japanese lines were fitted to 107 phrases by a native speaker with labelled accents (JSUT corpus, 3–5 beats): the
   * voice climbs into the first high beat and drops after it. The place of a drop INSIDE a word could not be told apart
   * reliably from pitch alone, so those words (guide: true) show both lines without a verdict. */
  ja: { name: 'Japanese word melody', speech: 'ja-JP', kind: 'word', level: 0.25, note: JA_NOTE, tones: {
    hl: T('High, then low', [4, 4.9, 3.6, 2, 1.2], 'Start high, then drop.', { also: [[3.4, 4.4, 4.8, 3.2, 1.6], [4, 4.2, 2.4, 1.5]] }), lh: T('Low, then high', [2, 2.4, 3.6, 3.8, 3.7], 'Start low, step up and stay up.', { also: [[2, 3.4, 3.7, 3.6, 3.4], [2.3, 2.6, 3.9, 4]] })
  }, sets: {
    'Sound-alikes': [['箸', 'háshi', 'chopsticks', 'hl'], ['橋', 'hashí', 'bridge', 'lh'], ['雨', 'áme', 'rain', 'hl'], ['飴', 'amé', 'sweets', 'lh'], ['牡蠣', 'káki', 'oyster', 'hl'], ['柿', 'kakí', 'persimmon', 'lh'], ['神', 'kámi', 'god', 'hl'], ['紙', 'kamí', 'paper', 'lh']],
    'Everyday words': [['天気', 'TE-n-ki', 'weather', 'hl'], ['魚', 'sa-KA-NA', 'fish', 'lh'], ['家族', 'KA-zo-ku', 'family', 'hl'], ['車', 'ku-RU-MA', 'car', 'lh'], ['眼鏡', 'ME-ga-ne', 'glasses', 'hl'], ['友達', 'to-MO-DA-CHI', 'friend', 'lh'], ['緑', 'MI-do-ri', 'green', 'hl'], ['名前', 'na-MA-E', 'name', 'lh'], ['音楽', 'O-n-ga-ku', 'music', 'hl'], ['仕事', 'shi-GO-TO', 'work', 'lh'], ['世界', 'SE-ka-i', 'world', 'hl'], ['桜', 'sa-KU-RA', 'cherry blossom', 'lh']],
    'Up, then down': [['卵', 'ta-MA-go', 'egg', 'mid'], ['あなた', 'a-NA-ta', 'you', 'mid'], ['日本', 'ni-HO-n', 'Japan', 'mid'], ['お菓子', 'o-KA-shi', 'sweets, snacks', 'mid'], ['先生', 'se-N-SE-i', 'teacher', 'mid'], ['湖', 'mi-ZU-U-mi', 'lake', 'mid'], ['飲み物', 'no-MI-mo-no', 'drink', 'mid'], ['味噌汁', 'mi-SO-SHI-ru', 'miso soup', 'mid']],
    'Statement or question?': [['行く。', 'iku', 'I am going.', 'fall'], ['行く？', 'iku', 'Are you going?', 'rise'], ['食べる。', 'taberu', 'I will eat.', 'fall'], ['食べる？', 'taberu', 'Will you eat?', 'rise'], ['わかった。', 'wakatta', 'I understand.', 'fall'], ['わかった？', 'wakatta', 'Do you understand?', 'rise'], ['寒い。', 'samui', 'I am cold.', 'fall'], ['寒い？', 'samui', 'Are you cold?', 'rise'], ['飲んだ。', 'nonda', 'I drank it.', 'fall'], ['飲んだ？', 'nonda', 'Did you drink it?', 'rise']]
  }, per: {
    'Everyday words': { note: 'CAPITALS mark the high beats. ' + JA_NOTE },
    'Up, then down': { note: 'CAPITALS mark the high beats. These words get no score, because the place of the drop is hard to measure. ' + JA_NOTE, tones: { mid: T('Up, then down', [2, 3.2, 4.3, 3, 1.3], 'Start low, go up, and drop before the end.', { guide: true }) } },
    'Statement or question?': { kind: 'melody', level: 0.05, note: 'In everyday speech the climb at the end makes the question. Polite questions that end in か often stay level or fall.', tones: {
      fall: T('Statement ↘', [3.2, 3.9, 3.4, 2.6, 1.4], 'Let your voice drop at the end.', { also: [[4.2, 4.4, 3, 2, 1.2], [2.2, 3.6, 3.9, 3.2, 1.8]] }), rise: T('Question ↗', [3.1, 3.5, 3, 2.9, 5], 'Say it like the statement, then climb on the last beat.', { also: [[4.2, 4, 2.6, 2.2, 4.8], [2.3, 3.3, 3.6, 3.7, 5.4]] })
    } }
  } },
  en: ask('English', 'en-US', [['You live here.', 'You live here?', 'You live here'], ['She is ready.', 'She is ready?', 'She is ready'], ['It is raining now.', 'It is raining now?', 'It is raining now']]),
  es: ask('Spanish', 'es-ES', [['Vives aquí.', '¿Vives aquí?', 'You live here'], ['Está lloviendo.', '¿Está lloviendo?', 'It is raining'], ['Tienes hambre.', '¿Tienes hambre?', 'You are hungry']]),
  fr: ask('French', 'fr-FR', [['Tu habites ici.', 'Tu habites ici ?', 'You live here'], ['Il pleut.', 'Il pleut ?', 'It is raining'], ['Vous avez fini.', 'Vous avez fini ?', 'You have finished']]),
  de: ask('German', 'de-DE', [['Du wohnst hier.', 'Du wohnst hier?', 'You live here'], ['Es regnet.', 'Es regnet?', 'It is raining'], ['Sie kommt morgen.', 'Sie kommt morgen?', 'She is coming tomorrow']]),
  it: ask('Italian', 'it-IT', [['Abiti qui.', 'Abiti qui?', 'You live here'], ['Piove.', 'Piove?', 'It is raining'], ['Hai finito.', 'Hai finito?', 'You have finished']]),
  pt: ask('Portuguese', 'pt-BR', [['Você mora aqui.', 'Você mora aqui?', 'You live here'], ['Ela já chegou.', 'Ela já chegou?', 'She has arrived'], ['É você.', 'É você?', 'It is you']]),
  nl: ask('Dutch', 'nl-NL', [['Je woont hier.', 'Je woont hier?', 'You live here'], ['Het regent.', 'Het regent?', 'It is raining']]),
  pl: ask('Polish', 'pl-PL', [['Mieszkasz tu.', 'Mieszkasz tu?', 'You live here'], ['To ty.', 'To ty?', 'It is you']]),
  ru: ask('Russian', 'ru-RU', [['Это он.', 'Это он?', 'It is him'], ['Он там.', 'Он там?', 'He is there']]),
  ar: ask('Arabic', 'ar-SA', [['أنت هنا.', 'أنت هنا؟', 'You are here'], ['هذا بيتك.', 'هذا بيتك؟', 'This is your house']]),
  hi: ask('Hindi', 'hi-IN', [['तुम यहाँ रहते हो।', 'तुम यहाँ रहते हो?', 'You live here'], ['यह तुम्हारा घर है।', 'यह तुम्हारा घर है?', 'This is your house']]),
  ko: ask('Korean', 'ko-KR', [['집에 가.', '집에 가?', 'You are going home'], ['밥 먹었어.', '밥 먹었어?', 'You have eaten'], ['비가 와.', '비가 와?', 'It is raining']]),
  id: ask('Indonesian', 'id-ID', [['Kamu tinggal di sini.', 'Kamu tinggal di sini?', 'You live here'], ['Sudah makan.', 'Sudah makan?', 'You have eaten']])
};
if (typeof module !== 'undefined' && module.exports) module.exports = TONES; else root.ToneData = TONES;
})(typeof window !== 'undefined' ? window : globalThis);
