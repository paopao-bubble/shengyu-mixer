// Small landscape illustrations, drawn at the aspect ratio of the preset keys.
export const scenes = [
  ['','关闭','#28292d'],['forest','林语','#163630'],['night','夏夜','#252b51'],
  ['stream','溪流','#163344'],['rain','听雨','#293445'],['sea','海浪','#143b45'],['fire','篝火','#422824']
]
export function art(key) {
  let seed = 77
  const rand = () => (seed = seed*16807 % 2147483647)/2147483647
  const many = (n, fn) => Array.from({length:n},(_,i)=>fn(i)).join('')
  const pine = (x,y,s,c) => `<path transform="translate(${x} ${y})scale(${s})" fill="${c}" d="M0 0L-6 13L-3 12L-10 23L-6 22L-13 33H13L6 22L10 23L3 12L6 13Z"/>`
  const woods = many(3,i=>many(24,j=>pine(j*8, 9+12*i+rand()*17+Math.sin(j*.42)*8,.9+i*.2,['#588979','#2e6154','#153f37'][i])))
  const stars = many(36,()=>`<circle cx="${rand()*180}" cy="${rand()*50}" r="${rand()*.9}" fill="#fff" opacity=".8"/>`)
  const hills = '<path fill="#434e85" d="M0 15 Q20 22 42 32T97 36T180 25V84H0Z"/><path fill="#2a3460" d="M0 26Q35 24 74 39T180 20V84H0Z"/>'
  const images = {
    forest: woods + stars,
    night: stars+'<path fill="#fff3c7" d="M95 9a12 12 0 1 0 10 18A14 14 0 0 1 95 9"/>'+hills +
      many(22,j=>pine(j*9,25+rand()*12+Math.sin(j*.16)*18,.84,'#1a2140')),
    rain: hills+`<g stroke="#c4e4f9" stroke-linecap="round">${many(118,()=>`<path opacity="${rand()*.65}" d="M${rand()*205} ${rand()*72-16}l-5 ${10+rand()*4}"/>`)}</g>`,
    stream: '<path d="M0 7L67 31L106 14L180 33V84H0Z" fill="#456980"/><path d="M0 8L90 35L180 11V84H0Z" fill="#254453"/>' +
      many(22,j=>pine(j*9,3+Math.sin(j*.15)*20+rand()*10,.67,'#152f39'))+
      '<path fill="#84c2cf" d="M76 28Q127 32 89 39T143 62L64 71Q19 51 75 42T76 28"/><path fill="#579bb0" d="M70 29Q107 33 78 40T95 64L14 59Q30 46 67 42T70 29"/>',
    sea: many(5,i=>`<path fill="${['#81c9c8','#489da7','#317788','#215668','#123d4c'][i]}" d="M-5 ${24+i*9} q21 ${-21+i*6} 48 -3t53 -1t44 1t50 -2 V84H-5Z"/>`)+
      '<g stroke="#ddebe0" stroke-width="1.3" fill="none"><path d="M55 14q4 -1 6 3q2-4 7-4M75 9q3-1 5 2q2-3 5-3"/></g>',
    fire: many(22,j=>pine(j*9,18+rand()*25,.82,'#281d1d'))+stars+
      '<path stroke="#a36845" stroke-width="5" stroke-linecap="round" d="M74 40l30 9m0-9l-30 9"/><path fill="#fb803c" d="M91 44C69 41 82 28 79 24Q84 25 85 30Q94 16 89 9C112 24 91 31 102 22Q111 42 91 44"/><path fill="#ffd06a" d="M90 44Q77 41 92 25Q91 31 96 34Q99 44 90 44"/>'
  }
  return `<svg viewBox="0 0 180 84" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
  <defs><linearGradient id="${key}" x2="0" y2="1"><stop stop-color="#060b15" stop-opacity="0"/><stop offset="1" stop-color="#070b12" stop-opacity=".78"/></linearGradient></defs>
  ${images[key]}<rect width="180" height="84" fill="url(#${key})"/></svg>`
}
