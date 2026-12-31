import { useEffect, useId, useRef, useState } from 'react';
import { Buildings, CaretDown, Crane, HandCoins, Handshake, House, Key, PenNib, Scales, SealCheck, Stamp, ThumbsUp, WarningCircle, type Icon } from '@phosphor-icons/react';
import { DEFAULT_PARAMS, LOTS, type LotId, type NumberKey, type Params } from './assumptions';
import { Assumptions, type LiveResult } from './Assumptions';
import {
  apartmentValue,
  areaForOneApartment,
  cashDeal,
  combinationDeal,
  landOf,
  moneySplit,
  parseArea,
  quotaApartments,
  servicesDeal,
  stagesOf,
  type Combination,
  type Deal,
  type DealId,
  type Flow,
  type FlowKind,
  type Services,
  type Stage,
  type StageId,
} from './calc';
import { formatMoney, formatMoneyExact, formatNumber, formatShort } from './format';
import { readParams, type Typed } from './params';
import { Slider } from './Slider';
import { DealScene, HeroScene, Houses, MoneyBar, RightsSplit, Tower, type Share } from './visuals';

const PRESETS = [83.5, 167, 334, 500];
const REPO_URL = 'https://github.com/avishayil/compound-13-simulator';
const PLAN_URL = 'https://mavat.iplan.gov.il/SV4/1/3005361928/310';
const pct = (x: number) => `${formatNumber(x)}%`;

const OPTIONS: { id: DealId; title: string; icon: Icon; short: string; meaning: string[]; pros: string; cons: string }[] = [
  {
    id: 'combination',
    title: 'קומבינציה',
    icon: Handshake,
    short: 'מחליפים קרקע בדירה. היזם בונה, ואתם מקבלים חלק מהדירות.',
    meaning: [
      'אתם נותנים את הקרקע. היזם נותן את הכסף ובונה.',
      'כשהבניין מוכן מתחלקים בדירות: חלק שלכם וחלק שלו.',
    ],
    pros: 'מקבלים דירה בלי לשלם על הבנייה.',
    cons: 'צריך לשלם מסים עוד לפני שמקבלים את הדירה.',
  },
  {
    id: 'cash',
    title: 'מזומן',
    icon: HandCoins,
    short: 'מוכרים את הקרקע ומקבלים כסף. בלי דירה.',
    meaning: ['היזם קונה מכם את הקרקע ומשלם לכם כסף.', 'מכאן הקרקע שלו, ומה שהוא בונה עליה כבר לא קשור אליכם.'],
    pros: 'הכי פשוט. לא מחכים שהבניין ייבנה.',
    cons: 'לא תהיה לכם דירה. את המסים משלמים עוד לפני שהכסף מגיע.',
  },
  {
    id: 'services',
    title: 'שירותי בנייה',
    icon: Buildings,
    short: 'הקרקע נשארת שלכם, ואתם משלמים ליזם שיבנה לכם עליה דירות.',
    meaning: ['היזם עובד בשבילכם: הוא בונה, ואתם משלמים לו על העבודה.', 'משלמים בכמה תשלומים לאורך הבנייה. בסוף הדירות שלכם.'],
    pros: 'מקבלים הכי הרבה דירות על אותה קרקע.',
    cons: 'צריך הרבה כסף כדי לשלם על הבנייה, והיזם צריך להסכים.',
  },
];

const FLOW_LABEL: Record<FlowKind, string> = {
  sale: 'הכסף שהיזם משלם על הקרקע',
  sale_costs: 'עורך דין והוצאות מכירה',
  levy: 'תשלום לעירייה (היטל השבחה)',
  capital_gains: 'מס למדינה על הרווח (מס שבח)',
  services_vat: 'מע״מ על הבנייה',
  construction: 'תשלום ליזם על הבנייה',
};

