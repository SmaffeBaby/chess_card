export type OpeningLine = {
  eco: string;
  name: string;
  uci: string[];
  san: string[];
  positions: number[];
};

export type OpeningCatalog = {
  source: string;
  revision: string;
  license: string;
  positions: string[];
  openings: OpeningLine[];
};

export type OpeningMatch = { line: OpeningLine; ply: number };
export type OpeningIndex = {
  catalog: OpeningCatalog;
  byPosition: Map<string, OpeningMatch[]>;
  byName: Map<string, OpeningLine>;
  choices: OpeningLine[];
};

const POPULAR_FAMILIES = [
  'Italian Game', 'Ruy Lopez', 'Sicilian Defense', 'French Defense', 'Caro-Kann Defense',
  "Queen's Gambit", 'London System', "King's Indian Defense", 'English Opening',
  'Scotch Game', 'Scandinavian Defense', 'Slav Defense', "Queen's Gambit Declined",
  "Queen's Gambit Accepted", 'Nimzo-Indian Defense', "King's Gambit", 'Petrov\'s Defense',
  'Four Knights Game', 'Vienna Game', 'Réti Opening', 'Zukertort Opening', 'Catalan Opening', 'Dutch Defense',
  'Grünfeld Defense', "Queen's Indian Defense", 'Pirc Defense', 'Alekhine Defense',
];

const RUSSIAN_FAMILIES: Record<string, string> = {
  'Italian Game': 'Итальянская партия', 'Ruy Lopez': 'Испанская партия',
  'Sicilian Defense': 'Сицилианская защита', 'French Defense': 'Французская защита',
  'Caro-Kann Defense': 'Защита Каро — Канн', "Queen's Gambit": 'Ферзевый гамбит',
  "Queen's Gambit Accepted": 'Принятый ферзевый гамбит', "Queen's Gambit Declined": 'Отказанный ферзевый гамбит',
  'London System': 'Лондонская система', "King's Indian Defense": 'Староиндийская защита',
  "King's Indian Attack": 'Староиндийское начало', 'English Opening': 'Английское начало',
  'Scotch Game': 'Шотландская партия', 'Scandinavian Defense': 'Скандинавская защита',
  'Slav Defense': 'Славянская защита', 'Semi-Slav Defense': 'Полуславянская защита',
  'Nimzo-Indian Defense': 'Защита Нимцовича', "Queen's Indian Defense": 'Новоиндийская защита',
  "King's Gambit": 'Королевский гамбит', "King's Gambit Accepted": 'Принятый королевский гамбит',
  "King's Gambit Declined": 'Отказанный королевский гамбит', "Petrov's Defense": 'Русская партия (защита Петрова)',
  'Four Knights Game': 'Дебют четырёх коней', 'Three Knights Opening': 'Дебют трёх коней',
  'Vienna Game': 'Венская партия', 'Réti Opening': 'Дебют Рети', 'Catalan Opening': 'Каталонское начало',
  'Dutch Defense': 'Голландская защита', 'Grünfeld Defense': 'Защита Грюнфельда',
  'Pirc Defense': 'Защита Пирца — Уфимцева', 'Alekhine Defense': 'Защита Алехина',
  'Philidor Defense': 'Защита Филидора', 'Modern Defense': 'Современная защита',
  'Nimzowitsch Defense': 'Защита Нимцовича (1.e4 Nc6)', 'Benoni Defense': 'Защита Бенони',
  'Benko Gambit': 'Волжский гамбит', 'Bogo-Indian Defense': 'Защита Боголюбова',
  'Trompowsky Attack': 'Атака Тромповского', 'Torre Attack': 'Атака Торре',
  'Bird Opening': 'Дебют Бёрда', 'Colle System': 'Система Колле', 'Ponziani Opening': 'Дебют Понциани',
  'Center Game': 'Центральный дебют', "Bishop's Opening": 'Дебют слона',
  "King's Pawn Game": 'Дебют королевской пешки', "Queen's Pawn Game": 'Дебют ферзевой пешки',
  'Indian Defense': 'Индийская защита', 'Old Indian Defense': 'Староиндийская защита без фианкетто',
  'Tarrasch Defense': 'Защита Тарраша', 'Polish Opening': 'Дебют Сокольского',
  'Nimzo-Larsen Attack': 'Дебют Ларсена', 'Zukertort Opening': 'Дебют Цукерторта',
  'Hungarian Opening': 'Венгерское начало', 'Grob Opening': 'Дебют Гроба',
  'Blackmar-Diemer Gambit': 'Гамбит Блэкмара — Димера', 'Latvian Gambit': 'Латышский гамбит',
  'Danish Gambit': 'Северный гамбит', 'Owen Defense': 'Защита Оуэна',
  'Rapport-Jobava System': 'Система Раппорта — Джобавы', 'Englund Gambit': 'Гамбит Энглунда',
  'Amar Opening': 'Дебют Амара', 'Hippopotamus Defense': 'Защита гиппопотама',
};

