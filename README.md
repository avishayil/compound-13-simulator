# מתחם 13 – מה אפשר לקבל על הקרקע?

סימולטור פשוט לבעלי קרקע בגוש 10027 חלקה 33, חדרה (תכנית 302-1306018, מתחם 13).
כותבים כמה מ״ר יש לכם, בוחרים אפשרות, ורואים מה מקבלים, מה משלמים ומתי:

- **קומבינציה** – נותנים ליזם את הקרקע ומקבלים חלק מהדירות.
- **מזומן** – מוכרים את הקרקע ליזם.
- **שירותי בנייה** – משלמים ליזם שיבנה לכם דירות על הקרקע שלכם. מוצג המקסימום שהקרקע מאפשרת, עם הסבר מה סביר שיקרה בפועל.

> **הערכות בלבד.** זו לא שומה ולא ייעוץ משפטי, ייעוץ מס או ייעוץ השקעות, והחישוב טרם נבדק ע״י אנשי מקצוע. מחיר הקרקע (₪4,280 למ״ר) הוא השווי שקבע שמאי התכנית, לא הצעה של יזם.

הכול מחושב בדפדפן. שום נתון לא נשמר ולא נשלח.

## Development

Node.js 22 or later.

```bash
npm install
npm run dev
npm run typecheck && npm run lint && npm test
npm run build && npm run test:e2e   # CHROMIUM=/path/to/chromium to use an installed browser
```

- `src/assumptions.ts` – every assumed number, in one place, with the limits and slider ranges. Users can change all of
  them in the closed section "על מה מבוסס החישוב?" (`src/Assumptions.tsx`); nothing is saved.
- `src/calc.ts` – the calculation. A pure function of the area and the assumptions.
- `src/App.tsx` – the page. `src/visuals.tsx` – the pictures and charts (plain SVG and HTML).

Written for people with no background in real estate: everyday words, the professional term in brackets, no financing and
no recommendation. The detailed numbers and the assumptions are closed until the user opens them.

The assumptions come from the [full simulator](https://github.com/avishayil/10027-33), and `tests/calc.test.ts` checks the
amounts against its results. Intentional differences:

- **No purchase tax** on completing a combination to a whole apartment.
- **One completion payment**, at delivery (the full simulator splits it in two).
- **The land price** is the plan appraiser's value, ₪4,280/m² (the full simulator uses a ₪6,900 scenario).
- **Construction price** defaults to ₪10,200 per m² of apartment, contractor's profit included and before VAT: the
  appraisers' survey of June 2026 on lot 149's built areas (the full simulator uses ₪11,000 plus 17.5%).
- **Purchase price** defaults to ₪898/m² in 2015 (₪150,000 for 167 m²), indexed to the CPI; the levy to ₪1,198/m²
  (₪200,000 for 167 m²), because a levy for the 2020 plan was already paid. Both are the owner's estimates.
- **The betterment levy is split**: on the part sold it is due at signing, on the rest at the building permit.
- **Capital-gains tax is due when the deal with the developer is signed**, only on the part sold to the developer.
- **Construction services are not capped** at one apartment per owner.
- **No totals in money**: the page shows apartments, the estimated payments and when they are due, not a value or a profit.
- **The plan is already approved**; the next step is signing with a developer, and times are counted from signing.

Every push to `main` runs the checks and deploys to GitHub Pages (Settings → Pages → Source: GitHub Actions).

## רישיון

© 2026 [אבישי בר (Avishay Bar)](https://avishay.co.il). כל הזכויות שמורות – ראו [LICENSE](LICENSE).