/** How the capital-gains tax was worked out, in one sentence the user can check. */
function gainsNote({ gains, id }: Deal, p: Params): string {
  if (!gains) return '';
  const what = { combination: 'שווי הבנייה שתקבלו מהיזם', cash: 'מחיר המכירה', services: 'המחיר של הקרקע שמכרתם' }[id];
  const less = [
    gains.costs > 0 && `הוצאות המכירה (${formatMoney(gains.costs)})`,
    gains.levy > 0 && `היטל ההשבחה (${formatMoney(gains.levy)})`,
    gains.purchase > 0 && `מה ששילמתם על הקרקע, אחרי עליית המדד (${formatMoney(gains.purchase)})`,
  ].filter(Boolean);
  return `${pct(p.gainsRate)} מהרווח, רק על הקרקע שעוברת ליזם. ${what} (${formatMoney(gains.consideration)})${less.length ? `, פחות ${less.join(', פחות ')}` : ''} = רווח של ${formatMoney(gains.gain)}.`;
}

function flowNote(kind: FlowKind, deal: Deal, p: Params): string {
  switch (kind) {
    case 'sale':
      return `${formatMoneyExact(p.landPrice)} לכל מ״ר קרקע${p.landPrice === DEFAULT_PARAMS.landPrice ? ', לפי שמאי התכנית' : ''}. זו לא הצעה של יזם.`;
    case 'sale_costs':
      return `${pct(p.saleCosts)} ממחיר המכירה.`;
    case 'levy':
      return `התכנית החדשה מעלה את שווי הקרקע, והעירייה לוקחת חלק מהעלייה. הערכה: ${formatMoneyExact(p.levyPerSqm)} לכל מ״ר קרקע.${deal.id === 'cash' ? '' : ' על החלק שנמכר ליזם משלמים בחתימה, ועל השאר כשמקבלים אישור לבנות.'}`;
    case 'capital_gains':
      return gainsNote(deal, p);
    case 'services_vat':
      return `${pct(p.vat)}. היזם בונה לכם דירה, ועל עבודת הבנייה יש מע״מ.`;
    case 'construction':
      return `${formatMoneyExact(p.buildCost)} למ״ר, ועוד רווח ליזם ומע״מ. לקחנו בחשבון שהמחירים יעלו כל שנה ב-${pct(p.indexation)}.`;
  }
}

const STAGE: Record<StageId, { title: string; icon: Icon }> = {
  signing: { title: 'חותמים עם היזם', icon: PenNib },
  approval: { title: 'התכנית לשכונה מאושרת', icon: SealCheck },
  developer_payment: { title: 'היזם משלם על הקרקע', icon: HandCoins },
  permit: { title: 'מקבלים אישור לבנות (היתר בנייה)', icon: Stamp },
  building: { title: 'הבניין נבנה', icon: Crane },
  delivery: { title: 'מקבלים את הדירות', icon: Key },
};

const years = (months: number) => (Math.round((months / 12) * 10) / 10).toLocaleString('he-IL');

function whenText(months: number): string {
  const special: Record<number, string> = { 0: 'היום', 1: 'בעוד כחודש', 6: 'בעוד כחצי שנה', 12: 'בעוד כשנה', 18: 'בעוד כשנה וחצי', 24: 'בעוד כשנתיים' };
  return special[months] ?? (months < 12 ? `בעוד כ-${months} חודשים` : `בעוד כ-${years(months)} שנים`);
}

/** "92% מדירה", "דירה אחת", "2 דירות ועוד 64% מדירה": no decimals of an apartment. */
function apartmentsText(n: number): string {
  const hundredths = Math.round(n * 100);
  const whole = Math.floor(hundredths / 100);
  const part = hundredths % 100;
  const homes = whole === 1 ? 'דירה אחת' : `${whole.toLocaleString('he-IL')} דירות`;
  if (whole === 0) return part === 0 ? 'פחות מ-1% מדירה' : `${part}% מדירה`;
  return part === 0 ? homes : `${homes} ועוד ${part}% מדירה`;
}

/** The Hebrew prefix takes a hyphen before a digit only. */
const to = (text: string) => (/^\d/.test(text) ? `ל-${text}` : `ל${text}`);