const RUSSIAN_VARIATIONS: Record<string, string> = {
  'Najdorf Variation': 'вариант Найдорфа', 'Dragon Variation': 'вариант дракона',
  'Accelerated Dragon': 'ускоренный дракон', 'Hyperaccelerated Dragon': 'гиперускоренный дракон',
  'Classical Variation': 'классический вариант', 'Exchange Variation': 'разменный вариант',
  'Advance Variation': 'вариант с продвижением', 'Open Variation': 'открытый вариант',
  'Closed Variation': 'закрытый вариант', 'Main Line': 'основной вариант',
  'Berlin Defense': 'берлинская защита', 'Marshall Attack': 'атака Маршалла',
  'Two Knights Defense': 'защита двух коней', 'Giuoco Piano': 'тихая итальянская партия',
  'Giuoco Pianissimo': 'тихая итальянская партия (пианиссимо)', 'Evans Gambit': 'гамбит Эванса',
  'Alapin Variation': 'вариант Алапина', 'English Attack': 'английская атака',
  'Sveshnikov Variation': 'вариант Свешникова', 'Taimanov Variation': 'вариант Тайманова',
  'Kan Variation': 'вариант Кана', 'Scheveningen Variation': 'схевенингенский вариант',
  'Winawer Variation': 'вариант Винавера', 'Tarrasch Variation': 'вариант Тарраша',
  'Panov Attack': 'атака Панова', 'Tartakower Variation': 'вариант Тартаковера',
  'Orthodox Defense': 'ортодоксальная защита', 'Fianchetto Variation': 'вариант с фианкетто',
  'Sämisch Variation': 'вариант Земиша', 'Bayonet Attack': 'атака штыком',
  'Fried Liver Attack': 'атака жареной печени', 'Møller Attack': 'атака Мёллера',
};

export function openingFamily(name: string) {
  return name.split(':', 1)[0];
}

export function openingTitle(name: string) {
  const family = openingFamily(name);
  const suffix = name.slice(family.length + 2);
  const localized = RUSSIAN_FAMILIES[family] ?? family;
  return suffix ? `${localized}: ${suffix.split(', ').map(part => RUSSIAN_VARIATIONS[part] ?? part).join(', ')}` : localized;
}

function popularity(name: string) {
  const index = POPULAR_FAMILIES.indexOf(openingFamily(name));
  return index < 0 ? POPULAR_FAMILIES.length : index;
}

const BLACK_DEFENSES = [
  'Sicilian Defense', 'French Defense', 'Caro-Kann Defense', 'Scandinavian Defense',
  'Alekhine Defense', "King's Indian Defense", 'Slav Defense', "Queen's Gambit Declined",
  "Queen's Gambit Accepted", 'Nimzo-Indian Defense', 'Indian Defense',
  'Pirc Defense', 'Modern Defense', "Petrov's Defense", 'Philidor Defense',
  'Dutch Defense', 'Grünfeld Defense', "Queen's Indian Defense", 'Semi-Slav Defense',
  'Benoni Defense', 'Nimzowitsch Defense',
];
const BLACK_RESPONSES = [
  'Two Knights Defense', 'Giuoco Piano', 'Berlin Defense', 'Morphy Defense', 'Marshall Attack',
  'Classical Defense', 'Steinitz Defense', 'Open Defense', 'Closed Defense',
];

function isDefense(line: OpeningLine) {
  return /\b(?:Defense|Countergambit|Counterattack)\b/i.test(line.name)
    || /Gambit (?:Accepted|Declined)\b/i.test(line.name);
}

