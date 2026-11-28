import { useState, useRef, useCallback, useEffect } from 'react';

export function useSpeech() {
  const [liveCaption, setLiveCaption] = useState('');
  const [isListeningSpeech, setIsListeningSpeech] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);
  const [ttsAvailable, setTtsAvailable] = useState(() => typeof window !== 'undefined' && 'speechSynthesis' in window);

  const recognitionRef = useRef(null);
  const captionRef = useRef('');

  const stopLiveSpeech = useCallback(() => {
    try {
      if (recognitionRef.current) {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
        recognitionRef.current = null;
      }
    } catch {
      // ignore
    }
    setIsListeningSpeech(false);
    return captionRef.current;
  }, []);

  const startLiveSpeech = useCallback(({ lang = 'hi-IN', continuous = true, onResult, onError, onEnd } = {}) => {
    const SpeechRec =
      typeof window !== 'undefined' && (window.SpeechRecognition || window.webkitSpeechRecognition);
    if (!SpeechRec) return false;

    // Ensure any previous recognition session is stopped cleanly first
    if (recognitionRef.current) {
      try {
        recognitionRef.current.onresult = null;
        recognitionRef.current.onend = null;
        recognitionRef.current.onerror = null;
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      recognitionRef.current = null;
    }

    try {
      const rec = new SpeechRec();
      rec.lang = lang;
      rec.continuous = continuous;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      captionRef.current = '';
      setLiveCaption('');

      rec.onresult = (event) => {
        let full = '';
        for (let i = 0; i < event.results.length; i += 1) {
          full += event.results[i][0].transcript + ' ';
        }
        const cleaned = full.trim();
        captionRef.current = cleaned;
        setLiveCaption(cleaned);
        if (onResult) onResult(cleaned, Boolean(event.results[event.results.length - 1]?.isFinal));
      };

      rec.onerror = (event) => {
        setIsListeningSpeech(false);
        recognitionRef.current = null;
        if (onError) onError(event?.error || 'speech_error');
      };

      rec.onend = () => {
        setIsListeningSpeech(false);
        recognitionRef.current = null;
        if (onEnd) onEnd(captionRef.current);
      };

      recognitionRef.current = rec;
      rec.start();
      setIsListeningSpeech(true);
      return true;
    } catch {
      recognitionRef.current = null;
      return false;
    }
  }, []);

  const stopSpeaking = useCallback(() => {
    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
      window.speechSynthesis.cancel();
    }
    setIsSpeaking(false);
  }, []);

  const speakSummary = useCallback((text, lang = 'hi-IN') => {
    if (!text) return Promise.resolve(false);
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      setTtsAvailable(false);
      return Promise.resolve(false);
    }

    return new Promise((resolve) => {
      try {
        window.speechSynthesis.cancel();
        const utter = new SpeechSynthesisUtterance(text);
        const voices = window.speechSynthesis.getVoices ? window.speechSynthesis.getVoices() : [];
        const hiVoice = voices.find((v) => v.lang && v.lang.toLowerCase().startsWith('hi'));
        if (hiVoice) {
          utter.voice = hiVoice;
          utter.lang = hiVoice.lang;
        } else {
          utter.lang = lang;
        }
        utter.rate = 0.95;
        utter.onstart = () => setIsSpeaking(true);
        utter.onend = () => {
          setIsSpeaking(false);
          resolve(true);
        };
        utter.onerror = () => {
          setIsSpeaking(false);
          resolve(false);
        };
        window.speechSynthesis.speak(utter);
      } catch {
        setTtsAvailable(false);
        setIsSpeaking(false);
        resolve(false);
      }
    });
  }, []);

  useEffect(() => {
    return () => {
      stopLiveSpeech();
      stopSpeaking();
    };
  }, [stopLiveSpeech, stopSpeaking]);

  return {
    liveCaption,
    setLiveCaption,
    isListeningSpeech,
    isSpeaking,
    ttsAvailable,
    startLiveSpeech,
    stopLiveSpeech,
    speakSummary,
    stopSpeaking
  };
}