/** Adds up payments of the same kind, in the order they first appear. */
function byKind(flows: Flow[], direction: Flow['direction']): { kind: FlowKind; amount: number }[] {
  const sums = new Map<FlowKind, number>();
  for (const f of flows) if (f.direction === direction) sums.set(f.kind, (sums.get(f.kind) ?? 0) + f.amount);
  return [...sums].map(([kind, amount]) => ({ kind, amount }));
}

function Totals({ deal, params }: { deal: Deal; params: Params }) {
  const income = byKind(deal.flows, 'in');
  const costs = byKind(deal.flows, 'out');
  return (
    <>
      <div className="columns">
        <section className="column">
          <h3>מה מקבלים</h3>
          <dl>
            {deal.apartments > 0 && (
              <div className="line">
                <dt>
                  {apartmentsText(deal.apartments)}
                  <small>
                    דירה של {formatNumber(params.apartmentSqm)} מ״ר שווה כ-{formatShort(apartmentValue(params))}, במחירים של היום.
                  </small>
                </dt>
                <dd>{formatMoney(deal.apartmentsValue)}</dd>
              </div>
            )}
            {income.map(({ kind, amount }) => (
              <div className="line" key={kind}>
                <dt>
                  {FLOW_LABEL[kind]}
                  <small>{flowNote(kind, deal, params)}</small>
                </dt>
                <dd>{formatMoney(amount)}</dd>
              </div>
            ))}
          </dl>
        </section>
        <section className="column">
          <h3>מה משלמים</h3>
          <dl>
            {costs.map(({ kind, amount }) => (
              <div className="line" key={kind}>
                <dt>
                  {FLOW_LABEL[kind]}
                  <small>{flowNote(kind, deal, params)}</small>
                </dt>
                <dd>{formatMoney(amount)}</dd>
              </div>
            ))}
            <div className="line line-total">
              <dt>סך הכול</dt>
              <dd>{formatMoney(deal.paid)}</dd>
            </div>
          </dl>
        </section>
      </div>
      <p className="bottom-line" data-testid="bottom-line">
        <span>
          <strong>השורה התחתונה</strong>
          <small>{deal.apartments > 0 ? 'שווי הדירות והכסף שתקבלו, פחות כל מה שתשלמו' : 'הכסף שנשאר לכם אחרי הכול'}</small>
        </span>
        <strong className="bottom-amount">{formatMoney(deal.bottomLine)}</strong>
      </p>
    </>
  );
}

/** The levy is paid in two parts when only some of the land is sold: on that part, and on the rest. */
function stageLabel(kind: FlowKind, deal: Deal, stage: Stage['id']): string {
  const split = kind === 'levy' && new Set(deal.flows.filter((f) => f.kind === 'levy').map((f) => f.month)).size > 1;
  if (!split) return FLOW_LABEL[kind];
  return `${FLOW_LABEL[kind]} ${stage === 'permit' ? 'על הקרקע שנשארת שלכם' : 'על הקרקע שנמכרת'}`;
}

