export type DayCell =
  | { kind: "shift"; start: string; end: string } // "11:00" / "16:00" (24h, store-local)
  | { kind: "closed" }
  | { kind: "marked" } // sheet said "x" (working) but gave no time — must be filled
  | { kind: "missing" }; // nothing in the sheet — must be filled (shift or closed)

export type DraftRow = {
  key: string;
  include: boolean;
  storeNumber: string;
  brand: string;
  locationName: string;
  address: string;
  city: string;
  state: string;
  zip: string;
  country: string;
  liquidatorCode: string; // "GA", "GB", "SB360" …
  consultantName: string;
  consultantPhone: string;
  consultantEmail: string;
  liquidatorMemberId: string | null; // chosen liquidator contact
  createContact: boolean; // create an invited liquidator contact from consultant name/email on publish
  rep: string; // raw REP value
  walkers: number | null;
  discountMessage: string;
  banner: string;
  days: Record<string, DayCell>; // keyed by YYYY-MM-DD
};

export type Draft = {
  fileName: string;
  name: string;
  brand: string;
  startDate: string | null;
  endDate: string | null;
  dates: string[];
  rows: DraftRow[];
  notes: string[]; // parser observations shown on preview
  unmappedColumns: string[];
};
