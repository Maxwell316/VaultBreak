import dotenv from "dotenv";
dotenv.config({ path: new URL("../../.env", import.meta.url).pathname });
import puppeteer from "puppeteer-core";
import { createPublicClient, createWalletClient, http } from "viem";
import { privateKeyToAccount } from "viem/accounts";
import { sepolia } from "viem/chains";

const BASE = "http://localhost:3100";
const norm = (k) => (k.startsWith("0x") ? k : "0x" + k);
const RPC = process.env.SEPOLIA_RPC_URL;
const pub = createPublicClient({ chain: sepolia, transport: http(RPC) });
const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);

function makeWallet(pk) {
  const account = privateKeyToAccount(norm(pk));
  const wallet = createWalletClient({ account, chain: sepolia, transport: http(RPC) });
  const handle = async (method, params = []) => {
    switch (method) {
      case "eth_requestAccounts":
      case "eth_accounts": return [account.address];
      case "eth_chainId": return "0xaa36a7";
      case "net_version": return "11155111";
      case "wallet_switchEthereumChain": return null;
      case "personal_sign": return account.signMessage({ message: { raw: params[0] } });
      case "eth_signTypedData_v4": {
        const td = typeof params[1] === "string" ? JSON.parse(params[1]) : params[1];
        const types = { ...td.types }; delete types.EIP712Domain;
        return account.signTypedData({ domain: td.domain, types, primaryType: td.primaryType, message: td.message });
      }
      case "eth_sendTransaction": {
        const t = params[0];
        return wallet.sendTransaction({ to: t.to, data: t.data, value: t.value ? BigInt(t.value) : undefined });
      }
      default: return pub.request({ method, params });
    }
  };
  return { account, handle };
}

const SHIM = () => {
  const listeners = {};
  const provider = {
    isTestWallet: true,
    request: ({ method, params }) => window.__rpc(method, params ?? []),
    on: (e, f) => { (listeners[e] ??= []).push(f); },
    removeListener: (e, f) => { listeners[e] = (listeners[e] ?? []).filter((x) => x !== f); },
  };
  const info = { uuid: "00000000-0000-4000-8000-000000000001", name: "Test Wallet", icon: "data:image/svg+xml;base64,PHN2ZyB4bWxucz0naHR0cDovL3d3dy53My5vcmcvMjAwMC9zdmcnLz4=", rdns: "test.wallet" };
  const announce = () => window.dispatchEvent(new CustomEvent("eip6963:announceProvider", { detail: Object.freeze({ info, provider }) }));
  window.addEventListener("eip6963:requestProvider", announce);
  announce();
};

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function newPlayer(browser, pk, name) {
  const ctx = await browser.createBrowserContext();
  const page = await ctx.newPage();
  await page.setViewport({ width: 1280, height: 1100 });
  const w = makeWallet(pk);
  await page.exposeFunction("__rpc", (m, p) => w.handle(m, p));
  await page.evaluateOnNewDocument(SHIM);
  page.on("pageerror", (e) => log(name, "PAGEERROR", String(e).slice(0, 200)));
  return { page, name, address: w.account.address };
}

async function clickText(page, text, { tag = "button", timeout = 60000, exact = false } = {}) {
  await page.waitForFunction(
    (t, tag, exact) => [...document.querySelectorAll(tag)].some((e) => {
      const s = e.textContent.trim();
      return (exact ? s === t : s.includes(t)) && !e.disabled;
    }), { timeout }, text, tag, exact);
  await page.evaluate((t, tag, exact) => {
    const el = [...document.querySelectorAll(tag)].find((e) => { const s = e.textContent.trim(); return (exact ? s === t : s.includes(t)) && !e.disabled; });
    el.click();
  }, text, tag, exact);
}
const waitText = (page, text, timeout = 300000) =>
  page.waitForFunction((t) => document.body.innerText.includes(t), { timeout }, text);
const bodyText = (page) => page.evaluate(() => document.body.innerText);

async function connect(p) {
  const short = p.address.slice(0, 6);
  // wagmi may auto-reconnect to an already-authorised injected wallet; otherwise connect manually
  await p.page.waitForFunction(
    (sh) => document.body.innerText.includes(sh) || [...document.querySelectorAll("button")].some((e) => e.textContent.includes("Connect wallet")),
    { timeout: 30000 }, short);
  const already = await p.page.evaluate((sh) => document.querySelector("header")?.innerText.includes(sh), short);
  if (!already) {
    await clickText(p.page, "Connect wallet");
    await clickText(p.page, "Test Wallet");
    await p.page.waitForFunction((sh) => document.querySelector("header")?.innerText.includes(sh), { timeout: 30000 }, short);
  }
  log(p.name, "connected", p.address, already ? "(auto)" : "(manual)");
}