function defensePopularity(line: OpeningLine) {
  const index = BLACK_DEFENSES.indexOf(openingFamily(line.name));
  if (index >= 0) return index;
  const response = BLACK_RESPONSES.findIndex(name => line.name.includes(name));
  return response < 0 ? BLACK_DEFENSES.length + BLACK_RESPONSES.length : BLACK_DEFENSES.length + response;
}

function compareBlackResponses(a: OpeningMatch, b: OpeningMatch) {
  const distance = (match: OpeningMatch) => match.line.uci.length - match.ply;
  const rank = (match: OpeningMatch) => {
    const familiar = defensePopularity(match.line) < BLACK_DEFENSES.length + BLACK_RESPONSES.length;
    if (familiar) return distance(match) === 1 ? 0 : 1;
    if (isDefense(match.line)) return distance(match) === 1 ? 2 : 3;
    return distance(match) === 1 ? 4 : 5;
  };
  return rank(a) - rank(b)
    || defensePopularity(a.line) - defensePopularity(b.line)
    || distance(a) - distance(b)
    || compareLines(a.line, b.line);
}

export function blackOpeningSuggestions(matches: OpeningMatch[], limit = 5) {
  const ordered = [...matches].sort(compareBlackResponses);
  const distinct = new Map<string, OpeningMatch>();
  for (const match of ordered) {
    const move = match.line.uci[match.ply];
    if (!distinct.has(move)) distinct.set(move, match);
  }
  const first = [...distinct.values()];
  return [...first, ...ordered.filter(match => !first.includes(match))].slice(0, limit);
}

export function prioritizeBlackOpenings(lines: OpeningLine[]) {
  return [...lines].sort((a, b) => Number(!isDefense(a)) - Number(!isDefense(b))
    || defensePopularity(a) - defensePopularity(b) || compareLines(a, b));
}

function compareLines(a: OpeningLine, b: OpeningLine) {
  return popularity(a.name) - popularity(b.name) || a.uci.length - b.uci.length || a.name.localeCompare(b.name);
}

export function positionKey(fen: string) {
  return fen.trim().split(/\s+/).slice(0, 4).join(' ');
}

export function indexCatalog(catalog: OpeningCatalog): OpeningIndex {
  const byPosition = new Map<string, OpeningMatch[]>();
  const byName = new Map<string, OpeningLine>();
  for (const line of [...catalog.openings].sort(compareLines)) {
    if (!byName.has(line.name)) byName.set(line.name, line);
    line.positions.forEach((position, ply) => {
      const key = catalog.positions[position];
      const matches = byPosition.get(key) ?? [];
      matches.push({ line, ply });
      byPosition.set(key, matches);
    });
  }
  return { catalog, byPosition, byName, choices: [...byName.values()] };
}

export function openingMatches(index: OpeningIndex, fen: string) {
  return index.byPosition.get(positionKey(fen)) ?? [];
}

export function recognizedOpening(matches: OpeningMatch[]) {
  return matches.find(match => match.ply === match.line.uci.length)?.line ?? null;
}

export function openingMoveFrom(line: OpeningLine, square: string, startPly = 0) {
  return line.uci.findIndex((uci, ply) => ply >= startPly && uci.startsWith(square));
}

// A named line can have multiple move orders. Prefer a matching order from the current position.
export function compatibleOpenings(matches: OpeningMatch[], legalMoves: string[], square?: string | null, preferBlack = false) {
  const legal = new Set(legalMoves);
  const byName = new Map<string, OpeningMatch>();
  const candidates = matches.filter(match => legal.has(match.line.uci[match.ply])
    && (!square || openingMoveFrom(match.line, square, match.ply) >= 0));
  const isDirect = (match: OpeningMatch) => square && match.line.uci[match.ply].startsWith(square) ? 0 : 1;
  const distance = (match: OpeningMatch) => match.line.uci.length - match.ply;
  candidates.sort((a, b) => isDirect(a) - isDirect(b)
    || (preferBlack ? compareBlackResponses(a, b) : 0)
    || (isDirect(a) === 0 && isDirect(b) === 0 ? distance(a) - distance(b) : 0)
    || popularity(a.line.name) - popularity(b.line.name)
    || distance(a) - distance(b) || a.line.name.localeCompare(b.line.name));
  for (const match of candidates) {
    if (!byName.has(match.line.name)) byName.set(match.line.name, match);
  }
  return [...byName.values()];
}

