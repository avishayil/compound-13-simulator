import { useId, useState } from 'react';
import { Bank, Buildings, CaretDown, HandCoins, Handshake, House, Info, Scales } from '@phosphor-icons/react';
import { A } from './assumptions';
import {
  APARTMENT_VALUE,
  AREA_FOR_ONE_APARTMENT,
  cashDeal,
  combinationDeal,
  landOf,
  parseArea,
  QUOTA_APARTMENTS,
  servicesDeal,
  stagesOf,
  type Combination,
  type Deal,
  type DealId,
  type Flow,
  type FlowKind,
  type Services,
  type Stage,
} from './calc';
import { formatMoney, formatNumber, formatShort } from './format';

const PRESETS = [83.5, 167, 334, 500];
const REPO_URL = 'https://github.com/avishayil/compound-13-simulator';
const PLAN_URL = 'https://mavat.iplan.gov.il/SV4/1/3005361928/310';
const pct = (x: number) => `${formatNumber(x * 100)}%`;

const OPTIONS: { id: DealId; title: string; icon: typeof House; short: string; pros: string; cons: string }[] = [
  {
    id: 'combination',
    title: 'קומבינציה',
    icon: Handshake,
    short: 'נותנים ליזם את הקרקע, והוא בונה ונותן לכם חלק מהדירות. על הבנייה לא משלמים.',
    pros: 'מקבלים דירה בלי לשלם על הבנייה.',
    cons: 'המסים מגיעים לפני שיש דירה, וצריך כסף כדי לשלם אותם.',
  },
  {
    id: 'cash',
    title: 'מזומן',
    icon: HandCoins,
    short: 'מוכרים את הקרקע ליזם ומקבלים כסף. לא מקבלים דירה.',
    pros: 'הכי פשוט: מקבלים כסף, בלי לחכות לבנייה ובלי לשלם עליה.',
    cons: 'מוותרים על הדירה, ומשלמים מס שבח עוד לפני שהיזם משלם.',
  },
  {
    id: 'services',
    title: 'שירותי בנייה',
    icon: Buildings,
    short: 'הקרקע נשארת שלכם, ואתם משלמים ליזם כדי שיבנה עליה דירות בשבילכם.',
    pros: 'מקבלים הכי הרבה דירות על אותה קרקע.',
    cons: 'צריך הרבה כסף לאורך הבנייה, והיזם צריך להסכים.',
  },
];

const FLOW_LABEL: Record<FlowKind, string> = {
  sale: 'כסף מהיזם על הקרקע',
  sale_costs: 'עורך דין והוצאות מכירה',
  levy: 'היטל השבחה',
  capital_gains: 'מס שבח',
  services_vat: 'מע״מ על הבנייה',
  construction: 'תשלום ליזם על הבנייה',
};

function flowNote(kind: FlowKind, deal: DealId): string {
  switch (kind) {
    case 'sale':
      return `${formatMoneyExact(A.developerPricePerSqm)} לכל מ״ר קרקע. זה מחיר לדוגמה, לא הצעה של יזם.`;
    case 'sale_costs':
      return `${pct(A.saleCostRate)} ממחיר המכירה.`;
    case 'levy':
      return `תשלום לעירייה: ${pct(A.tax.levy)} מהעלייה בשווי הקרקע בזכות התכנית.`;
    case 'capital_gains':
      return deal === 'combination'
        ? `${pct(A.tax.capitalGains)} מהרווח, רק על החלק שנותנים ליזם. מחושב לפי שווי הבנייה שתקבלו, אחרי ניכוי היטל ההשבחה.`
        : `${pct(A.tax.capitalGains)} מהרווח${deal === 'services' ? ', רק על הקרקע שנמכרת' : ''}, אחרי ניכוי היטל ההשבחה וההוצאות.`;
    case 'services_vat':
      return `${pct(A.tax.vat)}. מבחינת המס, הבנייה של הדירה שלכם היא שירות שקיבלתם מהיזם.`;
    case 'construction':
      return `${formatMoneyExact(A.construction.costPerSqm)} למ״ר, ועוד ${pct(A.construction.developerProfit)} רווח ליזם ומע״מ. כולל עליית מחירים של ${pct(A.construction.annualIndexation)} בשנה.`;
  }
}

