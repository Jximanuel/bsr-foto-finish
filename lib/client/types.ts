import type { HeatStatus } from "@/lib/constants";

export interface EventT {
  _id: string;
  no: number;
  name: string;
  round: string;
  type: "individu" | "estafet";
  scheduled: string;
  counts?: { no_photo: number; pending: number; done: number; total: number };
}

export interface HeatT {
  _id: string;
  eventId: string;
  eventNo: number;
  eventName: string;
  round: string;
  heatNo: number;
  heatTotal: number;
  scheduled: string;
  status: HeatStatus;
  doneBy?: string;
  doneAt?: string;
  viewingBy?: string;
  viewingAt?: string;
  photoCount: number;
  lastPhotoAt?: string;
  lastPhotoBy?: string;
  thumbUrl?: string;
  extraPhoto?: boolean;
  baganError?: string;
  baganSyncedAt?: string;
  /** Jumlah foto yang terbaca tidak sesuai dengan seri ini (belum diabaikan) */
  ocrWarn?: number;
  resendRequest?: ResendT | null;
}

export interface ResendT {
  by: string;
  at: string;
  reason: string;
  photoId: string;
  from: string;
}

/** Seri yang harus difoto ulang (GET /api/resend) */
export interface ResendItem extends ResendT {
  heatId: string;
  eventNo: number;
  eventName: string;
  heatNo: number;
  heatTotal: number;
  scheduled: string;
}

export interface EntryT {
  _id: string;
  heatId: string;
  lane?: number;
  bib: string;
  name: string;
  club: string;
  teamMembers?: { bib: string; name: string }[];
  timeCs?: number;
  timeRaw?: string;
  remark?: "DNS" | "DNF" | "DQ" | null;
  rank?: number;
  baganPending?: boolean;
}

export interface PhotoT {
  _id: string;
  heatId: string;
  url: string;
  width?: number;
  height?: number;
  uploadedBy?: string;
  uploadedAt: string;
  ocr?: OcrT;
  rejected?: boolean;
  rejectedBy?: string;
}

/** Hasil model ML pembaca Lembar Juri Finish */
export interface OcrT {
  status: "cocok" | "tidak_sesuai" | "tidak_terbaca" | "gagal";
  summary: string;
  readAcara: number | null;
  readSeri: number | null;
  readSeriTotal: number | null;
  readEventName: string | null;
  bibsMatched: number;
  namesMatched: number;
  suggestedHeatId: string | null;
  suggestedLabel: string | null;
  checkedAt: string;
  dismissed?: boolean;
  error?: string;
}

export interface LogT {
  _id: string;
  actor: string;
  action: string;
  detail: string;
  at: string;
}

export interface HeatDetail {
  heat: HeatT;
  event: EventT;
  entries: EntryT[];
  photos: PhotoT[];
  logs: LogT[];
  siblings: { _id: string; heatNo: number; status: HeatStatus }[];
}

export interface Me {
  role: "wasit" | "admin";
  name: string;
}
