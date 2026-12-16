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
  liquidatorCode: string; // company: "GA", "GB", "SB360" … (optional)
  consultantName: string;
  consultantPhone: string;
  consultantEmail: string;
  liquidatorMemberId: string | null; // chosen Consultant login
  createContact: boolean; // create an invited Consultant login from consultant name/email on publish
  rep: string; // raw REP value
  walkers: number | null;
  discountMessage: string;
  banner: string;
  days: Record<string, DayCell>; // keyed by YYYY-MM-DD
  /** Set when editing a published deal: this row is an existing store in the deal. */
  live?: { dealStoreId: string; rep: string; repMemberId: string | null; liquidatorMemberId?: string | null };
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
