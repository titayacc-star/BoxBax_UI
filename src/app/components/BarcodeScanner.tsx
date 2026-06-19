import React, { useEffect, useRef, useState, useCallback } from "react";
import { X, ZapIcon, Camera, CameraOff } from "lucide-react";
import { motion, AnimatePresence } from "motion/react";

interface BarcodeScannerProps {
  onScan: (barcode: string) => void;
  onCancel: () => void;
  prompt?: string;
  simulatedValue: string;
  autoScan?: boolean;
  autoScanDelay?: number;
}

export function BarcodeScanner({
  onScan,
  onCancel,
  prompt = "Point camera at barcode",
  simulatedValue,
  autoScan = true,
  autoScanDelay = 1800,
}: BarcodeScannerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const [cameraError, setCameraError] = useState(false);
  const [scanning, setScanning] = useState(true);
  const [scanned, setScanned] = useState(false);
  const autoScanTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const stopCamera = useCallback(() => {
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (autoScanTimer.current) clearTimeout(autoScanTimer.current);
  }, []);

  const triggerScan = useCallback(() => {
    if (scanned) return;
    setScanned(true);
    setScanning(false);
    stopCamera();
    setTimeout(() => onScan(simulatedValue), 400);
  }, [scanned, simulatedValue, onScan, stopCamera]);

  useEffect(() => {
    let mounted = true;
    navigator.mediaDevices
      ?.getUserMedia({ video: { facingMode: "environment" } })
      .then((stream) => {
        if (!mounted) { stream.getTracks().forEach((t) => t.stop()); return; }
        streamRef.current = stream;
        if (videoRef.current) {
          videoRef.current.srcObject = stream;
          videoRef.current.play().catch(() => {});
        }
      })
      .catch(() => {
        if (mounted) setCameraError(true);
      });

    if (autoScan) {
      autoScanTimer.current = setTimeout(() => {
        if (mounted) triggerScan();
      }, autoScanDelay);
    }

    return () => {
      mounted = false;
      stopCamera();
    };
  }, [autoScan, autoScanDelay, triggerScan, stopCamera]);

  return (
    <motion.div
      className="fixed inset-0 z-50 bg-black flex flex-col"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
    >
      {/* Header */}
      <div className="flex items-center justify-between px-4 pt-12 pb-4">
        <button
          onClick={() => { stopCamera(); onCancel(); }}
          className="w-10 h-10 flex items-center justify-center rounded-full bg-white/10 text-white"
        >
          <X size={20} />
        </button>
        <div className="flex items-center gap-2 text-white/80">
          {cameraError ? <CameraOff size={16} /> : <Camera size={16} />}
          <span className="text-sm">{cameraError ? "Simulated Scanner" : "Camera"}</span>
        </div>
      </div>

      {/* Viewfinder */}
      <div className="flex-1 flex items-center justify-center relative">
        {!cameraError ? (
          <video
            ref={videoRef}
            className="absolute inset-0 w-full h-full object-cover"
            playsInline
            muted
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-gray-900 to-gray-800 flex items-center justify-center">
            <div className="text-center text-white/40">
              <Camera size={48} className="mx-auto mb-2" />
              <p className="text-sm">Simulation Mode</p>
            </div>
          </div>
        )}

        {/* Dark overlay corners */}
        <div className="absolute inset-0 bg-black/40" />

        {/* Scan frame */}
        <div className="relative w-64 h-44 z-10">
          {/* Corner brackets */}
          {[
            "top-0 left-0 border-t-2 border-l-2 rounded-tl-md",
            "top-0 right-0 border-t-2 border-r-2 rounded-tr-md",
            "bottom-0 left-0 border-b-2 border-l-2 rounded-bl-md",
            "bottom-0 right-0 border-b-2 border-r-2 rounded-br-md",
          ].map((cls, i) => (
            <span key={i} className={`absolute w-7 h-7 ${cls} ${scanned ? "border-green-400" : "border-white"} transition-colors duration-300`} />
          ))}

          {/* Scanning line */}
          {scanning && (
            <motion.div
              className="absolute left-1 right-1 h-0.5 bg-gradient-to-r from-transparent via-blue-400 to-transparent rounded-full"
              animate={{ top: ["10%", "90%", "10%"] }}
              transition={{ duration: 2, repeat: Infinity, ease: "easeInOut" }}
            />
          )}

          {/* Success state */}
          <AnimatePresence>
            {scanned && (
              <motion.div
                className="absolute inset-0 flex items-center justify-center"
                initial={{ scale: 0.5, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
              >
                <div className="w-16 h-16 rounded-full bg-green-500 flex items-center justify-center">
                  <ZapIcon size={28} className="text-white" />
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      {/* Bottom panel */}
      <div className="px-6 pb-16 pt-6 text-center space-y-4">
        <p className="text-white text-base">{scanned ? "Scan detected!" : prompt}</p>
        {scanning && (
          <p className="text-white/50 text-sm">
            {cameraError ? "Auto-scan in progress..." : "Align barcode within frame"}
          </p>
        )}
        {!scanned && (
          <button
            onClick={triggerScan}
            className="w-full py-4 rounded-2xl bg-white text-black font-medium text-base active:scale-95 transition-transform"
          >
            Tap to Scan
          </button>
        )}
      </div>
    </motion.div>
  );
}
