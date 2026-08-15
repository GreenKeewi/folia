// Folia visual QA: capture all authenticated surfaces + run geometry/contrast checks.
// Usage: node scripts/visual-qa.mjs [baseURL]
import { chromium } from "playwright";
import fs from "node:fs";

const BASE = process.argv[2] || "http://localhost:3000";
const OUT = "/tmp/folia-shots/current";
fs.mkdirSync(OUT, { recursive: true });

// Supabase auth cookie the server client reads: plain JSON (this @supabase/ssr
// version defaults to raw values, not base64url — verified in debug-getuser.mjs).
const SESSION = {
  access_token: "mock-access",
  refresh_token: "mock-refresh",
  token_type: "bearer",
  expires_in: 3600,
  expires_at: Math.floor(Date.now() / 1000) + 3600,
  user: { id: "user-1", email: "theo@example.com", aud: "authenticated", role: "authenticated", app_metadata: {}, user_metadata: {}, created_at: "2026-08-01T00:00:00Z" },
};
const SB_COOKIE = "sb-localhost-auth-token=" + JSON.stringify(SESSION);

const AUDITS = [
  ["/", "landing", 1440, 900],
  ["/", "landing-mobile", 390, 844],
  ["/record", "record-idle", 1440, 900],
  ["/record", "record-idle-mobile", 390, 844],
  ["/notes", "notes-gallery", 1440, 900],
  ["/notes", "notes-gallery-mobile", 390, 844],
  ["/notes/aaaaaaaa-1111-4000-8000-000000000001", "note-editor", 1440, 900],
  ["/sign-up", "signin", 1440, 900],
];

const CHECKS = `(() => {
  const problems = [];
  const docW = document.documentElement.clientWidth;
  document.querySelectorAll('body *').forEach((el) => {
    const r = el.getBoundingClientRect();
    if (r.width > 0 && (r.right > docW + 8 || r.left < -8)) {
      const tag = el.tagName.toLowerCase();
      const cls = (el.className && typeof el.className === 'string') ? el.className.split(' ').slice(0,3).join('.') : '';
      problems.push('overflow: <' + tag + ' ' + cls + '> right=' + Math.round(r.right) + ' vw=' + docW);
    }
  });
  const contrast = (fg, bg) => {
    const lum = (c) => {
      const parts = [0,1,2].map(i => parseInt(c.slice(1+i*2, 3+i*2), 16)/255);
      return parts.map(v => v <= 0.03928 ? v/12.92 : Math.pow((v+0.055)/1.055, 2.4)).reduce((a,v,i) => a + v*[0.2126,0.7152,0.0722][i], 0);
    };
    const l1 = lum(fg), l2 = lum(bg);
    return (Math.max(l1,l2)+0.05)/(Math.min(l1,l2)+0.05);
  };
  const parse = (s) => {
    const m = s.match(/rgba?\\(([^)]+)\\)/);
    if (!m) return null;
    const parts = m[1].split(',').map(x => parseFloat(x));
    if (parts.length === 4 && parts[3] < 0.6) return null;
    const hex = (n) => Math.round(n).toString(16).padStart(2,'0');
    return '#' + hex(parts[0]) + hex(parts[1]) + hex(parts[2]);
  };
  document.querySelectorAll('p, span, a, button, label, li, h1, h2, h3, h4, figcaption').forEach((el) => {
    if (!el.textContent.trim() || el.children.length > 0) return;
    const style = getComputedStyle(el);
    if (style.visibility === 'hidden' || style.display === 'none') return;
    const fg = parse(style.color);
    let node = el, bg = null;
    while (node) {
      bg = parse(getComputedStyle(node).backgroundColor);
      if (bg) break;
      node = node.parentElement;
    }
    if (!fg || !bg) return;
    const ratio = contrast(fg, bg);
    const size = parseFloat(style.fontSize);
    const isLarge = size >= 24 || (size >= 18.66 && parseInt(style.fontWeight) >= 700);
    const min = isLarge ? 3 : 4.5;
    if (ratio < min) problems.push('contrast ' + ratio.toFixed(2) + ': "' + el.textContent.trim().slice(0,40) + '" ' + fg + ' on ' + bg + ' ' + size + 'px');
  });
  return [...new Set(problems)].slice(0, 30);
})()`;

const browser = await chromium.launch();
for (const [path, name, w, h] of AUDITS) {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2 });
  await ctx.addCookies([{ name: "sb-localhost-auth-token", value: SB_COOKIE.slice("sb-localhost-auth-token=".length), domain: "localhost", path: "/" }]);
  const page = await ctx.newPage();
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));
  await page.goto(BASE + path, { waitUntil: "networkidle" }).catch(() => {});
  await page.waitForTimeout(1200);
  const problems = await page.evaluate(CHECKS).catch(() => ["evaluate failed"]);
  const url = page.url();
  console.log("=== " + name + " (" + w + "x" + h + ") url=" + url.replace(BASE, "") + " ===");
  if (problems.length) problems.forEach((p) => console.log("  WARN " + p));
  else console.log("  geometry+contrast: clean");
  if (errors.length) errors.slice(0, 3).forEach((e) => console.log("  CONSOLE " + e.slice(0, 140)));
  await page.screenshot({ path: OUT + "/" + name + ".png", fullPage: true });
  await ctx.close();
}
await browser.close();
console.log("DONE -> " + OUT);
