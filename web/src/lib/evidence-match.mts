import type { Article, EvidenceGroup, Topic } from './evidence-types.mts';

// The hour is an observation in 有影's digest, not the publication time of
// any particular video. Either medium may cover a development first.
const DAY = 24 * 60 * 60 * 1000;
// Don't split a preceding place/brand ending in 南 (河南投資, 華南投信).
const regions =
  /台北|新北|基隆|桃園|新竹|苗栗|台中|彰化|(?<![越河雲海華湖濟江嶺])南投|雲林|嘉義|台南|高雄|屏東|宜蘭|花蓮|台東|澎湖|金門|連江/g;
const countries = /美國|中國|日本|印度|南韓|北韓|俄羅斯|烏克蘭|菲律賓|新加坡|越南|德國|法國|英國|加拿大|澳洲|伊朗|以色列/g;
const organizations = /台積電|輝達|微軟|谷歌|亞馬遜|英特爾|三星|民進黨|國民黨|民眾黨/g;
const portfolios =
  /副[市縣]長|(?:交通|勞動|教育|青年|社會|文化|財政|經發|衛生|警察|建設|水利|觀光|環保|民政|消防|都發|工務|農業|運動|公訓|新聞)[局處]/g;
const appointments =
  /小內閣(?!決議|會議|通過|開會)|新內閣|首波人事|[市縣]府.{0,5}(?:人事|換將|改組)|(?:接任?|任|延攬|慰留|撤換|挖角|掌).{0,12}(?:副[市縣]長|局長|處長|青年局|教育局|公訓處)|(?:副[市縣]長|局長|處長).{0,6}(?:去留|沿用|換人|卸任)/;
const actions: [string, RegExp][] = [
  ['起火', /失火|起火|火警|火災|大火|燃燒|救火/],
  ['車禍', /車禍|追撞|碰撞|撞擊|撞死|撞傷|撞倒|撞上|擦撞|肇逃/],
  ['地震', /強震|地震|餘震/],
  ['降溫', /降溫|低溫|寒流|濕冷|轉冷|氣溫下探/],
  ['出口管制', /出口.{0,4}(?:管制|限制|禁令)|管制.{0,3}名單/],
  ['判決', /判決|宣判|改判|判刑|判處|一審|二審|三審|免死|逃死/],
  ['併購', /併購|收購|合併案|併吞/],
  ['升息', /升息|加息|調升利率|利率上調/],
  ['降息', /降息|減息|調降利率|利率下調/],
  ['發放補助或現金', /普發|發放現金|現金發放|發放補助/],
  ['感染', /確診|染疫|感染|本土病例|本土首例/],
  ['進水', /進水|滲水/],
  ['船舶事故', /擱淺|觸礁|(?:艦|船).{0,8}傾斜/],
  ['嘻笑', /嘻笑|訕笑/],
  ['訓斥', /訓斥|斥責/],
  ['辭職', /請辭|辭職|辭去|辭任/],
  ['停班停課', /停班停課|停課停班|颱風假/],
  ['致歉', /道歉|致歉|表達歉意/],
  ['表決', /表決|三讀|院會通過|立院通過/],
  ['會談', /會談|會晤|會見|會面|峰會/],
  ['選舉', /補選|參選|當選|競選|初選|選舉/],
  ['訪問', /訪問|拜訪|出訪|訪台|訪美|訪中|來台|抵台|到訪|參訪/],
  ['投資', /投資|設廠|建廠|擴廠|增資/],
  ['登月', /登月|登陸月球|月球.{0,4}(?:著陸|探測)/],
  ['演講', /演講|演說|致詞/],
  ['發表', /發表|發布|推出/],
  ['罷工', /罷工|停工抗議/],
];

const namePattern =
  /(?=([陳林黃張李王吳劉蔡楊許鄭謝洪郭邱曾廖賴徐周葉蘇莊呂江何蕭羅高潘簡朱鍾游彭詹胡施沈余趙柯翁魏孫戴范方宋鄧杜傅侯蔣盧][\p{Script=Han}]{2}))/gu;
function actorOnly(phrase: string) {
  const rest = phrase
    .replace(organizations, '')
    .replace(
      /董事長|執行長|總裁|總經理|創辦人|主席|^[\p{Script=Han}]{1,4}(?:部長|局長|院長|主任)|[\p{Script=Han}]{2,6}(?:公司|大學|銀行|集團)/gu,
      '',
    );
  return !rest || /^[a-z]+$/.test(rest) || (rest.length === 3 && rest.search(namePattern) === 0);
}

