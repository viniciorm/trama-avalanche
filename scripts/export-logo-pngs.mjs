import { chromium } from "playwright-core";
import fs from "node:fs";
import path from "node:path";

const candidates = [
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
  "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
];
const executablePath = candidates.find((p) => fs.existsSync(p));
if (!executablePath) throw new Error("No se encontró Chrome o Edge local.");

const outDir = path.join(process.cwd(), "public", "brand", "png");
fs.mkdirSync(outDir, { recursive: true });

const primarySvg = fs.readFileSync("public/brand/trama-logo-primary.svg", "utf8");
const whiteSvg = fs.readFileSync("public/brand/trama-logo-white.svg", "utf8");
const monoSvg = fs.readFileSync("public/brand/trama-logo-mono.svg", "utf8");
const faviconSvg = fs.readFileSync("public/brand/trama-favicon.svg", "utf8");

const squareIconSvg = `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 64 64" fill="none">
  <rect width="64" height="64" fill="#0B1020"/>
  <path d="M10 15C10 12.7909 11.7909 11 14 11H36C41.5228 11 46 15.4772 46 21V23H36V21C36 20.4477 35.5523 20 35 20H14C11.7909 20 10 18.2091 10 16V15Z" fill="#6D4AFF"/>
  <path d="M23 24H32V51C32 53.2091 30.2091 55 28 55H27C24.7909 55 23 53.2091 23 51V24Z" fill="#6D4AFF"/>
  <path d="M54 15C54 12.7909 52.2091 11 50 11H40V20H50C52.2091 20 54 18.2091 54 16V15Z" fill="#42E8B4"/>
  <path d="M18 26.5C18 24.567 19.567 23 21.5 23H40.5C42.9853 23 45 25.0147 45 27.5C45 29.9853 42.9853 32 40.5 32H35V51C35 53.2091 36.7909 55 39 55H40C41.6569 55 43 53.6569 43 52V34.5C46.5 33.2 49 29.9 49 26V23H21.5C19.567 23 18 24.567 18 26.5Z" fill="#42E8B4"/>
  <rect x="23" y="20" width="9" height="2.5" fill="#0B1020"/>
  <rect x="32" y="23" width="2.5" height="9" fill="#0B1020"/>
</svg>`;

const jobs = [
  {
    file: "trama-icon-1024.png",
    width: 1024,
    height: 1024,
    omitBackground: false,
    bg: "#0B1020",
    svg: squareIconSvg,
    svgStyle: "width:100%;height:100%;",
  },
  {
    file: "trama-favicon-512.png",
    width: 512,
    height: 512,
    omitBackground: true,
    bg: "transparent",
    svg: faviconSvg,
    svgStyle: "width:100%;height:100%;",
  },
  {
    file: "trama-logo-primary-transparent.png",
    width: 1464,
    height: 384,
    omitBackground: true,
    bg: "transparent",
    svg: primarySvg,
    svgStyle: "width:100%;height:100%;",
  },
  {
    file: "trama-logo-primary-dark-bg.png",
    width: 1600,
    height: 600,
    omitBackground: false,
    bg: "#0B1020",
    svg: primarySvg,
    svgStyle: "width:1100px;height:288px;",
  },
  {
    file: "trama-logo-white-transparent.png",
    width: 1464,
    height: 384,
    omitBackground: true,
    bg: "transparent",
    svg: whiteSvg,
    svgStyle: "width:100%;height:100%;",
  },
  {
    file: "trama-logo-mono-transparent.png",
    width: 1464,
    height: 384,
    omitBackground: true,
    bg: "transparent",
    svg: monoSvg,
    svgStyle: "width:100%;height:100%;",
  },
];

const browser = await chromium.launch({ executablePath, headless: true });
try {
  for (const j of jobs) {
    const context = await browser.newContext({
      viewport: { width: j.width, height: j.height },
      deviceScaleFactor: 1,
    });
    const page = await context.newPage();
    await page.setContent(
      `<!doctype html><html><body style="margin:0;padding:0;width:${j.width}px;height:${j.height}px;display:flex;align-items:center;justify-content:center;background:${j.bg};overflow:hidden;">${j.svg.replace(
        "<svg ",
        `<svg style="${j.svgStyle}" `
      )}</body></html>`
    );
    const dest = path.join(outDir, j.file);
    await page.screenshot({ path: dest, omitBackground: j.omitBackground });
    await context.close();
    console.log(`${j.file}: ${fs.statSync(dest).size} bytes`);
  }
} finally {
  await browser.close();
}
