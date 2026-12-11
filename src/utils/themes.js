export const THEMES = {
  principal: {
    name: 'Miku',
    dark:  { bg:'#1C2329', surface:'#252E36', surface2:'#171D22', bar:'#13181D', line:'#3D4F59', lineStrong:'#5A7685', text:'#F0FAFB', muted:'#A8C7CC', primary:'#85CED1', onPrimary:'#111B1E', red:'#E87478', pink:'#F06AA3', pinkText:'#FF9EC7', sand:'#7DE0D8', ok:'#7AD69E' },
    light: { bg:'#EFFBFA', surface:'#FFFFFF', surface2:'#DCF4F2', bar:'#CBECE9', line:'#AEDAD6', lineStrong:'#5C9E9A', text:'#152629', muted:'#476B70', primary:'#0E948C', onPrimary:'#FFFFFF', red:'#C73E45', pink:'#C8326D', pinkText:'#A62156', sand:'#1E7A74', ok:'#2B7A4B' },
  },
  rosa: {
    name: 'My Melody',
    dark:  { bg:'#2F1B24', surface:'#3D2430', surface2:'#26141D', bar:'#23121A', line:'#734B5E', lineStrong:'#A6748B', text:'#FFF7FA', muted:'#E8C4D4', primary:'#F4A7C1', onPrimary:'#2B141E', red:'#E67A82', pink:'#F7C6D9', pinkText:'#FFD6E6', sand:'#F5DC93', ok:'#A6D6A8' },
    light: { bg:'#FFF2F6', surface:'#FFFFFF', surface2:'#FCE3EC', bar:'#F8D1DF', line:'#EBC0D0', lineStrong:'#C7879F', text:'#3D2430', muted:'#7A4F62', primary:'#E2749B', onPrimary:'#FFFFFF', red:'#C94552', pink:'#F4A7C1', pinkText:'#A83C64', sand:'#946A14', ok:'#3B7A4B' },
  },
  sai: {
    name: 'SAI',
    dark:  { bg:'#1E2B38', surface:'#273747', surface2:'#18232E', bar:'#232438', line:'#6E5D7A', lineStrong:'#F4A9CE', text:'#F5FAFF', muted:'#C7D8EB', primary:'#8AD6F7', onPrimary:'#13212E', red:'#EC7E84', pink:'#F7A8D0', pinkText:'#FFC4E2', sand:'#F8E58C', ok:'#8CE0AC' },
    light: { bg:'#EDF8FD', surface:'#FFFFFF', surface2:'#FCEFF6', bar:'#D8EFFB', line:'#E6BFD3', lineStrong:'#639BB8', text:'#162433', muted:'#4B6782', primary:'#178AC7', onPrimary:'#FFFFFF', red:'#C94750', pink:'#E06C9F', pinkText:'#A83268', sand:'#B88B14', ok:'#2E8555' },
  },
  beige: {
    name: 'Beige',
    dark:  { bg:'#463E31', surface:'#544B3C', surface2:'#383126', bar:'#312B21', line:'#7D715E', lineStrong:'#A49680', text:'#F7F1E5', muted:'#CFC4B0', primary:'#D8BE94', onPrimary:'#241E15', red:'#D6857E', pink:'#C995B5', pinkText:'#E3B8D3', sand:'#E3C77D', ok:'#B5CC82' },
    light: { bg:'#F5EFE4', surface:'#FFFDF8', surface2:'#EAE0CE', bar:'#E2D5BE', line:'#CFC2AE', lineStrong:'#8F806B', text:'#2B241A', muted:'#665B49', primary:'#8C673A', onPrimary:'#FFFFFF', red:'#B8443F', pink:'#8E4A73', pinkText:'#7A3B61', sand:'#947019', ok:'#4A6B29' },
  },
  olivo: {
    name: 'Bandito',
    dark:  { bg:'#252A1D', surface:'#303626', surface2:'#1D2117', bar:'#181B12', line:'#535C42', lineStrong:'#798762', text:'#F3F2E6', muted:'#C2C4AE', primary:'#EBD017', onPrimary:'#191C12', red:'#DE736C', pink:'#93A864', pinkText:'#B9CE8A', sand:'#EBD017', ok:'#8FD17A' },
    light: { bg:'#F2F1E4', surface:'#FFFFFF', surface2:'#E4E3CE', bar:'#D7D5BC', line:'#BFC0A3', lineStrong:'#6C7252', text:'#21251A', muted:'#545941', primary:'#5E6B2E', onPrimary:'#FFFFFF', red:'#B8403A', pink:'#7C8F4B', pinkText:'#4F5E2B', sand:'#998200', ok:'#387532' },
  },
  amarillo: {
    name: 'Clancy / Blurryface',
    dark:  { bg:'#19181B', surface:'#242227', surface2:'#131215', bar:'#100F12', line:'#4D4447', lineStrong:'#78696E', text:'#F5F1F0', muted:'#C4B7B5', primary:'#E04438', onPrimary:'#FFFFFF', red:'#EE6E64', pink:'#F2B138', pinkText:'#FFD074', sand:'#F2B138', ok:'#7CD18E' },
    light: { bg:'#F7F3F2', surface:'#FFFFFF', surface2:'#EDE4E3', bar:'#E2D3D1', line:'#D1BEBC', lineStrong:'#876E6C', text:'#1D191A', muted:'#635252', primary:'#B82924', onPrimary:'#FFFFFF', red:'#C42B25', pink:'#C4730A', pinkText:'#9C5700', sand:'#B86E08', ok:'#2E7A48' },
  },
};

