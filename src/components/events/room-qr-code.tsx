"use client";

import { useEffect, useState } from "react";
import QRCode from "qrcode";
import { Download, Maximize2, QrCode, X } from "lucide-react";
import { Button } from "@/components/ui/button";

interface RoomQrCodeProps {
  roomCode: string;
  eventTitle?: string;
  appUrl: string;
  size?: number;
  variant?: "card" | "stage";
}

/**
 * Generates a high-contrast QR code 100% locally in the browser (no third-party QR API)
 * so private invite codes never leave the user's device.
 */
export function RoomQrCode({
  roomCode,
  eventTitle,
  appUrl,
  size = 180,
  variant = "card",
}: RoomQrCodeProps) {
  const [origin, setOrigin] = useState(appUrl.replace(/\/$/, ""));
  const [dataUrl, setDataUrl] = useState<string | null>(null);
  const [modalDataUrl, setModalDataUrl] = useState<string | null>(null);
  const [openModal, setOpenModal] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined" && window.location.origin) {
      setOrigin(window.location.origin);
    }
  }, []);

  const inviteUrl = `${origin}/join/${roomCode}`;

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(inviteUrl, {
      width: Math.max(size * 2, 360),
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#111827",
        light: "#FFFFFF",
      },
    }).then((url) => {
      if (!cancelled) setDataUrl(url);
    });

    void QRCode.toDataURL(inviteUrl, {
      width: 640,
      margin: 2,
      errorCorrectionLevel: "M",
      color: {
        dark: "#111827",
        light: "#FFFFFF",
      },
    }).then((url) => {
      if (!cancelled) setModalDataUrl(url);
    });

    return () => {
      cancelled = true;
    };
  }, [inviteUrl, size]);

  const handleDownload = () => {
    const src = modalDataUrl ?? dataUrl;
    if (!src) return;
    const link = document.createElement("a");
    link.href = src;
    link.download = `giftdraw-room-${roomCode}.png`;
    link.click();
  };

  return (
    <>
      {variant === "stage" ? (
        <div className="inline-flex flex-col items-center rounded-3xl bg-white p-4 text-gray-900 shadow-2xl">
          <div
            className="flex items-center justify-center overflow-hidden rounded-2xl border border-gray-100 bg-white"
            style={{ width: size, height: size }}
          >
            {dataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dataUrl}
                alt={`QR Code เข้าห้อง ${roomCode}`}
                width={size}
                height={size}
                className="h-full w-full object-contain"
              />
            ) : (
              <QrCode className="h-12 w-12 animate-pulse text-gray-300" />
            )}
          </div>
          <p className="mt-2.5 text-[11px] font-bold uppercase tracking-wider text-gray-500">
            สแกนเข้าห้องได้เลย
          </p>
          <p className="font-mono text-xl font-black tracking-[0.22em] text-gray-900">
            {roomCode}
          </p>
          <div className="mt-2 flex gap-1.5">
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-xs"
              onClick={() => setOpenModal(true)}
            >
              <Maximize2 className="h-3.5 w-3.5" />
              ขยายใหญ่
            </Button>
            <Button
              type="button"
              size="sm"
              variant="outline"
              className="h-8 px-2.5 text-xs"
              onClick={handleDownload}
              disabled={!dataUrl}
            >
              <Download className="h-3.5 w-3.5" />
              PNG
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-gray-50/70 p-4 sm:flex-row sm:items-center">
          <button
            type="button"
            onClick={() => setOpenModal(true)}
            title="คลิกเพื่อขยาย QR Code เต็มจอ"
            className="group relative flex h-32 w-32 shrink-0 cursor-pointer items-center justify-center overflow-hidden rounded-xl border border-gray-200 bg-white p-1.5 shadow-2xs transition-transform hover:scale-[1.02]"
          >
            {dataUrl ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={dataUrl}
                alt={`QR Code เข้าห้อง ${roomCode}`}
                className="h-full w-full object-contain"
              />
            ) : (
              <QrCode className="h-10 w-10 animate-pulse text-gray-300" />
            )}
          </button>

          <div className="flex-1 space-y-2 text-center sm:text-left">
            <div>
              <p className="flex items-center justify-center gap-1.5 text-sm font-bold text-gray-900 sm:justify-start">
                <QrCode className="h-4 w-4 text-rose-600" />
                QR Code สำหรับเข้าห้อง
              </p>
              <p className="mt-0.5 text-xs text-gray-500">
                เปิดจอใหญ่ให้เพื่อนสแกนหน้างาน หรือบันทึกรูปส่งเข้ากลุ่ม LINE ได้ทันที
              </p>
            </div>

            <div className="flex flex-wrap justify-center gap-2 sm:justify-start">
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setOpenModal(true)}
                disabled={!dataUrl}
              >
                <Maximize2 className="h-3.5 w-3.5" />
                ขยาย QR เต็มจอ
              </Button>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={handleDownload}
                disabled={!dataUrl}
              >
                <Download className="h-3.5 w-3.5" />
                บันทึกรูป PNG
              </Button>
            </div>
          </div>
        </div>
      )}

      {/* Fullscreen Scannable QR Modal */}
      {openModal && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="QR Code เข้าห้องจับสลาก"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-xs"
          onClick={() => setOpenModal(false)}
        >
          <div
            className="relative w-full max-w-sm rounded-3xl bg-white p-6 text-center shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <button
              type="button"
              onClick={() => setOpenModal(false)}
              aria-label="ปิดหน้าต่าง"
              className="absolute right-4 top-4 flex h-9 w-9 cursor-pointer items-center justify-center rounded-full bg-gray-100 text-gray-600 hover:bg-gray-200"
            >
              <X className="h-5 w-5" />
            </button>

            <p className="text-xs font-bold uppercase tracking-wider text-rose-600">
              Scan to Join
            </p>
            {eventTitle && (
              <h3 className="mt-1 truncate px-6 text-lg font-extrabold text-gray-900">
                {eventTitle}
              </h3>
            )}

            <div className="mx-auto my-5 flex h-64 w-64 items-center justify-center rounded-2xl border border-gray-200 bg-white p-2 shadow-inner">
              {modalDataUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={modalDataUrl}
                  alt={`QR Code ${roomCode}`}
                  className="h-full w-full object-contain"
                />
              ) : (
                <QrCode className="h-16 w-16 animate-pulse text-gray-300" />
              )}
            </div>

            <div className="rounded-xl bg-gray-100 px-4 py-2.5">
              <p className="text-[11px] font-medium text-gray-500">Room Code</p>
              <p className="font-mono text-2xl font-black tracking-[0.25em] text-gray-900">
                {roomCode}
              </p>
            </div>

            <p className="mt-2 truncate font-mono text-[11px] text-gray-400">
              {inviteUrl}
            </p>

            <div className="mt-4 flex gap-2">
              <Button
                type="button"
                variant="outline"
                className="flex-1"
                onClick={handleDownload}
              >
                <Download className="h-4 w-4" />
                บันทึกรูป PNG
              </Button>
              <Button
                type="button"
                className="flex-1"
                onClick={() => setOpenModal(false)}
              >
                ปิด
              </Button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
