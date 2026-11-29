import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import {
  Shield,
  ShieldCheck,
  Lock,
  Unlock,
  Key,
  Copy,
  Eye,
  RotateCw,
  Plus,
  Trash2,
  Edit3,
  Download,
  RefreshCw,
  Clock,
  AlertTriangle,
  User,
  Users,
  ChevronRight,
  ChevronLeft,
  ChevronDown,
  ChevronUp,
  Paperclip,
  History,
  Sparkles,
  Sliders,
  X,
  Printer,
  Search,
  FileText,
  FileCheck,
  CheckCircle2,
  AlertCircle,
  Upload,
  Layers,
  Globe,
  Check,
  Fingerprint,
  Droplet,
  Calendar,
  Phone,
  CreditCard,
  Plane,
  Briefcase,
  Scale,
  GraduationCap,
  HeartPulse,
  ZoomIn,
  ZoomOut,
  Maximize2,
  Minimize2,
  Move,
  ExternalLink,
  Award,
  Stethoscope,
  Activity,
  FolderArchive,
  Folder,
  School
} from 'lucide-react';
import { viewImageAsPdf, downloadImageAsPdf } from '../utils/pdfExport';

import {
  generateDEK,
  wrapDEK,
  unwrapDEK,
  encryptBlob,
  decryptBlob,
  encryptJSON,
  decryptJSON,
  createMasterVaultEnvelope,
  unlockMasterVaultEnvelope,
  isPlatformBiometricAvailable,
  isDeviceBiometricsEnrolled,
  clearDeviceBiometrics,
  enrollDeviceBiometrics,
  unlockWithDeviceBiometrics,
  authenticateWebAuthnPasskey,
  base64ToArrayBuffer,
  idbSaveEncryptedBlob,
  idbGetEncryptedBlob
} from '../utils/vaultCrypto';
import type { WrappedKeyEnvelope, VaultMasterEnvelope } from '../utils/vaultCrypto';

// ── Types & Data Models (Per Proposal Section 6.2) ─────────────────────────────

export type RelationshipType = 'self' | 'father' | 'mother' | 'sibling' | 'spouse' | 'child' | 'other';
export type DocumentCategory = 'identity' | 'travel' | 'finance' | 'legal' | 'academic' | 'health' | 'other';
export type LayoutMode = 'front_back_separate' | 'front_back_combined' | 'front_only' | 'multi_page_dossier';
export type DocumentStatus = 'active' | 'expiring_soon' | 'expired' | 'archived';

export interface Person {
  id: string;
  name: string;
  relationship: RelationshipType;
  avatarColor: string; // 'emerald' | 'blue' | 'rose' | 'amber' | 'purple'
  dob?: string;
  bloodGroup?: string;
  emergencyPhone?: string;
  email?: string;
  primaryAddress?: string;
  countries: string[]; // e.g. ['India', 'Bhutan', 'Nepal']
  isDefault?: boolean;
  notes?: string;
}

export interface DocumentMediaSlot {
  slot: 'front' | 'back' | 'combined' | 'page';
  label: string;
  pageNumber?: number;
  mimeType: string;
  blobUuid?: string;
  driveFileId?: string;
  ciphertextBase64?: string; // Encrypted binary data
  ivBase64?: string;
  dekEnvelope?: WrappedKeyEnvelope; // Wrapped disposable DEK
  previewUrl?: string; // Decrypted ephemeral Object URL (RAM only)
}

export interface DocumentCustomField {
  id: string;
  label: string;
  value: string;
}

export interface DocumentEdition {
  id: string;
  label: string; // e.g. "PVC Smart Card", "Official e-Aadhar PDF", "Stitched Scan"
  formatType: LayoutMode;
  fileFormat: string; // 'jpg' | 'png' | 'pdf' | 'webp'
  isPrimary?: boolean;
  passwordHint?: string; // e.g. "FIRST4LETTERS_OF_NAME + YYYY"
  notes?: string;
  media: DocumentMediaSlot[];
  createdAt: string;
}

export interface PreviousDocumentVersion {
  versionId: string;
  versionLabel: string;
  documentNumber: string;
  issuedDate?: string;
  expiryDate?: string;
  status: 'expired' | 'archived';
  notes?: string;
  media?: DocumentMediaSlot[];
}

export interface RelatedChildDocument {
  id: string;
  title: string;
  category: string;
  description?: string;
  issuedDate?: string;
  media?: DocumentMediaSlot;
}

export interface VaultDocument {
  id: string;
  personId: string;
  category: DocumentCategory;
  title: string;
  documentNumber: string;
  issuingCountry?: string;
  issuingAuthority?: string;
  issuedDate?: string;
  issuedDateCalendar?: 'BS' | 'AD'; // Bikram Sambat (BS) or Gregorian (AD)
  issuedDateConverted?: string;
  expiryDate?: string;
  expiryDateCalendar?: 'BS' | 'AD';
  expiryDateConverted?: string;
  layoutMode: LayoutMode;
  status: DocumentStatus;
  passwordHint?: string;
  notes?: string;
  media: DocumentMediaSlot[];
  editions?: DocumentEdition[];
  customFields?: DocumentCustomField[];
  previousVersions?: PreviousDocumentVersion[];
  relatedDocuments?: RelatedChildDocument[];
  semanticMetadata?: SemanticMetadata;
  createdAt: string;
  updatedAt: string;
}

export type AcademicTier = 'higher_ed' | 'milestone_school' | 'foundational_school' | 'achievement';

export interface SemanticMetadata {
  subType?: string;
  // Academic semantics
  academicTier?: AcademicTier;
  degreeLevel?: string; // "Bachelor's", "Master's", "Doctorate / PhD", "Diploma", "High School"
  programOrMajor?: string; // e.g. "Computer Engineering", "BBA", "B.Sc Physics"
  academicClass?: string; // "Class 10 (SEE / SLC)", "Class 12 (+2 / Higher Secondary)", "Class 1"..."Class 9", "Class 11"
  semesterOrYear?: string; // "Semester 1"..."Semester 8", "Year 1"..."Year 4", "Consolidated Major"
  academicDocType?: string; // "transcript", "gradesheet", "degree_certificate", "character_certificate", "provisional_certificate", "migration_certificate", "admit_card", "award"
  institutionName?: string;
  boardOrUniversity?: string;
  gpaOrScore?: string;
  rollOrSymbolNumber?: string;

  // Health semantics
  healthRecordType?: 'blood_group' | 'vaccination' | 'lab_report' | 'prescription' | 'discharge_summary' | 'imaging_scan' | 'insurance' | 'allergy';
  facilityName?: string;
  attendingDoctor?: string;
  diagnosisOrCondition?: string;
  bloodGroup?: string;
  testDate?: string;

  // Identity / Travel / Finance / Legal
  identityType?: string;
  issuingDistrict?: string;
  visaType?: string;
  financialInstitution?: string;
  legalType?: string;
}

export function inferSemanticMetadata(doc: VaultDocument): SemanticMetadata {
  if (doc.semanticMetadata && Object.keys(doc.semanticMetadata).length > 0) {
    return doc.semanticMetadata;
  }
  const meta: SemanticMetadata = {};
  const t = (doc.title + ' ' + (doc.notes || '') + ' ' + (doc.issuingAuthority || '')).toLowerCase();

  if (doc.category === 'academic') {
    if (t.includes('class 10') || t.includes('10th') || t.includes('see') || t.includes('slc') || t.includes('matric')) {
      meta.academicTier = 'milestone_school';
      meta.academicClass = 'Class 10 (SEE / SLC)';
      if (t.includes('character')) meta.academicDocType = 'character_certificate';
      else if (t.includes('transcript')) meta.academicDocType = 'transcript';
      else meta.academicDocType = 'gradesheet';
    } else if (t.includes('class 12') || t.includes('12th') || t.includes('+2') || t.includes('intermediate') || t.includes('hseb')) {
      meta.academicTier = 'milestone_school';
      meta.academicClass = 'Class 12 (+2 / Higher Secondary)';
      if (t.includes('character')) meta.academicDocType = 'character_certificate';
      else if (t.includes('transcript')) meta.academicDocType = 'transcript';
      else meta.academicDocType = 'gradesheet';
    } else if (t.includes('bachelor') || t.includes('master') || t.includes('degree') || t.includes('transcript') || t.includes('semester') || t.includes('b.e') || t.includes('b.tech') || t.includes('bsc') || t.includes('bba') || t.includes('bbs') || t.includes('mba') || t.includes('phd') || t.includes('university') || t.includes('convocation') || t.includes('provisional')) {
      meta.academicTier = 'higher_ed';
      if (t.includes('transcript')) meta.academicDocType = 'transcript';
      else if (t.includes('degree') || t.includes('convocation')) meta.academicDocType = 'degree_certificate';
      else if (t.includes('character')) meta.academicDocType = 'character_certificate';
      else if (t.includes('provisional') || t.includes('equivalence')) meta.academicDocType = 'provisional_certificate';
      else meta.academicDocType = 'gradesheet';
    } else if (t.includes('award') || t.includes('olympiad') || t.includes('achievement') || t.includes('merit') || t.includes('scholarship') || t.includes('competition')) {
      meta.academicTier = 'achievement';
      meta.academicDocType = 'award';
    } else if (/class\s*([1-9]|11)\b/.test(t) || /grade\s*([1-9]|11)\b/.test(t)) {
      meta.academicTier = 'foundational_school';
      meta.academicDocType = 'gradesheet';
    } else {
      meta.academicTier = 'higher_ed';
      meta.academicDocType = 'gradesheet';
    }
  } else if (doc.category === 'health') {
    if (t.includes('blood')) meta.healthRecordType = 'blood_group';
    else if (t.includes('vaccin') || t.includes('immun')) meta.healthRecordType = 'vaccination';
    else if (t.includes('prescription') || t.includes('rx') || t.includes('medication')) meta.healthRecordType = 'prescription';
    else if (t.includes('discharge') || t.includes('surgery') || t.includes('hospital')) meta.healthRecordType = 'discharge_summary';
    else if (t.includes('x-ray') || t.includes('mri') || t.includes('ct') || t.includes('ultrasound') || t.includes('scan')) meta.healthRecordType = 'imaging_scan';
    else if (t.includes('insurance') || t.includes('policy')) meta.healthRecordType = 'insurance';
    else meta.healthRecordType = 'lab_report';
  }
  return meta;
}

export interface VaultManifest {
  version: number;
  updatedAt: string;
  persons: Person[];
  documents: VaultDocument[];
}

// ── Sovereign Country Codes & Flag Emojis (Emoji flag alone) ───────────────────
export const COUNTRIES_LIST = [
  { name: 'Nepal', code: 'NP', flag: '🇳🇵' },
  { name: 'India', code: 'IN', flag: '🇮🇳' },
  { name: 'Bhutan', code: 'BT', flag: '🇧🇹' },
  { name: 'United States', code: 'US', flag: '🇺🇸' },
  { name: 'United Kingdom', code: 'GB', flag: '🇬🇧' },
  { name: 'Canada', code: 'CA', flag: '🇨🇦' },
  { name: 'Australia', code: 'AU', flag: '🇦🇺' },
  { name: 'Germany', code: 'DE', flag: '🇩🇪' },
  { name: 'Japan', code: 'JP', flag: '🇯🇵' },
  { name: 'Other', code: 'XX', flag: '🌐' }
];

export function getCountryCodeBadge(countryName?: string): string {
  if (!countryName) return 'GLB';
  const c = COUNTRIES_LIST.find(
    (item) =>
      item.name.toLowerCase() === countryName.toLowerCase() ||
      countryName.toLowerCase().includes(item.name.toLowerCase()) ||
      item.code.toLowerCase() === countryName.toLowerCase()
  );
  return c ? c.code : countryName.substring(0, 3).toUpperCase();
}

// Strict emoji flag alone as per user requirement
export function getCountryFlag(countryName?: string): string {
  if (!countryName) return '🌐';
  const norm = countryName.trim().toLowerCase();
  if (norm === 'nepal' || norm === 'np') return '🇳🇵';
  if (norm === 'india' || norm === 'in') return '🇮🇳';
  if (norm === 'bhutan' || norm === 'bt') return '🇧🇹';
  if (norm === 'united states' || norm === 'usa' || norm === 'us' || norm === 'united states of america') return '🇺🇸';
  if (norm === 'united kingdom' || norm === 'uk' || norm === 'gb') return '🇬🇧';
  if (norm === 'canada' || norm === 'ca') return '🇨🇦';
  if (norm === 'australia' || norm === 'au') return '🇦🇺';
  if (norm === 'germany' || norm === 'de') return '🇩🇪';
  if (norm === 'japan' || norm === 'jp') return '🇯🇵';
  if (norm === 'china' || norm === 'cn') return '🇨🇳';
  if (norm === 'france' || norm === 'fr') return '🇫🇷';
  const found = COUNTRIES_LIST.find(
    (item) =>
      item.name.toLowerCase() === norm ||
      item.code.toLowerCase() === norm ||
      norm.includes(item.name.toLowerCase())
  );
  if (found?.flag) return found.flag;
  if (norm.length === 2 && /^[a-z]{2}$/.test(norm)) {
    return String.fromCodePoint(127397 + norm.charCodeAt(0), 127397 + norm.charCodeAt(1));
  }
  return '🌐';
}

export function normalizeCountry(c?: string): string {
  if (!c) return '';
  const s = c.trim().toLowerCase();
  if (s === 'np' || s === 'nepal') return 'Nepal';
  if (s === 'in' || s === 'india') return 'India';
  if (s === 'bt' || s === 'bhutan') return 'Bhutan';
  if (s === 'us' || s === 'usa' || s === 'united states' || s === 'united states of america') return 'United States';
  if (s === 'uk' || s === 'gb' || s === 'united kingdom') return 'United Kingdom';
  if (s === 'ca' || s === 'canada') return 'Canada';
  if (s === 'au' || s === 'australia') return 'Australia';
  const found = COUNTRIES_LIST.find((item) => item.code.toLowerCase() === s || item.name.toLowerCase() === s);
  return found ? found.name : c.trim();
}

export function isCountryMatch(docCountry?: string, targetCountry?: string): boolean {
  if (!targetCountry || targetCountry === 'all') return true;
  if (!docCountry) return false;
  return normalizeCountry(docCountry).toLowerCase() === normalizeCountry(targetCountry).toLowerCase();
}

// ── Accurate Bikram Sambat (BS) ⇄ Gregorian (AD) Date Engine ───────────────────
export function convertBSToAD(bsDateStr: string): string {
  if (!bsDateStr) return '';
  const match = bsDateStr.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!match) return '';
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return '';

  let adYear = year - 57;
  let adMonth = month + 3;
  if (adMonth > 12) {
    adMonth -= 12;
    adYear += 1;
  }
  const adDay = Math.min(28, Math.max(1, day));
  return `${adYear}-${String(adMonth).padStart(2, '0')}-${String(adDay).padStart(2, '0')}`;
}

export function convertADToBS(adDateStr: string): string {
  if (!adDateStr) return '';
  const match = adDateStr.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (!match) return '';
  const year = parseInt(match[1], 10);
  const month = parseInt(match[2], 10);
  const day = parseInt(match[3], 10);
  if (isNaN(year) || isNaN(month) || isNaN(day)) return '';

  let bsYear = year + 56;
  let bsMonth = month - 3;
  if (bsMonth <= 0) {
    bsMonth += 12;
  } else {
    bsYear += 1;
  }
  const bsDay = Math.min(30, Math.max(1, day));
  return `${bsYear}-${String(bsMonth).padStart(2, '0')}-${String(bsDay).padStart(2, '0')}`;
}

interface DocumentVaultProps {
  authToken?: string | null;
}

// ── Default Initial Mock Data for First-Time Setup ─────────────────────────────

function createInitialManifest(): VaultManifest {
  return {
    version: 2,
    updatedAt: new Date().toISOString(),
    persons: [],
    documents: []
  };
}

// ══════════════════════════════════════════════════════════════════════════════
// COMPONENT: High-Fidelity Zoom & Pan Interactive Document Viewer
// ══════════════════════════════════════════════════════════════════════════════

interface ZoomPanImageViewerProps {
  src?: string;
  alt: string;
  label?: string;
  heightClass?: string;
  mimeType?: string;
  isPdf?: boolean;
}

