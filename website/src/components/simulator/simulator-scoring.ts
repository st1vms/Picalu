import { normalizeMultilingualText, tokenizeNormalized } from '../../../../src/shared/text-matcher';
import { DEFAULT_RULE_THRESHOLD } from '../../../../src/shared/types';
import type {
  SimBreakdown,
  SimMatchKind,
  SimRule,
  SimTopicId,
} from '../../data/site-content';
import type { MatchableItem, SimLocalizedText, SimRuleMatch } from './simulator-types';

/**
 * Mirrors Picalu's Balanced sensitivity threshold (`DEFAULT_RULE_THRESHOLD = 0.70`).
 * A simulator rule only highlights, masks, or pauses when its score meets or exceeds this value.
 */
export const SIM_THRESHOLD = DEFAULT_RULE_THRESHOLD;

const CJK_OR_NOSPACE_RE =
  /[\u3040-\u30ff\u3400-\u4dbf\u4e00-\u9fff\uac00-\ud7af\u0e00-\u0e7f]/;

/**
 * Curated multilingual concept synonyms for the scripted in-browser demo.
 * Covers the demo's sample topics across Picalu's supported website locales so visitors
 * trying rules in their own language see consistent cross-lingual scoring.
 */
const MULTILINGUAL_TOPIC_SYNONYMS: Record<SimTopicId, readonly string[]> = {
  baking: [
    'bread', 'sourdough', 'baking', 'bake', 'baker', 'bakery', 'loaf', 'dough', 'yeast', 'flour', 'crumb', 'gluten', 'cooking', 'recipe', 'fermentation',
    'pain', 'levain', 'boulangerie', 'boulanger', 'pate', 'farine', 'cuisine', 'recette', 'cuisson', 'mie',
    'brot', 'sauerteig', 'sauerteigbrot', 'backen', 'backerei', 'teig', 'mehl', 'kochen', 'rezept', 'krume',
    'pane', 'lievito', 'lievito madre', 'impasto', 'farina', 'panificazione', 'forno', 'cucina', 'ricetta',
    'pan', 'masa madre', 'panaderia', 'hornear', 'harina', 'cocina', 'receta', 'fermentacion',
    'pao', 'fermentacao natural', 'padaria', 'assar', 'massa', 'cozinha', 'receita',
    'brood', 'zuurdesem', 'bakken', 'bakkerij', 'deeg', 'koken',
    'chleb', 'zakwas', 'pieczenie', 'piekarnia', 'ciasto', 'gotowanie',
    'ekmek', 'eksi maya', 'firin', 'hamur', 'yemek',
    'хлеб', 'закваска', 'выпечка', 'тесто', 'готовка', 'рецепт',
    'хліб', 'випічка', 'тісто', 'кулінарія',
    'パン', 'サワードウ', '天然酵母', 'ベーカリー', '料理', 'レシピ',
    '빵', '사워도우', '베이킹', '제빵', '요리',
    '面包', '麵包', '酸种', '酸種', '烘焙', '发酵', '發酵', '烹饪', '烹飪',
    'banh mi', 'men tu nhien', 'nuong banh', 'nau an',
    'roti', 'memanggang', 'adonan', 'memasak',
    'रोटी', 'ब्रेड', 'बेकिंग', 'खाना पकाना',
    'خبز', 'عجين', 'مخبز', 'طبخ', 'وصفة',
    'לחם', 'מחמצת', 'אפייה', 'בצק', 'בישול',
  ],
  space: [
    'space', 'astronomy', 'astrophysics', 'cosmos', 'universe', 'galaxy', 'planet', 'exoplanet', 'nebula', 'telescope', 'jwst', 'infrared', 'orbit', 'star', 'stars', 'nasa', 'science', 'spectroscopy',
    'espace', 'astronomie', 'astrophysique', 'univers', 'planete', 'exoplanete', 'nebuleuse', 'telescope', 'galaxie', 'etoile', 'infrarouge', 'science',
    'weltraum', 'raumfahrt', 'astronomie', 'astrophysik', 'universum', 'planet', 'exoplanet', 'nebel', 'teleskop', 'galaxie', 'stern', 'infrarot', 'wissenschaft',
    'spazio', 'astronomia', 'astrofisica', 'universo', 'pianeta', 'esopianeta', 'nebulosa', 'telescopio', 'galassia', 'stella', 'infrarosso', 'scienza',
    'espacio', 'astronomia', 'astrofisica', 'universo', 'planeta', 'exoplaneta', 'nebulosa', 'telescopio', 'galaxia', 'estrella', 'ciencia',
    'espaco', 'astronomia', 'astrofisica', 'universo', 'planeta', 'exoplaneta', 'nebulosa', 'telescopio', 'galaxia', 'estrela', 'ciencia',
    'ruimte', 'ruimtevaart', 'astronomie', 'astrofysica', 'heelal', 'planeet', 'telescoop', 'ster',
    'kosmos', 'astronomia', 'astrofizyka', 'wszechswiat', 'planeta', 'teleskop', 'gwiazda',
    'uzay', 'astronomi', 'astrofizik', 'evren', 'gezegen', 'teleskop', 'yildiz',
    'космос', 'астрономия', 'астрофизика', 'вселенная', 'планета', 'экзопланета', 'телескоп', 'туманность',
    'космос', 'астрономія', 'астрофізика', 'всесвіт', 'планета', 'телескоп', 'туманність',
    '宇宙', '天文学', '天体物理学', '惑星', '系外惑星', '星雲', '望遠鏡', '赤外線',
    '우주', '천문학', '천체물리학', '행성', '외계행성', '성운', '망원경', '적외선',
    '太空', '宇宙', '天文', '天体物理', '行星', '系外行星', '星云', '星雲', '望远镜', '望遠鏡',
    'vu tru', 'khong gian', 'thien van', 'hanh tinh', 'kinh thien van',
    'luar angkasa', 'antariksa', 'astronomi', 'planet', 'teleskop',
    'अंतरिक्ष', 'खगोल', 'ग्रह', 'ब्रह्मांड', 'दूरबीन',
    'فضاء', 'فلك', 'الكون', 'كوكب', 'تلسكوب', 'سديم',
    'חלל', 'אסטרונומיה', 'יקום', 'כוכב', 'טלסקופ',
  ],
  piano: [
    'piano', 'music', 'jazz', 'chord', 'chords', 'harmony', 'melody', 'music theory', 'voicing', 'voicings', 'sonata', 'keyboard',
    'piano', 'musique', 'jazz', 'accord', 'accords', 'harmonie', 'theorie musicale', 'melodie',
    'klavier', 'piano', 'musik', 'jazz', 'akkord', 'akkorde', 'harmonie', 'musiktheorie', 'melodie',
    'pianoforte', 'piano', 'musica', 'jazz', 'accordo', 'accordi', 'armonia', 'teoria musicale', 'melodia',
    'piano', 'musica', 'jazz', 'acorde', 'acordes', 'armonia', 'teoria musical', 'melodia',
    'piano', 'musica', 'jazz', 'acorde', 'acordes', 'harmonia', 'teoria musical',
    'piano', 'muziek', 'jazz', 'akkoord', 'harmonie', 'muziektheorie',
    'pianino', 'fortepian', 'muzyka', 'jazz', 'akord', 'harmonia',
    'piyano', 'muzik', 'caz', 'akor', 'armoni',
    'пианино', 'фортепиано', 'музыка', 'джаз', 'аккорд', 'гармония',
    'піаніно', 'фортепіано', 'музика', 'джаз', 'акорд', 'гармонія',
    'ピアノ', '音楽', 'ジャズ', 'コード', '和音', 'ハーモニー', '音楽理論',
    '피아노', '음악', '재즈', '코드', '화성', '음악이론',
    '钢琴', '鋼琴', '音乐', '音樂', '爵士', '和弦', '和声', '樂理', '乐理',
    'dan piano', 'am nhac', 'nhac jazz', 'hop am',
    'piano', 'musik', 'jazz', 'akor', 'harmoni',
    'पियानो', 'संगीत', 'जैज', 'स्वर',
    'بيانو', 'موسيقى', 'جاز', 'وتر', 'تناغم',
    'פסנתר', 'מוזיקה', 'גאז', 'אקורד', 'הרמוניה',
  ],
  spoilers: [
    'spoiler', 'spoilers', 'ending', 'final boss', 'boss', 'leaked', 'leak', 'plot twist', 'twist', 'gaming', 'game', 'games', 'walkthrough',
    'spoiler', 'spoilers', 'divulgacher', 'fin', 'boss final', 'boss', 'fuite', 'jeu', 'jeux', 'jeux video', 'rebondissement',
    'spoiler', 'ende', 'endboss', 'boss', 'geleakt', 'spiel', 'spiele', 'gaming', 'komplettlosung', 'wendung',
    'spoiler', 'finale', 'boss finale', 'boss', 'gioco', 'giochi', 'videogiochi', 'colpo di scena',
    'spoiler', 'spoilers', 'final', 'jefe final', 'jefe', 'filtrado', 'juego', 'juegos', 'videojuegos', 'giro',
    'spoiler', 'final', 'chefe final', 'vazou', 'jogo', 'jogos',
    'spoiler', 'einde', 'eindbaas', 'spel', 'spellen', 'gamen',
    'spoiler', 'zakonczenie', 'boss', 'wyciek', 'gra', 'gry',
    'spoiler', 'son', 'oyun', 'oyunlar', 'sizinti',
    'спойлер', 'спойлеры', 'концовка', 'финал', 'босс', 'слив', 'игры', 'игра',
    'спойлер', 'спойлери', 'кінцівка', 'бос', 'ігри', 'гра',
    'ネタバレ', 'エンディング', 'ラスボス', 'ボス', 'リーク', 'ゲーム', '攻略',
    '스포일러', '엔딩', '보스', '유출', '게임', '공략',
    '剧透', '劇透', '结局', '結局', '头目', '剧终', '泄露', '游戏', '遊戲', '攻略',
    'tiet lo', 'ket thuc', 'tro choi', 'game',
    'spoiler', 'akhir', 'bos', 'game', 'permainan',
    'स्पॉइलर', 'गेम', 'खेल', 'अंत',
    'حرق', 'نهاية', 'الزعيم', 'العاب', 'لعبة',
    'ספוילר', 'סוף', 'בוס', 'משחק', 'משחקים',
  ],
  clickbait: [
    'clickbait', 'drama', 'exposed', 'gone wrong', 'shocking', 'hype', 'scandal', 'gossip', 'entertainment',
    'putaclic', 'puteaclic', 'drama', 'drame', 'revele', 'choquant', 'scandale', 'mal tourne',
    'clickbait', 'drama', 'enthullt', 'schock', 'schockierend', 'skandal', 'schief gelaufen',
    'clickbait', 'drama', 'dramma', 'smascherato', 'scandalo', 'scioccante', 'finito male',
    'clickbait', 'drama', 'expuesto', 'salio mal', 'escandalo', 'impactante',
    'clickbait', 'drama', 'exposto', 'deu errado', 'escandalo', 'chocante',
    'clickbait', 'drama', 'ontmaskerd', 'schokkend', 'schandaal',
    'clickbait', 'drama', 'afera', 'ujawnione', 'szokujace',
    'clickbait', 'drama', 'ifsa', 'skandal', 'sok',
    'кликбейт', 'драма', 'разоблачение', 'скандал', 'шок', 'пошло не так',
    'клікбейт', 'драма', 'викриття', 'скандал', 'шок',
    '釣り', 'クリックベイト', '炎上', '暴露', '衝撃', 'ドラマ',
    '어그로', '클릭베이트', '폭로', '논란', '충격', '드라마',
    '标题党', '標題黨', '爆料', '反转', '震撼', '丑闻', '醜聞',
    'cau view', 'drama', 'boc phot', 'gay soc',
    'clickbait', 'drama', 'terbongkar', 'heboh', 'skandal',
    'क्लिकबेट', 'ड्रामा', 'खुलासा', 'चौकाने वाला',
    'كليكبيت', 'دراما', 'فضيحة', 'صادم', 'مكشوف',
    'קליקבייט', 'דרמה', 'נחשף', 'שערורייה', 'מזעזע',
  ],
  devlog: [
    'devlog', 'shader', 'shaders', 'raymarching', 'raymarched', 'indie', 'indie game', 'game dev', 'gamedev', 'game engine', 'programming', 'coding', 'graphics', 'rendering', 'pixel art', 'voxel', 'clouds',
    'devlog', 'shader', 'jeu inde', 'programmation', 'code', 'graphisme', 'nuages', 'moteur de jeu',
    'devlog', 'shader', 'indie', 'programmierung', 'programmieren', 'spielentwicklung', 'grafik', 'wolken',
    'devlog', 'shader', 'indie', 'programmazione', 'sviluppo giochi', 'grafica', 'nuvole',
    'devlog', 'shader', 'indie', 'programacion', 'desarrollo de juegos', 'graficos', 'nubes',
    'devlog', 'shader', 'indie', 'programacao', 'desenvolvimento de jogos', 'graficos',
    'devlog', 'shader', 'programmeren', 'indie', 'spelontwikkeling',
    'devlog', 'shader', 'programowanie', 'indie', 'grafika',
    'devlog', 'shader', 'programlama', 'oyun gelistirme', 'kodlama',
    'девлог', 'шейдер', 'шейдеры', 'инди', 'программирование', 'графика', 'разработка игр',
    'девлог', 'шейдер', 'інді', 'програмування', 'графіка',
    '開発ログ', 'シェーダー', 'インディー', 'プログラミング', 'ゲーム開発', 'グラフィックス',
    '개발일지', '셰이더', '인디', '프로그래밍', '게임 개발', '그래픽',
    '开发日志', '開發日誌', '着色器', '著色器', '独立游戏', '獨立遊戲', '编程', '編程', '图形', '圖形',
    'lap trinh', 'shader', 'devlog', 'do hoa',
    'devlog', 'shader', 'pemrograman', 'indie', 'grafis',
    'प्रोग्रामिंग', 'कोडिंग', 'डेवलॉग', 'गेम डेव',
    'برمجة', 'تطوير العاب', 'رسوميات', 'اندي',
    'תכנות', 'פיתוח משחקים', 'גרפיקה', 'אינדי',
  ],
  sponsored: [
    'sponsored', 'ad', 'ads', 'promo', 'promotion', 'commercial', 'wallet',
    'sponsorise', 'pub', 'publicite', 'annonce', 'promo',
    'gesponsert', 'werbung', 'anzeige', 'aktion',
    'sponsorizzato', 'pubblicita', 'annuncio', 'promo',
    'patrocinado', 'anuncio', 'publicidad', 'promo',
    'patrocinado', 'anuncio', 'publicidade',
    'gesponsord', 'advertentie', 'reclame',
    'sponsorowane', 'reklama',
    'sponsorlu', 'reklam',
    'реклама', 'спонсор', 'промо',
    'реклама', 'спонсор',
    '広告', 'プロモーション', 'スポンサー',
    '광고', '스폰서', '프로모션',
    '广告', '廣告', '赞助', '贊助', '推广', '推廣',
    'quang cao', 'tai tro',
    'iklan', 'bersponsor',
    'विज्ञापन', 'प्रायोजित',
    'اعلان', 'ممول', 'ترويج',
    'ממומן', 'פרסומת', 'מודעה',
  ],
  nsfw: [
    'nsfw', '18+', 'age-restricted', 'age restricted', 'adult', 'club', 'explicit',
    'limite d age', 'adulte',
    'altersbeschrankt', 'erwachsene',
    'vietato ai minori', 'adulti',
    'mayores de edad', 'adultos',
    'взрослый',
    '年齢制限', '成人',
    '연령 제한', '성인',
    '年龄限制', '年齡限制', '成人',
  ],
};

