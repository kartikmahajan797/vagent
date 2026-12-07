'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type KeyboardEvent } from 'react';
import {
  ArrowRight, AudioLines, Bot, CalendarCheck, Check, FileSpreadsheet, Heart, IndianRupee, KeyRound,
  Languages, LockKeyhole, MessagesSquare, Mic2, MousePointerClick, PhoneCall, Plus, Sparkles, Target, UploadCloud,
} from 'lucide-react';

/* ------------------------------------------------------------------ */
/* Hero live-call demo                                                 */
/* ------------------------------------------------------------------ */

type LangKey = 'hinglish' | 'hindi' | 'english';
type Line = { who: 'agent' | 'customer'; text: string };

const LANGS: { key: LangKey; label: string; htmlLang: string }[] = [
  { key: 'hinglish', label: 'Hinglish', htmlLang: 'hi-Latn' },
  { key: 'hindi', label: 'हिंदी', htmlLang: 'hi' },
  { key: 'english', label: 'English', htmlLang: 'en' },
];

const SCRIPTS: Record<LangKey, Line[]> = {
  hinglish: [
    { who: 'agent', text: 'Namaste Aarav ji, main BrightDesk se Riya bol rahi hoon. Aapke ₹12,500 ke pending payment ke baare mein do minute baat kar sakte hain?' },
    { who: 'customer', text: 'Haan bolo, is hafte thoda tight hai.' },
    { who: 'agent', text: 'Bilkul samajh sakti hoon. Kya Friday tak ho payega?' },
    { who: 'customer', text: 'Haan, Friday tak kar dunga.' },
    { who: 'agent', text: 'Dhanyavaad! Main Friday, 11 December note kar leti hoon.' },
  ],
  hindi: [
    { who: 'agent', text: 'नमस्ते आरव जी, मैं BrightDesk से रिया बोल रही हूँ। आपके ₹12,500 के बकाया भुगतान के बारे में दो मिनट बात कर सकते हैं?' },
    { who: 'customer', text: 'हाँ बोलिए, इस हफ़्ते थोड़ी तंगी है।' },
    { who: 'agent', text: 'बिल्कुल समझ सकती हूँ। क्या शुक्रवार तक हो पाएगा?' },
    { who: 'customer', text: 'हाँ, शुक्रवार तक कर दूँगा।' },
    { who: 'agent', text: 'धन्यवाद! मैं शुक्रवार, 11 दिसंबर नोट कर लेती हूँ।' },
  ],
  english: [
    { who: 'agent', text: 'Hello Aarav, this is Riya calling from BrightDesk. Do you have two minutes to talk about your pending payment of ₹12,500?' },
    { who: 'customer', text: 'Yes, go ahead. Things are a bit tight this week.' },
    { who: 'agent', text: 'I completely understand. Would Friday work for you?' },
    { who: 'customer', text: 'Yes, I can pay by Friday.' },
    { who: 'agent', text: 'Thank you! I’ll note down Friday, 11 December.' },
  ],
};

const WAVE = [34, 58, 42, 76, 52, 88, 64, 40, 72, 96, 60, 44, 80, 56, 68, 38, 84, 50, 62, 30, 70, 46];

