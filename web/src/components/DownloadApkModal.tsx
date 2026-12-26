import React from 'react';
import { Shield, FileCheck, ArrowDownToLine } from 'lucide-react';
import { Modal } from './common/Modal';

interface DownloadApkModalProps {
  isOpen: boolean;
  onClose: () => void;
  onDownloadStarted?: () => void;
}

export const APK_RELEASE_URL =
  'https://github.com/muhammadhassamjamil/uet-societieshub/releases/download/latest/app-release.apk';

export const DownloadApkModal: React.FC<DownloadApkModalProps> = ({
  isOpen,
  onClose,
  onDownloadStarted,
}) => {
  const handleDownload = () => {
    if (onDownloadStarted) onDownloadStarted();
    window.location.href = APK_RELEASE_URL;
  };

  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Official Android Application"
      description="Native mobile client for UET Societies Hub"
      maxWidth="max-w-md"
    >
      <div className="p-6 space-y-5 text-xs">
        <div className="bg-slate-50 border border-slate-200 rounded-2xl p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Release Version:</span>
            <span className="font-mono font-bold text-teal-700">v1.0.0 (Production Release)</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Architecture:</span>
            <span className="font-mono text-slate-800">Universal ARM64 / ARMv7 / x86_64</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Package Size:</span>
            <span className="font-mono text-slate-800">36.7 MB</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Compatibility:</span>
            <span className="text-slate-800">Android 8.0 (Oreo) &amp; newer</span>
          </div>
          <div className="flex items-center justify-between">
            <span className="text-slate-500">Security:</span>
            <span className="text-emerald-700 flex items-center gap-1 font-semibold">
              <Shield className="w-3.5 h-3.5" /> Verified GitHub Asset Release
            </span>
          </div>
        </div>

        <button
          type="button"
          onClick={handleDownload}
          className="w-full py-3 px-4 bg-teal-700 hover:bg-teal-600 text-white font-semibold rounded-2xl shadow-md shadow-teal-900/15 flex items-center justify-center gap-2 transition text-sm cursor-pointer"
        >
          <ArrowDownToLine className="w-4 h-4" />
          <span>Download app-release.apk (36.7 MB)</span>
        </button>

        <div className="p-3.5 rounded-2xl bg-emerald-50/50 border border-emerald-200/70 space-y-1.5 text-slate-600 text-[11px]">
          <p className="font-bold text-slate-800 flex items-center gap-1.5">
            <FileCheck className="w-3.5 h-3.5 text-teal-700" /> Fast Installation Guide:
          </p>
          <ol className="list-decimal list-inside space-y-1 pl-1">
            <li>Click the download button above to retrieve the package.</li>
            <li>Pull down notifications on your Android device and tap <code className="text-teal-800 font-mono font-semibold">app-release.apk</code>.</li>
            <li>Select <strong>Install</strong> (allow unknown sources if prompted).</li>
            <li>Launch the app and sign in with your university credentials.</li>
          </ol>
        </div>
      </div>
    </Modal>
  );
};