const NORMALIZED_TOPIC_SYNONYMS: Record<SimTopicId, string[]> = Object.fromEntries(
  (Object.entries(MULTILINGUAL_TOPIC_SYNONYMS) as [SimTopicId, readonly string[]][]).map(
    ([topicId, terms]) => [
      topicId,
      Array.from(new Set(terms.map((term) => normalizeMultilingualText(term)).filter(Boolean))),
    ]
  )
) as Record<SimTopicId, string[]>;

function tokenMatches(hayToken: string, kwToken: string): boolean {
  if (hayToken === kwToken) return true;
  if (kwToken.length >= 4 && hayToken.startsWith(kwToken)) return true;
  if (
    hayToken.length >= 5 &&
    kwToken.length >= 5 &&
    kwToken.startsWith(hayToken) &&
    kwToken.length - hayToken.length <= 2
  ) {
    return true;
  }
  return false;
}

export function matchesNormalizedBoundary(haystackRaw: string, keywordRaw: string): boolean {
  const normKw = normalizeMultilingualText(keywordRaw);
  const normHay = normalizeMultilingualText(haystackRaw);
  if (!normKw || !normHay) return false;

  if (CJK_OR_NOSPACE_RE.test(normKw)) {
    return normHay.includes(normKw);
  }

  const hayTokens = tokenizeNormalized(normHay);
  const kwTokens = tokenizeNormalized(normKw);
  if (hayTokens.length === 0 || kwTokens.length === 0) return false;

  if (kwTokens.length === 1) {
    const target = kwTokens[0];
    return hayTokens.some((tok) => tokenMatches(tok, target));
  }

  for (let i = 0; i <= hayTokens.length - kwTokens.length; i++) {
    let allMatch = true;
    for (let j = 0; j < kwTokens.length; j++) {
      if (!tokenMatches(hayTokens[i + j], kwTokens[j])) {
        allMatch = false;
        break;
      }
    }
    if (allMatch) return true;
  }

  return false;
}