async function playMatch(browser, label, thiefRoute, defRoute, expectThiefWins) {
  log(`=== ${label}: thief route ${thiefRoute}, defended route ${defRoute} ===`);
  const thief = await newPlayer(browser, process.env.PRIVATE_KEY, "thief");
  const def = await newPlayer(browser, process.env.SEPOLIA_PLAYER_TWO_PRIVATE_KEY, "defender");
  const names = ["Ventilation shaft", "Main entrance", "Underground tunnel"];

  await thief.page.goto(BASE + "/", { waitUntil: "networkidle0" });
  await connect(thief);
  await clickText(thief.page, "Create a heist");
  await thief.page.waitForFunction(() => location.pathname.startsWith("/heist/"), { timeout: 180000 });
  const url = thief.page.url();
  log("created", url);
  await waitText(thief.page, "Waiting for a Defender", 60000);

  await def.page.goto(url, { waitUntil: "networkidle0" });
  await connect(def);
  await clickText(def.page, "Join as Defender");
  await waitText(def.page, "Choose which route to defend", 180000);
  log("defender joined");
  await waitText(thief.page, "Choose your entry route", 60000);

  // defender locks first
  await clickText(def.page, names[defRoute], { tag: "label" });
  await clickText(def.page, "Lock in choice");
  await clickText(def.page, "Yes, lock in");
  await waitText(def.page, "Your choice is locked", 300000);
  log("defender locked");
  // thief must NOT be able to see anything about the defender's route
  const tBody = await bodyText(thief.page);
  if (/Choice locked/.test(tBody) === false) await waitText(thief.page, "Choice locked", 30000);
  for (const n of names) if (tBody.includes(`guarded route: ${n}`)) throw new Error("LEAK: thief sees defender route");

  await clickText(thief.page, names[thiefRoute], { tag: "label" });
  await clickText(thief.page, "Lock in choice");
  await clickText(thief.page, "Yes, lock in");
  await waitText(thief.page, "Both choices are locked", 300000);
  log("thief locked -> comparison done onchain");

  // own-choice decryption (user decrypt via real KMS + EIP-712 signature)
  await clickText(thief.page, "Show my choice");
  try {
    await waitText(thief.page, `Your route: ${names[thiefRoute]}`, 300000);
  } catch (e) {
    const st = await thief.page.evaluate(() => [...document.querySelectorAll("[role=status]")].map((x) => x.innerText).join(" | "));
    throw new Error("own-route decrypt timed out; UI status: " + (st || "(none)"));
  }
  log("thief privately decrypted own route OK");

  // opponent view never contains either route
  const dBody = await bodyText(def.page);
  if (dBody.includes("Your route")) throw new Error("LEAK: defender page shows thief route");

  await clickText(thief.page, "Reveal the result");
  await waitText(thief.page, expectThiefWins ? "The vault is open" : "Thief detected", 420000);
  await waitText(def.page, expectThiefWins ? "The vault is open" : "Thief detected", 60000);
  const tb = await bodyText(thief.page), db = await bodyText(def.page);
  const hasLoot = /Loot drawn:\s*(Common|Rare|Legendary)/.test(tb);
  if (expectThiefWins && !hasLoot) throw new Error("expected a loot tier on an escaped heist");
  if (!expectThiefWins && /Loot drawn/.test(tb)) throw new Error("loot shown on a detected heist");
  if (hasLoot) log("loot:", tb.match(/Loot drawn:\s*(\w+)/)[1]);
  const tWin = /You win\./.test(tb), dWin = /You win\./.test(db);
  if (tWin !== expectThiefWins || dWin === expectThiefWins) throw new Error("wrong win/lose banners");
  await thief.page.screenshot({ path: `/tmp/e2e-${label}-thief.png` });
  await def.page.screenshot({ path: `/tmp/e2e-${label}-defender.png` });
  log(`${label} PASS: ${expectThiefWins ? "thief wins" : "defender wins"} (${url})`);
  await thief.page.close(); await def.page.close();
  return url;
}

const browser = await puppeteer.launch({ executablePath: "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome", headless: "new" });
try {
  const which = process.argv[2] ?? "both";
  if (which === "both" || which === "a") await playMatch(browser, "A-escape", 0, 1, true);
  if (which === "both" || which === "b") await playMatch(browser, "B-caught", 2, 2, false);
  log("ALL PASSED");
} catch (e) {
  log("FAILED:", e.message);
  process.exitCode = 1;
} finally {
  await browser.close();
}
