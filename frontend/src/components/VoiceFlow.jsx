import React, { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { v4 as uuidv4 } from 'uuid';
import {
  Mic, Square, Volume2, CheckCircle2, Edit3, XCircle,
  Send, ChevronDown, ChevronUp, Sparkles, Keyboard, RotateCcw, Users
} from 'lucide-react';
import { useAuth } from '../store/AuthContext';
import { useToast } from '../store/ToastContext';
import { useRecorder } from '../hooks/useRecorder';
import { useSpeech } from '../hooks/useSpeech';
import { api } from '../services/api';
import { saveDraftLocally, loadDraftLocally, clearDraftLocally } from '../services/offlineDb';
import { SAMPLE_UTTERANCES } from '../i18n/translations';
import { evaluateDraftLive } from '../utils/riskEvaluator';
import { playSaveChime } from '../utils/chime';
import { Waveform } from './Waveform';
import { RiskBanner } from './RiskBanner';
import { GovVisitForm } from './GovVisitForm';
import { BeneficiaryPickerModal } from './BeneficiaryPickerModal';
import { TapFallbackForm } from './TapFallbackForm';

const CONFIRM_INTENT_RE = /\b(haan|ha|han|sahi hai|theek hai|thik hai|bilkul|save karo|ok|yes|ji|हाँ|हा|सही है|ठीक है|सेव करो)\b/i;
const CANCEL_OR_CORRECT_RE = /\b(nahi|nahin|galat|badlo|wapas|cancel|ruko|नहीं|गलत|बदलो|रद्द)\b/i;

export function VoiceFlow({ onVisitSaved, queueVisit, isOnline }) {
  const { t, uiLang, demoMode } = useAuth();
  const { pushToast } = useToast();

  // State machine: IDLE | RECORDING | PROCESSING | REVIEW | LISTENING_FOR_CONFIRMATION | CORRECTING | SAVED
  const [flowState, setFlowState] = useState('IDLE');
  const [transcript, setTranscript] = useState('');
  const [textInput, setTextInput] = useState('');
  const [showTextFallback, setShowTextFallback] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  // Multi-patient queue
  const [patientQueue, setPatientQueue] = useState([]);
  const [activeIndex, setActiveIndex] = useState(0);

  // Current review state
  const [draft, setDraft] = useState(null);
  const [confidences, setConfidences] = useState({});
  const [selectedBeneficiary, setSelectedBeneficiary] = useState(null);
  const [candidateBeneficiaries, setCandidateBeneficiaries] = useState([]);
  const [warnings, setWarnings] = useState([]);
  const [risk, setRisk] = useState(null);
  const [summaryText, setSummaryText] = useState('');
  const [extractionMode, setExtractionMode] = useState('ai');
  const [clientId, setClientId] = useState(() => uuidv4());
  const [correctionRounds, setCorrectionRounds] = useState(0);
  const [correctionInput, setCorrectionInput] = useState('');
  const [animateFill, setAnimateFill] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [lastSavedVisitId, setLastSavedVisitId] = useState(null);
  const [activeFieldMic, setActiveFieldMic] = useState(null);
  const [fieldAudioMode, setFieldAudioMode] = useState(false);
  const [isUpdatingField, setIsUpdatingField] = useState(false);
  const [noiseFailures, setNoiseFailures] = useState(0);
  const [showTapFallback, setShowTapFallback] = useState(false);
  const [nameConfirmed, setNameConfirmed] = useState(true);
  const [implausibleConfirmed, setImplausibleConfirmed] = useState(false);
  const [savedBannerVisible, setSavedBannerVisible] = useState(false);

  const tapLockRef = useRef(false);
  const undoTimerRef = useRef(null);
  const fieldSubmittedRef = useRef(false);

  const {
    isRecording, durationSec, waveform, micError, setMicError,
    startRecording, stopRecording, cancelRecording
  } = useRecorder({
    onInterruption: (msg) => {
      pushToast(msg, 'error');
      setFlowState('IDLE');
    }
  });

  const {
    liveCaption, setLiveCaption, isListeningSpeech, isSpeaking, ttsAvailable,
    startLiveSpeech, stopLiveSpeech, speakSummary, stopSpeaking
  } = useSpeech();

  // Restore draft on mount (autosave across refresh / JWT re-login)
  useEffect(() => {
    let active = true;
    loadDraftLocally().then((saved) => {
      if (active && saved && saved.draft) {
        setDraft(saved.draft);
        setConfidences(saved.confidences || {});
        setSelectedBeneficiary(saved.selectedBeneficiary || null);
        setCandidateBeneficiaries(saved.candidateBeneficiaries || []);
        setWarnings(saved.warnings || []);
        setRisk(saved.risk || null);
        setSummaryText(saved.summaryText || '');
        setTranscript(saved.transcript || '');
        setExtractionMode(saved.extractionMode || 'ai');
        setClientId(saved.clientId || uuidv4());
        setCorrectionRounds(saved.correctionRounds || 0);
        setFlowState('REVIEW');
        pushToast('अधूरा ड्राफ़्ट वापस लोड किया गया / Draft restored', 'info');
      }
    });
    return () => {
      active = false;
    };
  }, [pushToast]);

  // Persist draft whenever in REVIEW
  useEffect(() => {
    if (flowState === 'REVIEW' && draft) {
      saveDraftLocally({
        draft,
        confidences,
        selectedBeneficiary,
        candidateBeneficiaries,
        warnings,
        risk,
        summaryText,
        transcript,
        extractionMode,
        clientId,
        correctionRounds
      });
    }
  }, [
    flowState, draft, confidences, selectedBeneficiary, candidateBeneficiaries,
    warnings, risk, summaryText, transcript, extractionMode, clientId, correctionRounds
  ]);

  const applyEnrichedVisit = useCallback((item, rawTx, mode) => {
    setDraft(item.extracted);
    setConfidences(item.confidences || {});
    setWarnings(item.warnings || []);
    setRisk(item.risk || null);
    setSummaryText(item.summaryText || '');
    setTranscript(rawTx || '');
    setExtractionMode(mode || 'ai');
    setClientId(uuidv4());

    const matches = item.matchedBeneficiaries?.matches || [];
    setCandidateBeneficiaries(matches);
    if (item.matchedBeneficiaries?.selectedBeneficiaryId && matches.length > 0) {
      const picked = matches.find((m) => m._id === item.matchedBeneficiaries.selectedBeneficiaryId) || matches[0];
      setSelectedBeneficiary(picked);
    } else {
      setSelectedBeneficiary(null);
    }

    const nameConf = item.confidences?.patientName ?? 1;
    const isFuzzyName = item.matchedBeneficiaries?.status === 'fuzzy' || (Boolean(item.extracted?.patientName) && nameConf > 0 && nameConf < 0.85);
    setNameConfirmed(!isFuzzyName);
    setImplausibleConfirmed(false);
    setNoiseFailures(0);
    setShowTapFallback(false);

    setAnimateFill(true);
    setTimeout(() => setAnimateFill(false), 1300);
    setFlowState('REVIEW');

    if (item.summaryText) {
      speakSummary(item.summaryText);
    }
  }, [speakSummary]);

  const handleNoiseOrUnclear = useCallback((customMsg = null) => {
    const msg = customMsg || t.noiseRetryMsg;
    speakSummary(msg);
    setNoiseFailures((prev) => {
      const next = prev + 1;
      if (next >= 2) {
        setShowTapFallback(true);
      }
      return next;
    });
    pushToast(msg, 'error');
    setFlowState('IDLE');
  }, [pushToast, speakSummary, t.noiseRetryMsg]);

  const handleExtractionResponse = useCallback((res) => {
    if (!res.isHealthVisit || !res.visits || res.visits.length === 0) {
      handleNoiseOrUnclear(res.nonVisitReason || t.noiseRetryMsg);
      return;
    }

    const first = res.visits[0];
    const confVals = Object.values(first.confidences || {}).filter((v) => typeof v === 'number' && v > 0);
    const avgConf = confVals.length ? confVals.reduce((a, b) => a + b, 0) / confVals.length : 1;
    if (avgConf < 0.6 && !first.extracted?.patientName && !first.extracted?.bp?.systolic) {
      handleNoiseOrUnclear(t.noiseRetryMsg);
      return;
    }

    setPatientQueue(res.visits);
    setActiveIndex(0);
    setCorrectionRounds(0);
    applyEnrichedVisit(first, res.transcript, res.extractionMode);
  }, [applyEnrichedVisit, handleNoiseOrUnclear, t.noiseRetryMsg]);

  const handleStartRecord = async () => {
    if (tapLockRef.current || isRecording) return;
    tapLockRef.current = true;
    setTimeout(() => { tapLockRef.current = false; }, 500);

    stopSpeaking();
    const res = await startRecording();
    if (res.started) {
      setFlowState('RECORDING');
      startLiveSpeech({ lang: uiLang === 'en' ? 'en-IN' : 'hi-IN' });
    } else {
      setShowTextFallback(true);
      pushToast(res.error || 'Mic unavailable — please type or tap a sample.', 'error');
    }
  };

  const handleStopAndProcess = async () => {
    if (tapLockRef.current) return;
    tapLockRef.current = true;
    setTimeout(() => { tapLockRef.current = false; }, 500);

    const caption = stopLiveSpeech();
    const { blob, durationSec: dur, error } = await stopRecording();

    if (error || !blob) {
      if (caption && caption.trim().length > 3) {
        await handleProcessText(caption);
        return;
      }
      handleNoiseOrUnclear(t.noiseRetryMsg);
      return;
    }

    setFlowState('PROCESSING');
    try {
      const fd = new FormData();
      fd.append('audio', blob, 'visit.webm');
      fd.append('durationSec', String(dur));
      if (caption) fd.append('fallbackText', caption);

      const res = await api.processAudio(fd);
      handleExtractionResponse(res);
    } catch (err) {
      if (caption && caption.trim().length > 3) {
        await handleProcessText(caption);
      } else {
        pushToast(err.message || 'Voice processing failed. Try typing below.', 'error');
        setShowTextFallback(true);
        setFlowState('IDLE');
      }
    }
  };

  const handleProcessText = async (textToParse) => {
    const clean = (textToParse || '').trim();
    if (!clean) {
      pushToast('Kripya kuch likhein ya bolein', 'error');
      return;
    }
    stopSpeaking();
    setFlowState('PROCESSING');
    try {
      const res = await api.parseText(clean, uiLang === 'en' ? 'en' : 'hi');
      setTextInput('');
      setShowTextFallback(false);
      handleExtractionResponse(res);
    } catch (err) {
      pushToast(err.message || 'Could not parse text', 'error');
      setFlowState('IDLE');
    }
  };

  const prefixFieldCorrection = (fieldKey, spokenText) => {
    const s = (spokenText || '').trim();
    if (!s) return '';
    switch (fieldKey) {
      case 'patientName':
        return /naam|name/i.test(s) ? s : `naam ${s} hai`;
      case 'visitNumber':
        return /visit|checkup|number/i.test(s) ? s : `visit number ${s}`;
      case 'bp':
        return /bp/i.test(s) ? s : `BP ${s} hai`;
      case 'weight':
        return /vajan|wajan|weight/i.test(s) ? s : `vajan ${s}`;
      case 'hemoglobin':
        return /hb|hemoglobin/i.test(s) ? s : `Hb ${s}`;
      case 'temperature':
        return /temp|temperature|bukhar/i.test(s) ? s : `temperature ${s}`;
      case 'medicines':
        return s;
      case 'nextVisitDate':
        return s;
      default:
        return s;
    }
  };

  const applyCorrectionResponse = useCallback((res, { speakBack = true } = {}) => {
    setCorrectionInput('');
    setDraft(res.extracted);
    setConfidences(res.confidences || {});
    setWarnings(res.warnings || []);
    setRisk(res.risk || null);
    setSummaryText(res.summaryText || '');

    if (res.matchedBeneficiaries) {
      const matches = res.matchedBeneficiaries.matches || [];
      setCandidateBeneficiaries(matches);
      if (res.matchedBeneficiaries.selectedBeneficiaryId && matches.length > 0) {
        const picked = matches.find((m) => m._id === res.matchedBeneficiaries.selectedBeneficiaryId) || matches[0];
        setSelectedBeneficiary(picked);
      } else if (res.matchedBeneficiaries.disambiguationRequired) {
        setSelectedBeneficiary(null);
      }
    }

    setAnimateFill(true);
    setTimeout(() => setAnimateFill(false), 1200);
    setFlowState('REVIEW');
    if (speakBack && res.summaryText) speakSummary(res.summaryText);
  }, [speakSummary]);

  const handleManualDraftChange = useCallback((nextDraft) => {
    setDraft(nextDraft);
    const { risk: liveRisk, warnings: liveWarnings } = evaluateDraftLive(nextDraft);
    setRisk(liveRisk);
    setWarnings((prev) => {
      const nonVitalWarnings = prev.filter((w) => w.field === 'patientName' || w.field === 'visitNumber');
      return [...nonVitalWarnings, ...liveWarnings];
    });
  }, []);

  const handleCorrectionSubmit = async (corrText, { fromFieldMic = false, fieldHint = null } = {}) => {
    const clean = (corrText || '').trim();
    if (!clean || !draft) return;

    if (!fromFieldMic && correctionRounds >= 3) {
      pushToast('3 correction rounds reached. Please tap any field to edit manually.', 'info');
      return;
    }

    // For per-field mics, keep the form mounted in-place (zero UI flicker/scroll jump!)
    if (fromFieldMic) setIsUpdatingField(true);
    else setFlowState('CORRECTING');

    try {
      const res = await api.correctDraft({
        currentDraft: draft,
        correctionText: clean,
        fieldHint
      });
      if (!fromFieldMic) setCorrectionRounds((r) => r + 1);
      applyCorrectionResponse(res, { speakBack: !fromFieldMic });
    } catch (err) {
      pushToast(err.message || 'Correction failed', 'error');
      setFlowState('REVIEW');
    } finally {
      setIsUpdatingField(false);
    }
  };

  const handleListenForConfirmation = () => {
    stopSpeaking();
    const ok = startLiveSpeech({
      lang: uiLang === 'en' ? 'en-IN' : 'hi-IN',
      continuous: false,
      onResult: (spoken, isFinal) => {
        if (!isFinal) return;
        stopLiveSpeech();
        if (CONFIRM_INTENT_RE.test(spoken)) {
          handleSaveVisit();
        } else if (CANCEL_OR_CORRECT_RE.test(spoken) && spoken.split(/\s+/).length <= 2) {
          setFlowState('REVIEW');
          pushToast('Form edit mode — bolkar ya tap karke badlein', 'info');
        } else {
          handleCorrectionSubmit(spoken);
        }
      },
      onError: (errCode) => {
        setFlowState('REVIEW');
        pushToast(`Speech error (${errCode}) — tap Save or type correction below.`, 'info');
      }
    });

    if (ok) {
      setFlowState('LISTENING_FOR_CONFIRMATION');
    } else {
      pushToast('Browser speech confirmation unavailable. Please tap Save or Correct.', 'info');
    }
  };

  const stopFieldAudioAndCorrect = async (fieldKey, capturedCaption = '') => {
    setActiveFieldMic(null);
    setFieldAudioMode(false);
    const { blob, error } = await stopRecording();

    // If silent Web Speech already captured a clean transcript, use the 25ms text fast-path!
    if (capturedCaption && capturedCaption.trim()) {
      await handleCorrectionSubmit(prefixFieldCorrection(fieldKey, capturedCaption), {
        fromFieldMic: true,
        fieldHint: fieldKey
      });
      return;
    }

    if (error || !blob) {
      pushToast(error || 'Recording too short — please try again.', 'error');
      return;
    }
    setIsUpdatingField(true);
    try {
      const fd = new FormData();
      fd.append('audio', blob, 'field-correction.webm');
      fd.append('currentDraft', JSON.stringify(draft));
      fd.append('fieldHint', fieldKey);
      const res = await api.correctDraft(fd);
      applyCorrectionResponse(res, { speakBack: false });
    } catch (err) {
      pushToast(err.message || 'Could not update field from audio', 'error');
      setFlowState('REVIEW');
    } finally {
      setIsUpdatingField(false);
    }
  };

  const handleFieldMic = async (fieldKey) => {
    stopSpeaking();

    // If tapping the currently active field mic -> stop & submit
    if (activeFieldMic === fieldKey) {
      const spoken = stopLiveSpeech();
      if (fieldAudioMode && isRecording) {
        await stopFieldAudioAndCorrect(fieldKey, spoken);
      } else {
        setActiveFieldMic(null);
        if (spoken && spoken.trim() && !fieldSubmittedRef.current) {
          fieldSubmittedRef.current = true;
          handleCorrectionSubmit(prefixFieldCorrection(fieldKey, spoken), {
            fromFieldMic: true,
            fieldHint: fieldKey
          });
        }
      }
      return;
    }

    // Cancel any previous recording/speech before starting new field mic
    if (isRecording) cancelRecording();
    stopLiveSpeech();
    fieldSubmittedRef.current = false;

    const hasMediaRecorder =
      typeof navigator !== 'undefined' &&
      Boolean(navigator.mediaDevices?.getUserMedia) &&
      typeof MediaRecorder !== 'undefined';

    // Prefer MediaRecorder directly when available so there is ONE single consistent popup (no Web Speech network-error jump!)
    if (hasMediaRecorder) {
      const recRes = await startRecording();
      if (!recRes.started) {
        setActiveFieldMic(null);
        setFieldAudioMode(false);
        pushToast(recRes.error || 'Mic unavailable — please tap the field to edit manually.', 'error');
        return;
      }
      setActiveFieldMic(fieldKey);
      setFieldAudioMode(true);
      // Optionally capture live caption silently in background without changing popups on error
      startLiveSpeech({
        lang: uiLang === 'en' ? 'en-IN' : 'hi-IN',
        continuous: false,
        onError: () => {}
      });
      return;
    }

    // Fallback when MediaRecorder isn't available (e.g. test environment): Web Speech only, same single popup
    setActiveFieldMic(fieldKey);
    setFieldAudioMode(false);
    const ok = startLiveSpeech({
      lang: uiLang === 'en' ? 'en-IN' : 'hi-IN',
      continuous: false,
      onResult: (spoken, isFinal) => {
        if (!isFinal || fieldSubmittedRef.current) return;
        fieldSubmittedRef.current = true;
        stopLiveSpeech();
        setActiveFieldMic(null);
        handleCorrectionSubmit(prefixFieldCorrection(fieldKey, spoken), {
          fromFieldMic: true,
          fieldHint: fieldKey
        });
      },
      onError: (errCode) => {
        if (errCode === 'aborted') return;
        setActiveFieldMic(null);
        pushToast(`Speech error (${errCode}) — tap field to type directly.`, 'info');
      },
      onEnd: (finalCaption) => {
        if (!fieldSubmittedRef.current && finalCaption && finalCaption.trim()) {
          fieldSubmittedRef.current = true;
          setActiveFieldMic(null);
          handleCorrectionSubmit(prefixFieldCorrection(fieldKey, finalCaption), {
            fromFieldMic: true,
            fieldHint: fieldKey
          });
        } else {
          setActiveFieldMic((prev) => (prev === fieldKey ? null : prev));
        }
      }
    });

    if (!ok) {
      setActiveFieldMic(null);
      pushToast('Mic unavailable — please tap the field to edit manually.', 'error');
    }
  };

  const handleUndoLastSave = async (visitId) => {
    try {
      await api.deleteVisit(visitId);
      setLastSavedVisitId(null);
      if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
      pushToast('आखिरी विज़िट हटा दी गई / Last saved visit undone', 'success');
      if (onVisitSaved) onVisitSaved();
    } catch (err) {
      pushToast(err.message || 'Could not undo visit', 'error');
    }
  };

  const handleSaveVisit = async () => {
    if (isSaving || !draft) return;
    if (!selectedBeneficiary) {
      setPickerOpen(true);
      pushToast(uiLang === 'hi' ? 'कृपया पहले महिला चुनें' : 'Please select a patient first', 'error');
      return;
    }

    const hasImplausible = warnings.some((w) =>
      ['bp', 'weightKg', 'babyWeightKg', 'hemoglobin', 'temperatureC'].includes(w.field)
    );
    if (hasImplausible && !implausibleConfirmed) {
      speakSummary(t.implausibleAsk);
      pushToast(t.implausibleAsk, 'error');
      return;
    }

    setIsSaving(true);
    stopSpeaking();

    const payload = {
      beneficiary: selectedBeneficiary._id,
      type: draft.visitType || 'ANC',
      visitNumber: draft.visitNumber || null,
      date: new Date().toISOString().slice(0, 10),
      bp: {
        systolic: draft.bp?.systolic ?? null,
        diastolic: draft.bp?.diastolic ?? null,
        status: draft.bp?.status || null
      },
      weightKg: draft.weightKg ?? null,
      hemoglobin: draft.hemoglobin ?? null,
      temperatureC: draft.temperatureC ?? null,
      babyWeightKg: draft.babyWeightKg ?? null,
      medicines: draft.medicines || [],
      dangerSigns: draft.dangerSigns || [],
      dangerSignsChecked: Boolean(draft.dangerSignsChecked),
      breastfeedingStatus: draft.breastfeedingStatus || null,
      cordCare: draft.cordCare || null,
      notes: draft.notes || '',
      nextVisitDate: draft.nextVisitDate || null,
      rawTranscript: transcript,
      language: uiLang === 'en' ? 'en' : 'hi',
      confidence: confidences,
      status: isOnline ? 'confirmed' : 'draft',
      clientId
    };

    try {
      if (!isOnline) {
        await queueVisit(payload);
        pushToast('Offline saved! Network aane par auto-sync hoga.', 'success');
      } else {
        const res = await api.createVisit(payload);
        const savedId = res.visit?._id;
        setLastSavedVisitId(savedId || null);
        if (savedId) {
          if (undoTimerRef.current) clearTimeout(undoTimerRef.current);
          undoTimerRef.current = setTimeout(() => setLastSavedVisitId(null), 30000);
          pushToast(
            'विज़िट सेव हो गई! / Visit saved!',
            'success',
            { label: 'Undo (30s)', onClick: () => handleUndoLastSave(savedId) },
            8000
          );
        } else {
          pushToast('Visit saved!', 'success');
        }
      }

      // Advance multi-patient queue if another patient remains
      if (patientQueue.length > activeIndex + 1) {
        const nextIdx = activeIndex + 1;
        setActiveIndex(nextIdx);
        setCorrectionRounds(0);
        applyEnrichedVisit(patientQueue[nextIdx], transcript, extractionMode);
        if (onVisitSaved) onVisitSaved();
        return;
      }

      await clearDraftLocally();
      playSaveChime();
      setSavedBannerVisible(true);
      setTimeout(() => setSavedBannerVisible(false), 3000);
      setDraft(null);
      setPatientQueue([]);
      setFlowState('IDLE');
      if (onVisitSaved) onVisitSaved();
    } catch (err) {
      if (!navigator.onLine) {
        await queueVisit(payload);
        await clearDraftLocally();
        setDraft(null);
        setFlowState('IDLE');
        pushToast('Network lost — queued offline for auto-sync.', 'info');
      } else {
        pushToast(err.message || 'Could not save visit', 'error');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleCancelAll = async () => {
    cancelRecording();
    stopLiveSpeech();
    stopSpeaking();
    await clearDraftLocally();
    setDraft(null);
    setPatientQueue([]);
    setFlowState('IDLE');
  };

  return (
    <div className="space-y-4">
      <AnimatePresence mode="wait">
        {flowState === 'IDLE' && showTapFallback && (
          <motion.div key="tap-fallback" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }}>
            <TapFallbackForm
              onCancel={() => {
                setShowTapFallback(false);
                setNoiseFailures(0);
              }}
              onCompleteToReview={({ beneficiary, draft: tappedDraft }) => {
                setShowTapFallback(false);
                setNoiseFailures(0);
                setDraft(tappedDraft);
                setSelectedBeneficiary(beneficiary);
                setConfidences({ patientName: beneficiary ? 1 : 0, visitType: 1, visitNumber: 1 });
                const { risk: r, warnings: w } = evaluateDraftLive(tappedDraft);
                setRisk(r);
                setWarnings(w);
                setNameConfirmed(true);
                setFlowState('REVIEW');
              }}
            />
          </motion.div>
        )}

        {flowState === 'IDLE' && !showTapFallback && (
          <motion.div
            key="idle"
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -8 }}
            className="bg-white rounded-3xl p-5 sm:p-6 border border-brand-100 shadow-sm text-center space-y-5"
          >
            {savedBannerVisible && (
              <div className="flex items-center justify-center gap-2 bg-emerald-600 text-white rounded-2xl px-4 py-3.5 text-lg font-extrabold shadow-md">
                <CheckCircle2 className="w-6 h-6 shrink-0" />
                <span>{t.savedSuccessTitle}</span>
              </div>
            )}

            {lastSavedVisitId && (
              <div className="flex items-center justify-between bg-emerald-50 border border-emerald-200 rounded-2xl px-4 py-2.5 text-sm font-semibold text-emerald-900">
                <span>{t.lastVisitSaved}</span>
                <button
                  type="button"
                  onClick={() => handleUndoLastSave(lastSavedVisitId)}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-emerald-700 text-white min-h-[44px]"
                >
                  <RotateCcw className="w-4 h-4" /> {t.undoLastSave}
                </button>
              </div>
            )}

            {noiseFailures > 0 && (
              <div className="bg-amber-50 border border-amber-300 rounded-2xl p-3 text-base font-bold text-amber-950 flex items-center justify-between gap-2">
                <span>{t.noiseRetryMsg}</span>
                <button
                  type="button"
                  onClick={() => setShowTapFallback(true)}
                  className="px-3 py-2 rounded-xl bg-amber-600 text-white text-xs font-extrabold shrink-0"
                >
                  {t.tapFallbackOffer}
                </button>
              </div>
            )}

            <div className="flex flex-col items-center">
              <button
                type="button"
                onClick={handleStartRecord}
                aria-label={t.tapToRecord}
                className="relative w-32 h-32 rounded-full bg-gradient-to-br from-emerald-600 via-brand-700 to-brand-800 text-white shadow-xl shadow-emerald-700/30 flex flex-col items-center justify-center gap-1 active:scale-95 transition group"
              >
                <span className="absolute inset-0 rounded-full bg-emerald-500 animate-ping opacity-20" />
                <Mic className="w-11 h-11 relative z-10" />
                <span className="text-lg font-extrabold relative z-10 tracking-wide">{t.tapToRecord}</span>
              </button>
              <p className="mt-3 text-base font-bold text-slate-800">{t.tapToRecordSub}</p>
              <p className="text-xs text-slate-500 mt-0.5">
                {t.supportedLangsHint}
              </p>
            </div>

            {micError && (
              <div className="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-2xl p-3 text-left">
                {micError}
              </div>
            )}

            {/* Toggleable / instant text input fallback */}
            <div className="pt-1">
              {!showTextFallback ? (
                <button
                  type="button"
                  onClick={() => setShowTextFallback(true)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-brand-700 hover:underline min-h-0 py-1"
                >
                  <Keyboard className="w-4 h-4" />
                  {t.typeInstead}
                </button>
              ) : (
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    handleProcessText(textInput);
                  }}
                  className="flex gap-2"
                >
                  <input
                    type="text"
                    value={textInput}
                    onChange={(e) => setTextInput(e.target.value)}
                    placeholder={t.typePlaceholder}
                    className="flex-1 px-3.5 py-2.5 rounded-2xl border border-slate-200 text-sm focus:outline-none focus:ring-2 focus:ring-brand-500"
                  />
                  <button
                    type="submit"
                    aria-label="Submit text"
                    className="px-4 py-2.5 rounded-2xl bg-brand-700 text-white font-bold text-sm flex items-center gap-1.5"
                  >
                    <Send className="w-4 h-4" />
                    {t.fillBtn}
                  </button>
                </form>
              )}
            </div>

            {/* One-tap Demo Sample Utterances */}
            <div className="border-t border-slate-100 pt-4 text-left space-y-2">
              <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600">
                <Sparkles className="w-4 h-4 text-saffron-500" />
                <span>{t.orSampleUtterance} {demoMode ? `(${t.demoActive})` : ''}</span>
              </div>
              <div className="flex flex-wrap gap-2">
                {SAMPLE_UTTERANCES.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => handleProcessText(s.text)}
                    className="px-3 py-2 rounded-xl bg-brand-50 hover:bg-brand-100 border border-brand-200/80 text-brand-900 text-xs font-semibold text-left transition"
                  >
                    {uiLang === 'en' ? s.labelEn : s.labelHi}
                  </button>
                ))}
              </div>
            </div>
          </motion.div>
        )}

        {flowState === 'RECORDING' && (
          <motion.div
            key="recording"
            initial={{ opacity: 0, scale: 0.97 }}
            animate={{ opacity: 1, scale: 1 }}
            exit={{ opacity: 0 }}
            className="bg-gradient-to-br from-brand-900 to-brand-800 text-white rounded-3xl p-6 shadow-xl space-y-5 text-center"
          >
            <div className="flex items-center justify-between text-xs font-bold text-brand-100">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-full bg-red-400 animate-pulse" />
                REC
              </span>
              <span className="font-mono text-sm">
                00:{String(durationSec).padStart(2, '0')} / 01:00
              </span>
            </div>

            <h2 className="text-xl font-extrabold">{t.recordingTitle}</h2>
            <Waveform bars={waveform} active={isRecording} />

            <div className="bg-white/10 rounded-2xl p-3 text-xs text-brand-50 min-h-[52px] flex items-center justify-center">
              {liveCaption ? `"${liveCaption}"` : t.recordingHint}
            </div>

            <div className="flex gap-3">
              <button
                type="button"
                onClick={handleCancelAll}
                className="flex-1 py-3.5 rounded-2xl bg-white/15 hover:bg-white/25 font-bold text-sm"
              >
                {t.cancelBtn}
              </button>
              <button
                type="button"
                onClick={handleStopAndProcess}
                className="flex-[2] py-3.5 rounded-2xl bg-saffron-500 hover:bg-saffron-400 text-slate-950 font-extrabold text-sm flex items-center justify-center gap-2 shadow-lg"
              >
                <Square className="w-4 h-4 fill-current" />
                {t.stopBtn}
              </button>
            </div>
          </motion.div>
        )}

        {(flowState === 'PROCESSING' || flowState === 'CORRECTING') && (
          <motion.div
            key="processing"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            className="bg-white rounded-3xl p-8 border border-brand-100 shadow-sm text-center space-y-4"
          >
            <div className="w-14 h-14 mx-auto rounded-full border-4 border-brand-100 border-t-brand-700 animate-spin" />
            <p className="font-bold text-slate-900">{t.processingTitle}</p>
            <p className="text-xs text-slate-500">{t.processingSub}</p>
          </motion.div>
        )}

        {(flowState === 'REVIEW' || flowState === 'LISTENING_FOR_CONFIRMATION') && draft && (
          <motion.div
            key="review"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            className="space-y-4"
          >
            {patientQueue.length > 1 && (
              <div className="bg-brand-50 border border-brand-200 rounded-2xl px-4 py-2.5 flex items-center justify-between text-xs font-bold text-brand-900">
                <span className="inline-flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  {t.multiPatientBanner
                    .replace('{count}', String(patientQueue.length))
                    .replace('{current}', String(activeIndex + 1))
                    .replace('{total}', String(patientQueue.length))}
                </span>
              </div>
            )}

            <RiskBanner risk={risk} />

            {/* Low-Confidence Name Confirmation Prompt ("सुनीता देवी? हाँ या नहीं?") */}
            {draft.patientName && !nameConfirmed && (
              <div className="bg-amber-50 border-2 border-amber-400 rounded-3xl p-4 space-y-3">
                <p className="text-lg font-extrabold text-amber-950 text-center">
                  {t.nameConfirmAsk.replace('{name}', draft.patientName)}
                </p>
                <div className="grid grid-cols-2 gap-3">
                  <button
                    type="button"
                    onClick={() => setNameConfirmed(true)}
                    className="min-h-[56px] rounded-2xl bg-emerald-600 text-white font-extrabold text-base"
                  >
                    {t.yesBtn}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setNameConfirmed(true);
                      handleFieldMic('patientName');
                    }}
                    className="min-h-[56px] rounded-2xl bg-amber-500 text-slate-950 font-extrabold text-base"
                  >
                    {t.noResayBtn}
                  </button>
                </div>
              </div>
            )}

            {/* Implausible Value Confirmation ("क्या यह सही है?") */}
            {warnings.some((w) => ['bp', 'weightKg', 'babyWeightKg', 'hemoglobin', 'temperatureC'].includes(w.field)) && (
              <div className="bg-amber-50 border-2 border-amber-400 rounded-2xl p-3.5 flex items-center justify-between gap-3">
                <span className="text-sm font-bold text-amber-950">{t.implausibleAsk}</span>
                <button
                  type="button"
                  onClick={() => setImplausibleConfirmed((v) => !v)}
                  className={`min-h-[48px] px-4 rounded-xl text-sm font-extrabold shrink-0 ${
                    implausibleConfirmed ? 'bg-emerald-600 text-white' : 'bg-amber-500 text-slate-950'
                  }`}
                >
                  {implausibleConfirmed ? '✓ ' : ''}{t.yesBtn}
                </button>
              </div>
            )}

            {/* Spoken Summary Card */}
            <div className="bg-gradient-to-br from-saffron-50 to-white rounded-3xl p-4 border border-saffron-200 shadow-sm space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-[11px] font-bold uppercase tracking-wider text-saffron-600">
                    {t.summaryTitle}
                  </p>
                  <p className="mt-1 text-base font-bold text-slate-900 leading-snug">{summaryText}</p>
                  {!ttsAvailable && (
                    <p className="text-[11px] text-slate-500 mt-1">
                      {t.ttsUnavailable}
                    </p>
                  )}
                </div>
                <button
                  type="button"
                  onClick={() => speakSummary(summaryText)}
                  aria-label="Replay summary"
                  className={`w-12 h-12 rounded-2xl flex items-center justify-center shrink-0 transition ${
                    isSpeaking ? 'bg-saffron-500 text-white animate-pulse' : 'bg-saffron-100 text-saffron-600'
                  }`}
                >
                  <Volume2 className="w-6 h-6" />
                </button>
              </div>

              {flowState === 'LISTENING_FOR_CONFIRMATION' && (
                <div className="bg-brand-800 text-white rounded-2xl px-3.5 py-2.5 text-xs font-semibold flex items-center justify-between">
                  <span>{t.listeningConfirm}</span>
                  <button
                    type="button"
                    onClick={() => {
                      stopLiveSpeech();
                      setFlowState('REVIEW');
                    }}
                    className="underline min-h-0"
                  >
                    {t.stopListening}
                  </button>
                </div>
              )}
            </div>

            {/* Government Portal Style Auto-filled Form */}
            <GovVisitForm
              draft={draft}
              confidences={confidences}
              selectedBeneficiary={selectedBeneficiary}
              onChangeDraft={handleManualDraftChange}
              onOpenBeneficiaryPicker={() => setPickerOpen(true)}
              onFieldMic={handleFieldMic}
              activeFieldMic={activeFieldMic}
              animateFill={animateFill}
              extractionMode={extractionMode}
              warnings={warnings}
            />

            {/* Floating Non-Shifting Per-Field Mic / Updating Indicator */}
            {(activeFieldMic || isUpdatingField) && (
              <div
                className={`fixed bottom-20 left-1/2 -translate-x-1/2 z-40 w-[92%] max-w-md text-white rounded-2xl px-4 py-3 text-xs font-bold flex items-center justify-between gap-3 shadow-2xl border ${
                  isUpdatingField ? 'bg-brand-800 border-brand-500' : 'bg-red-600 border-red-400'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-2.5 h-2.5 rounded-full bg-white animate-ping shrink-0" />
                  <span className="truncate">
                    {isUpdatingField
                      ? uiLang === 'hi'
                        ? 'अपडेट हो रहा है...'
                        : 'Updating field...'
                      : `${t.listeningFieldMsg.replace('{field}', t.fieldLabels[activeFieldMic] || activeFieldMic)}${liveCaption ? `: "${liveCaption}"` : '...'}`}
                  </span>
                </div>
                {!isUpdatingField && activeFieldMic && (
                  <button
                    type="button"
                    onClick={() => handleFieldMic(activeFieldMic)}
                    className="px-3 py-1.5 rounded-xl bg-white text-red-700 text-xs font-extrabold min-h-0 shrink-0"
                  >
                    {t.doneBtn}
                  </button>
                )}
              </div>
            )}

            {/* Collapsible Raw Transcript */}
            {transcript && (
              <div className="bg-white rounded-2xl border border-slate-200 overflow-hidden">
                <button
                  type="button"
                  onClick={() => setShowTranscript((v) => !v)}
                  className="w-full px-4 py-2.5 flex items-center justify-between text-xs font-bold text-slate-600"
                >
                  <span>{t.rawTranscriptToggle}</span>
                  {showTranscript ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                </button>
                {showTranscript && (
                  <p className="px-4 pb-3 text-xs text-slate-700 italic border-t border-slate-100 pt-2">
                    "{transcript}"
                  </p>
                )}
              </div>
            )}

            {/* Quick Voice/Text Correction Bar (max 3 rounds) */}
            {correctionRounds < 3 ? (
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  handleCorrectionSubmit(correctionInput);
                }}
                className="flex gap-2"
              >
                <input
                  type="text"
                  value={correctionInput}
                  onChange={(e) => setCorrectionInput(e.target.value)}
                  placeholder={t.correctionPlaceholder}
                  className="flex-1 px-3.5 py-2.5 rounded-2xl border border-slate-200 bg-white text-sm"
                />
                <button
                  type="submit"
                  className="px-4 py-2.5 rounded-2xl bg-slate-800 text-white text-xs font-bold"
                >
                  {t.correctSubmit} ({3 - correctionRounds})
                </button>
              </form>
            ) : (
              <p className="text-xs text-center text-amber-800 bg-amber-50 border border-amber-200 rounded-xl py-2 px-3">
                {t.maxCorrectionsReached}
              </p>
            )}

            {/* Primary Action Buttons (min 56px touch targets) */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-2.5 pt-1">
              <button
                type="button"
                onClick={handleCancelAll}
                className="min-h-[56px] py-3.5 rounded-2xl bg-slate-100 hover:bg-slate-200 text-slate-700 font-bold text-base flex items-center justify-center gap-1.5"
              >
                <XCircle className="w-5 h-5" />
                {t.cancelBtn}
              </button>

              <button
                type="button"
                onClick={handleListenForConfirmation}
                className="min-h-[56px] py-3.5 rounded-2xl bg-saffron-100 hover:bg-saffron-200 text-saffron-600 font-bold text-base flex items-center justify-center gap-1.5"
              >
                <Edit3 className="w-5 h-5" />
                {t.correctBtn}
              </button>

              <button
                type="button"
                onClick={handleSaveVisit}
                disabled={isSaving}
                className="col-span-2 sm:col-span-1 min-h-[56px] py-3.5 rounded-2xl bg-emerald-600 hover:bg-emerald-700 text-white font-extrabold text-lg flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-600/25 disabled:opacity-60"
              >
                <CheckCircle2 className="w-5 h-5" />
                {isSaving ? t.savingBtn : `${t.confirmSave} ✅`}
              </button>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <BeneficiaryPickerModal
        open={pickerOpen}
        onClose={() => setPickerOpen(false)}
        initialName={draft?.patientName || ''}
        initialVillage={draft?.villageHint || ''}
        initialTypeHint={draft?.patientTypeHint || 'pregnant'}
        candidates={candidateBeneficiaries}
        onSelectBeneficiary={(b) => {
          setSelectedBeneficiary(b);
          setDraft((prev) => (prev ? { ...prev, patientName: b.name } : prev));
          setWarnings((prev) => prev.filter((w) => w.field !== 'patientName'));
          setPickerOpen(false);
        }}
      />
    </div>
  );
}
