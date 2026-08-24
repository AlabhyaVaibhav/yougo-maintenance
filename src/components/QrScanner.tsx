'use client';

import { useEffect, useRef } from 'react';
import { Html5Qrcode } from 'html5-qrcode';

export function QrScanner({ onScan }: { onScan: (value: string) => void }) {
  const containerId = 'qr-scanner-region';
  const scannerRef = useRef<Html5Qrcode | null>(null);

  useEffect(() => {
    const scanner = new Html5Qrcode(containerId);
    scannerRef.current = scanner;
    let cancelled = false;

    scanner
      .start(
        { facingMode: 'environment' },
        { fps: 10, qrbox: 250 },
        (decodedText) => {
          onScan(decodedText);
          scanner.stop().catch(() => {});
        },
        () => {}
      )
      .then(() => {
        // If cleanup already ran before start() resolved (e.g. StrictMode's
        // dev-mode double-invoke), stop the scanner now instead of leaving
        // the camera open.
        if (cancelled) {
          scanner.stop().catch(() => {});
        }
      })
      .catch(() => {
        // Camera unavailable or permission denied — caller falls back to manual entry.
      });

    return () => {
      cancelled = true;
      try {
        // Html5Qrcode.stop() throws synchronously (not a promise rejection)
        // if the scanner never finished starting — guard both paths.
        scanner.stop().catch(() => {});
      } catch {
        // Scanner was never started; nothing to stop.
      }
    };
  }, [onScan]);

  return <div id={containerId} className="w-full max-w-sm" />;
}