function Timeline({ deal, params, completion }: { deal: Deal; params: Params; completion?: Combination['completion'] }) {
  const stages = stagesOf(deal, params).map((s) => ({ ...s, income: byKind(s.flows, 'in'), costs: byKind(s.flows, 'out') }));
  // One scale for every bar, so a longer bar is always a bigger payment.
  const largest = Math.max(1, ...stages.flatMap((s) => [...s.income, ...s.costs].map((f) => f.amount)));
  const row = (kind: FlowKind, amount: number, direction: Flow['direction'], stage: Stage['id']) => (
    <span className={`payment payment-${direction}`} key={direction + kind}>
      <span className="payment-text">
        {direction === 'in' ? 'מקבלים' : 'משלמים'} <b>{formatMoney(amount)}</b> · {stageLabel(kind, deal, stage)}
      </span>
      <span className="payment-bar" aria-hidden="true">
        <span style={{ width: `${Math.max(1.5, (amount / largest) * 100)}%` }} />
      </span>
    </span>
  );
  return (
    <section className="block">
      <h3>מתי זה קורה</h3>
      <p className="legend" aria-hidden="true">
        <span>
          <i className="key key-in" /> מקבלים
        </span>
        <span>
          <i className="key key-out" /> משלמים
        </span>
      </p>
      <ol className="timeline">
        {stages.map((s) => {
          const StageIcon = STAGE[s.id].icon;
          return (
            <li key={s.id}>
              <span className="stage-icon" aria-hidden="true">
                <StageIcon size={22} weight="duotone" />
              </span>
              <span className="when">{s.id === 'building' ? `בין ${years(params.permitYears * 12)} ל-${years(params.deliveryYears * 12)} שנים` : whenText(s.month)}</span>
              <strong>{STAGE[s.id].title}</strong>
              {s.flows.length === 0 && s.id !== 'delivery' && <span className="stage-line">אין תשלום בשלב הזה</span>}
              {s.income.map((f) => row(f.kind, f.amount, 'in', s.id))}
              {s.costs.map((f) => row(f.kind, f.amount, 'out', s.id))}
              {s.id === 'delivery' && (
                <span className="stage-line stage-home">
                  <Houses count={deal.apartments} size={26} /> מקבלים {apartmentsText(deal.apartments)}
                </span>
              )}
              {s.id === 'delivery' && completion && (
                <span className="stage-line">
                  אם תבחרו להשלים {to(apartmentsText(completion.apartments))}: משלמים ליזם עוד {formatMoney(completion.cost)}
                </span>
              )}
            </li>
          );
        })}
      </ol>
    </section>
  );
}

/** What becomes of the apartments that can be built on the land. */
function sharesOf(deal: Deal, rights: number): Share[] {
  const others = rights - deal.apartments;
  const shares: Share[] = [];
  if (deal.apartments > 0) shares.push({ tone: 'mine', title: 'שלכם', count: deal.apartments, text: apartmentsText(deal.apartments) });
  if (others > 1e-6) {
    const text = { combination: 'זה התשלום שלו על הבנייה', cash: 'הוא קנה מכם את כל הקרקע', services: 'הוא קונה מכם את מה שנשאר' }[deal.id];
    shares.push({ tone: 'dev', title: 'של היזם', count: others, text: `${apartmentsText(others)}. ${text}` });
  }
  return shares;
}

function CombinationNotes({ deal }: { deal: Combination }) {
  return (
    <>
      {deal.completion && (
        <section className="block note">
          <h3>
            <House size={22} weight="duotone" aria-hidden="true" /> איך מגיעים {to(apartmentsText(deal.completion.apartments))}?
          </h3>
          <p>
            משלמים ליזם על החלק שחסר: <strong>בערך {formatMoney(deal.completion.cost)}</strong>, בתשלום אחד, כשמקבלים את הדירה.
          </p>
          <p>אם לא משלימים, הדירה משותפת לכם ולאנשים אחרים, וקשה יותר למכור את החלק שלכם.</p>
        </section>
      )}
    </>
  );
}

