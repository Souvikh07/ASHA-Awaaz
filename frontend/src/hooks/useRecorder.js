import { useState, useRef, useEffect, useCallback } from 'react';

const MAX_RECORDING_SEC = 60;

export function useRecorder({ onInterruption } = {}) {
  const [isRecording, setIsRecording] = useState(false);
  const [durationSec, setDurationSec] = useState(0);
  const [waveform, setWaveform] = useState(() => new Array(24).fill(10));
  const [micError, setMicError] = useState(null);

  const mediaRecorderRef = useRef(null);
  const streamRef = useRef(null);
  const chunksRef = useRef([]);
  const timerRef = useRef(null);
  const rafRef = useRef(null);
  const audioCtxRef = useRef(null);
  const startTimeRef = useRef(0);
  const resolveStopRef = useRef(null);

  const cleanup = useCallback(() => {
    if (timerRef.current) clearInterval(timerRef.current);
    if (rafRef.current) cancelAnimationFrame(rafRef.current);
    timerRef.current = null;
    rafRef.current = null;

    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (audioCtxRef.current && audioCtxRef.current.state !== 'closed') {
      audioCtxRef.current.close().catch(() => {});
      audioCtxRef.current = null;
    }
    setWaveform(new Array(24).fill(10));
  }, []);

  const cancelRecording = useCallback(() => {
    try {
      if (mediaRecorderRef.current && mediaRecorderRef.current.state !== 'inactive') {
        mediaRecorderRef.current.onstop = null;
        mediaRecorderRef.current.stop();
      }
    } catch {
      // ignore
    }
    chunksRef.current = [];
    resolveStopRef.current = null;
    cleanup();
    setIsRecording(false);
    setDurationSec(0);
  }, [cleanup]);

  // Handle interruption (tab switched / phone call / app backgrounded)
  useEffect(() => {
    const handleVisibility = () => {
      if (document.hidden && isRecording) {
        cancelRecording();
        if (onInterruption) {
          onInterruption('Recording interrupted (tab switched or call). Please tap mic to record again.');
        }
      }
    };
    document.addEventListener('visibilitychange', handleVisibility);
    return () => document.removeEventListener('visibilitychange', handleVisibility);
  }, [isRecording, cancelRecording, onInterruption]);

  useEffect(() => () => cleanup(), [cleanup]);

  const stopRecording = useCallback(() => {
    return new Promise((resolve) => {
      const mr = mediaRecorderRef.current;
      if (!mr || mr.state === 'inactive') {
        cleanup();
        setIsRecording(false);
        return resolve({ blob: null, durationSec: 0, error: 'Not recording' });
      }
      resolveStopRef.current = resolve;
      mr.stop();
    });
  }, [cleanup]);

  const startRecording = useCallback(async () => {
    setMicError(null);
    chunksRef.current = [];

    if (typeof navigator === 'undefined' || !navigator.mediaDevices || !navigator.mediaDevices.getUserMedia || typeof MediaRecorder === 'undefined') {
      const msg = 'माइक उपलब्ध नहीं है / Mic not supported in this browser. कृपया टाइप करें या सैंपल चुनें।';
      setMicError(msg);
      return { started: false, error: msg };
    }

    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;

      const mimeType = MediaRecorder.isTypeSupported('audio/webm;codecs=opus')
        ? 'audio/webm;codecs=opus'
        : MediaRecorder.isTypeSupported('audio/webm')
        ? 'audio/webm'
        : MediaRecorder.isTypeSupported('audio/mp4')
        ? 'audio/mp4'
        : '';

      const mr = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      mediaRecorderRef.current = mr;

      mr.ondataavailable = (e) => {
        if (e.data && e.data.size > 0) chunksRef.current.push(e.data);
      };

      mr.onstop = () => {
        const elapsed = (Date.now() - startTimeRef.current) / 1000;
        const blob = new Blob(chunksRef.current, { type: mr.mimeType || 'audio/webm' });
        chunksRef.current = [];
        cleanup();
        setIsRecording(false);

        const resolver = resolveStopRef.current;
        resolveStopRef.current = null;
        if (resolver) {
          if (elapsed < 1 || blob.size < 500) {
            resolver({
              blob: null,
              durationSec: elapsed,
              error: 'Recording too short or silent (<1s). कृपया फिर से बोलें।'
            });
          } else {
            resolver({ blob, durationSec: Math.round(elapsed), error: null });
          }
        }
      };

      // Live waveform via Web Audio API
      try {
        const AudioCtx = window.AudioContext || window.webkitAudioContext;
        if (AudioCtx) {
          const ctx = new AudioCtx();
          audioCtxRef.current = ctx;
          const src = ctx.createMediaStreamSource(stream);
          const analyser = ctx.createAnalyser();
          analyser.fftSize = 64;
          src.connect(analyser);
          const dataArray = new Uint8Array(analyser.frequencyBinCount);

          const tickWave = () => {
            analyser.getByteFrequencyData(dataArray);
            const bars = [];
            for (let i = 0; i < 24; i += 1) {
              const v = dataArray[i % dataArray.length] || 0;
              bars.push(Math.max(10, Math.min(100, Math.round((v / 255) * 100))));
            }
            setWaveform(bars);
            rafRef.current = requestAnimationFrame(tickWave);
          };
          tickWave();
        }
      } catch {
        // Waveform visualization optional
      }

      startTimeRef.current = Date.now();
      setDurationSec(0);
      setIsRecording(true);
      mr.start(250);

      timerRef.current = setInterval(() => {
        const sec = Math.floor((Date.now() - startTimeRef.current) / 1000);
        setDurationSec(sec);
        if (sec >= MAX_RECORDING_SEC) {
          stopRecording();
        }
      }, 250);

      return { started: true, error: null };
    } catch (err) {
      cleanup();
      const denied = err.name === 'NotAllowedError' || err.name === 'PermissionDeniedError';
      const msg = denied
        ? 'माइक की अनुमति नहीं मिली / Mic permission denied. कृपया नीचे लिखकर या सैंपल बटन से दर्ज करें।'
        : 'माइक शुरू नहीं हो सका / Could not start microphone. Please use text input.';
      setMicError(msg);
      return { started: false, error: msg };
    }
  }, [cleanup, stopRecording]);

  return {
    isRecording,
    durationSec,
    waveform,
    micError,
    setMicError,
    startRecording,
    stopRecording,
    cancelRecording
  };
}
