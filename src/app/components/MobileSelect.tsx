import { useState } from "react";
import { motion, AnimatePresence } from "motion/react";
import { ChevronDown, Check, X } from "lucide-react";
import { useIsMobile } from "./ui/use-mobile";

export interface MobileSelectOption {
  value: string;
  label: string;
  disabled?: boolean;
}

interface MobileSelectProps {
  value: string;
  onChange: (value: string) => void;
  options: MobileSelectOption[];
  placeholder?: string;
  /** Title shown at the top of the bottom sheet on mobile. */
  title?: string;
  /** Shared className applied to both the native <select> and the mobile trigger button. */
  className?: string;
  /** Disables the control (e.g. while options are loading or failed to load). */
  disabled?: boolean;
}

/**
 * A select control that renders a standard native dropdown (pop-over) on desktop,
 * but opens a bottom sheet on mobile devices for a more touch-friendly experience.
 */
export function MobileSelect({
  value,
  onChange,
  options,
  placeholder = "Select…",
  title,
  className = "",
  disabled = false,
}: MobileSelectProps) {
  const isMobile = useIsMobile();
  const [open, setOpen] = useState(false);

  // Desktop / non-mobile: keep the native select (renders as a pop-over).
  if (!isMobile) {
    return (
      <select
        value={value}
        onChange={(e) => onChange(e.target.value)}
        disabled={disabled}
        className={className}
      >
        <option value="">{placeholder}</option>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    );
  }

  const selected = options.find((o) => o.value === value);

  return (
    <>
      <button
        type="button"
        disabled={disabled}
        onClick={() => setOpen(true)}
        className={`${className} flex items-center justify-between text-left disabled:opacity-50 disabled:cursor-not-allowed`}
      >
        <span className={selected ? "text-gray-900" : "text-gray-400"}>
          {selected ? selected.label : placeholder}
        </span>
        <ChevronDown size={16} className="text-gray-400 flex-shrink-0 ml-2" />
      </button>

      <AnimatePresence>
        {open && (
          <>
            <motion.div
              className="fixed inset-0 bg-black/40 z-[100]"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setOpen(false)}
            />
            <motion.div
              className="fixed inset-x-0 bottom-0 z-[101] bg-white rounded-t-3xl max-h-[70vh] flex flex-col shadow-2xl"
              initial={{ y: "100%" }}
              animate={{ y: 0 }}
              exit={{ y: "100%" }}
              transition={{ type: "spring", damping: 32, stiffness: 320 }}
            >
              <button
                type="button"
                aria-label="Close"
                onClick={() => setOpen(false)}
                className="absolute top-3 right-3 p-1.5 rounded-full text-gray-400 hover:bg-gray-100 active:bg-gray-200"
              >
                <X size={18} />
              </button>
              <div className="pt-3 pb-1 flex justify-center flex-shrink-0">
                <div className="w-10 h-1.5 rounded-full bg-gray-200" />
              </div>
              {title && (
                <div className="px-5 py-3 border-b border-gray-100 flex-shrink-0">
                  <p className="font-semibold text-gray-900">{title}</p>
                </div>
              )}
              <div className="overflow-y-auto py-1.5 pb-[max(0.5rem,env(safe-area-inset-bottom))]">
                {options.map((o) => {
                  const active = o.value === value;
                  return (
                    <button
                      key={o.value}
                      type="button"
                      disabled={o.disabled}
                      onClick={() => {
                        onChange(o.value);
                        setOpen(false);
                      }}
                      className={`w-full flex items-center justify-between px-5 py-3.5 text-sm text-left active:bg-gray-50 disabled:opacity-40 ${
                        active ? "text-amber-600 font-medium" : "text-gray-900"
                      }`}
                    >
                      <span>{o.label}</span>
                      {active && <Check size={18} className="text-amber-600 flex-shrink-0 ml-2" />}
                    </button>
                  );
                })}
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>
    </>
  );
}
