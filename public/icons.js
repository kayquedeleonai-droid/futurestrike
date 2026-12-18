const drawings={
  left:'M15 5l-7 7 7 7',right:'M9 5l7 7-7 7',
  plus:'M12 3v18M3 12h18',close:'M5 5l14 14M19 5L5 19',
  play:'M5 2.8 21 12 5 21.2z',
  target:'M21 12a9 9 0 1 0-18 0 9 9 0 0 0 18 0M12 1v5m0 12v5M1 12h5m12 0h5m-11-1v2',
  sound:'M3 9h4l5-4v14l-5-4H3zM16 8a6 6 0 0 1 0 8m3-11a10 10 0 0 1 0 14',
  quiet:'M3 9h4l5-4v14l-5-4H3zM16 9l6 6m0-6-6 6',
  user:'M16 8a4 4 0 1 1-8 0 4 4 0 1 1 8 0M4 21v-2a5 5 0 0 1 5-5h6a5 5 0 0 1 5 5v2z',
  people:'M13.5 7.5a4 4 0 1 1-8 0 4 4 0 1 1 8 0M2 21v-2a5 5 0 0 1 5-5h5a5 5 0 0 1 5 5v2m0-17a4 4 0 0 1 0 7.5M19 14a5 5 0 0 1 3 5v2',
  edit:'M4 16L17 3l4 4-13 13-5 1zM14 6l4 4',
  full:'M4 9V4h5m6 0h5v5m0 6v5h-5m-6 0H4v-5',
  settings:'M10 2h4l.7 2.5 2 .9 2.5-1.1 2 3.5-1.8 2.1v4.2l1.8 2.1-2 3.5-2.5-1.1-2 .9L14 22h-4l-.7-2.5-2-.9-2.5 1.1-2-3.5 1.8-2.1V9.9L2.8 7.8l2-3.5 2.5 1.1 2-.9zM15.3 12a3.3 3.3 0 1 1-6.6 0 3.3 3.3 0 1 1 6.6 0',
  link:'M10 13a5 5 0 0 0 7 0l4-4a5 5 0 0 0-7-7l-2 2m2 7a5 5 0 0 0-7 0l-4 4a5 5 0 0 0 7 7l2-2'
}
export function icon(key){
  return '<svg aria-hidden="true" viewBox="0 0 24 24" fill="'+(key==='play'?'currentColor':'none')+'" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round"><path d="'+drawings[key]+'"/></svg>'
}
