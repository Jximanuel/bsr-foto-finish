export const WASIT_NAMES = ["Wasit 1", "Wasit 2"];
export const ADMIN_NAMES = ["Admin 1", "Admin 2", "Admin 3"];
export type Role = "wasit" | "admin";
export type HeatStatus = "no_photo" | "pending" | "done";
export const STATUS_LABEL: Record<HeatStatus, string> = {
  no_photo: "Belum ada foto",
  pending: "Menunggu diproses",
  done: "Selesai",
};
export const VIEWING_TTL_MS = 150_000;
export const LATE_AFTER_MS = 5 * 60_000;
