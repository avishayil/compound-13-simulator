/** The closed section with every number behind the results. Each one can be changed. */
import { ArrowCounterClockwise, Bank, Buildings, CalendarDots, CaretDown, Crane, HandCoins, Handshake, House, MapPin, Receipt, SlidersHorizontal, type Icon } from '@phosphor-icons/react';
import { useId } from 'react';
import { DEFAULTS, LOT_IDS, LOTS, SLIDERS, type LotId, type NumberKey, type Params } from './assumptions';
import { tableLevyPerSqm } from './calc';
import { cpiFactor } from './cpi';
import { formatMoney, formatMoneyExact } from './format';
import { showNumber, slide, type ParamErrors, type Typed } from './params';
import { Slider } from './Slider';

interface FieldInfo {
  key: NumberKey;
  label: string;
  unit: string;
  help?: string;
}

const SHEKEL_PER_SQM = '₪ למ״ר';

function groupsOf(p: Params, area: number): { title: string; icon: Icon; fields: FieldInfo[] }[] {
  const onLand = `${area.toLocaleString('he-IL')} מ״ר`;
  const tableLevy = Math.round(tableLevyPerSqm(p.lot));
  return [
    {
      title: 'הדירות',
      icon: House,
      fields: [
        { key: 'apartmentSqm', label: 'גודל דירה', unit: 'מ״ר' },
        { key: 'apartmentPrice', label: 'מחיר דירה חדשה', unit: SHEKEL_PER_SQM, help: 'לפיו מחושב התשלום להשלמה לדירה שלמה.' },
      ],
    },
    {
      title: 'מה שקניתם',
      icon: Receipt,
      fields: [
        {
          key: 'purchasePrice',
          label: 'כמה שילמתם על הקרקע',
          unit: SHEKEL_PER_SQM,
          help: `על ${onLand}: בערך ${formatMoney(area * p.purchasePrice)}. עם עליית המדד עד היום: ${formatMoney(area * p.purchasePrice * cpiFactor(p.purchaseYear))}.`,
        },
        { key: 'purchaseYear', label: 'באיזו שנה קניתם', unit: '', help: 'מ-1994 והלאה. בקנייה לפני 2001, או בירושה, המס יכול להיות שונה.' },
      ],
    },
    {
      title: 'קומבינציה',
      icon: Handshake,
      fields: [{ key: 'combinationShare', label: 'החלק שלכם בדירות', unit: '%' }],
    },
    {
      title: 'מזומן',
      icon: HandCoins,
      fields: [
        { key: 'landPrice', label: 'המחיר שהיזם משלם', unit: SHEKEL_PER_SQM, help: `על ${onLand}: בערך ${formatMoney(area * p.landPrice)}. המספר שלנו הוא השווי שקבע שמאי התכנית. הצעה של יזם יכולה להיות גבוהה או נמוכה יותר.` },
        { key: 'saleCosts', label: 'עורך דין והוצאות מכירה', unit: '%', help: 'ממחיר המכירה.' },
      ],
    },
    {
      title: 'שירותי בנייה',
      icon: Buildings,
      fields: [
        { key: 'servicesQuota', label: 'כמה מהבניין', unit: '%', help: 'כמה דירות היזם יסכים לבנות ככה, לכל בעלי הקרקע ביחד.' },
      ],
    },
    {
      title: 'מחיר הבנייה',
      icon: Crane,
      fields: [
        { key: 'buildCost', label: 'מחיר הבנייה', unit: SHEKEL_PER_SQM, help: 'למ״ר דירה, כולל רווח הקבלן והחלק שלכם בשטחים המשותפים ובחניון. לפני מע״מ. המספר שלנו מבוסס על סקר לשכת שמאי המקרקעין, יוני 2026.' },
        { key: 'indexation', label: 'עליית מחירי הבנייה', unit: '% בשנה' },
      ],
    },
    {
      title: 'מסים',
      icon: Bank,
      fields: [
        {
          key: 'levyPerSqm',
          label: 'היטל השבחה',
          unit: SHEKEL_PER_SQM,
          help: `על ${onLand}: בערך ${formatMoney(area * p.levyPerSqm)}. הנחנו שחלק כבר שולם בעבר, על תכנית מ-2020. בלי זה, לפי טבלאות התכנית, יוצא ${formatMoneyExact(tableLevy)} למ״ר. על החלק שנמכר ליזם משלמים בחתימה, ועל השאר בהיתר הבנייה.`,
        },
        { key: 'gainsRate', label: 'מס שבח', unit: '%', help: 'מהרווח, רק על החלק שנמכר ליזם. משלמים בחתימה.' },
        { key: 'vat', label: 'מע״מ', unit: '%' },
      ],
    },
    {
      title: 'לוח זמנים (שנים מהחתימה)',
      icon: CalendarDots,
      fields: [
        { key: 'paymentYears', label: 'היזם משלם על הקרקע', unit: 'שנים' },
        { key: 'permitYears', label: 'אישור לבנות', unit: 'שנים' },
        { key: 'deliveryYears', label: 'מקבלים את הדירות', unit: 'שנים' },
      ],
    },
  ];
}