/** Assumptions are shown as they are; only results are rounded. */
function formatMoneyExact(x: number) {
  return `₪${x.toLocaleString('he-IL')}`;
}

const STAGE: Record<Stage['id'], { title: string; when: string }> = {
  signing: { title: 'חותמים עם היזם', when: 'היום' },
  approval: { title: 'התכנית מאושרת', when: 'בעוד כחצי שנה' },
  developer_payment: { title: 'היזם משלם על הקרקע', when: 'בעוד כשנתיים' },
  permit: { title: 'היתר בנייה', when: 'בעוד כ-3 שנים' },
  building: { title: 'במהלך הבנייה', when: 'בין 3 ל-5 שנים' },
  delivery: { title: 'מקבלים את הדירות', when: 'בעוד כ-5 שנים' },
};

function apartmentsText(n: number): string {
  if (Number.isInteger(n)) return n === 1 ? 'דירה אחת' : `${n.toLocaleString('he-IL')} דירות`;
  return n < 1 ? `${formatNumber(n)} מדירה` : `${formatNumber(n)} דירות`;
}

/** Adds up payments of the same kind, in the order they first appear. */
function byKind(flows: Flow[], direction: Flow['direction']): { kind: FlowKind; amount: number }[] {
  const sums = new Map<FlowKind, number>();
  for (const f of flows) if (f.direction === direction) sums.set(f.kind, (sums.get(f.kind) ?? 0) + f.amount);
  return [...sums].map(([kind, amount]) => ({ kind, amount }));
}

function Houses({ count }: { count: number }) {
  if (count <= 0 || count > 12) return null;
  const whole = Math.floor(count + 1e-9);
  const part = count - whole;
  return (
    <div className="houses" aria-hidden="true">
      {Array.from({ length: whole }, (_, i) => (
        <House key={i} size={44} weight="fill" />
      ))}
      {part > 1e-6 && (
        <span className="house-part">
          <House size={44} weight="regular" />
          <span style={{ height: `${part * 100}%` }}>
            <House size={44} weight="fill" />
          </span>
        </span>
      )}
    </div>
  );
}

