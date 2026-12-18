import type { FastifyInstance } from 'fastify';
import type { Deps } from './deps';

const DEFAULT_RELEASES_URL = 'https://github.com/SagnikMandal121/monkey.ai/releases/latest';

function landingPage(opts: { priceInr: number; minutesIncluded: number }): string {
  const { priceInr, minutesIncluded } = opts;
  return `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1" />
<title>monkey.ai — Hinglish dictation, pasted anywhere</title>
<style>
  :root{--bg:#0d0e10;--surface:#15161a;--line:#282b33;--text:#f1f2f4;--muted:#b4b9c2;--accent:#f43f5e;--accent-soft:#ff9aa9}
  *{box-sizing:border-box}
  body{margin:0;background:var(--bg);color:var(--text);font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,Helvetica,Arial,sans-serif;line-height:1.55}
  a{color:var(--accent-soft)}
  .wrap{max-width:960px;margin:0 auto;padding:0 20px}
  header{display:flex;align-items:center;justify-content:space-between;gap:12px;padding:22px 0;border-bottom:1px solid var(--line);flex-wrap:wrap}
  .brand{display:flex;align-items:center;gap:10px;font-weight:650;font-size:16px;text-decoration:none;color:var(--text)}
  .mark{width:26px;height:26px;border-radius:50%;background:var(--accent);position:relative;flex:none}
  .mark::before,.mark::after{content:"";position:absolute;width:5px;height:5px;border-radius:50%;background:#141417;top:8px}
  .mark::before{left:5px}.mark::after{right:5px}
  nav a{margin-left:16px;font-size:13.5px;text-decoration:none;color:var(--muted)}
  nav a:hover{color:var(--text)}
  .hero{padding:56px 0 28px}
  h1{font-size:42px;line-height:1.1;letter-spacing:-0.02em;margin:0 0 14px}
  .lede{font-size:18px;color:var(--muted);max-width:640px;margin:0 0 26px}
  .cta{display:flex;flex-wrap:wrap;gap:12px;align-items:center}
  .btn{display:inline-block;text-decoration:none;border-radius:10px;padding:12px 18px;font-weight:650;font-size:14.5px}
  .btn.primary{background:var(--accent);color:#fff}
  .btn.ghost{border:1px solid var(--line);color:var(--text)}
  .btn:hover{filter:brightness(1.06)}
  .note{color:var(--muted);font-size:12.5px;margin-top:12px}
  section{padding:26px 0;border-top:1px solid var(--line)}
  h2{font-size:20px;margin:0 0 14px}
  .grid{display:grid;grid-template-columns:repeat(3,1fr);gap:16px}
  .card{background:var(--surface);border:1px solid var(--line);border-radius:12px;padding:16px}
  .card h3{font-size:14px;margin:0 0 6px}
  .card p{margin:0;color:var(--muted);font-size:13.5px}
  .price{font-size:40px;font-weight:700;margin:0}
  .price span{font-size:14px;font-weight:400;color:var(--muted)}
  ul{margin:10px 0 18px;padding-left:18px;color:var(--muted);font-size:14px}
  footer{padding:24px 0 40px;color:var(--muted);font-size:12.5px}
  @media(max-width:760px){h1{font-size:32px}.grid{grid-template-columns:1fr}nav a{margin-left:0;margin-right:14px}}
</style>
</head>
<body>
<div class="wrap">
  <header>
    <a class="brand" href="/"><span class="mark" aria-hidden="true"></span>monkey.ai</a>
    <nav>
      <a href="#how">How it works</a>
      <a href="#pricing">Pricing</a>
      <a href="/download">Download</a>
      <a href="/billing">Upgrade</a>
    </nav>
  </header>

  <section class="hero" aria-labelledby="hero-title">
    <h1 id="hero-title">Speak Hinglish.<br />Paste clean text.</h1>
    <p class="lede">Voice dictation for Indian English and Hinglish. Press a hotkey, talk naturally, and polished text lands at your cursor in any app.</p>
    <div class="cta">
      <a class="btn primary" href="/download">Download for desktop</a>
      <a class="btn ghost" href="monkeyai://open">Open the app</a>
      <a class="btn ghost" href="#pricing">See pricing</a>
    </div>
    <p class="note">Windows &amp; macOS &middot; works in any text field &middot; audio deleted after transcription.</p>
  </section>

  <section id="how">
    <h2>How it works</h2>
    <div class="grid">
      <div class="card"><h3>1. Press the hotkey</h3><p>Ctrl/Cmd+Shift+Space anywhere on your desktop starts recording.</p></div>
      <div class="card"><h3>2. Speak naturally</h3><p>Mix Hindi and English just like you talk. Hinglish is first-class.</p></div>
      <div class="card"><h3>3. Clean text appears</h3><p>Fillers removed, punctuation fixed, pasted at your cursor. Pick English, roman Hinglish, or Devanagari.</p></div>
    </div>
  </section>

  <section id="pricing">
    <h2>Pricing</h2>
    <div class="card" style="max-width:420px">
      <p class="price">&#8377;${priceInr}<span> / month</span></p>
      <ul>
        <li>Up to ${minutesIncluded} minutes of dictation</li>
        <li>Hinglish &amp; Indian-accent English</li>
        <li>Custom vocabulary, email and notes styles</li>
        <li>Windows &amp; macOS desktop app</li>
      </ul>
      <a class="btn primary" href="/billing">Subscribe with Razorpay</a>
      <p class="note">Secure checkout via Razorpay. Cancel anytime.</p>
    </div>
  </section>

  <section id="download">
    <h2>Download</h2>
    <p class="lede" style="font-size:15px">Installers are published on GitHub Releases. Already installed? <a href="monkeyai://open">Open the app</a>.</p>
    <div class="cta">
      <a class="btn ghost" href="/download">Latest release</a>
      <a class="btn ghost" href="/billing">Upgrade to Pro</a>
    </div>
  </section>

  <footer>
    <p>monkey.ai &mdash; Hinglish dictation that pastes anywhere. Audio is transcribed and immediately deleted; we do not store recordings.</p>
  </footer>
</div>
</body>
</html>`;
}

export async function registerPortal(app: FastifyInstance, deps: Deps): Promise<void> {
  const { billing } = deps;

  app.get('/', async (_req, reply) => {
    reply.type('text/html').send(
      landingPage({ priceInr: billing.priceInr, minutesIncluded: billing.minutesIncluded })
    );
  });

  app.get('/download', async (_req, reply) => {
    const url = process.env.RELEASES_URL || DEFAULT_RELEASES_URL;
    return reply.redirect(url);
  });
}
