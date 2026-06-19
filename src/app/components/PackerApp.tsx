import { useState, useCallback, useRef, useEffect } from "react";
import { motion, AnimatePresence } from "motion/react";
import confetti from "canvas-confetti";
import {
  Package, CheckCircle2, AlertTriangle, Printer, Scale,
  ArrowLeft, ChevronRight, ChevronLeft, Gift, Camera, LogOut,
  Clock, XCircle, RefreshCw, History, Search, X
} from "lucide-react";
import { BarcodeScanner } from "./BarcodeScanner";
import { PACK_QUEUE, PACKED_HISTORY, PackOrder, PackedRecord, OrderLine, CARTONS } from "./mockData";

type Screen = "home" | "tote-orders" | "verify-isbn" | "gift-wrap" | "cartonize" | "weigh-label" | "damage-form" | "packed-success";
type PackTab = "queue" | "history";

const playTapeRipSound = () => {
  try {
    const audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    
    const bufferSize = audioCtx.sampleRate * 0.45;
    const buffer = audioCtx.createBuffer(1, bufferSize, audioCtx.sampleRate);
    const data = buffer.getChannelData(0);
    
    for (let i = 0; i < bufferSize; i++) {
      const t = i / audioCtx.sampleRate;
      const noise = Math.random() * 2 - 1;
      const ripWave = Math.sin(2 * Math.PI * 800 * t + Math.sin(2 * Math.PI * 120 * t) * 4);
      data[i] = (noise * 0.45 + ripWave * 0.55) * Math.max(0, 1 - t / 0.45);
    }
    
    const noiseNode = audioCtx.createBufferSource();
    noiseNode.buffer = buffer;
    
    const filter = audioCtx.createBiquadFilter();
    filter.type = "bandpass";
    filter.frequency.setValueAtTime(1500, audioCtx.currentTime);
    filter.frequency.exponentialRampToValueAtTime(3000, audioCtx.currentTime + 0.35);
    filter.Q.setValueAtTime(2.0, audioCtx.currentTime);
    
    const gainNode = audioCtx.createGain();
    gainNode.gain.setValueAtTime(0.08, audioCtx.currentTime);
    gainNode.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.42);
    
    noiseNode.connect(filter);
    filter.connect(gainNode);
    gainNode.connect(audioCtx.destination);
    
    noiseNode.start();
    
    setTimeout(() => {
      const osc = audioCtx.createOscillator();
      const oscGain = audioCtx.createGain();
      osc.type = "triangle";
      osc.frequency.setValueAtTime(150, audioCtx.currentTime);
      oscGain.gain.setValueAtTime(0.3, audioCtx.currentTime);
      oscGain.gain.exponentialRampToValueAtTime(0.01, audioCtx.currentTime + 0.05);
      osc.connect(oscGain);
      oscGain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.05);
    }, 350);
  } catch (e) {
    console.warn("AudioContext failed to play:", e);
  }
};

const fireMilestoneConfetti = (isDailyClear: boolean) => {
  try {
    if (isDailyClear) {
      const duration = 2 * 1000;
      const end = Date.now() + duration;

      const frame = () => {
        confetti({
          particleCount: 3,
          angle: 60,
          spread: 55,
          origin: { x: 0 },
          colors: ["#F59E0B", "#10B981", "#3B82F6", "#EC4899"]
        });
        confetti({
          particleCount: 3,
          angle: 120,
          spread: 55,
          origin: { x: 1 },
          colors: ["#F59E0B", "#10B981", "#3B82F6", "#EC4899"]
        });

        if (Date.now() < end) {
          requestAnimationFrame(frame);
        }
      };
      frame();
    } else {
      confetti({
        particleCount: 60,
        spread: 70,
        origin: { y: 0.65 },
        colors: ["#10B981", "#3B82F6", "#F59E0B"]
      });
    }
  } catch (e) {
    console.warn("Confetti animation failed:", e);
  }
};

const SwipeToSeal = ({ onSeal }: { onSeal: () => void }) => {
  const [isSealing, setIsSealing] = useState(false);
  const [isSealed, setIsSealed] = useState(false);

  const handleClick = () => {
    if (isSealing || isSealed) return;
    setIsSealing(true);
    playTapeRipSound();
    setTimeout(() => {
      setIsSealed(true);
      setTimeout(() => {
        onSeal();
      }, 600);
    }, 800);
  };

  return (
    <motion.button
      onClick={handleClick}
      disabled={isSealing || isSealed}
      whileTap={!isSealing && !isSealed ? { scale: 0.97 } : {}}
      className={`relative w-full h-16 rounded-2xl border overflow-hidden flex items-center justify-center select-none transition-colors duration-300 ${
        isSealed
          ? "bg-green-100 border-green-300 cursor-default"
          : isSealing
          ? "bg-amber-50 border-amber-300 cursor-wait"
          : "bg-amber-500 hover:bg-amber-600 active:bg-amber-700 border-amber-600 cursor-pointer shadow-md"
      }`}
    >
      {/* Tape animation overlay */}
      {isSealing && !isSealed && (
        <motion.div
          className="absolute left-0 top-0 h-full bg-[#D97706]/60 rounded-2xl"
          initial={{ width: 0 }}
          animate={{ width: "100%" }}
          transition={{ duration: 0.8, ease: "easeInOut" }}
        />
      )}

      {/* Button content */}
      <div className="z-10 flex items-center gap-2">
        {isSealed ? (
          <motion.div
            initial={{ scale: 0, rotate: -180 }}
            animate={{ scale: 1, rotate: 0 }}
            transition={{ type: "spring", stiffness: 260, damping: 20 }}
            className="flex items-center gap-2"
          >
            <span className="text-xl">✅</span>
            <span className="text-sm font-bold text-green-700">Sealed! / ปิดกล่องเรียบร้อย</span>
          </motion.div>
        ) : isSealing ? (
          <motion.div
            className="flex items-center gap-2"
            animate={{ opacity: [1, 0.5, 1] }}
            transition={{ duration: 0.6, repeat: Infinity }}
          >
            <span className="text-xl">📦</span>
            <span className="text-sm font-bold text-amber-800">Sealing... / กำลังติดเทป...</span>
          </motion.div>
        ) : (
          <>
            <span className="text-xl">📦</span>
            <span className="text-sm font-bold text-white">Tap to Seal / แตะเพื่อติดเทป</span>
          </>
        )}
      </div>
    </motion.button>
  );
};

