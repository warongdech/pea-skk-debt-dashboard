import type {
  DebtSnapshot,
  DebtStore,
  DeltaStatus,
  MainOfficeCode,
  SnapshotHistoryPoint,
  Zcanr030OverdueCustomer,
  Zcanr054Item,
} from '../types/debt';

export interface DiffItem {
  key: string;
  mainCode: MainOfficeCode;
  officeCode: string;
  officeName: string;
  ca: string;
  customerName: string;
  subLabel: string; // acctClass or controlAcctName
  prevAmount: number;
  currAmount: number;
  deltaAmount: number;
  status: DeltaStatus;
  daysOverdue: number;
}

export interface WaterfallSummary {
  openingAmt: number;
  openingCount: number;
  newAmt: number;
  newCount: number;
  increasedAmt: number;
  increasedCount: number;
  clearedAmt: number;
  clearedCount: number;
  decreasedAmt: number;
  decreasedCount: number;
  closingAmt: number;
  closingCount: number;
  netDeltaAmt: number;
  netDeltaCount: number;
  items: DiffItem[];
}

export function buildHistoryPoint(
  snapshot: DebtSnapshot,
  previousSnapshot?: DebtSnapshot | null
): SnapshotHistoryPoint {
  const activeR030 = snapshot.zcanr030Overdue.filter(
    (r) => !r.isPostOffset121 && !r.dunningLocked && r.overdueAmount > 0
  );
  const elecOverdueAmt =
    Math.round(activeR030.reduce((s, r) => s + r.overdueAmount, 0) * 100) / 100;
  const elecOver1YAmt =
    Math.round(
      activeR030.filter((r) => r.maxDaysOverdue > 365).reduce((s, r) => s + r.overdueAmount, 0) * 100
    ) / 100;
  const elecPrivSmallAmt =
    Math.round(
      activeR030.filter((r) => r.acctClass === 'เอกชน - รายย่อย').reduce((s, r) => s + r.overdueAmount, 0) * 100
    ) / 100;
  const elecPrivLargeAmt =
    Math.round(
      activeR030.filter((r) => r.acctClass === 'เอกชน - รายใหญ่').reduce((s, r) => s + r.overdueAmount, 0) * 100
    ) / 100;
  const elecGovAmt =
    Math.round(
      activeR030.filter((r) => r.acctClass.includes('ราชการ')).reduce((s, r) => s + r.overdueAmount, 0) * 100
    ) / 100;
  const elecStateEntAmt =
    Math.round(
      activeR030.filter((r) => r.acctClass.includes('รัฐวิสาหกิจ')).reduce((s, r) => s + r.overdueAmount, 0) * 100
    ) / 100;

  let elecExistingAmt = elecOverdueAmt;
  let elecNewAmt = 0;
  let elecClearedAmt = 0;
  let elecClearedCA = 0;
  if (previousSnapshot && previousSnapshot.zcanr030Overdue.length > 0 && previousSnapshot.reportDate !== snapshot.reportDate) {
    const prevActive = previousSnapshot.zcanr030Overdue.filter((r) => !r.isPostOffset121 && !r.dunningLocked && r.overdueAmount > 0);
    const prevCaSet = new Set(prevActive.map((r) => r.ca));
    const currCaSet = new Set(activeR030.map((r) => r.ca));
    let ex = 0;
    let nw = 0;
    for (const r of activeR030) {
      if (prevCaSet.has(r.ca)) ex += r.overdueAmount;
      else nw += r.overdueAmount;
    }
    let clr = 0;
    for (const p of prevActive) {
      if (!currCaSet.has(p.ca)) {
        clr += p.overdueAmount;
        elecClearedCA++;
      }
    }
    elecExistingAmt = Math.round(ex * 100) / 100;
    elecNewAmt = Math.round(nw * 100) / 100;
    elecClearedAmt = Math.round(clr * 100) / 100;
  }

  const elecGovLargeAmt =
    Math.round(
      snapshot.zcanr030Overdue
        .filter((r) => r.acctClass === 'ราชการ - รายใหญ่')
        .reduce((s, r) => s + r.overdueAmount, 0) * 100
    ) / 100;
  const elecDepositAmt =
    Math.round(snapshot.zcair019.reduce((s, r) => s + r.depositAmount, 0) * 100) / 100;
  const elecInstallmentAmt =
    Math.round(
      snapshot.zcajr001Plans
        .filter((p) => p.category === 'electricity')
        .reduce((s, p) => s + p.remainingAmount, 0) * 100
    ) / 100;
  const otherGeneralRows = snapshot.zcanr054.filter((r) => r.controlAcctCode !== '12910030');
  const other1291Rows = snapshot.zcanr054.filter((r) => r.controlAcctCode === '12910030');
  const otherGeneralAmt = Math.round(otherGeneralRows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
  const other1291Amt = Math.round(other1291Rows.reduce((s, r) => s + r.amount, 0) * 100) / 100;
  const otherDebtAmt = Math.round((otherGeneralAmt + other1291Amt) * 100) / 100;

  let otherExistingAmt = otherGeneralAmt;
  let otherNewAmt = 0;
  let otherClearedAmt = 0;
  if (previousSnapshot && previousSnapshot.zcanr054.length > 0 && previousSnapshot.reportDate !== snapshot.reportDate) {
    const prevGen = previousSnapshot.zcanr054.filter((r) => r.controlAcctCode !== '12910030');
    const prevDocSet = new Set(prevGen.map((r) => r.docNo || r.id));
    const currDocSet = new Set(otherGeneralRows.map((r) => r.docNo || r.id));
    let ex = 0;
    let nw = 0;
    for (const r of otherGeneralRows) {
      if (prevDocSet.has(r.docNo || r.id)) ex += r.amount;
      else nw += r.amount;
    }
    let clr = 0;
    for (const p of prevGen) {
      if (!currDocSet.has(p.docNo || p.id)) clr += p.amount;
    }
    otherExistingAmt = Math.round(ex * 100) / 100;
    otherNewAmt = Math.round(nw * 100) / 100;
    otherClearedAmt = Math.round(clr * 100) / 100;
  }

  const otherOver1YAmt =
    Math.round(
      otherGeneralRows.filter((r) => r.daysOverdue > 365).reduce((s, r) => s + r.amount, 0) * 100
    ) / 100;
  const otherInstallmentAmt =
    Math.round(
      snapshot.zcajr001Plans
        .filter((p) => p.category === 'other')
        .reduce((s, p) => s + p.remainingAmount, 0) * 100
    ) / 100;

  return {
    roundDate: snapshot.reportDate,
    roundLabel: snapshot.reportDateThai.replace('25', ''),
    elecOverdueAmt,
    elecOverdueCA: activeR030.length,
    elecExistingAmt,
    elecNewAmt,
    elecClearedAmt,
    elecClearedCA,
    elecOver1YAmt,
    elecPrivSmallAmt,
    elecPrivLargeAmt,
    elecGovAmt,
    elecStateEntAmt,
    elecGovLargeAmt,
    elecDepositAmt,
    elecInstallmentAmt,
    otherDebtAmt,
    otherDebtCount: otherGeneralRows.length,
    otherGeneralAmt,
    other1291Amt,
    otherExistingAmt,
    otherNewAmt,
    otherClearedAmt,
    otherOver1YAmt,
    otherInstallmentAmt,
  };
}

/** Compare ZCANR030 Overdue Customers by CA */
export function computeElectricityDelta(
  currentList: Zcanr030OverdueCustomer[],
  previousList: Zcanr030OverdueCustomer[] | null,
  mainOffice: 'ALL' | MainOfficeCode
): WaterfallSummary {
  const curr =
    mainOffice === 'ALL' ? currentList : currentList.filter((r) => r.mainCode === mainOffice);
  const prev = previousList
    ? mainOffice === 'ALL'
      ? previousList
      : previousList.filter((r) => r.mainCode === mainOffice)
    : [];

  const prevMap = new Map(prev.map((r) => [r.ca, r]));
  const currMap = new Map(curr.map((r) => [r.ca, r]));

  const items: DiffItem[] = [];
  let newAmt = 0,
    newCount = 0;
  let increasedAmt = 0,
    increasedCount = 0;
  let decreasedAmt = 0,
    decreasedCount = 0;
  let clearedAmt = 0,
    clearedCount = 0;

  for (const c of curr) {
    const p = prevMap.get(c.ca);
    if (!p) {
      if (previousList) {
        newAmt += c.overdueAmount;
        newCount++;
      }
      items.push({
        key: c.ca,
        mainCode: c.mainCode,
        officeCode: c.officeCode,
        officeName: c.officeName,
        ca: c.ca,
        customerName: c.customerName,
        subLabel: c.acctClass,
        prevAmount: 0,
        currAmount: c.overdueAmount,
        deltaAmount: c.overdueAmount,
        status: previousList ? 'new' : 'unchanged',
        daysOverdue: c.maxDaysOverdue,
      });
    } else {
      const diff = Math.round((c.overdueAmount - p.overdueAmount) * 100) / 100;
      let status: DeltaStatus = 'unchanged';
      if (diff > 0.01) {
        status = 'increased';
        increasedAmt += diff;
        increasedCount++;
      } else if (diff < -0.01) {
        status = 'decreased';
        decreasedAmt += Math.abs(diff);
        decreasedCount++;
      }
      items.push({
        key: c.ca,
        mainCode: c.mainCode,
        officeCode: c.officeCode,
        officeName: c.officeName,
        ca: c.ca,
        customerName: c.customerName,
        subLabel: c.acctClass,
        prevAmount: p.overdueAmount,
        currAmount: c.overdueAmount,
        deltaAmount: diff,
        status,
        daysOverdue: c.maxDaysOverdue,
      });
    }
  }

  if (previousList) {
    for (const p of prev) {
      if (!currMap.has(p.ca)) {
        clearedAmt += p.overdueAmount;
        clearedCount++;
        items.push({
          key: p.ca,
          mainCode: p.mainCode,
          officeCode: p.officeCode,
          officeName: p.officeName,
          ca: p.ca,
          customerName: p.customerName,
          subLabel: p.acctClass,
          prevAmount: p.overdueAmount,
          currAmount: 0,
          deltaAmount: -p.overdueAmount,
          status: 'cleared',
          daysOverdue: p.maxDaysOverdue,
        });
      }
    }
  }

  const openingAmt = prev.reduce((s, r) => s + r.overdueAmount, 0);
  const closingAmt = curr.reduce((s, r) => s + r.overdueAmount, 0);

  items.sort((a, b) => Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount));

  return {
    openingAmt,
    openingCount: prev.length,
    newAmt,
    newCount,
    increasedAmt,
    increasedCount,
    clearedAmt,
    clearedCount,
    decreasedAmt,
    decreasedCount,
    closingAmt,
    closingCount: curr.length,
    netDeltaAmt: previousList ? closingAmt - openingAmt : 0,
    netDeltaCount: previousList ? curr.length - prev.length : 0,
    items,
  };
}

