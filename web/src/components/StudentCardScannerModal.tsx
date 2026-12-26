import React, { useState } from 'react';
import { ScanLine, X, CheckCircle, CreditCard, Sparkles, Hash } from 'lucide-react';

interface StudentCardScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanned: (data: { rollNumber: string }) => void;
}

const SAMPLE_CARDS = [
  { roll: '2025-CS-25', label: 'Sample CS Card' },
  { roll: '2022-CS-101', label: 'Sample CS Card' },
  { roll: '2023-EE-089', label: 'Sample EE Card' },
  { roll: '2024-ME-045', label: 'Sample ME Card' },
];

export const StudentCardScannerModal: React.FC<StudentCardScannerModalProps> = ({
  isOpen,
  onClose,
  onScanned,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scannedRoll, setScannedRoll] = useState<string | null>(null);
  const [inputError, setInputError] = useState<string | null>(null);

  if (!isOpen) return null;

  const normalizeRollNumber = (raw: string): string | null => {
    const cleaned = raw.trim().toUpperCase();
    if (!cleaned || cleaned.startsWith('HTTP://') || cleaned.startsWith('HTTPS://')) {
      return null;
    }
    const match = cleaned.match(/(?:20)?(\d{2})[- ]?([A-Z]{2,5})[- ]?(\d{1,4})/i);
    if (!match) return null;
    const fullYear = match[1].length === 2 ? `20${match[1]}` : match[1];
    return `${fullYear}-${match[2].toUpperCase()}-${match[3]}`;
  };

  const handleSelectSample = (sample: (typeof SAMPLE_CARDS)[0]) => {
    setInputError(null);
    setIsScanning(true);
    setTimeout(() => {
      setScannedRoll(sample.roll);
      setIsScanning(false);
    }, 350);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = normalizeRollNumber(manualInput);
    if (!parsed) {
      setInputError('Enter the roll number text from the barcode (e.g. 2022-CS-101), not the QR link.');
      setScannedRoll(null);
      return;
    }
    setInputError(null);
    setScannedRoll(parsed);
  };

  const handleConfirm = () => {
    if (scannedRoll) {
      onScanned({ rollNumber: scannedRoll });
      onClose();
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/45 backdrop-blur-sm animate-fadeIn">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-lg shadow-2xl shadow-slate-900/15 overflow-hidden flex flex-col">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-center text-teal-700">
              <ScanLine className="w-5 h-5" />
            </div>
            <div>
              <h3 className="font-extrabold text-slate-900 text-base">Student Card Barcode</h3>
              <p className="text-xs text-slate-500">Extracts Roll Number only — enter other details separately</p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="text-slate-400 hover:text-slate-700 p-2 rounded-lg hover:bg-slate-200/60 transition cursor-pointer"
            aria-label="Close scanner"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div className="relative h-40 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-slate-50 border border-dashed border-emerald-400/80 overflow-hidden flex flex-col items-center justify-center">
            <div className="absolute top-3 left-3 w-6 h-6 border-t-2 border-l-2 border-teal-600 rounded-tl-md" />
            <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 border-teal-600 rounded-tr-md" />
            <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 border-teal-600 rounded-bl-md" />
            <div className="absolute bottom-3 right-3 w-6 h-6 border-b-2 border-r-2 border-teal-600 rounded-br-md" />
            <div className="absolute inset-x-10 h-0.5 bg-gradient-to-r from-transparent via-emerald-500 to-transparent animate-bounce" />

            <div className="flex flex-col items-center text-center p-4">
              <CreditCard className="w-10 h-10 text-teal-600/60 mb-2" />
              <p className="text-sm font-bold text-slate-800">
                {isScanning ? 'Reading Barcode...' : 'Use the card barcode (not the QR link)'}
              </p>
              <p className="text-xs text-slate-500 mt-1">
                Web camera scanning isn&apos;t built in — enter barcode text below or scan with the Android app
              </p>
            </div>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Hash className="w-3 h-3" /> Barcode Roll Number
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. 2022-CS-101"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 font-mono uppercase"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition cursor-pointer"
              >
                Use
              </button>
            </div>
            {inputError && <p className="text-[11px] text-rose-600">{inputError}</p>}
          </form>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Quick sample roll numbers:
            </label>
            <div className="grid grid-cols-2 gap-2 mt-1">
              {SAMPLE_CARDS.map((sample) => (
                <button
                  key={sample.roll}
                  type="button"
                  onClick={() => handleSelectSample(sample)}
                  className="flex flex-col text-left p-2.5 rounded-xl bg-slate-50 border border-slate-200 hover:border-teal-400 hover:bg-emerald-50/50 transition cursor-pointer"
                >
                  <span className="font-mono text-xs font-bold text-teal-700">{sample.roll}</span>
                  <span className="text-[10px] text-slate-500">{sample.label}</span>
                </button>
              ))}
            </div>
          </div>

          {scannedRoll && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 animate-fadeIn">
              <div className="flex items-center justify-between gap-2 mb-3">
                <div className="flex items-center gap-2 text-teal-800 font-bold text-sm">
                  <CheckCircle className="w-4 h-4 text-emerald-600" /> Roll Number Ready
                </div>
                <span className="font-mono text-sm font-extrabold text-slate-900">{scannedRoll}</span>
              </div>
              <p className="text-xs text-slate-600 mb-3">
                Only the <strong>Roll Number</strong> will be auto-filled. Enter your full name, department, semester, and email separately.
              </p>

              <button
                type="button"
                onClick={handleConfirm}
                className="w-full py-2.5 bg-teal-700 hover:bg-teal-600 text-white font-semibold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle className="w-4 h-4" /> Auto-Fill Roll Number
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
