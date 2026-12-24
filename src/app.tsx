import "@fontsource-variable/gabarito";
import "./style.css";
import { StrictMode, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { createRoot } from "react-dom/client";
import facts from "./facts.json" with { type: "json" };
import { day, judge, KINDS, type Kind, type Model, type Recall, review } from "./model.ts";

const num = (v: number) => v.toLocaleString("en-US");
const pct = (v: number) => `${Math.round(v * 100)}%`;
/** Never says 0% or 100%, because the model is never certain. */
const odds = (v: number) => (v < 0.01 ? "under 1%" : v > 0.99 ? "over 99%" : pct(v));
const SAFE = "#ffffff";
const DANGER = "#5b0f2e";
type Waiting = [Kind, string, string, string, string, number];

function App() {
  const [all, setAll] = useState<Recall[]>([]);
  const [failed, setFailed] = useState(false);
  const [share, setShare] = useState(40);
  const [kind, setKind] = useState<Kind | null>(null);
  useEffect(() => {
    fetch("./recalls.json")
      .then((r) => r.json())
      .then(setAll)
      .catch(() => setFailed(true));
  }, []);
  const mine = useMemo(() => (kind === null ? all : all.filter((r) => r[0] === kind)), [all, kind]);
  const r = useMemo(() => review(mine, share / 100), [mine, share]);
  const total = r.caught + r.missed;
  const ready = mine.length > 0;
  // The first numbers are known ahead of time, so the page does not jump when the data arrives.
  const missed = ready ? r.missed : 107;
  const caught = ready ? r.caught / Math.max(1, total) : 0.85;
  return (
    <main>
      <header>
        <div>
          <h1>{share === 100 ? "Read everything, miss nothing" : missed === 0 ? "None missed" : `${num(missed)} dangerous recalls slip by`}</h1>
        </div>
        <div className="ask">
          <p className="lede" aria-live="polite">
            {share === 100
              ? "That is the safest plan and the most work. Lower the share to see what the model would save, and what it would cost."
              : `The FDA announces about 36 recalls a week. A model puts the worst first, a person reads the top ${share}% and the rest wait. That catches ${pct(caught)} of the ones that can kill or badly injure.`}
          </p>
          <label className="slider">
            <span>How much can a person read?</span>
            <b>{share}%</b>
            <input type="range" min={5} max={100} step={5} value={share} onChange={(e) => setShare(Number(e.target.value))} />
          </label>
          <fieldset className="choice">
            <legend>Which recalls?</legend>
            {[null, 0, 1, 2].map((k) => (
              <button key={String(k)} type="button" aria-pressed={kind === k} onClick={() => setKind(k as Kind | null)}>
                {k === null ? "All" : ["Drugs", "Food", "Devices"][k]}
              </button>
            ))}
          </fieldset>
        </div>
      </header>
      <section className="fields" aria-label="Every recall as a capsule">
        <p className="legend">
          <span>
            <Pill left={DANGER} right={SAFE} />
            Left half: the model's guess
          </span>
          <span>
            <Pill left={SAFE} right={DANGER} />
            Right half: what the FDA decided
          </span>
          <span>
            <i className="dot" />
            Dark means dangerous
          </span>
        </p>
        <Field
          title="A person reads these"
          list={r.read}
          note={ready ? `${num(r.read.length)} recalls, ${num(r.caught)} dangerous` : "Loading"}
          tone="read"
          expect={ready ? 0 : 1466}
        />
        <Field
          title="The model sets these aside"
          list={r.aside}
          note={ready ? `${num(r.aside.length)} recalls, ${num(r.missed)} dangerous` : "Loading"}
          tone="aside"
          expect={ready ? 0 : 2199}
        />
        {failed && <p role="alert">The recall file did not load. Reload the page to try again.</p>}
      </section>
      <Missed list={r.aside} share={share} />
      <Worth />
      <Try />
      <footer>
        <p>
          Recalls come from <a href="https://open.fda.gov/apis/">openFDA</a>, updated {day(facts.asof.replaceAll("-", ""))}. The FDA asks that nobody rely on
          openFDA for decisions about medical care, and the same goes for this page. The FDA's own class is the final word.
        </p>
        <p>
          The model learned from {num(facts.train)} recalls that began from 2012 to 2023. Every result here is on {num(facts.test)} later ones it never saw.
          Nobody has tested this page with recall staff yet.
        </p>
        <p>
          By <a href="https://github.com/rbbtz">Rob Betz</a>. <a href="https://github.com/rbbtz/second-look">See the code</a>.
        </p>
      </footer>
    </main>
  );
}

function Pill({ left, right }: { left: string; right: string }) {
  return (
    <svg className="pill" viewBox="0 0 44 20" aria-hidden="true">
      <path d="M22 0H10a10 10 0 0 0 0 20h12z" fill={left} />
      <path d="M22 0h12a10 10 0 0 1 0 20H22z" fill={right} />
    </svg>
  );
}

const mix = (t: number) => {
  // From white through pink to maroon, so a middling guess looks middling.
  const s = [
    [255, 255, 255],
    [255, 143, 176],
    [91, 15, 46],
  ];
  const k = Math.min(1.999, Math.max(0, t) * 2);
  const a = s[Math.floor(k)];
  const b = s[Math.floor(k) + 1];
  return `rgb(${a.map((v, i) => Math.round(v + (b[i] - v) * (k % 1))).join(",")})`;
};

function Field({ title, list, note, tone, expect }: { title: string; list: Recall[]; note: string; tone: string; expect: number }) {
  const ref = useRef<HTMLCanvasElement>(null);
  const [width, setWidth] = useState(0);
  const [tip, setTip] = useState<{ r: Recall; x: number; y: number } | null>(null);
  const small = width < 700;
  const pw = small ? 9 : 18;
  const ph = small ? 6 : 11;
  const cols = Math.max(1, Math.floor(width / pw));
  // Hold the space for the capsules until they arrive.
  const height = Math.ceil((list.length || expect) / cols) * ph;
  useLayoutEffect(() => {
    const c = ref.current?.parentElement;
    if (!c) return;
    setWidth(c.clientWidth);
    const o = new ResizeObserver(() => setWidth(c.clientWidth));
    o.observe(c);
    return () => o.disconnect();
  }, []);
  useEffect(() => {
    const c = ref.current;
    const g = c?.getContext("2d");
    if (!c || !g || !width) return;
    const d = Math.min(3, devicePixelRatio || 1);
    c.width = width * d;
    c.height = Math.max(1, height) * d;
    g.scale(d, d);
    const w = pw - (small ? 1.5 : 3);
    const h = ph - (small ? 2 : 4);
    list.forEach((r, i) => {
      const x = (i % cols) * pw;
      const y = Math.floor(i / cols) * ph;
      const m = x + w / 2;
      g.fillStyle = mix(r[5] / 1000);
      g.beginPath();
      g.arc(x + h / 2, y + h / 2, h / 2, Math.PI / 2, Math.PI * 1.5);
      g.lineTo(m, y);
      g.lineTo(m, y + h);
      g.fill();
      g.fillStyle = r[6] === 1 ? DANGER : SAFE;
      g.beginPath();
      g.moveTo(m, y);
      g.arc(x + w - h / 2, y + h / 2, h / 2, -Math.PI / 2, Math.PI / 2);
      g.lineTo(m, y + h);
      g.fill();
    });
  }, [list, width, height, cols, pw, ph, small]);
  return (
    <div className={`field ${tone}`}>
      <h2>{title}</h2>
      <p>{note}</p>
      <div className="holder">
        <canvas
          ref={ref}
          style={{ width: "100%", height }}
          role="img"
          aria-label={`${title}. ${note}.`}
          onPointerMove={(e) => {
            const b = e.currentTarget.getBoundingClientRect();
            const c = Math.floor((e.clientX - b.left) / pw);
            const i = Math.floor((e.clientY - b.top) / ph) * cols + c;
            setTip(c < cols && list[i] ? { r: list[i], x: e.clientX - b.left, y: e.clientY - b.top } : null);
          }}
          onPointerLeave={() => setTip(null)}
        />
        {tip && (
          <div className="tip" style={{ left: Math.min(tip.x + 14, Math.max(0, width - 330)), top: tip.y + 16 }}>
            <b>{tip.r[2]}</b>
            <span>{tip.r[4]}</span>
            <span>
              Model: {odds(tip.r[5] / 1000)}. FDA: Class {"I".repeat(tip.r[6])}.
            </span>
          </div>
        )}
      </div>
    </div>
  );
}

function Missed({ list, share }: { list: Recall[]; share: number }) {
  const [most, setMost] = useState(6);
  const bad = useMemo(() => list.filter((r) => r[6] === 1).sort((a, b) => a[5] - b[5]), [list]);
  if (share < 100 && !list.length) return <div className="missed" />;
  const device = bad.filter((r) => r[0] === 2).length;
  return (
    <section className="missed" aria-labelledby="missed">
      <h2 id="missed">{bad.length ? "Read these before you trust it" : "Nothing dangerous was set aside"}</h2>
      <p className="lede">
        {bad.length
          ? `The FDA put these in Class I, its most serious group. The model would have left them for later. ${device > bad.length / 2 ? `${device} of the ${bad.length} are medical devices, where a plain sentence about software or a seal can hide a deadly fault.` : ""}`
          : "At this setting a person reads every dangerous recall in the group."}
      </p>
      <ul>
        {bad.slice(0, most).map((r) => (
          <li key={`${r[1]}${r[2]}${r[4]}`}>
            <Pill left={mix(r[5] / 1000)} right={DANGER} />
            <h3>{r[3]}</h3>
            <p>{r[4]}</p>
            <p className="who">
              {r[2]}, {day(r[1])}. The model gave it {odds(r[5] / 1000)}.
            </p>
          </li>
        ))}
      </ul>
      {bad.length > most && (
        <button type="button" onClick={() => setMost(most + 12)}>
          Show 12 more
        </button>
      )}
    </section>
  );
}

function Worth() {
  const k = facts.keywords;
  const top = facts.bins[facts.bins.length - 1];
  return (
    <section className="worth" aria-labelledby="worth">
      <h2 id="worth">Is it better than a keyword search?</h2>
      <p className="lede">
        Yes. {num(k.read)} recalls mention words such as death, Listeria or contaminated. Reading those catches {pct(k.caught / facts.danger)} of the dangerous
        ones. Reading the same number in the model's order catches {pct(k.model / facts.danger)}.
      </p>
      <div className="race">
        {[
          ["Keyword search", k.caught],
          ["The model", k.model],
        ].map(([n, v]) => (
          <div key={n}>
            <span>{n}</span>
            <span className="cap" style={{ ["--v" as string]: pct(Number(v) / facts.danger) }}>
              {num(Number(v))} of {num(facts.danger)}
            </span>
          </div>
        ))}
      </div>
      <h3>Can you take its percentages at face value?</h3>
      <p>
        Close to it. When it said about {pct(top[1])}, the FDA agreed {pct(top[2])} of the time.
      </p>
      <table>
        <thead>
          <tr>
            <th scope="col">The model said about</th>
            <th scope="col">Were dangerous</th>
            <th scope="col">Recalls</th>
          </tr>
        </thead>
        <tbody>
          {facts.bins.map((b) => (
            <tr key={b[0]}>
              <th scope="row">{pct(b[1])}</th>
              <td>{pct(b[2])}</td>
              <td>{num(b[0])}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p>
        It is weaker on medical devices. Given one dangerous and one ordinary recall, it ranks the dangerous one higher {pct(facts.kinds[0])} of the time for
        drugs, {pct(facts.kinds[1])} for food and {pct(facts.kinds[2])} for devices.
      </p>
    </section>
  );
}

const GRAVE = /\b(deaths?|died|fatal\w*|serious(ly)? injur\w*)\b/i;
const waiting = facts.waiting as Waiting[];

function Try() {
  const [model, setModel] = useState<Model | null>(null);
  const [at, setAt] = useState(0);
  const [kind, setKind] = useState<Kind>(waiting[0][0]);
  const [what, setWhat] = useState(waiting[0][3]);
  const [why, setWhy] = useState(waiting[0][4]);
  useEffect(() => {
    fetch("./model.json")
      .then((r) => r.json())
      .then(setModel)
      .catch(() => setModel(null));
  }, []);
  const out = useMemo(() => (model && why.trim() ? judge(model, kind, why, what) : null), [model, kind, why, what]);
  // The model learned from past wording, where deaths are rarely mentioned. This rule does not depend on it.
  const grave = GRAVE.test(why);
  const use = (i: number) => {
    setAt(i);
    setKind(waiting[i][0]);
    setWhat(waiting[i][3]);
    setWhy(waiting[i][4]);
  };
  const known = at >= 0 && waiting[at][4] === why;
  return (
    <section className="try" aria-labelledby="try">
      <div>
        <h2 id="try">{known ? "The FDA has not ruled on this one yet" : "Your recall"}</h2>
        <p className="lede">
          Half of dangerous recalls wait {facts.lag} days or more between the firm's first notice and the FDA's class. Hospitals, pharmacies and grocers have to
          act before then. Four recalls were still waiting on December 16, 2026.
        </p>
        <div className="choice">
          {waiting.map((w, i) => (
            <button key={w[2]} type="button" aria-pressed={i === at && known} onClick={() => use(i)}>
              {["Glass ampuls", "Syringes", "Workout powder", "Piston syringes"][i] ?? w[2]}
            </button>
          ))}
        </div>
      </div>
      <div className="form">
        <fieldset className="choice">
          <legend>Kind</legend>
          {KINDS.map((k, i) => (
            <button key={k} type="button" aria-pressed={kind === i} onClick={() => setKind(i as Kind)}>
              {k}
            </button>
          ))}
        </fieldset>
        <label>
          <span>What is being recalled</span>
          <textarea rows={2} value={what} onChange={(e) => setWhat(e.target.value)} />
        </label>
        <label>
          <span>Why</span>
          <textarea rows={3} value={why} onChange={(e) => setWhy(e.target.value)} />
        </label>
      </div>
      <div className="verdict" aria-live="polite">
        <p className="big">{out ? odds(out.chance) : "Waiting"}</p>
        <p>
          {out
            ? `chance the FDA calls it dangerous. ${grave ? "It mentions a death or serious injury, so read it now, whatever the score." : out.chance > 0.5 ? "Read it now." : out.chance > 0.12 ? "Read it today." : "It can wait its turn, but a person should still see it."}`
            : "Write a reason to see a result."}
        </p>
        {out && <Words text={`${why} ${what}`} pull={out.pull} />}
      </div>
    </section>
  );
}

/** Marks the words that moved the answer most, and says which way in more than color. */
function Words({ text, pull }: { text: string; pull: Record<string, number> }) {
  const seen = new Set<string>();
  const list = (text.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? [])
    .filter((w) => pull[w] && !seen.has(w) && seen.add(w))
    .map((w) => [w, pull[w]] as const)
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]))
    .slice(0, 8);
  const up = list.filter((x) => x[1] > 0);
  const down = list.filter((x) => x[1] < 0);
  if (!list.length) return null;
  return (
    <dl>
      {up.length > 0 && (
        <div>
          <dt>Words that raised it</dt>
          <dd>{up.map((x) => x[0]).join(", ")}</dd>
        </div>
      )}
      {down.length > 0 && (
        <div>
          <dt>Words that lowered it</dt>
          <dd>{down.map((x) => x[0]).join(", ")}</dd>
        </div>
      )}
    </dl>
  );
}

createRoot(document.getElementById("root") as HTMLElement).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