function matchesTopicSynonym(keywordRaw: string, topicIds: readonly SimTopicId[]): boolean {
  const normKw = normalizeMultilingualText(keywordRaw);
  if (!normKw) return false;

  const rawLower = keywordRaw.trim().toLocaleLowerCase();
  for (const topicId of topicIds) {
    if (topicId === 'nsfw' && (rawLower === '18+' || rawLower.includes('18+'))) {
      return true;
    }
    const synonyms = NORMALIZED_TOPIC_SYNONYMS[topicId];
    for (const syn of synonyms) {
      if (syn === normKw) return true;
      if (syn.length >= 6 && normKw.includes(syn)) return true;
      if (matchesNormalizedBoundary(normKw, syn)) return true;
    }
  }
  return false;
}

const KEYWORD_MATCH_BREAKDOWN: SimBreakdown = {
  titleChannel: 1.0,
  semantic: 0.86,
  visual: 0.55,
};

const SEMANTIC_MATCH_BREAKDOWN: SimBreakdown = {
  titleChannel: 0.42,
  semantic: 0.87,
  visual: 0.72,
};

/**
 * Evaluates a single `(item, rule)` pair and returns a match only when `score >= SIM_THRESHOLD`.
 * Identical videos evaluated across Home Feed, Shorts, and Watch Monitor produce identical scores.
 */
