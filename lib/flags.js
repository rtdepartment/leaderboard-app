// Country flags as self-hosted SVG images (public/flags, from flag-icons, MIT).
// Emoji flags do not render on Windows (they show as two letters), so the
// site uses images everywhere.

// Codes with a file in public/flags (every country the admin page offers).
const FLAG_CODES = new Set((
  'ad ae af ag ai al am ao ar as at au aw az ba bb bd be bf bg bh bi bj bl bm ' +
  'bn bo br bs bt bw by bz ca cd cf cg ch ci ck cl cm cn co cr cu cv cw cy cz ' +
  'de dj dk dm do dz ec ee eg eh er es et fi fj fm fo fr ga gb gd ge gf gg gh ' +
  'gi gl gm gn gp gq gr gt gu gw gy hk hn hr ht hu id ie il im in iq ir is it ' +
  'je jm jo jp ke kg kh ki km kn kp kr kw ky kz la lb lc li lk lr ls lt lu lv ' +
  'ly ma mc md me mf mg mh mk ml mm mn mo mp mq mr ms mt mu mv mw mx my mz na ' +
  'nc ne ng ni nl no np nr nu nz om pa pe pf pg ph pk pl pm pr ps pt pw py qa ' +
  're ro rs ru rw sa sb sc sd se sg sh si sk sl sm sn so sr ss st sv sx sy sz ' +
  'tc td tg th tj tk tl tm tn to tr tt tv tw tz ua ug us uy uz va vc ve vg vi ' +
  'vn vu wf ws xk ye yt za zm zw'
).split(' '))

export function flagSrc(code) {
  if (typeof code !== 'string') return null
  const c = code.toLowerCase()
  return FLAG_CODES.has(c) ? `/flags/${c}.svg` : null
}

const names = new Intl.DisplayNames(['en'], { type: 'region' })

export function countryName(code) {
  if (!code) return ''
  try {
    return names.of(code.toUpperCase()) || code.toUpperCase()
  } catch {
    return code.toUpperCase()
  }
}
