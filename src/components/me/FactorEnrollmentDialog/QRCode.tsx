import QRCode from "react-qr-code";

export function QRCodeDisplay({ value }: { value: string }) {
  return (
    <div className="flex justify-center">
      <div className="rounded-lg border border-[color:var(--border)] bg-white p-4">
        <QRCode value={value} level="H" size={256} />
      </div>
    </div>
  );
}