function shadeHex(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const clamp = v => Math.max(0, Math.min(255, v));
  const r = clamp((n >> 16) + amt), g = clamp(((n >> 8) & 255) + amt), b = clamp((n & 255) + amt);
  return '#' + ((1 << 24) + (r << 16) + (g << 8) + b).toString(16).slice(1);
}

function isLightHex(hex) {
  const n = parseInt(hex.slice(1), 16);
  return (0.299 * (n >> 16) + 0.587 * ((n >> 8) & 255) + 0.114 * (n & 255)) / 255 > 0.55;
}

export function buildCustomPalette(c, mode) {
  const lt = mode === 'light';
  const bgLt = isLightHex(c.bg);
  return {
    bg: c.bg,
    surface: c.surface,
    surface2: shadeHex(c.surface, bgLt ? -18 : -14),
    bar: shadeHex(c.bg, bgLt ? -16 : -18),
    line: bgLt ? '#B8B8B8' : '#677B7C',
    lineStrong: bgLt ? '#707070' : '#8FA1A2',
    text: bgLt ? '#1F1E18' : '#F5F1E3',
    muted: bgLt ? '#575548' : '#C9C2A3',
    primary: c.primary,
    onPrimary: isLightHex(c.primary) ? '#1B1A14' : '#FFFFFF',
    red: c.red,
    pink: '#D186B8',
    pinkText: lt ? '#8E3D72' : '#EBB8D9',
    sand: c.sand,
    ok: c.ok,
  };
}

export function getPalette(themeState) {
  const mode = themeState.mode || 'dark';
  return themeState.id === 'custom'
    ? buildCustomPalette(themeState.custom, mode)
    : (THEMES[themeState.id] || THEMES.principal)[mode];
}

export function applyThemeToDom(el, themeState) {
  if (!el) return;
  const p = getPalette(themeState);
  const map = {
    '--bg': p.bg, '--surface': p.surface, '--surface-2': p.surface2, '--bar': p.bar,
    '--line': p.line, '--line-strong': p.lineStrong, '--text': p.text, '--muted': p.muted,
    '--primary': p.primary, '--on-primary': p.onPrimary, '--red': p.red,
    '--pink': p.pink, '--pink-text': p.pinkText, '--sand': p.sand, '--ok': p.ok,
  };
  Object.entries(map).forEach(([k, v]) => el.style.setProperty(k, v));
  el.style.colorScheme = themeState.mode || 'dark';
  document.documentElement.style.background = p.bg;
  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) meta.content = p.bar;
  const svgIcon = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 128 128"><rect width="128" height="128" rx="28" fill="${p.bar}"/><rect x="14" y="14" width="100" height="100" rx="22" fill="${p.primary}"/><text x="64" y="84" text-anchor="middle" font-family="system-ui,sans-serif" font-size="64" font-weight="800" fill="${p.onPrimary}">$</text></svg>`;
  const iconHref = `data:image/svg+xml,${encodeURIComponent(svgIcon)}`;
  let link = document.querySelector('link[rel="icon"]');
  if (!link) {
    link = document.createElement('link');
    link.rel = 'icon';
    document.head.appendChild(link);
  }
  link.type = 'image/svg+xml';
  link.href = iconHref;
  return p;
}