export function allOpeningsFromSquare(index: OpeningIndex, square: string, compatible: OpeningMatch[]) {
  const byName = new Map(compatible.map(match => [match.line.name, match]));
  const candidates = index.catalog.openings
    .filter(line => openingMoveFrom(line, square) >= 0)
    .sort((a, b) => openingMoveFrom(a, square) - openingMoveFrom(b, square) || a.uci.length - b.uci.length || compareLines(a, b));
  for (const line of candidates) {
    if (!byName.has(line.name)) byName.set(line.name, { line, ply: 0 });
  }
  return [...byName.values()];
}

export function openingPreview(catalog: OpeningCatalog, line: OpeningLine, ply: number) {
  const position = catalog.positions[line.positions[ply]];
  if (!position) return null;
  return {
    line, ply,
    fen: `${position} 0 ${Math.floor(ply / 2) + 1}`,
    previousMove: ply > 0 ? line.uci[ply - 1] : null,
  };
}

export function openingSuggestions(matches: OpeningMatch[], current: OpeningLine | null, limit = 5) {
  const currentFamily = current && openingFamily(current.name);
  const broadFamilies = ["King's Pawn Game", "Queen's Pawn Game", 'Indian Defense'];
  const sameFamily = currentFamily && !broadFamilies.includes(currentFamily)
    ? matches.filter(match => openingFamily(match.line.name) === currentFamily)
    : [];
  if (sameFamily.length) {
    const distinct = new Map<string, OpeningMatch>();
    for (const match of sameFamily) {
      const move = match.line.uci[match.ply];
      if (!distinct.has(move)) distinct.set(move, match);
    }
    const preferred = [...distinct.values()];
    const others = sameFamily.filter(match => !preferred.includes(match));
    return [...preferred, ...others, ...matches.filter(match => !sameFamily.includes(match))].slice(0, limit);
  }

  const selected: OpeningMatch[] = [];
  const families = new Set<string>();
  const nextMoves = new Set<string>();
  const primary = matches.filter(match => match.line.name === openingFamily(match.line.name));
  const variedLimit = matches.some(match => match.ply === 0) ? Math.min(3, limit) : limit;
  for (const match of [...primary, ...matches]) {
    const family = openingFamily(match.line.name);
    const nextMove = match.line.uci[match.ply];
    if (families.has(family) || nextMoves.has(nextMove)) continue;
    selected.push(match);
    families.add(family);
    nextMoves.add(nextMove);
    if (selected.length >= variedLimit) break;
  }
  if (selected.length >= limit) return selected;
  for (const match of matches) {
    const family = openingFamily(match.line.name);
    if (families.has(family)) continue;
    selected.push(match);
    families.add(family);
    if (selected.length >= limit) return selected;
  }
  return [...selected, ...matches.filter(match => !selected.includes(match))].slice(0, limit);
}

export function selectedOpening(line: OpeningLine, matches: OpeningMatch[]) {
  const matching = matches.find(match => match.line === line)
    ?? matches.find(match => match.line.name === line.name);
  return { line: matching?.line ?? line, ply: matching?.ply ?? null };
}

function normalize(text: string) {
  return text.toLowerCase().replace(/ё/g, 'е').normalize('NFD').replace(/\p{Diacritic}/gu, '');
}

export function searchOpenings(lines: OpeningLine[], query: string) {
  const words = normalize(query.trim()).split(/\s+/).filter(Boolean);
  if (!words.length) return lines;
  return lines.filter(line => {
    const title = normalize(`${line.eco} ${line.name} ${openingTitle(line.name)} ${formatOpeningMoves(line)} ${line.name.startsWith('Ruy Lopez') ? 'дебют Руй Лопеса' : ''}`);
    return words.every(word => title.includes(word));
  });
}

export function formatOpeningMoves(line: OpeningLine) {
  return line.san.map((san, ply) => ply % 2 === 0 ? `${ply / 2 + 1}. ${san}` : san).join(' ');
}

let openingRequest: Promise<OpeningIndex> | undefined;

export function loadOpeningCatalog() {
  openingRequest ??= fetch('/openings.json').then(response => {
    if (!response.ok) throw new Error('Не удалось загрузить библиотеку дебютов.');
    return response.json() as Promise<OpeningCatalog>;
  }).then(indexCatalog).catch(error => {
    openingRequest = undefined;
    throw error;
  });
  return openingRequest;
}