function ServicesNotes({ deal, params }: { deal: Services; params: Params }) {
  const { units } = LOTS[params.lot];
  const quota = quotaApartments(params);
  return (
    <>
      <section className="block note note-strong" id="reality" data-testid="reality">
        <h3>
          <Scales size={22} weight="duotone" aria-hidden="true" /> ומה יקרה במציאות?
        </h3>
        <p>
          <strong>{apartmentsText(deal.apartments)} — זה הכי הרבה שאפשר לבנות על הקרקע שלכם. סביר שהיזם יסכים לפחות.</strong>
        </p>
        <div className="reality">
          <Tower cells={units} highlight={quota} label={`כ-${quota} מתוך ${units} דירות `} note="לכל בעלי הקרקע ביחד" />
          <dl className="versus">
            <div>
              <dt>הכי הרבה שאפשר</dt>
              <dd>
                <Houses count={deal.apartments} />
                {apartmentsText(deal.apartments)}
              </dd>
            </div>
            <div>
              <dt>אם כל בעלי הקרקע מתחלקים שווה בשווה</dt>
              <dd>
                <Houses count={deal.equalQuotaShare} />
                בערך {apartmentsText(deal.equalQuotaShare)}
              </dd>
            </div>
          </dl>
        </div>
        <ul>
          <li>היזם מרוויח יותר מדירות שהוא מוכר בעצמו. לכן הוא יסכים לבנות ככה רק חלק קטן מהבניין.</li>
          <li>אנחנו מעריכים שזה יהיה בערך {pct(params.servicesQuota)} מהדירות, והן יתחלקו בין כל בעלי הקרקע.</li>
          <li>על שאר הקרקע שלכם הוא כנראה יציע קומבינציה או מזומן.</li>
        </ul>
        <p>זו הערכה שלנו. אף יזם עוד לא התחייב לזה.</p>
      </section>
    </>
  );
}

function dealOf(id: DealId, area: number, params: Params): Combination | Services | Deal | null {
  return { combination: combinationDeal, cash: cashDeal, services: servicesDeal }[id](area, params);
}

function headlineOf(deal: Deal): string {
  if (deal.apartments > 0) return deal.id === 'services' ? `עד ${apartmentsText(deal.apartments)}` : apartmentsText(deal.apartments);
  return deal.bottomLine > 500 ? `כ-${formatShort(deal.bottomLine)} ביד` : 'לא נשאר כסף';
}

/** The result in one line, kept in view while the assumptions are changed. */
function liveOf(id: DealId, area: number, params: Params): LiveResult {
  const deal = dealOf(id, area, params);
  const { title } = OPTIONS.find((o) => o.id === id)!;
  if (!deal) return { title, headline: 'אין מספיק קרקע לדירה שלמה', left: '' };
  const left = deal.apartments === 0 ? '' : deal.bottomLine >= 0 ? `נשאר לכם ${formatShort(deal.bottomLine)}` : `חסרים ${formatShort(-deal.bottomLine)}`;
  return { title, headline: headlineOf(deal), left };
}

function Result({ id, area, params, changed }: { id: DealId; area: number; params: Params; changed: boolean }) {
  const { rights } = landOf(area, params);
  const option = OPTIONS.find((o) => o.id === id)!;
  const combination = id === 'combination' ? combinationDeal(area, params) : null;
  const services = id === 'services' ? servicesDeal(area, params) : null;
  const deal = combination ?? services ?? (id === 'cash' ? cashDeal(area, params) : null);

  if (!deal) {
    return (
      <section className="card result" aria-labelledby="result-title">
        <h2 id="result-title">{option.title}: אין מספיק קרקע לדירה שלמה</h2>
        <p>
          כדי לבנות דירה שלמה של {formatNumber(params.apartmentSqm)} מ״ר צריך לפחות {formatNumber(Math.ceil(areaForOneApartment(params)))} מ״ר קרקע. הקרקע שלכם מספיקה {to(apartmentsText(rights))}.
        </p>
        <p>אפשר להתחבר עם בעלי קרקע אחרים, או לבדוק למעלה קומבינציה או מזומן.</p>
      </section>
    );
  }
  return (
    <section className="card result" aria-labelledby="result-title">
      <div className="result-head">
        <div>
          <h2 id="result-title">{option.title}: מה תקבלו</h2>
          <p className="headline" data-testid="headline">
            {headlineOf(deal)}
          </p>
        </div>
        <DealScene id={id} />
      </div>
      {services && <ServicesReality />}
      {id === 'cash' && <p className="reality-line">{params.landPrice === DEFAULT_PARAMS.landPrice ? 'לפי השווי שקבע שמאי התכנית.' : 'לפי המחיר שבחרתם.'} ההצעה שתקבלו מיזם יכולה להיות גבוהה או נמוכה יותר.</p>}
      <section className="block meaning">
        <h3>מה זה אומר?</h3>
        {option.meaning.map((m) => (
          <p key={m}>{m}</p>
        ))}
        <ul>
          <li>
            <ThumbsUp size={22} weight="duotone" className="pro" aria-hidden="true" />
            <span>
              <strong>היתרון:</strong> {option.pros}
            </span>
          </li>
          <li>
            <WarningCircle size={22} weight="duotone" className="con" aria-hidden="true" />
            <span>
              <strong>החיסרון:</strong> {option.cons}
            </span>
          </li>
        </ul>
      </section>
      <section className="block">
        <h3>מי מקבל את הדירות?</h3>
        <p className="lead">על הקרקע שלכם אפשר לבנות בערך {apartmentsText(rights)}. ככה זה מתחלק:</p>
        <RightsSplit shares={sharesOf(deal, rights)} />
      </section>
      <section className="block">
        <h3>לאן הולך הכסף?</h3>
        <MoneyBar split={moneySplit(deal)} />
      </section>
      {combination && <CombinationNotes deal={combination} />}
      {services && <ServicesNotes deal={services} params={params} />}
      {changed && (
        <p className="changed-note" role="status">
          התוצאה לפי המספרים ששיניתם ב״על מה מבוסס החישוב?״.
        </p>
      )}
      <Timeline deal={deal} params={params} completion={combination?.completion} />
      <details className="breakdown">
        <summary>
          כל המספרים, שורה אחר שורה
          <CaretDown size={20} aria-hidden="true" />
        </summary>
        <Totals deal={deal} params={params} />
      </details>
    </section>
  );
}

