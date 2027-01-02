// Colour choices describe the drawing, not samples from a photograph.
// On an unobserved elevation preserve its surveyed number of floors.
const walls = ['b7b6ac','d9c5a3','c4ab91','d6d2c8','beb5a1','e7d9c1','c5b7a9'];
const roofs = ['4b5768','696d73','404b5a','516883','56575e','727980'];
const shops = ['332e29','29363b','244641','545049','54413c','293443'];
export function finish(b,edit) {
  const seed = Number(b.id.slice(1));
  const [stone,roof] = b.materials;
  const selected = edit.finish ?? [];
  const palette = [
    b.source?.materials === 'estimated' ? walls[seed % walls.length] : stone,
    b.source?.roof === 'estimated' ? roofs[seed % roofs.length] : roof,
    shops[Math.floor(seed/4) % shops.length], 'dfd3bb',
  ].map((v,i)=>selected[i] ?? v);
  if (!palette.every(s=>/^[a-f\d]{6}$/i.test(s))) throw Error('Bad drawing colours for '+b.id);
  return palette;
}

export function rhythm(id, span, face, additions, near, b) {
  if (face || additions || !near.facesRoad || near.metres > 44 || span < 7.5 ||
      /Vendôme|Rivoli|Castiglione|Place Charles de Gaulle/.test(near.street)) return additions;
  const seed = Number(id.slice(1)) % 7;
  const n = Math.max(2,Math.round(span / [3.06,3.36,2.91,3.15,3.27,3.05,3.52][seed]));
  const main = seed%3===0 ? 0 : seed%3===1 ? n-1 : Math.floor(n/2);
  const bays = Array.from({length:n},(_,i)=>i===main ? 1.18 : i%2 ? .95 : 1);
  const guess = { bays };
  const width = [1.35,1.56,1.21,1.44,1.33,1.54,1.45][seed];
  guess.openings = bays.map((v,i) => Math.round(100*Math.min(span/n*.64, i===main ? width*1.12 : width*v))/100);
  if(!/Opéra|Paix|Échelle|Champs/.test(near.street)) guess.door=main;
  if(b.height>13) guess.dormers = Array.from({length:n},(_,i)=> {
    if (seed===1 || seed===4) return i%2===0?'b':'-';
    if (seed===0 || seed===3) return i===main?'p':'f';
    return seed===2?'b':'p';
  }).join('');
  return guess;
}