function analyze(title: string, date: string) {
  const text = title
    .slice(0, 300)
    .normalize('NFKC')
    .toLowerCase()
    // Strip a syndication credit before extracting locations or matching
    // phrases. A city in the publisher's name isn't necessarily the venue.
    .replace(/\s+[-–—|]\s*[^|]{1,48}(?:郵報|時報|日報|晚報|傳媒|電視台|新聞網?|生活網)(?:\s+[-–—|]\s*.{1,48})?\s*$/u, ' ')
    .replaceAll('臺', '台')
    .replace(/(?<!新)(?:新竹縣)?竹北市?/g, '新竹縣竹北')
    .replace(/(?<![新台雙竹])北市(?!場)/g, '台北市')
    .replace(/雙北/g, '台北 新北')
    .replace(/特朗普/g, '川普')
    .replace(/普京/g, '普丁')
    .replace(/\btsmc\b/g, '台積電')
    .replace(/\bnvidia\b/g, '輝達')
    .replace(/\bmicrosoft\b/g, '微軟')
    .replace(/\bgoogle\b/g, '谷歌')
    .replace(/民主進步黨/g, '民進黨')
    .replace(/中國國民黨/g, '國民黨')
    .replace(/台灣民眾黨/g, '民眾黨')
    .replace(/(?<![零一二三四五六七八九十百千\d])一萬元/g, '1萬元')
    .replace(/韓國(?!瑜)/g, '南韓')
    .replace(/日銀(?!行)|日本銀行/g, '日本央行')
    .replace(/中央銀行/g, '央行')
    .replace(/立法院/g, '立院')
    .replace(
      /普發(?:現金)?(?:新台幣)?([一二三四五六七八九]|\d+)萬(?![千百十\d人份張美件])元?/g,
      (_, n: string) => '普發' + ('一二三四五六七八九'.indexOf(n) + 1 || n) + '萬元',
    )
    .replace(/歪斜/g, '傾斜')
    .replace(/滲水/g, '進水')
    .replace(/宣佈/g, '宣布')
    .replace(/快新聞|快訊|即時新聞|獨家|最新消息/g, ' ');
  const cabinet = appointments.test(text);
  // A transfer's origin is not another cabinet in the same announcement.
  const local = cabinet ? text.replace(/向.{1,10}借將|借將.{1,6}(?=[、!,，])/g, '') : text;
  const places = [...new Set(local.match(regions))].sort();
  const nations = [...new Set(text.match(countries))].sort();
  const orgs = [...new Set(text.match(organizations))];
  // Keep explicit organization names even for subjects outside the alias list.
  // Only use a clean headline prefix, never arbitrary text preceding 公司.
  const firm = text.match(/^([\p{Script=Han}a-z]{2,6}?)(?:公司|集團|大學|銀行)/u);
  if (!orgs.length && firm) orgs.push(firm[1]);
  const amounts = text.match(/\d+(?:\.\d+)?萬(?:元|美元)/g) ?? [];
  const offices = text.match(portfolios) ?? [];
  const names = cabinet ? [...text.replace(regions, ' ').matchAll(namePattern)].map((m) => m[1]) : [];
  const events = actions.filter(([, pattern]) => pattern.test(text)).map(([name]) => name);
  // Don't count a place twice, or generic reporting language as a second fact.
  const words = text
    .replace(new RegExp('(?:' + regions.source + ')(?:市|縣)?', 'g'), ' ')
    .replace(
      /發生|出席|活動|任務|計畫|引發|爭議|曝光|宣布|表示|回應|一度|首度|最新|報導|新聞|網友|批評|公開|原來|原因|一次看|這件事|怎麼看|說明|指出|議員|總統|市長當選人|行政院長/g,
      ' ',
    )
    .replace(/[^\p{Script=Han}a-z0-9]+/gu, ' ');
  const grams = new Set<string>();
  for (const word of words.split(' ')) {
    for (let i = 1; i < word.length; i++) grams.add(word.slice(i - 1, i + 1));
  }
  return { at: Date.parse(date), text, words, grams, places, nations, orgs, amounts, offices, names, events, cabinet, inferred: false };
}
type Headline = ReturnType<typeof analyze>;