/** Said next to the headline, so the maximum is never read as a promise. */
function ServicesReality() {
  return (
    <p className="reality-line">
      זה הכי הרבה שאפשר. <a href="#reality">סביר שהיזם יסכים לפחות. למה?</a>
    </p>
  );
}

export default function App() {
  const [areaText, setAreaText] = useState('167');
  const [chosen, setChosen] = useState<DealId | null>(null);
  const inputId = useId();
  const errorId = useId();
  const [typed, setTyped] = useState<Typed>({});
  const [lot, setLot] = useState<LotId>(DEFAULT_PARAMS.lot);
  const { params, errors, changed } = readParams(typed, lot);
  const change = (changes: Partial<Record<NumberKey, string | null>>) =>
    setTyped((before) => {
      const next = { ...before };
      for (const [key, text] of Object.entries(changes) as [NumberKey, string | null][]) {
        if (text === null) delete next[key];
        else next[key] = text;
      }
      return next;
    });
  const reset = () => {
    setTyped({});
    setLot(DEFAULT_PARAMS.lot);
  };
  const { area, error } = parseArea(areaText, lot);
  const rights = area === null ? 0 : landOf(area, params).rights;
  // On a phone the result opens below the cards: a tap brings it into view (the keyboard never moves the page).
  const byTouch = useRef(false);
  const resultRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!chosen || !byTouch.current || !window.matchMedia('(max-width: 760px)').matches) return;
    byTouch.current = false;
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    resultRef.current?.scrollIntoView({ behavior: calm ? 'auto' : 'smooth', block: 'start' });
  }, [chosen]);

  return (
    <div className="app">
      <header>
        <HeroScene />
        <h1>מה אפשר לקבל על הקרקע שלכם?</h1>
        <p>מתחם 13, חדרה · גוש 10027 חלקה 33</p>
      </header>

      <main>
        <section className="card">
          <h2>
            <span className="step" aria-hidden="true">
              1
            </span>
            <label htmlFor={inputId}>כמה מ״ר קרקע יש לכם?</label>
          </h2>
          <div className="area-row">
            <div className="area-input">
              <input
                id={inputId}
                inputMode="decimal"
                autoComplete="off"
                value={areaText}
                onChange={(e) => setAreaText(e.target.value)}
                aria-invalid={error !== null || undefined}
                aria-describedby={error ? errorId : undefined}
              />
              <span aria-hidden="true">מ״ר</span>
            </div>
            <div className="chips" role="group" aria-label="שטחים נפוצים">
              {PRESETS.map((v) => (
                <button key={v} type="button" aria-pressed={area === v} onClick={() => setAreaText(String(v))}>
                  {v}
                </button>
              ))}
            </div>
          </div>
          <Slider label="כמה מ״ר קרקע, סליידר" value={area ?? 0} text={`${area ?? 0} מ״ר`} range={[20, 1000, 1]} onChange={(x) => setAreaText(String(x))} />
          {error ? (
            <p className="error" id={errorId} role="alert">
              {error}
            </p>
          ) : (
            <div className="rights">
            <Tower
              cells={LOTS[lot].units}
              highlight={rights}
              label={`החלק שלכם בבניין: ${apartmentsText(rights)}`}
              note="איור בלבד, לא מיקום של דירה אמיתית"
            />
            <p>
              על הקרקע שלכם אפשר לבנות בערך <strong>{apartmentsText(rights)}</strong>. לא כולן יהיו שלכם: זה תלוי במה שתסכמו עם היזם.
            </p>
            </div>
          )}
          <p className="hint">לא בטוחים? המספר כתוב בחוזה הקנייה או במסמך הרישום של הקרקע (נסח טאבו).</p>
        </section>

        <section className="card">
          <fieldset>
            <legend>
              <span className="step" aria-hidden="true">
                2
              </span>
              מה תרצו לעשות עם הקרקע?
            </legend>
            <p className="lead">יזם הוא חברה שבונה בניינים ומוכרת דירות. אלה שלוש הדרכים לעשות איתו עסקה:</p>
            <div className="options">
              {OPTIONS.map(({ id, title, icon: Icon, short }) => (
                <label key={id} className={`option ${chosen === id ? 'option-on' : ''}`} onPointerDown={() => (byTouch.current = true)} onKeyDown={() => (byTouch.current = false)}>
                  <DealScene id={id} />
                  <span className="option-title">
                    <Icon size={30} weight="duotone" aria-hidden="true" />
                    {title}
                    <input type="radio" name="deal" value={id} checked={chosen === id} onChange={() => setChosen(id)} />
                  </span>
                  <span>{short}</span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        <div ref={resultRef}>{chosen && area !== null && <Result id={chosen} area={area} params={params} changed={changed} />}</div>
        <Assumptions
          typed={typed}
          errors={errors}
          params={params}
          area={area ?? 167}
          changed={changed}
          live={chosen && area !== null ? liveOf(chosen, area, params) : null}
          onChange={change}
          onLot={setLot}
          onReset={reset}
        />
      </main>

      <footer>
        <p>
          <strong>אלה הערכות בלבד.</strong> זו לא שומה ולא ייעוץ משפטי, ייעוץ מס או ייעוץ השקעות, והחישוב עוד לא נבדק ע״י אנשי מקצוע. התכנית עוד לא אושרה סופית. לפני שמחליטים, התייעצו עם
          עורך דין, שמאי ויועץ מס.
        </p>
        <p>
          הכול מחושב בדפדפן שלכם. שום נתון לא נשמר ולא נשלח. ·{' '}
          <a href={PLAN_URL} target="_blank" rel="noreferrer">
            התכנית באתר מבא״ת
          </a>
        </p>
        <p>
          נבנה על ידי{' '}
          <a href="https://avishay.co.il" target="_blank" rel="noopener noreferrer">
            אבישי בר (<span lang="en">Avishay Bar</span>)
          </a>{' '}
          · © 2026 כל הזכויות שמורות ·{' '}
          <a href={REPO_URL} target="_blank" rel="noopener noreferrer">
            הקוד והרישיון
          </a>{' '}
          · <span dir="ltr">build {__BUILD_VERSION__}</span>
        </p>
      </footer>
    </div>
  );
}