/** Compare ZCANR054 Other Receivables by docNo (fallback ca+amount) */
export function computeOtherDebtDelta(
  currentList: Zcanr054Item[],
  previousList: Zcanr054Item[] | null,
  mainOffice: 'ALL' | MainOfficeCode
): WaterfallSummary {
  const curr =
    mainOffice === 'ALL' ? currentList : currentList.filter((r) => r.mainCode === mainOffice);
  const prev = previousList
    ? mainOffice === 'ALL'
      ? previousList
      : previousList.filter((r) => r.mainCode === mainOffice)
    : [];

  const getKey = (r: Zcanr054Item) => r.docNo || `${r.ca}-${r.controlAcctCode}`;
  const prevMap = new Map(prev.map((r) => [getKey(r), r]));
  const currMap = new Map(curr.map((r) => [getKey(r), r]));

  const items: DiffItem[] = [];
  let newAmt = 0,
    newCount = 0;
  let increasedAmt = 0,
    increasedCount = 0;
  let decreasedAmt = 0,
    decreasedCount = 0;
  let clearedAmt = 0,
    clearedCount = 0;

  for (const c of curr) {
    const k = getKey(c);
    const p = prevMap.get(k);
    if (!p) {
      if (previousList) {
        newAmt += c.amount;
        newCount++;
      }
      items.push({
        key: k,
        mainCode: c.mainCode,
        officeCode: c.officeCode,
        officeName: c.officeName,
        ca: c.ca,
        customerName: c.customerName,
        subLabel: c.controlAcctName,
        prevAmount: 0,
        currAmount: c.amount,
        deltaAmount: c.amount,
        status: previousList ? 'new' : 'unchanged',
        daysOverdue: c.daysOverdue,
      });
    } else {
      const diff = Math.round((c.amount - p.amount) * 100) / 100;
      let status: DeltaStatus = 'unchanged';
      if (diff > 0.01) {
        status = 'increased';
        increasedAmt += diff;
        increasedCount++;
      } else if (diff < -0.01) {
        status = 'decreased';
        decreasedAmt += Math.abs(diff);
        decreasedCount++;
      }
      items.push({
        key: k,
        mainCode: c.mainCode,
        officeCode: c.officeCode,
        officeName: c.officeName,
        ca: c.ca,
        customerName: c.customerName,
        subLabel: c.controlAcctName,
        prevAmount: p.amount,
        currAmount: c.amount,
        deltaAmount: diff,
        status,
        daysOverdue: c.daysOverdue,
      });
    }
  }

  if (previousList) {
    for (const p of prev) {
      const k = getKey(p);
      if (!currMap.has(k)) {
        clearedAmt += p.amount;
        clearedCount++;
        items.push({
          key: k,
          mainCode: p.mainCode,
          officeCode: p.officeCode,
          officeName: p.officeName,
          ca: p.ca,
          customerName: p.customerName,
          subLabel: p.controlAcctName,
          prevAmount: p.amount,
          currAmount: 0,
          deltaAmount: -p.amount,
          status: 'cleared',
          daysOverdue: p.daysOverdue,
        });
      }
    }
  }

  const openingAmt = prev.reduce((s, r) => s + r.amount, 0);
  const closingAmt = curr.reduce((s, r) => s + r.amount, 0);
  items.sort((a, b) => Math.abs(b.deltaAmount) - Math.abs(a.deltaAmount));

  return {
    openingAmt,
    openingCount: prev.length,
    newAmt,
    newCount,
    increasedAmt,
    increasedCount,
    clearedAmt,
    clearedCount,
    decreasedAmt,
    decreasedCount,
    closingAmt,
    closingCount: curr.length,
    netDeltaAmt: previousList ? closingAmt - openingAmt : 0,
    netDeltaCount: previousList ? curr.length - prev.length : 0,
    items,
  };
}