// No permanent person→office table. Only use a name-like phrase seen in
// at least two distinct local appointment headlines, unambiguous in this
// thread. Never infer a comparison from the mere presence of two names.
function inferPlaces(news: Headline[], topics: Headline[]) {
  const mentions = new Map<string, Map<string, Set<string>>>();
  for (const item of news) {
    if (item.places.length !== 1) continue;
    for (const name of item.names) {
      const places = mentions.get(name) ?? new Map<string, Set<string>>();
      const titles = places.get(item.places[0]) ?? new Set<string>();
      titles.add(item.text);
      places.set(item.places[0], titles);
      mentions.set(name, places);
    }
  }
  for (const item of [...news, ...topics]) {
    if (item.places.length) continue;
    const possible = new Set<string>();
    for (const name of item.names) {
      const places = mentions.get(name);
      if (places?.size !== 1) continue;
      for (const [place, titles] of places) if (titles.size >= 2) possible.add(place);
    }
    if (possible.size === 1) {
      item.places = [...possible];
      item.inferred = true;
    }
  }
}

// Adjacent matching bigrams represent one phrase, not independent signals.
// Preserve the actual shared wording so the reader can inspect the decision.
function shared(a: Headline, b: Headline) {
  const phrases = new Set<string>();
  for (let i = 0; i < a.words.length - 1; i++) {
    if (!b.grams.has(a.words.slice(i, i + 2))) continue;
    let end = i + 2;
    while (end < a.words.length && a.words[end] !== ' ' && b.words.includes(a.words.slice(i, end + 1))) end++;
    const phrase = a.words.slice(i, end);
    phrases.add(phrase);
    i = end - 1;
  }
  const terms = [...phrases];
  return terms.filter((p) => !terms.some((other) => other !== p && other.includes(p))).sort((x, y) => y.length - x.length);
}

function conflict(a: string[], b: string[]) {
  return a.length > 0 && b.length > 0 && !a.some((item) => b.includes(item));
}

function incompatible(a: Headline, b: Headline) {
  if (a.cabinet !== b.cabinet || conflict(a.places, b.places)) return true;
  if (a.cabinet) return false;
  // An unnamed central bank is insufficient evidence to cross borders.
  if (
    a.text.includes('央行') &&
    b.text.includes('央行') &&
    a.nations.length !== b.nations.length &&
    Math.max(a.nations.length, b.nations.length) === 1
  )
    return true;
  return (
    conflict(a.nations, b.nations) ||
    conflict(a.amounts, b.amounts) ||
    conflict(a.events, b.events) ||
    conflict(a.orgs, b.orgs) ||
    (a.orgs.length === 2 && b.orgs.length === 2 && !a.orgs.every((org) => b.orgs.includes(org)))
  );
}

function compare(a: Headline, b: Headline, grouping: boolean) {
  if (!(Math.abs(a.at - b.at) <= DAY) || incompatible(a, b)) return;
  const place = a.places.filter((p) => b.places.includes(p)).join('、');
  // A comparison can be evidence for each city, but must not join their news.
  if (grouping && (a.places.length > 1 || b.places.length > 1) && a.places.join() !== b.places.join()) return;
  if (grouping && (a.nations.length > 1 || b.nations.length > 1) && a.nations.join() !== b.nations.join()) return;
  const event = a.events.find((e) => b.events.includes(e));
  const person = a.names.find((name) => b.names.includes(name));
  if (a.cabinet) {
    if (!place && !person) return;
    if (!grouping && conflict(a.offices, b.offices)) return;
  }
  const phrases = shared(a, b);
  const longest = phrases[0]?.length ?? 0;
  const overlap = phrases.reduce((sum, p) => sum + p.length, 0);
  if (!a.cabinet) {
    // Require independent clues or a sufficiently distinctive long quotation.
    const distinctive = longest >= 7 || (phrases.length > 1 && overlap >= 6);
    // Generic actions alone (even multi-character ones) are not subjects.
    if (event && phrases.length === 1 && actions.some(([name, re]) => name === event && phrases[0].replace(re, '').length < 2)) return;
    if (event ? longest < 3 && overlap < 4 : !distinctive || phrases.every(actorOnly)) return;
  }
  const score = overlap + (event ? 2 : 0) + (person ? 4 : 0) + (place ? 3 : 0);
  return { score, place, event, phrases };
}

type Pair = NonNullable<ReturnType<typeof compare>>;
function explain(a: Headline, b: Headline, pair: Pair) {
  const reasons = ['發稿與議題時段相距 24 小時內'];
  const uncertainties: string[] = [];
  if (a.cabinet) reasons.push(`同談${pair.place || '地方'}人事`);
  else if (pair.event) reasons.push(`同談${pair.event}`);
  if (pair.place && !a.cabinet) reasons.push(`同提${pair.place}`);
  if (pair.phrases.length) reasons.push(`標題共用詞（含別稱）「${pair.phrases.slice(0, 3).join('」、「')}」`);
  if (a.cabinet && !pair.place) uncertainties.push('部分標題未明示地區');
  if (a.inferred || b.inferred) uncertainties.push('地區依同批標題的人名線索推估');
  if (a.places.length > 1 || b.places.length > 1 || a.nations.length > 1 || b.nations.length > 1)
    uncertainties.push('同時涉及多地，可能只有部分內容相符');
  if (!a.cabinet && !pair.event) uncertainties.push('僅依標題詞組判斷，可能是不同進展');
  return { reasons, uncertainties };
}

