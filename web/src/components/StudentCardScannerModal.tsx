import React, { useState } from 'react';
import { ScanLine, X, CheckCircle, CreditCard, Sparkles, Hash } from 'lucide-react';

interface StudentCardScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onScanned: (data: {
    rollNumber: string;
    department: string;
    semester: number;
    email: string;
    fullName?: string;
  }) => void;
}

const SAMPLE_CARDS = [
  { roll: '2025-CS-25', dept: 'Computer Science', semester: 2, name: 'Muhammad Zain' },
  { roll: '2022-CS-142', dept: 'Computer Science', semester: 8, name: 'Hamza Arshad' },
  { roll: '2023-EE-089', dept: 'Electrical Engineering', semester: 6, name: 'Ayesha Fatima' },
  { roll: '2024-ME-045', dept: 'Mechanical Engineering', semester: 4, name: 'Bilal Khan' },
];

export const StudentCardScannerModal: React.FC<StudentCardScannerModalProps> = ({
  isOpen,
  onClose,
  onScanned,
}) => {
  const [manualInput, setManualInput] = useState('');
  const [isScanning, setIsScanning] = useState(false);
  const [scannedResult, setScannedResult] = useState<{
    rollNumber: string;
    department: string;
    semester: number;
    email: string;
    fullName?: string;
  } | null>(null);

  if (!isOpen) return null;

  const parseRollNumber = (raw: string, defaultName?: string) => {
    const cleaned = raw.trim().toUpperCase();
    const parts = cleaned.split('-');
    let dept = 'Engineering';
    let semester = 2;

    if (parts.length >= 2) {
      const deptCode = parts[1];
      if (deptCode.includes('CS') || deptCode.includes('SE')) dept = 'Computer Science';
      else if (deptCode.includes('EE')) dept = 'Electrical Engineering';
      else if (deptCode.includes('ME')) dept = 'Mechanical Engineering';
      else if (deptCode.includes('CE')) dept = 'Civil Engineering';
      else if (deptCode.includes('CH')) dept = 'Chemical Engineering';

      const year = parseInt(parts[0], 10);
      if (!isNaN(year)) {
        const currentYear = 2026;
        semester = Math.min(8, Math.max(1, (currentYear - year) * 2));
      }
    }

    const emailUser = cleaned.toLowerCase().replace(/[^a-z0-9]/g, '');
    const email = `${emailUser}@student.uet.edu.pk`;

    return {
      rollNumber: cleaned,
      department: dept,
      semester,
      email,
      fullName: defaultName || `Student ${cleaned}`,
    };
  };

  const handleSelectSample = (sample: (typeof SAMPLE_CARDS)[0]) => {
    setIsScanning(true);
    setTimeout(() => {
      const email = sample.roll.toLowerCase().replace(/[^a-z0-9]/g, '') + '@student.uet.edu.pk';
      setScannedResult({
        rollNumber: sample.roll,
        department: sample.dept,
        semester: sample.semester,
        email,
        fullName: sample.name,
      });
      setIsScanning(false);
    }, 500);
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!manualInput) return;
    setScannedResult(parseRollNumber(manualInput));
  };

  const handleConfirm = () => {
    if (scannedResult) {
      onScanned(scannedResult);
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
              <h3 className="font-extrabold text-slate-900 text-base">Student Card Scanner</h3>
              <p className="text-xs text-slate-500">Scan or verify UET Student ID Barcode</p>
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
          <div className="relative h-44 rounded-2xl bg-gradient-to-br from-emerald-50/80 to-slate-50 border border-dashed border-emerald-400/80 overflow-hidden flex flex-col items-center justify-center">
            <div className="absolute top-3 left-3 w-6 h-6 border-t-2 border-l-2 border-teal-600 rounded-tl-md" />
            <div className="absolute top-3 right-3 w-6 h-6 border-t-2 border-r-2 border-teal-600 rounded-tr-md" />
            <div className="absolute bottom-3 left-3 w-6 h-6 border-b-2 border-l-2 border-teal-600 rounded-bl-md" />
            <div className="absolute bottom-3 right-3 w-6 h-6 border-b-2 border-r-2 border-teal-600 rounded-br-md" />
            <div className="absolute inset-x-10 h-0.5 bg-gradient-to-r from-transparent via-emerald-500 to-transparent animate-bounce" />

            <div className="flex flex-col items-center text-center p-4">
              <CreditCard className="w-11 h-11 text-teal-600/60 mb-2" />
              <p className="text-sm font-bold text-slate-800">
                {isScanning ? 'Decoding Barcode...' : 'Position UET ID Barcode inside frame'}
              </p>
              <p className="text-xs text-slate-500 mt-1">Simulated Optical Character Recognition</p>
            </div>
          </div>

          <div>
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-amber-500" /> Or select a sample student card:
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
                  <span className="text-[11px] font-semibold text-slate-800 truncate">{sample.name}</span>
                  <span className="text-[10px] text-slate-500">{sample.dept}</span>
                </button>
              ))}
            </div>
          </div>

          <form onSubmit={handleManualSubmit} className="space-y-2">
            <label className="text-xs font-bold uppercase tracking-wider text-slate-500 flex items-center gap-1">
              <Hash className="w-3 h-3" /> Or Enter Roll Number Manually
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                placeholder="e.g. 2025-CS-25 or 2022-EE-104"
                value={manualInput}
                onChange={(e) => setManualInput(e.target.value)}
                className="flex-1 bg-slate-50 border border-slate-200 rounded-xl px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-teal-600 font-mono"
              />
              <button
                type="submit"
                className="px-4 py-2 bg-slate-900 hover:bg-slate-800 text-white text-sm font-semibold rounded-xl transition cursor-pointer"
              >
                Decode
              </button>
            </div>
          </form>

          {scannedResult && (
            <div className="bg-emerald-50 border border-emerald-200 rounded-2xl p-4 animate-fadeIn">
              <div className="flex items-center gap-2 text-teal-800 font-bold text-sm mb-3">
                <CheckCircle className="w-4 h-4 text-emerald-600" /> Card Verified &amp; Decoded!
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div>
                  <span className="text-slate-500">Roll Number:</span>
                  <p className="font-mono font-bold text-slate-900">{scannedResult.rollNumber}</p>
                </div>
                <div>
                  <span className="text-slate-500">Department:</span>
                  <p className="font-bold text-slate-900">{scannedResult.department}</p>
                </div>
                <div>
                  <span className="text-slate-500">Current Semester:</span>
                  <p className="font-bold text-slate-900">Semester {scannedResult.semester}</p>
                </div>
                <div>
                  <span className="text-slate-500">Official Email:</span>
                  <p className="font-mono font-semibold text-teal-700 truncate">{scannedResult.email}</p>
                </div>
              </div>

              <button
                type="button"
                onClick={handleConfirm}
                className="w-full mt-4 py-2.5 bg-teal-700 hover:bg-teal-600 text-white font-semibold text-sm rounded-xl shadow-sm transition flex items-center justify-center gap-2 cursor-pointer"
              >
                <CheckCircle className="w-4 h-4" /> Use Verified Information
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