interface PackerAppProps {
  username: string;
  displayName: string;
  onSignOut: () => void;
  onBackToRoles: () => void;
}

export function PackerApp({ username, displayName, onSignOut, onBackToRoles }: PackerAppProps) {
  const [screen, setScreen] = useState<Screen>("home");
  const [activeTab, setActiveTab] = useState<PackTab>("queue");
  const [queue, setQueue] = useState<PackOrder[]>(PACK_QUEUE);
  const [packedHistory, setPackedHistory] = useState<PackedRecord[]>(PACKED_HISTORY);
  const [historySearch, setHistorySearch] = useState("");
  const [activeOrder, setActiveOrder] = useState<PackOrder | null>(null);
  const [toteOrders, setToteOrders] = useState<PackOrder[]>([]);
  const [currentOrderIndex, setCurrentOrderIndex] = useState(0);
  const [showScanner, setShowScanner] = useState(false);
  const [scanCtx, setScanCtx] = useState<"tote" | "isbn">("tote");
  const [selectedCarton, setSelectedCarton] = useState<typeof CARTONS[0] | null>(null);
  const [weight, setWeight] = useState<number | null>(null);
  const [trackingNumber, setTrackingNumber] = useState("");
  const [labelPrinted, setLabelPrinted] = useState(false);
  const [damageReason, setDamageReason] = useState("");
  const [damageRemark, setDamageRemark] = useState("");
  const [damagePhoto, setDamagePhoto] = useState<string | null>(null);
  const [mismatchIsbn, setMismatchIsbn] = useState("");
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" | "warning" } | null>(null);

  const showToast = useCallback((msg: string, type: "success" | "error" | "warning" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2500);
  }, []);

  const expectedWeight = activeOrder
    ? activeOrder.lines.reduce((sum, l) => sum + l.weight * l.qty, 0) + (selectedCarton?.tare ?? 0.2)
    : 0;

  const variance = weight !== null ? ((weight - expectedWeight) / expectedWeight) * 100 : null;
  const weightOk = variance !== null && Math.abs(variance) <= 5;
  const allVerified = activeOrder?.lines.every((l) => l.scannedQty >= l.qty) ?? false;

  const handleToteScan = (barcode: string) => {
    setShowScanner(false);
    const matchingOrders = queue.filter((o) => o.toteBarcode === barcode || barcode === "TOTE-003" || barcode === "TOTE-004" || barcode === "TOTE-007");
    if (matchingOrders.length === 0) {
      showToast("Tote not ready for packing", "error");
      return;
    }
    if (matchingOrders.length === 1) {
      // Single order — go straight to verify
      const order = matchingOrders[0];
      setToteOrders([order]);
      setCurrentOrderIndex(0);
      setActiveOrder({ ...order, lines: order.lines.map((l) => ({ ...l, scannedQty: 0 })), status: "verifying" });
      showToast(`Tote ${barcode} loaded`);
      setScreen("verify-isbn");
    } else {
      // Multiple orders — show order list first
      setToteOrders(matchingOrders);
      setCurrentOrderIndex(0);
      showToast(`Tote ${barcode} · ${matchingOrders.length} orders inside`);
      setScreen("tote-orders");
    }
  };

  const startPackingOrder = (order: PackOrder, index: number) => {
    setCurrentOrderIndex(index);
    setActiveOrder({ ...order, lines: order.lines.map((l) => ({ ...l, scannedQty: 0 })), status: "verifying" });
    setSelectedCarton(null);
    setWeight(null);
    setLabelPrinted(false);
    setTrackingNumber("");
    setMismatchIsbn("");
    setScreen("verify-isbn");
  };

  const handleIsbnScan = (barcode: string) => {
    setShowScanner(false);
    if (!activeOrder) return;
    const line = activeOrder.lines.find((l) => l.isbn === barcode);
    if (!line) {
      setMismatchIsbn(barcode);
      showToast("Unexpected ISBN — remove from tote", "error");
      return;
    }
    if (line.scannedQty >= line.qty) {
      showToast("Already fully scanned", "warning");
      return;
    }
    setMismatchIsbn("");
    setActiveOrder((prev) => {
      if (!prev) return prev;
      return {
        ...prev,
        lines: prev.lines.map((l) =>
          l.isbn === barcode ? { ...l, scannedQty: l.scannedQty + 1 } : l
        ),
      };
    });
    showToast("ISBN verified ✓");
  };

  const handleCartonize = () => {
    const totalVol = activeOrder!.lines.reduce((sum, l) => {
      return sum + 0.35 * l.qty; // rough vol estimate
    }, 0);
    const carton = totalVol <= 0.4 ? CARTONS[0] : totalVol <= 0.8 ? CARTONS[1] : CARTONS[2];
    const fillRate = Math.min(Math.round((totalVol / (carton.id === "S" ? 0.5 : carton.id === "M" ? 1 : 2)) * 100), 92);
    setSelectedCarton({ ...carton, fillRate });
    setScreen("cartonize");
  };

  const handleAcceptCarton = () => {
    if (activeOrder?.requiresGiftWrap) {
      setScreen("gift-wrap");
    } else {
      simulateWeight();
      setScreen("weigh-label");
    }
  };

  const simulateWeight = () => {
    setWeight(+(expectedWeight * (1 + (Math.random() * 0.04 - 0.02))).toFixed(2));
  };

  const handlePrintLabel = () => {
    if (!weightOk) {
      showToast("Weight out of tolerance — re-check contents", "error");
      return;
    }
    const tracking = `TH${Date.now().toString().slice(-10)}`;
    setTrackingNumber(tracking);
    setLabelPrinted(true);
    showToast(`Label sent to printer · ${tracking}`);
  };

  const handleMarkPacked = () => {
    if (!labelPrinted) {
      showToast("Print label first", "warning");
      return;
    }

    const totalItems = activeOrder?.lines.reduce((sum, l) => sum + l.qty, 0) ?? 0;
    const isLargeOrder = totalItems >= 3;
    const isDailyClear = queue.length === 1;

    if (activeOrder) {
      const now = new Date();
      const h = now.getHours(), m = now.getMinutes();
      const packedAt = `${h % 12 || 12}:${m.toString().padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
      const record: PackedRecord = {
        orderId: activeOrder.orderId,
        customer: activeOrder.customer,
        channel: activeOrder.channel,
        toteBarcode: activeOrder.toteBarcode,
        lineCount: activeOrder.lines.length,
        trackingNumber,
        cartonSize: selectedCarton?.id ?? "M",
        weight: weight ?? 0,
        requiresGiftWrap: activeOrder.requiresGiftWrap,
        packedAt,
      };
      setPackedHistory((prev) => [record, ...prev]);
    }
    setQueue((prev) => prev.filter((o) => o.orderId !== activeOrder?.orderId));
    // Remove packed order from toteOrders list
    setToteOrders((prev) => prev.filter((o) => o.orderId !== activeOrder?.orderId));

    if (isDailyClear) {
      fireMilestoneConfetti(true);
    } else if (isLargeOrder) {
      fireMilestoneConfetti(false);
    }

    setScreen("packed-success");
  };

  const handleDamageSubmit = () => {
    if (!damageReason) {
      showToast("Select a reason", "warning");
      return;
    }
    if (activeOrder) {
      const now = new Date();
      const h = now.getHours(), m = now.getMinutes();
      const packedAt = `${h % 12 || 12}:${m.toString().padStart(2, "0")} ${h >= 12 ? "PM" : "AM"}`;
      const record: PackedRecord = {
        orderId: activeOrder.orderId,
        customer: activeOrder.customer,
        channel: activeOrder.channel,
        toteBarcode: activeOrder.toteBarcode,
        lineCount: activeOrder.lines.length,
        trackingNumber: "-",
        cartonSize: "-",
        weight: 0,
        requiresGiftWrap: activeOrder.requiresGiftWrap,
        packedAt,
        status: "Investigate",
        damageReason,
        damageRemark,
      };
      setPackedHistory((prev) => [record, ...prev]);
    }
    showToast("Damage reported · Supervisor notified");
    setQueue((prev) => prev.filter((o) => o.orderId !== activeOrder?.orderId));
    setTimeout(() => {
      setActiveOrder(null);
      setDamageReason("");
      setDamageRemark("");
      setDamagePhoto(null);
      setScreen("home");
    }, 1500);
  };

  const openScanner = (ctx: typeof scanCtx) => {
    setScanCtx(ctx);
    setShowScanner(true);
  };

  const getSimulatedValue = () => {
    if (scanCtx === "tote") return activeOrder ? activeOrder.toteBarcode : queue.length > 0 ? queue[0].toteBarcode : "TOTE-003";
    const nextLine = activeOrder?.lines.find((l) => l.scannedQty < l.qty);
    return nextLine?.isbn ?? "9780385333498";
  };

  const handleScan = (barcode: string) => {
    if (scanCtx === "tote") handleToteScan(barcode);
    else handleIsbnScan(barcode);
  };

  // ─── HOME ────────────────────────────────────────────────────────────────
  if (screen === "home") {
    const filteredHistory = packedHistory.filter((r) => {
      const q = historySearch.toLowerCase();
      return !q || r.orderId.toLowerCase().includes(q) || r.customer.toLowerCase().includes(q) || r.trackingNumber.toLowerCase().includes(q);
    });

    const sharedHeader = (
      <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-0 flex flex-col ">
        {/* Back button row — top left, above header content */}
        <div className="pb-4">
          <button
            onClick={onBackToRoles}
            className="flex items-center gap-1 text-xs text-gray-400 hover:text-gray-600 active:scale-95 transition-all py-1"
          >
            <ChevronLeft size={13} />
            Back to Roles
          </button>
        </div>
        <div className="flex items-center justify-between pb-4">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
              <span className="text-blue-600 text-sm font-medium">{displayName[0]}</span>
            </div>
            <div>
              <p className="text-xs text-gray-500">Pack Station · Zone A</p>
              <p className="font-semibold text-gray-900 text-sm leading-tight">{displayName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <button onClick={onSignOut} className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
              <LogOut size={16} className="text-gray-500" />
            </button>
          </div>
        </div>
        <div className="flex">
          {([{ id: "queue", label: "Waiting Queue" }, { id: "history", label: "History" }] as { id: PackTab; label: string }[]).map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex-1 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === id ? "border-gray-900 text-gray-900" : "border-transparent text-gray-400"
              }`}
            >
              {label}
              {id === "queue" && queue.length > 0 && (
                <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded-full bg-amber-100 text-amber-600">{queue.length}</span>
              )}
              {id === "history" && packedHistory.length > 0 && (
                <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">{packedHistory.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    );

    // ── QUEUE TAB ──
    if (activeTab === "queue") {
      return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
          {sharedHeader}
          <div className="flex-1 px-4 py-5 space-y-5 pb-8 overflow-y-auto">
            {/* Scan prompt */}
            <div className="bg-gray-900 rounded-2xl p-6 text-white text-center space-y-4">
              <Package size={40} className="mx-auto opacity-80" />
              <div>
                <h3 className="text-white">Scan Tote to Begin</h3>
                <p className="text-white/60 text-sm mt-1">Scan a tote arriving from the pick conveyor</p>
              </div>
              <button
                onClick={() => openScanner("tote")}
                className="w-full py-4 rounded-xl bg-white text-gray-900 font-medium active:scale-95 transition-transform"
              >
                Open Scanner
              </button>
            </div>

            {/* Waiting queue */}
            <div>
              <p className="text-sm font-medium text-gray-700 mb-3">Waiting ({queue.length})</p>
              <div className="space-y-2">
                {(() => {
                  // Group orders by tote to show multi-order totes together
                  const toteGroups: { toteBarcode: string; orders: PackOrder[]; arrivedAt: string }[] = [];
                  queue.forEach((order) => {
                    const existing = toteGroups.find((g) => g.toteBarcode === order.toteBarcode);
                    if (existing) {
                      existing.orders.push(order);
                    } else {
                      toteGroups.push({ toteBarcode: order.toteBarcode, orders: [order], arrivedAt: order.arrivedAt });
                    }
                  });
                  return toteGroups.map((group, idx) => (
                    <div key={group.toteBarcode} className="bg-white rounded-2xl p-4 flex items-center justify-between">
                      <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-gray-100 flex items-center justify-center">
                          <span className="text-sm font-semibold text-gray-500">#{idx + 1}</span>
                        </div>
                        <div>
                          <p className="font-semibold text-gray-900 text-sm font-mono tracking-wide">{group.toteBarcode}</p>
                          <div className="flex items-center gap-1.5 mt-1">
                            <Clock size={11} className="text-amber-500" />
                            <span className="text-xs text-amber-600">Arrived {group.arrivedAt}</span>
                          </div>
                        </div>
                      </div>
                      <div className="flex items-center gap-2">
                        {group.orders.length > 1 && (
                          <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-blue-50 text-blue-600">
                            {group.orders.length} orders
                          </span>
                        )}
                        <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-50 text-amber-600">Waiting</span>
                      </div>
                    </div>
                  ));
                })()}
                {queue.length === 0 && (
                  <div className="text-center py-10 text-gray-400">
                    <CheckCircle2 size={32} className="mx-auto mb-2" />
                    <p className="text-sm">Queue empty · All packed!</p>
                  </div>
                )}
              </div>
            </div>
          </div>

          <AnimatePresence>
            {showScanner && (
              <BarcodeScanner
                onScan={handleScan}
                onCancel={() => setShowScanner(false)}
                prompt="Scan tote barcode"
                simulatedValue={getSimulatedValue()}
              />
            )}
          </AnimatePresence>
          <Toast toast={toast} />
        </div>
      );
    }

    // ── HISTORY TAB ──
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        {sharedHeader}

        {/* Search + channel filter */}
        <div className="bg-white border-b border-gray-100 px-4 py-3 space-y-2">
          <div className="flex items-center gap-2 bg-gray-100 rounded-xl px-3 py-2">
            <Search size={15} className="text-gray-400 flex-shrink-0" />
            <input
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search order, customer, tracking…"
              className="flex-1 bg-transparent text-sm text-gray-700 placeholder-gray-400 outline-none"
            />
            {historySearch && (
              <button onClick={() => setHistorySearch("")}>
                <X size={14} className="text-gray-400" />
              </button>
            )}
          </div>
        </div>

        <div className="flex-1 px-4 py-4 space-y-3 overflow-y-auto pb-8">
          {filteredHistory.length === 0 ? (
            <div className="text-center py-16 space-y-2">
              <History size={36} className="text-gray-200 mx-auto" />
              <p className="text-sm text-gray-400">No packed orders yet today</p>
            </div>
          ) : (
            filteredHistory.map((record) => (
              <div key={record.orderId} className="bg-white rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <p className="font-semibold text-gray-900 text-sm">{record.orderId}</p>
                    <p className="text-xs text-gray-400 mt-0.5">{record.customer} · {record.channel}</p>
                  </div>
                  {record.status === "Investigate" ? (
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-amber-100 text-amber-700">Investigate</span>
                  ) : (
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">Packed</span>
                  )}
                </div>
                <div className="flex gap-4 flex-wrap">
                  <div>
                    <p className="text-base font-semibold text-gray-900">{record.lineCount}</p>
                    <p className="text-xs text-gray-400">Items</p>
                  </div>
                  <div className="w-px bg-gray-100" />
                  <div>
                    <p className="text-base font-semibold text-gray-900">{record.cartonSize}</p>
                    <p className="text-xs text-gray-400">Carton</p>
                  </div>
                  <div className="w-px bg-gray-100" />
                  <div>
                    <p className="text-base font-semibold text-gray-900">{record.weight} kg</p>
                    <p className="text-xs text-gray-400">Weight</p>
                  </div>
                  {record.requiresGiftWrap && (
                    <>
                      <div className="w-px bg-gray-100" />
                      <div className="flex items-center gap-1">
                        <Gift size={13} className="text-pink-400" />
                        <p className="text-xs text-pink-500 font-medium">Gift</p>
                      </div>
                    </>
                  )}
                </div>
                {record.status === "Investigate" && (record.damageReason || record.damageRemark) && (
                  <div className="bg-amber-50 rounded-xl px-3 py-2 space-y-0.5">
                    {record.damageReason && (
                      <p className="text-xs text-amber-700 font-medium capitalize">{record.damageReason.replace(/-/g, " ")}</p>
                    )}
                    {record.damageRemark && (
                      <p className="text-xs text-amber-600">{record.damageRemark}</p>
                    )}
                  </div>
                )}
                <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                  <p className="text-xs font-mono text-gray-400">{record.trackingNumber !== "-" ? record.trackingNumber : "—"}</p>
                  <p className="text-xs text-gray-400">{record.status === "Investigate" ? "Reported" : "Packed"} <span className="font-medium text-gray-600">{record.packedAt}</span></p>
                </div>
              </div>
            ))
          )}
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── TOTE ORDERS (Multi-order tote) ─────────────────────────────────────
  if (screen === "tote-orders" && toteOrders.length > 0) {
    const totalOrders = toteOrders.length;
    const totalItems = toteOrders.reduce((sum, o) => sum + o.lines.reduce((s, l) => s + l.qty, 0), 0);

    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <button onClick={() => { setToteOrders([]); setScreen("home"); }} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
              <ArrowLeft size={16} className="text-gray-600" />
            </button>
            <div>
              <p className="text-xs text-gray-500 font-mono">{toteOrders[0].toteBarcode}</p>
              <h3 className="text-gray-900">Multi-Order Tote</h3>
            </div>
          </div>
        </div>

        {/* Summary banner */}
        <div className="bg-blue-50 border-b border-blue-100 px-4 py-3">
          <div className="flex items-center gap-2 mb-2">
            <Package size={16} className="text-blue-500" />
            <span className="text-sm font-semibold text-blue-900">
              {totalOrders} orders · {totalItems} items total
            </span>
          </div>
          <p className="text-xs text-blue-600/70">
            Each order will be packed into its own carton with a separate label. Tap an order to start packing.
          </p>
        </div>

        <div className="flex-1 px-4 py-4 space-y-3 overflow-y-auto pb-8">
          {toteOrders.map((order, idx) => {
            const itemCount = order.lines.reduce((s, l) => s + l.qty, 0);
            return (
              <motion.button
                key={order.orderId}
                initial={{ opacity: 0, y: 12 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.08 }}
                onClick={() => startPackingOrder(order, idx)}
                className="w-full bg-white rounded-2xl p-4 text-left space-y-3 active:scale-[0.98] transition-transform border-2 border-transparent hover:border-blue-200"
              >
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-blue-100 flex items-center justify-center">
                      <span className="text-sm font-semibold text-blue-600">#{idx + 1}</span>
                    </div>
                    <div>
                      <p className="font-semibold text-gray-900 text-sm">{order.orderId}</p>
                      <p className="text-xs text-gray-500 mt-0.5">{order.customer}</p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-gray-100 text-gray-600">{order.channel}</span>
                    <ChevronRight size={16} className="text-gray-400" />
                  </div>
                </div>
                <div className="flex gap-4">
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{itemCount}</p>
                    <p className="text-xs text-gray-400">Items</p>
                  </div>
                  <div className="w-px bg-gray-100" />
                  <div>
                    <p className="text-sm font-semibold text-gray-900">{order.lines.length}</p>
                    <p className="text-xs text-gray-400">Lines</p>
                  </div>
                  {order.requiresGiftWrap && (
                    <>
                      <div className="w-px bg-gray-100" />
                      <div className="flex items-center gap-1">
                        <Gift size={13} className="text-pink-400" />
                        <p className="text-xs text-pink-500 font-medium">Gift</p>
                      </div>
                    </>
                  )}
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {order.lines.map((line) => (
                    <span key={line.isbn} className="text-xs bg-gray-50 text-gray-500 px-2 py-0.5 rounded-lg truncate max-w-[180px]">
                      {line.title}
                    </span>
                  ))}
                </div>
              </motion.button>
            );
          })}
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── VERIFY ISBN (Active Pack Screen) ─────────────────────────────────
  if (screen === "verify-isbn" && activeOrder) {
    const totalItems = activeOrder.lines.reduce((sum, l) => sum + l.qty, 0);
    const scannedItems = activeOrder.lines.reduce((sum, l) => sum + l.scannedQty, 0);

    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <button onClick={() => { setActiveOrder(null); setScreen(toteOrders.length > 1 ? "tote-orders" : "home"); }} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center flex-shrink-0">
              <ArrowLeft size={16} className="text-gray-600" />
            </button>
            <div>
              <p className="text-xs text-gray-500 font-mono">{activeOrder.toteBarcode}</p>
              <h3 className="text-gray-900">Verify Contents</h3>
            </div>
          </div>
          {/* Step indicator */}
          <div className="flex gap-1 mt-3">
            {["Verify", "Cartonize", "Weigh", "Label"].map((step, i) => (
              <div key={step} className={`flex-1 h-1 rounded-full ${i === 0 ? "bg-blue-500" : "bg-gray-200"}`} />
            ))}
          </div>
        </div>

        {/* Tote summary — revealed after scan */}
        <div className="bg-blue-50 border-b border-blue-100 px-4 py-3">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <Package size={16} className="text-blue-500" />
              <span className="text-sm font-semibold text-blue-900">{activeOrder.toteBarcode}</span>
              {toteOrders.length > 1 && (
                <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-blue-100 text-blue-600">
                  Order {currentOrderIndex + 1}/{toteOrders.length}
                </span>
              )}
            </div>
            <span className="text-xs font-medium px-2 py-0.5 rounded-full bg-blue-200 text-blue-700">{activeOrder.channel}</span>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div>
              <p className="text-xs text-blue-600/70">Order</p>
              <p className="text-sm font-medium text-blue-900">{activeOrder.orderId.split("-").pop()}</p>
            </div>
            <div>
              <p className="text-xs text-blue-600/70">Customer</p>
              <p className="text-sm font-medium text-blue-900 truncate">{activeOrder.customer}</p>
            </div>
            <div>
              <p className="text-xs text-blue-600/70">Progress</p>
              <p className="text-sm font-medium text-blue-900">{scannedItems}/{totalItems} items</p>
            </div>
          </div>
          {activeOrder.requiresGiftWrap && (
            <div className="flex items-center gap-1.5 mt-2 bg-pink-100 rounded-lg px-2.5 py-1 w-fit">
              <Gift size={12} className="text-pink-500" />
              <span className="text-xs font-medium text-pink-600">Gift wrap required</span>
            </div>
          )}
        </div>

        <div className="flex-1 overflow-y-auto px-4 py-4 space-y-3 pb-32">
          {mismatchIsbn && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              className="flex items-center gap-3 bg-red-50 border border-red-200 rounded-xl p-3"
            >
              <XCircle size={18} className="text-red-500 flex-shrink-0" />
              <p className="text-red-700 text-sm">Unexpected ISBN {mismatchIsbn} — remove from tote</p>
            </motion.div>
          )}

          <p className="text-sm font-medium text-gray-700">Expected Contents</p>
          {activeOrder.lines.map((line) => (
            <LineCard key={line.isbn} line={line} />
          ))}
        </div>

        {/* Action bar */}
        <div className="fixed bottom-0 left-0 right-0 bg-white border-t border-gray-100 p-4 space-y-2">
          <button
            onClick={() => openScanner("isbn")}
            className="w-full py-4 rounded-2xl bg-blue-500 text-white font-medium flex items-center justify-center gap-2 active:scale-98 transition-transform"
          >
            Scan ISBN
          </button>
          <div className="flex gap-2">
            <button
              onClick={() => { if (activeOrder) setScreen("damage-form"); }}
              className="flex-1 py-3 rounded-xl border border-amber-200 text-amber-600 text-sm font-medium flex items-center justify-center gap-1"
            >
              <AlertTriangle size={15} /> Report Damage
            </button>
            <button
              onClick={handleCartonize}
              disabled={!allVerified}
              className={`flex-1 py-3 rounded-xl font-medium text-sm flex items-center justify-center gap-1 transition-colors ${
                allVerified ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-400"
              }`}
            >
              Cartonize <ChevronRight size={15} />
            </button>
          </div>
        </div>

        <AnimatePresence>
          {showScanner && (
            <BarcodeScanner
              onScan={handleScan}
              onCancel={() => setShowScanner(false)}
              prompt="Scan book ISBN barcode"
              simulatedValue={getSimulatedValue()}
            />
          )}
        </AnimatePresence>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── GIFT WRAP ───────────────────────────────────────────────────────────
  if (screen === "gift-wrap") {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4">
          <div className="flex items-center gap-2">
            <Gift size={20} className="text-pink-500" />
            <h2 className="text-gray-900">Gift Wrap Required</h2>
          </div>
          <div className="flex gap-1 mt-3">
            {["Verify", "Gift Wrap", "Cartonize", "Weigh", "Label"].map((step, i) => (
              <div key={step} className={`flex-1 h-1 rounded-full ${i === 1 ? "bg-pink-500" : i < 1 ? "bg-blue-500" : "bg-gray-200"}`} />
            ))}
          </div>
        </div>
        <div className="flex-1 px-4 py-6 space-y-4">
          <div className="bg-pink-50 rounded-2xl p-4">
            <p className="font-medium text-pink-800">{activeOrder?.customer} requested gift wrap</p>
            <p className="text-sm text-pink-600 mt-1">Follow gift-wrap workflow before sealing</p>
          </div>
          {[
            "Wrap each item with tissue paper",
            "Place ribbon/bow on top",
            "Insert gift message card (if provided)",
            "Add branded gift sticker",
          ].map((step, i) => (
            <div key={i} className="flex items-start gap-3 bg-white rounded-xl p-3 border border-gray-100">
              <div className="w-6 h-6 rounded-full bg-pink-100 flex items-center justify-center flex-shrink-0 text-xs font-medium text-pink-600">
                {i + 1}
              </div>
              <p className="text-sm text-gray-700">{step}</p>
            </div>
          ))}
        </div>
        <div className="px-4 pb-8">
          <button
            onClick={() => { simulateWeight(); setScreen("weigh-label"); }}
            className="w-full py-4 rounded-2xl bg-gray-900 text-white font-medium active:scale-98 transition-transform"
          >
            Gift Wrap Complete — Cartonize
          </button>
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── CARTONIZE ───────────────────────────────────────────────────────────
  if (screen === "cartonize" && selectedCarton) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <button onClick={() => setScreen("verify-isbn")} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
              <ArrowLeft size={16} className="text-gray-600" />
            </button>
            <h2 className="text-gray-900">Cartonize</h2>
          </div>
          <div className="flex gap-1 mt-3">
            {["Verify", "Cartonize", "Weigh", "Label"].map((step, i) => (
              <div key={step} className={`flex-1 h-1 rounded-full ${i === 1 ? "bg-blue-500" : i < 1 ? "bg-blue-500" : "bg-gray-200"}`} />
            ))}
          </div>
        </div>

        <div className="flex-1 px-4 py-5 space-y-4">
          {/* Recommendation */}
          <div className="bg-blue-50 border-2 border-blue-200 rounded-2xl p-5">
            <div className="flex items-start justify-between mb-3">
              <div>
                <p className="text-xs text-blue-600 font-medium uppercase tracking-wider mb-1">Recommended</p>
                <h3 className="text-gray-900">{selectedCarton.name}</h3>
                <p className="text-sm text-gray-500 mt-0.5">{selectedCarton.dimensions}</p>
              </div>
              <Package size={32} className="text-blue-400 flex-shrink-0" />
            </div>
            <div className="grid grid-cols-3 gap-3 mb-4">
              {[
                { label: "Fill Rate", value: `${(selectedCarton as any).fillRate ?? 73}%` },
                { label: "Max Weight", value: `${selectedCarton.maxWeight}kg` },
                { label: "Tare", value: `${selectedCarton.tare}kg` },
              ].map(({ label, value }) => (
                <div key={label} className="bg-white rounded-xl p-2.5 text-center">
                  <p className="font-medium text-gray-900 text-sm">{value}</p>
                  <p className="text-xs text-gray-500">{label}</p>
                </div>
              ))}
            </div>
            <button
              onClick={handleAcceptCarton}
              className="w-full py-3.5 rounded-xl bg-blue-500 text-white font-medium active:scale-98 transition-transform"
            >
              Accept Carton
            </button>
          </div>

          {/* Override */}
          <div>
            <p className="text-sm text-gray-600 mb-2">Override selection</p>
            <div className="space-y-2">
              {CARTONS.filter((c) => c.id !== selectedCarton.id).map((c) => (
                <button
                  key={c.id}
                  onClick={() => setSelectedCarton({ ...c, fillRate: 60 })}
                  className="w-full flex items-center justify-between px-4 py-3 rounded-xl border border-gray-200 bg-white active:bg-gray-50 transition-colors"
                >
                  <span className="text-gray-900 text-sm">{c.name}</span>
                  <span className="text-gray-400 text-sm">{c.dimensions}</span>
                </button>
              ))}
            </div>
            <p className="text-xs text-gray-400 mt-2">Override writes an audit entry</p>
          </div>
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── WEIGH & LABEL ───────────────────────────────────────────────────────
  if (screen === "weigh-label") {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <button onClick={() => setScreen("cartonize")} className="w-8 h-8 rounded-full bg-gray-100 flex items-center justify-center">
              <ArrowLeft size={16} className="text-gray-600" />
            </button>
            <h2 className="text-gray-900">Weigh & Label</h2>
          </div>
          <div className="flex gap-1 mt-3">
            {["Verify", "Cartonize", "Weigh", "Label"].map((step, i) => (
              <div key={step} className={`flex-1 h-1 rounded-full ${i <= 2 ? "bg-blue-500" : "bg-gray-200"}`} />
            ))}
          </div>
        </div>

        <div className="flex-1 px-4 py-5 space-y-4">
          {/* Scale display */}
          <div className={`rounded-2xl p-5 border-2 ${
            weight === null ? "border-gray-200 bg-gray-50" :
            weightOk ? "border-emerald-200 bg-emerald-50" : "border-red-200 bg-red-50"
          }`}>
            <div className="flex items-center justify-between mb-4">
              <div className="flex items-center gap-2">
                <Scale size={20} className="text-gray-600" />
                <span className="text-sm font-medium text-gray-700">Pack Scale</span>
              </div>
              <button onClick={simulateWeight} className="p-1.5 rounded-lg bg-white border border-gray-200">
                <RefreshCw size={14} className="text-gray-500" />
              </button>
            </div>

            {weight !== null ? (
              <div className="text-center">
                <p className="text-4xl font-light text-gray-900">{weight.toFixed(2)} <span className="text-lg text-gray-500">kg</span></p>
                <div className="flex justify-between mt-4 text-sm">
                  <div className="text-left">
                    <p className="text-gray-500 text-xs">Expected</p>
                    <p className="font-medium text-gray-900">{expectedWeight.toFixed(2)} kg</p>
                  </div>
                  <div className="text-center">
                    <p className="text-gray-500 text-xs">Variance</p>
                    <p className={`font-medium ${weightOk ? "text-emerald-600" : "text-red-600"}`}>
                      {variance !== null ? (variance >= 0 ? "+" : "") + variance.toFixed(1) + "%" : "—"}
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-gray-500 text-xs">Status</p>
                    <p className={`font-medium ${weightOk ? "text-emerald-600" : "text-red-600"}`}>
                      {weightOk ? "OK ✓" : "OUT OF RANGE"}
                    </p>
                  </div>
                </div>
              </div>
            ) : (
              <div className="text-center py-4">
                <p className="text-gray-400 text-sm">Place carton on scale</p>
                <button
                  onClick={simulateWeight}
                  className="mt-3 px-4 py-2 rounded-lg bg-white border border-gray-200 text-sm text-gray-700"
                >
                  Read Scale
                </button>
              </div>
            )}
          </div>

          {/* Packing inserts */}
          {activeOrder?.requiresGiftWrap && (
            <div className="flex items-center gap-3 px-4 py-3 bg-white rounded-xl border border-gray-100">
              <Gift size={16} className="text-pink-400" />
              <span className="flex-1 text-sm text-gray-700">Gift Message Card</span>
              <CheckCircle2 size={16} className="text-emerald-500" />
            </div>
          )}

          {/* Label */}
          {labelPrinted && trackingNumber && (
            <motion.div
              initial={{ opacity: 0, scale: 0.95 }}
              animate={{ opacity: 1, scale: 1 }}
              className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 text-center"
            >
              <CheckCircle2 size={24} className="text-emerald-500 mx-auto mb-2" />
              <p className="text-sm font-medium text-emerald-800">Label printed</p>
              <p className="font-mono text-xs text-emerald-600 mt-1">{trackingNumber}</p>
            </motion.div>
          )}
        </div>

        {/* Action bar */}
        <div className="px-4 pb-8 space-y-2">
          {!labelPrinted ? (
            <button
              onClick={handlePrintLabel}
              disabled={weight === null || !weightOk}
              className={`w-full py-4 rounded-2xl font-medium flex items-center justify-center gap-2 transition-colors ${
                weight !== null && weightOk
                  ? "bg-gray-900 text-white active:scale-98"
                  : "bg-gray-100 text-gray-400"
              }`}
            >
              <Printer size={18} />
              Print Label
            </button>
          ) : (
            <SwipeToSeal onSeal={handleMarkPacked} />
          )}
          <button
            onClick={() => setScreen("damage-form")}
            className="w-full py-3 rounded-xl border border-amber-200 text-amber-600 text-sm font-medium flex items-center justify-center gap-1"
          >
            <AlertTriangle size={15} /> Report Damage / Repack
          </button>
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── DAMAGE FORM ─────────────────────────────────────────────────────────
  if (screen === "damage-form") {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-amber-50 border-b border-amber-100 px-4 pt-12 pb-4 flex items-center gap-3">
          <button onClick={() => setScreen("verify-isbn")} className="w-8 h-8 rounded-full bg-white flex items-center justify-center">
            <ArrowLeft size={16} className="text-gray-600" />
          </button>
          <div>
            <div className="flex items-center gap-2">
              <AlertTriangle size={16} className="text-amber-500" />
              <h3 className="text-gray-900">Report Damage / Repack</h3>
            </div>
            <p className="text-xs text-gray-500">{activeOrder?.orderId}</p>
          </div>
        </div>

        <div className="flex-1 px-4 py-5 space-y-4">
          <div>
            <label className="text-sm text-gray-600 mb-2 block">Reason Code *</label>
            <div className="space-y-2">
              {[
                { val: "damaged-shelf", label: "Damaged on shelf" },
                { val: "damaged-transit", label: "Damaged in transit" },
                { val: "mis-pick", label: "Mis-pick" },
                { val: "customer-note", label: "Customer note / request" },
              ].map(({ val, label }) => (
                <button
                  key={val}
                  onClick={() => setDamageReason(val)}
                  className={`w-full flex items-center gap-3 px-4 py-3 rounded-xl border-2 text-left transition-colors ${
                    damageReason === val ? "border-amber-500 bg-amber-50" : "border-gray-200 bg-white"
                  }`}
                >
                  <div className={`w-4 h-4 rounded-full border-2 flex-shrink-0 ${
                    damageReason === val ? "border-amber-500 bg-amber-500" : "border-gray-300"
                  }`} />
                  <span className="text-sm text-gray-900">{label}</span>
                </button>
              ))}
            </div>
          </div>

          <div>
            <label className="text-sm text-gray-600 mb-2 block">Remark (optional)</label>
            <textarea
              value={damageRemark}
              onChange={(e) => setDamageRemark(e.target.value)}
              placeholder="Add any additional notes about the damage or repack request…"
              rows={3}
              className="w-full border-2 border-gray-200 rounded-xl px-4 py-3 text-sm text-gray-900 placeholder-gray-400 outline-none focus:border-amber-400 resize-none transition-colors"
            />
          </div>

          <div>
            <label className="text-sm text-gray-600 mb-2 block">Photo (optional)</label>
            {damagePhoto ? (
              <div className="relative rounded-xl overflow-hidden border-2 border-amber-200">
                <img src={damagePhoto} alt="Damage" className="w-full object-cover max-h-48" />
                <button
                  onClick={() => setDamagePhoto(null)}
                  className="absolute top-2 right-2 w-7 h-7 rounded-full bg-gray-900/60 flex items-center justify-center"
                >
                  <X size={14} className="text-white" />
                </button>
              </div>
            ) : (
              <label className="w-full py-8 border-2 border-dashed border-gray-200 rounded-xl flex flex-col items-center gap-2 text-gray-400 active:bg-gray-50 cursor-pointer">
                <Camera size={24} />
                <span className="text-sm">Tap to attach photo</span>
                <input
                  type="file"
                  accept="image/*"
                  capture="environment"
                  className="hidden"
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (!file) return;
                    const reader = new FileReader();
                    reader.onload = (ev) => setDamagePhoto(ev.target?.result as string);
                    reader.readAsDataURL(file);
                  }}
                />
              </label>
            )}
          </div>

          <div>
            <label className="text-sm text-gray-600 mb-2 flex items-center justify-between">
              Escalate to Supervisor
              <button className="w-12 h-6 rounded-full bg-amber-500">
                <span className="block w-5 h-5 rounded-full bg-white shadow m-0.5 translate-x-6" />
              </button>
            </label>
          </div>
        </div>

        <div className="px-4 pb-8">
          <button
            onClick={handleDamageSubmit}
            disabled={!damageReason}
            className={`w-full py-4 rounded-2xl font-medium transition-colors ${
              damageReason ? "bg-amber-500 text-white active:scale-98" : "bg-gray-100 text-gray-400"
            }`}
          >
            Submit Report
          </button>
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── PACKED SUCCESS ───────────────────────────────────────────────────────
  if (screen === "packed-success") {
    const remainingInTote = toteOrders.filter((o) => o.orderId !== activeOrder?.orderId);
    const hasMoreInTote = remainingInTote.length > 0;

    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6 gap-6">
        <motion.div
          initial={{ scale: 0.5, opacity: 0 }}
          animate={{ scale: 1, opacity: 1 }}
          transition={{ type: "spring", stiffness: 200 }}
          className="w-24 h-24 rounded-full bg-emerald-100 flex items-center justify-center"
        >
          <CheckCircle2 size={48} className="text-emerald-500" />
        </motion.div>
        <div className="text-center">
          <h2 className="text-gray-900 mb-1">Order Packed!</h2>
          <p className="text-gray-500 text-sm">Move carton to dispatch area · sort by carrier</p>
        </div>
        {trackingNumber && (
          <div className="bg-gray-50 rounded-2xl px-6 py-4 text-center w-full">
            <p className="text-xs text-gray-500 mb-1">Tracking Number</p>
            <p className="font-mono font-medium text-gray-900">{trackingNumber}</p>
          </div>
        )}

        {hasMoreInTote && (
          <div className="bg-amber-50 border border-amber-200 rounded-2xl px-6 py-4 text-center w-full">
            <p className="text-sm font-medium text-amber-800">
              {remainingInTote.length} more order{remainingInTote.length > 1 ? "s" : ""} remaining in this tote
            </p>
            <p className="text-xs text-amber-600 mt-1">
              {remainingInTote.map((o) => o.orderId.split("-").pop()).join(", ")}
            </p>
          </div>
        )}

        {hasMoreInTote ? (
          <button
            onClick={() => {
              setActiveOrder(null);
              setWeight(null);
              setLabelPrinted(false);
              setTrackingNumber("");
              setSelectedCarton(null);
              setDamageReason("");
              setDamageRemark("");
              setDamagePhoto(null);
              setMismatchIsbn("");
              setToteOrders(remainingInTote);
              setCurrentOrderIndex(0);
              setScreen("tote-orders");
            }}
            className="w-full py-4 rounded-2xl bg-blue-500 text-white font-medium active:scale-95 transition-transform flex items-center justify-center gap-2"
          >
            <Package size={18} />
            Next Order in Tote ({remainingInTote.length} left)
          </button>
        ) : (
          <button
            onClick={() => {
              setActiveOrder(null);
              setWeight(null);
              setLabelPrinted(false);
              setTrackingNumber("");
              setSelectedCarton(null);
              setDamageReason("");
              setDamageRemark("");
              setDamagePhoto(null);
              setMismatchIsbn("");
              setToteOrders([]);
              setCurrentOrderIndex(0);
              setScreen("home");
            }}
            className="w-full py-4 rounded-2xl bg-gray-900 text-white font-medium active:scale-95 transition-transform"
          >
            Pack Next Order
          </button>
        )}
        <Toast toast={toast} />
      </div>
    );
  }

  return null;
}

function LineCard({ line }: { line: OrderLine }) {
  const done = line.scannedQty >= line.qty;
  return (
    <div className={`rounded-2xl border-2 p-4 flex items-center gap-4 transition-colors ${
      done ? "border-emerald-200 bg-emerald-50" : "border-gray-100 bg-white"
    }`}>
      <div className="w-12 h-16 rounded-lg flex items-center justify-center flex-shrink-0" style={{ backgroundColor: line.coverColor + "20" }}>
        <div className="w-8 h-12 rounded" style={{ backgroundColor: line.coverColor }} />
      </div>
      <div className="flex-1 min-w-0">
        <p className="text-sm font-medium text-gray-900 leading-snug">{line.title}</p>
        <p className="text-xs text-gray-500">{line.author}</p>
        <p className="text-xs font-mono text-gray-400 mt-0.5">{line.isbn}</p>
        <div className="flex items-center gap-3 mt-2">
          <div className="flex items-center gap-1">
            {Array.from({ length: line.qty }).map((_, i) => (
              <div
                key={i}
                className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs ${
                  i < line.scannedQty ? "bg-emerald-500 text-white" : "bg-gray-200 text-gray-400"
                }`}
              >
                {i < line.scannedQty ? "✓" : i + 1}
              </div>
            ))}
          </div>
          <span className="text-xs text-gray-500">{line.scannedQty}/{line.qty}</span>
        </div>
      </div>
      {done && <CheckCircle2 size={22} className="text-emerald-500 flex-shrink-0" />}
    </div>
  );
}

function Toast({ toast }: { toast: { msg: string; type: "success" | "error" | "warning" } | null }) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          className={`fixed bottom-6 left-4 right-4 z-50 px-4 py-3 rounded-2xl shadow-lg flex items-center gap-3 ${
            toast.type === "error" ? "bg-red-500 text-white" :
            toast.type === "warning" ? "bg-amber-500 text-white" : "bg-gray-900 text-white"
          }`}
        >
          {toast.type === "error" ? <XCircle size={18} /> : toast.type === "warning" ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <p className="text-sm font-medium">{toast.msg}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
