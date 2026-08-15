import { QRCodeSVG } from "qrcode.react";

export default function QRViewer({ roomCode }: { roomCode: string }) {
  const joinUrl = `${window.location.origin}/join?room=${roomCode}`;

  return (
    <div className="flex flex-col items-center gap-4 rounded-2xl bg-white p-6 shadow-xl">
      <QRCodeSVG value={joinUrl} size={220} marginSize={4} />
      <div className="text-center">
        <p className="text-sm font-medium uppercase tracking-widest text-slate-500">Room PIN</p>
        <p className="font-mono text-5xl font-black tracking-widest text-slate-900">{roomCode}</p>
      </div>
    </div>
  );
}
