export const cap = s => (s || '').replace(/(^|[\s-])\p{L}/gu, c => c.toUpperCase())