export interface LiveResult {
  title: string;
  headline: string;
  payments: string;
}

interface Props {
  typed: Typed;
  errors: ParamErrors;
  params: Params;
  /** The user's land, for the totals next to prices per m². */
  area: number;
  changed: boolean;
  live: LiveResult | null;
  /** `null` goes back to our number. */
  onChange: (changes: Partial<Record<NumberKey, string | null>>) => void;
  onLot: (lot: LotId) => void;
  onReset: () => void;
}

export function Assumptions({ typed, errors, params, area, changed, live, onChange, onLot, onReset }: Props) {
  const base = useId();
  const field = ({ key, label, unit, help }: FieldInfo) => {
    const id = `${base}-${key}`;
    const ours = showNumber(key, DEFAULTS[key]);
    const value = showNumber(key, params[key]);
    const isOurs = params[key] === DEFAULTS[key];
    return (
      <div className="field" key={key}>
        <div className="field-top">
          <label htmlFor={id}>{label}</label>
          <span className="field-input">
            <input
              id={id}
              inputMode="decimal"
              autoComplete="off"
              value={typed[key] ?? ours}
              onChange={(e) => onChange({ [key]: e.target.value })}
              aria-invalid={errors[key] ? true : undefined}
              aria-describedby={errors[key] || help ? `${id}-help` : undefined}
            />
            <span>{unit}</span>
          </span>
        </div>
        <Slider label={`${label}, סליידר`} value={params[key]} text={`${value} ${unit}`} range={SLIDERS[key]} mark={DEFAULTS[key]} onChange={(x) => onChange(slide(params, key, x))} />
        {key === 'combinationShare' && (
          <span className="share-bar" aria-hidden="true">
            <b style={{ width: `${params.combinationShare}%` }}>שלכם</b>
            <b>של היזם</b>
          </span>
        )}
        {(errors[key] || help) && (
          <p id={`${id}-help`} className={errors[key] ? 'error' : undefined}>
            {errors[key] ?? help}
          </p>
        )}
        {!isOurs && !errors[key] && (
          <button type="button" className="undo" onClick={() => onChange({ [key]: null })} aria-label={`${label}: חזרה ל-${ours}`}>
            <ArrowCounterClockwise size={18} aria-hidden="true" /> חזרה ל-{ours}
          </button>
        )}
      </div>
    );
  };

  return (
    <details className="card assumptions">
      <summary>
        <span className="summary-title">
          <SlidersHorizontal size={26} weight="duotone" aria-hidden="true" /> על מה מבוסס החישוב?
        </span>
        <CaretDown size={20} aria-hidden="true" />
      </summary>
      <p>אלה ההנחות שלנו. הזיזו סליידר או כתבו מספר, והתוצאה מתעדכנת מיד. הקו הקטן על כל סליידר מסמן את המספר שלנו.</p>
      <fieldset className="group lots">
        <legend>
          <MapPin size={24} weight="duotone" aria-hidden="true" /> המגרש שלכם
        </legend>
        <div>
          {LOT_IDS.map((id) => (
            <label key={id} className={id === params.lot ? 'lot lot-on' : 'lot'}>
              <input type="radio" name={`${base}-lot`} checked={id === params.lot} onChange={() => onLot(id)} />
              <span>
                מגרש {id}
                <small>{LOTS[id].units} דירות</small>
              </span>
            </label>
          ))}
        </div>
      </fieldset>
      <div className="groups">
        {groupsOf(params, area).map(({ title, icon: GroupIcon, fields }) => (
          <fieldset key={title} className="group">
            <legend>
              <GroupIcon size={24} weight="duotone" aria-hidden="true" /> {title}
            </legend>
            {fields.map(field)}
          </fieldset>
        ))}
      </div>
      <p>מס רכישה לא כלול בחישוב. הסכומים בתוצאה מעוגלים לאלף שקלים.</p>
      {(live || changed) && (
        <div className="live" data-testid="live">
          {live ? (
            <p>
              <span>{live.title}</span> <strong>{live.headline}</strong> <span>{live.payments}</span>
            </p>
          ) : (
            <p>בחרו למעלה אפשרות כדי לראות תוצאה.</p>
          )}
          {changed && (
            <button type="button" className="undo" onClick={onReset} aria-label="איפוס כל המספרים">
              <ArrowCounterClockwise size={18} aria-hidden="true" /> איפוס
            </button>
          )}
        </div>
      )}
    </details>
  );
}