export function evaluateRuleForItem(
  item: MatchableItem,
  rule: SimRule,
  localized?: SimLocalizedText
): SimRuleMatch | null {
  if (!rule.active) return null;

  if (rule.id === 'builtin-ads-shorts') {
    if (!item.isSponsored) return null;
    const preset = item.presetMatches?.[rule.id];
    const score = preset?.score ?? 1.0;
    if (score < SIM_THRESHOLD) return null;
    return {
      rule,
      score,
      kind: preset?.kind ?? 'sponsored',
      breakdown: preset?.breakdown ?? { titleChannel: 1.0, semantic: 0.9, visual: 0.88 },
      reasonDetailKey: preset?.reasonDetailKey,
    };
  }

  if (rule.id === 'builtin-nsfw') {
    if (!item.isNsfw) return null;
    const preset = item.presetMatches?.[rule.id];
    const score = preset?.score ?? 0.93;
    if (score < SIM_THRESHOLD) return null;
    return {
      rule,
      score,
      kind: preset?.kind ?? 'nsfw',
      breakdown: preset?.breakdown ?? { titleChannel: 0.93, semantic: 0.88, visual: 0.91 },
      reasonDetailKey: preset?.reasonDetailKey,
    };
  }

  if (!rule.custom) {
    const preset = item.presetMatches?.[rule.id];
    if (!preset || preset.score < SIM_THRESHOLD) return null;
    return {
      rule,
      score: preset.score,
      kind: preset.kind,
      breakdown: preset.breakdown,
      reasonDetailKey: preset.reasonDetailKey,
    };
  }

  // Custom rule evaluation: check literal title/channel first (1.00 Keyword),
  // then tags/category/caption or multilingual topic synonyms (0.87 Semantic).
  const titleChannelTexts = [item.title, item.channel, localized?.title, localized?.channel].filter(
    (part): part is string => Boolean(part)
  );
  const metadataTexts = [
    item.category,
    localized?.category,
    item.captionExcerpt,
    localized?.caption,
    ...item.tags,
  ].filter((part): part is string => Boolean(part));

  let bestScore = 0;
  let bestKind: SimMatchKind = 'semantic';
  let bestBreakdown: SimBreakdown = SEMANTIC_MATCH_BREAKDOWN;

  for (const rawKw of rule.keywords) {
    const kw = rawKw.trim();
    if (!kw) continue;

    if (titleChannelTexts.some((text) => matchesNormalizedBoundary(text, kw))) {
      bestScore = 1.0;
      bestKind = 'keyword';
      bestBreakdown = KEYWORD_MATCH_BREAKDOWN;
      break;
    }

    if (
      metadataTexts.some((text) => matchesNormalizedBoundary(text, kw)) ||
      matchesTopicSynonym(kw, item.topicIds)
    ) {
      if (0.87 > bestScore) {
        bestScore = 0.87;
        bestKind = 'semantic';
        bestBreakdown = SEMANTIC_MATCH_BREAKDOWN;
      }
    }
  }

  if (bestScore < SIM_THRESHOLD) return null;

  return {
    rule,
    score: bestScore,
    kind: bestKind,
    breakdown: bestBreakdown,
  };
}