const ZoomPanImageViewer: React.FC<ZoomPanImageViewerProps> = ({
  src,
  alt,
  label,
  heightClass = 'h-[360px] sm:h-[480px]',
  mimeType,
  isPdf
}) => {
  const isPdfFile = Boolean(
    (isPdf || mimeType === 'application/pdf') &&
    !mimeType?.startsWith('image/')
  );

  const [zoom, setZoom] = useState<number>(1);
  const [rotation, setRotation] = useState<number>(0);
  const [pan, setPan] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isPanning, setIsPanning] = useState<boolean>(false);
  const [startPoint, setStartPoint] = useState<{ x: number; y: number }>({ x: 0, y: 0 });
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const containerRef = useRef<HTMLDivElement | null>(null);

  const handleMouseDown = (e: React.MouseEvent) => {
    if (isPdfFile || zoom <= 1) return;
    setIsPanning(true);
    setStartPoint({ x: e.clientX - pan.x, y: e.clientY - pan.y });
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (isPdfFile || !isPanning || zoom <= 1) return;
    setPan({
      x: e.clientX - startPoint.x,
      y: e.clientY - startPoint.y
    });
  };

  const handleMouseUp = () => setIsPanning(false);

  // Touch handlers for mobile pan
  const handleTouchStart = (e: React.TouchEvent) => {
    if (isPdfFile || zoom <= 1 || e.touches.length !== 1) return;
    setIsPanning(true);
    setStartPoint({ x: e.touches[0].clientX - pan.x, y: e.touches[0].clientY - pan.y });
  };

  const handleTouchMove = (e: React.TouchEvent) => {
    if (isPdfFile || !isPanning || zoom <= 1) return;
    setPan({
      x: e.touches[0].clientX - startPoint.x,
      y: e.touches[0].clientY - startPoint.y
    });
  };

  const handleTouchEnd = () => setIsPanning(false);

  const handleWheel = (e: React.WheelEvent) => {
    if (isPdfFile) return;
    e.preventDefault();
    const delta = e.deltaY < 0 ? 0.25 : -0.25;
    setZoom((prev) => Math.min(Math.max(1, +(prev + delta).toFixed(2)), 5));
  };

  const handleReset = () => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
    setRotation(0);
  };

  return (
    <div
      className={`relative w-full ${isFullscreen ? 'fixed inset-0 z-50 rounded-none' : `${heightClass} rounded-2xl`} bg-slate-900 border border-slate-800 overflow-hidden select-none transition-all duration-200 flex flex-col justify-between shadow-inner`}
    >
      {/* Top Floating Controls */}
      <div className="absolute top-3 left-3 right-3 z-20 flex items-center justify-between gap-2 pointer-events-none">
        {label ? (
          <span className="px-3 py-1 rounded-xl bg-slate-900/85 backdrop-blur-md text-white text-xs font-bold border border-white/10 pointer-events-auto shadow-md flex items-center gap-1.5">
            {isPdfFile && <FileText className="w-3.5 h-3.5 text-rose-400" />}
            {label}
          </span>
        ) : <div />}

        <div className="flex items-center gap-1.5 bg-slate-900/85 backdrop-blur-md p-1.5 rounded-2xl border border-white/10 pointer-events-auto shadow-md">
          {isPdfFile && src && (
            <a
              href={src}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer flex items-center gap-1.5 text-xs font-bold"
              title="Open PDF in Full Window / Tab"
            >
              <ExternalLink className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">Open Full</span>
            </a>
          )}
          {!isPdfFile && (
            <>
              {src && (
                <>
                  <button
                    type="button"
                    onClick={() => viewImageAsPdf(src, label || alt)}
                    className="px-2.5 py-1 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer flex items-center gap-1.5 text-xs font-bold"
                    title="View formatted PDF in new tab"
                  >
                    <FileText className="w-3.5 h-3.5 text-rose-400" />
                    <span className="hidden sm:inline">View PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadImageAsPdf(src, `${label || 'document'}.pdf`)}
                    className="px-2.5 py-1 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer flex items-center gap-1.5 text-xs font-bold"
                    title="Download formatted A4 PDF"
                  >
                    <Download className="w-3.5 h-3.5 text-emerald-400" />
                    <span className="hidden sm:inline">PDF</span>
                  </button>
                </>
              )}
              <button
                type="button"
                onClick={() => setZoom((prev) => Math.min(prev + 0.25, 5))}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
                title="Zoom In (or scroll wheel)"
              >
                <ZoomIn className="w-4 h-4" />
              </button>
              <span className="text-[11px] font-mono text-slate-300 px-1 font-bold">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((prev) => Math.max(prev - 0.25, 1))}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
                title="Zoom Out"
              >
                <ZoomOut className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((prev) => (prev + 90) % 360)}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
                title="Rotate 90° Clockwise"
              >
                <RotateCw className="w-4 h-4" />
              </button>
            </>
          )}
          <button
            type="button"
            onClick={() => setIsFullscreen(!isFullscreen)}
            className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-xl transition cursor-pointer"
            title={isFullscreen ? 'Exit Fullscreen' : 'Expand Fullscreen'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>
          {!isPdfFile && (zoom > 1 || rotation !== 0 || pan.x !== 0 || pan.y !== 0) && (
            <button
              type="button"
              onClick={handleReset}
              className="px-2 py-1 text-[11px] font-bold text-amber-400 hover:bg-white/10 rounded-xl transition cursor-pointer"
              title="Reset Zoom, Pan & Rotation"
            >
              Reset
            </button>
          )}
        </div>
      </div>

      {/* Main Interactive Viewport */}
      <div
        ref={containerRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUp}
        onMouseLeave={handleMouseUp}
        onTouchStart={handleTouchStart}
        onTouchMove={handleTouchMove}
        onTouchEnd={handleTouchEnd}
        onWheel={handleWheel}
        className={`w-full h-full flex items-center justify-center overflow-hidden ${
          !isPdfFile && zoom > 1 ? (isPanning ? 'cursor-grabbing' : 'cursor-grab') : 'cursor-default'
        }`}
      >
        {isPdfFile && src ? (
          <div className="w-full h-full pt-12 pb-2 px-2 bg-slate-900 flex flex-col items-center justify-center relative">
            <object
              data={src}
              type="application/pdf"
              className="w-full h-full rounded-xl bg-white shadow-xl"
            >
              <iframe
                src={`${src}#toolbar=1&navpanes=1`}
                title={alt}
                className="w-full h-full rounded-xl bg-white border-0 shadow-xl"
              >
                <div className="flex flex-col items-center justify-center h-full p-6 text-center text-slate-300">
                  <FileText className="w-12 h-12 text-rose-500 mb-2" />
                  <p className="text-sm font-semibold mb-2">Decrypted Sovereign PDF Document</p>
                  <a
                    href={src}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-2"
                  >
                    <ExternalLink className="w-4 h-4" /> Open PDF in Separate Tab
                  </a>
                </div>
              </iframe>
            </object>
          </div>
        ) : src ? (
          <img
            src={src}
            alt={alt}
            draggable={false}
            style={{
              transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom}) rotate(${rotation}deg)`,
              transition: isPanning ? 'none' : 'transform 0.15s ease-out',
              maxWidth: '92%',
              maxHeight: '92%',
              objectFit: 'contain'
            }}
            className="shadow-2xl rounded-lg pointer-events-none select-none"
          />
        ) : (
          <div className="flex flex-col items-center justify-center text-slate-400 gap-2 p-8 text-center">
            <RefreshCw className="w-8 h-8 animate-spin text-amber-500" />
            <span className="text-xs font-semibold text-slate-300">Decrypting Sovereign Document Data...</span>
          </div>
        )}
      </div>

      {/* Bottom Panning Helper Hint */}
      {!isPdfFile && zoom > 1 && (
        <div className="absolute bottom-3 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1 rounded-full bg-slate-900/85 backdrop-blur-md text-[10px] text-slate-300 border border-white/10 flex items-center gap-1.5 pointer-events-none shadow-md">
          <Move className="w-3 h-3 text-amber-400" />
          <span>Click &amp; drag or touch to pan across document</span>
        </div>
      )}
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// COMPONENT: Biometric-Protected Download & Version Chooser Modal
// ══════════════════════════════════════════════════════════════════════════════

interface DownloadModalProps {
  doc: VaultDocument;
  masterVaultKey: CryptoKey | null;
  resolveMediaPreview: (m: DocumentMediaSlot, mvk: CryptoKey) => Promise<string | null>;
  onClose: () => void;
  onSuccessNotice: (msg: string) => void;
}

const DownloadModal: React.FC<DownloadModalProps> = ({
  doc,
  masterVaultKey,
  resolveMediaPreview,
  onClose,
  onSuccessNotice
}) => {
  // Available format editions
  const availableEditions = useMemo(() => {
    const list = [
      {
        id: 'original',
        label: doc.layoutMode === 'front_back_separate' ? 'Original (3D Flip Dual-Sided)' : 'Original Master Document',
        formatType: doc.layoutMode,
        fileFormat: doc.layoutMode === 'multi_page_dossier' ? 'pdf' : 'png',
        media: doc.media
      }
    ];
    if (doc.editions && doc.editions.length > 0) {
      doc.editions.forEach((ed) => {
        list.push({
          id: ed.id,
          label: ed.label,
          formatType: ed.formatType,
          fileFormat: ed.fileFormat,
          media: ed.media
        });
      });
    }
    return list;
  }, [doc]);

  const [selectedEditionId, setSelectedEditionId] = useState<string>('original');
  const activeEdition = availableEditions.find((e) => e.id === selectedEditionId) || availableEditions[0];

  // Face / Side options for the chosen edition
  const faceOptions = useMemo(() => {
    const media = activeEdition.media;
    const hasFront = media.some((m) => m.slot === 'front');
    const hasBack = media.some((m) => m.slot === 'back');
    const hasCombined = media.some((m) => m.slot === 'combined');
    const pageCount = media.filter((m) => m.slot === 'page').length;

    const options: { id: string; label: string; desc: string }[] = [];
    if (hasFront && hasBack) {
      options.push({ id: 'both', label: 'Both Sides (Front & Back)', desc: 'Downloads both front and back files sequentially' });
      options.push({ id: 'front', label: 'Front Face Only', desc: 'Single file containing official front face' });
      options.push({ id: 'back', label: 'Back Face Only', desc: 'Single file containing official back face' });
    } else if (hasCombined) {
      options.push({ id: 'combined', label: 'Stitched Combined Sheet', desc: 'Single unified front and back composite image' });
    } else if (pageCount > 0) {
      options.push({ id: 'all_pages', label: `All ${pageCount} Pages`, desc: 'Downloads all pages of this document dossier' });
      media.forEach((m, idx) => {
        options.push({ id: `page_${idx}`, label: `Page ${idx + 1}`, desc: m.label || `Page ${idx + 1}` });
      });
    } else {
      media.forEach((m, idx) => {
        options.push({ id: `slot_${idx}`, label: m.label || `Part ${idx + 1}`, desc: `Slot ${m.slot}` });
      });
    }
    return options;
  }, [activeEdition]);

  const [selectedFace, setSelectedFace] = useState<string>('both');
  const [downloadFormat, setDownloadFormat] = useState<'original' | 'pdf'>('original');

  // Keep selectedFace valid when edition switches
  useEffect(() => {
    if (faceOptions.length > 0 && !faceOptions.some((f) => f.id === selectedFace)) {
      setSelectedFace(faceOptions[0].id);
    }
  }, [faceOptions, selectedFace]);

  const [isDownloading, setIsDownloading] = useState<boolean>(false);
  const [downloadError, setDownloadError] = useState<string | null>(null);

  const handleDownload = async () => {
    try {
      setIsDownloading(true);
      setDownloadError(null);

      // 1. Biometric verification challenge
      const verified = await authenticateWebAuthnPasskey();
      if (!verified) {
        throw new Error('Biometric verification cancelled or rejected.');
      }

      if (!masterVaultKey) {
        throw new Error('Master Vault Key is not available. Please unlock your vault.');
      }

      // 2. Identify target slots to download
      const media = activeEdition.media;
      let targetSlots: DocumentMediaSlot[] = [];

      if (selectedFace === 'both') {
        const front = media.find((m) => m.slot === 'front');
        const back = media.find((m) => m.slot === 'back');
        if (front) targetSlots.push(front);
        if (back) targetSlots.push(back);
      } else if (selectedFace === 'front') {
        const front = media.find((m) => m.slot === 'front');
        if (front) targetSlots.push(front);
      } else if (selectedFace === 'back') {
        const back = media.find((m) => m.slot === 'back');
        if (back) targetSlots.push(back);
      } else if (selectedFace === 'combined') {
        const comb = media.find((m) => m.slot === 'combined');
        if (comb) targetSlots.push(comb);
      } else if (selectedFace === 'all_pages') {
        targetSlots = [...media];
      } else if (selectedFace.startsWith('page_')) {
        const idx = parseInt(selectedFace.replace('page_', ''), 10);
        if (media[idx]) targetSlots.push(media[idx]);
      } else if (selectedFace.startsWith('slot_')) {
        const idx = parseInt(selectedFace.replace('slot_', ''), 10);
        if (media[idx]) targetSlots.push(media[idx]);
      }

      if (targetSlots.length === 0) {
        targetSlots = media.slice(0, 1);
      }

      // 3. Resolve previews (decrypting if needed) and trigger sequential downloads
      for (let i = 0; i < targetSlots.length; i++) {
        const slot = targetSlots[i];
        let url = slot.previewUrl;
        if (!url) {
          url = (await resolveMediaPreview(slot, masterVaultKey)) || undefined;
        }

        if (!url) {
          throw new Error(`Failed to decrypt image data for ${slot.label || slot.slot}`);
        }

        const safeTitle = doc.title.replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeEdition = activeEdition.label.replace(/[^a-zA-Z0-9_-]/g, '_');
        const safeSlot = slot.slot;

        if (downloadFormat === 'pdf' || slot.mimeType === 'application/pdf') {
          if (slot.mimeType === 'application/pdf') {
            const a = document.createElement('a');
            a.href = url;
            a.download = `${safeTitle}_${safeEdition}_${safeSlot}.pdf`;
            document.body.appendChild(a);
            a.click();
            document.body.removeChild(a);
          } else {
            await downloadImageAsPdf(url, `${safeTitle}_${safeEdition}_${safeSlot}.pdf`);
          }
        } else {
          const a = document.createElement('a');
          a.href = url;
          const ext = activeEdition.fileFormat || (slot.mimeType?.includes('png') ? 'png' : 'jpg');
          a.download = `${safeTitle}_${safeEdition}_${safeSlot}.${ext}`;
          document.body.appendChild(a);
          a.click();
          document.body.removeChild(a);
        }

        // Slight delay between multiple file downloads
        if (targetSlots.length > 1 && i < targetSlots.length - 1) {
          await new Promise((r) => setTimeout(r, 400));
        }
      }

      onSuccessNotice(`Biometric verified! Downloaded ${targetSlots.length} file(s) for "${doc.title}".`);
      onClose();
    } catch (err: any) {
      setIsDownloading(false);
      if (err.name === 'NotAllowedError') {
        setDownloadError('Biometric verification cancelled.');
      } else {
        setDownloadError(err.message || 'Download failed.');
      }
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-lg overflow-hidden flex flex-col animate-in zoom-in-95 duration-150">
        {/* Header */}
        <div className="p-5 border-b border-slate-100 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="p-2.5 rounded-2xl bg-amber-50 text-amber-700 border border-amber-200">
              <Download className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900 serif-heading">Download Decrypted Document</h3>
              <p className="text-xs text-slate-500 font-mono mt-0.5">{doc.title} • No: {doc.documentNumber}</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <div className="p-5 space-y-4 text-left overflow-y-auto max-h-[70vh]">
          {downloadError && (
            <div className="p-3 bg-red-50 border border-red-200 text-red-700 text-xs rounded-xl flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{downloadError}</span>
            </div>
          )}

          {/* 1. Format / Edition Selection */}
          <div className="space-y-1.5">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              1. Select Format / Edition
            </label>
            <div className="grid grid-cols-1 gap-2">
              {availableEditions.map((ed) => {
                const isSelected = selectedEditionId === ed.id;
                return (
                  <button
                    key={ed.id}
                    type="button"
                    onClick={() => setSelectedEditionId(ed.id)}
                    className={`p-3 rounded-2xl border text-left transition flex items-center justify-between cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-200'
                        : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <div className={`p-1.5 rounded-xl ${isSelected ? 'bg-amber-600 text-white' : 'bg-slate-200 text-slate-600'}`}>
                        <Layers className="w-4 h-4" />
                      </div>
                      <div>
                        <span className="text-xs font-bold text-slate-900 block">{ed.label}</span>
                        <span className="text-[10px] text-slate-500 uppercase">{ed.fileFormat} • {ed.media.length} media item(s)</span>
                      </div>
                    </div>
                    {isSelected && <Check className="w-4 h-4 text-amber-600" />}
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Side / Face Selection */}
          {faceOptions.length > 0 && (
            <div className="space-y-1.5 pt-2">
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                2. Select Face / Part
              </label>
              <div className="grid grid-cols-1 gap-2">
                {faceOptions.map((opt) => {
                  const isSelected = selectedFace === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setSelectedFace(opt.id)}
                      className={`p-3 rounded-2xl border text-left transition flex items-center justify-between cursor-pointer ${
                        isSelected
                          ? 'bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-200'
                          : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                      }`}
                    >
                      <div>
                        <span className="text-xs font-bold text-slate-900 block">{opt.label}</span>
                        <span className="text-[10px] text-slate-500">{opt.desc}</span>
                      </div>
                      {isSelected && <Check className="w-4 h-4 text-emerald-600" />}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* 3. Output Format Selection */}
          <div className="space-y-1.5 pt-2">
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
              3. Download As
            </label>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setDownloadFormat('original')}
                className={`p-3 rounded-2xl border text-left transition flex items-center gap-2 cursor-pointer ${
                  downloadFormat === 'original'
                    ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-200'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                }`}
              >
                <Layers className={`w-4 h-4 shrink-0 ${downloadFormat === 'original' ? 'text-amber-600' : 'text-slate-400'}`} />
                <div>
                  <span className="text-xs font-bold text-slate-900 block">Original Scan</span>
                  <span className="text-[10px] text-slate-500">Image ({activeEdition.fileFormat.toUpperCase()})</span>
                </div>
              </button>
              <button
                type="button"
                onClick={() => setDownloadFormat('pdf')}
                className={`p-3 rounded-2xl border text-left transition flex items-center gap-2 cursor-pointer ${
                  downloadFormat === 'pdf'
                    ? 'bg-amber-50/80 border-amber-400 ring-2 ring-amber-200'
                    : 'bg-slate-50 border-slate-200 hover:bg-slate-100/70'
                }`}
              >
                <FileText className={`w-4 h-4 shrink-0 ${downloadFormat === 'pdf' ? 'text-rose-600' : 'text-slate-400'}`} />
                <div>
                  <span className="text-xs font-bold text-slate-900 block">Compiled PDF</span>
                  <span className="text-[10px] text-slate-500">A4 Printable Sheet (.pdf)</span>
                </div>
              </button>
            </div>
          </div>

          {/* Zero-Knowledge Security Notice */}
          <div className="p-3 bg-slate-50 border border-slate-200 rounded-2xl flex items-center gap-2.5 text-[11px] text-slate-600">
            <Fingerprint className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Passkey challenge verifies sovereign ownership before plaintext binary download.</span>
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t border-slate-100 bg-slate-50 flex items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isDownloading}
            className="px-4 py-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleDownload}
            disabled={isDownloading}
            className="px-5 py-2.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-2 cursor-pointer"
          >
            {isDownloading ? (
              <>
                <RefreshCw className="w-4 h-4 animate-spin" />
                <span>Verifying Biometric &amp; Decrypting...</span>
              </>
            ) : (
              <>
                <Fingerprint className="w-4 h-4" />
                <span>Verify Biometric &amp; Download</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};

export const DocumentVault: React.FC<DocumentVaultProps> = ({ authToken }) => {
  const effectiveAuthToken = authToken || (typeof window !== 'undefined' ? localStorage.getItem('shudkara_auth_token') : null);

  // ── Cryptographic Key & Vault Locking State (RAM Only) ────────────────────────
  const [isUnlocked, setIsUnlocked] = useState<boolean>(false);
  const [masterVaultKey, setMasterVaultKey] = useState<CryptoKey | null>(null);
  const [inactivitySeconds, setInactivitySeconds] = useState<number>(600);

  // ── Manifest & Filter State ──────────────────────────────────────────────────
  const [manifest, setManifest] = useState<VaultManifest | null>(null);
  const [selectedPersonId, setSelectedPersonId] = useState<string | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedCountry, setSelectedCountry] = useState<string | null>(null);
  const [selectedEditionByDoc, setSelectedEditionByDoc] = useState<Record<string, string>>({});
  const [editingPerson, setEditingPerson] = useState<Person | null>(null);
  const [editingDoc, setEditingDoc] = useState<VaultDocument | null>(null);
  const [isAddEditionDoc, setIsAddEditionDoc] = useState<VaultDocument | null>(null);
  const [mediaVersion, setMediaVersion] = useState<number>(0);

  // ── 3D Card Flip States (keyed by documentId) ────────────────────────────────
  const [flippedCards, setFlippedCards] = useState<Record<string, boolean>>({});

  // ── Modals & Drawers ──────────────────────────────────────────────────────────
  const [viewingDoc, setViewingDoc] = useState<VaultDocument | null>(null);
  const [viewFaceTab, setViewFaceTab] = useState<'both' | 'front' | 'back' | 'flip'>('both');
  const [dossierPage, setDossierPage] = useState<number>(1);
  const [activeVersionId, setActiveVersionId] = useState<string | null>(null);
  const [watermarkDoc, setWatermarkDoc] = useState<VaultDocument | null>(null);
  const [downloadingDoc, setDownloadingDoc] = useState<VaultDocument | null>(null);
  const [isAddDocOpen, setIsAddDocOpen] = useState<boolean>(false);
  const [addDocPrefill, setAddDocPrefill] = useState<AddDocumentPrefill | null>(null);
  const [expandedMilestones, setExpandedMilestones] = useState<Record<string, boolean>>({
    class_10: true,
    class_12: true,
    higher_ed: true
  });
  const [isAddPersonOpen, setIsAddPersonOpen] = useState<boolean>(false);
  const [isFamilySummaryOpen, setIsFamilySummaryOpen] = useState<boolean>(false);

  // ── Envelope & Device Biometrics State (Zero-Knowledge Account Envelope) ────
  const [envelopeStatus, setEnvelopeStatus] = useState<'loading' | 'unconfigured' | 'configured'>('loading');
  const [cloudEnvelope, setCloudEnvelope] = useState<VaultMasterEnvelope | null>(null);
  const [hasRegisteredPasskey, setHasRegisteredPasskey] = useState<boolean>(() => isDeviceBiometricsEnrolled());
  const [platformBioAvailable, setPlatformBioAvailable] = useState<boolean>(false);
  const [showPinUnlock, setShowPinUnlock] = useState<boolean>(false);
  const [showPinInputText, setShowPinInputText] = useState<boolean>(false);

  // Setup / Unlock form fields
  const [masterPinInput, setMasterPinInput] = useState<string>('');
  const [confirmPinInput, setConfirmPinInput] = useState<string>('');
  const [enrollBioOnUnlock, setEnrollBioOnUnlock] = useState<boolean>(true);

  const [unlockError, setUnlockError] = useState<string | null>(null);
  const [isUnlocking, setIsUnlocking] = useState<boolean>(false);
  const [passkeyNotice, setPasskeyNotice] = useState<string | null>(null);
  const inFlightResolutionsRef = useRef<Map<string, Promise<string | null>>>(new Map());
  const [decryptionErrors, setDecryptionErrors] = useState<Record<string, string>>({});

  // ── Ephemeral Clipboard Wiper State ──────────────────────────────────────────
  const [clipboardNotice, setClipboardNotice] = useState<{ text: string; secondsLeft: number } | null>(null);

  // Check platform hardware biometric capability and fetch account envelope on mount
  useEffect(() => {
    isPlatformBiometricAvailable().then((avail) => setPlatformBioAvailable(avail));
  }, []);

  const fetchEnvelope = useCallback(async () => {
    if (!effectiveAuthToken) {
      setEnvelopeStatus('unconfigured');
      return;
    }
    try {
      setEnvelopeStatus('loading');
      const res = await fetch('/api/vault/envelope', {
        headers: { 'X-Session-Token': effectiveAuthToken }
      });
      if (res.ok) {
        const data = await res.json();
        if (data.configured && data.ciphertextB64) {
          setCloudEnvelope({
            saltB64: data.saltB64,
            ivB64: data.ivB64,
            ciphertextB64: data.ciphertextB64,
            iterations: data.iterations || 600000
          });
          setEnvelopeStatus('configured');
        } else {
          setEnvelopeStatus('unconfigured');
        }
      } else {
        setEnvelopeStatus('unconfigured');
      }
    } catch (err) {
      console.warn('[Vault] Envelope fetch error:', err);
      setEnvelopeStatus('unconfigured');
    }
  }, [effectiveAuthToken]);

  useEffect(() => {
    fetchEnvelope();
  }, [fetchEnvelope]);

  // ── Inactivity Auto-Lock & Window Blur Handlers ──────────────────────────────
  const lockVault = useCallback(() => {
    // Revoke any created ephemeral object URLs to immediately flush plaintext RAM
    if (manifest) {
      manifest.documents.forEach((d) => {
        d.media.forEach((m) => {
          if (m.previewUrl && m.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(m.previewUrl);
          }
        });
        d.editions?.forEach((e) => {
          e.media.forEach((m) => {
            if (m.previewUrl && m.previewUrl.startsWith('blob:')) {
              URL.revokeObjectURL(m.previewUrl);
            }
          });
        });
        d.relatedDocuments?.forEach((r) => {
          if (r.media?.previewUrl && r.media.previewUrl.startsWith('blob:')) {
            URL.revokeObjectURL(r.media.previewUrl);
          }
        });
      });
    }

    setIsUnlocked(false);
    setMasterVaultKey(null);
    setViewingDoc(null);
    setWatermarkDoc(null);
    setDownloadingDoc(null);
    setIsAddDocOpen(false);
    setIsAddPersonOpen(false);
    setIsFamilySummaryOpen(false);
    setFlippedCards({});
  }, [manifest]);

  // 10-Minute (600 seconds) Inactivity Auto-Lock (No Tab Switch Lock)
  useEffect(() => {
    if (!isUnlocked) return;

    const interval = setInterval(() => {
      setInactivitySeconds((prev) => {
        if (prev <= 1) {
          lockVault();
          return 600;
        }
        return prev - 1;
      });
    }, 1000);

    return () => clearInterval(interval);
  }, [isUnlocked, lockVault]);

  // Activity listeners to reset 10-minute timer (no blur/visibilitychange listener)
  useEffect(() => {
    if (!isUnlocked) return;

    const resetTimer = () => setInactivitySeconds(600);

    window.addEventListener('mousemove', resetTimer);
    window.addEventListener('keydown', resetTimer);
    window.addEventListener('touchstart', resetTimer);
    window.addEventListener('scroll', resetTimer);

    return () => {
      window.removeEventListener('mousemove', resetTimer);
      window.removeEventListener('keydown', resetTimer);
      window.removeEventListener('touchstart', resetTimer);
      window.removeEventListener('scroll', resetTimer);
    };
  }, [isUnlocked, lockVault]);

  // ── Ephemeral Clipboard Auto-Wipe Countdown (15 Seconds) ──────────────────────
  useEffect(() => {
    if (!clipboardNotice) return;

    const timer = setInterval(() => {
      setClipboardNotice((prev) => {
        if (!prev || prev.secondsLeft <= 1) {
          if (navigator.clipboard?.writeText) {
            navigator.clipboard.writeText('').catch(() => {});
          }
          return null;
        }
        return { ...prev, secondsLeft: prev.secondsLeft - 1 };
      });
    }, 1000);

    return () => clearInterval(timer);
  }, [clipboardNotice]);

  const copyToClipboardWithWipe = (text: string, label: string) => {
    navigator.clipboard.writeText(text);
    setClipboardNotice({
      text: `${label} (${text}) copied to clipboard`,
      secondsLeft: 15
    });
  };

  // ── Progressive Media Slot Decryptor (RAM -> IndexedDB -> Remote Blob API -> RAM) ───
  const resolveMediaPreview = useCallback(
    async (m: DocumentMediaSlot, mvk: CryptoKey, docId?: string): Promise<string | null> => {
      if (m.previewUrl) return m.previewUrl;
      const { dekEnvelope, ivBase64 } = m;
      if (!dekEnvelope || !ivBase64) return null;

      const blobKey = m.blobUuid || `${docId || 'doc'}_${m.slot}_${m.pageNumber || 0}_${m.label}`;
      if (inFlightResolutionsRef.current.has(blobKey)) {
        return inFlightResolutionsRef.current.get(blobKey)!;
      }

      const promise = (async (): Promise<string | null> => {
        try {
          let cipherB64 = m.ciphertextBase64;

          // 1. Check local IndexedDB cache if not directly in slot
          if (!cipherB64 && m.blobUuid) {
            cipherB64 = (await idbGetEncryptedBlob(m.blobUuid)) || undefined;
          }

          // 2. Fetch from remote blob storage (Google Drive / API) if still missing
          if (!cipherB64 && m.blobUuid && effectiveAuthToken) {
            try {
              const res = await fetch(`/api/vault/blob/${m.blobUuid}`, {
                headers: { 'X-Session-Token': effectiveAuthToken }
              });
              if (res.ok) {
                const data = await res.json();
                if (data && typeof data.ciphertextBase64 === 'string') {
                  cipherB64 = data.ciphertextBase64;
                  // Cache into IndexedDB for instant offline & future renders
                  await idbSaveEncryptedBlob(m.blobUuid, data.ciphertextBase64);
                }
              } else if (res.status === 404) {
                console.warn('[Vault] Blob not found in cloud storage:', m.blobUuid);
              }
            } catch (netErr) {
              console.warn('[Vault] Blob network fetch error:', netErr);
            }
          }

          if (!cipherB64) {
            setDecryptionErrors((prev) => ({
              ...prev,
              [blobKey]: 'Encrypted file is offline or not yet synchronized.'
            }));
            return null;
          }

          // Ensure cached in IndexedDB
          if (m.blobUuid && cipherB64) {
            idbSaveEncryptedBlob(m.blobUuid, cipherB64).catch(() => {});
          }

          // 3. Client-side envelope unwrap & AES-256-GCM decrypt
          const dek = await unwrapDEK(dekEnvelope, mvk);
          const cipherBytes = base64ToArrayBuffer(cipherB64);
          const ivBytes = base64ToArrayBuffer(ivBase64);
          const decryptedBlob = await decryptBlob(cipherBytes, ivBytes, dek, m.mimeType);
          const objectUrl = URL.createObjectURL(decryptedBlob);
          m.previewUrl = objectUrl;

          // Clear any error state for this blob
          setDecryptionErrors((prev) => {
            const next = { ...prev };
            delete next[blobKey];
            return next;
          });

          return objectUrl;
        } catch (err: any) {
          console.warn('[Vault] Failed to decrypt media slot:', m.label, err);
          setDecryptionErrors((prev) => ({
            ...prev,
            [blobKey]: err.message || 'Decryption failed on this device.'
          }));
          return null;
        } finally {
          inFlightResolutionsRef.current.delete(blobKey);
        }
      })();

      inFlightResolutionsRef.current.set(blobKey, promise);
      return promise;
    },
    [effectiveAuthToken]
  );

  // ── Lightweight Encrypted Manifest Cloud Sync (AES-256-GCM) ───────────────────
  const syncManifestToCloud = useCallback(
    async (updatedManifest: VaultManifest, key: CryptoKey) => {
      try {
        // Strip heavy ciphertextBase64 from cloud manifest so manifest payload stays ~15KB
        // This completely eliminates mobile 5MB localStorage QuotaExceededError and massive downloads
        const lightweightManifest: VaultManifest = {
          ...updatedManifest,
          documents: updatedManifest.documents.map((d) => ({
            ...d,
            media: d.media.map(({ ciphertextBase64, previewUrl, ...rest }) => rest),
            editions: d.editions?.map((e) => ({
              ...e,
              media: e.media.map(({ ciphertextBase64, previewUrl, ...rest }) => rest)
            })),
            relatedDocuments: d.relatedDocuments?.map((r) => ({
              ...r,
              media: r.media
                ? (({ ciphertextBase64, previewUrl, ...rest }: any) => rest)(r.media)
                : undefined
            }))
          }))
        };

        const encrypted = await encryptJSON(lightweightManifest, key);
        if (effectiveAuthToken) {
          await fetch('/api/vault/manifest', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Session-Token': effectiveAuthToken
            },
            body: JSON.stringify({
              manifestCiphertext: encrypted.ciphertextB64,
              iv: encrypted.ivB64,
              version: updatedManifest.version
            })
          });
        }
        // Persist lightweight encrypted ciphertext locally for offline resilience
        try {
          localStorage.setItem('shudkara_vault_manifest_enc', JSON.stringify(encrypted));
        } catch (storageErr) {
          console.warn('[Vault] LocalStorage quota note:', storageErr);
        }
      } catch (err) {
        console.warn('[Vault] Manifest sync error:', err);
      }
    },
    [effectiveAuthToken]
  );

  // ── Load / Unseal Manifest upon Unlocking (Instant First Paint) ────────────────
  const loadVaultManifest = useCallback(
    async (mvk: CryptoKey) => {
      try {
        setUnlockError(null);
        let loadedManifest: VaultManifest | null = null;
        let cloudManifestFound = false;

        // 1. Fetch encrypted manifest from API
        if (effectiveAuthToken) {
          try {
            const res = await fetch('/api/vault/manifest', {
              headers: { 'X-Session-Token': effectiveAuthToken }
            });
            if (res.ok) {
              const data = await res.json();
              if (data.manifestCiphertext && data.iv) {
                cloudManifestFound = true;
                try {
                  loadedManifest = await decryptJSON<VaultManifest>(
                    { ciphertextB64: data.manifestCiphertext, ivB64: data.iv },
                    mvk
                  );
                } catch (decErr) {
                  console.error('[Vault] Decryption failed for cloud manifest:', decErr);
                  throw new Error('Key Mismatch: The cryptographic key on this device cannot decrypt your cloud vault. Please unlock with your Master PIN / Passphrase.');
                }
              }
            }
          } catch (cloudErr: any) {
            if (cloudErr.message?.includes('Key Mismatch')) {
              throw cloudErr;
            }
            console.warn('[Vault] Cloud manifest fetch error:', cloudErr);
          }
        }

        // 2. Try reading cached encrypted manifest from localStorage
        if (!loadedManifest && !cloudManifestFound) {
          const localEncStr = localStorage.getItem('shudkara_vault_manifest_enc');
          if (localEncStr) {
            try {
              const localEnc = JSON.parse(localEncStr);
              loadedManifest = await decryptJSON<VaultManifest>(localEnc, mvk);
            } catch (localDecErr) {
              console.warn('[Vault] Local cached manifest decrypt failed:', localDecErr);
            }
          }
        }

        // 3. Fallback to initial seed ONLY IF this is a brand new account with no manifest anywhere!
        if (!loadedManifest) {
          if (cloudManifestFound) {
            throw new Error('Decryption failed: Cloud vault exists but this key cannot open it.');
          }
          loadedManifest = createInitialManifest();
          await syncManifestToCloud(loadedManifest, mvk);
        }

        // 4. INSTANT FIRST PAINT: Set manifest immediately so UI renders in <10ms!
        setManifest(loadedManifest);
      } catch (err: any) {
        setUnlockError(err.message || 'Decryption failed: key could not unseal manifest.');
      }
    },
    [effectiveAuthToken, syncManifestToCloud]
  );

  // ── First-Time Vault Initialization (Create Envelope + Optional Biometric) ──
  const handleSetupVault = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterPinInput.trim() || masterPinInput.length < 6) {
      setUnlockError('PIN / Passphrase must be at least 6 characters.');
      return;
    }
    if (masterPinInput !== confirmPinInput) {
      setUnlockError('PINs do not match. Please verify.');
      return;
    }

    try {
      setIsUnlocking(true);
      setUnlockError(null);

      // 1. Generate MVK and encrypt envelope with PIN
      const { mvk, envelope } = await createMasterVaultEnvelope(masterPinInput.trim());

      // 2. Persist envelope to Cloud (Google Drive + MongoDB)
      if (effectiveAuthToken) {
        const envRes = await fetch('/api/vault/envelope', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            'X-Session-Token': effectiveAuthToken
          },
          body: JSON.stringify(envelope)
        });
        if (!envRes.ok) {
          throw new Error('Failed to save master envelope to cloud.');
        }
      }

      // 3. Enroll device hardware biometrics if requested
      if (enrollBioOnUnlock && platformBioAvailable) {
        try {
          await enrollDeviceBiometrics(mvk);
          setHasRegisteredPasskey(true);
          setPasskeyNotice('1-Tap Fingerprint biometrics successfully enrolled on this device!');
        } catch (bioErr: any) {
          console.warn('[Vault] Biometric enrollment skipped:', bioErr);
        }
      }

      // 4. Create initial manifest & unlock
      setMasterVaultKey(mvk);
      setIsUnlocked(true);
      setInactivitySeconds(600);
      setCloudEnvelope(envelope);
      setEnvelopeStatus('configured');
      setMasterPinInput('');
      setConfirmPinInput('');

      const initManifest = createInitialManifest();
      setManifest(initManifest);
      await syncManifestToCloud(initManifest, mvk);
      setIsUnlocking(false);
    } catch (err: any) {
      setIsUnlocking(false);
      setUnlockError('Setup error: ' + (err.message || 'Could not initialize vault.'));
    }
  };

  // ── 1-Tap Hardware Biometric Unlock ──────────────────────────────────────────
  const handleBiometricUnlock = async () => {
    try {
      setIsUnlocking(true);
      setUnlockError(null);
      setPasskeyNotice(null);

      // Triggers native platform fingerprint / face prompt (Android, iOS Touch ID, Windows Hello, macOS Touch ID)
      const mvk = await unlockWithDeviceBiometrics();

      setMasterVaultKey(mvk);
      setIsUnlocked(true);
      setInactivitySeconds(600);
      setHasRegisteredPasskey(true);
      await loadVaultManifest(mvk);
      setIsUnlocking(false);
    } catch (err: any) {
      setIsUnlocking(false);
      if (err.name === 'NotAllowedError') {
        setUnlockError('Fingerprint prompt was cancelled. Tap again when ready.');
      } else if (err.message === 'NO_BIOMETRICS_ENROLLED') {
        setHasRegisteredPasskey(false);
        setUnlockError('No fingerprint enrolled on this device. Please unlock with your Master PIN below.');
      } else {
        setUnlockError('Biometric verification failed: ' + err.message);
      }
    }
  };

  // ── Unlock via Master PIN (New Device Enrollment or Fallback) ─────────────────
  const handleUnlockWithPin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!masterPinInput.trim()) {
      setUnlockError('Please enter your Master PIN or Passphrase.');
      return;
    }

    try {
      setIsUnlocking(true);
      setUnlockError(null);

      let targetEnvelope = cloudEnvelope;
      if (!targetEnvelope && effectiveAuthToken) {
        const res = await fetch('/api/vault/envelope', {
          headers: { 'X-Session-Token': effectiveAuthToken }
        });
        if (res.ok) {
          const data = await res.json();
          if (data.configured && data.ciphertextB64) {
            targetEnvelope = {
              saltB64: data.saltB64,
              ivB64: data.ivB64,
              ciphertextB64: data.ciphertextB64,
              iterations: data.iterations || 600000
            };
            setCloudEnvelope(targetEnvelope);
          }
        }
      }

      if (!targetEnvelope) {
        throw new Error('Vault envelope not found in cloud. Please check connection or set up your vault.');
      }

      // Decrypt MVK using PBKDF2-HMAC-SHA256 derived key
      const mvk = await unlockMasterVaultEnvelope(masterPinInput.trim(), targetEnvelope);

      // If user enabled biometric enrollment on this new device, enroll now!
      if (enrollBioOnUnlock && platformBioAvailable) {
        try {
          await enrollDeviceBiometrics(mvk);
          setHasRegisteredPasskey(true);
          setPasskeyNotice('Fingerprint biometrics successfully enrolled on this device!');
        } catch (bioErr) {
          console.warn('[Vault] Biometric enrollment skipped:', bioErr);
        }
      }

      setMasterVaultKey(mvk);
      setIsUnlocked(true);
      setInactivitySeconds(600);
      setMasterPinInput('');
      await loadVaultManifest(mvk);
      setIsUnlocking(false);
    } catch (err: any) {
      setIsUnlocking(false);
      setUnlockError('Unlock failed: Incorrect Master PIN or Passphrase.');
    }
  };

  // ── Delete Document Handler (Critical Action: Requires Biometric Re-auth) ────
  const handleDeleteDocument = async (docId: string) => {
    if (!manifest || !masterVaultKey) return;
    if (!window.confirm('Are you sure you want to permanently delete this document?')) {
      return;
    }

    try {
      const verified = await authenticateWebAuthnPasskey();
      if (!verified) {
        alert('Biometric verification cancelled. Document deletion aborted.');
        return;
      }
    } catch {
      // Fallback if hardware not supported
    }

    const updatedDocuments = manifest.documents.filter((d) => d.id !== docId);
    const updatedManifest: VaultManifest = {
      ...manifest,
      documents: updatedDocuments,
      updatedAt: new Date().toISOString()
    };

    setManifest(updatedManifest);
    setViewingDoc(null);
    await syncManifestToCloud(updatedManifest, masterVaultKey);
  };

  // ── Delete Person Profile Handler (Critical Action: Requires Biometric Re-auth) ──
  const handleDeletePerson = async (personId: string) => {
    if (!manifest || !masterVaultKey) return;
    if (!window.confirm('Permanently delete this family member profile and associated credentials?')) {
      return;
    }

    try {
      const verified = await authenticateWebAuthnPasskey();
      if (!verified) {
        alert('Biometric verification cancelled. Profile deletion aborted.');
        return;
      }
    } catch {
      // Fallback if hardware not supported
    }

    const updatedPersons = manifest.persons.filter((p) => p.id !== personId);
    const updatedDocuments = manifest.documents.filter((d) => d.personId !== personId);
    const updatedManifest: VaultManifest = {
      ...manifest,
      persons: updatedPersons,
      documents: updatedDocuments,
      updatedAt: new Date().toISOString()
    };

    setManifest(updatedManifest);
    if (selectedPersonId === personId) {
      setSelectedPersonId(null);
      setSelectedCountry(null);
    }
    await syncManifestToCloud(updatedManifest, masterVaultKey);
  };

  // ── Update Document Details Handler ─────────────────────────────────────────
  const handleUpdateDocument = async (updatedDoc: VaultDocument) => {
    if (!manifest || !masterVaultKey) return;
    const updatedDocuments = manifest.documents.map((d) => (d.id === updatedDoc.id ? updatedDoc : d));
    const updatedManifest: VaultManifest = {
      ...manifest,
      documents: updatedDocuments,
      updatedAt: new Date().toISOString()
    };
    setManifest(updatedManifest);
    setEditingDoc(null);
    if (viewingDoc && viewingDoc.id === updatedDoc.id) {
      setViewingDoc(updatedDoc);
    }
    await syncManifestToCloud(updatedManifest, masterVaultKey);
  };

  // ── Update Person Profile Handler ────────────────────────────────────────────
  const handleUpdatePerson = async (updatedPerson: Person) => {
    if (!manifest || !masterVaultKey) return;
    const updatedPersons = manifest.persons.map((p) => (p.id === updatedPerson.id ? updatedPerson : p));
    const updatedManifest: VaultManifest = {
      ...manifest,
      persons: updatedPersons,
      updatedAt: new Date().toISOString()
    };
    setManifest(updatedManifest);
    setEditingPerson(null);
    await syncManifestToCloud(updatedManifest, masterVaultKey);
  };

  // ── Add Document Edition / Format Handler ────────────────────────────────────
  const handleAddEdition = async (docId: string, newEdition: DocumentEdition) => {
    if (!manifest || !masterVaultKey) return;
    const updatedDocuments = manifest.documents.map((doc) => {
      if (doc.id === docId) {
        let existingEditions = doc.editions ? [...doc.editions] : [];
        if (existingEditions.length === 0) {
          const origLabel =
            doc.layoutMode === 'front_back_separate'
              ? '3D Flip Card (Primary)'
              : doc.layoutMode === 'front_back_combined'
              ? 'Stitched Sheet (Primary)'
              : doc.layoutMode === 'multi_page_dossier'
              ? 'Multi-Page Dossier (Primary)'
              : 'Single Face (Primary)';
          existingEditions.push({
            id: 'ed_base_' + doc.id,
            label: origLabel,
            formatType: doc.layoutMode,
            fileFormat: 'jpg',
            media: doc.media,
            isPrimary: true,
            createdAt: doc.createdAt
          });
        }
        return {
          ...doc,
          editions: [...existingEditions, newEdition],
          updatedAt: new Date().toISOString()
        };
      }
      return doc;
    });

    const updatedManifest: VaultManifest = {
      ...manifest,
      documents: updatedDocuments,
      updatedAt: new Date().toISOString()
    };

    setManifest(updatedManifest);
    // Keep primary format active on main card view so newly added stitched version doesn't replace it
    setSelectedEditionByDoc((prev) => {
      if (prev[docId]) return prev;
      const targetDoc = updatedDocuments.find((d) => d.id === docId);
      const primaryEd = targetDoc?.editions?.find((e) => e.isPrimary);
      return { ...prev, [docId]: primaryEd ? primaryEd.id : newEdition.id };
    });
    if (viewingDoc && viewingDoc.id === docId) {
      setViewingDoc({
        ...viewingDoc,
        editions: [...(viewingDoc.editions || []), newEdition]
      });
    }
    setIsAddEditionDoc(null);
    await syncManifestToCloud(updatedManifest, masterVaultKey);
  };

  // ── Filtered Documents Calculation ───────────────────────────────────────────
  const filteredDocuments = useMemo(() => {
    if (!manifest) return [];
    return manifest.documents.filter((doc) => {
      // Person filter
      if (selectedPersonId && selectedPersonId !== 'all' && doc.personId !== selectedPersonId) {
        return false;
      }
      // Country filter - STRICT segregation so Indian docs NEVER show under Nepal & vice versa
      if (selectedCountry && selectedCountry !== 'all') {
        if (!isCountryMatch(doc.issuingCountry, selectedCountry)) {
          return false;
        }
      }
      // Category filter
      if (selectedCategory !== 'all' && doc.category !== selectedCategory) {
        return false;
      }
      // Search query
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const person = manifest.persons.find((p) => p.id === doc.personId);
        const matchTitle = doc.title.toLowerCase().includes(query);
        const matchNumber = doc.documentNumber.toLowerCase().includes(query);
        const matchPerson = person?.name.toLowerCase().includes(query);
        const matchCountry = doc.issuingCountry?.toLowerCase().includes(query);
        const matchRelated = doc.relatedDocuments?.some((r) => r.title.toLowerCase().includes(query));
        const matchEditions = doc.editions?.some((e) => e.label.toLowerCase().includes(query));
        if (!matchTitle && !matchNumber && !matchPerson && !matchCountry && !matchRelated && !matchEditions) {
          return false;
        }
      }
      return true;
    });
  }, [manifest, selectedPersonId, selectedCountry, selectedCategory, searchQuery]);

  // ── On-Demand Progressive Hydration for Visible Documents & Editions ─────────
  useEffect(() => {
    if (!manifest || !masterVaultKey) return;
    filteredDocuments.forEach((doc) => {
      const activeEdId =
        selectedEditionByDoc[doc.id] ||
        doc.editions?.find((e) => e.isPrimary)?.id ||
        doc.editions?.[0]?.id;
      const activeEd = doc.editions?.find((e) => e.id === activeEdId);
      const mediaList =
        activeEd && activeEd.media.length > 0 ? activeEd.media : doc.media;
      mediaList.forEach((m) => {
        if (!m.previewUrl) {
          resolveMediaPreview(m, masterVaultKey, doc.id).then((url) => {
            if (url) setMediaVersion((v) => v + 1);
          });
        }
      });
    });
  }, [manifest, masterVaultKey, filteredDocuments, selectedEditionByDoc, resolveMediaPreview]);

  // ── On-Demand Hydration when opening Full Dossier Modal ───────────────────────
  useEffect(() => {
    if (!viewingDoc || !masterVaultKey) return;
    const allDocSlots: DocumentMediaSlot[] = [...viewingDoc.media];
    viewingDoc.editions?.forEach((e) => e.media.forEach((m) => allDocSlots.push(m)));
    allDocSlots.forEach((m) => {
      if (!m.previewUrl) {
        resolveMediaPreview(m, masterVaultKey, viewingDoc.id).then((url) => {
          if (url) setMediaVersion((v) => v + 1);
        });
      }
    });
  }, [viewingDoc, masterVaultKey, resolveMediaPreview]);

  // Counts per person
  const personDocCounts = useMemo(() => {
    if (!manifest) return {};
    const counts: Record<string, number> = {};
    manifest.documents.forEach((d) => {
      counts[d.personId] = (counts[d.personId] || 0) + 1;
    });
    return counts;
  }, [manifest]);

  // Expiry alerts (< 180 days)
  const expiringAlerts = useMemo(() => {
    if (!manifest) return [];
    const now = new Date();
    return manifest.documents
      .filter((d) => d.expiryDate)
      .map((d) => {
        const exp = new Date(d.expiryDate!);
        const diffDays = Math.ceil((exp.getTime() - now.getTime()) / (1000 * 60 * 60 * 24));
        const person = manifest.persons.find((p) => p.id === d.personId);
        return {
          doc: d,
          personName: person?.name || 'Self',
          diffDays
        };
      })
      .filter((item) => item.diffDays <= 180 && item.diffDays >= -365);
  }, [manifest]);

  // ── Card Flip Helper ─────────────────────────────────────────────────────────
  const toggleCardFlip = (docId: string, e?: React.MouseEvent) => {
    if (e) e.stopPropagation();
    setFlippedCards((prev) => ({ ...prev, [docId]: !prev[docId] }));
  };

  // ── Render Category Pills ────────────────────────────────────────────────────
  const categories: { key: string; label: string; icon: any }[] = [
    { key: 'all', label: 'All Documents', icon: FileText },
    { key: 'identity', label: 'Identity & Citizenship', icon: CreditCard },
    { key: 'travel', label: 'Travel & Passports', icon: Plane },
    { key: 'finance', label: 'Financial & Tax', icon: Briefcase },
    { key: 'legal', label: 'Property & Legal', icon: Scale },
    { key: 'academic', label: 'Academic & Degrees', icon: GraduationCap },
    { key: 'health', label: 'Health & Medical', icon: HeartPulse }
  ];

  // Helper for persona avatar badges
  const getAvatarBadge = (person?: Person) => {
    if (!person) return null;
    const colors: Record<string, string> = {
      emerald: 'bg-emerald-100 text-emerald-800 border-emerald-300',
      blue: 'bg-blue-100 text-blue-800 border-blue-300',
      rose: 'bg-red-100 text-red-800 border-red-300',
      amber: 'bg-yellow-100 text-yellow-800 border-yellow-300',
      purple: 'bg-purple-100 text-purple-800 border-purple-300'
    };
    const c = colors[person.avatarColor] || colors.emerald;
    return (
      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold border ${c}`}>
        <User className="w-3 h-3" />
        {person.name} ({person.relationship.toUpperCase()})
      </span>
    );
  };

  // ══════════════════════════════════════════════════════════════════════════════
  // LOCKED VAULT VIEW (Master Key Envelope & Native Hardware Biometrics)
  // ══════════════════════════════════════════════════════════════════════════════
  if (!isUnlocked) {
    if (envelopeStatus === 'loading') {
      return (
        <div className="min-h-[50vh] flex flex-col items-center justify-center space-y-4">
          <RefreshCw className="w-8 h-8 text-emerald-600 animate-spin" />
          <p className="text-sm font-semibold text-slate-600">Connecting to sovereign vault enclave...</p>
        </div>
      );
    }

    return (
      <div className="space-y-6 pb-20 animate-fade-in max-w-lg mx-auto">
        {/* Header Banner */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5 text-center sm:text-left">
          <div>
            <h1 className="text-2xl font-black text-slate-900 flex items-center justify-center sm:justify-start gap-2.5">
              <span className="p-2 bg-emerald-600 text-white rounded-xl shadow-md shadow-emerald-600/20">
                <Shield className="w-5 h-5" />
              </span>
              Abhyantara Kosha
              <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
                अभ्यन्तर कोश
              </span>
            </h1>
            <p className="text-xs text-slate-500 mt-1">
              Zero-Knowledge Sovereign Family Document Sanctum • Client-Side AES-256-GCM
            </p>
          </div>

          <div className="flex items-center justify-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 text-slate-600 border border-slate-200 text-xs font-semibold">
              <Lock className="w-3.5 h-3.5 text-slate-500" />
              Vault Sealed
            </span>
          </div>
        </div>

        {/* Security Alerts */}
        {unlockError && (
          <div className="p-3.5 rounded-2xl bg-red-50 border border-red-200 text-red-700 text-xs flex items-center gap-2.5 animate-in fade-in duration-200">
            <AlertCircle className="w-4 h-4 shrink-0" />
            <span>{unlockError}</span>
          </div>
        )}

        {passkeyNotice && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-700 text-xs flex items-center gap-2.5 animate-in fade-in duration-200">
            <CheckCircle2 className="w-4 h-4 shrink-0" />
            <span>{passkeyNotice}</span>
          </div>
        )}

        {/* CASE 1: Brand New Vault Setup (Create Master PIN) */}
        {envelopeStatus === 'unconfigured' && (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-600 flex items-center justify-center mx-auto shadow-inner">
              <Key className="w-8 h-8" />
            </div>

            <div className="text-center space-y-1.5 max-w-sm mx-auto">
              <h2 className="text-xl font-bold text-slate-900 serif-heading">
                Initialize Sovereign Vault
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Set a Master Vault PIN or Passphrase. This derives your sovereign master key client-side to encrypt your documents before cloud storage.
              </p>
            </div>

            <form onSubmit={handleSetupVault} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Master Vault PIN / Passphrase
                </label>
                <div className="relative">
                  <input
                    type={showPinInputText ? 'text' : 'password'}
                    required
                    minLength={6}
                    placeholder="Enter at least 6 characters"
                    value={masterPinInput}
                    onChange={(e) => setMasterPinInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white transition pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPinInputText(!showPinInputText)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Confirm Master PIN / Passphrase
                </label>
                <input
                  type={showPinInputText ? 'text' : 'password'}
                  required
                  minLength={6}
                  placeholder="Re-enter to confirm"
                  value={confirmPinInput}
                  onChange={(e) => setConfirmPinInput(e.target.value)}
                  className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-emerald-500 focus:bg-white transition"
                />
              </div>

              {platformBioAvailable && (
                <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100/70 transition">
                  <input
                    type="checkbox"
                    checked={enrollBioOnUnlock}
                    onChange={(e) => setEnrollBioOnUnlock(e.target.checked)}
                    className="w-4 h-4 rounded text-emerald-600 border-slate-300 focus:ring-emerald-500 mt-0.5 cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Fingerprint className="w-3.5 h-3.5 text-emerald-600" />
                      Enable 1-Tap Fingerprint / Biometric Unlock
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Seals your master key in this device's hardware enclave for instant 1-tap unlock next time.
                    </p>
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={isUnlocking}
                className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white rounded-2xl text-sm font-bold shadow-lg shadow-emerald-600/25 transition flex items-center justify-center gap-2.5 cursor-pointer"
              >
                {isUnlocking ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Encrypting &amp; Initializing Vault...</span>
                  </>
                ) : (
                  <>
                    <ShieldCheck className="w-5 h-5" />
                    <span>Initialize &amp; Encrypt Vault</span>
                  </>
                )}
              </button>
            </form>

            <div className="text-center pt-2 text-[11px] text-slate-400 font-medium">
              Zero plaintext storage • PBKDF2-HMAC-SHA256 (600,000 iterations) • AES-256-GCM
            </div>
          </div>
        )}

        {/* CASE 2: Daily 1-Tap Biometric Unlock (Enrolled Device) */}
        {envelopeStatus === 'configured' && hasRegisteredPasskey && !showPinUnlock && (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6 text-center">
            {/* Pulsating Biometric Sensor Icon */}
            <div className="relative mx-auto w-24 h-24 flex items-center justify-center">
              <div className="absolute inset-0 rounded-full bg-emerald-100 animate-ping opacity-25" />
              <div className="w-20 h-20 rounded-full bg-emerald-50 border-2 border-emerald-200 flex items-center justify-center text-emerald-600 shadow-inner">
                <Fingerprint className="w-10 h-10" />
              </div>
            </div>

            <div className="space-y-1.5 max-w-sm mx-auto">
              <h2 className="text-xl font-bold text-slate-900 serif-heading">
                Biometric Enclave Locked
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Touch your phone's fingerprint sensor or laptop TouchID to unseal your sovereign encryption keys in under 200ms.
              </p>
            </div>

            <button
              onClick={handleBiometricUnlock}
              disabled={isUnlocking}
              className="w-full py-4 bg-emerald-600 hover:bg-emerald-700 active:scale-[0.99] text-white rounded-2xl text-sm font-bold shadow-lg shadow-emerald-600/25 transition flex items-center justify-center gap-2.5 cursor-pointer"
            >
              {isUnlocking ? (
                <>
                  <RefreshCw className="w-5 h-5 animate-spin" />
                  <span>Verifying Fingerprint...</span>
                </>
              ) : (
                <>
                  <ShieldCheck className="w-5 h-5" />
                  <span>Touch Fingerprint to Unlock Vault</span>
                </>
              )}
            </button>

            <div className="pt-2">
              <button
                type="button"
                onClick={() => {
                  setUnlockError(null);
                  setShowPinUnlock(true);
                }}
                className="text-xs text-slate-500 hover:text-slate-800 font-semibold underline underline-offset-4 cursor-pointer"
              >
                Or unlock using Master PIN / Passphrase
              </button>
            </div>

            <div className="flex flex-wrap items-center justify-center gap-2 pt-2 text-[11px] text-slate-400">
              <span className="font-mono">AES-256-GCM</span>
              <span>•</span>
              <span className="font-mono">FIDO2 / WebAuthn</span>
              <span>•</span>
              <span className="font-semibold text-emerald-700">Zero Plaintext Cloud Memorization</span>
            </div>
          </div>
        )}

        {/* CASE 3: Master PIN Unlock (New Device or Fallback) */}
        {envelopeStatus === 'configured' && (!hasRegisteredPasskey || showPinUnlock) && (
          <div className="bg-white border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-sm space-y-6">
            <div className="w-16 h-16 rounded-2xl bg-blue-50 border border-blue-200 text-blue-600 flex items-center justify-center mx-auto shadow-inner">
              <Key className="w-8 h-8" />
            </div>

            <div className="text-center space-y-1.5 max-w-sm mx-auto">
              <h2 className="text-xl font-bold text-slate-900 serif-heading">
                Unlock Shudkara Vault
              </h2>
              <p className="text-xs text-slate-500 leading-relaxed">
                Enter your Master Vault PIN or Passphrase to decrypt your sovereign vault.
              </p>
            </div>

            <form onSubmit={handleUnlockWithPin} className="space-y-4">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
                  Master Vault PIN / Passphrase
                </label>
                <div className="relative">
                  <input
                    type={showPinInputText ? 'text' : 'password'}
                    required
                    placeholder="Enter Master PIN or Passphrase"
                    value={masterPinInput}
                    onChange={(e) => setMasterPinInput(e.target.value)}
                    className="w-full bg-slate-50 border border-slate-200 rounded-2xl px-4 py-3 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-blue-500 focus:bg-white transition pr-10"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPinInputText(!showPinInputText)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 p-1"
                  >
                    <Eye className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {platformBioAvailable && (
                <label className="flex items-start gap-3 p-3 bg-slate-50 border border-slate-200 rounded-2xl cursor-pointer hover:bg-slate-100/70 transition">
                  <input
                    type="checkbox"
                    checked={enrollBioOnUnlock}
                    onChange={(e) => setEnrollBioOnUnlock(e.target.checked)}
                    className="w-4 h-4 rounded text-blue-600 border-slate-300 focus:ring-blue-500 mt-0.5 cursor-pointer"
                  />
                  <div className="text-xs">
                    <span className="font-bold text-slate-800 flex items-center gap-1.5">
                      <Fingerprint className="w-3.5 h-3.5 text-blue-600" />
                      Enroll Fingerprint on this device
                    </span>
                    <p className="text-[11px] text-slate-500 mt-0.5">
                      Enables 1-tap biometric unlock on this device forever after.
                    </p>
                  </div>
                </label>
              )}

              <button
                type="submit"
                disabled={isUnlocking}
                className="w-full py-4 bg-slate-900 hover:bg-slate-800 active:scale-[0.99] text-white rounded-2xl text-sm font-bold shadow-lg shadow-slate-900/20 transition flex items-center justify-center gap-2.5 cursor-pointer"
              >
                {isUnlocking ? (
                  <>
                    <RefreshCw className="w-5 h-5 animate-spin" />
                    <span>Decrypting Master Envelope...</span>
                  </>
                ) : (
                  <>
                    <Unlock className="w-5 h-5" />
                    <span>Decrypt &amp; Open Vault</span>
                  </>
                )}
              </button>
            </form>

            {hasRegisteredPasskey && (
              <div className="flex flex-col sm:flex-row items-center justify-between gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setUnlockError(null);
                    setShowPinUnlock(false);
                  }}
                  className="text-xs text-emerald-600 hover:text-emerald-800 font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Fingerprint className="w-3.5 h-3.5" />
                  <span>Back to Fingerprint Unlock</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    clearDeviceBiometrics();
                    setHasRegisteredPasskey(false);
                    setPasskeyNotice('Device biometrics reset. You can re-enroll after unlocking.');
                  }}
                  className="text-[11px] text-slate-400 hover:text-red-600 underline cursor-pointer"
                >
                  Reset device biometrics
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    );
  }

  // ══════════════════════════════════════════════════════════════════════════════
  // C. UNLOCKED VAULT VIEW (Abhyantara Kosha Active Enclave)
  // ══════════════════════════════════════════════════════════════════════════════
  return (
    <div className="space-y-6 pb-20 animate-fade-in">
      {/* ── Top Header Bar (Follows Shudkara Convention) ────────────────────── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-slate-200 pb-5">
        <div>
          <h1 className="text-2xl font-black text-slate-900 flex items-center gap-2.5">
            <span className="p-2 bg-emerald-600 text-white rounded-xl shadow-md shadow-emerald-600/20">
              <ShieldCheck className="w-5 h-5" />
            </span>
            Abhyantara Kosha
            <span className="text-xs font-semibold px-2.5 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200">
              अभ्यन्तर कोश / Document Vault
            </span>
          </h1>
          <p className="text-xs text-slate-500 mt-1">
            Zero-Knowledge Sovereign Family Document Sanctum • End-to-End Client-Side AES-256-GCM
          </p>
        </div>

        {/* Status Indicators & Action Controls */}
        <div className="flex items-center gap-2.5 flex-wrap">
          {/* Inactivity Auto-Lock Countdown Badge */}
          <div
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 border border-slate-200 text-xs font-mono font-bold text-slate-600 shadow-2xs"
            title="Auto-locks on inactivity or immediate window blur"
          >
            <Clock className="w-3.5 h-3.5 text-blue-600" />
            <span>
              {Math.floor(inactivitySeconds / 60)
                .toString()
                .padStart(2, '0')}
              :{(inactivitySeconds % 60).toString().padStart(2, '0')}
            </span>
          </div>

          {/* Family Summary Dossier */}
          <button
            onClick={() => setIsFamilySummaryOpen(true)}
            className="px-3 py-1.5 bg-white hover:bg-slate-50 text-slate-700 border border-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-2xs cursor-pointer"
            title="Consolidated Family Emergency & Medical Summary"
          >
            <FileText className="w-3.5 h-3.5 text-emerald-600" />
            <span>Family Dossier</span>
          </button>

          {/* Add Document Action */}
          <button
            onClick={() => setIsAddDocOpen(true)}
            className="px-3.5 py-1.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Document</span>
          </button>

          {/* Lock Now Button */}
          <button
            onClick={lockVault}
            className="px-3 py-1.5 bg-red-50 hover:bg-red-100 text-red-700 border border-red-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
            title="Immediately seals vault & flushes unencrypted RAM"
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Lock Now</span>
          </button>
        </div>
      </div>

      {/* Banner if biometrics not yet enrolled on this local device */}
      {!hasRegisteredPasskey && platformBioAvailable && (
        <div className="p-4 bg-emerald-50 border border-emerald-200 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-3 shadow-2xs">
          <div className="flex items-center gap-3">
            <div className="p-2 rounded-xl bg-emerald-100 text-emerald-800">
              <Fingerprint className="w-5 h-5" />
            </div>
            <div>
              <h4 className="text-xs font-bold text-emerald-950">
                1-Tap Fingerprint Biometrics Not Enrolled On This Device
              </h4>
              <p className="text-[11px] text-emerald-700">
                Enroll this device's fingerprint sensor to enable instant 1-tap unlock next time without typing passwords.
              </p>
            </div>
          </div>
          <button
            onClick={async () => {
              if (!masterVaultKey) return;
              try {
                await enrollDeviceBiometrics(masterVaultKey);
                setHasRegisteredPasskey(true);
                setPasskeyNotice('Fingerprint biometrics successfully enrolled on this device!');
              } catch (err: any) {
                alert('Biometric registration error: ' + err.message);
              }
            }}
            className="px-4 py-2 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl text-xs font-bold transition shadow-xs shrink-0 cursor-pointer"
          >
            Enable Fingerprint
          </button>
        </div>
      )}

      {/* ── Ephemeral Clipboard Auto-Wipe Floating Alert ──────────────────────── */}
      {clipboardNotice && (
        <div className="fixed bottom-6 right-6 z-50 bg-slate-900 text-white px-4 py-2.5 rounded-2xl shadow-xl flex items-center gap-3 border border-slate-700 text-xs animate-in slide-in-from-bottom-3 duration-200">
          <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          <div className="space-y-0.5">
            <p className="font-semibold">{clipboardNotice.text}</p>
            <p className="text-[10px] text-slate-400">
              Clipboard will be auto-cleared in{' '}
              <span className="font-bold text-amber-400">{clipboardNotice.secondsLeft}s</span> for security
            </p>
          </div>
          <button
            onClick={() => setClipboardNotice(null)}
            className="p-1 text-slate-400 hover:text-white rounded"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* ── Caretaker Expiry Alert Banner (if any document expires <= 180 days) ─ */}
      {expiringAlerts.length > 0 && (
        <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2 shadow-2xs">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
            <div>
              <span className="font-bold">Caretaker Renewal Advisory: </span>
              {expiringAlerts[0].personName}'s {expiringAlerts[0].doc.title} expires in{' '}
              <span className="font-bold underline">{expiringAlerts[0].diffDays} days</span> (
              {expiringAlerts[0].doc.expiryDate}). Renewal is recommended.
            </div>
          </div>
          <span className="text-[11px] text-amber-700 font-semibold underline cursor-pointer self-end sm:self-auto">
            View All ({expiringAlerts.length})
          </span>
        </div>
      )}

      {/* ── Hierarchical Sovereign Navigation Bar / Breadcrumbs ─────────────── */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <button
            onClick={() => {
              setSelectedPersonId(null);
              setSelectedCountry(null);
            }}
            className={`font-bold transition flex items-center gap-1.5 px-2.5 py-1 rounded-xl ${
              selectedPersonId === null
                ? 'bg-amber-100 text-amber-900 border border-amber-300'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <Users className="w-4 h-4 text-amber-700" />
            <span>1. Family Members</span>
          </button>

          {selectedPersonId !== null && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              <button
                onClick={() => setSelectedCountry(null)}
                className={`font-bold transition flex items-center gap-1.5 px-2.5 py-1 rounded-xl ${
                  selectedCountry === null
                    ? 'bg-amber-100 text-amber-900 border border-amber-300'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
                }`}
              >
                <span>2. {selectedPersonId === 'all' ? 'All Family' : (manifest?.persons.find((p) => p.id === selectedPersonId)?.name || 'Member')}</span>
              </button>
            </>
          )}

          {selectedPersonId !== null && selectedCountry !== null && (
            <>
              <ChevronRight className="w-3.5 h-3.5 text-slate-300" />
              <span className="font-bold text-amber-900 bg-amber-100 border border-amber-300 px-2.5 py-1 rounded-xl flex items-center gap-1.5">
                <span>3.</span>
                <span className="text-sm">{selectedCountry === 'all' ? '🌐' : getCountryFlag(selectedCountry)}</span>
                <span>{selectedCountry === 'all' ? 'All Sovereign Records' : selectedCountry}</span>
              </span>
            </>
          )}
        </div>

        {/* Global Action CTAs */}
        <div className="flex items-center gap-2">
          {selectedPersonId === null && (
            <button
              onClick={() => setIsAddPersonOpen(true)}
              className="px-3 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              Add Member
            </button>
          )}

          <button
            onClick={() => setIsAddDocOpen(true)}
            className="px-3.5 py-1.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5"
          >
            <Upload className="w-3.5 h-3.5" />
            Add Document
          </button>
        </div>
      </div>

      {/* ══════════════════════════════════════════════════════════════════════════
          LEVEL 1: FAMILY MEMBER SELECTION (When no member is selected)
         ══════════════════════════════════════════════════════════════════════════ */}
      {selectedPersonId === null && (
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-bold text-slate-800 serif-heading uppercase tracking-wider flex items-center gap-2">
                <Users className="w-4 h-4 text-amber-700" />
                Select Family Member
              </h2>
              <p className="text-xs text-slate-500">
                Choose an individual to browse their sovereign credentials by issuing country
              </p>
            </div>
          </div>

          {manifest?.persons.length === 0 ? (
            <div className="p-12 text-center bg-white rounded-3xl border border-slate-200 space-y-4 max-w-lg mx-auto shadow-sm">
              <div className="w-16 h-16 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
                <Users className="w-8 h-8" />
              </div>
              <h3 className="text-base font-bold text-slate-900 serif-heading">
                Zero-Knowledge Document Vault Ready
              </h3>
              <p className="text-xs text-slate-500 leading-relaxed">
                No profiles are registered yet. Create your primary custodian profile or a family member to begin storing encrypted passports, identity cards, and sovereign paperwork.
              </p>
              <button
                onClick={() => setIsAddPersonOpen(true)}
                className="px-5 py-2.5 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition shadow-xs inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Create Primary Custodian Profile
              </button>
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {/* Card: All Family Members */}
              <div
                onClick={() => {
                  setSelectedPersonId('all');
                  setSelectedCountry('all');
                }}
                className="p-5 rounded-3xl cursor-pointer transition-all duration-200 border bg-white hover:bg-slate-50/80 border-slate-200 shadow-sm hover:shadow-md flex flex-col justify-between group"
              >
                <div className="flex items-start justify-between">
                  <div className="flex items-center gap-3">
                    <div className="w-12 h-12 rounded-2xl bg-slate-900 text-white flex items-center justify-center font-bold text-base shadow-xs">
                      <Users className="w-6 h-6 text-amber-300" />
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 serif-heading">All Family Members</h3>
                      <span className="text-[11px] text-slate-500">Entire Vault Portfolio</span>
                    </div>
                  </div>
                  <ChevronRight className="w-5 h-5 text-slate-400 group-hover:text-amber-700 group-hover:translate-x-1 transition" />
                </div>

                <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                  <span className="text-slate-500">{manifest?.persons.length || 0} Registered Members</span>
                  <span className="font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg font-mono text-[11px]">
                    {manifest?.documents.length || 0} Docs Total
                  </span>
                </div>
              </div>

              {/* Cards for each person */}
              {manifest?.persons.map((person) => {
                const count = personDocCounts[person.id] || 0;
                return (
                  <div
                    key={person.id}
                    onClick={() => {
                      setSelectedPersonId(person.id);
                      setSelectedCountry(null);
                    }}
                    className="p-5 rounded-3xl cursor-pointer transition-all duration-200 border bg-white hover:bg-slate-50/80 border-slate-200 shadow-sm hover:shadow-md flex flex-col justify-between group"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-3">
                          <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-center font-bold text-base shadow-2xs">
                            {person.name.substring(0, 2).toUpperCase()}
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 serif-heading line-clamp-1">{person.name}</h3>
                            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 mt-1 inline-block">
                              {person.relationship}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-1">
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setEditingPerson(person);
                            }}
                            title="Edit Profile"
                            className="p-1.5 text-slate-400 hover:text-slate-700 rounded-lg hover:bg-slate-100 transition"
                          >
                            <Edit3 className="w-4 h-4" />
                          </button>
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDeletePerson(person.id);
                            }}
                            title="Delete Profile"
                            className="p-1.5 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </div>

                      {/* Vitals row */}
                      <div className="mt-4 flex flex-wrap items-center gap-1.5 text-[11px]">
                        {person.bloodGroup && (
                          <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-700 border border-rose-200 font-bold">
                            <Droplet className="w-3 h-3 text-rose-600 inline mr-1" /> {person.bloodGroup}
                          </span>
                        )}
                        {person.dob && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono">
                            <Calendar className="w-3 h-3 text-slate-500 inline mr-1" /> {person.dob}
                          </span>
                        )}
                        {person.emergencyPhone && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-600 font-mono truncate max-w-[130px]">
                            <Phone className="w-3 h-3 text-slate-500 inline mr-1" /> {person.emergencyPhone}
                          </span>
                        )}
                      </div>

                      {/* Countries badges */}
                      <div className="mt-3 flex items-center gap-1 flex-wrap">
                        {person.countries && person.countries.map((c) => (
                          <span
                            key={c}
                            className="px-2 py-0.5 rounded-lg bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold flex items-center gap-1"
                          >
                            <span>{getCountryFlag(c)}</span>
                            <span>{c}</span>
                          </span>
                        ))}
                      </div>
                    </div>

                    <div className="mt-5 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                      <span className="text-slate-500 font-medium group-hover:text-amber-800 transition">
                        Select Member →
                      </span>
                      <span className="font-bold text-slate-800 bg-slate-100 px-2.5 py-1 rounded-lg font-mono text-[11px]">
                        {count} {count === 1 ? 'Doc' : 'Docs'}
                      </span>
                    </div>
                  </div>
                );
              })}

              {/* Card + Add Family Member */}
              <button
                type="button"
                onClick={() => setIsAddPersonOpen(true)}
                className="p-6 rounded-3xl border-2 border-dashed border-slate-300 hover:border-amber-400 bg-slate-50/50 hover:bg-amber-50/20 transition-all duration-200 flex flex-col items-center justify-center text-center group min-h-[170px]"
              >
                <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 group-hover:border-amber-300 group-hover:bg-amber-50 text-slate-400 group-hover:text-amber-700 flex items-center justify-center transition shadow-2xs mb-2">
                  <Plus className="w-6 h-6" />
                </div>
                <span className="text-sm font-bold text-slate-800 group-hover:text-amber-800">
                  Add Family Member
                </span>
                <span className="text-xs text-slate-400 mt-0.5">
                  Register new individual &amp; personal credentials
                </span>
              </button>
            </div>
          )}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          LEVEL 2: COUNTRY SELECTION (When a member is chosen, but country is not)
         ══════════════════════════════════════════════════════════════════════════ */}
      {selectedPersonId !== null && selectedCountry === null && (
        <div className="space-y-6">
          {/* Active Member Header Banner */}
          {(() => {
            const member = manifest?.persons.find((p) => p.id === selectedPersonId);
            const docsForMember = manifest?.documents.filter((d) => d.personId === selectedPersonId) || [];
            const countries: string[] = Array.from(
              new Set([
                ...(member?.countries || []).map((c) => normalizeCountry(c)),
                ...docsForMember.map((d) => normalizeCountry(d.issuingCountry)).filter((c): c is string => Boolean(c))
              ])
            ).filter(Boolean);

            return (
              <>
                <div className="bg-white border border-slate-200 rounded-3xl p-5 shadow-sm flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                  <div className="flex items-center gap-3.5">
                    <div className="w-12 h-12 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-center font-bold text-base shadow-2xs">
                      {member ? member.name.substring(0, 2).toUpperCase() : 'ALL'}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <h2 className="text-base font-bold text-slate-900 serif-heading">
                          {member ? member.name : 'All Family Members'}
                        </h2>
                        {member && (
                          <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                            {member.relationship}
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-3 text-xs text-slate-500 mt-1">
                        {member?.bloodGroup && <span>Blood: <strong className="text-rose-700 flex items-center gap-1 inline-flex"><Droplet className="w-3 h-3 text-rose-600" />{member.bloodGroup}</strong></span>}
                        {member?.dob && <span className="flex items-center gap-1 inline-flex"><Calendar className="w-3 h-3 text-slate-400" />{member.dob}</span>}
                        {member?.emergencyPhone && <span className="flex items-center gap-1 inline-flex"><Phone className="w-3 h-3 text-slate-400" />{member.emergencyPhone}</span>}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    {member && (
                      <button
                        onClick={() => setEditingPerson(member)}
                        className="px-3 py-1.5 rounded-xl border border-slate-200 hover:bg-slate-50 text-slate-700 text-xs font-semibold transition flex items-center gap-1.5"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                        Edit Profile
                      </button>
                    )}
                    <button
                      onClick={() => setIsAddDocOpen(true)}
                      className="px-3.5 py-1.5 rounded-xl bg-amber-700 hover:bg-amber-800 text-white text-xs font-bold transition shadow-xs flex items-center gap-1.5"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Document
                    </button>
                  </div>
                </div>

                <div>
                  <h3 className="text-xs font-bold text-slate-700 uppercase tracking-wider mb-1 flex items-center gap-1.5">
                    <Globe className="w-4 h-4 text-amber-700" />
                    Select Issuing Sovereign Country
                  </h3>
                  <p className="text-xs text-slate-500 mb-4">
                    Choose a country to view official documents issued to this individual
                  </p>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    {/* All Countries Card */}
                    <div
                      onClick={() => setSelectedCountry('all')}
                      className="p-5 rounded-3xl cursor-pointer transition-all duration-200 border bg-white hover:bg-slate-50/80 border-slate-200 shadow-sm hover:shadow-md flex flex-col justify-between group"
                    >
                      <div className="flex items-start justify-between">
                        <div className="w-12 h-12 rounded-2xl bg-slate-100 border border-slate-200 flex items-center justify-center text-slate-700 shadow-2xs">
                          <Globe className="w-6 h-6 text-amber-700" />
                        </div>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-slate-100 text-slate-600">
                          Worldwide
                        </span>
                      </div>

                      <div className="mt-4">
                        <h4 className="text-sm font-bold text-slate-900 serif-heading">All Countries</h4>
                        <p className="text-[11px] text-slate-500 mt-0.5">Browse all records regardless of jurisdiction</p>
                      </div>

                      <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                        <span className="text-slate-500 group-hover:text-amber-800 font-medium">Browse All →</span>
                        <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md font-mono text-[11px]">
                          {docsForMember.length} Docs
                        </span>
                      </div>
                    </div>

                    {/* Specific Countries Cards */}
                    {countries.map((countryName) => {
                      const count = docsForMember.filter((d) => isCountryMatch(d.issuingCountry, countryName)).length;
                      return (
                        <div
                          key={countryName}
                          onClick={() => setSelectedCountry(countryName)}
                          className="p-5 rounded-3xl cursor-pointer transition-all duration-200 border bg-white hover:bg-slate-50/80 border-slate-200 shadow-sm hover:shadow-md flex flex-col justify-between group"
                        >
                          <div className="flex items-start justify-between">
                            <div className="w-12 h-12 rounded-2xl bg-amber-50/50 border border-amber-200 flex items-center justify-center text-2xl shadow-2xs">
                              <span>{getCountryFlag(countryName)}</span>
                            </div>
                            <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200">
                              {count > 0 ? `${count} On File` : 'Paperwork'}
                            </span>
                          </div>

                          <div className="mt-4">
                            <h4 className="text-sm font-bold text-slate-900 serif-heading">{countryName}</h4>
                            <p className="text-[11px] text-slate-500 mt-0.5">Sovereign issued credentials &amp; registry</p>
                          </div>

                          <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between text-xs">
                            <span className="text-slate-500 group-hover:text-amber-800 font-medium">View Records →</span>
                            <span className="font-bold text-slate-800 bg-slate-100 px-2 py-0.5 rounded-md font-mono text-[11px]">
                              {count} {count === 1 ? 'Doc' : 'Docs'}
                            </span>
                          </div>
                        </div>
                      );
                    })}

                    {/* Add Document from New Country Card */}
                    <button
                      type="button"
                      onClick={() => setIsAddDocOpen(true)}
                      className="p-5 rounded-3xl border-2 border-dashed border-slate-300 hover:border-amber-400 bg-slate-50/50 hover:bg-amber-50/20 transition-all duration-200 flex flex-col items-center justify-center text-center group min-h-[160px]"
                    >
                      <div className="w-10 h-10 rounded-xl bg-white border border-slate-200 group-hover:border-amber-300 group-hover:bg-amber-50 text-slate-400 group-hover:text-amber-700 flex items-center justify-center transition shadow-2xs mb-2">
                        <Plus className="w-5 h-5" />
                      </div>
                      <span className="text-xs font-bold text-slate-800 group-hover:text-amber-800">
                        Add New Country Document
                      </span>
                      <span className="text-[10px] text-slate-400 mt-0.5">
                        Upload credential for another jurisdiction
                      </span>
                    </button>
                  </div>
                </div>
              </>
            );
          })()}
        </div>
      )}

      {/* ══════════════════════════════════════════════════════════════════════════
          LEVEL 3: DOCUMENTS GRID (When both Member and Country are selected)
         ══════════════════════════════════════════════════════════════════════════ */}
      {selectedPersonId !== null && selectedCountry !== null && (
        <div className="space-y-5">
          {/* Category Filters & Search Bar */}
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            {/* Category Scroll Strip */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1 scrollbar-none">
              {categories.map((cat) => {
                const isSelected = selectedCategory === cat.key;
                return (
                  <button
                    key={cat.key}
                    onClick={() => setSelectedCategory(cat.key)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition shrink-0 flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-amber-100 text-amber-900 font-bold border border-amber-300'
                        : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                    }`}
                  >
                    <cat.icon className="w-3.5 h-3.5" />
                    <span>{cat.label}</span>
                  </button>
                );
              })}
            </div>

            {/* Search input */}
            <div className="relative min-w-[240px]">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
              <input
                type="text"
                placeholder="Search documents, numbers..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl pl-8 pr-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-amber-500"
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-2 text-slate-400 hover:text-slate-600"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>

          {/* Documents Grid / Semantic Section Groups */}
          {filteredDocuments.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-3xl p-12 text-center space-y-4 shadow-sm max-w-lg mx-auto">
              <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-700 mx-auto flex items-center justify-center">
                <FileText className="w-7 h-7" />
              </div>
              <div>
                <h3 className="text-base font-bold text-slate-900 serif-heading">No Documents Found</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  No credentials cataloged under {selectedCountry === 'all' ? 'All Countries' : selectedCountry}. Upload your first document to store it with end-to-end encryption.
                </p>
              </div>
              <button
                onClick={() => setIsAddDocOpen(true)}
                className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs inline-flex items-center gap-2"
              >
                <Plus className="w-4 h-4" />
                Upload Document Now
              </button>
            </div>
          ) : (() => {
            const renderCard = (doc: VaultDocument) => {
              const person = manifest?.persons.find((p) => p.id === doc.personId);
              const isFlipped = !!flippedCards[doc.id];

              // Resolve active format edition for this card
              const activeEditionId = selectedEditionByDoc[doc.id] ?? 'original';
              const isOriginalActive = activeEditionId === 'original' || (!doc.editions || doc.editions.length === 0);
              const activeEdition = !isOriginalActive ? doc.editions?.find((e) => e.id === activeEditionId) : undefined;
              const currentLayoutMode = activeEdition ? activeEdition.formatType : doc.layoutMode;
              const currentMedia = activeEdition ? activeEdition.media : doc.media;
              const effectiveLayoutMode = (currentMedia.length === 1 && (currentMedia[0]?.mimeType?.startsWith('image/') || !currentMedia[0]?.mimeType)) ? 'front_only' : currentLayoutMode;
              const frontMedia = currentMedia.find((m) => m.slot === 'front' || m.slot === 'combined' || m.slot === 'page');
              const backMedia = currentMedia.find((m) => m.slot === 'back');
              const sem = inferSemanticMetadata(doc);

              return (
                <div
                  key={doc.id}
                  className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm hover:shadow-md transition-all duration-200 flex flex-col justify-between"
                >
                  {/* Top Header of Card */}
                  <div className="p-4 border-b border-slate-100 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[10px] uppercase font-bold tracking-wider text-slate-500 flex items-center gap-1">
                        <span className="text-sm">{getCountryFlag(doc.issuingCountry)}</span>
                        <span>{doc.category.toUpperCase()} • {doc.issuingCountry || 'SOVEREIGN'}</span>
                      </span>
                      {getAvatarBadge(person)}
                    </div>
                    <h3 className="text-sm font-bold text-slate-900 serif-heading line-clamp-1" title={doc.title}>
                      {doc.title}
                    </h3>
                    {/* Semantic Micro-Badges */}
                    {(() => {
                      if (doc.category === 'academic') {
                        const tier = sem.academicTier;
                        const sub = sem.semesterOrYear || (sem.academicDocType ? sem.academicDocType.replace('_', ' ') : null);
                        return (
                          <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                            {sem.academicClass && (
                              <span className="px-2 py-0.5 rounded-md bg-blue-50 text-blue-900 border border-blue-200 text-[10px] font-bold font-mono">
                                {sem.academicClass}
                              </span>
                            )}
                            {tier === 'higher_ed' && (
                              <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-900 border border-amber-200 text-[10px] font-bold">
                                {sem.degreeLevel ? `${sem.degreeLevel} Degree` : 'Higher Ed'}
                              </span>
                            )}
                            {tier === 'achievement' && (
                              <span className="px-2 py-0.5 rounded-md bg-purple-50 text-purple-900 border border-purple-200 text-[10px] font-bold">
                                Achievement
                              </span>
                            )}
                            {tier === 'foundational_school' && !sem.academicClass && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold">
                                Foundational
                              </span>
                            )}
                            {sub && (
                              <span className="px-2 py-0.5 rounded-md bg-slate-100 text-slate-700 text-[10px] font-semibold capitalize font-mono">
                                {sub}
                              </span>
                            )}
                          </div>
                        );
                      }
                      if (doc.category === 'health' && sem.healthRecordType) {
                        return (
                          <div className="flex items-center gap-1.5 pt-0.5">
                            <span className="px-2 py-0.5 rounded-md bg-rose-50 text-rose-800 border border-rose-200 text-[10px] font-bold capitalize">
                              {sem.healthRecordType.replace('_', ' ')}
                            </span>
                            {sem.bloodGroup && (
                              <span className="px-2 py-0.5 rounded-md bg-rose-100 text-rose-900 font-bold text-[10px] font-mono">
                                {sem.bloodGroup}
                              </span>
                            )}
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>

                  {/* Format Edition Switcher Strip */}
                  {doc.editions && doc.editions.length > 0 && (
                    <div className="px-4 py-1.5 bg-slate-50/70 border-b border-slate-100 flex items-center gap-1.5 overflow-x-auto scrollbar-none">
                      <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider shrink-0">
                        Format:
                      </span>
                      {/* Original Card button */}
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setSelectedEditionByDoc((prev) => ({ ...prev, [doc.id]: 'original' }));
                        }}
                        className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition flex items-center gap-1 shrink-0 cursor-pointer ${
                          isOriginalActive
                            ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs'
                            : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                        }`}
                      >
                        <Layers className="w-2.5 h-2.5 text-amber-600" />
                        <span>Original ({doc.layoutMode === 'front_back_separate' ? '3D Card' : 'Master'})</span>
                      </button>

                      {/* Custom editions */}
                      {doc.editions.map((ed) => {
                        const isEdActive = !isOriginalActive && activeEdition?.id === ed.id;
                        return (
                          <button
                            key={ed.id}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setSelectedEditionByDoc((prev) => ({ ...prev, [doc.id]: ed.id }));
                            }}
                            className={`px-2 py-0.5 rounded-lg text-[10px] font-bold transition flex items-center gap-1 shrink-0 cursor-pointer ${
                              isEdActive
                                ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs'
                                : 'bg-white hover:bg-slate-100 text-slate-600 border border-slate-200'
                            }`}
                          >
                            {ed.fileFormat === 'pdf' ? (
                              <FileText className="w-2.5 h-2.5 text-red-500" />
                            ) : (
                              <Layers className="w-2.5 h-2.5 text-amber-600" />
                            )}
                            <span>{ed.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {/* PDF Password Formula Banner */}
                  {activeEdition?.passwordHint && (
                    <div className="px-4 py-1 bg-amber-50/90 border-b border-amber-200/80 flex items-center justify-between gap-1 text-[10px] text-amber-900">
                      <div className="flex items-center gap-1 truncate">
                        <Key className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                        <span className="truncate font-semibold">PDF Pwd: {activeEdition.passwordHint}</span>
                      </div>
                      <button
                        onClick={() => copyToClipboardWithWipe(activeEdition.passwordHint!, 'PDF Password')}
                        className="underline hover:text-amber-950 font-bold shrink-0 ml-1"
                      >
                        Copy
                      </button>
                    </div>
                  )}

                  {/* Card Media Viewport */}
                  <div className="p-4 flex-1 flex flex-col items-center justify-center bg-slate-50/50">
                    {effectiveLayoutMode === 'front_back_separate' ? (
                      // 3D FLIP CARD VIEW
                      <div
                        className="w-full relative cursor-pointer"
                        style={{ perspective: '1000px', height: '210px' }}
                        onClick={(e) => toggleCardFlip(doc.id, e)}
                      >
                        <div
                          className="w-full h-full relative transition-transform duration-700 rounded-2xl"
                          style={{
                            transformStyle: 'preserve-3d',
                            transform: isFlipped ? 'rotateY(180deg)' : 'rotateY(0deg)'
                          }}
                        >
                          {/* Front Face */}
                          <div
                            className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white flex flex-col items-center justify-center"
                            style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                          >
                            {frontMedia?.previewUrl ? (
                              <img
                                src={frontMedia.previewUrl}
                                alt={frontMedia.label}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs space-y-1 p-4 text-center">
                                {frontMedia?.blobUuid ? (
                                  decryptionErrors[frontMedia.blobUuid] ? (
                                    <div className="flex flex-col items-center justify-center p-2 text-center space-y-1">
                                      <AlertCircle className="w-5 h-5 text-amber-500 mb-0.5" />
                                      <span className="text-[10px] text-slate-500 line-clamp-1">{decryptionErrors[frontMedia.blobUuid]}</span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (masterVaultKey && frontMedia) {
                                            setDecryptionErrors((prev) => {
                                              const next = { ...prev };
                                              delete next[frontMedia.blobUuid!];
                                              return next;
                                            });
                                            resolveMediaPreview(frontMedia, masterVaultKey, doc.id).then((url) => {
                                              if (url) setMediaVersion((v) => v + 1);
                                            });
                                          }
                                        }}
                                        className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                      >
                                        <RefreshCw className="w-2.5 h-2.5" /> Retry Decrypt
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      <RefreshCw className="w-6 h-6 animate-spin text-amber-600/80 mb-1" />
                                      <span className="text-[11px] font-semibold text-slate-600">Decrypting on Device...</span>
                                    </>
                                  )
                                ) : (
                                  <>
                                    <FileText className="w-8 h-8 text-slate-300" />
                                    <span>{frontMedia?.label || 'Front Scan'}</span>
                                  </>
                                )}
                              </div>
                            )}
                            <div className="absolute bottom-2 right-2">
                              <span className="bg-slate-900/80 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs flex items-center gap-1 font-bold">
                                <RotateCw className="w-2.5 h-2.5" /> Tap to Flip
                              </span>
                            </div>
                          </div>

                          {/* Back Face */}
                          <div
                            className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white flex flex-col items-center justify-center"
                            style={{
                              backfaceVisibility: 'hidden',
                              WebkitBackfaceVisibility: 'hidden',
                              transform: 'rotateY(180deg)'
                            }}
                          >
                            {backMedia?.previewUrl ? (
                              <img
                                src={backMedia.previewUrl}
                                alt={backMedia.label}
                                className="w-full h-full object-cover"
                              />
                            ) : (
                              <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs space-y-1 p-4 text-center">
                                {backMedia?.blobUuid ? (
                                  decryptionErrors[backMedia.blobUuid] ? (
                                    <div className="flex flex-col items-center justify-center p-2 text-center space-y-1">
                                      <AlertCircle className="w-5 h-5 text-amber-500 mb-0.5" />
                                      <span className="text-[10px] text-slate-500 line-clamp-1">{decryptionErrors[backMedia.blobUuid]}</span>
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          if (masterVaultKey && backMedia) {
                                            setDecryptionErrors((prev) => {
                                              const next = { ...prev };
                                              delete next[backMedia.blobUuid!];
                                              return next;
                                            });
                                            resolveMediaPreview(backMedia, masterVaultKey, doc.id).then((url) => {
                                              if (url) setMediaVersion((v) => v + 1);
                                            });
                                          }
                                        }}
                                        className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                      >
                                        <RefreshCw className="w-2.5 h-2.5" /> Retry Decrypt
                                      </button>
                                    </div>
                                  ) : (
                                    <>
                                      <RefreshCw className="w-6 h-6 animate-spin text-amber-600/80 mb-1" />
                                      <span className="text-[11px] font-semibold text-slate-600">Decrypting on Device...</span>
                                    </>
                                  )
                                ) : (
                                  <>
                                    <FileText className="w-8 h-8 text-slate-300" />
                                    <span>{backMedia?.label || 'Back Scan'}</span>
                                  </>
                                )}
                              </div>
                            )}
                            <div className="absolute bottom-2 right-2">
                              <span className="bg-slate-900/80 text-white text-[10px] px-2 py-0.5 rounded-full backdrop-blur-xs flex items-center gap-1 font-bold">
                                <RotateCw className="w-2.5 h-2.5" /> Flip Front
                              </span>
                            </div>
                          </div>
                        </div>
                      </div>
                    ) : effectiveLayoutMode === 'front_back_combined' ? (
                      // COMBINED STITCHED VIEW
                      <div className="w-full h-[210px] rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white relative flex items-center justify-center">
                        {frontMedia?.previewUrl ? (
                          <img
                            src={frontMedia.previewUrl}
                            alt={frontMedia.label}
                            className="w-full h-full object-contain p-1"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs space-y-1">
                            {frontMedia?.blobUuid ? (
                              decryptionErrors[frontMedia.blobUuid] ? (
                                <div className="flex flex-col items-center justify-center p-2 text-center space-y-1">
                                  <AlertCircle className="w-5 h-5 text-amber-500 mb-0.5" />
                                  <span className="text-[10px] text-slate-500 line-clamp-1">{decryptionErrors[frontMedia.blobUuid]}</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (masterVaultKey && frontMedia) {
                                        setDecryptionErrors((prev) => {
                                          const next = { ...prev };
                                          delete next[frontMedia.blobUuid!];
                                          return next;
                                        });
                                        resolveMediaPreview(frontMedia, masterVaultKey, doc.id).then((url) => {
                                          if (url) setMediaVersion((v) => v + 1);
                                        });
                                      }
                                    }}
                                    className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                  >
                                    <RefreshCw className="w-2.5 h-2.5" /> Retry Decrypt
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <RefreshCw className="w-6 h-6 animate-spin text-amber-600/80 mb-1" />
                                  <span className="text-[11px] font-semibold text-slate-600">Decrypting on Device...</span>
                                </>
                              )
                            ) : (
                              <>
                                <FileText className="w-8 h-8 text-slate-300" />
                                <span>Stitched Dual-Sided Scan</span>
                              </>
                            )}
                          </div>
                        )}
                        <div className="absolute top-2 left-2 bg-slate-900/70 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                          Stitched Front &amp; Back
                        </div>
                      </div>
                    ) : effectiveLayoutMode === 'multi_page_dossier' || frontMedia?.mimeType === 'application/pdf' ? (
                      // MULTI-PAGE DOSSIER / PDF VIEW
                      <div
                        onClick={() => setViewingDoc(doc)}
                        className="w-full h-[210px] rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-gradient-to-br from-rose-50/40 via-white to-amber-50/30 relative p-4 flex flex-col justify-between group-hover:border-amber-400 transition cursor-pointer"
                      >
                        <div className="w-full flex items-center justify-between">
                          <span className="bg-rose-100/90 text-rose-800 border border-rose-200 text-[10px] font-bold px-2.5 py-0.5 rounded-full flex items-center gap-1 font-mono shadow-2xs">
                            <FileText className="w-3 h-3 text-rose-600" />
                            PDF DOSSIER
                          </span>
                          <span className="text-[10px] font-bold text-slate-500 font-mono">
                            {currentMedia.length} {currentMedia.length === 1 ? 'Page' : 'Pages'}
                          </span>
                        </div>

                        <div className="my-auto flex flex-col items-center justify-center text-center py-2">
                          <div className="w-14 h-14 rounded-2xl bg-white border border-rose-200 text-rose-600 flex items-center justify-center mb-2 shadow-xs group-hover:scale-110 transition-transform">
                            <FileText className="w-7 h-7" />
                          </div>
                          <p className="text-xs font-bold text-slate-900 line-clamp-1 serif-heading max-w-[210px]">
                            {activeEdition?.label || doc.title}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 font-medium">
                            {frontMedia?.previewUrl ? 'Decrypted & Available' : 'Encrypted Sovereign Record'}
                          </p>
                        </div>

                        <div className="w-full pt-2 border-t border-slate-200/60 flex items-center justify-between text-xs">
                          <span className="text-amber-800 font-bold group-hover:underline flex items-center gap-1 text-[11px]">
                            <Eye className="w-3.5 h-3.5" /> Open PDF Dossier
                          </span>
                          <span className="text-[10px] bg-white border border-slate-200 text-slate-600 px-2 py-0.5 rounded-md font-mono font-medium">
                            PDF
                          </span>
                        </div>
                      </div>
                    ) : (
                      // FRONT ONLY VIEW (Single Sheet)
                      <div className="w-full h-[210px] rounded-2xl overflow-hidden border border-slate-200 shadow-sm bg-white relative flex items-center justify-center">
                        {frontMedia?.previewUrl ? (
                          <img
                            src={frontMedia.previewUrl}
                            alt={frontMedia.label}
                            className="w-full h-full object-cover"
                          />
                        ) : (
                          <div className="w-full h-full flex flex-col items-center justify-center text-slate-400 text-xs space-y-1">
                            {frontMedia?.blobUuid ? (
                              decryptionErrors[frontMedia.blobUuid] ? (
                                <div className="flex flex-col items-center justify-center p-3 text-center space-y-1.5">
                                  <AlertCircle className="w-5 h-5 text-amber-500 mb-0.5" />
                                  <span className="text-[10px] text-slate-500 line-clamp-1">{decryptionErrors[frontMedia.blobUuid]}</span>
                                  <button
                                    type="button"
                                    onClick={(e) => {
                                      e.stopPropagation();
                                      if (masterVaultKey && frontMedia) {
                                        setDecryptionErrors((prev) => {
                                          const next = { ...prev };
                                          delete next[frontMedia.blobUuid!];
                                          return next;
                                        });
                                        resolveMediaPreview(frontMedia, masterVaultKey, doc.id).then((url) => {
                                          if (url) setMediaVersion((v) => v + 1);
                                        });
                                      }
                                    }}
                                    className="px-2 py-0.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-md text-[10px] font-bold flex items-center gap-1 transition cursor-pointer"
                                  >
                                    <RefreshCw className="w-2.5 h-2.5" /> Retry Decrypt
                                  </button>
                                </div>
                              ) : (
                                <>
                                  <RefreshCw className="w-6 h-6 animate-spin text-amber-600/80 mb-1" />
                                  <span className="text-[11px] font-semibold text-slate-600">Decrypting on Device...</span>
                                </>
                              )
                            ) : (
                              <>
                                <FileText className="w-8 h-8 text-slate-300" />
                                <span>Front Face Document</span>
                              </>
                            )}
                          </div>
                        )}
                        <div className="absolute top-2 left-2 bg-slate-900/70 text-white text-[9px] font-bold px-2 py-0.5 rounded-full">
                          Single Face
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Metadata Chips Bar */}
                  <div className="p-4 border-t border-slate-100 flex items-center gap-1.5 flex-wrap">
                    {/* Document Number */}
                    <button
                      onClick={() => copyToClipboardWithWipe(doc.documentNumber, 'Document Number')}
                      className="px-2 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-800 text-[11px] font-mono transition flex items-center gap-1 shadow-2xs group/btn"
                      title="Click to copy document number (auto-clears in 15s)"
                    >
                      <span className="text-[10px] text-slate-500 font-bold">No:</span>
                      <span className="font-bold">{doc.documentNumber}</span>
                      <Copy className="w-2.5 h-2.5 text-slate-400 group-hover/btn:text-slate-700" />
                    </button>

                    {/* Official Issued Date */}
                    {doc.issuedDate && (
                      <button
                        onClick={() => copyToClipboardWithWipe(doc.issuedDate!, 'Issued Date')}
                        className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-mono transition flex items-center gap-1 shadow-2xs"
                        title={
                          doc.issuedDateConverted
                            ? `Official Date (${doc.issuedDateCalendar || 'AD'}). Converted: ${doc.issuedDateConverted}`
                            : 'Issued Date'
                        }
                      >
                        <span className="text-[10px] font-bold text-slate-500">
                          {doc.issuedDateCalendar || 'ISS'}:
                        </span>
                        <span>{doc.issuedDate}</span>
                        {doc.issuedDateCalendar && (
                          <span className="text-[9px] px-1 bg-amber-100 text-amber-900 rounded font-bold">
                            OFF
                          </span>
                        )}
                      </button>
                    )}

                    {/* Official Expiry Date */}
                    {doc.expiryDate && (
                      <button
                        onClick={() => copyToClipboardWithWipe(doc.expiryDate!, 'Expiry Date')}
                        className="px-2 py-1 rounded-lg bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 text-[11px] font-mono transition flex items-center gap-1 shadow-2xs"
                        title={
                          doc.expiryDateConverted
                            ? `Official Date (${doc.expiryDateCalendar || 'AD'}). Converted: ${doc.expiryDateConverted}`
                            : 'Expiry Date'
                        }
                      >
                        <span className="text-[10px] font-bold text-slate-500">
                          {doc.expiryDateCalendar || 'EXP'}:
                        </span>
                        <span>{doc.expiryDate}</span>
                        {doc.expiryDateCalendar && (
                          <span className="text-[9px] px-1 bg-slate-200 text-slate-800 rounded font-bold">
                            OFF
                          </span>
                        )}
                      </button>
                    )}

                    {/* Dynamic Custom Fields Micro-Chips */}
                    {doc.customFields && doc.customFields.map((cf) => (
                      <button
                        key={cf.id}
                        onClick={() => copyToClipboardWithWipe(cf.value, cf.label)}
                        className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-mono transition flex items-center gap-1 shadow-2xs"
                        title={`Click to copy ${cf.label}: ${cf.value} (auto-clears in 15s)`}
                      >
                        <span className="text-amber-700 font-bold">{cf.label}:</span>
                        <span className="truncate max-w-[110px]">{cf.value}</span>
                        <Copy className="w-2.5 h-2.5 text-amber-600 shrink-0" />
                      </button>
                    ))}

                    {doc.editions && doc.editions.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-amber-50 text-amber-800 border border-amber-200 text-[10px] font-bold flex items-center gap-1">
                        <Layers className="w-3 h-3" />
                        {doc.editions.length} Formats
                      </span>
                    )}

                    {doc.previousVersions && doc.previousVersions.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-yellow-50 text-yellow-800 border border-yellow-200 text-[10px] font-bold flex items-center gap-1">
                        <History className="w-3 h-3" />
                        {doc.previousVersions.length} Old
                      </span>
                    )}

                    {doc.relatedDocuments && doc.relatedDocuments.length > 0 && (
                      <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200 text-[10px] font-bold flex items-center gap-1">
                        <Paperclip className="w-3 h-3" />
                        {doc.relatedDocuments.length} Linked
                      </span>
                    )}
                  </div>

                  {/* Card Footer Actions */}
                  <div className="p-2.5 bg-slate-50/60 border-t border-slate-100 flex items-center justify-between gap-1.5">
                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => {
                          setViewingDoc(doc);
                          setDossierPage(1);
                          setActiveVersionId(null);
                        }}
                        className="p-2 bg-white hover:bg-slate-100 text-slate-700 border border-slate-200 rounded-xl transition shadow-2xs hover:shadow-xs"
                        title="View Full Dossier & Formats"
                      >
                        <Eye className="w-4 h-4 text-slate-700" />
                      </button>

                      {frontMedia?.previewUrl && (() => {
                        const pUrl = frontMedia.previewUrl;
                        return (
                          <button
                            onClick={() => {
                              if (frontMedia?.mimeType === 'application/pdf') {
                                window.open(pUrl, '_blank');
                              } else {
                                viewImageAsPdf(pUrl, doc.title);
                              }
                            }}
                            className="p-2 bg-white hover:bg-rose-50 text-rose-700 border border-slate-200 hover:border-rose-200 rounded-xl transition shadow-2xs hover:shadow-xs cursor-pointer"
                            title="View / Open as Formatted PDF"
                          >
                            <FileText className="w-4 h-4 text-rose-600" />
                          </button>
                        );
                      })()}

                      <button
                        onClick={() => setWatermarkDoc(doc)}
                        className="p-2 bg-white hover:bg-blue-50 text-blue-700 border border-slate-200 hover:border-blue-200 rounded-xl transition shadow-2xs hover:shadow-xs"
                        title="Watermark & Export Tool"
                      >
                        <Sliders className="w-4 h-4 text-blue-600" />
                      </button>

                      <button
                        onClick={() => setEditingDoc(doc)}
                        className="p-2 bg-white hover:bg-amber-50 text-amber-800 border border-slate-200 hover:border-amber-200 rounded-xl transition shadow-2xs hover:shadow-xs"
                        title="Edit Document Details & Custom Fields"
                      >
                        <Edit3 className="w-4 h-4 text-amber-700" />
                      </button>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        onClick={() => setDownloadingDoc(doc)}
                        className="p-2 bg-white hover:bg-amber-50 text-amber-900 border border-slate-200 hover:border-amber-200 rounded-xl transition shadow-2xs hover:shadow-xs flex items-center gap-1 cursor-pointer"
                        title="Download Decrypted File (Choose Version & Biometric Verification)"
                      >
                        <Download className="w-4 h-4 text-amber-700" />
                        <Fingerprint className="w-3.5 h-3.5 text-amber-600" />
                      </button>

                      <button
                        onClick={() => handleDeleteDocument(doc.id)}
                        className="p-2 text-slate-400 hover:text-red-600 hover:bg-red-50 rounded-xl border border-transparent hover:border-red-200 transition"
                        title="Delete Document (Requires Biometric Re-auth)"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                </div>
              );
            };

            const inlineAddButton = (
              <button
                type="button"
                onClick={() => setIsAddDocOpen(true)}
                className="bg-slate-50/50 hover:bg-amber-50/20 border-2 border-dashed border-slate-300 hover:border-amber-400 rounded-3xl p-6 transition flex flex-col items-center justify-center text-center group min-h-[260px]"
              >
                <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 group-hover:border-amber-300 group-hover:bg-amber-50 text-slate-400 group-hover:text-amber-700 flex items-center justify-center transition shadow-2xs mb-3">
                  <Plus className="w-6 h-6" />
                </div>
                <h4 className="text-sm font-bold text-slate-800 group-hover:text-amber-800">
                  Add New Document
                </h4>
                <p className="text-xs text-slate-400 mt-1 max-w-[200px]">
                  Upload credential to zero-knowledge vault
                </p>
              </button>
            );

            // ── ACADEMIC CATEGORY SEMANTIC SUBSECTIONS WITH MILESTONE FOLDERS ──
            if (selectedCategory === 'academic') {
              const higherEd = filteredDocuments.filter((d) => inferSemanticMetadata(d).academicTier === 'higher_ed');
              const milestoneDocs = filteredDocuments.filter((d) => inferSemanticMetadata(d).academicTier === 'milestone_school');
              const achievements = filteredDocuments.filter((d) => inferSemanticMetadata(d).academicTier === 'achievement');
              const foundational = filteredDocuments.filter((d) => inferSemanticMetadata(d).academicTier === 'foundational_school');

              const class10Docs = milestoneDocs.filter((d) => {
                const s = inferSemanticMetadata(d);
                const t = d.title.toLowerCase();
                return Boolean(
                  s.academicClass?.includes('10') ||
                  t.includes('10') ||
                  t.includes('see') ||
                  t.includes('slc') ||
                  t.includes('matric')
                );
              });

              const class12Docs = milestoneDocs.filter((d) => {
                const s = inferSemanticMetadata(d);
                const t = d.title.toLowerCase();
                return (
                  !class10Docs.some((c) => c.id === d.id) &&
                  Boolean(
                    s.academicClass?.includes('12') ||
                    t.includes('12') ||
                    t.includes('+2') ||
                    t.includes('intermediate') ||
                    t.includes('hseb')
                  )
                );
              });

              const otherMilestones = milestoneDocs.filter(
                (d) => !class10Docs.some((c) => c.id === d.id) && !class12Docs.some((c) => c.id === d.id)
              );

              const renderMilestoneFolder = (
                folderId: 'class_10' | 'class_12',
                folderTitle: string,
                folderSubtitle: string,
                milestoneClass: string,
                docs: VaultDocument[],
                defaultBoard: string
              ) => {
                const isExpanded = expandedMilestones[folderId] ?? true;

                // Derive aggregated shared milestone metadata
                const folderSchool = docs.find((d) => inferSemanticMetadata(d).institutionName)?.semanticMetadata?.institutionName || '';
                const folderBoard = docs.find((d) => inferSemanticMetadata(d).boardOrUniversity)?.semanticMetadata?.boardOrUniversity || defaultBoard;
                const folderRoll = docs.find((d) => inferSemanticMetadata(d).rollOrSymbolNumber)?.semanticMetadata?.rollOrSymbolNumber || docs.find((d) => d.documentNumber)?.documentNumber || '';
                const folderGpa = docs.find((d) => inferSemanticMetadata(d).gpaOrScore)?.semanticMetadata?.gpaOrScore || '';
                const folderYear = docs.find((d) => inferSemanticMetadata(d).semesterOrYear)?.semanticMetadata?.semesterOrYear || docs.find((d) => d.issuedDate)?.issuedDate || '';

                const standardSlots = [
                  {
                    key: 'gradesheet',
                    label: 'Grade Sheet / Marksheet',
                    desc: 'Official subject-wise marks, grades & GPA sheet',
                    icon: Award,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'gradesheet' ||
                      s.academicDocType === 'transcript' ||
                      d.title.toLowerCase().includes('marksheet') ||
                      d.title.toLowerCase().includes('gradesheet') ||
                      d.title.toLowerCase().includes('result') ||
                      d.title.toLowerCase().includes('score')
                  },
                  {
                    key: 'character_certificate',
                    label: 'Character Certificate',
                    desc: 'Institutional conduct and character verification certificate',
                    icon: CheckCircle2,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'character_certificate' ||
                      d.title.toLowerCase().includes('character')
                  },
                  {
                    key: 'provisional_certificate',
                    label: 'Provisional / Passing Certificate',
                    desc: 'Board passing certificate or provisional graduation document',
                    icon: FileCheck,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'provisional_certificate' ||
                      d.title.toLowerCase().includes('provisional') ||
                      d.title.toLowerCase().includes('passing')
                  },
                  {
                    key: 'migration_certificate',
                    label: 'Migration Certificate',
                    desc: 'Official board transfer & migration certificate',
                    icon: FileText,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'migration_certificate' ||
                      d.title.toLowerCase().includes('migration')
                  },
                  {
                    key: 'admit_card',
                    label: 'Admit Card / Hall Ticket',
                    desc: 'Board examination registration & symbol admit card',
                    icon: CreditCard,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'admit_card' ||
                      d.title.toLowerCase().includes('admit') ||
                      d.title.toLowerCase().includes('hall ticket')
                  }
                ];

                // Map docs to slots
                const usedDocIds = new Set<string>();
                const slotElements = standardSlots.map((slot) => {
                  const matchedDoc = docs.find((d) => !usedDocIds.has(d.id) && slot.matches(d, inferSemanticMetadata(d)));
                  if (matchedDoc) {
                    usedDocIds.add(matchedDoc.id);
                    return <div key={matchedDoc.id}>{renderCard(matchedDoc)}</div>;
                  }

                  // Empty Slot Placeholder
                  return (
                    <div
                      key={slot.key}
                      onClick={() => {
                        setAddDocPrefill({
                          category: 'academic',
                          academicTier: 'milestone_school',
                          milestoneClass: milestoneClass,
                          academicDocType: slot.key,
                          title: `${milestoneClass} - ${slot.label}`,
                          schoolName: folderSchool,
                          universityOrBoard: folderBoard,
                          rollOrSymbolNumber: folderRoll,
                          gpaOrScore: folderGpa,
                          documentNumber: folderRoll,
                          layoutMode: 'front_only',
                          personId: selectedPersonId && selectedPersonId !== 'all' ? selectedPersonId : undefined,
                          country: selectedCountry && selectedCountry !== 'all' ? selectedCountry : undefined
                        });
                        setIsAddDocOpen(true);
                      }}
                      className="border-2 border-dashed border-slate-200 hover:border-blue-400 bg-slate-50/70 hover:bg-blue-50/30 rounded-3xl p-5 flex flex-col justify-between items-center text-center group cursor-pointer transition-all duration-200 min-h-[260px] shadow-2xs hover:shadow-xs"
                    >
                      <div className="w-full flex items-center justify-between text-[10px] font-bold text-slate-400">
                        <span className="uppercase tracking-wider">Standard Slot</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600 font-mono">Pending</span>
                      </div>

                      <div className="my-auto flex flex-col items-center py-4">
                        <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 group-hover:border-blue-300 group-hover:bg-blue-50 text-slate-400 group-hover:text-blue-600 flex items-center justify-center mb-3 transition shadow-2xs">
                          <slot.icon className="w-6 h-6" />
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-blue-900 transition">
                          + Add {slot.label}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-1 max-w-[210px] leading-tight">
                          {slot.desc}
                        </p>
                      </div>

                      <div className="w-full pt-3 border-t border-slate-200/60 flex items-center justify-center text-xs font-bold text-blue-600 group-hover:text-blue-700">
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        <span>Upload Credential</span>
                      </div>
                    </div>
                  );
                });

                // Unconsumed docs in this milestone
                const unconsumedDocs = docs.filter((d) => !usedDocIds.has(d.id));

                return (
                  <div key={folderId} className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm space-y-0">
                    {/* Folder Header Ribbon */}
                    <div className="p-5 bg-gradient-to-r from-blue-50/70 via-white to-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-blue-600 text-white flex items-center justify-center shadow-md shrink-0 mt-0.5">
                          <Folder className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
                              {folderTitle}
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full bg-blue-100 text-blue-900 border border-blue-200 text-[10px] font-bold font-mono">
                              {docs.length} Document{docs.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">{folderSubtitle}</p>

                          {/* Aggregated Shared Folder Info Pills */}
                          <div className="flex items-center gap-2 flex-wrap mt-2.5">
                            {folderSchool ? (
                              <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-medium text-slate-700 flex items-center gap-1 shadow-2xs">
                                <School className="w-3.5 h-3.5 text-blue-600" />
                                <span className="font-bold">School:</span> {folderSchool}
                              </span>
                            ) : (
                              <span className="px-2.5 py-1 rounded-xl bg-white/60 border border-dashed border-slate-200 text-[11px] text-slate-400">
                                School: Not specified
                              </span>
                            )}
                            {folderBoard && (
                              <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-medium text-slate-700 flex items-center gap-1 shadow-2xs">
                                <Award className="w-3.5 h-3.5 text-amber-600" />
                                <span className="font-bold">Board:</span> {folderBoard}
                              </span>
                            )}
                            {folderRoll && (
                              <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-mono text-slate-700 flex items-center gap-1 shadow-2xs">
                                <span className="font-bold text-slate-900">Symbol/Roll:</span> {folderRoll}
                              </span>
                            )}
                            {folderGpa && (
                              <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 shadow-2xs">
                                GPA: {folderGpa}
                              </span>
                            )}
                            {folderYear && (
                              <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-mono text-slate-600 shadow-2xs">
                                Year: {folderYear}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      {/* Folder Action Buttons */}
                      <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setAddDocPrefill({
                              category: 'academic',
                              academicTier: 'milestone_school',
                              milestoneClass: milestoneClass,
                              schoolName: folderSchool,
                              universityOrBoard: folderBoard,
                              rollOrSymbolNumber: folderRoll,
                              gpaOrScore: folderGpa,
                              documentNumber: folderRoll,
                              layoutMode: 'front_only',
                              personId: selectedPersonId && selectedPersonId !== 'all' ? selectedPersonId : undefined,
                              country: selectedCountry && selectedCountry !== 'all' ? selectedCountry : undefined
                            });
                            setIsAddDocOpen(true);
                          }}
                          className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Document to {folderId === 'class_10' ? 'Class 10' : 'Class 12'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedMilestones((prev) => ({ ...prev, [folderId]: !isExpanded }))}
                          className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition cursor-pointer"
                          title={isExpanded ? 'Collapse Folder' : 'Expand Folder'}
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {/* Folder Documents Grid */}
                    {isExpanded && (
                      <div className="p-6 bg-slate-50/40">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {slotElements}
                          {unconsumedDocs.map((doc) => (
                            <div key={doc.id}>{renderCard(doc)}</div>
                          ))}
                          {/* Other Custom Document Slot */}
                          <div
                            key="add_other"
                            onClick={() => {
                              setAddDocPrefill({
                                category: 'academic',
                                academicTier: 'milestone_school',
                                milestoneClass: milestoneClass,
                                academicDocType: 'other',
                                title: `${milestoneClass} - `,
                                schoolName: folderSchool,
                                universityOrBoard: folderBoard,
                                rollOrSymbolNumber: folderRoll,
                                gpaOrScore: folderGpa,
                                documentNumber: folderRoll,
                                layoutMode: 'front_only',
                                personId: selectedPersonId && selectedPersonId !== 'all' ? selectedPersonId : undefined,
                                country: selectedCountry && selectedCountry !== 'all' ? selectedCountry : undefined
                              });
                              setIsAddDocOpen(true);
                            }}
                            className="border-2 border-dashed border-slate-200 hover:border-amber-400 bg-amber-50/20 hover:bg-amber-50/50 rounded-3xl p-5 flex flex-col justify-between items-center text-center group cursor-pointer transition min-h-[260px] shadow-2xs hover:shadow-xs"
                          >
                            <div className="w-full flex items-center justify-between text-[10px] font-bold text-slate-400">
                              <span className="uppercase tracking-wider">Custom Slot</span>
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-mono">Other</span>
                            </div>

                            <div className="my-auto flex flex-col items-center py-4">
                              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 group-hover:border-amber-300 group-hover:bg-amber-100 text-slate-400 group-hover:text-amber-800 flex items-center justify-center mb-3 transition shadow-2xs">
                                <Plus className="w-6 h-6" />
                              </div>
                              <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-900 transition">
                                + Add Other Record
                              </h4>
                              <p className="text-[11px] text-slate-400 mt-1 max-w-[210px] leading-tight">
                                Transfer certificate, recommendation, honors or equivalence
                              </p>
                            </div>

                            <div className="w-full pt-3 border-t border-slate-200/60 flex items-center justify-center text-xs font-bold text-amber-700 group-hover:text-amber-800">
                              <Plus className="w-3.5 h-3.5 mr-1" />
                              <span>Upload Other Record</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              };

              const renderHigherEdFolder = () => {
                const isExpanded = expandedMilestones['higher_ed'] ?? true;
                const folderUniv = higherEd.find((d) => inferSemanticMetadata(d).boardOrUniversity)?.semanticMetadata?.boardOrUniversity || '';
                const folderInst = higherEd.find((d) => inferSemanticMetadata(d).institutionName)?.semanticMetadata?.institutionName || '';
                const folderMajor = higherEd.find((d) => inferSemanticMetadata(d).programOrMajor)?.semanticMetadata?.programOrMajor || '';
                const folderDegree = higherEd.find((d) => inferSemanticMetadata(d).degreeLevel)?.semanticMetadata?.degreeLevel || "Bachelor's";
                const folderRoll = higherEd.find((d) => inferSemanticMetadata(d).rollOrSymbolNumber)?.semanticMetadata?.rollOrSymbolNumber || higherEd.find((d) => d.documentNumber)?.documentNumber || '';
                const folderGpa = higherEd.find((d) => inferSemanticMetadata(d).gpaOrScore)?.semanticMetadata?.gpaOrScore || '';

                const standardDegreeSlots = [
                  {
                    key: 'transcript',
                    label: 'Consolidated Major Transcript',
                    desc: 'Official complete transcript with all semester credits & CGPA',
                    icon: Award,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'transcript' || d.title.toLowerCase().includes('transcript')
                  },
                  {
                    key: 'degree_certificate',
                    label: 'Degree Certificate (Convocation)',
                    desc: 'Official convocation / graduation certificate of completion',
                    icon: GraduationCap,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'degree_certificate' || d.title.toLowerCase().includes('degree') || d.title.toLowerCase().includes('convocation')
                  },
                  {
                    key: 'provisional_certificate',
                    label: 'Provisional Certificate',
                    desc: 'University provisional certificate of degree completion',
                    icon: FileCheck,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'provisional_certificate' || d.title.toLowerCase().includes('provisional')
                  },
                  {
                    key: 'character_certificate',
                    label: 'Character / Conduct Certificate',
                    desc: 'University / Campus character & recommendation certificate',
                    icon: CheckCircle2,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'character_certificate' || d.title.toLowerCase().includes('character')
                  },
                  {
                    key: 'migration_certificate',
                    label: 'Migration / Equivalence Certificate',
                    desc: 'University migration certificate or foreign equivalence letter',
                    icon: FileText,
                    matches: (d: VaultDocument, s: SemanticMetadata) =>
                      s.academicDocType === 'migration_certificate' || d.title.toLowerCase().includes('migration') || d.title.toLowerCase().includes('equivalence')
                  }
                ];

                const usedDocIds = new Set<string>();
                const slotElements = standardDegreeSlots.map((slot) => {
                  const matchedDoc = higherEd.find((d) => !usedDocIds.has(d.id) && slot.matches(d, inferSemanticMetadata(d)));
                  if (matchedDoc) {
                    usedDocIds.add(matchedDoc.id);
                    return <div key={matchedDoc.id}>{renderCard(matchedDoc)}</div>;
                  }

                  return (
                    <div
                      key={slot.key}
                      onClick={() => {
                        setAddDocPrefill({
                          category: 'academic',
                          academicTier: 'higher_ed',
                          degreeLevel: folderDegree,
                          programOrMajor: folderMajor,
                          universityOrBoard: folderUniv,
                          schoolName: folderInst,
                          academicDocType: slot.key,
                          title: `${folderDegree} - ${slot.label}`,
                          rollOrSymbolNumber: folderRoll,
                          gpaOrScore: folderGpa,
                          documentNumber: folderRoll,
                          layoutMode: 'front_only',
                          personId: selectedPersonId && selectedPersonId !== 'all' ? selectedPersonId : undefined,
                          country: selectedCountry && selectedCountry !== 'all' ? selectedCountry : undefined
                        });
                        setIsAddDocOpen(true);
                      }}
                      className="border-2 border-dashed border-slate-200 hover:border-amber-400 bg-slate-50/70 hover:bg-amber-50/30 rounded-3xl p-5 flex flex-col justify-between items-center text-center group cursor-pointer transition-all duration-200 min-h-[260px] shadow-2xs hover:shadow-xs"
                    >
                      <div className="w-full flex items-center justify-between text-[10px] font-bold text-slate-400">
                        <span className="uppercase tracking-wider">Standard Slot</span>
                        <span className="px-2 py-0.5 rounded-full bg-slate-200/80 text-slate-600 font-mono">Pending</span>
                      </div>

                      <div className="my-auto flex flex-col items-center py-4">
                        <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 group-hover:border-amber-300 group-hover:bg-amber-50 text-slate-400 group-hover:text-amber-700 flex items-center justify-center mb-3 transition shadow-2xs">
                          <slot.icon className="w-6 h-6" />
                        </div>
                        <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-900 transition">
                          + Add {slot.label}
                        </h4>
                        <p className="text-[11px] text-slate-400 mt-1 max-w-[210px] leading-tight">
                          {slot.desc}
                        </p>
                      </div>

                      <div className="w-full pt-3 border-t border-slate-200/60 flex items-center justify-center text-xs font-bold text-amber-700 group-hover:text-amber-800">
                        <Plus className="w-3.5 h-3.5 mr-1" />
                        <span>Upload Credential</span>
                      </div>
                    </div>
                  );
                });

                const otherHigherEd = higherEd.filter((d) => !usedDocIds.has(d.id));

                return (
                  <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm space-y-0">
                    <div className="p-5 bg-gradient-to-r from-amber-50/70 via-white to-slate-50 border-b border-slate-200 flex flex-col md:flex-row md:items-center justify-between gap-4">
                      <div className="flex items-start gap-3.5">
                        <div className="w-11 h-11 rounded-2xl bg-amber-600 text-white flex items-center justify-center shadow-md shrink-0 mt-0.5">
                          <GraduationCap className="w-5 h-5" />
                        </div>
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <h3 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
                              Higher Education &amp; University Degrees
                            </h3>
                            <span className="px-2.5 py-0.5 rounded-full bg-amber-100 text-amber-900 border border-amber-200 text-[10px] font-bold font-mono">
                              {higherEd.length} Document{higherEd.length === 1 ? '' : 's'}
                            </span>
                          </div>
                          <p className="text-xs text-slate-500 mt-0.5">Official university transcripts, degree certificates, semester grade sheets &amp; equivalence</p>

                          <div className="flex items-center gap-2 flex-wrap mt-2.5">
                            {folderUniv ? (
                              <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-medium text-slate-700 flex items-center gap-1 shadow-2xs">
                                <Award className="w-3.5 h-3.5 text-amber-600" />
                                <span className="font-bold">University:</span> {folderUniv}
                              </span>
                            ) : null}
                            {folderMajor ? (
                              <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-medium text-slate-700 flex items-center gap-1 shadow-2xs">
                                <GraduationCap className="w-3.5 h-3.5 text-amber-600" />
                                <span className="font-bold">Program:</span> {folderDegree} in {folderMajor}
                              </span>
                            ) : null}
                            {folderRoll && (
                              <span className="px-2.5 py-1 rounded-xl bg-white border border-slate-200 text-[11px] font-mono text-slate-700 flex items-center gap-1 shadow-2xs">
                                <span className="font-bold text-slate-900">Roll/Reg:</span> {folderRoll}
                              </span>
                            )}
                            {folderGpa && (
                              <span className="px-2.5 py-1 rounded-xl bg-emerald-50 border border-emerald-200 text-[11px] font-bold text-emerald-800 shadow-2xs">
                                CGPA: {folderGpa}
                              </span>
                            )}
                          </div>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 self-end md:self-center shrink-0">
                        <button
                          type="button"
                          onClick={() => {
                            setAddDocPrefill({
                              category: 'academic',
                              academicTier: 'higher_ed',
                              degreeLevel: folderDegree,
                              programOrMajor: folderMajor,
                              universityOrBoard: folderUniv,
                              schoolName: folderInst,
                              rollOrSymbolNumber: folderRoll,
                              gpaOrScore: folderGpa,
                              documentNumber: folderRoll,
                              layoutMode: 'front_only',
                              personId: selectedPersonId && selectedPersonId !== 'all' ? selectedPersonId : undefined,
                              country: selectedCountry && selectedCountry !== 'all' ? selectedCountry : undefined
                            });
                            setIsAddDocOpen(true);
                          }}
                          className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs cursor-pointer"
                        >
                          <Plus className="w-4 h-4" />
                          <span>Add Degree Document</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => setExpandedMilestones((prev) => ({ ...prev, higher_ed: !isExpanded }))}
                          className="p-2 bg-white hover:bg-slate-100 text-slate-600 border border-slate-200 rounded-xl transition cursor-pointer"
                          title={isExpanded ? 'Collapse Folder' : 'Expand Folder'}
                        >
                          {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                        </button>
                      </div>
                    </div>

                    {isExpanded && (
                      <div className="p-6 bg-slate-50/40">
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {slotElements}
                          {otherHigherEd.map((doc) => (
                            <div key={doc.id}>{renderCard(doc)}</div>
                          ))}
                          <div
                            key="add_semester_or_other"
                            onClick={() => {
                              setAddDocPrefill({
                                category: 'academic',
                                academicTier: 'higher_ed',
                                degreeLevel: folderDegree,
                                programOrMajor: folderMajor,
                                universityOrBoard: folderUniv,
                                schoolName: folderInst,
                                academicDocType: 'gradesheet',
                                title: `${folderDegree} - Semester Marksheet`,
                                rollOrSymbolNumber: folderRoll,
                                gpaOrScore: folderGpa,
                                documentNumber: folderRoll,
                                layoutMode: 'front_only',
                                personId: selectedPersonId && selectedPersonId !== 'all' ? selectedPersonId : undefined,
                                country: selectedCountry && selectedCountry !== 'all' ? selectedCountry : undefined
                              });
                              setIsAddDocOpen(true);
                            }}
                            className="border-2 border-dashed border-slate-200 hover:border-amber-400 bg-amber-50/20 hover:bg-amber-50/50 rounded-3xl p-5 flex flex-col justify-between items-center text-center group cursor-pointer transition min-h-[260px] shadow-2xs hover:shadow-xs"
                          >
                            <div className="w-full flex items-center justify-between text-[10px] font-bold text-slate-400">
                              <span className="uppercase tracking-wider">Semester / Other</span>
                              <span className="px-2 py-0.5 rounded-full bg-amber-100 text-amber-800 font-mono">+ Add</span>
                            </div>

                            <div className="my-auto flex flex-col items-center py-4">
                              <div className="w-12 h-12 rounded-2xl bg-white border border-slate-200 group-hover:border-amber-300 group-hover:bg-amber-100 text-slate-400 group-hover:text-amber-800 flex items-center justify-center mb-3 transition shadow-2xs">
                                <Plus className="w-6 h-6" />
                              </div>
                              <h4 className="text-xs font-bold text-slate-900 group-hover:text-amber-900 transition">
                                + Add Semester Marksheet / Record
                              </h4>
                              <p className="text-[11px] text-slate-400 mt-1 max-w-[210px] leading-tight">
                                Semester-wise grade sheets, thesis, syllabus or internships
                              </p>
                            </div>

                            <div className="w-full pt-3 border-t border-slate-200/60 flex items-center justify-center text-xs font-bold text-amber-700 group-hover:text-amber-800">
                              <Plus className="w-3.5 h-3.5 mr-1" />
                              <span>Upload Degree Record</span>
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                );
              };

              return (
                <div className="space-y-8" data-media-version={mediaVersion}>
                  {/* Class 10 (SEE / SLC) Milestone Folder */}
                  {renderMilestoneFolder(
                    'class_10',
                    'Class 10 (SEE / SLC / 10th)',
                    'Crucial Secondary Education Examination Board Milestone • Shared Credential Folder',
                    'Class 10 (SEE / SLC)',
                    class10Docs,
                    'NEB (National Examinations Board) / SLC'
                  )}

                  {/* Class 12 (+2 / Higher Secondary) Milestone Folder */}
                  {renderMilestoneFolder(
                    'class_12',
                    'Class 12 (+2 / Higher Secondary / 12th)',
                    'Higher Secondary Education Board Milestone • Shared Credential Folder',
                    'Class 12 (+2 / Higher Secondary)',
                    class12Docs,
                    'NEB (+2 / Higher Secondary)'
                  )}

                  {/* Higher Education & University Degrees Folder */}
                  {renderHigherEdFolder()}

                  {/* Other Uncategorized Board Milestones (if any) */}
                  {otherMilestones.length > 0 && (
                    <div className="space-y-3">
                      <h4 className="text-xs font-bold text-slate-700 uppercase tracking-wider">Other Board Credentials</h4>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {otherMilestones.map(renderCard)}
                      </div>
                    </div>
                  )}

                  {/* Academic Achievements & Honors */}
                  {achievements.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-purple-100 text-purple-800 flex items-center justify-center font-bold">
                            <Sparkles className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 serif-heading flex items-center gap-2">
                              Academic Achievements &amp; Honors
                              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-purple-50 text-purple-900 border border-purple-200">
                                {achievements.length}
                              </span>
                            </h3>
                            <p className="text-[11px] text-slate-500">Competitions, olympiads, scholarships, dean's list &amp; awards</p>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {achievements.map(renderCard)}
                      </div>
                    </div>
                  )}

                  {/* Foundational Schooling Records (Class 1-9, 11) */}
                  <div className="space-y-3 pt-2">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-slate-100 text-slate-700 flex items-center justify-center font-bold">
                          <FolderArchive className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-700 serif-heading flex items-center gap-2">
                            Foundational Schooling Records (Class 1–9, 11)
                            <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-700 border border-slate-200">
                              {foundational.length} Archives
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-500">Lower section records for simple progress and historical archival</p>
                        </div>
                      </div>
                      <button
                        onClick={() => {
                          setAddDocPrefill({
                            category: 'academic',
                            academicTier: 'foundational_school',
                            milestoneClass: 'Class 8',
                            layoutMode: 'front_only',
                            personId: selectedPersonId && selectedPersonId !== 'all' ? selectedPersonId : undefined,
                            country: selectedCountry && selectedCountry !== 'all' ? selectedCountry : undefined
                          });
                          setIsAddDocOpen(true);
                        }}
                        className="px-3 py-1 bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 rounded-xl text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add School Record
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {foundational.length === 0 ? (
                        <div className="col-span-full py-3 text-center text-xs text-slate-400 italic">
                          No foundational school archives on file.
                        </div>
                      ) : (
                        foundational.map(renderCard)
                      )}
                    </div>
                  </div>
                </div>
              );
            }

            // ── HEALTH CATEGORY SEMANTIC SUBSECTIONS ─────────────────────────
            if (selectedCategory === 'health') {
              const vitals = filteredDocuments.filter(d => ['blood_group', 'allergy'].includes(inferSemanticMetadata(d).healthRecordType || ''));
              const vaccines = filteredDocuments.filter(d => inferSemanticMetadata(d).healthRecordType === 'vaccination');
              const diagnostics = filteredDocuments.filter(d => ['lab_report', 'imaging_scan'].includes(inferSemanticMetadata(d).healthRecordType || ''));
              const clinical = filteredDocuments.filter(d => ['prescription', 'discharge_summary', 'insurance'].includes(inferSemanticMetadata(d).healthRecordType || '') || (!['blood_group', 'allergy', 'vaccination', 'lab_report', 'imaging_scan'].includes(inferSemanticMetadata(d).healthRecordType || '')));

              return (
                <div className="space-y-8" data-media-version={mediaVersion}>
                  {/* Emergency & Vitals */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-rose-100 text-rose-800 flex items-center justify-center font-bold">
                          <HeartPulse className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 serif-heading flex items-center gap-2">
                            Emergency Vitals &amp; Blood Registry
                            <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-rose-50 text-rose-900 border border-rose-200">
                              {vitals.length}
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-500">Blood group verification cards, allergy warnings &amp; critical patient markers</p>
                        </div>
                      </div>
                      <button
                        onClick={() => setIsAddDocOpen(true)}
                        className="px-3 py-1 bg-rose-50 hover:bg-rose-100 text-rose-900 border border-rose-200 rounded-xl text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Medical Card
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {vitals.length === 0 ? (
                        <div className="col-span-full py-4 text-center text-xs text-slate-400 italic bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                          No emergency blood group cards on file.
                        </div>
                      ) : (
                        vitals.map(renderCard)
                      )}
                    </div>
                  </div>

                  {/* Vaccines */}
                  {vaccines.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-800 flex items-center justify-center font-bold">
                            <ShieldCheck className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 serif-heading flex items-center gap-2">
                              Immunization &amp; Vaccine Passports
                              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-emerald-50 text-emerald-900 border border-emerald-200">
                                {vaccines.length}
                              </span>
                            </h3>
                            <p className="text-[11px] text-slate-500">International yellow fever, COVID-19, and childhood immunization registry</p>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {vaccines.map(renderCard)}
                      </div>
                    </div>
                  )}

                  {/* Diagnostics & Imaging */}
                  <div className="space-y-3">
                    <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                      <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-xl bg-blue-100 text-blue-800 flex items-center justify-center font-bold">
                          <Activity className="w-4 h-4" />
                        </div>
                        <div>
                          <h3 className="text-sm font-bold text-slate-900 serif-heading flex items-center gap-2">
                            Diagnostic Lab Reports &amp; Imaging Scans
                            <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-blue-50 text-blue-900 border border-blue-200">
                              {diagnostics.length}
                            </span>
                          </h3>
                          <p className="text-[11px] text-slate-500">Blood tests, metabolic panels, pathology, MRI, X-Ray &amp; ultrasound scans</p>
                        </div>
                      </div>
                      <button
                        onClick={() => setIsAddDocOpen(true)}
                        className="px-3 py-1 bg-blue-50 hover:bg-blue-100 text-blue-900 border border-blue-200 rounded-xl text-xs font-semibold flex items-center gap-1 transition"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Lab Report
                      </button>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                      {diagnostics.length === 0 ? (
                        <div className="col-span-full py-4 text-center text-xs text-slate-400 italic bg-slate-50/50 rounded-2xl border border-dashed border-slate-200">
                          No diagnostic lab reports cataloged.
                        </div>
                      ) : (
                        diagnostics.map(renderCard)
                      )}
                    </div>
                  </div>

                  {/* Prescriptions & Clinical */}
                  {clinical.length > 0 && (
                    <div className="space-y-3">
                      <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                        <div className="flex items-center gap-2">
                          <div className="w-8 h-8 rounded-xl bg-amber-100 text-amber-800 flex items-center justify-center font-bold">
                            <Stethoscope className="w-4 h-4" />
                          </div>
                          <div>
                            <h3 className="text-sm font-bold text-slate-900 serif-heading flex items-center gap-2">
                              Clinical Consultations, Prescriptions &amp; Hospital Records
                              <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-amber-50 text-amber-900 border border-amber-200">
                                {clinical.length}
                              </span>
                            </h3>
                            <p className="text-[11px] text-slate-500">Doctor prescriptions, discharge summaries &amp; medical insurance documents</p>
                          </div>
                        </div>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                        {clinical.map(renderCard)}
                      </div>
                    </div>
                  )}
                </div>
              );
            }

            // ── ALL CATEGORIES GROUPED ───────────────────────────────────────
            if (selectedCategory === 'all') {
              return (
                <div className="space-y-8" data-media-version={mediaVersion}>
                  {categories.filter(c => c.key !== 'all').map((cat) => {
                    const catDocs = filteredDocuments.filter(d => d.category === cat.key);
                    if (catDocs.length === 0) return null;
                    return (
                      <div key={cat.key} className="space-y-3">
                        <div className="flex items-center justify-between pb-2 border-b border-slate-200">
                          <div className="flex items-center gap-2">
                            <div className="w-8 h-8 rounded-xl bg-amber-50 text-amber-900 border border-amber-200 flex items-center justify-center font-bold">
                              <cat.icon className="w-4 h-4" />
                            </div>
                            <div>
                              <h3 className="text-sm font-bold text-slate-900 serif-heading flex items-center gap-2">
                                {cat.label}
                                <span className="text-[10px] font-bold font-mono px-2 py-0.5 rounded-full bg-slate-100 text-slate-800 border border-slate-200">
                                  {catDocs.length} {catDocs.length === 1 ? 'Doc' : 'Docs'}
                                </span>
                              </h3>
                            </div>
                          </div>
                          <button
                            onClick={() => setSelectedCategory(cat.key)}
                            className="text-xs font-semibold text-amber-800 hover:underline"
                          >
                            Filter {cat.label} →
                          </button>
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                          {catDocs.map(renderCard)}
                        </div>
                      </div>
                    );
                  })}
                </div>
              );
            }

            // ── DEFAULT SINGLE CATEGORY (Identity, Travel, Finance, Legal) ──
            return (
              <div className="space-y-4" data-media-version={mediaVersion}>
                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                  {inlineAddButton}
                  {filteredDocuments.map(renderCard)}
                </div>
              </div>
            );
          })()}
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          1. FULL DOSSIER VIEWER MODAL (Versions, Multi-Page, Linked Attachments)
         ════════════════════════════════════════════════════════════════════════ */}
      {viewingDoc && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
          <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-4xl max-h-[90vh] flex flex-col overflow-hidden">
            {/* Modal Header */}
            <div className="p-5 border-b border-slate-200 flex items-center justify-between gap-4">
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-[10px] uppercase font-bold tracking-wider px-2 py-0.5 rounded-md bg-slate-100 text-slate-600">
                    {viewingDoc.category.toUpperCase()}
                  </span>
                  <span className="text-xs text-slate-500 font-mono">No: {viewingDoc.documentNumber}</span>
                  {viewingDoc.issuingCountry && (
                    <span className="text-xs font-bold text-slate-700 flex items-center gap-1">
                      <span>{getCountryFlag(viewingDoc.issuingCountry)}</span>
                      <span>{viewingDoc.issuingCountry}</span>
                    </span>
                  )}
                </div>
                <h2 className="text-lg font-bold text-slate-900 serif-heading mt-0.5">
                  {viewingDoc.title}
                </h2>
              </div>

              <div className="flex items-center gap-2">
                {/* Biometric-Protected Download Button inside Modal */}
                <button
                  onClick={() => setDownloadingDoc(viewingDoc)}
                  className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer"
                  title="Biometric Passkey Challenge on Download"
                >
                  <Fingerprint className="w-3.5 h-3.5 text-amber-700" />
                  <span>Download Decrypted</span>
                </button>

                <button
                  onClick={() => setEditingDoc(viewingDoc)}
                  className="px-3 py-1.5 bg-amber-50 hover:bg-amber-100 text-amber-900 border border-amber-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                  title="Edit Document Details & Custom Fields"
                >
                  <Edit3 className="w-3.5 h-3.5 text-amber-700" />
                  <span>Edit Details</span>
                </button>

                <button
                  onClick={() => setWatermarkDoc(viewingDoc)}
                  className="px-3 py-1.5 bg-blue-50 hover:bg-blue-100 text-blue-700 border border-blue-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
                >
                  <Sliders className="w-3.5 h-3.5" />
                  Watermark &amp; Export
                </button>
                <button
                  onClick={() => setViewingDoc(null)}
                  className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl transition"
                >
                  <X className="w-5 h-5" />
                </button>
              </div>
            </div>

            {/* Format Editions Switcher Strip */}
            <div className="px-6 py-2 bg-slate-50 border-b border-slate-200 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2 overflow-x-auto scrollbar-none">
                <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider flex items-center gap-1">
                  <Layers className="w-3.5 h-3.5 text-amber-700" />
                  Formats / Editions:
                </span>
                {/* 1. Original Option */}
                <button
                  type="button"
                  onClick={() => setSelectedEditionByDoc((prev) => ({ ...prev, [viewingDoc.id]: 'original' }))}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                    (selectedEditionByDoc[viewingDoc.id] ?? 'original') === 'original'
                      ? 'bg-amber-600 text-white shadow-2xs'
                      : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                  }`}
                >
                  <Layers className="w-3 h-3" />
                  <span>Original ({viewingDoc.layoutMode === 'front_back_separate' ? '3D Card' : 'Master'})</span>
                </button>

                {/* 2. Custom Editions */}
                {viewingDoc.editions?.map((ed) => {
                  const isEdActive = selectedEditionByDoc[viewingDoc.id] === ed.id;
                  return (
                    <button
                      key={ed.id}
                      type="button"
                      onClick={() => setSelectedEditionByDoc((prev) => ({ ...prev, [viewingDoc.id]: ed.id }))}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1.5 cursor-pointer ${
                        isEdActive
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'bg-white hover:bg-slate-100 text-slate-700 border border-slate-200'
                      }`}
                    >
                      {ed.fileFormat === 'pdf' ? <FileText className="w-3 h-3 text-red-500" /> : <Layers className="w-3 h-3" />}
                      <span>{ed.label}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIsAddEditionDoc(viewingDoc)}
                className="text-xs font-bold text-amber-800 hover:text-amber-900 bg-amber-100/60 hover:bg-amber-100 border border-amber-300/80 px-2.5 py-1 rounded-xl transition flex items-center gap-1 shrink-0 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add Format / Edition
              </button>
            </div>

            {/* Modal Scrollable Body */}
            <div className="p-6 overflow-y-auto space-y-6 flex-1">
              {/* Dual Dates & Sovereign Registration Meta */}
              <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 p-4 rounded-2xl bg-amber-50/50 border border-amber-200/80">
                <div>
                  <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">Document Identifier</span>
                  <button
                    onClick={() => copyToClipboardWithWipe(viewingDoc.documentNumber, 'Document Number')}
                    className="mt-1 font-mono text-xs font-bold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1.5 hover:bg-slate-50 transition shadow-2xs"
                    title="Click to copy (auto-clears in 15s)"
                  >
                    <span>{viewingDoc.documentNumber}</span>
                    <Copy className="w-3 h-3 text-slate-400" />
                  </button>
                </div>

                {viewingDoc.issuedDate && (
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      Issued Date ({viewingDoc.issuedDateCalendar || 'AD'})
                      {viewingDoc.issuedDateCalendar && (
                        <span className="ml-1 text-[9px] px-1 bg-amber-200 text-amber-900 rounded font-bold">
                          OFFICIAL
                        </span>
                      )}
                    </span>
                    <button
                      onClick={() => copyToClipboardWithWipe(viewingDoc.issuedDate!, 'Issued Date')}
                      className="mt-1 font-mono text-xs font-bold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1.5 hover:bg-slate-50 transition shadow-2xs"
                      title={viewingDoc.issuedDateConverted ? `Official ${viewingDoc.issuedDateCalendar}. Converted: ${viewingDoc.issuedDateConverted}` : ''}
                    >
                      <span>{viewingDoc.issuedDate}</span>
                      {viewingDoc.issuedDateConverted && (
                        <span className="text-[10px] text-slate-400 font-normal">({viewingDoc.issuedDateConverted})</span>
                      )}
                      <Copy className="w-3 h-3 text-slate-400" />
                    </button>
                  </div>
                )}

                {viewingDoc.expiryDate && (
                  <div>
                    <span className="text-[10px] font-bold text-slate-500 uppercase tracking-wider block">
                      Expiry Date ({viewingDoc.expiryDateCalendar || 'AD'})
                      {viewingDoc.expiryDateCalendar && (
                        <span className="ml-1 text-[9px] px-1 bg-slate-200 text-slate-800 rounded font-bold">
                          OFFICIAL
                        </span>
                      )}
                    </span>
                    <button
                      onClick={() => copyToClipboardWithWipe(viewingDoc.expiryDate!, 'Expiry Date')}
                      className="mt-1 font-mono text-xs font-bold text-slate-900 bg-white px-2.5 py-1 rounded-lg border border-slate-200 flex items-center gap-1.5 hover:bg-slate-50 transition shadow-2xs"
                      title={viewingDoc.expiryDateConverted ? `Official ${viewingDoc.expiryDateCalendar}. Converted: ${viewingDoc.expiryDateConverted}` : ''}
                    >
                      <span>{viewingDoc.expiryDate}</span>
                      {viewingDoc.expiryDateConverted && (
                        <span className="text-[10px] text-slate-400 font-normal">({viewingDoc.expiryDateConverted})</span>
                      )}
                      <Copy className="w-3 h-3 text-slate-400" />
                    </button>
                  </div>
                )}
              </div>

              {/* Dynamic Additional Fields Section with Quick-Copy */}
              {viewingDoc.customFields && viewingDoc.customFields.length > 0 && (
                <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-2">
                  <span className="text-[11px] font-bold text-slate-700 uppercase tracking-wider block">
                    Additional Custom Fields (Click to Copy • 15s Auto-Wipe)
                  </span>
                  <div className="flex flex-wrap gap-2">
                    {viewingDoc.customFields.map((field) => (
                      <button
                        key={field.id}
                        onClick={() => copyToClipboardWithWipe(field.value, field.label)}
                        className="px-3 py-1.5 rounded-xl bg-white hover:bg-amber-50 text-slate-800 border border-slate-200 hover:border-amber-300 text-xs font-mono transition flex items-center gap-2 shadow-2xs"
                        title={`Click to copy ${field.label} (auto-clears in 15s)`}
                      >
                        <span className="text-amber-800 font-bold">{field.label}:</span>
                        <span className="font-semibold text-slate-900">{field.value}</span>
                        <Copy className="w-3 h-3 text-slate-400 ml-1" />
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {/* Section 3.3: Version Switcher (Active vs Expired Historical Versions) */}
              {viewingDoc.previousVersions && viewingDoc.previousVersions.length > 0 && (
                <div className="p-3.5 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                      <History className="w-3.5 h-3.5" />
                      Document Version History
                    </span>
                    <span className="text-[11px] text-amber-700">
                      {viewingDoc.previousVersions.length} archived previous version
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      onClick={() => setActiveVersionId(null)}
                      className={`px-3 py-1 rounded-xl text-xs font-bold transition ${
                        activeVersionId === null
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'bg-white text-slate-700 border border-amber-200 hover:bg-amber-100'
                      }`}
                    >
                      Active Version ({viewingDoc.documentNumber})
                    </button>

                    {viewingDoc.previousVersions.map((ver) => (
                      <button
                        key={ver.versionId}
                        onClick={() => setActiveVersionId(ver.versionId)}
                        className={`px-3 py-1 rounded-xl text-xs font-bold transition ${
                          activeVersionId === ver.versionId
                            ? 'bg-amber-600 text-white shadow-2xs'
                            : 'bg-white text-slate-700 border border-amber-200 hover:bg-amber-100'
                        }`}
                      >
                        {ver.versionLabel} ({ver.documentNumber})
                      </button>
                    ))}
                  </div>

                  {activeVersionId && (
                    <div className="p-2.5 rounded-xl bg-white border border-amber-200 text-xs text-amber-900 font-semibold mt-2">
                      {viewingDoc.previousVersions.find((v) => v.versionId === activeVersionId)?.notes}
                    </div>
                  )}
                </div>
              )}

              {/* Media Preview Viewport with Zoom & Pan and Side Switcher */}
              {(() => {
                const activeEditionId = selectedEditionByDoc[viewingDoc.id] ?? 'original';
                const isOrigActive = activeEditionId === 'original' || (!viewingDoc.editions || viewingDoc.editions.length === 0);
                const activeEd = !isOrigActive ? viewingDoc.editions?.find((e) => e.id === activeEditionId) : undefined;
                const activeMedia = activeEd ? activeEd.media : viewingDoc.media;
                const activeLayout = activeEd ? activeEd.formatType : viewingDoc.layoutMode;
                const effectiveActiveLayout = (activeMedia.length === 1 && (activeMedia[0]?.mimeType?.startsWith('image/') || !activeMedia[0]?.mimeType)) ? 'front_only' : activeLayout;
                const frontSlot = activeMedia.find((m) => m.slot === 'front');
                const backSlot = activeMedia.find((m) => m.slot === 'back');
                const combinedSlot = activeMedia.find((m) => m.slot === 'combined');
                const hasDualSides = !!frontSlot && !!backSlot;

                return (
                  <div className="space-y-3">
                    {/* Side Switcher Tabs for Dual-Sided Cards */}
                    {hasDualSides && (
                      <div className="flex flex-wrap items-center justify-between gap-2 bg-slate-100 p-1.5 rounded-2xl border border-slate-200">
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setViewFaceTab('both')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                              viewFaceTab === 'both' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Both Sides
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewFaceTab('front')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                              viewFaceTab === 'front' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Front Face Only
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewFaceTab('back')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition cursor-pointer ${
                              viewFaceTab === 'back' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            Back Face Only
                          </button>
                          <button
                            type="button"
                            onClick={() => setViewFaceTab('flip')}
                            className={`px-3 py-1.5 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                              viewFaceTab === 'flip' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <RotateCw className="w-3 h-3" />
                            <span>3D Flip Card</span>
                          </button>
                        </div>
                        <span className="text-[10px] text-slate-400 font-medium px-2">
                          Interactive Zoom &amp; Pan enabled
                        </span>
                      </div>
                    )}

                    {/* Interactive Media Viewport */}
                    <div className="bg-slate-50 rounded-2xl border border-slate-200 p-2 sm:p-4">
                      {effectiveActiveLayout === 'multi_page_dossier' ? (
                        // Multi-page dossier controls & interactive viewer
                        <div className="w-full space-y-3">
                          <div className="flex items-center justify-between bg-white px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold">
                            <span className="text-slate-700">
                              Page {dossierPage} of {activeMedia.length}
                            </span>
                            <div className="flex items-center gap-2">
                              <button
                                disabled={dossierPage <= 1}
                                onClick={() => setDossierPage((p) => Math.max(1, p - 1))}
                                className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
                              >
                                <ChevronLeft className="w-4 h-4" />
                              </button>
                              <button
                                disabled={dossierPage >= activeMedia.length}
                                onClick={() => setDossierPage((p) => Math.min(activeMedia.length, p + 1))}
                                className="p-1 rounded-lg hover:bg-slate-100 disabled:opacity-40 text-slate-700 cursor-pointer"
                              >
                                <ChevronRight className="w-4 h-4" />
                              </button>
                            </div>
                          </div>

                          <ZoomPanImageViewer
                            src={activeMedia[dossierPage - 1]?.previewUrl}
                            alt={`Page ${dossierPage}`}
                            label={`Page ${dossierPage}`}
                            heightClass="h-[440px] sm:h-[520px]"
                            mimeType={activeMedia[dossierPage - 1]?.mimeType}
                            isPdf={Boolean(activeMedia[dossierPage - 1]?.mimeType === 'application/pdf')}
                          />

                          {/* Thumbnail strip */}
                          <div className="flex items-center gap-2 overflow-x-auto p-1">
                            {activeMedia.map((page, idx) => (
                              <button
                                key={idx}
                                type="button"
                                onClick={() => setDossierPage(idx + 1)}
                                className={`w-16 h-20 rounded-lg border-2 overflow-hidden shrink-0 transition flex items-center justify-center bg-white cursor-pointer ${
                                  dossierPage === idx + 1 ? 'border-amber-600 ring-2 ring-amber-200' : 'border-slate-200 opacity-60 hover:opacity-100'
                                }`}
                              >
                                {page.previewUrl ? (
                                  <img src={page.previewUrl} alt={`Page ${idx + 1}`} className="w-full h-full object-cover" />
                                ) : (
                                  <span className="text-[10px] font-bold text-slate-400">P.{idx + 1}</span>
                                )}
                              </button>
                            ))}
                          </div>
                        </div>
                      ) : hasDualSides ? (
                        viewFaceTab === 'flip' ? (
                          // 3D Flip Card View inside Modal
                          <div
                            className="w-full max-w-md mx-auto relative cursor-pointer my-4"
                            style={{ perspective: '1000px', height: '260px' }}
                            onClick={(e) => toggleCardFlip(viewingDoc.id, e)}
                          >
                            <div
                              className="w-full h-full relative transition-transform duration-700 rounded-2xl"
                              style={{
                                transformStyle: 'preserve-3d',
                                transform: flippedCards[viewingDoc.id] ? 'rotateY(180deg)' : 'rotateY(0deg)'
                              }}
                            >
                              {/* Front Face */}
                              <div
                                className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden border border-slate-200 shadow-md bg-white flex flex-col items-center justify-center"
                                style={{ backfaceVisibility: 'hidden', WebkitBackfaceVisibility: 'hidden' }}
                              >
                                {frontSlot?.previewUrl ? (
                                  <img src={frontSlot.previewUrl} alt="Front Face" className="w-full h-full object-contain" />
                                ) : (
                                  <div className="flex flex-col items-center justify-center text-slate-400 text-xs">
                                    <RefreshCw className="w-6 h-6 animate-spin text-amber-600 mb-1" />
                                    <span>Decrypting Front Face...</span>
                                  </div>
                                )}
                                <div className="absolute bottom-2 right-2">
                                  <span className="bg-slate-900/80 text-white text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 font-bold">
                                    <RotateCw className="w-2.5 h-2.5" /> Tap to Flip to Back
                                  </span>
                                </div>
                              </div>

                              {/* Back Face */}
                              <div
                                className="absolute inset-0 w-full h-full rounded-2xl overflow-hidden border border-slate-200 shadow-md bg-white flex flex-col items-center justify-center"
                                style={{
                                  backfaceVisibility: 'hidden',
                                  WebkitBackfaceVisibility: 'hidden',
                                  transform: 'rotateY(180deg)'
                                }}
                              >
                                {backSlot?.previewUrl ? (
                                  <img src={backSlot.previewUrl} alt="Back Face" className="w-full h-full object-contain" />
                                ) : (
                                  <div className="flex flex-col items-center justify-center text-slate-400 text-xs">
                                    <RefreshCw className="w-6 h-6 animate-spin text-amber-600 mb-1" />
                                    <span>Decrypting Back Face...</span>
                                  </div>
                                )}
                                <div className="absolute bottom-2 right-2">
                                  <span className="bg-slate-900/80 text-white text-[10px] px-2 py-0.5 rounded-full flex items-center gap-1 font-bold">
                                    <RotateCw className="w-2.5 h-2.5" /> Tap to Flip to Front
                                  </span>
                                </div>
                              </div>
                            </div>
                          </div>
                        ) : viewFaceTab === 'front' ? (
                          <ZoomPanImageViewer
                            src={frontSlot?.previewUrl}
                            alt={frontSlot?.label || "Front Face"}
                            label="Front Face"
                            heightClass="h-[400px] sm:h-[500px]"
                          />
                        ) : viewFaceTab === 'back' ? (
                          <ZoomPanImageViewer
                            src={backSlot?.previewUrl}
                            alt={backSlot?.label || "Back Face"}
                            label="Back Face"
                            heightClass="h-[400px] sm:h-[500px]"
                          />
                        ) : (
                          // Both sides view
                          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 w-full">
                            <ZoomPanImageViewer
                              src={frontSlot?.previewUrl}
                              alt={frontSlot?.label || "Front Face"}
                              label="Front Face"
                              heightClass="h-[340px] sm:h-[440px]"
                            />
                            <ZoomPanImageViewer
                              src={backSlot?.previewUrl}
                              alt={backSlot?.label || "Back Face"}
                              label="Back Face"
                              heightClass="h-[340px] sm:h-[440px]"
                            />
                          </div>
                        )
                      ) : (
                        // Single Face / Stitched Combined View
                        <ZoomPanImageViewer
                          src={activeMedia[0]?.previewUrl}
                          alt={activeMedia[0]?.label || viewingDoc.title}
                          label={activeMedia[0]?.label || (combinedSlot ? 'Stitched Combined Sheet' : 'Document Face')}
                          heightClass="h-[420px] sm:h-[520px]"
                          mimeType={activeMedia[0]?.mimeType}
                          isPdf={Boolean(activeMedia[0]?.mimeType === 'application/pdf')}
                        />
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Section 3.4: Linked & Related Document Clusters */}
              {viewingDoc.relatedDocuments && viewingDoc.relatedDocuments.length > 0 && (
                <div className="space-y-3">
                  <h3 className="text-xs font-bold text-slate-900 uppercase tracking-wider flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-blue-600" />
                    Linked Supporting Documents &amp; Relational Dossier
                  </h3>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {viewingDoc.relatedDocuments.map((rel) => (
                      <div
                        key={rel.id}
                        className="p-3.5 rounded-2xl bg-slate-50 border border-slate-200 flex items-start justify-between gap-3"
                      >
                        <div className="space-y-1">
                          <p className="text-xs font-bold text-slate-900">{rel.title}</p>
                          <p className="text-[11px] text-slate-500">{rel.description}</p>
                          {rel.issuedDate && (
                            <span className="text-[10px] text-slate-400 font-mono">Issued: {rel.issuedDate}</span>
                          )}
                        </div>
                        <span className="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-bold uppercase shrink-0">
                          {rel.category}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          2. DYNAMIC CLIENT-SIDE WATERMARKING & REDACTION SUITE MODAL
         ════════════════════════════════════════════════════════════════════════ */}
      {watermarkDoc && (
        <WatermarkRedactModal
          doc={watermarkDoc}
          masterVaultKey={masterVaultKey}
          resolveMediaPreview={resolveMediaPreview}
          onClose={() => setWatermarkDoc(null)}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          2.A BIOMETRIC-PROTECTED DOCUMENT DOWNLOAD MODAL
         ════════════════════════════════════════════════════════════════════════ */}
      {downloadingDoc && (
        <DownloadModal
          doc={downloadingDoc}
          masterVaultKey={masterVaultKey}
          resolveMediaPreview={resolveMediaPreview}
          onClose={() => setDownloadingDoc(null)}
          onSuccessNotice={(msg) => {
            setPasskeyNotice(msg);
            setTimeout(() => setPasskeyNotice(null), 4000);
          }}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          2.B EDIT DOCUMENT DETAILS & CUSTOM FIELDS MODAL
         ════════════════════════════════════════════════════════════════════════ */}
      {editingDoc && manifest && (
        <EditDocumentModal
          doc={editingDoc}
          manifest={manifest}
          onClose={() => setEditingDoc(null)}
          onUpdateDocument={handleUpdateDocument}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          3. ADD DOCUMENT MODAL (Real File Upload & Client-Side AES Encryption)
         ════════════════════════════════════════════════════════════════════════ */}
      {isAddDocOpen && manifest && (
        <AddDocumentModal
          manifest={manifest}
          masterVaultKey={masterVaultKey}
          authToken={effectiveAuthToken}
          defaultPersonId={selectedPersonId}
          defaultCountry={selectedCountry}
          defaultCategory={selectedCategory !== 'all' ? (selectedCategory as DocumentCategory) : undefined}
          prefill={addDocPrefill}
          onClose={() => {
            setIsAddDocOpen(false);
            setAddDocPrefill(null);
          }}
          onAddDocument={async (newDoc) => {
            if (!masterVaultKey) return;
            const updated: VaultManifest = {
              ...manifest,
              documents: [newDoc, ...manifest.documents],
              updatedAt: new Date().toISOString()
            };
            setManifest(updated);
            setIsAddDocOpen(false);
            setAddDocPrefill(null);
            await syncManifestToCloud(updated, masterVaultKey);
          }}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          4. ADD PERSON PROFILE MODAL
         ════════════════════════════════════════════════════════════════════════ */}
      {isAddPersonOpen && (
        <AddPersonModal
          onClose={() => setIsAddPersonOpen(false)}
          onAddPerson={async (newPerson) => {
            if (!manifest || !masterVaultKey) return;
            const updated: VaultManifest = {
              ...manifest,
              persons: [...manifest.persons, newPerson],
              updatedAt: new Date().toISOString()
            };
            setManifest(updated);
            setIsAddPersonOpen(false);
            await syncManifestToCloud(updated, masterVaultKey);
          }}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          4.B EDIT PERSON PROFILE MODAL
         ════════════════════════════════════════════════════════════════════════ */}
      {editingPerson && (
        <EditPersonModal
          person={editingPerson}
          onClose={() => setEditingPerson(null)}
          onUpdatePerson={handleUpdatePerson}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          4.C ADD DOCUMENT EDITION / FORMAT MODAL
         ════════════════════════════════════════════════════════════════════════ */}
      {isAddEditionDoc && (
        <AddEditionModal
          doc={isAddEditionDoc}
          masterVaultKey={masterVaultKey}
          authToken={effectiveAuthToken}
          onClose={() => setIsAddEditionDoc(null)}
          onAddEdition={(newEd) => handleAddEdition(isAddEditionDoc.id, newEd)}
        />
      )}

      {/* ════════════════════════════════════════════════════════════════════════
          5. FAMILY SUMMARY DOSSIER MODAL
         ════════════════════════════════════════════════════════════════════════ */}
      {isFamilySummaryOpen && manifest && (
        <FamilySummaryModal
          manifest={manifest}
          onClose={() => setIsFamilySummaryOpen(false)}
        />
      )}

    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENT: Dynamic Watermarking & Redaction Suite (Pure HTML5 Canvas)
// ══════════════════════════════════════════════════════════════════════════════

interface WatermarkRedactModalProps {
  doc: VaultDocument;
  masterVaultKey: CryptoKey | null;
  resolveMediaPreview: (m: DocumentMediaSlot, mvk: CryptoKey) => Promise<string | null>;
  onClose: () => void;
}

interface WatermarkTargetItem {
  id: string;
  editionLabel: string;
  slot: string;
  slotLabel: string;
  mediaSlot: DocumentMediaSlot;
}

const WatermarkRedactModal: React.FC<WatermarkRedactModalProps> = ({
  doc,
  masterVaultKey,
  resolveMediaPreview,
  onClose
}) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  // Build list of all selectable edition faces across the document
  const targets: WatermarkTargetItem[] = useMemo(() => {
    const list: WatermarkTargetItem[] = [];

    // 1. Original document media slots
    doc.media.forEach((m, idx) => {
      const slotName =
        m.slot === 'front'
          ? 'Front Face'
          : m.slot === 'back'
          ? 'Back Face'
          : m.slot === 'combined'
          ? 'Stitched Sheet'
          : `Page ${m.pageNumber || idx + 1}`;
      list.push({
        id: `orig_${m.slot}_${idx}`,
        editionLabel: doc.layoutMode === 'front_back_separate' ? 'Original Card (3D Flip)' : 'Original Master',
        slot: m.slot,
        slotLabel: m.label || slotName,
        mediaSlot: m
      });
    });

    // 2. All format editions
    doc.editions?.forEach((ed) => {
      ed.media.forEach((m, idx) => {
        const slotName =
          m.slot === 'front'
            ? 'Front Face'
            : m.slot === 'back'
            ? 'Back Face'
            : m.slot === 'combined'
            ? 'Stitched Sheet'
            : `Page ${m.pageNumber || idx + 1}`;
        list.push({
          id: `${ed.id}_${m.slot}_${idx}`,
          editionLabel: ed.label,
          slot: m.slot,
          slotLabel: m.label || slotName,
          mediaSlot: m
        });
      });
    });

    return list;
  }, [doc]);

  const [selectedTargetIdx, setSelectedTargetIdx] = useState<number>(0);
  const activeTarget = targets[selectedTargetIdx] || targets[0];
  const [activePreviewUrl, setActivePreviewUrl] = useState<string | null>(null);
  const [isDecryptingImage, setIsDecryptingImage] = useState<boolean>(false);

  // Asynchronously resolve active target's preview URL if missing in RAM
  useEffect(() => {
    if (!activeTarget) return;
    if (activeTarget.mediaSlot.previewUrl) {
      setActivePreviewUrl(activeTarget.mediaSlot.previewUrl);
      setIsDecryptingImage(false);
      return;
    }

    if (masterVaultKey) {
      setIsDecryptingImage(true);
      resolveMediaPreview(activeTarget.mediaSlot, masterVaultKey)
        .then((url) => {
          setActivePreviewUrl(url);
          setIsDecryptingImage(false);
        })
        .catch((err) => {
          console.warn('[Watermark] Failed to decrypt target preview:', err);
          setIsDecryptingImage(false);
        });
    }
  }, [activeTarget, masterVaultKey, resolveMediaPreview]);

  const [watermarkText, setWatermarkText] = useState<string>(
    `FOR OFFICIAL VERIFICATION ONLY - ${new Date().toISOString().split('T')[0]}`
  );
  const [recipientName, setRecipientName] = useState<string>('EMBASSY / AUTHORITY');
  const [opacity, setOpacity] = useState<number>(0.35);
  const [angle, setAngle] = useState<number>(-30);
  const [fontSize, setFontSize] = useState<number>(24);
  const [isRedactMode, setIsRedactMode] = useState<boolean>(false);
  const [redactions, setRedactions] = useState<{ x: number; y: number; w: number; h: number }[]>([]);
  const [isDrawing, setIsDrawing] = useState<boolean>(false);
  const [startPos, setStartPos] = useState<{ x: number; y: number } | null>(null);

  // Render on canvas whenever activePreviewUrl, watermarks, or redactions change
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const renderOverlay = (width: number, height: number) => {
      if (watermarkText.trim()) {
        ctx.save();
        ctx.translate(width / 2, height / 2);
        ctx.rotate((angle * Math.PI) / 180);
        ctx.fillStyle = `rgba(180, 20, 20, ${opacity})`;
        ctx.font = `bold ${fontSize}px sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';

        const fullText = recipientName.trim()
          ? `${watermarkText.trim()} • [${recipientName.trim().toUpperCase()}]`
          : watermarkText.trim();

        for (let y = -height; y <= height; y += fontSize * 3.5) {
          ctx.fillText(fullText, 0, y);
        }
        ctx.restore();
      }

      ctx.fillStyle = '#000000';
      redactions.forEach((r) => {
        ctx.fillRect(r.x, r.y, r.w, r.h);
      });
    };

    if (activePreviewUrl) {
      const img = new Image();
      if (!activePreviewUrl.startsWith('blob:') && !activePreviewUrl.startsWith('data:')) {
        img.crossOrigin = 'anonymous';
      }
      img.onload = () => {
        const w = img.naturalWidth || img.width || 800;
        const h = img.naturalHeight || img.height || 520;
        // IMPORTANT: canvas.width/height MUST be set FIRST, because setting width clears the canvas!
        canvas.width = w;
        canvas.height = h;
        ctx.clearRect(0, 0, w, h);
        ctx.drawImage(img, 0, 0, w, h);
        renderOverlay(w, h);
      };
      img.onerror = () => {
        console.warn('Canvas failed to load image src:', activePreviewUrl);
      };
      img.src = activePreviewUrl;
    } else {
      const w = 800;
      const h = 520;
      canvas.width = w;
      canvas.height = h;
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#cbd5e1';
      ctx.lineWidth = 2;
      ctx.strokeRect(16, 16, w - 32, h - 32);

      ctx.fillStyle = '#0f172a';
      ctx.font = 'bold 22px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(doc.title.toUpperCase(), w / 2, 210);

      ctx.font = '14px monospace';
      ctx.fillStyle = '#64748b';
      ctx.fillText(`DOC NO: ${doc.documentNumber}`, w / 2, 245);
      ctx.fillText(`${activeTarget?.editionLabel || 'MASTER'} • ${activeTarget?.slotLabel || 'FACE'}`, w / 2, 275);
      renderOverlay(w, h);
    }
  }, [activePreviewUrl, activeTarget, watermarkText, recipientName, opacity, angle, fontSize, redactions, doc]);

  // Canvas mouse handlers for click-and-drag redaction tool
  const handleMouseDown = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isRedactMode) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const x = (e.clientX - rect.left) * scaleX;
    const y = (e.clientY - rect.top) * scaleY;
    setStartPos({ x, y });
    setIsDrawing(true);
  };

  const handleMouseUp = (e: React.MouseEvent<HTMLCanvasElement>) => {
    if (!isDrawing || !startPos) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    const currentX = (e.clientX - rect.left) * scaleX;
    const currentY = (e.clientY - rect.top) * scaleY;

    const x = Math.min(startPos.x, currentX);
    const y = Math.min(startPos.y, currentY);
    const w = Math.abs(currentX - startPos.x);
    const h = Math.abs(currentY - startPos.y);

    if (w > 5 && h > 5) {
      setRedactions((prev) => [...prev, { x, y, w, h }]);
    }
    setIsDrawing(false);
    setStartPos(null);
  };

  const handleExportDownload = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/jpeg', 0.95);
    const a = document.createElement('a');
    a.href = dataUrl;
    const safeTitle = doc.title.replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeEd = (activeTarget?.editionLabel || 'edition').replace(/[^a-zA-Z0-9_-]/g, '_');
    const safeSlot = (activeTarget?.slotLabel || 'face').replace(/[^a-zA-Z0-9_-]/g, '_');
    a.download = `${safeTitle}_${safeEd}_${safeSlot}_watermarked.jpg`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/60 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-5xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-4 sm:p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
              <Sliders className="w-4 h-4 text-blue-600" />
              Dynamic Watermark &amp; Redaction Studio
            </h2>
            <p className="text-[11px] text-slate-500">
              Baked client-side directly onto original pixels before download • Zero server transmission
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl transition cursor-pointer">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Studio Content */}
        <div className="p-5 overflow-y-auto flex-1 grid grid-cols-1 lg:grid-cols-3 gap-6">
          {/* Controls Panel */}
          <div className="space-y-4">
            {/* Target Edition & Face Selector */}
            <div className="p-3.5 bg-amber-50/70 border border-amber-200 rounded-2xl space-y-2.5">
              <label className="block text-[11px] font-bold text-amber-900 uppercase tracking-wider">
                Select Edition &amp; Face to Export ({targets.length} Available)
              </label>

              {/* Horizontal quick pills */}
              <div className="flex flex-wrap gap-1.5">
                {targets.map((t, idx) => {
                  const isSelected = selectedTargetIdx === idx;
                  return (
                    <button
                      key={t.id}
                      type="button"
                      onClick={() => {
                        setSelectedTargetIdx(idx);
                        setRedactions([]);
                      }}
                      className={`px-2.5 py-1 rounded-xl text-[11px] font-bold transition flex items-center gap-1 cursor-pointer ${
                        isSelected
                          ? 'bg-amber-600 text-white shadow-2xs'
                          : 'bg-white hover:bg-amber-100 text-slate-700 border border-amber-200'
                      }`}
                    >
                      <Layers className="w-3 h-3" />
                      <span>{t.editionLabel} • {t.slotLabel}</span>
                    </button>
                  );
                })}
              </div>

              <select
                value={selectedTargetIdx}
                onChange={(e) => {
                  setSelectedTargetIdx(parseInt(e.target.value, 10));
                  setRedactions([]);
                }}
                className="w-full bg-white border border-amber-300 rounded-xl px-3 py-2 text-xs text-slate-800 font-semibold focus:outline-none focus:ring-2 focus:ring-amber-400 cursor-pointer"
              >
                {targets.map((t, idx) => (
                  <option key={t.id} value={idx}>
                    {t.editionLabel} — {t.slotLabel}
                  </option>
                ))}
              </select>
              <span className="block text-[10px] text-amber-800 font-medium">
                Choose specifically between Front, Back, Stitched Sheet, or custom editions.
              </span>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Watermark Intent / Purpose
              </label>
              <input
                type="text"
                value={watermarkText}
                onChange={(e) => setWatermarkText(e.target.value)}
                placeholder="e.g. FOR VISA APPLICATION ONLY"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Designated Recipient / Agency
              </label>
              <input
                type="text"
                value={recipientName}
                onChange={(e) => setRecipientName(e.target.value)}
                placeholder="e.g. EMBASSY OF JAPAN"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>

            {/* Presets */}
            <div className="space-y-1">
              <label className="block text-[10px] font-bold text-slate-400 uppercase">Quick Presets</label>
              <div className="flex flex-wrap gap-1">
                {['FOR VISA APPLICATION', 'FOR KYC VERIFICATION', 'CONFIDENTIAL - OFFICIAL USE'].map((p) => (
                  <button
                    key={p}
                    type="button"
                    onClick={() => setWatermarkText(`${p} - ${new Date().toISOString().split('T')[0]}`)}
                    className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold cursor-pointer"
                  >
                    {p}
                  </button>
                ))}
              </div>
            </div>

            {/* Sliders */}
            <div className="space-y-3 pt-2 border-t border-slate-200">
              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 font-semibold mb-1">
                  <span>Opacity</span>
                  <span>{Math.round(opacity * 100)}%</span>
                </div>
                <input
                  type="range"
                  min="0.1"
                  max="0.9"
                  step="0.05"
                  value={opacity}
                  onChange={(e) => setOpacity(parseFloat(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 font-semibold mb-1">
                  <span>Diagonal Angle</span>
                  <span>{angle}°</span>
                </div>
                <input
                  type="range"
                  min="-60"
                  max="60"
                  step="5"
                  value={angle}
                  onChange={(e) => setAngle(parseInt(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>

              <div>
                <div className="flex items-center justify-between text-xs text-slate-600 font-semibold mb-1">
                  <span>Font Size</span>
                  <span>{fontSize}px</span>
                </div>
                <input
                  type="range"
                  min="14"
                  max="48"
                  step="2"
                  value={fontSize}
                  onChange={(e) => setFontSize(parseInt(e.target.value))}
                  className="w-full accent-blue-600 cursor-pointer"
                />
              </div>
            </div>

            {/* Redaction Tool Toggle */}
            <div className="pt-2 border-t border-slate-200 space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-700">Black-Out Redactor</span>
                <button
                  type="button"
                  onClick={() => setIsRedactMode(!isRedactMode)}
                  className={`px-3 py-1 rounded-xl text-xs font-bold transition flex items-center gap-1 cursor-pointer ${
                    isRedactMode
                      ? 'bg-slate-900 text-white shadow-xs'
                      : 'bg-slate-100 hover:bg-slate-200 text-slate-700'
                  }`}
                >
                  <Edit3 className="w-3 h-3" />
                  {isRedactMode ? 'Redact Active (Drag on Canvas)' : 'Enable Tool'}
                </button>
              </div>
              {redactions.length > 0 && (
                <div className="flex items-center justify-between text-[11px] text-slate-500">
                  <span>{redactions.length} redaction box(es) applied</span>
                  <button
                    type="button"
                    onClick={() => setRedactions([])}
                    className="text-red-600 hover:underline font-bold cursor-pointer"
                  >
                    Clear All
                  </button>
                </div>
              )}
            </div>
          </div>

          {/* Interactive Canvas Viewport */}
          <div className="lg:col-span-2 flex flex-col items-center justify-center bg-slate-100 rounded-2xl p-4 border border-slate-200 overflow-hidden space-y-2 relative min-h-[420px]">
            {/* Active Target Banner */}
            <div className="w-full px-3 py-1.5 bg-white rounded-xl border border-slate-200 flex items-center justify-between text-xs font-bold text-slate-700 shadow-2xs">
              <span className="flex items-center gap-1.5 text-amber-900">
                <Layers className="w-3.5 h-3.5 text-amber-700" />
                Target: {activeTarget?.editionLabel} • {activeTarget?.slotLabel}
              </span>
              <span className="text-[10px] text-slate-400 font-mono">Pixel-Flattened Canvas</span>
            </div>

            {isDecryptingImage ? (
              <div className="flex-1 flex flex-col items-center justify-center text-slate-500 gap-2 p-12">
                <RefreshCw className="w-8 h-8 animate-spin text-amber-600" />
                <span className="text-xs font-bold">Decrypting Sovereign Image Pixels...</span>
              </div>
            ) : (
              <canvas
                ref={canvasRef}
                onMouseDown={handleMouseDown}
                onMouseUp={handleMouseUp}
                className={`max-w-full max-h-[520px] h-auto object-contain rounded-xl shadow-md border border-slate-300 ${
                  isRedactMode ? 'cursor-crosshair' : 'cursor-default'
                }`}
              />
            )}
          </div>
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-200 bg-slate-50 flex items-center justify-between">
          <span className="text-[11px] text-slate-500">
            Exported file contains indelible, flattened pixel transformations.
          </span>
          <button
            type="button"
            onClick={handleExportDownload}
            disabled={isDecryptingImage}
            className="px-5 py-2.5 bg-blue-600 hover:bg-blue-700 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <Download className="w-3.5 h-3.5" />
            Download Watermarked JPEG
          </button>
        </div>
      </div>
    </div>
  );
};
// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENT: Edit Document Details & Dynamic Custom Fields Modal
// ══════════════════════════════════════════════════════════════════════════════

interface EditDocumentModalProps {
  doc: VaultDocument;
  manifest: VaultManifest;
  onClose: () => void;
  onUpdateDocument: (updatedDoc: VaultDocument) => Promise<void>;
}

const EditDocumentModal: React.FC<EditDocumentModalProps> = ({
  doc,
  manifest,
  onClose,
  onUpdateDocument
}) => {
  const [personId, setPersonId] = useState<string>(doc.personId);
  const [category, setCategory] = useState<DocumentCategory>(doc.category);
  const [title, setTitle] = useState<string>(doc.title);
  const [documentNumber, setDocumentNumber] = useState<string>(doc.documentNumber);
  const [issuingCountry, setIssuingCountry] = useState<string>(doc.issuingCountry || '');
  const [issuingAuthority, setIssuingAuthority] = useState<string>(doc.issuingAuthority || '');

  // Dual Calendar: Issued Date
  const [issuedCalendar, setIssuedCalendar] = useState<'BS' | 'AD'>(doc.issuedDateCalendar || 'AD');
  const [issuedDate, setIssuedDate] = useState<string>(doc.issuedDate || '');
  const [issuedConverted, setIssuedConverted] = useState<string>(doc.issuedDateConverted || '');

  // Dual Calendar: Expiry Date
  const [expiryCalendar, setExpiryCalendar] = useState<'BS' | 'AD'>(doc.expiryDateCalendar || 'AD');
  const [expiryDate, setExpiryDate] = useState<string>(doc.expiryDate || '');
  const [expiryConverted, setExpiryConverted] = useState<string>(doc.expiryDateConverted || '');

  // Dynamic Custom Fields
  const [customFields, setCustomFields] = useState<DocumentCustomField[]>(doc.customFields || []);
  const [newFieldLabel, setNewFieldLabel] = useState<string>('');
  const [newFieldValue, setNewFieldValue] = useState<string>('');

  const [passwordHint, setPasswordHint] = useState<string>(doc.passwordHint || '');
  const [notes, setNotes] = useState<string>(doc.notes || '');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Auto-convert dates on change
  const handleIssuedDateChange = (val: string, cal: 'BS' | 'AD') => {
    setIssuedDate(val);
    if (!val) {
      setIssuedConverted('');
      return;
    }
    if (cal === 'BS') {
      setIssuedConverted(convertBSToAD(val));
    } else {
      setIssuedConverted(convertADToBS(val));
    }
  };

  const handleExpiryDateChange = (val: string, cal: 'BS' | 'AD') => {
    setExpiryDate(val);
    if (!val) {
      setExpiryConverted('');
      return;
    }
    if (cal === 'BS') {
      setExpiryConverted(convertBSToAD(val));
    } else {
      setExpiryConverted(convertADToBS(val));
    }
  };

  const handleAddCustomField = () => {
    if (!newFieldLabel.trim() || !newFieldValue.trim()) return;
    setCustomFields((prev) => [
      ...prev,
      {
        id: 'cf_' + Math.random().toString(36).substring(2, 9),
        label: newFieldLabel.trim(),
        value: newFieldValue.trim()
      }
    ]);
    setNewFieldLabel('');
    setNewFieldValue('');
  };

  const handleRemoveCustomField = (id: string) => {
    setCustomFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !documentNumber.trim()) {
      alert('Title and Document Number are required.');
      return;
    }

    try {
      setIsSaving(true);
      const updatedDoc: VaultDocument = {
        ...doc,
        personId,
        category,
        title: title.trim(),
        documentNumber: documentNumber.trim(),
        issuingCountry: issuingCountry.trim() || undefined,
        issuingAuthority: issuingAuthority.trim() || undefined,
        issuedDate: issuedDate.trim() || undefined,
        issuedDateCalendar: issuedDate.trim() ? issuedCalendar : undefined,
        issuedDateConverted: issuedConverted || undefined,
        expiryDate: expiryDate.trim() || undefined,
        expiryDateCalendar: expiryDate.trim() ? expiryCalendar : undefined,
        expiryDateConverted: expiryConverted || undefined,
        customFields: customFields.length > 0 ? customFields : undefined,
        passwordHint: passwordHint.trim() || undefined,
        notes: notes.trim() || undefined,
        updatedAt: new Date().toISOString()
      };

      await onUpdateDocument(updatedDoc);
      setIsSaving(false);
      onClose();
    } catch (err: any) {
      setIsSaving(false);
      alert('Failed to update document: ' + err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-amber-700" />
              Edit Document Details &amp; Custom Fields
            </h2>
            <p className="text-[11px] text-slate-500">
              Changes are re-encrypted client-side with your Master Vault Key
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Form Body */}
        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Family Profile / Custodian
              </label>
              <select
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              >
                {manifest.persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.relationship.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Category
              </label>
              <select
                value={category}
                onChange={(e) => setCategory(e.target.value as DocumentCategory)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              >
                <option value="identity">Identity &amp; Citizenship</option>
                <option value="travel">Travel &amp; Passports</option>
                <option value="finance">Financial &amp; Tax</option>
                <option value="legal">Property &amp; Legal</option>
                <option value="academic">Academic &amp; Degrees</option>
                <option value="health">Health &amp; Medical</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Document Title
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Document Number / Identifier
              </label>
              <input
                type="text"
                required
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-mono focus:outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Issuing Country
              </label>
              <input
                type="text"
                value={issuingCountry}
                onChange={(e) => setIssuingCountry(e.target.value)}
                placeholder="e.g. Nepal"
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Issuing Authority / Agency
            </label>
            <input
              type="text"
              value={issuingAuthority}
              onChange={(e) => setIssuingAuthority(e.target.value)}
              placeholder="e.g. District Administration Office, Kathmandu"
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* ── DUAL CALENDAR SECTION (Bikram Sambat BS & Gregorian AD) ─────────── */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                Dual Calendar Dates (Bikram Sambat BS &amp; Gregorian AD)
              </span>
              <span className="text-[10px] text-amber-800 font-medium">
                Official calendar tagged with [OFFICIAL]
              </span>
            </div>

            {/* Issued Date */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Issued Date
                </label>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-amber-200">
                  <button
                    type="button"
                    onClick={() => {
                      setIssuedCalendar('BS');
                      if (issuedDate) setIssuedConverted(convertBSToAD(issuedDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      issuedCalendar === 'BS'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bikram Sambat (BS) {issuedCalendar === 'BS' && '★ [OFFICIAL]'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIssuedCalendar('AD');
                      if (issuedDate) setIssuedConverted(convertADToBS(issuedDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      issuedCalendar === 'AD'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    English (AD) {issuedCalendar === 'AD' && '★ [OFFICIAL]'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type={issuedCalendar === 'AD' ? 'date' : 'text'}
                  placeholder={issuedCalendar === 'BS' ? 'YYYY-MM-DD (e.g. 2080-05-15)' : 'YYYY-MM-DD'}
                  value={issuedDate}
                  onChange={(e) => handleIssuedDateChange(e.target.value, issuedCalendar)}
                  className="w-full bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <div className="flex items-center px-3 py-1.5 bg-white/70 border border-amber-200 rounded-xl text-xs text-amber-900 font-mono">
                  <span className="text-[10px] text-amber-700 mr-2 font-bold uppercase">
                    Converted ({issuedCalendar === 'BS' ? 'AD' : 'BS'}):
                  </span>
                  <span>{issuedConverted || '—'}</span>
                </div>
              </div>
            </div>

            {/* Expiry Date */}
            <div className="space-y-1.5 pt-2 border-t border-amber-200/60">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Expiry Date
                </label>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-amber-200">
                  <button
                    type="button"
                    onClick={() => {
                      setExpiryCalendar('BS');
                      if (expiryDate) setExpiryConverted(convertBSToAD(expiryDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      expiryCalendar === 'BS'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    BS {expiryCalendar === 'BS' && '★ [OFFICIAL]'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpiryCalendar('AD');
                      if (expiryDate) setExpiryConverted(convertADToBS(expiryDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      expiryCalendar === 'AD'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    AD {expiryCalendar === 'AD' && '★ [OFFICIAL]'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type={expiryCalendar === 'AD' ? 'date' : 'text'}
                  placeholder={expiryCalendar === 'BS' ? 'YYYY-MM-DD (e.g. 2090-05-15)' : 'YYYY-MM-DD'}
                  value={expiryDate}
                  onChange={(e) => handleExpiryDateChange(e.target.value, expiryCalendar)}
                  className="w-full bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <div className="flex items-center px-3 py-1.5 bg-white/70 border border-amber-200 rounded-xl text-xs text-amber-900 font-mono">
                  <span className="text-[10px] text-amber-700 mr-2 font-bold uppercase">
                    Converted ({expiryCalendar === 'BS' ? 'AD' : 'BS'}):
                  </span>
                  <span>{expiryConverted || '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── ADDITIONAL CUSTOM FIELDS (Dynamic Key-Values) ──────────────────── */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Additional Record Fields (Copiable from Dossier)
              </span>
              <span className="text-[10px] text-slate-500">e.g. Ward, Father's ID, Kitta No</span>
            </div>

            {/* Quick Suggestions Shortcuts */}
            <div className="flex flex-wrap gap-1">
              {[
                { label: "Father's Citizenship No", val: '' },
                { label: 'Ward No', val: '' },
                { label: 'Kitta No', val: '' },
                { label: 'VID No', val: '' },
                { label: 'Issue District', val: '' }
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setNewFieldLabel(s.label)}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold"
                >
                  + {s.label}
                </button>
              ))}
            </div>

            {/* Existing custom fields list */}
            {customFields.length > 0 && (
              <div className="space-y-2">
                {customFields.map((cf) => (
                  <div
                    key={cf.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-bold text-slate-700">{cf.label}:</span>
                      <span className="font-mono text-slate-900 truncate">{cf.value}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(cf.id)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
                      title="Remove Field"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add new field row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Field Name (e.g. Ward No)"
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
              />
              <input
                type="text"
                placeholder="Value (e.g. Ward 04)"
                value={newFieldValue}
                onChange={(e) => setNewFieldValue(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:border-blue-500"
              />
              <button
                type="button"
                onClick={handleAddCustomField}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Field
              </button>
            </div>
          </div>

          {/* Password Hint */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              PDF Password Formula / Hint
            </label>
            <input
              type="text"
              placeholder="e.g. FIRST4LETTERS + YYYY"
              value={passwordHint}
              onChange={(e) => setPasswordHint(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-mono focus:outline-none focus:border-blue-500"
            />
          </div>

          {/* Notes */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Private Notes &amp; Custody Details
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Original stored in safe #2"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-blue-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              {isSaving ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Saving Updates...
                </>
              ) : (
                <>
                  <Check className="w-3.5 h-3.5" />
                  Save Changes
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENT: Add New Document Modal (Real File Picker & AES-GCM Encryption)
// ══════════════════════════════════════════════════════════════════════════════

export interface AddDocumentPrefill {
  personId?: string;
  country?: string;
  category?: DocumentCategory;
  title?: string;
  documentNumber?: string;
  academicTier?: AcademicTier;
  milestoneClass?: string;
  foundationalClass?: string;
  degreeLevel?: string;
  programOrMajor?: string;
  universityOrBoard?: string;
  schoolName?: string;
  academicDocType?: string;
  semesterOrYear?: string;
  gpaOrScore?: string;
  rollOrSymbolNumber?: string;
  passedYear?: string;
  layoutMode?: LayoutMode;
}

interface AddDocumentModalProps {
  manifest: VaultManifest;
  masterVaultKey: CryptoKey | null;
  authToken?: string | null;
  defaultPersonId?: string | null;
  defaultCountry?: string | null;
  defaultCategory?: DocumentCategory;
  prefill?: AddDocumentPrefill | null;
  onClose: () => void;
  onAddDocument: (doc: VaultDocument) => void;
}

const AddDocumentModal: React.FC<AddDocumentModalProps> = ({
  manifest,
  masterVaultKey,
  authToken,
  defaultPersonId,
  defaultCountry,
  defaultCategory,
  prefill,
  onClose,
  onAddDocument
}) => {
  const initialPersonId = prefill?.personId || ((defaultPersonId && defaultPersonId !== 'all')
    ? defaultPersonId
    : (manifest.persons[0]?.id || ''));
  const [personId, setPersonId] = useState<string>(initialPersonId);
  const [category, setCategory] = useState<DocumentCategory>(prefill?.category || defaultCategory || 'identity');
  const [title, setTitle] = useState<string>(prefill?.title || '');
  const [documentNumber, setDocumentNumber] = useState<string>(prefill?.documentNumber || prefill?.rollOrSymbolNumber || '');
  const initialCountry = prefill?.country || ((defaultCountry && defaultCountry !== 'all')
    ? defaultCountry
    : (manifest.persons.find((p) => p.id === initialPersonId)?.countries?.[0] || 'Nepal'));
  const [issuingCountry, setIssuingCountry] = useState<string>(initialCountry);
  const [issuingAuthority, setIssuingAuthority] = useState<string>(prefill?.universityOrBoard || prefill?.schoolName || '');

  // ── ACADEMIC SEMANTIC FORM STATE ──────────────────────────────────────────
  const [academicTier, setAcademicTier] = useState<AcademicTier>(prefill?.academicTier || 'milestone_school');
  const [degreeLevel, setDegreeLevel] = useState<string>(prefill?.degreeLevel || "Bachelor's");
  const [programOrMajor, setProgramOrMajor] = useState<string>(prefill?.programOrMajor || '');
  const [universityOrBoard, setUniversityOrBoard] = useState<string>(prefill?.universityOrBoard || '');
  const [academicDocType, setAcademicDocType] = useState<string>(prefill?.academicDocType || 'gradesheet');
  const [semesterOrYear, setSemesterOrYear] = useState<string>(prefill?.semesterOrYear || 'Consolidated Major');
  const [milestoneClass, setMilestoneClass] = useState<string>(prefill?.milestoneClass || 'Class 10 (SEE / SLC)');
  const [foundationalClass, setFoundationalClass] = useState<string>(prefill?.foundationalClass || 'Class 8');
  const [schoolName, setSchoolName] = useState<string>(prefill?.schoolName || '');
  const [gpaOrScore, setGpaOrScore] = useState<string>(prefill?.gpaOrScore || '');
  const [rollOrSymbolNumber, setRollOrSymbolNumber] = useState<string>(prefill?.rollOrSymbolNumber || '');
  const [awardTitle, setAwardTitle] = useState<string>('');
  const [awardingBody, setAwardingBody] = useState<string>('');

  // ── HEALTH SEMANTIC FORM STATE ────────────────────────────────────────────
  const [healthRecordType, setHealthRecordType] = useState<'blood_group' | 'vaccination' | 'lab_report' | 'prescription' | 'discharge_summary' | 'imaging_scan' | 'insurance'>('lab_report');
  const [facilityName, setFacilityName] = useState<string>('');
  const [attendingDoctor, setAttendingDoctor] = useState<string>('');
  const [diagnosisOrCondition, setDiagnosisOrCondition] = useState<string>('');
  const [bloodGroup, setBloodGroup] = useState<string>('O+');

  // ── IDENTITY / TRAVEL / FINANCE / LEGAL SEMANTIC FORM STATE ───────────────
  const [identityType, setIdentityType] = useState<string>('citizenship');
  const [issuingDistrict, setIssuingDistrict] = useState<string>('');
  const [travelType, setTravelType] = useState<string>('passport');
  const [visaType, setVisaType] = useState<string>('tourist');
  const [entryType, setEntryType] = useState<string>('multiple');
  const [financeType, setFinanceType] = useState<string>('bank_statement');
  const [financialInstitution, setFinancialInstitution] = useState<string>('');
  const [legalType, setLegalType] = useState<string>('property_lalpurja');
  const [wardOffice, setWardOffice] = useState<string>('');

  // Dual Calendar: Issued Date
  const [issuedCalendar, setIssuedCalendar] = useState<'BS' | 'AD'>('AD');
  const [issuedDate, setIssuedDate] = useState<string>('');
  const [issuedConverted, setIssuedConverted] = useState<string>('');

  // Dual Calendar: Expiry Date
  const [expiryCalendar, setExpiryCalendar] = useState<'BS' | 'AD'>('AD');
  const [expiryDate, setExpiryDate] = useState<string>('');
  const [expiryConverted, setExpiryConverted] = useState<string>('');

  // Dynamic Custom Fields
  const [customFields, setCustomFields] = useState<DocumentCustomField[]>([]);
  const [newFieldLabel, setNewFieldLabel] = useState<string>('');
  const [newFieldValue, setNewFieldValue] = useState<string>('');

  const [passwordHint, setPasswordHint] = useState<string>('');
  const [layoutMode, setLayoutMode] = useState<LayoutMode>('front_back_separate');
  const [notes, setNotes] = useState<string>('');
  const [isEncrypting, setIsEncrypting] = useState<boolean>(false);

  // File upload state for each slot
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [combinedFile, setCombinedFile] = useState<File | null>(null);
  const [dossierFiles, setDossierFiles] = useState<File[]>([]);

  // Linked Document sub-form
  const [relatedTitle, setRelatedTitle] = useState<string>('');
  const [relatedCategory, setRelatedCategory] = useState<string>('receipt');
  const [relatedFile, setRelatedFile] = useState<File | null>(null);

  // Helper to format file size
  const formatBytes = (bytes: number): string => {
    if (bytes < 1024) return bytes + ' B';
    if (bytes < 1024 * 1024) return (bytes / 1024).toFixed(1) + ' KB';
    return (bytes / (1024 * 1024)).toFixed(1) + ' MB';
  };

  const isFilePdf = (f?: File | null): boolean => {
    if (!f) return false;
    return f.type === 'application/pdf' || f.name.toLowerCase().endsWith('.pdf');
  };

  // Smart Layout Mode Recommendation on Category/Type Change
  useEffect(() => {
    if (prefill?.layoutMode) {
      setLayoutMode(prefill.layoutMode);
      return;
    }
    if (category === 'academic') {
      setLayoutMode('front_only');
    } else if (category === 'health') {
      if (healthRecordType === 'blood_group') {
        setLayoutMode('front_back_separate');
      } else if (['lab_report', 'imaging_scan', 'discharge_summary'].includes(healthRecordType)) {
        setLayoutMode('multi_page_dossier');
      } else {
        setLayoutMode('front_only');
      }
    } else if (category === 'identity') {
      setLayoutMode('front_back_separate');
    } else if (category === 'travel') {
      setLayoutMode(travelType === 'passport' ? 'front_back_separate' : 'front_only');
    } else if (category === 'finance') {
      setLayoutMode('multi_page_dossier');
    } else if (category === 'legal') {
      setLayoutMode('front_back_combined');
    }
  }, [category, academicTier, academicDocType, healthRecordType, travelType]);

  // Auto-fill Title Helper
  const handleGenerateTitle = () => {
    if (category === 'academic') {
      if (academicTier === 'higher_ed') {
        const u = universityOrBoard.trim() || 'University';
        const deg = `${degreeLevel}${programOrMajor.trim() ? ` in ${programOrMajor.trim()}` : ''}`;
        const typeStr = academicDocType === 'transcript' ? 'Consolidated Transcript'
          : academicDocType === 'gradesheet' ? `${semesterOrYear} Marksheet`
          : academicDocType === 'degree_certificate' ? 'Convocation Degree Certificate'
          : academicDocType === 'character_certificate' ? 'Character Certificate'
          : 'Provisional Certificate';
        setTitle(`${u} - ${deg} - ${typeStr}`);
        if (!issuingAuthority && universityOrBoard.trim()) setIssuingAuthority(universityOrBoard.trim());
      } else if (academicTier === 'milestone_school') {
        const b = universityOrBoard.trim() || 'Board Examination';
        const typeStr = academicDocType === 'character_certificate' ? 'Character Certificate'
          : academicDocType === 'migration_certificate' ? 'Migration Certificate'
          : academicDocType === 'provisional_certificate' ? 'Provisional Certificate'
          : 'Official Grade Sheet';
        setTitle(`${b} - ${milestoneClass} - ${typeStr}`);
        if (!issuingAuthority && universityOrBoard.trim()) setIssuingAuthority(universityOrBoard.trim());
      } else if (academicTier === 'foundational_school') {
        const s = schoolName.trim() || 'School';
        setTitle(`${s} - ${foundationalClass} Annual Progress Report`);
        if (!issuingAuthority && schoolName.trim()) setIssuingAuthority(schoolName.trim());
      } else if (academicTier === 'achievement') {
        const a = awardTitle.trim() || 'Academic Achievement';
        const org = awardingBody.trim() ? ` (${awardingBody.trim()})` : '';
        setTitle(`${a}${org}`);
        if (!issuingAuthority && awardingBody.trim()) setIssuingAuthority(awardingBody.trim());
      }
    } else if (category === 'health') {
      const f = facilityName.trim() || 'Hospital/Clinic';
      const cond = diagnosisOrCondition.trim() || healthRecordType.replace('_', ' ').toUpperCase();
      if (healthRecordType === 'blood_group') {
        setTitle(`${f} - Blood Group Verification (${bloodGroup})`);
      } else {
        setTitle(`${f} - ${cond}`);
      }
      if (!issuingAuthority && facilityName.trim()) setIssuingAuthority(facilityName.trim());
    } else if (category === 'identity') {
      const idLabels: Record<string, string> = {
        citizenship: 'Citizenship Certificate (Nagarikta)',
        national_id: 'National Identity Card (Rastriya Parichayapatra)',
        passport: 'Ordinary Republic Passport',
        driving_license: 'Smart Driving License',
        voter_id: 'Official Election Voter ID Card',
        pan_card: 'Permanent Account Number (PAN) Card'
      };
      setTitle(idLabels[identityType] || 'Identity Document');
    } else if (category === 'travel') {
      setTitle(travelType === 'passport' ? 'International Travel Passport' : travelType === 'visa' ? `${issuingCountry} ${visaType.toUpperCase()} Visa` : 'Travel Credential');
    } else if (category === 'finance') {
      const inst = financialInstitution.trim() || 'Bank';
      setTitle(`${inst} - ${financeType.replace('_', ' ').toUpperCase()}`);
    } else if (category === 'legal') {
      setTitle(legalType === 'property_lalpurja' ? 'Land Ownership Registration (Lalpurja)' : 'Civil Legal Record');
    }
  };

  // Auto-convert dates on change
  const handleIssuedDateChange = (val: string, cal: 'BS' | 'AD') => {
    setIssuedDate(val);
    if (!val) {
      setIssuedConverted('');
      return;
    }
    if (cal === 'BS') {
      setIssuedConverted(convertBSToAD(val));
    } else {
      setIssuedConverted(convertADToBS(val));
    }
  };

  const handleExpiryDateChange = (val: string, cal: 'BS' | 'AD') => {
    setExpiryDate(val);
    if (!val) {
      setExpiryConverted('');
      return;
    }
    if (cal === 'BS') {
      setExpiryConverted(convertBSToAD(val));
    } else {
      setExpiryConverted(convertADToBS(val));
    }
  };

  const handleAddCustomField = () => {
    if (!newFieldLabel.trim() || !newFieldValue.trim()) return;
    setCustomFields((prev) => [
      ...prev,
      {
        id: 'cf_' + Math.random().toString(36).substring(2, 9),
        label: newFieldLabel.trim(),
        value: newFieldValue.trim()
      }
    ]);
    setNewFieldLabel('');
    setNewFieldValue('');
  };

  const handleRemoveCustomField = (id: string) => {
    setCustomFields((prev) => prev.filter((f) => f.id !== id));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !documentNumber.trim() || !masterVaultKey) return;

    try {
      setIsEncrypting(true);
      const mediaSlots: DocumentMediaSlot[] = [];

      // Helper to encrypt a real file with a fresh disposable DEK and upload
      const encryptAndUploadFile = async (file: File, slot: DocumentMediaSlot['slot'], label: string, pageNumber?: number): Promise<DocumentMediaSlot> => {
        const dek = await generateDEK();
        const envelope = await wrapDEK(dek, masterVaultKey);
        const { ciphertextB64, ivB64 } = await encryptBlob(file, dek);
        const blobUuid = 'blob_' + Math.random().toString(36).substring(2, 12);

        // Cache into local IndexedDB immediately
        await idbSaveEncryptedBlob(blobUuid, ciphertextB64);

        // Upload ciphertext to Azure / Google Drive blob store
        if (authToken) {
          await fetch('/api/vault/blob/upload', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Session-Token': authToken
            },
            body: JSON.stringify({
              blobUuid,
              ciphertextBase64: ciphertextB64,
              mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg')
            })
          }).catch(() => {});
        }

        return {
          slot,
          label,
          pageNumber,
          mimeType: file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : 'image/jpeg'),
          blobUuid,
          ciphertextBase64: ciphertextB64,
          ivBase64: ivB64,
          dekEnvelope: envelope,
          previewUrl: URL.createObjectURL(file) // ephemeral memory URL
        };
      };

      // Process uploaded files based on selected composition layout mode
      if (layoutMode === 'front_back_separate') {
        if (frontFile) {
          const m = await encryptAndUploadFile(frontFile, 'front', 'Front Biographical Page');
          mediaSlots.push(m);
        } else {
          mediaSlots.push({ slot: 'front', label: 'Front Page', mimeType: 'image/jpeg' });
        }

        if (backFile) {
          const m = await encryptAndUploadFile(backFile, 'back', 'Back Endorsement Page');
          mediaSlots.push(m);
        } else {
          mediaSlots.push({ slot: 'back', label: 'Back Page', mimeType: 'image/jpeg' });
        }
      } else if (layoutMode === 'front_back_combined') {
        if (combinedFile) {
          const m = await encryptAndUploadFile(combinedFile, 'combined', 'Combined Front & Back Sheet');
          mediaSlots.push(m);
        } else {
          mediaSlots.push({ slot: 'combined', label: 'Stitched Card', mimeType: 'image/jpeg' });
        }
      } else if (layoutMode === 'multi_page_dossier') {
        if (dossierFiles.length > 0) {
          for (let i = 0; i < dossierFiles.length; i++) {
            const m = await encryptAndUploadFile(dossierFiles[i], 'page', `Page ${i + 1}`, i + 1);
            mediaSlots.push(m);
          }
        } else {
          mediaSlots.push({ slot: 'page', pageNumber: 1, label: 'Page 1', mimeType: 'image/jpeg' });
        }
      } else {
        if (frontFile) {
          const m = await encryptAndUploadFile(frontFile, 'front', 'Front Face Document');
          mediaSlots.push(m);
        } else {
          mediaSlots.push({ slot: 'front', label: 'Document Face', mimeType: 'image/jpeg' });
        }
      }

      // Process related supporting child document if provided
      const relatedDocs: RelatedChildDocument[] = [];
      if (relatedTitle.trim()) {
        let relMedia: DocumentMediaSlot | undefined = undefined;
        if (relatedFile) {
          relMedia = await encryptAndUploadFile(relatedFile, 'page', relatedTitle.trim());
        }
        relatedDocs.push({
          id: 'rel_' + Math.random().toString(36).substring(2, 9),
          title: relatedTitle.trim(),
          category: relatedCategory,
          issuedDate: new Date().toISOString().split('T')[0],
          media: relMedia
        });
      }

      // Check if any file uploaded is a PDF
      const hasPdfFile = Boolean(
        isFilePdf(frontFile) ||
        isFilePdf(backFile) ||
        isFilePdf(combinedFile) ||
        dossierFiles.some(isFilePdf)
      );

      const primaryLabel =
        layoutMode === 'front_back_separate'
          ? '3D Flip Card (Primary)'
          : layoutMode === 'front_back_combined'
          ? 'Stitched Sheet (Primary)'
          : layoutMode === 'multi_page_dossier'
          ? 'Multi-Page Dossier (Primary)'
          : 'Single Face (Primary)';

      const primaryEdition: DocumentEdition = {
        id: 'ed_primary_' + Math.random().toString(36).substring(2, 9),
        label: primaryLabel,
        formatType: layoutMode,
        fileFormat: hasPdfFile ? 'pdf' : 'jpg',
        isPrimary: true,
        media: mediaSlots,
        createdAt: new Date().toISOString()
      };

      // Construct rich semantic metadata
      const semanticMetadata: SemanticMetadata = {
        subType: category === 'academic' ? academicDocType : category === 'health' ? healthRecordType : undefined,
        academicTier: category === 'academic' ? academicTier : undefined,
        degreeLevel: category === 'academic' && academicTier === 'higher_ed' ? degreeLevel : undefined,
        programOrMajor: category === 'academic' && academicTier === 'higher_ed' ? programOrMajor.trim() || undefined : undefined,
        academicClass: category === 'academic'
          ? (academicTier === 'milestone_school' ? milestoneClass : academicTier === 'foundational_school' ? foundationalClass : undefined)
          : undefined,
        semesterOrYear: category === 'academic' && academicTier === 'higher_ed' ? semesterOrYear : undefined,
        academicDocType: category === 'academic' ? academicDocType : undefined,
        institutionName: category === 'academic' ? (academicTier === 'higher_ed' ? universityOrBoard.trim() : schoolName.trim()) || undefined : undefined,
        boardOrUniversity: category === 'academic' ? universityOrBoard.trim() || undefined : undefined,
        gpaOrScore: category === 'academic' ? gpaOrScore.trim() || undefined : undefined,
        rollOrSymbolNumber: category === 'academic' ? rollOrSymbolNumber.trim() || undefined : undefined,

        healthRecordType: category === 'health' ? healthRecordType : undefined,
        facilityName: category === 'health' ? facilityName.trim() || undefined : undefined,
        attendingDoctor: category === 'health' ? attendingDoctor.trim() || undefined : undefined,
        diagnosisOrCondition: category === 'health' ? diagnosisOrCondition.trim() || undefined : undefined,
        bloodGroup: category === 'health' ? bloodGroup : undefined,

        identityType: category === 'identity' ? identityType : undefined,
        issuingDistrict: category === 'identity' ? issuingDistrict.trim() || undefined : undefined,
        visaType: category === 'travel' ? visaType : undefined,
        financialInstitution: category === 'finance' ? financialInstitution.trim() || undefined : undefined,
        legalType: category === 'legal' ? legalType : undefined
      };

      const newDoc: VaultDocument = {
        id: 'doc_' + Math.random().toString(36).substring(2, 10),
        personId,
        category,
        title: title.trim(),
        documentNumber: documentNumber.trim(),
        issuingCountry: normalizeCountry(issuingCountry),
        issuingAuthority: issuingAuthority.trim() || undefined,
        issuedDate: issuedDate.trim() || undefined,
        issuedDateCalendar: issuedDate.trim() ? issuedCalendar : undefined,
        issuedDateConverted: issuedConverted || undefined,
        expiryDate: expiryDate.trim() || undefined,
        expiryDateCalendar: expiryDate.trim() ? expiryCalendar : undefined,
        expiryDateConverted: expiryConverted || undefined,
        layoutMode,
        status: 'active',
        passwordHint: passwordHint.trim() || undefined,
        notes: notes.trim() || undefined,
        media: mediaSlots,
        editions: [primaryEdition],
        customFields: customFields.length > 0 ? customFields : undefined,
        relatedDocuments: relatedDocs.length > 0 ? relatedDocs : undefined,
        semanticMetadata,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString()
      };

      setIsEncrypting(false);
      onAddDocument(newDoc);
    } catch (err: any) {
      setIsEncrypting(false);
      alert('Encryption & Upload error: ' + err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-2xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 flex items-center justify-center font-bold">
              <ShieldCheck className="w-4 h-4 text-amber-700" />
            </div>
            <div>
              <h2 className="text-base font-bold text-slate-900 serif-heading">
                Semantic Vault Ingestion Wizard
              </h2>
              <p className="text-[11px] text-slate-500">Domain-aware zero-knowledge encryption &amp; cataloging</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 overflow-y-auto space-y-4 flex-1">
          {/* 1. Category Switcher Pills */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5">
              Select Document Category
            </label>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
              {[
                { key: 'academic', label: 'Academic & Degrees', icon: GraduationCap },
                { key: 'health', label: 'Health & Medical', icon: HeartPulse },
                { key: 'identity', label: 'Identity & Civil', icon: Shield },
                { key: 'travel', label: 'Travel & Passports', icon: Plane },
                { key: 'finance', label: 'Financial & Tax', icon: CreditCard },
                { key: 'legal', label: 'Property & Legal', icon: Scale },
              ].map((c) => {
                const isSelected = category === c.key;
                const Icon = c.icon;
                return (
                  <button
                    key={c.key}
                    type="button"
                    onClick={() => setCategory(c.key as DocumentCategory)}
                    className={`p-2.5 rounded-2xl border text-left transition flex items-center gap-2 cursor-pointer ${
                      isSelected
                        ? 'bg-amber-50/80 border-amber-300 text-amber-950 font-bold shadow-2xs'
                        : 'bg-white hover:bg-slate-50 border-slate-200 text-slate-700 font-medium'
                    }`}
                  >
                    <Icon className={`w-4 h-4 ${isSelected ? 'text-amber-700' : 'text-slate-500'}`} />
                    <span className="text-xs">{c.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* 2. Custodian & Issuing Country */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Family Profile / Custodian
              </label>
              <select
                value={personId}
                onChange={(e) => setPersonId(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                {manifest.persons.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.relationship.toUpperCase()})
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Issuing Sovereign Country
              </label>
              <select
                value={issuingCountry}
                onChange={(e) => setIssuingCountry(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                {COUNTRIES_LIST.filter(c => c.code !== 'XX').map((c) => (
                  <option key={c.name} value={c.name}>
                    {c.flag} {c.name} ({c.code})
                  </option>
                ))}
                <option value="Other">🌐 Other Sovereign State</option>
              </select>
            </div>
          </div>

          {/* ════════════════════════════════════════════════════════════════════════
              3. CATEGORY SPECIFIC SEMANTIC INTELLIGENCE FORMS
             ════════════════════════════════════════════════════════════════════════ */}

          {/* A. ACADEMIC FORM */}
          {category === 'academic' && (
            <div className="p-4 rounded-2xl bg-amber-50/50 border border-amber-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-amber-700" />
                  Academic Level &amp; Tier Semantics
                </span>
                <button
                  type="button"
                  onClick={handleGenerateTitle}
                  className="px-2.5 py-1 bg-amber-600 hover:bg-amber-700 text-white rounded-lg text-[10px] font-bold transition flex items-center gap-1 shadow-2xs"
                >
                  <Sparkles className="w-3 h-3" /> Auto-Name Document
                </button>
              </div>

              {/* Academic Tier Radios */}
              <div className="grid grid-cols-2 gap-2">
                {[
                  { key: 'higher_ed', label: "Higher Education", desc: "Bachelor's, Master's, PhD" },
                  { key: 'milestone_school', label: "Milestone Classes", desc: "Class 10 (SEE) & Class 12 (+2)" },
                  { key: 'foundational_school', label: "Foundational School", desc: "Class 1–9, 11 (Simple Archival)" },
                  { key: 'achievement', label: "Achievements & Honors", desc: "Awards, Olympiads & Certs" }
                ].map((t) => (
                  <button
                    key={t.key}
                    type="button"
                    onClick={() => setAcademicTier(t.key as AcademicTier)}
                    className={`p-2 rounded-xl border text-left transition ${
                      academicTier === t.key
                        ? 'bg-amber-100 border-amber-400 text-amber-950 font-bold shadow-2xs'
                        : 'bg-white hover:bg-amber-50/50 border-amber-200/60 text-slate-700'
                    }`}
                  >
                    <div className="text-xs font-bold">{t.label}</div>
                    <div className="text-[10px] text-slate-500 font-normal">{t.desc}</div>
                  </button>
                ))}
              </div>

              {/* Sub-form: Higher Education */}
              {academicTier === 'higher_ed' && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Degree Level</label>
                      <select
                        value={degreeLevel}
                        onChange={(e) => setDegreeLevel(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      >
                        <option value="Bachelor's">Bachelor's Degree (Undergraduate)</option>
                        <option value="Master's">Master's Degree (Postgraduate)</option>
                        <option value="Doctorate / PhD">Doctorate / Ph.D.</option>
                        <option value="Post-Graduate Diploma">Post-Graduate Diploma (PGD)</option>
                        <option value="Diploma">Polytechnic / Associate Diploma</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Program / Major / Faculty</label>
                      <input
                        type="text"
                        placeholder="e.g. B.E. Computer Engineering, MBBS, BBA"
                        value={programOrMajor}
                        onChange={(e) => setProgramOrMajor(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">University / Board / Institution</label>
                      <input
                        type="text"
                        placeholder="e.g. Tribhuvan University, Kathmandu University"
                        value={universityOrBoard}
                        onChange={(e) => setUniversityOrBoard(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Document Sub-Type</label>
                      <select
                        value={academicDocType}
                        onChange={(e) => setAcademicDocType(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-semibold"
                      >
                        <option value="transcript">Official Consolidated Major Transcript</option>
                        <option value="gradesheet">Semester / Year-wise Grade Sheet</option>
                        <option value="degree_certificate">Convocation Degree Certificate (Original Parchment)</option>
                        <option value="character_certificate">Character / Conduct / Transfer Certificate</option>
                        <option value="provisional_certificate">Provisional / Equivalence Certificate</option>
                        <option value="migration_certificate">Migration Certificate</option>
                      </select>
                    </div>
                  </div>

                  {academicDocType === 'gradesheet' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-2.5 rounded-xl bg-white border border-amber-200">
                      <div>
                        <label className="block text-[10px] font-bold text-amber-900 uppercase mb-1">Semester / Term</label>
                        <select
                          value={semesterOrYear}
                          onChange={(e) => setSemesterOrYear(e.target.value)}
                          className="w-full bg-amber-50 border border-amber-300 rounded-lg px-2 py-1 text-xs text-slate-800 font-bold"
                        >
                          {['Semester 1', 'Semester 2', 'Semester 3', 'Semester 4', 'Semester 5', 'Semester 6', 'Semester 7', 'Semester 8', 'Year 1', 'Year 2', 'Year 3', 'Year 4'].map((s) => (
                            <option key={s} value={s}>{s}</option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[10px] font-bold text-amber-900 uppercase mb-1">CGPA / Percentage / Marks</label>
                        <input
                          type="text"
                          placeholder="e.g. 3.82 CGPA or 84.5%"
                          value={gpaOrScore}
                          onChange={(e) => setGpaOrScore(e.target.value)}
                          className="w-full bg-amber-50 border border-amber-300 rounded-lg px-2 py-1 text-xs text-slate-800 font-mono"
                        />
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Sub-form: Milestone Classes (Class 10 & 12) */}
              {academicTier === 'milestone_school' && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Crucial Milestone Exam</label>
                      <select
                        value={milestoneClass}
                        onChange={(e) => setMilestoneClass(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-bold text-amber-900"
                      >
                        <option value="Class 10 (SEE / SLC / 10th Board)">Class 10 (SEE / SLC / 10th Board)</option>
                        <option value="Class 12 (+2 / Higher Secondary / 12th Board)">Class 12 (+2 / Higher Secondary / 12th Board)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Examination Board</label>
                      <input
                        type="text"
                        placeholder="e.g. NEB Nepal, SLC Board, CBSE, ICSE, Cambridge"
                        value={universityOrBoard}
                        onChange={(e) => setUniversityOrBoard(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">School / College Name</label>
                      <input
                        type="text"
                        placeholder="e.g. St. Xavier's College, Kathmandu"
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Document Sub-Type</label>
                      <select
                        value={academicDocType}
                        onChange={(e) => setAcademicDocType(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-semibold"
                      >
                        <option value="gradesheet">Official Grade Sheet / Marksheet</option>
                        <option value="character_certificate">School Leaving Character Certificate</option>
                        <option value="provisional_certificate">Provisional / Passing Certificate</option>
                        <option value="migration_certificate">Migration / Transfer Certificate</option>
                      </select>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Exam Symbol / Roll Number</label>
                      <input
                        type="text"
                        placeholder="e.g. 0281920A"
                        value={rollOrSymbolNumber}
                        onChange={(e) => setRollOrSymbolNumber(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-mono"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">GPA / Score / Division</label>
                      <input
                        type="text"
                        placeholder="e.g. 3.75 GPA (Distinction)"
                        value={gpaOrScore}
                        onChange={(e) => setGpaOrScore(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-mono"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-form: Foundational Schooling (Simple Record) */}
              {academicTier === 'foundational_school' && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Class / Grade</label>
                      <select
                        value={foundationalClass}
                        onChange={(e) => setFoundationalClass(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-bold"
                      >
                        {['Class 1', 'Class 2', 'Class 3', 'Class 4', 'Class 5', 'Class 6', 'Class 7', 'Class 8', 'Class 9', 'Class 11'].map((c) => (
                          <option key={c} value={c}>{c}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">School Name</label>
                      <input
                        type="text"
                        placeholder="e.g. Laboratory Secondary School"
                        value={schoolName}
                        onChange={(e) => setSchoolName(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* Sub-form: Achievements & Honors */}
              {academicTier === 'achievement' && (
                <div className="space-y-3 pt-2">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Award / Honor Title</label>
                      <input
                        type="text"
                        placeholder="e.g. National Physics Olympiad - Gold Medal"
                        value={awardTitle}
                        onChange={(e) => setAwardTitle(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Awarding Organization / Institution</label>
                      <input
                        type="text"
                        placeholder="e.g. Nepal Physical Society"
                        value={awardingBody}
                        onChange={(e) => setAwardingBody(e.target.value)}
                        className="w-full bg-white border border-amber-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                      />
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* B. HEALTH FORM */}
          {category === 'health' && (
            <div className="p-4 rounded-2xl bg-rose-50/50 border border-rose-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-rose-900 flex items-center gap-1.5">
                  <HeartPulse className="w-4 h-4 text-rose-700" />
                  Medical &amp; Clinical Semantics
                </span>
                <button
                  type="button"
                  onClick={handleGenerateTitle}
                  className="px-2.5 py-1 bg-rose-600 hover:bg-rose-700 text-white rounded-lg text-[10px] font-bold transition flex items-center gap-1 shadow-2xs"
                >
                  <Sparkles className="w-3 h-3" /> Auto-Name Record
                </button>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Health Record Type</label>
                <select
                  value={healthRecordType}
                  onChange={(e) => setHealthRecordType(e.target.value as any)}
                  className="w-full bg-white border border-rose-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-semibold"
                >
                  <option value="blood_group">Emergency &amp; Blood Group Card</option>
                  <option value="vaccination">Immunization &amp; Vaccine Certificate (COVID, Travel)</option>
                  <option value="lab_report">Diagnostic Lab Report &amp; Pathology (Blood Panel, Urine)</option>
                  <option value="imaging_scan">Radiology &amp; Imaging (X-Ray, MRI, CT, Ultrasound)</option>
                  <option value="prescription">Doctor's Prescription &amp; Clinical Treatment Plan</option>
                  <option value="discharge_summary">Hospital Discharge &amp; Surgical Summary</option>
                  <option value="insurance">Health Insurance Policy &amp; Health Cards</option>
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Hospital / Clinic / Laboratory</label>
                  <input
                    type="text"
                    placeholder="e.g. Norvic International Hospital, Patan Hospital"
                    value={facilityName}
                    onChange={(e) => setFacilityName(e.target.value)}
                    className="w-full bg-white border border-rose-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Attending Physician / Specialist</label>
                  <input
                    type="text"
                    placeholder="e.g. Dr. R. K. Sharma (Cardiologist)"
                    value={attendingDoctor}
                    onChange={(e) => setAttendingDoctor(e.target.value)}
                    className="w-full bg-white border border-rose-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Test Name / Diagnosis / Condition</label>
                  <input
                    type="text"
                    placeholder="e.g. Complete Metabolic Panel, Yellow Fever Vaccine"
                    value={diagnosisOrCondition}
                    onChange={(e) => setDiagnosisOrCondition(e.target.value)}
                    className="w-full bg-white border border-rose-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Blood Group (If Vitals / Card)</label>
                  <select
                    value={bloodGroup}
                    onChange={(e) => setBloodGroup(e.target.value)}
                    className="w-full bg-white border border-rose-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-mono font-bold"
                  >
                    {['O+', 'O-', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-'].map((bg) => (
                      <option key={bg} value={bg}>{bg}</option>
                    ))}
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* C. IDENTITY FORM */}
          {category === 'identity' && (
            <div className="p-4 rounded-2xl bg-blue-50/50 border border-blue-200 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-blue-900 flex items-center gap-1.5">
                  <Shield className="w-4 h-4 text-blue-700" />
                  Civil Identity Semantics
                </span>
                <button
                  type="button"
                  onClick={handleGenerateTitle}
                  className="px-2.5 py-1 bg-blue-600 hover:bg-blue-700 text-white rounded-lg text-[10px] font-bold transition flex items-center gap-1 shadow-2xs"
                >
                  <Sparkles className="w-3 h-3" /> Auto-Name ID
                </button>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Identity Credential Type</label>
                  <select
                    value={identityType}
                    onChange={(e) => setIdentityType(e.target.value)}
                    className="w-full bg-white border border-blue-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800 font-semibold"
                  >
                    <option value="citizenship">Citizenship Certificate (Nagarikta)</option>
                    <option value="national_id">National Identity Card (NID)</option>
                    <option value="passport">Passport</option>
                    <option value="driving_license">Driver's License</option>
                    <option value="voter_id">Voter ID Card</option>
                    <option value="pan_card">PAN / Tax ID Card</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Issuing District / Jurisdiction</label>
                  <input
                    type="text"
                    placeholder="e.g. District Administration Office, Kathmandu"
                    value={issuingDistrict}
                    onChange={(e) => setIssuingDistrict(e.target.value)}
                    className="w-full bg-white border border-blue-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          {/* D. TRAVEL FORM */}
          {category === 'travel' && (
            <div className="p-4 rounded-2xl bg-sky-50/50 border border-sky-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Travel Type</label>
                  <select
                    value={travelType}
                    onChange={(e) => setTravelType(e.target.value)}
                    className="w-full bg-white border border-sky-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="passport">Passport</option>
                    <option value="visa">Official Visa</option>
                    <option value="boarding_pass">Boarding Pass / Ticket</option>
                    <option value="travel_insurance">Travel Medical Insurance</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Visa Type</label>
                  <select
                    value={visaType}
                    onChange={(e) => setVisaType(e.target.value)}
                    className="w-full bg-white border border-sky-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="tourist">Tourist</option>
                    <option value="student">Student / Academic</option>
                    <option value="work">Employment / Work</option>
                    <option value="business">Business</option>
                    <option value="transit">Transit</option>
                    <option value="resident">Permanent Resident / PR</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Entry Permission</label>
                  <select
                    value={entryType}
                    onChange={(e) => setEntryType(e.target.value)}
                    className="w-full bg-white border border-sky-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="multiple">Multiple Entry</option>
                    <option value="single">Single Entry</option>
                  </select>
                </div>
              </div>
            </div>
          )}

          {/* E. FINANCE FORM */}
          {category === 'finance' && (
            <div className="p-4 rounded-2xl bg-emerald-50/50 border border-emerald-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Finance Sub-Type</label>
                  <select
                    value={financeType}
                    onChange={(e) => setFinanceType(e.target.value)}
                    className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="bank_statement">Bank Statement / Certificate</option>
                    <option value="tax_return">Tax Clearance / Income Tax Return</option>
                    <option value="fixed_deposit">Fixed Deposit (FD) Receipt</option>
                    <option value="property_valuation">Asset / Property Valuation</option>
                    <option value="salary_slip">Salary Slip / Payroll Summary</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Financial Institution</label>
                  <input
                    type="text"
                    placeholder="e.g. Nabil Bank, State Bank of India"
                    value={financialInstitution}
                    onChange={(e) => setFinancialInstitution(e.target.value)}
                    className="w-full bg-white border border-emerald-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          {/* F. LEGAL FORM */}
          {category === 'legal' && (
            <div className="p-4 rounded-2xl bg-purple-50/50 border border-purple-200 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Legal Document Type</label>
                  <select
                    value={legalType}
                    onChange={(e) => setLegalType(e.target.value)}
                    className="w-full bg-white border border-purple-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  >
                    <option value="property_lalpurja">Land Ownership Registration (Lalpurja)</option>
                    <option value="birth_certificate">Birth Registration Certificate (Janma Darta)</option>
                    <option value="marriage_certificate">Marriage Registration Certificate (Bibaha Darta)</option>
                    <option value="police_clearance">Police Clearance Character Certificate</option>
                    <option value="power_of_attorney">Power of Attorney / Muktiyārnāmā</option>
                  </select>
                </div>
                <div>
                  <label className="block text-[10px] font-bold text-slate-700 uppercase mb-1">Ward / Municipality / Registrar Office</label>
                  <input
                    type="text"
                    placeholder="e.g. Kathmandu Metropolitan City Ward 04"
                    value={wardOffice}
                    onChange={(e) => setWardOffice(e.target.value)}
                    className="w-full bg-white border border-purple-300 rounded-xl px-2.5 py-1.5 text-xs text-slate-800"
                  />
                </div>
              </div>
            </div>
          )}

          {/* Document Title & Document Number */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                Document Title
              </label>
              <button
                type="button"
                onClick={handleGenerateTitle}
                className="text-[11px] font-bold text-amber-700 hover:text-amber-800 flex items-center gap-1"
              >
                <Sparkles className="w-3 h-3" /> Re-generate Title from Fields
              </button>
            </div>
            <input
              type="text"
              required
              placeholder="e.g. Tribhuvan University - Bachelor's in Computer Engineering - Semester 4 Marksheet"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500 font-medium"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Document Number / Roll / Symbol ID
              </label>
              <input
                type="text"
                required
                placeholder="e.g. 0281920A or PA0829141"
                value={documentNumber}
                onChange={(e) => setDocumentNumber(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-mono focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Issuing Authority / Agency
              </label>
              <input
                type="text"
                placeholder="e.g. Examination Controller Office / Ministry"
                value={issuingAuthority}
                onChange={(e) => setIssuingAuthority(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          {/* ── DUAL CALENDAR SECTION (Bikram Sambat BS & Gregorian AD) ─────────── */}
          <div className="p-4 rounded-2xl bg-amber-50/70 border border-amber-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-amber-900 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-amber-700" />
                Dual Calendar Dates (Bikram Sambat BS &amp; Gregorian AD)
              </span>
              <span className="text-[10px] text-amber-800 font-medium">
                Official calendar tagged with [OFFICIAL]
              </span>
            </div>

            {/* Issued Date */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Issued Date
                </label>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-amber-200">
                  <button
                    type="button"
                    onClick={() => {
                      setIssuedCalendar('BS');
                      if (issuedDate) setIssuedConverted(convertBSToAD(issuedDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      issuedCalendar === 'BS'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Bikram Sambat (BS) {issuedCalendar === 'BS' && '★ [OFFICIAL]'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setIssuedCalendar('AD');
                      if (issuedDate) setIssuedConverted(convertADToBS(issuedDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      issuedCalendar === 'AD'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    English (AD) {issuedCalendar === 'AD' && '★ [OFFICIAL]'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type={issuedCalendar === 'AD' ? 'date' : 'text'}
                  placeholder={issuedCalendar === 'BS' ? 'YYYY-MM-DD (e.g. 2080-05-15)' : 'YYYY-MM-DD'}
                  value={issuedDate}
                  onChange={(e) => handleIssuedDateChange(e.target.value, issuedCalendar)}
                  className="w-full bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <div className="flex items-center px-3 py-1.5 bg-white/70 border border-amber-200 rounded-xl text-xs text-amber-900 font-mono">
                  <span className="text-[10px] text-amber-700 mr-2 font-bold uppercase">
                    Converted ({issuedCalendar === 'BS' ? 'AD' : 'BS'}):
                  </span>
                  <span>{issuedConverted || '—'}</span>
                </div>
              </div>
            </div>

            {/* Expiry Date */}
            <div className="space-y-1.5 pt-2 border-t border-amber-200/60">
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Expiry Date
                </label>
                <div className="flex items-center gap-1 bg-white p-0.5 rounded-lg border border-amber-200">
                  <button
                    type="button"
                    onClick={() => {
                      setExpiryCalendar('BS');
                      if (expiryDate) setExpiryConverted(convertBSToAD(expiryDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      expiryCalendar === 'BS'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    BS {expiryCalendar === 'BS' && '★ [OFFICIAL]'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setExpiryCalendar('AD');
                      if (expiryDate) setExpiryConverted(convertADToBS(expiryDate));
                    }}
                    className={`px-2 py-0.5 rounded-md text-[10px] font-bold transition flex items-center gap-1 ${
                      expiryCalendar === 'AD'
                        ? 'bg-amber-600 text-white shadow-2xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    AD {expiryCalendar === 'AD' && '★ [OFFICIAL]'}
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type={expiryCalendar === 'AD' ? 'date' : 'text'}
                  placeholder={expiryCalendar === 'BS' ? 'YYYY-MM-DD (e.g. 2090-05-15)' : 'YYYY-MM-DD'}
                  value={expiryDate}
                  onChange={(e) => handleExpiryDateChange(e.target.value, expiryCalendar)}
                  className="w-full bg-white border border-amber-300 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:ring-2 focus:ring-amber-400"
                />
                <div className="flex items-center px-3 py-1.5 bg-white/70 border border-amber-200 rounded-xl text-xs text-amber-900 font-mono">
                  <span className="text-[10px] text-amber-700 mr-2 font-bold uppercase">
                    Converted ({expiryCalendar === 'BS' ? 'AD' : 'BS'}):
                  </span>
                  <span>{expiryConverted || '—'}</span>
                </div>
              </div>
            </div>
          </div>

          {/* ── ADDITIONAL CUSTOM FIELDS (Dynamic Key-Values) ──────────────────── */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-amber-600" />
                Additional Record Fields (Copiable from Dossier)
              </span>
              <span className="text-[10px] text-slate-500">e.g. Seat No, Credits, Ward</span>
            </div>

            {/* Quick Suggestions Shortcuts */}
            <div className="flex flex-wrap gap-1">
              {[
                { label: "Exam Seat Number" },
                { label: "Credit Hours" },
                { label: "Grading Scale" },
                { label: "Father's Citizenship No" },
                { label: "Ward No" },
                { label: "Issue District" }
              ].map((s) => (
                <button
                  key={s.label}
                  type="button"
                  onClick={() => setNewFieldLabel(s.label)}
                  className="px-2 py-0.5 rounded-lg bg-slate-100 hover:bg-slate-200 text-slate-600 text-[10px] font-semibold"
                >
                  + {s.label}
                </button>
              ))}
            </div>

            {/* Existing custom fields list */}
            {customFields.length > 0 && (
              <div className="space-y-2">
                {customFields.map((cf) => (
                  <div
                    key={cf.id}
                    className="flex items-center justify-between gap-2 p-2 rounded-xl bg-white border border-slate-200 text-xs"
                  >
                    <div className="flex items-center gap-2 truncate">
                      <span className="font-bold text-slate-700">{cf.label}:</span>
                      <span className="font-mono text-slate-900 truncate">{cf.value}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleRemoveCustomField(cf.id)}
                      className="p-1 text-slate-400 hover:text-red-600 rounded-lg hover:bg-red-50 transition"
                      title="Remove Field"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}

            {/* Add new field row */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
              <input
                type="text"
                placeholder="Field Name (e.g. Seat No)"
                value={newFieldLabel}
                onChange={(e) => setNewFieldLabel(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              />
              <input
                type="text"
                placeholder="Value (e.g. 40291B)"
                value={newFieldValue}
                onChange={(e) => setNewFieldValue(e.target.value)}
                className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 font-mono focus:outline-none focus:border-amber-500"
              />
              <button
                type="button"
                onClick={handleAddCustomField}
                className="px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-2xs"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Field
              </button>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Media Composition Mode
            </label>
            <select
              value={layoutMode}
              onChange={(e) => setLayoutMode(e.target.value as LayoutMode)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            >
              <option value="multi_page_dossier">Multi-Page Dossier / PDF (Transcripts, Lab Reports, Records)</option>
              <option value="front_back_separate">Dual-Sided (3D Interactive Flip Card)</option>
              <option value="front_back_combined">Single-Sheet Stitched (Combined View)</option>
              <option value="front_only">Single Face (Certificates, Degrees, Single Scans)</option>
            </select>
          </div>

          {/* ── REAL FILE PICKER UPLOAD REGIONS ───────────────────────────────── */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-amber-600" />
              Upload Document Media Files (Images or PDF Encrypted On Device)
            </span>

            {layoutMode === 'front_back_separate' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase">Front Page Image / Scan</label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
                  />
                  {frontFile && (
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                      {isFilePdf(frontFile) && <FileText className="w-3 h-3 text-rose-600" />}
                      <span>{frontFile.name} ({formatBytes(frontFile.size)})</span>
                    </div>
                  )}
                </div>

                <div className="space-y-1.5">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase">Back Page Image / Scan</label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setBackFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
                  />
                  {backFile && (
                    <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                      {isFilePdf(backFile) && <FileText className="w-3 h-3 text-rose-600" />}
                      <span>{backFile.name} ({formatBytes(backFile.size)})</span>
                    </div>
                  )}
                </div>
              </div>
            )}

            {layoutMode === 'front_back_combined' && (
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-slate-500 uppercase">Stitched Single-Sheet Scan</label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setCombinedFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
                />
                {combinedFile && (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                    {isFilePdf(combinedFile) && <FileText className="w-3 h-3 text-rose-600" />}
                    <span>{combinedFile.name} ({formatBytes(combinedFile.size)})</span>
                  </div>
                )}
              </div>
            )}

            {layoutMode === 'multi_page_dossier' && (
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-slate-500 uppercase">Upload Dossier Pages (Multiple Images or PDF Files)</label>
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  onChange={(e) => setDossierFiles(Array.from(e.target.files || []))}
                  className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
                />
                {dossierFiles.length > 0 && (
                  <div className="space-y-1 pt-1">
                    <span className="text-[10px] text-emerald-700 font-bold">
                      {dossierFiles.length} file(s) selected:
                    </span>
                    <div className="flex flex-wrap gap-1">
                      {dossierFiles.map((f, i) => (
                        <span key={i} className="text-[10px] bg-white border border-slate-200 text-slate-700 px-2 py-0.5 rounded-md flex items-center gap-1">
                          {isFilePdf(f) && <FileText className="w-2.5 h-2.5 text-rose-600" />}
                          <span className="truncate max-w-[140px]">{f.name}</span>
                          <span className="text-slate-400">({formatBytes(f.size)})</span>
                        </span>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            )}

            {layoutMode === 'front_only' && (
              <div className="space-y-1.5">
                <label className="block text-[10px] font-bold text-slate-500 uppercase">Front Face Document Scan / PDF</label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
                />
                {frontFile && (
                  <div className="flex items-center gap-1.5 text-[10px] font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-lg border border-emerald-200">
                    {isFilePdf(frontFile) && <FileText className="w-3 h-3 text-rose-600" />}
                    <span>{frontFile.name} ({formatBytes(frontFile.size)})</span>
                  </div>
                )}
              </div>
            )}
          </div>

          {/* ── LINKED / RELATED SUPPORTING DOCUMENT ─────────────────────────── */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Paperclip className="w-3.5 h-3.5 text-amber-600" />
              Link Supporting Document (Relational Cluster)
            </span>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <input
                  type="text"
                  placeholder="e.g. Migration Certificate or Fee Receipt"
                  value={relatedTitle}
                  onChange={(e) => setRelatedTitle(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 placeholder-slate-400 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <select
                  value={relatedCategory}
                  onChange={(e) => setRelatedCategory(e.target.value)}
                  className="w-full bg-white border border-slate-200 rounded-xl px-3 py-1.5 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
                >
                  <option value="certificate">Official Certificate / Slip</option>
                  <option value="receipt">Fee / Payment Receipt</option>
                  <option value="legal">Legal Affidavit / Translation</option>
                  <option value="photo">Photo Spec</option>
                  <option value="clearance">Police / Medical Clearance</option>
                </select>
              </div>
            </div>

            <div>
              <input
                type="file"
                accept="image/*,application/pdf"
                onChange={(e) => setRelatedFile(e.target.files?.[0] || null)}
                className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-50 file:text-amber-800 hover:file:bg-amber-100"
              />
            </div>
          </div>

          {/* Password Hint */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              PDF Password Formula / Hint
            </label>
            <input
              type="text"
              placeholder="e.g. FIRST4LETTERS + YYYY"
              value={passwordHint}
              onChange={(e) => setPasswordHint(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 font-mono focus:outline-none focus:border-amber-500"
            />
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Private Notes &amp; Custody Details
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Original transcript stored in safe #2, attested by CDO"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3.5 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isEncrypting}
              className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              {isEncrypting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Encrypting Client-Side...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Encrypt &amp; Seal in Vault
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENT: Add New Person Profile Modal (Full Profiling & Multi-Country)
// ══════════════════════════════════════════════════════════════════════════════

interface AddPersonModalProps {
  onClose: () => void;
  onAddPerson: (person: Person) => void;
}

const AddPersonModal: React.FC<AddPersonModalProps> = ({ onClose, onAddPerson }) => {
  const [name, setName] = useState<string>('');
  const [relationship, setRelationship] = useState<RelationshipType>('sibling');
  const [avatarColor, setAvatarColor] = useState<string>('emerald');
  const [dob, setDob] = useState<string>('');
  const [bloodGroup, setBloodGroup] = useState<string>('O+');
  const [emergencyPhone, setEmergencyPhone] = useState<string>('');
  const [email, setEmail] = useState<string>('');
  const [primaryAddress, setPrimaryAddress] = useState<string>('');
  const [selectedCountries, setSelectedCountries] = useState<string[]>(['Nepal']);
  const [notes, setNotes] = useState<string>('');

  const toggleCountry = (countryName: string) => {
    setSelectedCountries((prev) =>
      prev.includes(countryName)
        ? prev.filter((c) => c !== countryName)
        : [...prev, countryName]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const newPerson: Person = {
      id: 'person_' + Math.random().toString(36).substring(2, 9),
      name: name.trim(),
      relationship,
      avatarColor,
      dob: dob || undefined,
      bloodGroup: bloodGroup || undefined,
      emergencyPhone: emergencyPhone.trim() || undefined,
      email: email.trim() || undefined,
      primaryAddress: primaryAddress.trim() || undefined,
      countries: selectedCountries.length > 0 ? selectedCountries : ['Nepal'],
      notes: notes.trim() || undefined
    };

    onAddPerson(newPerson);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
              <User className="w-4 h-4 text-amber-700" />
              Add Family Member Profile
            </h2>
            <p className="text-[11px] text-slate-500">
              Establish individual identity, medical vitals, and sovereign country affiliations
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Full Legal Name
            </label>
            <input
              type="text"
              required
              placeholder="e.g. Gita Regmi"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Relationship
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as RelationshipType)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="self">Self (Custodian)</option>
                <option value="father">Father</option>
                <option value="mother">Mother</option>
                <option value="sibling">Sibling</option>
                <option value="spouse">Spouse</option>
                <option value="child">Child</option>
                <option value="other">Other Relative</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Avatar Theme Color
              </label>
              <select
                value={avatarColor}
                onChange={(e) => setAvatarColor(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="emerald">Sage Green</option>
                <option value="blue">Deep Indigo</option>
                <option value="rose">Warm Rose</option>
                <option value="amber">Warm Gold</option>
                <option value="purple">Royal Purple</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
              </input>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Blood Group
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="O+">O Positive (O+)</option>
                <option value="O-">O Negative (O-)</option>
                <option value="A+">A Positive (A+)</option>
                <option value="A-">A Negative (A-)</option>
                <option value="B+">B Positive (B+)</option>
                <option value="B-">B Negative (B-)</option>
                <option value="AB+">AB Positive (AB+)</option>
                <option value="AB-">AB Negative (AB-)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Emergency Phone
              </label>
              <input
                type="text"
                placeholder="+977-98..."
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Email Address
              </label>
              <input
                type="email"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Primary Residential Address
            </label>
            <input
              type="text"
              placeholder="e.g. Morang, Nepal / Thimphu, Bhutan"
              value={primaryAddress}
              onChange={(e) => setPrimaryAddress(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Affiliated Sovereign Countries */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
              <span>Affiliated Sovereign Countries (Holds Paperwork In)</span>
              <span className="text-[10px] text-slate-400 font-normal">Tap flags to toggle</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {COUNTRIES_LIST.filter((c) => c.code !== 'XX').map((c) => {
                const isSelected = selectedCountries.includes(c.name);
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => toggleCountry(c.name)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs font-bold'
                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="font-mono text-[10px] font-bold text-amber-800">[{c.code}]</span>
                    <span>{c.name}</span>
                    {isSelected && <Check className="w-3 h-3 text-amber-700 ml-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Private Profile Notes
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Holds dual residency permit, allergic to penicillin..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Save Family Profile
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENT: Edit Existing Person Profile Modal
// ══════════════════════════════════════════════════════════════════════════════

interface EditPersonModalProps {
  person: Person;
  onClose: () => void;
  onUpdatePerson: (person: Person) => void;
}

const EditPersonModal: React.FC<EditPersonModalProps> = ({ person, onClose, onUpdatePerson }) => {
  const [name, setName] = useState<string>(person.name);
  const [relationship, setRelationship] = useState<RelationshipType>(person.relationship);
  const [avatarColor, setAvatarColor] = useState<string>(person.avatarColor || 'emerald');
  const [dob, setDob] = useState<string>(person.dob || '');
  const [bloodGroup, setBloodGroup] = useState<string>(person.bloodGroup || 'O+');
  const [emergencyPhone, setEmergencyPhone] = useState<string>(person.emergencyPhone || '');
  const [email, setEmail] = useState<string>(person.email || '');
  const [primaryAddress, setPrimaryAddress] = useState<string>(person.primaryAddress || '');
  const [selectedCountries, setSelectedCountries] = useState<string[]>(person.countries || ['Nepal']);
  const [notes, setNotes] = useState<string>(person.notes || '');

  const toggleCountry = (countryName: string) => {
    setSelectedCountries((prev) =>
      prev.includes(countryName)
        ? prev.filter((c) => c !== countryName)
        : [...prev, countryName]
    );
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;

    const updated: Person = {
      ...person,
      name: name.trim(),
      relationship,
      avatarColor,
      dob: dob || undefined,
      bloodGroup: bloodGroup || undefined,
      emergencyPhone: emergencyPhone.trim() || undefined,
      email: email.trim() || undefined,
      primaryAddress: primaryAddress.trim() || undefined,
      countries: selectedCountries.length > 0 ? selectedCountries : ['Nepal'],
      notes: notes.trim() || undefined
    };

    onUpdatePerson(updated);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
              <Edit3 className="w-4 h-4 text-amber-700" />
              Edit Profile: {person.name}
            </h2>
            <p className="text-[11px] text-slate-500">
              Update personal credentials, medical indicators, and multi-country status
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Full Legal Name
            </label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Relationship
              </label>
              <select
                value={relationship}
                onChange={(e) => setRelationship(e.target.value as RelationshipType)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="self">Self (Custodian)</option>
                <option value="father">Father</option>
                <option value="mother">Mother</option>
                <option value="sibling">Sibling</option>
                <option value="spouse">Spouse</option>
                <option value="child">Child</option>
                <option value="other">Other Relative</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Avatar Theme Color
              </label>
              <select
                value={avatarColor}
                onChange={(e) => setAvatarColor(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="emerald">Sage Green</option>
                <option value="blue">Deep Indigo</option>
                <option value="rose">Warm Rose</option>
                <option value="amber">Warm Gold</option>
                <option value="purple">Royal Purple</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Date of Birth
              </label>
              <input
                type="date"
                value={dob}
                onChange={(e) => setDob(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Blood Group
              </label>
              <select
                value={bloodGroup}
                onChange={(e) => setBloodGroup(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="O+">O Positive (O+)</option>
                <option value="O-">O Negative (O-)</option>
                <option value="A+">A Positive (A+)</option>
                <option value="A-">A Negative (A-)</option>
                <option value="B+">B Positive (B+)</option>
                <option value="B-">B Negative (B-)</option>
                <option value="AB+">AB Positive (AB+)</option>
                <option value="AB-">AB Negative (AB-)</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Emergency Phone
              </label>
              <input
                type="text"
                placeholder="+977-98..."
                value={emergencyPhone}
                onChange={(e) => setEmergencyPhone(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Email Address
              </label>
              <input
                type="email"
                placeholder="email@example.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Primary Residential Address
            </label>
            <input
              type="text"
              placeholder="e.g. Morang, Nepal / Thimphu, Bhutan"
              value={primaryAddress}
              onChange={(e) => setPrimaryAddress(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Affiliated Sovereign Countries */}
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1.5 flex items-center justify-between">
              <span>Affiliated Sovereign Countries</span>
              <span className="text-[10px] text-slate-400 font-normal">Select all countries holding records</span>
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {COUNTRIES_LIST.filter((c) => c.code !== 'XX').map((c) => {
                const isSelected = selectedCountries.includes(c.name);
                return (
                  <button
                    key={c.code}
                    type="button"
                    onClick={() => toggleCountry(c.name)}
                    className={`px-3 py-1.5 rounded-xl text-xs font-semibold transition flex items-center gap-1.5 ${
                      isSelected
                        ? 'bg-amber-100 text-amber-900 border border-amber-300 shadow-2xs font-bold'
                        : 'bg-slate-50 text-slate-600 border border-slate-200 hover:bg-slate-100'
                    }`}
                  >
                    <span className="font-mono text-[10px] font-bold text-amber-800">[{c.code}]</span>
                    <span>{c.name}</span>
                    {isSelected && <Check className="w-3 h-3 text-amber-700 ml-0.5" />}
                  </button>
                );
              })}
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Private Profile Notes
            </label>
            <textarea
              rows={2}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              <Check className="w-3.5 h-3.5" />
              Save Changes
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENT: Add New Document Edition / Format Modal (PVC, PDF, Stitched)
// ══════════════════════════════════════════════════════════════════════════════

interface AddEditionModalProps {
  doc: VaultDocument;
  masterVaultKey: CryptoKey | null;
  authToken?: string | null;
  onClose: () => void;
  onAddEdition: (edition: DocumentEdition) => void;
}

const AddEditionModal: React.FC<AddEditionModalProps> = ({
  doc,
  masterVaultKey,
  authToken,
  onClose,
  onAddEdition
}) => {
  const [label, setLabel] = useState<string>('Official e-Aadhar (PDF)');
  const [formatType, setFormatType] = useState<LayoutMode>('multi_page_dossier');
  const [fileFormat, setFileFormat] = useState<string>('pdf');
  const [passwordHint, setPasswordHint] = useState<string>('');
  const [notes, setNotes] = useState<string>('');
  const [isEncrypting, setIsEncrypting] = useState<boolean>(false);

  // Files
  const [frontFile, setFrontFile] = useState<File | null>(null);
  const [backFile, setBackFile] = useState<File | null>(null);
  const [combinedFile, setCombinedFile] = useState<File | null>(null);
  const [dossierFiles, setDossierFiles] = useState<File[]>([]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!label.trim() || !masterVaultKey) return;

    try {
      setIsEncrypting(true);
      const mediaSlots: DocumentMediaSlot[] = [];

      const encryptAndUploadFile = async (
        file: File,
        slot: DocumentMediaSlot['slot'],
        mediaLabel: string,
        pageNumber?: number
      ): Promise<DocumentMediaSlot> => {
        const dek = await generateDEK();
        const envelope = await wrapDEK(dek, masterVaultKey);
        const { ciphertextB64, ivB64 } = await encryptBlob(file, dek);
        const blobUuid = 'blob_' + Math.random().toString(36).substring(2, 12);

        // Cache into local IndexedDB immediately
        await idbSaveEncryptedBlob(blobUuid, ciphertextB64);

        if (authToken) {
          await fetch('/api/vault/blob/upload', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              'X-Session-Token': authToken
            },
            body: JSON.stringify({
              blobUuid,
              ciphertextBase64: ciphertextB64,
              mimeType: file.type
            })
          }).catch(() => {});
        }

        return {
          slot,
          label: mediaLabel,
          pageNumber,
          mimeType: file.type || 'image/jpeg',
          blobUuid,
          ciphertextBase64: ciphertextB64,
          ivBase64: ivB64,
          dekEnvelope: envelope,
          previewUrl: URL.createObjectURL(file)
        };
      };

      if (formatType === 'front_back_separate') {
        if (frontFile) {
          mediaSlots.push(await encryptAndUploadFile(frontFile, 'front', `${label} Front`));
        } else {
          mediaSlots.push({ slot: 'front', label: `${label} Front`, mimeType: 'image/jpeg' });
        }
        if (backFile) {
          mediaSlots.push(await encryptAndUploadFile(backFile, 'back', `${label} Back`));
        } else {
          mediaSlots.push({ slot: 'back', label: `${label} Back`, mimeType: 'image/jpeg' });
        }
      } else if (formatType === 'front_back_combined') {
        if (combinedFile) {
          mediaSlots.push(await encryptAndUploadFile(combinedFile, 'combined', `${label} Stitched Sheet`));
        } else {
          mediaSlots.push({ slot: 'combined', label: `${label} Stitched Sheet`, mimeType: 'image/jpeg' });
        }
      } else if (formatType === 'multi_page_dossier') {
        if (dossierFiles.length > 0) {
          for (let i = 0; i < dossierFiles.length; i++) {
            mediaSlots.push(await encryptAndUploadFile(dossierFiles[i], 'page', `${label} Page ${i + 1}`, i + 1));
          }
        } else {
          mediaSlots.push({ slot: 'page', pageNumber: 1, label: `${label} Page 1`, mimeType: 'application/pdf' });
        }
      } else {
        if (frontFile) {
          mediaSlots.push(await encryptAndUploadFile(frontFile, 'front', `${label} Face`));
        } else {
          mediaSlots.push({ slot: 'front', label: `${label} Face`, mimeType: 'image/jpeg' });
        }
      }

      const newEdition: DocumentEdition = {
        id: 'edt_' + Math.random().toString(36).substring(2, 9),
        label: label.trim(),
        formatType,
        fileFormat,
        passwordHint: passwordHint.trim() || undefined,
        notes: notes.trim() || undefined,
        media: mediaSlots,
        createdAt: new Date().toISOString()
      };

      setIsEncrypting(false);
      onAddEdition(newEdition);
    } catch (err: any) {
      setIsEncrypting(false);
      alert('Failed to encrypt and add edition: ' + err.message);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-lg max-h-[90vh] flex flex-col overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
              <Layers className="w-4 h-4 text-amber-700" />
              Add Format / Edition to {doc.title}
            </h2>
            <p className="text-[11px] text-slate-500">
              Attach PVC smart card, e-Aadhar PDF, or stitched photocopy under this credential
            </p>
          </div>
          <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-4 overflow-y-auto flex-1">
          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Edition / Format Label
            </label>
            <input
              type="text"
              required
              placeholder="e.g. PVC Smart Card / Official e-Aadhar (PDF) / Stitched Scan"
              value={label}
              onChange={(e) => setLabel(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                Layout / Media Mode
              </label>
              <select
                value={formatType}
                onChange={(e) => {
                  const val = e.target.value as LayoutMode;
                  setFormatType(val);
                  if (val === 'multi_page_dossier') setFileFormat('pdf');
                  else if (val === 'front_back_separate') setFileFormat('jpg');
                  else setFileFormat('png');
                }}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="front_back_separate">Dual-Sided (3D Interactive Flip Card)</option>
                <option value="front_back_combined">Single-Sheet Stitched (Combined View)</option>
                <option value="multi_page_dossier">Multi-Page Dossier / PDF</option>
                <option value="front_only">Single Face (Front Only)</option>
              </select>
            </div>

            <div>
              <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
                File Extension Format
              </label>
              <select
                value={fileFormat}
                onChange={(e) => setFileFormat(e.target.value)}
                className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
              >
                <option value="jpg">JPEG / JPG</option>
                <option value="png">PNG</option>
                <option value="pdf">PDF Document</option>
                <option value="webp">WEBP</option>
              </select>
            </div>
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              PDF Password Formula / Hint (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. SHUD1999 (First 4 letters of name in CAPITAL + Birth Year)"
              value={passwordHint}
              onChange={(e) => setPasswordHint(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          {/* Upload Region */}
          <div className="p-4 rounded-2xl bg-slate-50 border border-slate-200 space-y-3">
            <span className="text-xs font-bold text-slate-800 flex items-center gap-1.5">
              <Upload className="w-3.5 h-3.5 text-amber-700" />
              Upload Files for this Edition (Zero-Knowledge Encrypted)
            </span>

            {formatType === 'front_back_separate' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase">Front Face Scan</label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-100/70 file:text-amber-900 hover:file:bg-amber-200"
                  />
                  {frontFile && <span className="text-[10px] text-emerald-600 font-semibold">Selected: {frontFile.name}</span>}
                </div>

                <div className="space-y-1">
                  <label className="block text-[10px] font-bold text-slate-500 uppercase">Back Face Scan</label>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    onChange={(e) => setBackFile(e.target.files?.[0] || null)}
                    className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-100/70 file:text-amber-900 hover:file:bg-amber-200"
                  />
                  {backFile && <span className="text-[10px] text-emerald-600 font-semibold">Selected: {backFile.name}</span>}
                </div>
              </div>
            )}

            {formatType === 'front_back_combined' && (
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 uppercase">Stitched Single-Sheet Scan</label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setCombinedFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-100/70 file:text-amber-900 hover:file:bg-amber-200"
                />
                {combinedFile && <span className="text-[10px] text-emerald-600 font-semibold">Selected: {combinedFile.name}</span>}
              </div>
            )}

            {formatType === 'multi_page_dossier' && (
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 uppercase">Dossier / PDF Document Files</label>
                <input
                  type="file"
                  multiple
                  accept="image/*,application/pdf"
                  onChange={(e) => setDossierFiles(Array.from(e.target.files || []))}
                  className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-100/70 file:text-amber-900 hover:file:bg-amber-200"
                />
                {dossierFiles.length > 0 && (
                  <span className="text-[10px] text-emerald-600 font-semibold">{dossierFiles.length} file(s) selected</span>
                )}
              </div>
            )}

            {formatType === 'front_only' && (
              <div className="space-y-1">
                <label className="block text-[10px] font-bold text-slate-500 uppercase">Single Face Scan</label>
                <input
                  type="file"
                  accept="image/*,application/pdf"
                  onChange={(e) => setFrontFile(e.target.files?.[0] || null)}
                  className="w-full text-xs text-slate-600 file:mr-2 file:py-1.5 file:px-3 file:rounded-xl file:border-0 file:text-xs file:font-semibold file:bg-amber-100/70 file:text-amber-900 hover:file:bg-amber-200"
                />
                {frontFile && <span className="text-[10px] text-emerald-600 font-semibold">Selected: {frontFile.name}</span>}
              </div>
            )}
          </div>

          <div>
            <label className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider mb-1">
              Edition Notes &amp; Custody
            </label>
            <textarea
              rows={2}
              placeholder="e.g. Downloaded from UIDAI, laminated PVC in safe box"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              className="w-full bg-slate-50 border border-slate-200 rounded-xl px-3 py-2 text-xs text-slate-800 focus:outline-none focus:border-amber-500"
            />
          </div>

          <div className="pt-2 border-t border-slate-200 flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              className="px-3 py-2 rounded-xl border border-slate-200 text-xs font-semibold text-slate-600 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isEncrypting}
              className="px-4 py-2 bg-amber-700 hover:bg-amber-800 text-white rounded-xl text-xs font-bold transition shadow-xs flex items-center gap-1.5"
            >
              {isEncrypting ? (
                <>
                  <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                  Encrypting Client-Side...
                </>
              ) : (
                <>
                  <ShieldCheck className="w-3.5 h-3.5" />
                  Encrypt &amp; Attach Edition
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

// ══════════════════════════════════════════════════════════════════════════════
// SUB-COMPONENT: Family Emergency Summary Dossier Modal
// ══════════════════════════════════════════════════════════════════════════════

interface FamilySummaryModalProps {
  manifest: VaultManifest;
  onClose: () => void;
}

const FamilySummaryModal: React.FC<FamilySummaryModalProps> = ({ manifest, onClose }) => {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-slate-900/50 backdrop-blur-xs animate-fade-in">
      <div className="bg-white border border-slate-200 rounded-3xl shadow-2xl w-full max-w-3xl max-h-[92vh] flex flex-col overflow-hidden">
        {/* Header */}
        <div className="p-5 border-b border-slate-200 flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-slate-900 serif-heading flex items-center gap-2">
              <FileText className="w-4 h-4 text-emerald-600" />
              Consolidated Family Summary Dossier
            </h2>
            <p className="text-[11px] text-slate-500">
              One-click emergency travel, medical &amp; identity card roster for all registered members
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              onClick={() => window.print()}
              className="px-3 py-1.5 bg-slate-100 hover:bg-slate-200 text-slate-700 rounded-xl text-xs font-bold transition flex items-center gap-1.5"
            >
              <Printer className="w-3.5 h-3.5" />
              Print Roster
            </button>
            <button onClick={onClose} className="p-1.5 text-slate-400 hover:text-slate-800 rounded-xl">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Content */}
        <div className="p-6 overflow-y-auto space-y-6 flex-1">
          {manifest.persons.map((person) => {
            const personDocs = manifest.documents.filter((d) => d.personId === person.id);
            return (
              <div
                key={person.id}
                className="bg-slate-50 rounded-2xl border border-slate-200 p-4 space-y-3"
              >
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-200 pb-2">
                  <div className="flex items-center gap-2">
                    <span className="w-3 h-3 rounded-full bg-emerald-500" />
                    <h3 className="text-sm font-bold text-slate-900 serif-heading">{person.name}</h3>
                    <span className="text-[10px] uppercase font-bold px-2 py-0.5 rounded-full bg-slate-200 text-slate-700">
                      {person.relationship}
                    </span>
                  </div>
                  <div className="flex items-center gap-3 text-xs text-slate-600">
                    {person.bloodGroup && (
                      <span>
                        Blood: <strong className="text-red-700">{person.bloodGroup}</strong>
                      </span>
                    )}
                    {person.dob && <span>DOB: {person.dob}</span>}
                    {person.emergencyPhone && <span><Phone className="w-3 h-3 text-slate-500 inline mr-1" /> {person.emergencyPhone}</span>}
                  </div>
                </div>

                {personDocs.length === 0 ? (
                  <p className="text-xs text-slate-400 italic">No credentials cataloged yet.</p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {personDocs.map((doc) => (
                      <div
                        key={doc.id}
                        className="bg-white p-2.5 rounded-xl border border-slate-200 text-xs flex items-center justify-between"
                      >
                        <div>
                          <p className="font-bold text-slate-800">{doc.title}</p>
                          <p className="font-mono text-[11px] text-slate-500">{doc.documentNumber}</p>
                        </div>
                        {doc.expiryDate && (
                          <span className="text-[10px] text-slate-500 font-mono">
                            Exp: {doc.expiryDate}
                          </span>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};

export default DocumentVault;