function Totals({ deal }: { deal: Deal }) {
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
                    דירה של {A.apartment.sizeSqm} מ״ר שווה כ-{formatShort(APARTMENT_VALUE)}, במחירים של היום.
                  </small>
                </dt>
                <dd>{formatMoney(deal.apartmentsValue)}</dd>
              </div>
            )}
            {income.map(({ kind, amount }) => (
              <div className="line" key={kind}>
                <dt>
                  {FLOW_LABEL[kind]}
                  <small>{flowNote(kind, deal.id)}</small>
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
                  <small>{flowNote(kind, deal.id)}</small>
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

/** In construction services the levy is paid in two parts: on the land sold, and on the land built on. */
function stageLabel(kind: FlowKind, deal: Deal, stage: Stage['id']): string {
  const split = kind === 'levy' && new Set(deal.flows.filter((f) => f.kind === 'levy').map((f) => f.month)).size > 1;
  if (!split) return FLOW_LABEL[kind];
  return `${FLOW_LABEL[kind]} ${stage === 'permit' ? 'על הקרקע שבונים עליה' : 'על הקרקע שנמכרת'}`;
}

function Timeline({ deal, completion }: { deal: Deal; completion?: Combination['completion'] }) {
  return (
    <section className="block">
      <h3>מתי זה קורה</h3>
      <ol className="timeline">
        {stagesOf(deal).map((s) => (
          <li key={s.id}>
            <span className="when">{STAGE[s.id].when}</span>
            <strong>{STAGE[s.id].title}</strong>
            {s.flows.length === 0 && s.id !== 'delivery' && <span className="stage-line">אין תשלום בשלב הזה</span>}
            {byKind(s.flows, 'in').map((f) => (
              <span className="stage-line money-in" key={f.kind}>
                מקבלים {formatMoney(f.amount)} · {FLOW_LABEL[f.kind]}
              </span>
            ))}
            {byKind(s.flows, 'out').map((f) => (
              <span className="stage-line" key={f.kind}>
                משלמים {formatMoney(f.amount)} · {stageLabel(f.kind, deal, s.id)}
              </span>
            ))}
            {s.id === 'delivery' && <span className="stage-line money-in">מקבלים {apartmentsText(deal.apartments)}</span>}
            {s.id === 'delivery' && completion && (
              <span className="stage-line">
                אם תבחרו להשלים ל{apartmentsText(completion.apartments)}: משלמים ליזם עוד {formatMoney(completion.cost)}
              </span>
            )}
          </li>
        ))}
      </ol>
    </section>
  );
}

function CombinationNotes({ deal }: { deal: Combination }) {
  return (
    <>
      {deal.completion && (
        <section className="block note">
          <h3>
            <House size={22} weight="duotone" aria-hidden="true" /> איך מגיעים ל{apartmentsText(deal.completion.apartments)}?
          </h3>
          <p>
            משלמים ליזם על החלק שחסר: <strong>כ-{formatMoney(deal.completion.cost)}</strong>, לפי מחיר השוק, בתשלום אחד במסירה. אתם מקבלים דירה ששווה יותר באותו סכום,
            ולכן השורה התחתונה לא משתנה.
          </p>
          <p>בלי להשלים, נשארים שותפים בחלק מדירה. קשה למכור חלק כזה, והוא שווה בפועל פחות.</p>
        </section>
      )}
      <section className="block note">
        <h3>
          <Info size={22} weight="duotone" aria-hidden="true" /> מה חשוב לדעת
        </h3>
        <p>
          הנחנו שתקבלו {pct(A.combinationShare)} מהדירות שאפשר לבנות על הזכויות שלכם, ושכל המסים עליכם (״עסקת ברוטו״). יש יזמים שמשלמים חלק מהמסים, ובתמורה נותנים אחוז נמוך יותר.
        </p>
      </section>
    </>
  );
}

function ServicesNotes({ deal, rights }: { deal: Services; rights: number }) {
  return (
    <>
      <section className="block note note-strong" id="reality" data-testid="reality">
        <h3>
          <Scales size={22} weight="duotone" aria-hidden="true" /> ומה יקרה במציאות?
        </h3>
        <p>
          <strong>{apartmentsText(deal.apartments)} — זה המקסימום שהקרקע שלכם מאפשרת. סביר שהיזם יציע פחות.</strong>
        </p>
        <ul>
          <li>יזם מרוויח יותר מדירות שהוא מוכר בעצמו, ולכן הוא מעדיף קומבינציה.</li>
          <li>
            אנחנו מעריכים שיזם יקצה לשירותי בנייה רק כרבע מהבניין: בערך {QUOTA_APARTMENTS} מתוך {A.lot.units} דירות, לכל בעלי הקרקע יחד.
          </li>
          <li>
            אם הדירות האלה יתחלקו שווה בשווה לפי גודל הקרקע, החלק שלכם יהיה כ-{apartmentsText(deal.equalQuotaShare)}. מי שיסגור מוקדם או ינהל משא ומתן טוב יוכל לקבל יותר,
            ואחרים יקבלו פחות.
          </li>
          <li>על שאר הקרקע היזם כנראה יציע קומבינציה או מזומן.</li>
        </ul>
        <p>ההקצאה היא הערכה שלנו. אף יזם עוד לא התחייב אליה.</p>
      </section>
      <section className="block note">
        <h3>
          <Bank size={22} weight="duotone" aria-hidden="true" /> מה חשוב לדעת
        </h3>
        {deal.rightsSold > 1e-6 && (
          <p>
            הקרקע שלכם שווה {formatNumber(rights)} דירות. אחרי {apartmentsText(deal.apartments)} נשארות זכויות ל-{formatNumber(deal.rightsSold)} מדירה, והנחנו שתמכרו אותן ליזם.
          </p>
        )}
        <p>
          כדאי לשמור בצד עוד כ-{formatMoney(deal.reserve)} להפתעות בבנייה. זה לא תשלום: אם לא תצטרכו את הכסף, הוא נשאר אצלכם.
        </p>
      </section>
    </>
  );
}

function CashNotes() {
  return (
    <section className="block note">
      <h3>
        <Info size={22} weight="duotone" aria-hidden="true" /> מה חשוב לדעת
      </h3>
      <p>
        המחיר, {formatMoneyExact(A.developerPricePerSqm)} למ״ר, הוא רק דוגמה. אין כרגע הצעה כזו מיזם, והמחיר האמיתי יכול להיות גבוה או נמוך יותר. הנחנו שהיזם משלם רק אחרי שהתכנית מאושרת.
      </p>
      <p>שימו לב: מס השבח מגיע כבר בחתימה, לפני הכסף מהיזם. כדאי לבקש ממנו מקדמה שתכסה אותו.</p>
    </section>
  );
}

function Result({ id, area }: { id: DealId; area: number }) {
  const { rights } = landOf(area);
  const option = OPTIONS.find((o) => o.id === id)!;
  const combination = id === 'combination' ? combinationDeal(area) : null;
  const services = id === 'services' ? servicesDeal(area) : null;
  const deal = combination ?? services ?? (id === 'cash' ? cashDeal(area) : null);

  if (!deal) {
    return (
      <section className="card result" aria-labelledby="result-title">
        <h2 id="result-title">{option.title}: אין מספיק קרקע לדירה שלמה</h2>
        <p>
          כדי לבנות דירה שלמה של {A.apartment.sizeSqm} מ״ר צריך לפחות {formatNumber(Math.ceil(AREA_FOR_ONE_APARTMENT))} מ״ר קרקע. הזכויות שלכם מספיקות ל-{formatNumber(rights)} מדירה.
        </p>
        <p>אפשר להתחבר עם בעלי קרקע אחרים, לקנות מהם זכויות, או לבדוק למעלה קומבינציה או מזומן.</p>
      </section>
    );
  }
  return (
    <section className="card result" aria-labelledby="result-title">
      <div className="result-head">
        <div>
          <h2 id="result-title">{option.title}: מה תקבלו</h2>
          <p className="headline" data-testid="headline">
            {deal.apartments > 0 ? (services ? `עד ${apartmentsText(deal.apartments)}` : apartmentsText(deal.apartments)) : `כ-${formatShort(deal.bottomLine)} ביד`}
          </p>
        </div>
        <Houses count={deal.apartments} />
      </div>
      {services && <ServicesReality />}
      <Totals deal={deal} />
      {combination && <CombinationNotes deal={combination} />}
      {services && <ServicesNotes deal={services} rights={rights} />}
      {id === 'cash' && <CashNotes />}
      <Timeline deal={deal} completion={combination?.completion} />
    </section>
  );
}

/** Said next to the headline, so the maximum is never read as a promise. */
function ServicesReality() {
  return (
    <p className="reality-line">
      זה המקסימום שהקרקע מאפשרת. <a href="#reality">סביר שהיזם יציע פחות — הסבר למטה</a>
    </p>
  );
}

function Assumptions() {
  const c = A.construction;
  const rows: [string, string][] = [
    ['המגרש שלפיו חישבנו', `מגרש ${A.lot.id} (${A.lot.units} דירות). במגרשים 150 ו-153 המספרים קרובים, אבל לא זהים.`],
    ['גודל דירה ומחיר', `${A.apartment.sizeSqm} מ״ר, ${formatMoneyExact(A.apartment.pricePerSqm)} למ״ר`],
    ['אחוז קומבינציה', pct(A.combinationShare)],
    ['מחיר קרקע במזומן', `${formatMoneyExact(A.developerPricePerSqm)} למ״ר קרקע — דוגמה, לא הצעה`],
    ['עלות בנייה', `${formatMoneyExact(c.costPerSqm)} למ״ר, ועוד ${pct(c.developerProfit)} רווח ליזם ומע״מ ${pct(A.tax.vat)}`],
    ['דירות לשירותי בנייה', `כ-${pct(A.servicesQuota)} מהבניין`],
    ['היטל השבחה', `${pct(A.tax.levy)} מעליית השווי, לפי טבלאות ההקצאה`],
    ['מס שבח', `${pct(A.tax.capitalGains)} מהרווח. לא הורדנו את המחיר ששילמתם על הקרקע, ולכן המס האמיתי יכול להיות נמוך יותר. משלמים אותו כשחותמים עם היזם, רק על החלק שנמכר לו.`],
    ['מס רכישה', 'לא כלול בחישוב'],
    ['ריבית', 'לא כלולה. אם תצטרכו הלוואה, היא תעלה עוד כסף.'],
    ['עיגול', 'הסכומים מעוגלים לאלף שקלים, ולכן ייתכן הפרש קטן בסכומים.'],
    ['לוח זמנים', 'אישור התכנית בעוד כחצי שנה, היתר בעוד כ-3 שנים, מסירה בעוד כ-5 שנים'],
  ];
  return (
    <details className="card assumptions">
      <summary>
        על מה מבוסס החישוב?
        <CaretDown size={20} aria-hidden="true" />
      </summary>
      <dl>
        {rows.map(([name, value]) => (
          <div key={name}>
            <dt>{name}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </details>
  );
}

export default function App() {
  const [areaText, setAreaText] = useState('167');
  const [chosen, setChosen] = useState<DealId | null>(null);
  const inputId = useId();
  const errorId = useId();
  const { area, error } = parseArea(areaText);

  return (
    <div className="app">
      <header>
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
          {error ? (
            <p className="error" id={errorId} role="alert">
              {error}
            </p>
          ) : (
            <p className="rights">
              לפי טבלת החלוקה של התכנית, הקרקע שלכם שווה זכויות לבניית <strong>כ-{apartmentsText(Number(landOf(area!).rights.toFixed(2)))}</strong> של {A.apartment.sizeSqm} מ״ר. כמה מהן יהיו שלכם
              — תלוי בעסקה.
            </p>
          )}
          <p className="hint">השטח מופיע בנסח הטאבו או בהסכם הקנייה.</p>
        </section>

        <section className="card">
          <fieldset>
            <legend>
              <span className="step" aria-hidden="true">
                2
              </span>
              מה תרצו לבדוק?
            </legend>
            <div className="options">
              {OPTIONS.map(({ id, title, icon: Icon, short, pros, cons }) => (
                <label key={id} className={`option ${chosen === id ? 'option-on' : ''}`}>
                  <input type="radio" name="deal" value={id} checked={chosen === id} onChange={() => setChosen(id)} />
                  <span className="option-title">
                    <Icon size={30} weight="duotone" aria-hidden="true" />
                    {title}
                  </span>
                  <span>{short}</span>
                  <span className="option-point">
                    <strong>היתרון:</strong> {pros}
                  </span>
                  <span className="option-point">
                    <strong>החיסרון:</strong> {cons}
                  </span>
                </label>
              ))}
            </div>
          </fieldset>
        </section>

        {chosen && area !== null && <Result id={chosen} area={area} />}
        <Assumptions />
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