/** Ticks: 2i = "typing" line i, 2i+1 = line i shown, 2n = summary. */
function CallDemo({ lang }: { lang: LangKey }) {
  const lines = SCRIPTS[lang];
  const htmlLang = LANGS.find(l => l.key === lang)?.htmlLang ?? 'en';
  const done = lines.length * 2;
  const [tick, setTick] = useState(0);
  const [cycle, setCycle] = useState(0);
  const listRef = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const timers: number[] = [];
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
      timers.push(window.setTimeout(() => setTick(done), 0));
      return () => timers.forEach(t => window.clearTimeout(t));
    }
    let at = 0;
    timers.push(window.setTimeout(() => setTick(0), 0));
    lines.forEach((line, i) => {
      at += line.who === 'agent' ? 1100 : 800; // typing indicator duration
      timers.push(window.setTimeout(() => setTick(i * 2 + 1), at));
      at += Math.min(2600, 700 + line.text.length * 14); // read time
      if (i < lines.length - 1) timers.push(window.setTimeout(() => setTick(i * 2 + 2), at));
    });
    timers.push(window.setTimeout(() => setTick(done), at));
    timers.push(window.setTimeout(() => setCycle(c => c + 1), at + 6500));
    return () => timers.forEach(t => window.clearTimeout(t));
  }, [lines, done, cycle]);

  useEffect(() => {
    const el = listRef.current;
    if (el) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
  }, [tick]);

  const visible = Math.min(lines.length, (tick + 1) >> 1);
  const typing = tick < done && tick % 2 === 0 ? lines[tick / 2] : null;
  const speaking = typing ?? (tick < done ? lines[visible - 1] : null);
  const agentTalking = speaking?.who === 'agent';
  const seconds = 3 + Math.min(tick, done) * 4;
  const clock = `00:${String(seconds).padStart(2, '0')}`;

  return (
    <div className="lp-call-body">
      <div className="lp-call-agent">
        <span className="lp-call-avatar" aria-hidden="true">R</span>
        <div className="lp-call-who">
          <strong>Riya <span>· Warm</span></strong>
          <small>Payment reminder → Aarav Mehta</small>
        </div>
        <span className="lp-call-clock" aria-hidden="true">{clock}</span>
      </div>

      <div className={`lp-wave${agentTalking ? ' lp-wave-on' : ''}`} aria-hidden="true">
        {WAVE.map((h, i) => <span key={i} style={{ height: `${h}%`, animationDelay: `${(i % 7) * 90}ms` }} />)}
      </div>

      <ol className="lp-transcript" ref={listRef} lang={htmlLang} aria-live="polite">
        {lines.map((line, i) => (
          <li key={i} className={`lp-msg lp-msg-${line.who}${i < visible ? ' lp-msg-in' : ''}`} aria-hidden={i < visible ? undefined : true}>
            <span className="lp-msg-name">{line.who === 'agent' ? 'Riya · AI' : 'Aarav'}</span>
            <p>{line.text}</p>
          </li>
        ))}
        {typing && (
          <li className={`lp-msg lp-msg-${typing.who} lp-msg-in lp-typing`} aria-hidden="true">
            <span className="lp-msg-name">{typing.who === 'agent' ? 'Riya · AI' : 'Aarav'}</span>
            <p><i /><i /><i /></p>
          </li>
        )}
      </ol>

      <div className={`lp-summary${tick >= done ? ' lp-summary-in' : ''}`} aria-hidden={tick >= done ? undefined : true}>
        <div className="lp-summary-head">
          <span><Sparkles size={14} aria-hidden="true" /> AI summary</span>
          <span className="lp-chip-marigold"><Check size={12} aria-hidden="true" /> Commitment captured</span>
        </div>
        <p>Customer confirmed <b>₹12,500</b> · Promised by <b>Fri, 11 Dec</b></p>
        <small>Polite, cooperative. Short-term cash crunch this week — no follow-up needed before Friday.</small>
      </div>
    </div>
  );
}

function LiveCall() {
  const [lang, setLang] = useState<LangKey>('hinglish');
  const tabRefs = useRef<(HTMLButtonElement | null)[]>([]);

  const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key !== 'ArrowRight' && e.key !== 'ArrowLeft') return;
    e.preventDefault();
    const i = LANGS.findIndex(l => l.key === lang);
    const next = (i + (e.key === 'ArrowRight' ? 1 : LANGS.length - 1)) % LANGS.length;
    setLang(LANGS[next].key);
    tabRefs.current[next]?.focus();
  };

  return (
    <div className="lp-stage">
      <div className="lp-call" aria-label="Sample AI payment reminder call">
        <div className="lp-call-top">
          <span className="lp-live"><i aria-hidden="true" /> LIVE</span>
          <div className="lp-tabs" role="tablist" aria-label="Call language" onKeyDown={onKey}>
            {LANGS.map((l, i) => (
              <button
                key={l.key}
                ref={el => { tabRefs.current[i] = el; }}
                id={`lp-tab-${l.key}`}
                type="button"
                role="tab"
                lang={l.key === 'hindi' ? 'hi' : undefined}
                aria-selected={lang === l.key}
                aria-controls="lp-call-panel"
                tabIndex={lang === l.key ? 0 : -1}
                className={lang === l.key ? 'lp-tab lp-tab-on' : 'lp-tab'}
                onClick={() => setLang(l.key)}
              >{l.label}</button>
            ))}
          </div>
        </div>
        <div id="lp-call-panel" role="tabpanel" aria-labelledby={`lp-tab-${lang}`}>
          <CallDemo key={lang} lang={lang} />
        </div>
      </div>
      <p className="lp-stage-note">Sample conversation · switch the language above</p>
    </div>
  );
}