export function matchEvidence(articles: Article[], topics: Topic[]): { groups: EvidenceGroup[]; unmatched: Article[] } {
  const news = articles.map((item) => analyze(item.title, item.publishedAt));
  const hourly = topics.map((item) => analyze(item.title, item.hourAt));
  inferPlaces(news, hourly);

  // Greedy stars instead of transitive closure: every report must agree with
  // the representative directly. An isolated story needs a topic to surface.
  const neighbors = news.map(() => new Set<number>());
  for (let i = 0; i < news.length; i++) {
    for (let j = 0; j < i; j++) {
      if (!compare(news[i], news[j], true)) continue;
      neighbors[i].add(j);
      neighbors[j].add(i);
    }
  }
  const located = (i: number) => Number(news[i].places.length > 0 || news[i].nations.length > 0);
  const seeds = news
    .map((_, i) => i)
    .sort((i, j) => located(j) - located(i) || neighbors[j].size - neighbors[i].size || articles[i].id - articles[j].id);
  const assigned = new Set<number>();
  const clusters: { group: EvidenceGroup; members: number[] }[] = [];
  for (const seed of seeds) {
    if (assigned.has(seed)) continue;
    const members = [seed];
    for (const i of neighbors[seed]) {
      // A vague headline must not bridge two incompatible named subjects.
      if (!assigned.has(i) && !members.some((n) => incompatible(news[n], news[i]))) members.push(i);
    }
    for (const i of members) assigned.add(i);
    const row = news[seed];
    const label = row.cabinet && row.places.length ? row.places.join('、') + '地方人事' : articles[seed].title;
    clusters.push({ members, group: { id: `story-${articles[seed].id}`, label, articles: members.map((i) => articles[i]), matches: [] } });
  }

  // The generic rules require at least two overlapping bigrams. Skip full
  // phrase extraction for the many unrelated topics in an hourly digest.
  const indexByGram = new Map<string, number[]>();
  for (const [index, item] of news.entries()) {
    if (item.cabinet) continue;
    for (const gram of item.grams) {
      const list = indexByGram.get(gram) ?? [];
      list.push(index);
      indexByGram.set(gram, list);
    }
  }
  for (const [t, topic] of hourly.entries()) {
    const common = new Uint16Array(news.length);
    if (!topic.cabinet) {
      for (const gram of topic.grams) {
        for (const index of indexByGram.get(gram) ?? []) common[index]++;
      }
    }
    const winners = new Map<string, { group: EvidenceGroup; hits: { index: number; pair: Pair }[] }>();
    for (const { group, members } of clusters) {
      const seed = news[members[0]];
      if (incompatible(seed, topic)) continue;
      const hits = [];
      for (const index of members) {
        if (!topic.cabinet && common[index] < 2) continue;
        const pair = compare(news[index], topic, false);
        if (pair) hits.push({ index, pair });
      }
      if (!hits.length) continue;
      hits.sort((a, b) => b.pair.score - a.pair.score || articles[a.index].id - articles[b.index].id);
      const key = topic.places.length > 1 ? seed.places.join() : topic.nations.length > 1 ? seed.nations.join() : '';
      // For a single-place topic prefer its local coverage over a broader
      // comparison, even if the latter happens to quote a longer phrase.
      const previous = winners.get(key);
      const scope = (i: number) => Number(news[i].places.length === topic.places.length && news[i].nations.length === topic.nations.length);
      if (!previous || (scope(hits[0].index) - scope(previous.hits[0].index) || hits[0].pair.score - previous.hits[0].pair.score) > 0)
        winners.set(key, { group, hits });
    }
    for (const { group, hits } of winners.values()) {
      const { index, pair } = hits[0];
      group.matches.push({ topic: topics[t], articleIds: hits.map((h) => articles[h.index].id), ...explain(news[index], topic, pair) });
    }
  }
  const groups: EvidenceGroup[] = [];
  const unmatched: Article[] = [];
  for (const { group } of clusters) {
    if (group.articles.length > 1 || group.matches.length) groups.push(group);
    else unmatched.push(group.articles[0]);
  }
  groups.sort((a, b) => Number(!!b.matches.length) - Number(!!a.matches.length) || b.articles.length - a.articles.length);
  return { groups, unmatched };
}