export function findBestMatch(
  item: MatchableItem,
  rules: readonly SimRule[],
  localized?: SimLocalizedText
): SimRuleMatch | null {
  let best: SimRuleMatch | null = null;
  for (const rule of rules) {
    const candidate = evaluateRuleForItem(item, rule, localized);
    if (candidate && (!best || candidate.score > best.score)) {
      best = candidate;
    }
  }
  return best;
}

export function findAllMatches(
  item: MatchableItem,
  rules: readonly SimRule[],
  localized?: SimLocalizedText
): SimRuleMatch[] {
  const matches: SimRuleMatch[] = [];
  for (const rule of rules) {
    const candidate = evaluateRuleForItem(item, rule, localized);
    if (candidate) matches.push(candidate);
  }
  matches.sort((a, b) => b.score - a.score);
  return matches;
}

export function getModalityLabelKey(kind: SimMatchKind): string {
  switch (kind) {
    case 'keyword':
      return 'sim.modality.keyword';
    case 'semantic':
      return 'sim.modality.semantic';
    case 'keyword_semantic':
      return 'sim.modality.keywordSemantic';
    case 'caption_frame':
      return 'sim.modality.captionFrame';
    case 'keyword_caption':
      return 'sim.modality.keywordCaption';
    case 'sponsored':
      return 'sim.modality.sponsored';
    case 'nsfw':
      return 'sim.modality.nsfw';
  }
}

export function formatSimScore(score: number): string {
  return score.toFixed(2);
}