/* ------------------------------------------------------------------ */
/* Static content                                                      */
/* ------------------------------------------------------------------ */

const USE_CASES = [
  {
    icon: IndianRupee, title: 'Payment reminders', tone: 'indigo',
    value: 'Follows up on dues and asks for a realistic payment date — firm, never threatening.',
    quote: 'Namaste {{customer}} ji, aapke ₹8,400 ke pending payment ke baare mein ek minute baat kar sakte hain?',
    lang: 'hi-Latn', meta: ['Hinglish', 'Riya · Warm'],
  },
  {
    icon: Target, title: 'Lead qualification', tone: 'paper',
    value: 'Calls new enquiries and asks about need, budget and timeline before your team does.',
    quote: 'Hi {{customer}}, this is Arjun from Skyline Homes. You enquired about a 2BHK — is now a good time for two quick questions?',
    lang: 'en', meta: ['English', 'Arjun · Professional'],
  },
  {
    icon: CalendarCheck, title: 'Appointment reminders', tone: 'marigold',
    value: 'Confirms tomorrow’s visits and reschedules the ones that can’t make it.',
    quote: 'नमस्ते {{customer}} जी, कल सुबह 11 बजे सिटी केयर क्लिनिक में आपका अपॉइंटमेंट है। क्या आप आ पाएँगी?',
    lang: 'hi', meta: ['हिंदी', 'Neha · Soft'],
  },
] as const;

const STEPS = [
  { icon: Bot, title: 'Create an agent', text: 'Pick a use case, a language and a voice, then write the welcome line and instructions.' },
  { icon: UploadCloud, title: 'Upload your CSV', text: 'Name, phone, amount, due date. 10-digit numbers get +91 automatically.' },
  { icon: MousePointerClick, title: 'Click call', text: 'Call one customer, a selection, or every unpaid customer — a few at a time.' },
  { icon: FileSpreadsheet, title: 'Read the results', text: 'Every call lands in Call History with a transcript, AI summary and any commitment.' },
];

const QUEUE = [
  { name: 'Aarav Mehta', amt: '₹12,500', status: 'Completed', cls: 'done' },
  { name: 'Priya Nair', amt: '₹4,200', status: 'Ringing', cls: 'ring' },
  { name: 'Rohit Sharma', amt: '₹9,800', status: 'Queued', cls: 'queue' },
  { name: 'Kavya Iyer', amt: '₹6,150', status: 'No answer', cls: 'miss' },
  { name: 'Imran Qureshi', amt: '₹15,000', status: 'Queued', cls: 'queue' },
];

const FAQS = [
  {
    q: 'Which languages can the agents speak?',
    a: 'Hindi, Hinglish and English. Hindi is written in Devanagari and Hinglish in Roman script, so prompts and transcripts read naturally. Each agent has one language and one of three voices: Riya (warm), Neha (soft) or Arjun (professional).',
  },
  {
    q: 'Do I need my own phone number?',
    a: 'Yes. Calls go out through your own Twilio account and the Twilio number you choose. Twilio trial accounts can only call numbers you have verified with Twilio, so upgrade the account before calling real customers.',
  },
  {
    q: 'What does it cost?',
    a: 'You bring your own Sarvam AI and Twilio accounts and pay those providers directly for what you use. VoiceFlow AI is the workspace that ties them together: agents, customer lists, calling and transcripts.',
  },
  {
    q: 'Can I test an agent before it calls customers?',
    a: 'Yes. Every agent has a chat test, so you can talk to it as a customer would, tune the prompt and welcome message, and only then start calling.',
  },
  {
    q: 'Is my data safe?',
    a: 'Your Sarvam and Twilio API keys are encrypted with AES-256 on the server and never shown in full again. Customers, agents and call records are scoped to your workspace.',
  },
];

