// Sdílený katalog postav, skinů a doplňků
(function (root) {
  const RARITY = {
    common:    { name: 'Běžný',      color: '#9aa5b1', weight: 60, refund: 40 },
    rare:      { name: 'Vzácný',     color: '#3d8bff', weight: 27, refund: 90 },
    epic:      { name: 'Epický',     color: '#b05cff', weight: 10, refund: 200 },
    legendary: { name: 'Legendární', color: '#ffb800', weight: 3,  refund: 500 },
  };

  const CHARACTERS = [
    { id: 'kocka', name: 'Kočka', level: 1 },
    { id: 'robot', name: 'Robot', level: 1 },
    { id: 'sliz',  name: 'Sliz',  level: 2 },
    { id: 'ninja', name: 'Ninja', level: 4 },
    { id: 'liska', name: 'Liška', level: 6 },
    { id: 'duch',  name: 'Duch',  level: 9 },
    { id: 'drak',  name: 'Drak',  level: 12 },
  ];

  const SKINS = [
    { id: 'zakladni',  name: 'Základní',  rarity: 'common', base: '#7cc4ff' },
    { id: 'trava',     name: 'Tráva',     rarity: 'common', base: '#6fd16f' },
    { id: 'cihla',     name: 'Cihla',     rarity: 'common', base: '#e08452' },
    { id: 'levandule', name: 'Levandule', rarity: 'common', base: '#b79cff' },
    { id: 'pisek',     name: 'Písek',     rarity: 'common', base: '#ead18f' },
    { id: 'pulnoc',    name: 'Půlnoc',    rarity: 'rare',   base: '#2c3e70', fx: 'gradient', alt: '#6f94ff' },
    { id: 'malina',    name: 'Malina',    rarity: 'rare',   base: '#e2456f', fx: 'gradient', alt: '#ff9fb8' },
    { id: 'mata',      name: 'Máta',      rarity: 'rare',   base: '#3fd6b4', fx: 'gradient', alt: '#c8fff1' },
    { id: 'tygr',      name: 'Tygr',      rarity: 'epic',   base: '#ff9a2e', fx: 'stripes', alt: '#2a1a0a' },
    { id: 'puntiky',   name: 'Puntíky',   rarity: 'epic',   base: '#ff6fb5', fx: 'dots', alt: '#ffffff' },
    { id: 'led',       name: 'Led',       rarity: 'epic',   base: '#bfe9ff', fx: 'ice', alt: '#ffffff' },
    { id: 'zlato',     name: 'Zlato',     rarity: 'legendary', base: '#f5c542', fx: 'gold', alt: '#fff4c2' },
    { id: 'duha',      name: 'Duha',      rarity: 'legendary', base: '#ff5555', fx: 'rainbow' },
    { id: 'galaxie',   name: 'Galaxie',   rarity: 'legendary', base: '#2a1250', fx: 'galaxy', alt: '#7b3cff' },
  ];

  const ACCESSORIES = [
    { id: 'none',       name: 'Nic',               rarity: 'common' },
    { id: 'ksiltovka',  name: 'Kšiltovka',         rarity: 'common' },
    { id: 'motylek',    name: 'Motýlek',           rarity: 'common' },
    { id: 'bryle',      name: 'Brýle',             rarity: 'common' },
    { id: 'celenka',    name: 'Čelenka',           rarity: 'common' },
    { id: 'cylindr',    name: 'Cylindr',           rarity: 'rare' },
    { id: 'slunecni',   name: 'Sluneční brýle',    rarity: 'rare' },
    { id: 'sluchatka',  name: 'Sluchátka',         rarity: 'rare' },
    { id: 'party',      name: 'Party čepička',     rarity: 'rare' },
    { id: 'rohy',       name: 'Rohy',              rarity: 'epic' },
    { id: 'kouzelnik',  name: 'Kouzelnický klobouk', rarity: 'epic' },
    { id: 'svatozar',   name: 'Svatozář',          rarity: 'legendary' },
    { id: 'koruna',     name: 'Koruna',            rarity: 'legendary' },
  ];

  // zbraně pro Přestřelku: dmg = poškození, splash = plošné, pierce = průstřel, crit = šance na dvojnásobek
  const GUNS = [
    { id: 'pistole',      name: 'Pistole',        rarity: 'common',    dmg: 1, color: '#ffd166', len: 16, body: '#555' },
    { id: 'revolver',     name: 'Revolver',       rarity: 'common',    dmg: 1, crit: 0.3, color: '#e0a96d', len: 20, body: '#8d6e63' },
    { id: 'samopal',      name: 'Samopal',        rarity: 'common',    dmg: 1, crit: 0.45, color: '#ffe066', len: 24, body: '#37474f' },
    { id: 'brokovnice',   name: 'Brokovnice',     rarity: 'rare',      dmg: 1, splash: 90, color: '#ff9f43', len: 28, body: '#6d4c41' },
    { id: 'kuse',         name: 'Kuše',           rarity: 'rare',      dmg: 2, color: '#a1887f', len: 22, body: '#795548' },
    { id: 'odstrelovacka',name: 'Odstřelovačka',  rarity: 'epic',      dmg: 3, pierce: true, color: '#ffffff', len: 38, body: '#263238' },
    { id: 'laser',        name: 'Laserovka',      rarity: 'epic',      dmg: 2, pierce: true, color: '#5ff5ff', len: 26, body: '#3949ab' },
    { id: 'raketomet',    name: 'Raketomet',      rarity: 'legendary', dmg: 3, splash: 140, color: '#ff5d3a', len: 34, body: '#33691e' },
    { id: 'zlata',        name: 'Zlatá pistole',  rarity: 'legendary', dmg: 4, crit: 0.3, color: '#ffd700', len: 18, body: '#d4a017' },
  ];

  const CASES = [
    { id: 'skin', name: 'Bedna skinů',    price: 300, pool: 'skins', color: '#3d8bff' },
    { id: 'acc',  name: 'Bedna doplňků', price: 250, pool: 'accs',  color: '#b05cff' },
    { id: 'gun',  name: 'Bedna zbraní',   price: 350, pool: 'guns',  color: '#ff5d3a' },
  ];

  const GAMES = [
    { id: 'meteor', name: 'Meteority', icon: '☄️' }, { id: 'castle', name: 'Obrana hradu', icon: '🏰' },
    { id: 'invaders', name: 'Invaze', icon: '👾' }, { id: 'gun', name: 'Přestřelka', icon: '🔫' },
    { id: 'balloon', name: 'Balónky', icon: '🎈' }, { id: 'fruit', name: 'Ovoce', icon: '🍉' },
  ];

  const C = { RARITY, CHARACTERS, SKINS, ACCESSORIES, GUNS, CASES, GAMES };
  C.gun = id => GUNS.find(g => g.id === id) || GUNS[0];
  C.poolItems = pool => pool === 'skins' ? SKINS : pool === 'accs' ? ACCESSORIES : GUNS;
  C.skin = id => SKINS.find(s => s.id === id) || SKINS[0];
  C.acc = id => ACCESSORIES.find(a => a.id === id) || ACCESSORIES[0];
  C.char = id => CHARACTERS.find(c => c.id === id) || CHARACTERS[0];
  C.pick = arr => arr[Math.floor(Math.random() * arr.length)];
  // náhodný výběr podle vzácnosti
  C.roll = pool => {
    const items = C.poolItems(pool).filter(i => i.id !== 'none' && i.id !== 'zakladni' && i.id !== 'pistole');
    const total = items.reduce((s, i) => s + RARITY[i.rarity].weight, 0);
    let r = Math.random() * total;
    for (const i of items) { r -= RARITY[i.rarity].weight; if (r <= 0) return i; }
    return items[items.length - 1];
  };

  if (typeof module !== 'undefined' && module.exports) module.exports = C;
  else root.CATALOG = C;
})(this);