/**
 * Optional Demo Preview generator when only 1 round exists so executives can preview
 * how Waterfall + Trend Chart + New/Cleared badges look before the next weekly file arrives.
 */
export function buildSimulatedPreviousStore(base: DebtStore): DebtStore {
  const cur = base.current;
  // Simulate previous week: remove ~6% as "new this week", add ~9% synthetic "cleared this week", adjust ~5% amounts
  const prevR030: Zcanr030OverdueCustomer[] = [];
  cur.zcanr030Overdue.forEach((r, idx) => {
    if (idx % 17 === 0) return; // appears as NEW this week
    if (idx % 23 === 0) {
      prevR030.push({ ...r, overdueAmount: Math.round(r.overdueAmount * 0.82 * 100) / 100 }); // increased this week
    } else if (idx % 29 === 0) {
      prevR030.push({ ...r, overdueAmount: Math.round(r.overdueAmount * 1.25 * 100) / 100 }); // partially paid
    } else {
      prevR030.push(r);
    }
  });
  // Add synthetic cleared customers from previous week
  for (let i = 0; i < Math.min(2400, cur.zcanr030Overdue.length); i += 10) {
    const src = cur.zcanr030Overdue[i];
    prevR030.push({
      ...src,
      ca: `99${src.ca.slice(2)}`,
      customerName: `${src.customerName} (ชำระจบแล้ว)`,
      overdueAmount: Math.round(src.overdueAmount * 0.85 * 100) / 100,
    });
  }

  const prevN054: Zcanr054Item[] = [];
  cur.zcanr054.forEach((r, idx) => {
    if (idx % 15 === 0) return;
    if (idx % 25 === 0) {
      prevN054.push({ ...r, amount: Math.round(r.amount * 1.18 * 100) / 100 });
    } else {
      prevN054.push(r);
    }
  });
  for (let i = 0; i < Math.min(120, cur.zcanr054.length); i += 6) {
    const src = cur.zcanr054[i];
    prevN054.push({
      ...src,
      id: `PREV-${src.id}`,
      docNo: `CLR${src.docNo.slice(3)}`,
      customerName: `${src.customerName} (ปิดจบแล้ว)`,
    });
  }

  const prevSnap: DebtSnapshot = {
    ...cur,
    reportDate: '16.11.2026',
    reportDateThai: '16 พ.ย. 2569 (จำลอง)',
    zcanr030Overdue: prevR030,
    zcanr054: prevN054,
  };

  const curPt = buildHistoryPoint(cur);
  const prevPt = buildHistoryPoint(prevSnap);
  const wMinus2: SnapshotHistoryPoint = {
    ...prevPt,
    roundDate: '09.11.2026',
    roundLabel: '9 พ.ย. 69',
    elecOverdueAmt: Math.round(prevPt.elecOverdueAmt * 1.045),
    elecOverdueCA: Math.round(prevPt.elecOverdueCA * 1.03),
    otherDebtAmt: Math.round(prevPt.otherDebtAmt * 1.06),
    otherDebtCount: Math.round(prevPt.otherDebtCount * 1.04),
  };
  const wMinus3: SnapshotHistoryPoint = {
    ...prevPt,
    roundDate: '02.11.2026',
    roundLabel: '2 พ.ย. 69',
    elecOverdueAmt: Math.round(prevPt.elecOverdueAmt * 1.08),
    elecOverdueCA: Math.round(prevPt.elecOverdueCA * 1.055),
    otherDebtAmt: Math.round(prevPt.otherDebtAmt * 1.11),
    otherDebtCount: Math.round(prevPt.otherDebtCount * 1.07),
  };

  return {
    current: cur,
    previous: prevSnap,
    history: [wMinus3, wMinus2, prevPt, curPt],
  };
}