/* ------------------------------------------------------------------ */
/* Page                                                                */
/* ------------------------------------------------------------------ */

export function Landing() {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  return (
    <div className="lp-root">
      <header className={`lp-nav${scrolled ? ' lp-nav-scrolled' : ''}`}>
        <nav className="lp-nav-inner" aria-label="Main navigation">
          <Link href="/" className="lp-brand" aria-label="VoiceFlow AI home">
            <span className="lp-brandmark" aria-hidden="true"><Mic2 size={18} /></span>
            <span>VoiceFlow <b>AI</b></span>
          </Link>
          <div className="lp-nav-links">
            <a href="#use-cases">Use cases</a>
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
          </div>
          <div className="lp-nav-actions">
            <Link href="/login" className="lp-login">Log in</Link>
            <Link href="/login?mode=signup" className="lp-btn lp-btn-dark lp-btn-sm">Get started <ArrowRight size={15} aria-hidden="true" /></Link>
          </div>
        </nav>
      </header>

      <main className="lp-main">
        {/* Hero */}
        <section className="lp-hero">
          <div className="lp-hero-copy">
            <p className="lp-eyebrow"><span aria-hidden="true" /> AI calling agents for Indian businesses</p>
            <h1>Your AI calling team that speaks <span className="lp-stroke">Hinglish.</span></h1>
            <p className="lp-lede">
              VoiceFlow AI calls your customers in Hindi, Hinglish or English — chasing payments, qualifying leads and confirming appointments — then hands you the transcript and what they promised.
            </p>
            <div className="lp-hero-cta">
              <Link href="/login?mode=signup" className="lp-btn lp-btn-primary">Create your first agent <ArrowRight size={18} aria-hidden="true" /></Link>
              <a href="#how-it-works" className="lp-btn lp-btn-ghost">See how it works</a>
            </div>
            <p className="lp-reassure">
              <span>Hindi · Hinglish · English</span>
              <span className="lp-dot" aria-hidden="true" />
              <span>Test by chat before you call</span>
            </p>
          </div>
          <LiveCall />
        </section>

        {/* Use cases */}
        <section className="lp-section" id="use-cases" aria-labelledby="lp-uc-title">
          <div className="lp-section-head">
            <p className="lp-kicker">Use cases</p>
            <h2 id="lp-uc-title">Ready for the calls your team keeps putting off.</h2>
            <p>Start from a ready-made agent and adjust the words to sound like your business.</p>
          </div>
          <div className="lp-uc-grid">
            {USE_CASES.map(u => {
              const Icon = u.icon;
              return (
                <article key={u.title} className={`lp-uc lp-uc-${u.tone}`}>
                  <span className="lp-uc-icon" aria-hidden="true"><Icon size={20} /></span>
                  <h3>{u.title}</h3>
                  <p className="lp-uc-value">{u.value}</p>
                  <blockquote lang={u.lang}>“{u.quote}”</blockquote>
                  <p className="lp-uc-meta">
                    <span lang={u.lang === 'hi' ? 'hi' : undefined}><Languages size={13} aria-hidden="true" /> {u.meta[0]}</span>
                    <span><AudioLines size={13} aria-hidden="true" /> {u.meta[1]}</span>
                  </p>
                </article>
              );
            })}
          </div>
        </section>

        {/* How it works */}
        <section className="lp-how" id="how-it-works" aria-labelledby="lp-how-title">
          <div className="lp-how-inner">
            <div className="lp-how-head">
              <div>
                <p className="lp-kicker lp-kicker-light">How it works</p>
                <h2 id="lp-how-title">From spreadsheet to spoken calls in four clicks.</h2>
              </div>
              <figure className="lp-csv" aria-label="Example customers CSV file">
                <figcaption><FileSpreadsheet size={13} aria-hidden="true" /> customers.csv</figcaption>
                <pre><code>
                  <span className="lp-csv-h">name, phone, amount, due date</span>{'\n'}
                  Aarav Mehta, 9820012345, 12500, 2026-12-01{'\n'}
                  Priya Nair, 9845067890, 4200, 2026-12-03{'\n'}
                  Rohit Sharma, +919811122233, 9800, 2026-12-04
                </code></pre>
              </figure>
            </div>
            <ol className="lp-steps">
              {STEPS.map((s, i) => {
                const Icon = s.icon;
                return (
                  <li key={s.title} className="lp-step">
                    <span className="lp-step-num">{String(i + 1).padStart(2, '0')}</span>
                    <span className="lp-step-icon" aria-hidden="true"><Icon size={18} /></span>
                    <h3>{s.title}</h3>
                    <p>{s.text}</p>
                  </li>
                );
              })}
            </ol>
          </div>
        </section>

        {/* Features bento */}
        <section className="lp-section" id="features" aria-labelledby="lp-ft-title">
          <div className="lp-section-head lp-section-head-split">
            <div>
              <p className="lp-kicker">Features</p>
              <h2 id="lp-ft-title">Everything after “hello”, written down for you.</h2>
            </div>
            <p>Watch calls as they happen, then read exactly what was said and what the customer agreed to.</p>
          </div>

          <div className="lp-bento">
            <article className="lp-card lp-card-transcript">
              <header>
                <h3>Live transcripts</h3>
                <p>Status updates in real time; the full conversation is saved in Call History.</p>
              </header>
              <div className="lp-mock lp-mock-transcript" aria-hidden="true">
                <div className="lp-mock-bar"><span className="lp-status-dot" /> In progress · Priya Nair <em>01:12</em></div>
                <p className="lp-mt-agent"><b>Riya</b>Priya ji, ₹4,200 ka payment kab tak ho payega?</p>
                <p className="lp-mt-cust"><b>Priya</b>Salary 7 tareekh ko aati hai, uske baad.</p>
                <p className="lp-mt-agent"><b>Riya</b>Theek hai, toh 8 December likh loon?</p>
                <p className="lp-mt-cust"><b>Priya</b>Haan, 8 chalega.</p>
              </div>
            </article>

            <article className="lp-card lp-card-summary">
              <header>
                <h3>AI summary &amp; commitments</h3>
                <p>After every call: a short summary, plus the amount and date the customer promised.</p>
              </header>
              <div className="lp-mock lp-mock-summary" aria-hidden="true">
                <div className="lp-ms-row"><span>Promised amount</span><strong>₹4,200</strong></div>
                <div className="lp-ms-row"><span>Promised date</span><strong>Tue, 8 Dec</strong></div>
                <span className="lp-chip-marigold"><Check size={12} /> Commitment captured</span>
              </div>
            </article>

            <article className="lp-card lp-card-chat">
              <header>
                <h3>Test by chat</h3>
                <p>Talk to your agent like a customer before it calls anyone.</p>
              </header>
              <div className="lp-mock lp-mock-chat" aria-hidden="true">
                <p className="lp-chat-you">Main abhi busy hoon</p>
                <p className="lp-chat-bot">Koi baat nahi! Kab call karoon — shaam 6 baje?</p>
              </div>
            </article>

            <article className="lp-card lp-card-bulk">
              <header>
                <h3>Bulk calling</h3>
                <p>Call one customer, a selection, or all unpaid customers in one click. Calls run a few at a time.</p>
              </header>
              <div className="lp-mock lp-mock-queue" aria-hidden="true">
                <div className="lp-q-head"><span>Customer</span><span>Due</span><span>Status</span></div>
                {QUEUE.map(q => (
                  <div className="lp-q-row" key={q.name}>
                    <span className="lp-q-name"><i>{q.name.split(' ').map(w => w[0]).join('')}</i>{q.name}</span>
                    <span className="lp-q-amt">{q.amt}</span>
                    <span className={`lp-badge lp-badge-${q.cls}`}>{q.status}</span>
                  </div>
                ))}
              </div>
            </article>

            <article className="lp-card lp-card-voices">
              <header>
                <h3>3 languages, 3 voices</h3>
                <p>Hindi in Devanagari, Hinglish in Roman, plus English.</p>
              </header>
              <div className="lp-mock lp-mock-voices" aria-hidden="true">
                <div className="lp-voice-langs"><span lang="hi">हिंदी</span><span>Hinglish</span><span>English</span></div>
                <ul>
                  <li><b>Riya</b> Warm</li>
                  <li><b>Neha</b> Soft</li>
                  <li><b>Arjun</b> Professional</li>
                </ul>
              </div>
            </article>

            <article className="lp-card lp-card-keys">
              <header>
                <h3>Encrypted keys</h3>
                <p>Provider API keys are stored with AES-256 encryption on the server.</p>
              </header>
              <div className="lp-mock lp-mock-keys" aria-hidden="true">
                <div><KeyRound size={14} /> Sarvam AI <code>sk_••••••••3f9a</code></div>
                <div><KeyRound size={14} /> Twilio <code>AC••••••••71c2</code></div>
                <span className="lp-keys-lock"><LockKeyhole size={13} /> AES-256</span>
              </div>
            </article>
          </div>
        </section>

        {/* Built on */}
        <section className="lp-built" aria-label="Technology providers">
          <p className="lp-built-names">Conversations by <b>Sarvam AI</b><span aria-hidden="true">·</span>Calls by <b>Twilio</b></p>
          <p className="lp-built-copy">India-first language AI for the talking, proven telephony for the dialling. You connect your own accounts, so usage is billed by them, directly to you.</p>
        </section>

        {/* FAQ */}
        <section className="lp-section lp-faq-wrap" id="faq" aria-labelledby="lp-faq-title">
          <div className="lp-faq-side">
            <p className="lp-kicker">FAQ</p>
            <h2 id="lp-faq-title">Questions before your first call.</h2>
            <p>Still unsure? Create an agent and try the chat test — it costs nothing to talk to it.</p>
          </div>
          <div className="lp-faq">
            {FAQS.map(f => (
              <details key={f.q} className="lp-faq-item">
                <summary>{f.q}<span className="lp-faq-icon" aria-hidden="true"><Plus size={16} /></span></summary>
                <p>{f.a}</p>
              </details>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="lp-cta" aria-labelledby="lp-cta-title">
          <div className="lp-cta-inner">
            <span className="lp-cta-icon" aria-hidden="true"><PhoneCall size={22} /></span>
            <h2 id="lp-cta-title">Let Riya make the next <span className="lp-stroke lp-stroke-light">100 calls.</span></h2>
            <p>Set up an agent, upload your list and start calling — in Hindi, Hinglish or English.</p>
            <div className="lp-hero-cta">
              <Link href="/login?mode=signup" className="lp-btn lp-btn-marigold">Start free <ArrowRight size={18} aria-hidden="true" /></Link>
              <a href="#faq" className="lp-btn lp-btn-outline-light"><MessagesSquare size={16} aria-hidden="true" /> Read the FAQ</a>
            </div>
          </div>
        </section>
      </main>

      <footer className="lp-footer">
        <div className="lp-footer-inner">
          <div className="lp-footer-brand">
            <Link href="/" className="lp-brand" aria-label="VoiceFlow AI home">
              <span className="lp-brandmark" aria-hidden="true"><Mic2 size={18} /></span>
              <span>VoiceFlow <b>AI</b></span>
            </Link>
            <p>Made in India <Heart size={13} className="lp-heart" aria-label="with love" /></p>
          </div>
          <nav className="lp-footer-links" aria-label="Footer">
            <a href="#use-cases">Use cases</a>
            <a href="#how-it-works">How it works</a>
            <a href="#features">Features</a>
            <a href="#faq">FAQ</a>
            <Link href="/login">Log in</Link>
          </nav>
          <p className="lp-copy">© 2026 VoiceFlow AI</p>
        </div>
      </footer>
    </div>
  );
}
