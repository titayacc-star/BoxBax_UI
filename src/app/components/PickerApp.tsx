import { useState, useCallback } from "react";
import { motion, AnimatePresence } from "motion/react";
import {
  ArrowUp, ArrowLeft, ArrowRight, RotateCcw, CheckCircle2,
  AlertTriangle, ChevronRight, MapPin,
  Wifi, WifiOff, LogOut, Package, Clock, Home, History, Search, X, ChevronLeft
} from "lucide-react";
import { BarcodeScanner } from "./BarcodeScanner";
import { PICK_TOURS, PickTour, TourStop } from "./mockData";

type Screen = "home" | "scan-tote" | "active-tour" | "short-pick" | "tour-complete" | "scan-drop";
type BottomTab = "home" | "history";

interface PickerAppProps {
  username: string;
  displayName: string;
  onSignOut: () => void;
  onBackToRoles: () => void;
}

export function PickerApp({ username, displayName, onSignOut, onBackToRoles }: PickerAppProps) {
  const [screen, setScreen] = useState<Screen>("home");
  const [activeTab, setActiveTab] = useState<BottomTab>("home");
  const [historySearch, setHistorySearch] = useState("");
  const [historyWaveFilter, setHistoryWaveFilter] = useState<string | null>(null);
  const [tours, setTours] = useState<PickTour[]>(PICK_TOURS);
  const [activeTour, setActiveTour] = useState<PickTour | null>(null);
  const [currentStopIdx, setCurrentStopIdx] = useState(0);
  const [toteBarcode, setToteBarcode] = useState("");
  const [scannerContext, setScannerContext] = useState<"tote" | "shelf" | "isbn" | "drop">("tote");
  const [showScanner, setShowScanner] = useState(false);
  const [scanStep, setScanStep] = useState<"shelf" | "isbn" | "qty" | "done">("shelf");
  const [confirmedQty, setConfirmedQty] = useState(1);
  const [shortPickStop, setShortPickStop] = useState<TourStop | null>(null);
  const [offline, setOffline] = useState(false);
  const [toast, setToast] = useState<{ msg: string; type: "success" | "error" } | null>(null);
  const [cartItems, setCartItems] = useState<Array<{ id: string; title: string; coverColor: string; qty: number }>>([]);
  const [flyingBook, setFlyingBook] = useState<{ id: string; title: string; coverColor: string; qty: number } | null>(null);
  const [justCompletedZone, setJustCompletedZone] = useState<string | null>(null);

  const showToast = useCallback((msg: string, type: "success" | "error" = "success") => {
    setToast({ msg, type });
    setTimeout(() => setToast(null), 2200);
  }, []);

  const currentStop = activeTour?.stops[currentStopIdx];

  const handleStartTour = () => {
    const nextTour = tours.find((t) => t.status === "pending");
    if (!nextTour) return;
    setActiveTour(nextTour);
    setScannerContext("tote");
    setScreen("scan-tote");
  };

  const handleToteScan = (barcode: string) => {
    setToteBarcode(barcode);
    setShowScanner(false);
    showToast(`Tote ${barcode} paired`);
    setTours((prev) => prev.map((t) => t.id === activeTour?.id ? { ...t, status: "in_progress" } : t));
    setCurrentStopIdx(0);
    setScanStep("shelf");
    setCartItems([]);
    setFlyingBook(null);
    setJustCompletedZone(null);
    setScreen("active-tour");
  };

  const handleShelfScan = (barcode: string) => {
    setShowScanner(false);
    if (!currentStop) return;
    const expected = currentStop.shelfAddress.replace(/-/g, "").toLowerCase();
    const scanned = barcode.replace(/-/g, "").toLowerCase();
    if (scanned === expected || barcode === currentStop.shelfAddress) {
      showToast("Shelf confirmed ✓");
      setActiveTour((prev) => {
        if (!prev) return prev;
        const stops = [...prev.stops];
        stops[currentStopIdx] = { ...stops[currentStopIdx], scannedShelf: true };
        return { ...prev, stops };
      });
      setScanStep("isbn");
    } else {
      showToast("Wrong shelf — check address", "error");
    }
  };

  const handleIsbnScan = (barcode: string) => {
    setShowScanner(false);
    if (!currentStop) return;
    if (barcode === currentStop.isbn) {
      showToast("ISBN verified ✓");
      setActiveTour((prev) => {
        if (!prev) return prev;
        const stops = [...prev.stops];
        stops[currentStopIdx] = { ...stops[currentStopIdx], scannedIsbn: true };
        return { ...prev, stops };
      });
      setConfirmedQty(currentStop.qty);
      setScanStep("qty");
    } else {
      showToast("ISBN mismatch — try again", "error");
    }
  };

  const handleQtyConfirm = () => {
    if (!currentStop) return;
    
    setFlyingBook({
      id: currentStop.id,
      title: currentStop.title,
      coverColor: currentStop.coverColor,
      qty: confirmedQty
    });

    setActiveTour((prev) => {
      if (!prev) return prev;
      const stops = [...prev.stops];
      stops[currentStopIdx] = { ...stops[currentStopIdx], status: "picked" };
      return { ...prev, stops };
    });
    showToast(`${confirmedQty} × picked ✓`);
    setScanStep("done");
  };

  const handleDropScan = (_barcode: string) => {
    setShowScanner(false);
    showToast("Tote handed off to Pack Zone ✓");
    const completedId = activeTour?.id;
    const now = new Date();
    const h = now.getHours(), m = now.getMinutes();
    const ampm = h >= 12 ? "PM" : "AM";
    const completedAt = `${h % 12 || 12}:${m.toString().padStart(2, "0")} ${ampm}`;
    setTours((prev) => prev.map((t) => t.id === completedId ? { ...t, status: "complete", completedAt } : t));
    setTimeout(() => {
      setActiveTour(null);
      setToteBarcode("");
      setScreen("home");
    }, 1200);
  };

  const handleNextStop = () => {
    if (!activeTour) return;
    const nextIdx = currentStopIdx + 1;
    if (nextIdx >= activeTour.stops.length) {
      setScreen("tour-complete");
    } else {
      setCurrentStopIdx(nextIdx);
      setScanStep("shelf");
      setConfirmedQty(1);
    }
  };

  const handleShortPick = (resolution: "skip" | "supervisor" | "substitute") => {
    if (!currentStop) return;
    setActiveTour((prev) => {
      if (!prev) return prev;
      const stops = [...prev.stops];
      stops[currentStopIdx] = { ...stops[currentStopIdx], status: "short-missing" };
      return { ...prev, stops };
    });
    if (resolution === "supervisor") {
      showToast("Supervisor notified");
    } else if (resolution === "substitute") {
      showToast("Substitute approved");
    }
    setScreen("active-tour");
    handleNextStop();
  };

  const openScanner = (ctx: typeof scannerContext) => {
    setScannerContext(ctx);
    setShowScanner(true);
  };

  const getSimulatedValue = () => {
    if (scannerContext === "tote") return "TOTE-001";
    if (scannerContext === "shelf") return currentStop?.shelfAddress ?? "A01-B01-S01-P01";
    if (scannerContext === "isbn") return currentStop?.isbn ?? "9780385333498";
    if (scannerContext === "drop") return activeTour?.dropZone ?? "PACK-ZONE-A";
    return "SCAN-001";
  };

  const handleScan = (barcode: string) => {
    if (scannerContext === "tote") handleToteScan(barcode);
    else if (scannerContext === "shelf") handleShelfScan(barcode);
    else if (scannerContext === "isbn") handleIsbnScan(barcode);
    else if (scannerContext === "drop") handleDropScan(barcode);
  };

  const directionIcon = (dir: TourStop["direction"]) => {
    const cls = "w-16 h-16";
    if (dir === "straight") return <ArrowUp className={cls} />;
    if (dir === "left") return <ArrowLeft className={cls} />;
    if (dir === "right") return <ArrowRight className={cls} />;
    return <RotateCcw className={cls} />;
  };

  const pendingTours = tours.filter((t) => t.status === "pending");
  const activeTours = tours.filter((t) => t.status === "pending" || t.status === "in_progress");
  const completedTours = tours.filter((t) => t.status === "complete");
  const historyWaves = [...new Set(completedTours.map((t) => t.waveNumber))];
  const filteredHistory = completedTours.filter((t) => {
    const q = historySearch.toLowerCase();
    const matchSearch = !q || t.id.toLowerCase().includes(q) || t.waveNumber.toLowerCase().includes(q);
    const matchWave = !historyWaveFilter || t.waveNumber === historyWaveFilter;
    return matchSearch && matchWave;
  });

  const formatCutoff = (time: string | undefined) => {
    if (!time) return "—";
    const [h, m] = time.split(":").map(Number);
    const ampm = h >= 12 ? "PM" : "AM";
    const hour = h % 12 || 12;
    return `${hour}:${m.toString().padStart(2, "0")} ${ampm}`;
  };

  // ─── HOME ─────────────────────────────────────────────────────────────────
  if (screen === "home") {
    const sharedHeader = (
      <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-0 flex flex-col">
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
        <div className="flex items-center justify-between pb-3">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 rounded-full bg-blue-100 flex items-center justify-center flex-shrink-0">
              <span className="text-blue-600 text-sm font-medium">{displayName[0]}</span>
            </div>
            <div>
              <p className="text-xs text-gray-500">Good morning,</p>
              <p className="font-semibold text-gray-900 text-sm leading-tight">{displayName}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {offline ? <WifiOff size={16} className="text-amber-500" /> : <Wifi size={16} className="text-emerald-500" />}
            <button
              onClick={onSignOut}
              className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center text-gray-500 active:scale-95 transition-transform"
            >
              <LogOut size={16} />
            </button>
          </div>
        </div>
        {/* Tab bar */}
        <div className="flex">
          {([{ id: "home", label: "In My Tour" }, { id: "history", label: "History" }] as { id: BottomTab; label: string }[]).map(({ id, label }) => (
            <button
              key={id}
              onClick={() => setActiveTab(id)}
              className={`flex-1 py-2.5 text-sm font-medium border-b-2 transition-colors ${
                activeTab === id ? "border-gray-900 text-gray-900" : "border-transparent text-gray-400"
              }`}
            >
              {label}
              {id === "history" && completedTours.length > 0 && (
                <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded-full bg-gray-100 text-gray-500">{completedTours.length}</span>
              )}
              {id === "home" && activeTours.length > 0 && (
                <span className="ml-1.5 text-xs px-1.5 py-0.5 rounded-full bg-blue-100 text-blue-600">{activeTours.length}</span>
              )}
            </button>
          ))}
        </div>
      </div>
    );

    // ── IN MY TOUR TAB ──
    if (activeTab === "home") {
      return (
        <div className="min-h-screen bg-gray-50 flex flex-col">
          {sharedHeader}
          <div className="flex-1 px-4 py-5 space-y-5 pb-8 overflow-y-auto">
            {/* Start button */}
            {pendingTours.length > 0 ? (
              <button
                onClick={handleStartTour}
                className="w-full py-5 rounded-2xl bg-gray-900 text-white font-medium text-lg active:scale-98 transition-transform flex items-center justify-center gap-3"
              >
                <Package size={22} />
                Start Next Tour
              </button>
            ) : (
              <div className="w-full py-5 rounded-2xl bg-gray-100 text-gray-400 text-center text-sm">
                No pending tours
              </div>
            )}

            {/* Active tour list */}
            <div>
              <div className="flex items-center justify-between mb-3">
                <div className="flex items-center gap-2">
                  <p className="text-sm font-medium text-gray-700">In My Tour</p>
                  <span className="min-w-[20px] h-5 px-1.5 rounded-full bg-gray-200 text-gray-600 text-xs font-semibold flex items-center justify-center">
                    {activeTours.length}
                  </span>
                </div>
              </div>

              {activeTours.length === 0 ? (
                <div className="text-center py-12 text-gray-400 text-sm">All tours completed today</div>
              ) : (
                <div className="space-y-3">
                  <AnimatePresence initial={false}>
                    {activeTours.map((tour, idx) => {
                      const isNext = tour.status === "pending" && idx === activeTours.findIndex(t => t.status === "pending");
                      const chipColor = tour.status === "in_progress" ? "bg-blue-100 text-blue-700" :
                        isNext ? "bg-amber-100 text-amber-700" : "bg-gray-100 text-gray-500";
                      const chipLabel = tour.status === "in_progress" ? "In Progress" : isNext ? "Next" : "Pending";
                      return (
                        <motion.div
                          key={tour.id}
                          layout
                          initial={{ opacity: 0, y: -8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ duration: 0.3 }}
                          className="bg-white rounded-2xl p-4 space-y-3"
                        >
                          <div className="flex items-center justify-between">
                            <div>
                              <p className="font-semibold text-gray-900 text-sm">{tour.id}</p>
                              <p className="text-xs text-gray-400 mt-0.5">{tour.waveNumber}</p>
                            </div>
                            {chipLabel !== "Pending" && (
                              <span className={`text-xs font-medium px-2.5 py-1 rounded-full ${chipColor}`}>{chipLabel}</span>
                            )}
                          </div>
                          <div className="flex gap-4">
                            <div>
                              <p className="text-base font-semibold text-gray-900">{tour.stopCount}</p>
                              <p className="text-xs text-gray-400">Stops</p>
                            </div>
                            <div className="w-px bg-gray-100" />
                            <div>
                              <p className="text-base font-semibold text-gray-900">{tour.lineCount}</p>
                              <p className="text-xs text-gray-400">Items</p>
                            </div>
                            <div className="w-px bg-gray-100" />
                            <div>
                              <p className="text-base font-semibold text-gray-900">{tour.dropZone.replace("PACK-ZONE-", "Zone ")}</p>
                              <p className="text-xs text-gray-400">Drop Zone</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-1.5 pt-2 border-t border-gray-100">
                            <Clock size={12} className="text-gray-400 flex-shrink-0" />
                            <p className="text-xs text-gray-500">
                              Cutoff <span className="font-medium text-gray-700">{formatCutoff(tour.cutoffTime)}</span>
                            </p>
                          </div>
                        </motion.div>
                      );
                    })}
                  </AnimatePresence>
                </div>
              )}
            </div>
          </div>
          <Toast toast={toast} />
        </div>
      );
    }

    // ── HISTORY TAB ──
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        {sharedHeader}

        {/* Search + wave filter */}
        <div className="bg-white border-b border-gray-100 px-4 py-3 space-y-2">
          <div className="flex items-center gap-2 bg-gray-100 rounded-xl px-3 py-2">
            <Search size={15} className="text-gray-400 flex-shrink-0" />
            <input
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search tour or wave…"
              className="flex-1 bg-transparent text-sm text-gray-700 placeholder-gray-400 outline-none"
            />
            {historySearch && (
              <button onClick={() => setHistorySearch("")}>
                <X size={14} className="text-gray-400" />
              </button>
            )}
          </div>
          {historyWaves.length > 1 && (
            <div className="flex gap-2 overflow-x-auto pb-0.5 no-scrollbar">
              <button
                onClick={() => setHistoryWaveFilter(null)}
                className={`flex-shrink-0 text-xs px-3 py-1 rounded-full font-medium transition-colors ${
                  !historyWaveFilter ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500"
                }`}
              >
                All
              </button>
              {historyWaves.map((w) => (
                <button
                  key={w}
                  onClick={() => setHistoryWaveFilter(historyWaveFilter === w ? null : w)}
                  className={`flex-shrink-0 text-xs px-3 py-1 rounded-full font-medium transition-colors ${
                    historyWaveFilter === w ? "bg-gray-900 text-white" : "bg-gray-100 text-gray-500"
                  }`}
                >
                  {w}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex-1 px-4 py-4 space-y-3 overflow-y-auto pb-8">
          {filteredHistory.length === 0 ? (
            <div className="text-center py-16 space-y-2">
              <History size={36} className="text-gray-200 mx-auto" />
              <p className="text-sm text-gray-400">No completed tours yet</p>
            </div>
          ) : (
            filteredHistory.map((tour) => {
              const pickedCount = tour.stops.filter(s => s.status === "picked").length;
              const shortCount = tour.stops.filter(s => s.status === "short-missing").length;
              return (
                <div key={tour.id} className="bg-white rounded-2xl p-4 space-y-3">
                  <div className="flex items-center justify-between">
                    <div>
                      <p className="font-semibold text-gray-900 text-sm">{tour.id}</p>
                      <p className="text-xs text-gray-400 mt-0.5">{tour.waveNumber}</p>
                    </div>
                    <span className="text-xs font-medium px-2.5 py-1 rounded-full bg-emerald-100 text-emerald-700">Done</span>
                  </div>
                  <div className="flex gap-4">
                    <div>
                      <p className="text-base font-semibold text-gray-900">{pickedCount}</p>
                      <p className="text-xs text-gray-400">Picked</p>
                    </div>
                    {shortCount > 0 && (
                      <>
                        <div className="w-px bg-gray-100" />
                        <div>
                          <p className="text-base font-semibold text-amber-500">{shortCount}</p>
                          <p className="text-xs text-gray-400">Short</p>
                        </div>
                      </>
                    )}
                    <div className="w-px bg-gray-100" />
                    <div>
                      <p className="text-base font-semibold text-gray-900">{tour.lineCount}</p>
                      <p className="text-xs text-gray-400">Items</p>
                    </div>
                    <div className="w-px bg-gray-100" />
                    <div>
                      <p className="text-base font-semibold text-gray-900">{tour.dropZone.replace("PACK-ZONE-", "Zone ")}</p>
                      <p className="text-xs text-gray-400">Drop Zone</p>
                    </div>
                  </div>
                  <div className="flex items-center justify-between pt-2 border-t border-gray-100">
                    <div className="flex items-center gap-1.5">
                      <Clock size={12} className="text-gray-400" />
                      <p className="text-xs text-gray-500">Cutoff <span className="font-medium text-gray-700">{formatCutoff(tour.cutoffTime)}</span></p>
                    </div>
                    {tour.completedAt && (
                      <p className="text-xs text-gray-400">Completed <span className="font-medium text-gray-600">{tour.completedAt}</span></p>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── SCAN TOTE ─────────────────────────────────────────────────────────
  if (screen === "scan-tote") {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4 flex items-center gap-3">
          <button onClick={() => setScreen("home")} className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
            <ArrowLeft size={18} className="text-gray-600" />
          </button>
          <h2 className="text-gray-900">Pair Tote</h2>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6">
          <div className="w-24 h-24 rounded-3xl bg-blue-50 flex items-center justify-center">
            <Package size={48} className="text-blue-500" />
          </div>
          <div className="text-center">
            <h3 className="text-gray-900 mb-1">Scan Empty Tote</h3>
            <p className="text-gray-500 text-sm">Scan the barcode on an empty tote to begin {activeTour?.id}</p>
          </div>
          <button
            onClick={() => openScanner("tote")}
            className="w-full py-4 rounded-2xl bg-gray-900 text-white font-medium text-base active:scale-95 transition-transform"
          >
            Open Scanner
          </button>
          <div className="w-full rounded-2xl bg-amber-50 border border-amber-100 p-3">
            <p className="text-xs text-amber-700">Tote must have status "available". In-use totes will be rejected.</p>
          </div>
        </div>
        <AnimatePresence>
          {showScanner && (
            <BarcodeScanner
              onScan={handleScan}
              onCancel={() => setShowScanner(false)}
              prompt="Scan empty tote barcode"
              simulatedValue={getSimulatedValue()}
            />
          )}
        </AnimatePresence>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── ACTIVE TOUR ───────────────────────────────────────────────────────
  if (screen === "active-tour" && currentStop && activeTour) {
    const completedStops = activeTour.stops.filter((s) => s.status === "picked" || s.status === "short-missing").length;
    const progress = (completedStops / activeTour.stops.length) * 100;

    return (
      <div className="min-h-screen bg-white flex flex-col">
        {/* Progress header */}
        <div className="px-4 pt-12 pb-3 bg-white">
          <div className="flex items-center justify-between mb-3">
            <div>
              <p className="text-xs text-gray-500">{activeTour.id} · {toteBarcode}</p>
              <p className="font-medium text-gray-900">Stop {currentStopIdx + 1} of {activeTour.stops.length}</p>
            </div>
            <button
              onClick={() => { setShortPickStop(currentStop); setScreen("short-pick"); }}
              className="px-3 py-1.5 rounded-xl bg-amber-50 text-amber-600 text-sm font-medium"
            >
              Short Pick
            </button>
          </div>
          <div className="h-1.5 bg-gray-100 rounded-full overflow-hidden">
            <motion.div
              className="h-full bg-blue-500 rounded-full"
              animate={{ width: `${progress}%` }}
              transition={{ duration: 0.4 }}
            />
          </div>
        </div>

        {/* Direction + Shelf */}
        <div className="flex-1 flex flex-col px-4 py-4 gap-4">
          {/* Direction card */}
          <div className="rounded-2xl bg-gray-50 p-6 flex items-center gap-5">
            <div className={`text-gray-700 ${scanStep !== "shelf" ? "text-gray-300" : ""}`}>
              {directionIcon(currentStop.direction)}
            </div>
            <div>
              <p className="text-xs text-gray-500 mb-1">Navigate to</p>
              <p className="font-mono font-medium text-gray-900 text-xl tracking-wider">{currentStop.shelfAddress}</p>
              <p className="text-xs text-gray-500 mt-1">
                {currentStop.direction === "straight" ? "Continue straight" :
                 currentStop.direction === "left" ? "Turn left" :
                 currentStop.direction === "right" ? "Turn right" : "Turn around"}
              </p>
            </div>
          </div>

          {/* Book card */}
          <div className="rounded-2xl border border-gray-100 p-4 flex gap-4">
            <div className="w-14 h-20 rounded-lg flex-shrink-0 flex items-center justify-center" style={{ backgroundColor: currentStop.coverColor + "20" }}>
              <div className="w-10 h-14 rounded-md" style={{ backgroundColor: currentStop.coverColor }} />
            </div>
            <div className="flex-1 min-w-0">
              <p className="font-medium text-gray-900 text-sm leading-snug">{currentStop.title}</p>
              <p className="text-xs text-gray-500 mt-0.5">{currentStop.author}</p>
              <p className="text-xs font-mono text-gray-400 mt-1">{currentStop.isbn}</p>
              <div className="flex items-center gap-2 mt-2">
                <span className="text-sm font-medium text-gray-900">Qty: {currentStop.qty}</span>
                {currentStop.status === "picked" && (
                  <span className="flex items-center gap-1 text-xs text-emerald-600 bg-emerald-50 px-2 py-0.5 rounded-full">
                    <CheckCircle2 size={12} /> Picked
                  </span>
                )}
              </div>
            </div>
          </div>

          {/* Scan steps */}
          <div className="space-y-3">
            {/* Step 1: Shelf */}
            <div className={`rounded-2xl p-4 border-2 transition-colors ${
              scanStep === "shelf" ? "border-blue-500 bg-blue-50" :
              currentStop.scannedShelf ? "border-emerald-500 bg-emerald-50" : "border-gray-100 bg-gray-50 opacity-50"
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-medium ${
                    currentStop.scannedShelf ? "bg-emerald-500 text-white" : "bg-blue-500 text-white"
                  }`}>
                    {currentStop.scannedShelf ? <CheckCircle2 size={16} /> : "1"}
                  </div>
                  <p className="font-medium text-gray-900 text-sm">Scan Shelf</p>
                </div>
                {scanStep === "shelf" && !currentStop.scannedShelf && (
                  <button
                    onClick={() => openScanner("shelf")}
                    className="px-4 py-2 rounded-xl bg-blue-500 text-white text-sm font-medium active:scale-95 transition-transform"
                  >
                    Scan
                  </button>
                )}
              </div>
            </div>

            {/* Step 2: ISBN */}
            <div className={`rounded-2xl p-4 border-2 transition-colors ${
              scanStep === "isbn" ? "border-blue-500 bg-blue-50" :
              currentStop.scannedIsbn ? "border-emerald-500 bg-emerald-50" : "border-gray-100 bg-gray-50 opacity-50"
            }`}>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-3">
                  <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-medium ${
                    currentStop.scannedIsbn ? "bg-emerald-500 text-white" :
                    scanStep === "isbn" ? "bg-blue-500 text-white" : "bg-gray-200 text-gray-500"
                  }`}>
                    {currentStop.scannedIsbn ? <CheckCircle2 size={16} /> : "2"}
                  </div>
                  <p className="font-medium text-gray-900 text-sm">Scan ISBN</p>
                </div>
                {scanStep === "isbn" && (
                  <button
                    onClick={() => openScanner("isbn")}
                    className="px-4 py-2 rounded-xl bg-blue-500 text-white text-sm font-medium active:scale-95 transition-transform"
                  >
                    Scan
                  </button>
                )}
              </div>
            </div>

            {/* Step 3: Confirm Quantity */}
            <AnimatePresence>
              {(scanStep === "qty" || scanStep === "done") && (
                <motion.div
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.25 }}
                  className={`rounded-2xl p-4 border-2 transition-colors ${
                    scanStep === "done" ? "border-emerald-500 bg-emerald-50" : "border-blue-500 bg-blue-50"
                  }`}
                >
                  <div className="flex items-center gap-3 mb-4">
                    <div className={`w-7 h-7 rounded-full flex items-center justify-center text-sm font-medium ${
                      scanStep === "done" ? "bg-emerald-500 text-white" : "bg-blue-500 text-white"
                    }`}>
                      {scanStep === "done" ? <CheckCircle2 size={16} /> : "3"}
                    </div>
                    <p className="font-medium text-gray-900 text-sm">Confirm Quantity</p>
                    <span className="ml-auto text-xs text-gray-500">Required: <span className="font-semibold text-gray-800">{currentStop.qty}</span></span>
                  </div>

                  {scanStep === "qty" && (
                    <div className="flex items-center gap-4 justify-between">
                      {/* Stepper */}
                      <div className="flex items-center gap-3">
                        <button
                          onClick={() => setConfirmedQty((q) => Math.max(1, q - 1))}
                          className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-700 text-lg font-medium active:scale-95 transition-transform"
                        >
                          −
                        </button>
                        <span className={`text-2xl font-bold min-w-[2ch] text-center ${
                          confirmedQty !== currentStop.qty ? "text-amber-600" : "text-gray-900"
                        }`}>
                          {confirmedQty}
                        </span>
                        <button
                          onClick={() => setConfirmedQty((q) => q + 1)}
                          className="w-10 h-10 rounded-xl bg-white border border-gray-200 flex items-center justify-center text-gray-700 text-lg font-medium active:scale-95 transition-transform"
                        >
                          +
                        </button>
                      </div>

                      {confirmedQty !== currentStop.qty && (
                        <span className="text-xs text-amber-600 bg-amber-50 px-2 py-1 rounded-lg">Short pick?</span>
                      )}

                      {/* Confirm button */}
                      <button
                        onClick={handleQtyConfirm}
                        className="px-5 py-2.5 rounded-xl bg-gray-900 text-white text-sm font-medium active:scale-95 transition-transform"
                      >
                        Confirm
                      </button>
                    </div>
                  )}

                  {scanStep === "done" && (
                    <p className="text-sm text-emerald-700 font-medium">{confirmedQty} × confirmed — Picked</p>
                  )}
                </motion.div>
              )}
            </AnimatePresence>
          </div>

          {/* Next stop button */}
          {scanStep === "done" && (
            <motion.button
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              onClick={handleNextStop}
              className="w-full py-4 rounded-2xl bg-gray-900 text-white font-medium flex items-center justify-center gap-2 active:scale-98 transition-transform"
            >
              Next Stop <ChevronRight size={18} />
            </motion.button>
          )}
        </div>

        {/* The Loading Cart */}
        <div className="relative px-4 mt-1 mb-3">
          <div className="bg-gray-50 border border-gray-100 rounded-2xl p-3 shadow-sm flex flex-col gap-2 relative overflow-hidden">
            
            {/* Header info */}
            <div className="flex justify-between items-center px-1">
              <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                <Package size={14} className="text-blue-500 animate-pulse" />
                The Loading Cart ({toteBarcode || "No Tote"})
              </span>
              <span className="text-[10px] font-medium text-gray-500 bg-gray-200/60 px-2 py-0.5 rounded-full">
                {cartItems.length} / {activeTour.stops.length} Items Picked
              </span>
            </div>

            {/* Cart Container Box */}
            <div className="relative w-full h-20 bg-white rounded-xl border border-gray-150 flex items-center justify-center overflow-visible shadow-inner">
              {/* Grid Background representing cells */}
              <div className="absolute inset-0 grid grid-cols-6 gap-2 p-2 opacity-5 pointer-events-none">
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="border border-black rounded" />
                ))}
              </div>

              {/* Placed Items inside Cart */}
              <div className="absolute inset-x-2 bottom-1.5 flex items-end justify-start gap-1.5 overflow-x-auto no-scrollbar max-w-[95%]">
                <AnimatePresence>
                  {cartItems.map((item, idx) => (
                    <motion.div
                      key={item.id + "-" + idx}
                      initial={{ y: -60, scale: 0.5, opacity: 0 }}
                      animate={{ y: 0, scale: 1, opacity: 1 }}
                      transition={{ type: "spring", damping: 10, stiffness: 200 }}
                      className="w-5 h-12 rounded border border-black/10 shadow-sm relative flex flex-col justify-end items-center pb-0.5 flex-shrink-0"
                      style={{ backgroundColor: item.coverColor }}
                    >
                      {/* Spine decoration lines to make it look like a book/item */}
                      <div className="w-3.5 h-[1.5px] bg-white/40 mb-1 rounded-full" />
                      <div className="w-3.5 h-[1.5px] bg-white/40 mb-1 rounded-full" />
                      
                      <span className="text-[7px] text-white font-extrabold rotate-0 select-none scale-90 mb-0.5">
                        {item.qty}
                      </span>
                    </motion.div>
                  ))}
                </AnimatePresence>
              </div>

              {cartItems.length === 0 && (
                <div className="flex flex-col items-center gap-0.5">
                  <span className="text-xs text-gray-400 font-medium">Cart is empty / รถเข็นว่างเปล่า</span>
                  <span className="text-[10px] text-gray-300">Items will jump here upon confirmation</span>
                </div>
              )}
            </div>

            {/* Zone Completion Celebration banner */}
            <AnimatePresence>
              {justCompletedZone && (
                <motion.div
                  initial={{ opacity: 0, y: 15, scale: 0.8 }}
                  animate={{ opacity: 1, y: 0, scale: 1 }}
                  exit={{ opacity: 0, y: -15, scale: 0.8 }}
                  className="absolute inset-0 bg-gradient-to-r from-amber-500 to-orange-500 flex items-center justify-center gap-2 z-30 shadow-md"
                >
                  <span className="text-sm">🌟</span>
                  <span className="text-white font-bold text-xs tracking-wider uppercase">
                    โซน {justCompletedZone} หยิบครบแล้ว! 🎉
                  </span>
                  <span className="text-sm">🌟</span>
                </motion.div>
              )}
            </AnimatePresence>
          </div>
        </div>

        {/* Parabolic Flying Book Animation Overlay */}
        <AnimatePresence>
          {flyingBook && (
            <motion.div
              initial={{
                position: "fixed",
                top: "32%",
                left: "50%",
                x: "-50%",
                y: 0,
                scale: 1,
                rotate: 0,
                opacity: 1,
                zIndex: 9999,
              }}
              animate={{
                top: ["32%", "40%", "82%"],
                y: [0, -120, 0],
                scale: [1, 1.25, 0.35],
                rotate: [0, 120, 360],
              }}
              transition={{
                duration: 0.9,
                times: [0, 0.3, 1],
                ease: "easeOut",
              }}
              onAnimationComplete={() => {
                // Add to cartItems
                setCartItems((prev) => [
                  ...prev,
                  {
                    id: flyingBook.id,
                    title: flyingBook.title,
                    coverColor: flyingBook.coverColor,
                    qty: flyingBook.qty,
                  },
                ]);

                // Check zone complete
                const currentZone = currentStop.shelfAddress.split("-")[0];
                const otherStopsInZone = activeTour.stops.filter(
                  (s) => s.shelfAddress.split("-")[0] === currentZone && s.id !== currentStop.id
                );
                const allOtherStopsPicked = otherStopsInZone.every(
                  (s) => s.status === "picked" || s.status === "short-missing" || s.status === "short-damaged"
                );
                if (allOtherStopsPicked) {
                  setJustCompletedZone(currentZone);
                  setTimeout(() => setJustCompletedZone(null), 3000);
                }

                setFlyingBook(null);
              }}
              className="w-14 h-20 rounded-lg shadow-2xl flex items-center justify-center border-2 border-white pointer-events-none"
              style={{ backgroundColor: flyingBook.coverColor }}
            >
              <div className="w-10 h-14 bg-white/20 rounded-sm" />
            </motion.div>
          )}
        </AnimatePresence>

        {/* Stop dots indicator */}
        <div className="flex justify-center gap-1.5 pb-8">
          {activeTour.stops.map((stop, i) => (
            <div
              key={stop.id}
              className={`rounded-full transition-all ${
                i === currentStopIdx ? "w-5 h-2 bg-blue-500" :
                stop.status === "picked" ? "w-2 h-2 bg-emerald-400" :
                stop.status === "short-missing" ? "w-2 h-2 bg-amber-400" : "w-2 h-2 bg-gray-200"
              }`}
            />
          ))}
        </div>

        <AnimatePresence>
          {showScanner && (
            <BarcodeScanner
              onScan={handleScan}
              onCancel={() => setShowScanner(false)}
              prompt={scannerContext === "shelf" ? `Scan shelf at ${currentStop.shelfAddress}` : `Scan ISBN ${currentStop.isbn}`}
              simulatedValue={getSimulatedValue()}
            />
          )}
        </AnimatePresence>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── SHORT PICK ─────────────────────────────────────────────────────────
  if (screen === "short-pick" && shortPickStop) {
    return (
      <div className="min-h-screen bg-white flex flex-col">
        <div className="bg-red-50 border-b border-red-100 px-4 pt-12 pb-4">
          <div className="flex items-center gap-2 mb-1">
            <AlertTriangle size={18} className="text-red-500" />
            <p className="text-red-600 font-medium">Short Pick</p>
          </div>
          <p className="text-sm text-gray-600">{shortPickStop.title} · {shortPickStop.shelfAddress}</p>
        </div>
        <div className="flex-1 px-4 py-6 space-y-3">
          <p className="text-sm text-gray-500 mb-4">Select how to handle this exception:</p>
          {[
            { label: "Skip & Continue", sub: "Mark as missing, continue tour", action: "skip" as const, color: "border-gray-200 hover:border-gray-400" },
            { label: "Call Supervisor", sub: "Raise exception in supervisor queue", action: "supervisor" as const, color: "border-amber-200 bg-amber-50 hover:border-amber-400" },
            { label: "Substitute", sub: "Request alternative title if allowed", action: "substitute" as const, color: "border-blue-200 bg-blue-50 hover:border-blue-400" },
          ].map(({ label, sub, action, color }) => (
            <button
              key={action}
              onClick={() => handleShortPick(action)}
              className={`w-full p-4 rounded-2xl border-2 ${color} text-left active:scale-98 transition-all`}
            >
              <p className="font-medium text-gray-900">{label}</p>
              <p className="text-sm text-gray-500 mt-0.5">{sub}</p>
            </button>
          ))}
          <div className="mt-4">
            <label className="text-sm text-gray-600 mb-1.5 block">Damage note (optional)</label>
            <textarea
              rows={3}
              placeholder="Describe the issue..."
              className="w-full px-4 py-3 rounded-xl bg-gray-50 border border-gray-200 text-sm text-gray-900 outline-none focus:border-gray-400 resize-none"
            />
          </div>
        </div>
        <div className="px-4 pb-8">
          <button
            onClick={() => setScreen("active-tour")}
            className="w-full py-3.5 rounded-2xl border border-gray-200 text-gray-700 font-medium"
          >
            Back
          </button>
        </div>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── TOUR COMPLETE ───────────────────────────────────────────────────────
  if (screen === "tour-complete" && activeTour) {
    return (
      <div className="min-h-screen bg-white flex flex-col items-center justify-center px-6 gap-6">
        {/* Cardboard Box Closing & Sealing Animation */}
        <div className="relative w-56 h-56 flex items-center justify-center select-none mt-4">
          {/* Shadow of the Box */}
          <motion.div
            initial={{ scale: 0.8, opacity: 0 }}
            animate={{ scale: 1, opacity: 0.15 }}
            transition={{ delay: 0.2, duration: 0.5 }}
            className="absolute bottom-2 w-40 h-6 bg-black rounded-full filter blur-md"
          />

          {/* Box Outer Body */}
          <motion.div
            initial={{ y: -80, opacity: 0, scale: 0.9 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            transition={{ type: "spring", damping: 15, stiffness: 120 }}
            className="relative w-40 h-40 bg-[#D97706] rounded-xl border-b-8 border-[#B45309] flex flex-col justify-end overflow-visible"
          >
            {/* Dark inner opening of the box */}
            <div className="absolute inset-x-0 top-0 h-4 bg-black/15 rounded-t-xl" />
            
            {/* Left Flap */}
            <motion.div
              initial={{ rotate: -55, originX: 0, originY: 0 }}
              animate={{ rotate: 0 }}
              transition={{ delay: 0.8, duration: 0.6, ease: "easeOut" }}
              className="absolute left-0 top-0 w-1/2 h-9 bg-[#C2410C] rounded-tl-md border-r border-black/5"
              style={{ transformOrigin: "top left" }}
            />
            
            {/* Right Flap */}
            <motion.div
              initial={{ rotate: 55, originX: 1, originY: 0 }}
              animate={{ rotate: 0 }}
              transition={{ delay: 1.1, duration: 0.6, ease: "easeOut" }}
              className="absolute right-0 top-0 w-1/2 h-9 bg-[#C2410C] rounded-tr-md border-l border-black/5"
              style={{ transformOrigin: "top right" }}
            />
            
            {/* Adhesive Tape */}
            <motion.div
              initial={{ scaleX: 0 }}
              animate={{ scaleX: 1 }}
              transition={{ delay: 1.7, duration: 0.7, ease: "easeInOut" }}
              className="absolute top-[3px] left-1 right-1 h-7 bg-[#F59E0B]/75 border-y border-yellow-700/30 flex items-center justify-center shadow-inner rounded-sm"
              style={{ transformOrigin: "left" }}
            >
              <motion.span
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                transition={{ delay: 2.1 }}
                className="text-[8px] font-extrabold text-amber-955 tracking-widest uppercase select-none"
              >
                CLOSED & SEALED
              </motion.span>
            </motion.div>

            {/* Shipping Label slaps on */}
            <motion.div
              initial={{ scale: 2.2, opacity: 0, rotate: -25 }}
              animate={{ scale: 1, opacity: 1, rotate: -6 }}
              transition={{ delay: 2.5, type: "spring", stiffness: 140 }}
              className="absolute bottom-4 left-5 w-20 h-24 bg-white border border-gray-200 shadow-lg p-2 flex flex-col justify-between rounded-sm"
            >
              {/* Label mini elements */}
              <div className="space-y-1">
                <div className="flex justify-between items-center">
                  <div className="w-8 h-2 bg-gray-800 rounded-2xs" />
                  <span className="text-[6px] font-bold text-gray-500">PACK</span>
                </div>
                <div className="w-11 h-1.5 bg-gray-400 rounded-3xs" />
                <div className="w-14 h-1 bg-gray-300 rounded-3xs" />
                <div className="w-12 h-1 bg-gray-300 rounded-3xs" />
                <div className="text-[6px] text-gray-500 font-mono font-bold leading-none mt-1">
                  {toteBarcode || "TOTE-001"}
                </div>
              </div>
              {/* Mini Barcode */}
              <div className="flex gap-[1px] items-end h-5 overflow-hidden">
                {[1, 2, 1, 3, 1, 1, 2, 3, 1, 2, 1, 2, 3, 1].map((w, i) => (
                  <div key={i} className="bg-black h-full" style={{ width: `${w}px` }} />
                ))}
              </div>
            </motion.div>

            {/* SUCCESS Stamp overlay */}
            <motion.div
              initial={{ scale: 3.5, opacity: 0, rotate: -35 }}
              animate={{ scale: 1, opacity: 0.9, rotate: -15 }}
              transition={{ delay: 3.1, type: "spring", stiffness: 220 }}
              className="absolute top-14 right-2 border-[3px] border-emerald-600 rounded px-2 py-0.5 text-emerald-600 font-extrabold text-xs uppercase tracking-wider bg-white shadow-xl pointer-events-none select-none"
            >
              ปิดกล่องแล้ว ✓
            </motion.div>
          </motion.div>
        </div>
        <div className="text-center">
          <h2 className="text-gray-900 mb-1">Tour Complete!</h2>
          <p className="text-gray-500 text-sm">Drop the tote at the pack zone below</p>
        </div>
        <div className="w-full bg-gray-50 rounded-2xl p-5 text-center">
          <p className="text-xs text-gray-500 mb-1">Drop-off Zone</p>
          <p className="text-2xl font-mono font-medium text-gray-900">{activeTour.dropZone}</p>
        </div>
        <div className="w-full space-y-2">
          {[
            { label: "Tote", value: toteBarcode },
            { label: "Tour", value: activeTour.id },
            { label: "Stops completed", value: `${activeTour.stops.filter(s => s.status === "picked").length}/${activeTour.stops.length}` },
          ].map(({ label, value }) => (
            <div key={label} className="flex justify-between text-sm">
              <span className="text-gray-500">{label}</span>
              <span className="font-medium text-gray-900">{value}</span>
            </div>
          ))}
        </div>
        <button
          onClick={() => setScreen("scan-drop")}
          className="w-full py-4 rounded-2xl bg-gray-900 text-white font-medium text-base active:scale-95 transition-transform"
        >
          Scan Drop Zone
        </button>
        <Toast toast={toast} />
      </div>
    );
  }

  // ─── SCAN DROP ZONE ──────────────────────────────────────────────────────
  if (screen === "scan-drop" && activeTour) {
    return (
      <div className="min-h-screen bg-gray-50 flex flex-col">
        <div className="bg-white border-b border-gray-100 px-4 pt-12 pb-4 flex items-center gap-3">
          <button onClick={() => setScreen("tour-complete")} className="w-9 h-9 rounded-full bg-gray-100 flex items-center justify-center">
            <ArrowLeft size={18} className="text-gray-600" />
          </button>
          <h2 className="text-gray-900">Scan Drop Zone</h2>
        </div>
        <div className="flex-1 flex flex-col items-center justify-center px-6 gap-6">
          <div className="w-24 h-24 rounded-3xl bg-emerald-50 flex items-center justify-center">
            <MapPin size={48} className="text-emerald-500" />
          </div>
          <div className="text-center">
            <p className="font-mono font-medium text-2xl text-gray-900">{activeTour.dropZone}</p>
            <p className="text-gray-500 text-sm mt-1">Scan the barcode at the drop zone</p>
          </div>
          <button
            onClick={() => openScanner("drop")}
            className="w-full py-4 rounded-2xl bg-gray-900 text-white font-medium text-base active:scale-95 transition-transform"
          >
            Scan Drop Zone
          </button>
        </div>
        <AnimatePresence>
          {showScanner && (
            <BarcodeScanner
              onScan={handleScan}
              onCancel={() => setShowScanner(false)}
              prompt={`Scan ${activeTour.dropZone} barcode`}
              simulatedValue={getSimulatedValue()}
            />
          )}
        </AnimatePresence>
        <Toast toast={toast} />
      </div>
    );
  }

  return null;
}


function Toast({ toast }: { toast: { msg: string; type: "success" | "error" } | null }) {
  return (
    <AnimatePresence>
      {toast && (
        <motion.div
          initial={{ opacity: 0, y: 20, scale: 0.95 }}
          animate={{ opacity: 1, y: 0, scale: 1 }}
          exit={{ opacity: 0, y: 20, scale: 0.95 }}
          className={`fixed bottom-20 left-4 right-4 z-50 px-4 py-3 rounded-2xl shadow-lg flex items-center gap-3 ${
            toast.type === "error" ? "bg-red-500 text-white" : "bg-gray-900 text-white"
          }`}
        >
          {toast.type === "error" ? <AlertTriangle size={18} /> : <CheckCircle2 size={18} />}
          <p className="text-sm font-medium">{toast.msg}</p>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
