import { ResendAlert } from "@/components/ResendAlert";

export default function WasitLayout({ children }: { children: React.ReactNode }) {
  return (
    <>
      <ResendAlert />
      {children}
    </>
  );
}
